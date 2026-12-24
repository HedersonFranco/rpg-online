import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import bcrypt from 'bcryptjs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { criarUsuario, subirServidor, type Usuario } from './apoio.js'

const SENHA = 'Teste#2026'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const AGENTE = { nome: 'Agente', classe: 'COMBATENTE', origem: 'Origem', trilha: 'Trilha', for: 1, agi: 1, int: 1, vig: 1, pre: 1 }
const HEROI = { nome: 'Herói', especie: 'Humano', antecedente: 'Soldado', for: 10, des: 10, con: 10, int: 10, sab: 10, car: 10, classes: [{ classe: 'GUERREIRO', nivel: 1 }] }

// Um servidor por bloco: /auth aceita 10 pedidos por minuto, contados na memória de cada processo.
let servidor: Awaited<ReturnType<typeof subirServidor>>
const comServidorProprio = () => {
  beforeAll(async () => { servidor = await subirServidor() }, 30_000)
  afterAll(() => servidor?.parar())
}

async function criarConta(nome: string) {
  const usuario = await criarUsuario(nome)
  const { email } = await prisma.usuario.update({ where: { id: usuario.id }, data: { senha_hash: await bcrypt.hash(SENHA, 4) } })
  return { ...usuario, email }
}

async function criarMesa(dono: Usuario, sistema: string, ...jogadores: Usuario[]) {
  const { status, corpo: sala } = await servidor.pedir(dono, 'POST', '/salas', { nome: 'Mesa de teste', sistema })
  expect(status).toBe(201)
  for (const jogador of jogadores) await entrar(jogador, sala)
  return sala as { id: string; conviteToken: string }
}

async function entrar(usuario: Usuario, sala: { conviteToken: string }) {
  expect((await servidor.pedir(usuario, 'POST', '/salas/entrar', { token: sala.conviteToken })).status).toBe(201)
}

async function criarFicha(usuario: Usuario, salaId: string, dados: object): Promise<string> {
  const { status, corpo } = await servidor.pedir(usuario, 'POST', `/salas/${salaId}/fichas`, dados)
  expect(status, JSON.stringify(corpo)).toBe(201)
  return corpo.ficha.id
}

async function enviarImagem(usuario: Usuario, metodo: string, caminho: string, campos: Record<string, string> = {}) {
  const corpo = new FormData()
  for (const [chave, valor] of Object.entries(campos)) corpo.append(chave, valor)
  corpo.append('imagem', new Blob([PNG], { type: 'image/png' }), 'foto.png')
  const resposta = await fetch(servidor.url + caminho, { method: metodo, headers: { Authorization: `Bearer ${usuario.token}` }, body: corpo })
  expect(resposta.ok, `${metodo} ${caminho}: ${resposta.status}`).toBe(true)
  return await resposta.json() as any
}

const noDisco = (url: string) => existsSync(path.join(servidor.uploads, path.basename(url)))
const minhaParticipacao = async (usuario: Usuario, salaId: string): Promise<string> =>
  (await servidor.pedir(usuario, 'GET', '/salas')).corpo.find((s: { id: string }) => s.id === salaId).membroId
