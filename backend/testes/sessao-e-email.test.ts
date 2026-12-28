import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type AddressInfo, type Server } from 'node:net'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import bcrypt from 'bcryptjs'
import { io } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { assinarLinkDeSenha, assinarToken } from '../src/lib/jwt.js'
import { prisma } from '../src/lib/prisma.js'
import { criarUsuario, subirServidor, type Usuario } from './apoio.js'

const SENHA = 'Teste#2026'
const NOVA = 'Nova#2026'
const RECUSADO = { status: 401, corpo: { error: 'Token de autenticação inválido ou expirado' } }
const LINK_INVALIDO = { status: 400, corpo: { error: 'Este link não vale mais. Peça outro.' } }

type Servidor = Awaited<ReturnType<typeof subirServidor>>
const abertos: { parar(): unknown }[] = []
afterAll(() => Promise.all(abertos.map((a) => a.parar())))
async function subir(env: Record<string, string> = {}) {
  const servidor = await subirServidor({ TRUST_PROXY: '1', ...env })
  abertos.push(servidor)
  return servidor
}

async function criarConta(nome: string) {
  const usuario = await criarUsuario(nome)
  const { email } = await prisma.usuario.update({ where: { id: usuario.id }, data: { senha_hash: await bcrypt.hash(SENHA, 4) } })
  return { ...usuario, email }
}
const contaNoBanco = (id: string) => prisma.usuario.findUniqueOrThrow({ where: { id }, select: { senha_hash: true, sessao: true } })
const novoLink = async (id: string) => assinarLinkDeSenha(id, (await contaNoBanco(id)).senha_hash)

