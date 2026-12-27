// Apoio dos testes de API: sobe o servidor de verdade (dist/server.js) e fala com ele por HTTP e socket.
//
//   const servidor = await subirServidor()                 // no beforeAll; aceita variáveis: { TRUST_PROXY: '1' }
//   const ana = await criarUsuario('Ana')                  // direto no banco: /auth só aceita 10 por minuto
//   const { status, corpo } = await servidor.pedir(ana, 'POST', '/salas', { nome: 'Mesa', sistema: 'DND_2024' })
//   const socket = await servidor.conectar(ana, corpo.id)  // já dentro da mesa
//   await servidor.parar()                                 // no afterAll
//
// Precisa de um Postgres com as migrations e o seed aplicados, num banco com "teste" no nome.
// Cada teste cria os próprios usuários e mesas; nada é apagado do banco no fim.
import 'dotenv/config'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import { assinarToken } from '../src/lib/jwt.js'
import { prisma } from '../src/lib/prisma.js'

// Trava: estes testes gravam no banco. Vale ao importar este arquivo, antes de qualquer consulta.
const endereco = process.env.DATABASE_URL ?? ''
const banco = URL.canParse(endereco) ? new URL(endereco).pathname.slice(1) : ''
if (!banco.includes('teste')) {
  throw new Error(`test:api só roda num banco com "teste" no nome; DATABASE_URL aponta para "${banco}". Nada foi tocado.`)
}

export type Usuario = { id: string; nome: string; token: string }

export async function criarUsuario(nome: string): Promise<Usuario> {
  const { id } = await prisma.usuario.create({ data: { nome, email: `${randomUUID()}@teste.local`, senha_hash: 'sem-login' } })
  return { id, nome, token: assinarToken({ usuarioId: id, sessao: 0 }) }
}

async function portaLivre() {
  const s = createServer().listen(0)
  await once(s, 'listening')
  const { port } = s.address() as AddressInfo
  s.close()
  await once(s, 'close')
  return port
}

export async function subirServidor(env: Record<string, string> = {}) {
  const uploads = await mkdtemp(path.join(tmpdir(), 'rpg-teste-'))
  const url = `http://127.0.0.1:${await portaLivre()}`
  const processo = spawn(process.execPath, ['dist/server.js'], {
    // Vazio conta como ausente, e impede o servidor de completar com o que estiver no backend/.env.
    env: { ...process.env, NODE_ENV: '', CORS_ORIGIN: '', TRUST_PROXY: '', TURN_URL: '', SMTP_URL: '', EMAIL_REMETENTE: '', UPLOADS_DIR: uploads, PORT: new URL(url).port, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let saida = ''
  let erros = ''
  processo.stdout.on('data', (dados) => (saida += dados))
  processo.stderr.on('data', (dados) => (erros += dados))
  let fechou = false
  processo.on('close', () => (fechou = true))
  const sockets: Socket[] = []

  async function parar() {
    for (const socket of sockets) socket.disconnect()
    if (!fechou) {
      processo.kill()
      await once(processo, 'close')
    }
    await rm(uploads, { recursive: true, force: true })
  }

  // Qualquer resposta do /health serve: um teste sobe o servidor sem banco de propósito e espera o 503.
  const limite = Date.now() + 15_000
  while (!(await fetch(`${url}/health`).catch(() => null))) {
    if (fechou || Date.now() > limite) {
      await parar()
      throw new Error(`O servidor de teste não subiu:\n${erros}`)
    }
    await esperar(100)
  }

  // any: cada teste sabe o formato que pediu.
  async function pedir(usuario: Usuario, metodo: string, caminho: string, dados?: unknown): Promise<{ status: number; corpo: any }> {
    const resposta = await fetch(url + caminho, {
      method: metodo,
      headers: { Authorization: `Bearer ${usuario.token}`, 'Content-Type': 'application/json' },
      ...(dados === undefined ? {} : { body: JSON.stringify(dados) }),
    })
    return { status: resposta.status, corpo: await resposta.json().catch(() => null) }
  }

  async function conectar(usuario: Usuario, salaId: string): Promise<Socket> {
    const socket = io(url, { auth: { token: usuario.token }, transports: ['websocket'], reconnection: false })
    sockets.push(socket)
    const { ok, erro } = await socket.timeout(5000).emitWithAck('sala:entrar', { salaId })
    if (!ok) throw new Error(`${usuario.nome} não entrou na mesa: ${erro}`)
    return socket
  }

  return { url, uploads, processo, pedir, conectar, parar, logs: () => ({ saida, erros }) }
}