const entrarComSenha = async (email: string, senha: string) =>
  (await fetch(`${servidor.url}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha }) })).status

describe('apagar a conta', () => {
  comServidorProprio()

  it('some com as mesas próprias; nas dos outros, fichas e montarias passam para o dono da mesa', async () => {
    const [ana, dono, beto] = await Promise.all([criarConta('Ana'), criarUsuario('Dono'), criarUsuario('Beto')])

    // Mesa dela, com um jogador dentro e arquivo de cada tipo.
    const propria = await criarMesa(ana, 'ORDEM_PARANORMAL_1', beto)
    const mapa = (await enviarImagem(ana, 'POST', `/salas/${propria.id}/mapas`, { nome: 'Mapa' })).imagemUrl
    const montariaPropria = (await enviarImagem(ana, 'POST', `/salas/${propria.id}/montarias`, { nome: 'Carro' })).imagemUrl
    const fichaDoBeto = await criarFicha(beto, propria.id, AGENTE)
    const fotoDoBeto = (await enviarImagem(beto, 'PUT', `/fichas/${fichaDoBeto}/avatar`)).ficha.avatarUrl
    expect([mapa, montariaPropria, fotoDoBeto].map(noDisco)).toEqual([true, true, true])

    // Mesas de outro: uma em que ela está, outra de que já saiu. Ficha dos dois sistemas, com foto.
    const atual = await criarMesa(dono, 'ORDEM_PARANORMAL_1', ana, beto)
    const abandonada = await criarMesa(dono, 'DND_2024', ana)
    const agente = await criarFicha(ana, atual.id, AGENTE)
    const fotoAgente = (await enviarImagem(ana, 'PUT', `/fichas/${agente}/avatar`)).ficha.avatarUrl
    const heroi = await criarFicha(ana, abandonada.id, HEROI)
    const fotoHeroi = (await enviarImagem(ana, 'PUT', `/fichas-dnd/${heroi}/avatar`)).ficha.avatarUrl
    const montaria = await enviarImagem(ana, 'POST', `/salas/${atual.id}/montarias`, { nome: 'Cavalo' })
    // Não há rota para a ficha de RPG II ainda; a tabela existe e também seguraria a conta.
    const op2 = await prisma.fichaOP2.create({
      data: { usuarioId: ana.id, salaId: atual.id, nome: 'II', perfil: 'ANALISTA', ocupacao: 'x', fisico: 'd4', mente: 'd4', emocao: 'd4', pv_atual: 1, pv_maximo: 1, pd_atual: 1, pd_maximo: 1 },
    })
    for (const mesa of [atual, abandonada]) {
      const socket = await servidor.conectar(ana, mesa.id)
      expect((await socket.emitWithAck('chat:enviar', { conteudo: 'oi' })).ok).toBe(true)
    }
    expect((await servidor.pedir(ana, 'DELETE', `/salas/${abandonada.id}/membros/${await minhaParticipacao(ana, abandonada.id)}`)).status).toBe(204)
    await prisma.banimento.create({ data: { usuarioId: ana.id, salaId: abandonada.id } })

    // Senha errada: 400 (com 401 a tela encerraria a sessão), e nada muda.
    for (const senha of ['Errada#2026', undefined, 123]) {
      expect(await servidor.pedir(ana, 'DELETE', '/auth/me', { senha })).toEqual({ status: 400, corpo: { error: 'Senha incorreta' } })
    }
    expect((await servidor.pedir(ana, 'GET', '/auth/me')).status).toBe(200)
    expect((await servidor.pedir(ana, 'GET', `/salas/${propria.id}`)).status).toBe(200)

    const [daAna, doBeto, doBetoNaPropria] = await Promise.all([servidor.conectar(ana, atual.id), servidor.conectar(beto, atual.id), servidor.conectar(beto, propria.id)])
    const eventos: Record<string, any> = {}
    daAna.on('sala:removido', (d) => (eventos.ana = d))
    doBetoNaPropria.on('sala:removido', (d) => (eventos.propria = d))
    doBeto.on('sala:membros', (d) => (eventos.membros = d.membros.map((m: { usuarioId: string }) => m.usuarioId)))
    doBeto.on('ficha:atualizada', (d) => (eventos.ficha = d.ficha))

    expect((await servidor.pedir(ana, 'DELETE', '/auth/me', { senha: SENHA })).status).toBe(204)

    // A mesa dela sumiu, com os arquivos.
    expect(await prisma.sala.count({ where: { id: propria.id } })).toBe(0)
    expect([mapa, montariaPropria, fotoDoBeto].map(noDisco)).toEqual([false, false, false])
    // Nas dos outros, o dono herda, inclusive na mesa de que ela já tinha saído.
    const semFoto = { usuario_id: dono.id, avatarUrl: null }
    expect(await prisma.ficha.findUnique({ where: { id: agente } })).toMatchObject(semFoto)
    expect(await prisma.fichaDnd.findUnique({ where: { id: heroi } })).toMatchObject(semFoto)
    expect(await prisma.fichaOP2.findUnique({ where: { id: op2.id } })).toMatchObject({ usuarioId: dono.id })
    expect(await prisma.montaria.findUnique({ where: { id: montaria.id } })).toMatchObject({ usuarioId: dono.id, imagemUrl: montaria.imagemUrl })
    expect([fotoAgente, fotoHeroi, montaria.imagemUrl].map(noDisco)).toEqual([false, false, true])
    // Dela, não resta nada.
    const dela = { where: { usuarioId: ana.id } }
    expect(await Promise.all([
      prisma.mensagem.count(dela), prisma.membroSala.count(dela), prisma.banimento.count(dela), prisma.usuario.count({ where: { id: ana.id } }),
    ])).toEqual([0, 0, 0, 0])

    // Quem estava com a mesa aberta fica sabendo na hora.
    await expect.poll(() => eventos).toMatchObject({
      ana: { salaId: atual.id, motivo: 'saiu' },
      propria: { salaId: propria.id, motivo: 'apagada' },
      ficha: { id: agente, ...semFoto },
    })
    await expect.poll(() => eventos.membros?.toSorted()).toEqual([dono.id, beto.id].toSorted())

    // O token ainda é válido por até 24h: 401 (e não 404 nem 500) é o que leva a tela para o login.
    expect((await servidor.pedir(ana, 'GET', '/auth/me')).status).toBe(401)
    expect((await servidor.pedir(ana, 'DELETE', '/auth/me', { senha: SENHA })).status).toBe(401)
    expect((await servidor.pedir(ana, 'POST', '/salas', { nome: 'Fantasma', sistema: 'DND_2024' })).status).toBe(409)
    expect((await servidor.pedir(ana, 'POST', '/salas/entrar', { token: atual.conviteToken })).status).toBe(409)
  }, 30_000)

  it('criar mesas e entrar em outra durante o pedido nunca dá 500, e repetir termina', async () => {
    const [ana, dono] = await Promise.all([criarConta('Ana'), criarUsuario('Dono')])
    const outra = await criarMesa(dono, 'ORDEM_PARANORMAL_1')
    await criarMesa(ana, 'ORDEM_PARANORMAL_1')
    const apagar = () => servidor.pedir(ana, 'DELETE', '/auth/me', { senha: SENHA })
    const respostas = await Promise.all([
      apagar(),
      apagar(),
      ...Array.from({ length: 12 }, () => servidor.pedir(ana, 'POST', '/salas', { nome: 'No meio', sistema: 'DND_2024' })),
      servidor.pedir(ana, 'POST', '/salas/entrar', { token: outra.conviteToken }),
    ])
    expect(respostas.map((r) => r.status).filter((s) => s >= 500)).toEqual([])

    expect([204, 401]).toContain((await apagar()).status)
    expect(await prisma.usuario.count({ where: { id: ana.id } })).toBe(0)
    expect(await prisma.sala.count({ where: { donoId: ana.id } })).toBe(0)
  })
})

describe('trocar a senha', () => {
  comServidorProprio()

  it('confere a atual, exige o checklist, e só a nova passa a entrar', async () => {
    const ana = await criarConta('Ana')
    const trocar = (senhaAtual: unknown, senhaNova: unknown) => servidor.pedir(ana, 'PATCH', '/auth/me/senha', { senhaAtual, senhaNova })
    expect(await trocar('Errada#2026', 'Nova#2026')).toEqual({ status: 400, corpo: { error: 'Senha incorreta' } })
    expect((await trocar(SENHA, 'fraca')).status).toBe(400)
    expect((await trocar(SENHA, 'semsimbolo1A')).corpo.error).toContain('um símbolo')
    expect((await trocar(SENHA, 12345678)).status).toBe(400)
    expect(await entrarComSenha(ana.email, SENHA)).toBe(200)

    expect((await trocar(SENHA, 'Nova#2026')).status).toBe(204)
    expect(await entrarComSenha(ana.email, SENHA)).toBe(401)
    expect(await entrarComSenha(ana.email, 'Nova#2026')).toBe(200)
    // A sessão que já estava aberta segue.
    expect((await servidor.pedir(ana, 'GET', '/auth/me')).status).toBe(200)
  })

  it('o script de redefinição gera uma senha que entra; email sem conta sai com erro', async () => {
    const ana = await criarConta('Ana')
    const rodar = (email: string) => promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/redefinir-senha.ts', email])
    // Em maiúsculas de propósito: a busca é a mesma do login.
    const { stdout } = await rodar(ana.email.toUpperCase())
    const senha = stdout.match(/Senha nova de .+: (\S+)/)?.[1] ?? ''
    expect(await entrarComSenha(ana.email, senha)).toBe(200)
    expect(await entrarComSenha(ana.email, SENHA)).toBe(401)
    await expect(rodar(`${randomUUID()}@teste.local`)).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Nenhuma conta') })
  }, 30_000)

  it('as duas rotas dividem o limite de 10 tentativas por minuto do login', async () => {
    const ana = await criarConta('Ana')
    const status: number[] = []
    for (let i = 0; i < 11; i++) status.push((await servidor.pedir(ana, 'DELETE', '/auth/me', { senha: 'x' })).status)
    expect(status.at(-1)).toBe(429)
    expect((await servidor.pedir(ana, 'PATCH', '/auth/me/senha', { senhaAtual: SENHA, senhaNova: 'Nova#2026' })).status).toBe(429)
  })
})

describe('sair da mesa', () => {
  comServidorProprio()

  it('o jogador tira só a si mesmo; volta com convite e reencontra a ficha', async () => {
    const [dono, ana, beto] = await Promise.all(['Dono', 'Ana', 'Beto'].map(criarUsuario)) as [Usuario, Usuario, Usuario]
    const sala = await criarMesa(dono, 'ORDEM_PARANORMAL_1', ana, beto)
    const ficha = await criarFicha(ana, sala.id, AGENTE)
    const [daAna, doBeto, doDono] = await Promise.all([ana, beto, dono].map((u) => minhaParticipacao(u, sala.id))) as [string, string, string]
    const remover = async (quem: Usuario, membroId: string) => (await servidor.pedir(quem, 'DELETE', `/salas/${sala.id}/membros/${membroId}`)).status

    expect((await servidor.pedir(ana, 'GET', '/salas')).corpo).toMatchObject([{ id: sala.id, participantes: 3, papel: 'JOGADOR' }])
    expect(await remover(ana, doBeto)).toBe(403)
    expect(await remover(ana, doDono)).toBe(403)
    expect(await remover(ana, `${daAna}?banir=1`)).toBe(403)
    expect(await remover(ana, randomUUID())).toBe(403)
    expect(await remover(dono, doDono)).toBe(400)

    const socket = await servidor.conectar(ana, sala.id)
    const avisos: unknown[] = []
    socket.on('sala:removido', (d) => avisos.push(d))
    expect(await remover(ana, daAna)).toBe(204)
    await expect.poll(() => avisos).toEqual([{ salaId: sala.id, motivo: 'saiu' }])
    expect((await servidor.pedir(ana, 'GET', `/salas/${sala.id}`)).status).toBe(404)
    expect((await servidor.pedir(ana, 'GET', '/salas')).corpo).toEqual([])

    await entrar(ana, sala)
    expect((await servidor.pedir(ana, 'GET', `/fichas/${ficha}`)).corpo).toMatchObject({ id: ficha, usuario_id: ana.id })
    // Expulso pelo dono continua com o motivo de sempre.
    const deNovo = await servidor.conectar(ana, sala.id)
    deNovo.on('sala:removido', (d) => avisos.push(d))
    expect(await remover(dono, await minhaParticipacao(ana, sala.id))).toBe(204)
    await expect.poll(() => avisos.at(-1)).toEqual({ salaId: sala.id, motivo: 'expulso' })
  })
})