// Um IP por pedido: o limite de /auth é por IP, e aqui há mais de 10 por minuto.
let ip = 0
async function chamar(servidor: Servidor, metodo: string, caminho: string, corpo: unknown, token?: string) {
  const resposta = await fetch(servidor.url + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${++ip}`, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(corpo),
  })
  return { status: resposta.status, corpo: await resposta.json().catch(() => null) as any }
}
const entrar = (servidor: Servidor, email: string, senha: string) => chamar(servidor, 'POST', '/auth/login', { email, senha })
const redefinir = (servidor: Servidor, token: unknown, senhaNova: unknown = NOVA) => chamar(servidor, 'POST', '/auth/redefinir-senha', { token, senhaNova })
const esqueci = (servidor: Servidor, email: unknown) => chamar(servidor, 'POST', '/auth/esqueci-senha', { email })
const comToken = (usuario: Usuario, token: string) => ({ ...usuario, token })

// Mensagem de recusa do aperto de mão, ou "entrou".
async function apertoDeMao(servidor: Servidor, token: string) {
  const socket = io(servidor.url, { auth: { token }, transports: ['websocket'], reconnection: false })
  try {
    return await new Promise<string>((resolve) => {
      socket.once('connect', () => resolve('entrou'))
      socket.once('connect_error', (erro) => resolve(erro.message))
    })
  } finally {
    socket.disconnect()
  }
}

async function mesaDe(servidor: Servidor, dono: Usuario) {
  const { status, corpo } = await servidor.pedir(dono, 'POST', '/salas', { nome: 'Mesa', sistema: 'DND_2024' })
  expect(status).toBe(201)
  return corpo.id as string
}

// SMTP mínimo. `responder` troca a resposta de um comando; "" = fica mudo.
async function smtpDeMentira(responder: (comando: string, linha: string) => string | undefined = () => undefined, endereco = '127.0.0.1') {
  const emails: string[] = []
  const comandos: string[] = []
  const conexoes = new Set<{ destroy(): void }>()
  const servidor: Server = createServer((socket) => {
    conexoes.add(socket)
    socket.on('error', () => {})
    let corpo: string | null = null
    const falar = (comando: string, linha: string, padrao: string) => {
      const texto = responder(comando, linha) ?? padrao
      if (texto) socket.write(`${texto}\r\n`)
    }
    falar('OI', '', '220 teste')
    createInterface({ input: socket }).on('line', (linha) => {
      if (corpo !== null) {
        if (linha !== '.') return void (corpo += `${linha}\n`)
        // Desfaz o quoted-printable.
        emails.push(Buffer.from(corpo.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString())
        corpo = null
        return falar('.', '', '250 recebido')
      }
      comandos.push(linha)
      const comando = linha.slice(0, 4).toUpperCase()
      if (comando === 'DATA') corpo = ''
      falar(comando, linha, comando === 'DATA' ? '354 pode mandar' : comando === 'QUIT' ? '221 tchau' : '250 ok')
    })
  }).listen(0, endereco)
  await once(servidor, 'listening')
  abertos.push({ parar: () => { for (const c of conexoes) c.destroy(); servidor.close() } })
  const env = { SMTP_URL: `smtp://${endereco}:${(servidor.address() as AddressInfo).port}`, EMAIL_REMETENTE: 'RPG Online <naoresponda@site.exemplo>' }
  return { emails, comandos, env }
}

describe('sessões', () => {
  let servidor: Servidor
  beforeAll(async () => { servidor = await subir() }, 30_000)

  it('trocar a senha: quem trocou continua com o token novo; os outros caem na hora, no REST e no socket', async () => {
    const ana = await criarConta('Ana')
    const salaId = await mesaDe(servidor, ana)
    const outro = comToken(ana, (await entrar(servidor, ana.email, SENHA)).corpo.token)
    // Token de antes desta mudança: sem a sessão dentro.
    const antigo = comToken(ana, assinarToken({ usuarioId: ana.id } as never))
    const quedas: string[] = []
    for (const quem of [ana, outro, antigo]) {
      expect((await servidor.pedir(quem, 'GET', '/salas')).status).toBe(200)
      ;(await servidor.conectar(quem, salaId)).on('disconnect', (motivo) => quedas.push(motivo))
    }

    const { status, corpo } = await chamar(servidor, 'PATCH', '/auth/me/senha', { senhaAtual: SENHA, senhaNova: NOVA }, ana.token)
    expect(status).toBe(200)
    expect(Object.keys(corpo)).toEqual(['token'])
    // É este motivo que faz a tela reconectar por conta própria e descobrir que o token não vale.
    await expect.poll(() => quedas).toEqual(Array(3).fill('io server disconnect'))

    for (const quem of [ana, outro, antigo]) {
      for (const caminho of ['/auth/me', '/salas', `/salas/${salaId}`, '/rtc/config', '/fichas/x']) {
        expect(await servidor.pedir(quem, 'GET', caminho), caminho).toEqual(RECUSADO)
      }
      expect(await apertoDeMao(servidor, quem.token)).toBe('nao_autenticado')
    }
    const nova = comToken(ana, corpo.token)
    expect((await servidor.pedir(nova, 'GET', '/auth/me')).corpo.id).toBe(ana.id)
    await servidor.conectar(nova, salaId)
    // Quem entra depois recebe a sessão atual.
    const { corpo: login } = await entrar(servidor, ana.email, NOVA)
    expect((await servidor.pedir(comToken(ana, login.token), 'GET', '/auth/me')).status).toBe(200)
  }, 20_000)

  it('duas trocas ao mesmo tempo: só uma vale', async () => {
    const ana = await criarConta('Ana')
    const senhas = ['Um#20261', 'Dois#2026', 'Tres#2026']
    const respostas = await Promise.all(senhas.map((senhaNova) => chamar(servidor, 'PATCH', '/auth/me/senha', { senhaAtual: SENHA, senhaNova }, ana.token)))
    const venceu = respostas.findIndex((r) => r.status === 200)
    // As outras: 400 se conferiram a senha antes da troca, 401 se chegaram depois dela.
    expect(respostas.filter((r) => r.status === 200)).toHaveLength(1)
    expect((await contaNoBanco(ana.id)).sessao).toBe(1)
    expect((await entrar(servidor, ana.email, senhas[venceu]!)).status).toBe(200)
    expect((await servidor.pedir(comToken(ana, respostas[venceu]!.corpo.token), 'GET', '/auth/me')).status).toBe(200)
  })

  it('conta apagada: a conexão aberta cai, e o token não entra mais', async () => {
    const [ana, dono] = await Promise.all([criarConta('Ana'), criarUsuario('Dono')])
    const { corpo: mesa } = await servidor.pedir(dono, 'POST', '/salas', { nome: 'Mesa', sistema: 'DND_2024' })
    expect((await servidor.pedir(ana, 'POST', '/salas/entrar', { token: mesa.conviteToken })).status).toBe(201)
    const socket = await servidor.conectar(ana, mesa.id)
    const eventos: string[] = []
    socket.on('sala:removido', () => eventos.push('removido'))
    socket.on('disconnect', (motivo) => eventos.push(motivo))
    expect((await chamar(servidor, 'DELETE', '/auth/me', { senha: SENHA }, ana.token)).status).toBe(204)
    await expect.poll(() => eventos).toEqual(['removido', 'io server disconnect'])
    expect(await servidor.pedir(ana, 'GET', '/salas')).toEqual(RECUSADO)
    expect(await apertoDeMao(servidor, ana.token)).toBe('nao_autenticado')
  })

  it('o script de redefinição também encerra as sessões, inclusive a mesa aberta', async () => {
    const ana = await criarConta('Ana')
    const socket = await servidor.conectar(ana, await mesaDe(servidor, ana))
    const caiu = once(socket as never, 'disconnect')
    await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/redefinir-senha.ts', ana.email])
    expect(await servidor.pedir(ana, 'GET', '/auth/me')).toEqual(RECUSADO)
    expect((await caiu)[0]).toBe('io server disconnect')
  }, 40_000)

  it('banco fora do ar não é sessão encerrada: 500, e o socket recusa com outro motivo', async () => {
    const semBanco = await subir({ DATABASE_URL: 'postgresql://ninguem:nada@127.0.0.1:1/teste' })
    const token = assinarToken({ usuarioId: randomUUID(), sessao: 0 })
    expect((await chamar(semBanco, 'DELETE', '/auth/me', {}, token)).status).toBe(500)
    expect(await apertoDeMao(semBanco, token)).toBe('indisponivel')
    expect(await apertoDeMao(semBanco, 'qualquer')).toBe('nao_autenticado')
  }, 30_000)
})

describe('esqueci a senha', () => {
  let servidor: Servidor
  let smtp: Awaited<ReturnType<typeof smtpDeMentira>>
  beforeAll(async () => {
    smtp = await smtpDeMentira()
    servidor = await subir({ ...smtp.env, NODE_ENV: 'production', CORS_ORIGIN: 'https://site.exemplo,https://outro.exemplo' })
  }, 30_000)

  it('o email chega, o link troca a senha uma vez só e derruba as sessões', async () => {
    const ana = await criarConta('Ana <b>')
    const socket = await servidor.conectar(ana, await mesaDe(servidor, ana))
    const caiu = once(socket as never, 'disconnect')
    expect(await esqueci(servidor, `  ${ana.email.toUpperCase()} `)).toEqual({ status: 200, corpo: { ok: true } })
    await expect.poll(() => smtp.emails.length).toBe(1)
    const email = smtp.emails[0]!
    expect(smtp.comandos).toContain(`RCPT TO:<${ana.email}>`)
    expect(email).toContain('naoresponda@site.exemplo')
    expect(email).toContain('ignore este email')
    expect(email).toMatch(/^Content-Type: text\/plain/m)
    expect(email).not.toContain('Ana') // o nome é texto livre de quem criou a conta
    const token = email.match(/https:\/\/site\.exemplo\/redefinir-senha#([\w.-]+)/)![1]!

    // Senha fraca não gasta o link.
    expect((await redefinir(servidor, token, 'semsimbolo1A')).corpo.error).toContain('um símbolo')
    expect((await redefinir(servidor, token, 12345678)).status).toBe(400)
    expect((await redefinir(servidor, token)).status).toBe(204)
    expect((await caiu)[0]).toBe('io server disconnect')
    expect(await servidor.pedir(ana, 'GET', '/auth/me')).toEqual(RECUSADO)
    expect((await entrar(servidor, ana.email, SENHA)).status).toBe(401)
    expect((await entrar(servidor, ana.email, NOVA)).status).toBe(200)
    expect(await redefinir(servidor, token, 'Outra#2026')).toEqual(LINK_INVALIDO)

    // Outro pedido em menos de 2 minutos: mesma resposta, nenhum email. O do Beto, depois, prova que já teria chegado.
    const beto = await criarConta('Beto')
    expect(await esqueci(servidor, ana.email)).toEqual({ status: 200, corpo: { ok: true } })
    expect(await esqueci(servidor, beto.email)).toEqual({ status: 200, corpo: { ok: true } })
    await expect.poll(() => smtp.emails.length).toBe(2)
    expect(smtp.comandos.filter((c) => c.startsWith('RCPT')).at(-1)).toBe(`RCPT TO:<${beto.email}>`)
    expect(servidor.logs().saida + servidor.logs().erros).not.toContain('redefinir-senha#')
  })

  it('email que não existe: a mesma resposta; malformado: 400', async () => {
    const ana = await criarConta('Ana')
    const cabecalhos = async (email: string) => {
      const resposta = await fetch(`${servidor.url}/auth/esqueci-senha`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.1.${++ip}` }, body: JSON.stringify({ email }),
      })
      const { date: _data, ...resto } = Object.fromEntries(resposta.headers)
      return { status: resposta.status, resto, corpo: await resposta.text() }
    }
    expect(await cabecalhos(`${randomUUID()}@teste.local`)).toEqual(await cabecalhos(ana.email))
    for (const email of [undefined, '', 'sem-arroba', 123, { a: 1 }, 'a'.repeat(255) + '@b.com']) {
      expect(await esqueci(servidor, email)).toEqual({ status: 400, corpo: { error: 'Email inválido' } })
    }
  })

  it('link vencido, de antes de outra troca, adulterado ou de outro tipo: recusado', async () => {
    const [ana, beto] = await Promise.all([criarConta('Ana'), criarConta('Beto')])
    vi.useFakeTimers({ now: Date.now() - 61 * 60 * 1000, toFake: ['Date'] })
    const vencido = assinarLinkDeSenha(ana.id, (await contaNoBanco(ana.id)).senha_hash)
    vi.useRealTimers()
    const daAna = await novoLink(ana.id)
    const doBeto = await novoLink(beto.id)
    const [cabeca, , assinatura] = daAna.split('.')
    const trocado = [cabeca, doBeto.split('.')[1], assinatura].join('.')
    const semAssinatura = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${daAna.split('.')[1]}.`
    for (const token of [vencido, trocado, semAssinatura, ana.token, undefined, 123, '', 'x.y.z', assinarLinkDeSenha(randomUUID(), 'x')]) {
      expect(await redefinir(servidor, token), String(token)).toEqual(LINK_INVALIDO)
    }
    // O contrário: o link não abre sessão.
    expect(await servidor.pedir(comToken(ana, daAna), 'GET', '/auth/me')).toEqual(RECUSADO)
    expect(await apertoDeMao(servidor, daAna)).toBe('nao_autenticado')

    expect((await chamar(servidor, 'PATCH', '/auth/me/senha', { senhaAtual: SENHA, senhaNova: NOVA }, ana.token)).status).toBe(200)
    expect(await redefinir(servidor, daAna, 'Outra#2026')).toEqual(LINK_INVALIDO)
    expect((await redefinir(servidor, doBeto)).status).toBe(204)
  })

  it('o mesmo link duas vezes ao mesmo tempo: só uma troca', async () => {
    const ana = await criarConta('Ana')
    const link = await novoLink(ana.id)
    const respostas = await Promise.all(['Um#20261', 'Dois#2026', 'Tres#2026'].map((s) => redefinir(servidor, link, s)))
    expect(respostas.map((r) => r.status).sort()).toEqual([204, 400, 400])
    expect((await contaNoBanco(ana.id)).sessao).toBe(1)
  })

  it('servidor de email mudo não segura a resposta', async () => {
    const mudo = await subir((await smtpDeMentira(() => '')).env)
    const ana = await criarConta('Ana')
    await esqueci(mudo, 'aquece@teste.local')
    const inicio = performance.now()
    expect((await esqueci(mudo, ana.email)).status).toBe(200)
    expect(performance.now() - inicio).toBeLessThan(1000)
  }, 30_000)

  it('email recusado: vai para o log sem o endereço nem o link, e a pessoa pode pedir de novo', async () => {
    const recusa = await smtpDeMentira((comando, linha) => (comando === 'RCPT' ? `550 nao existe ${linha}` : undefined))
    const comRecusa = await subir(recusa.env)
    const ana = await criarConta('Ana')
    for (const vez of [1, 2]) {
      expect((await esqueci(comRecusa, ana.email)).status).toBe(200)
      await expect.poll(() => comRecusa.logs().erros.match(/não enviado para .+ 550/g)).toHaveLength(vez)
    }
    const { saida, erros } = comRecusa.logs()
    expect(erros).toContain(`${ana.email[0]}***@teste.local`)
    expect(saida + erros).not.toContain(ana.email)
    expect(saida + erros).not.toContain('#')
  }, 30_000)

  it('servidor de email sem cifra: o link não é enviado', async () => {
    // Qualquer endereço que não seja localhost ou 127.0.0.1 conta como servidor de fora, e ali a cifra é obrigatória.
    const semCifra = await smtpDeMentira((comando) => (comando === 'STAR' ? '502 nao tenho' : undefined), '127.0.0.2')
    const servidorDeFora = await subir(semCifra.env)
    const ana = await criarConta('Ana')
    expect((await esqueci(servidorDeFora, ana.email)).status).toBe(200)
    await expect.poll(() => servidorDeFora.logs().erros).toContain('não enviado para')
    expect(semCifra.comandos).toContain('STARTTLS')
    expect(semCifra.comandos.filter((c) => /^MAIL/i.test(c))).toEqual([])
    expect(semCifra.emails).toEqual([])
  }, 30_000)

  it('sem SMTP: em produção, 503; fora dela, o link sai no console', async () => {
    const ana = await criarConta('Ana')
    const [producao, dev] = await Promise.all([subir({ NODE_ENV: 'production', CORS_ORIGIN: 'https://site.exemplo' }), subir()])
    const desligado = { status: 503, corpo: { error: 'A recuperação por email não está ligada neste site. Fale com quem cuida dele.' } }
    expect(await esqueci(producao, ana.email)).toEqual(desligado)
    expect(await esqueci(producao, 'ninguem@teste.local')).toEqual(desligado)

    expect((await esqueci(dev, ana.email)).status).toBe(200)
    const link = /http:\/\/localhost:5173\/redefinir-senha#([\w.-]+)/
    await expect.poll(() => dev.logs().saida).toMatch(link)
    expect((await redefinir(dev, dev.logs().saida.match(link)![1])).status).toBe(204)
  }, 30_000)

  it('as rotas novas dividem o limite de 10 por minuto com o login', async () => {
    const outro = await subir({ TRUST_PROXY: '0' })
    for (let i = 0; i < 4; i++) {
      expect((await entrar(outro, 'x@y.z', 'x')).status).toBe(401)
      expect((await esqueci(outro, 'x')).status).toBe(400)
      if (i < 2) expect((await redefinir(outro, 'x')).status).toBe(400)
    }
    expect([(await esqueci(outro, 'x')).status, (await redefinir(outro, 'x')).status, (await entrar(outro, 'x@y.z', 'x')).status]).toEqual([429, 429, 429])
  }, 30_000)
})
