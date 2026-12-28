import { randomUUID } from 'node:crypto'
import { open, readdir } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { LIMITES } from '../src/lib/limites.js'
import { prisma } from '../src/lib/prisma.js'
import { criarUsuario, subirServidor, type Usuario } from './apoio.js'

const MB = 1024 * 1024
const ATRIBUTOS = { for: 10, agi: 1, int: 1, vig: 1, pre: 1, des: 10, con: 10, sab: 10, car: 10 }

let servidor: Awaited<ReturnType<typeof subirServidor>>
beforeAll(async () => { servidor = await subirServidor() }, 30_000)
afterAll(() => servidor?.parar())

const noDisco = async () => (await readdir(servidor.uploads)).sort()

// Põe um arquivo do tamanho pedido no disco do servidor, sem passar pela API.
async function arquivo(bytes: number) {
  const nome = `${randomUUID()}.png`
  const f = await open(path.join(servidor.uploads, nome), 'w')
  await f.truncate(bytes)
  await f.close()
  return `/uploads/${nome}`
}

// Mesa com uma ficha de cada tipo e um NPC. Os dois sistemas na mesma mesa só para cobrir as tabelas todas.
async function criarMesa() {
  const mestre = await criarUsuario('Mestre')
  const { corpo } = await servidor.pedir(mestre, 'POST', '/salas', { nome: 'Mesa', sistema: 'ORDEM_PARANORMAL_1' })
  const salaId = corpo.id as string
  const { for: forca, agi, int, vig, pre, des, con, sab, car } = ATRIBUTOS
  const pv = { pv_atual: 1, pv_maximo_cache: 1 }
  const dono = { salaId, usuario_id: mestre.id, nome: 'X' }
  const ficha = await prisma.ficha.create({ data: { ...dono, ...pv, classe: 'COMBATENTE', origem: 'x', trilha: 'x', for: forca, agi, int, vig, pre, pe_atual: 1, pe_maximo_cache: 1, san_atual: 1, san_maximo_cache: 1 } })
  const dnd = await prisma.fichaDnd.create({ data: { ...dono, ...pv, especie: 'x', antecedente: 'x', for: forca, des, con, int, sab, car, classes: { create: { classe: 'GUERREIRO', nivel: 1, ordem: 0 } } } })
  const op2 = await prisma.fichaOP2.create({ data: { salaId, usuarioId: mestre.id, nome: 'X', perfil: 'ANALISTA', ocupacao: 'x', fisico: 'd4', mente: 'd4', emocao: 'd4', pv_atual: 1, pv_maximo: 1, pd_atual: 1, pd_maximo: 1 } })
  const npc = await prisma.npc.create({ data: { salaId, nome: 'X' } })
  return { mestre, salaId, ficha: ficha.id, dnd: dnd.id, op2: op2.id, npc: npc.id }
}
type Mesa = Awaited<ReturnType<typeof criarMesa>>

const caminhos = (m: Mesa) => ({
  mapa: ['POST', `/salas/${m.salaId}/mapas`],
  montaria: ['POST', `/salas/${m.salaId}/montarias`],
  ficha: ['PUT', `/fichas/${m.ficha}/avatar`],
  dnd: ['PUT', `/fichas-dnd/${m.dnd}/avatar`],
  npc: ['PUT', `/npcs/${m.npc}/avatar`],
} as const)

async function enviar(usuario: Usuario, [metodo, caminho]: readonly [string, string], bytes: number, nome = 'Imagem') {
  const conteudo = Buffer.alloc(bytes)
  conteudo.write('89504e470d0a1a0a', 'hex')
  const corpo = new FormData()
  corpo.append('nome', nome)
  corpo.append('imagem', new Blob([conteudo], { type: 'image/png' }), 'x.png')
  const resposta = await fetch(servidor.url + caminho, { method: metodo, headers: { Authorization: `Bearer ${usuario.token}` }, body: corpo })
  return { status: resposta.status, corpo: await resposta.json() as any }
}

it('soma mapas, montarias e fotos de todas as fichas e NPCs; cheia, recusa os cinco envios sem deixar arquivo', async () => {
  const mesa = await criarMesa()
  const { salaId, mestre } = mesa
  // 149 MB, com um pedaço em cada tabela: esquecer qualquer uma abriria espaço para o envio de 2 MB.
  await prisma.mapa.create({ data: { salaId, nome: 'm', imagemUrl: await arquivo(49 * MB) } })
  await prisma.montaria.create({ data: { salaId, usuarioId: mestre.id, nome: 'm', imagemUrl: await arquivo(20 * MB) } })
  await prisma.ficha.update({ where: { id: mesa.ficha }, data: { avatarUrl: await arquivo(20 * MB) } })
  await prisma.fichaDnd.update({ where: { id: mesa.dnd }, data: { avatarUrl: await arquivo(20 * MB) } })
  await prisma.fichaOP2.update({ where: { id: mesa.op2 }, data: { avatarUrl: await arquivo(20 * MB) } })
  await prisma.npc.update({ where: { id: mesa.npc }, data: { avatarUrl: await arquivo(20 * MB) } })
  // Outra ficha e outro NPC, sem foto: neles não há foto antiga para descontar.
  const vazia = await criarMesa()
  await prisma.ficha.update({ where: { id: vazia.ficha }, data: { salaId } })
  await prisma.fichaDnd.update({ where: { id: vazia.dnd }, data: { salaId } })
  await prisma.npc.update({ where: { id: vazia.npc }, data: { salaId } })

  const antes = await noDisco()
  for (const [tipo, caminho] of Object.entries(caminhos({ ...vazia, salaId }))) {
    const { status, corpo } = await enviar(mestre, caminho, 2 * MB - 1)
    expect(status, tipo).toBe(400)
    expect(corpo.error, tipo).toBe('As imagens desta mesa ocupam 149 MB do limite de 150 MB, e esta, de 2 MB, não cabe. Apague um mapa, uma montaria ou uma foto de ficha ou NPC para abrir espaço.')
  }
  expect(await noDisco()).toEqual(antes)

  // Exatamente até o teto cabe; outra mesa não é afetada.
  expect((await enviar(mestre, caminhos(mesa).montaria, MB)).status).toBe(201)
  expect((await enviar(mestre, caminhos(mesa).montaria, 100)).status).toBe(400)
  expect((await enviar(vazia.mestre, caminhos(vazia).mapa, 2 * MB)).status).toBe(201)

  // Trocar desconta a antiga (e a apaga do disco): com a mesa no teto, a foto de 20 MB dá lugar a outra.
  for (const tipo of ['ficha', 'dnd', 'npc'] as const) expect((await enviar(mestre, caminhos(mesa)[tipo], MB)).status, tipo).toBe(200)
  expect((await noDisco()).length).toBe(antes.length + 2)
}, 30_000)

it('envios simultâneos de todos os tipos não furam o teto', async () => {
  const mesa = await criarMesa()
  await prisma.mapa.create({ data: { salaId: mesa.salaId, nome: 'm', imagemUrl: await arquivo(LIMITES.bytesPorMesa - 5 * MB) } })
  const antes = (await noDisco()).length
  const { mapa, montaria, ficha, dnd, npc } = caminhos(mesa)
  const respostas = await Promise.all([mapa, montaria, ficha, dnd, npc, mapa, montaria, mapa, montaria, mapa].map((c) => enviar(mesa.mestre, c, 2 * MB)))
  expect(respostas.map((r) => r.status).filter((s) => s >= 500)).toEqual([])
  expect(respostas.filter((r) => r.status < 300)).toHaveLength(2)
  expect((await noDisco()).length).toBe(antes + 2)
}, 30_000)

it('fotos simultâneas em fichas 5E diferentes não furam o teto', async () => {
  // Cada ficha 5E tem a própria trava; quem segura o total é a da mesa.
  const mesa = await criarMesa()
  const { mestre, salaId } = mesa
  await prisma.mapa.create({ data: { salaId, nome: 'm', imagemUrl: await arquivo(LIMITES.bytesPorMesa - 5 * MB) } })
  const { for: forca, des, con, int, sab, car } = ATRIBUTOS
  const fichas = await Promise.all(Array.from({ length: 6 }, () => prisma.fichaDnd.create({
    data: { salaId, usuario_id: mestre.id, nome: 'X', pv_atual: 1, pv_maximo_cache: 1, especie: 'x', antecedente: 'x', for: forca, des, con, int, sab, car, classes: { create: { classe: 'GUERREIRO', nivel: 1, ordem: 0 } } },
  })))
  const respostas = await Promise.all(fichas.map((f) => enviar(mestre, ['PUT', `/fichas-dnd/${f.id}/avatar`], 2 * MB)))
  expect(respostas.map((r) => r.status).sort()).toEqual([200, 200, 400, 400, 400, 400])
}, 30_000)

it('apagar durante um envio não deixa imagem no disco nem dá erro 500', async () => {
  const antes = (await noDisco()).length
  const status: number[] = []
  // A corrida depende do instante: várias rodadas, com o apagar saindo um pouco mais tarde a cada uma.
  for (let i = 0; i < 12; i++) {
    const mesa = await criarMesa()
    const apagar = async (caminho: string) => {
      await new Promise((r) => setTimeout(r, i * 2))
      return servidor.pedir(mesa.mestre, 'DELETE', caminho)
    }
    const { mapa, montaria, ficha, npc } = caminhos(mesa)
    const primeira = await Promise.all([
      enviar(mesa.mestre, ficha, 1000), apagar(`/fichas/${mesa.ficha}`), enviar(mesa.mestre, npc, 1000), apagar(`/npcs/${mesa.npc}`),
    ])
    const segunda = await Promise.all([
      enviar(mesa.mestre, mapa, 1000), enviar(mesa.mestre, montaria, 1000), enviar(mesa.mestre, caminhos(mesa).dnd, 1000), apagar(`/salas/${mesa.salaId}`),
    ])
    status.push(...[...primeira, ...segunda].map((r) => r.status))
  }
  expect(status.filter((s) => s >= 500)).toEqual([])
  expect((await noDisco()).length).toBe(antes)
}, 60_000)

it('trocas simultâneas da mesma foto deixam um arquivo só', async () => {
  const mesa = await criarMesa()
  const antes = (await noDisco()).length
  for (const tipo of ['ficha', 'dnd', 'npc'] as const) {
    const respostas = await Promise.all(Array.from({ length: 6 }, () => enviar(mesa.mestre, caminhos(mesa)[tipo], 1000)))
    expect(respostas.map((r) => r.status), tipo).toEqual(Array(6).fill(200))
  }
  expect((await noDisco()).length).toBe(antes + 3)
})

it('mesa que já passou do teto segue funcionando e abre espaço apagando', async () => {
  const mesa = await criarMesa()
  const { mestre, salaId } = mesa
  const grande = await prisma.mapa.create({ data: { salaId, nome: 'm', imagemUrl: await arquivo(200 * MB) } })
  expect((await servidor.pedir(mestre, 'GET', `/salas/${salaId}/mapas`)).status).toBe(200)
  expect((await servidor.pedir(mestre, 'PATCH', `/fichas/${mesa.ficha}`, { nome: 'Outro' })).status).toBe(200)
  expect((await servidor.pedir(mestre, 'DELETE', `/fichas/${mesa.ficha}/avatar`)).status).toBe(200)
  expect((await enviar(mestre, caminhos(mesa).mapa, 1000)).status).toBe(400)
  expect((await servidor.pedir(mestre, 'DELETE', `/mapas/${grande.id}`)).status).toBe(204)
  expect((await enviar(mestre, caminhos(mesa).mapa, 1000)).status).toBe(201)
})

it('banco recusou o registro: a imagem não fica no disco', async () => {
  const mesa = await criarMesa()
  const antes = await noDisco()
  // O caractere nulo passa pela validação do nome da montaria, e quem recusa é o Postgres.
  expect((await enviar(mesa.mestre, caminhos(mesa).montaria, 1000, 'a\0b')).status).toBe(400)
  expect(await noDisco()).toEqual(antes)
})

it('apagar a mesa leva todas as imagens dela', async () => {
  const mesa = await criarMesa()
  const antes = (await noDisco()).length
  for (const caminho of Object.values(caminhos(mesa))) expect((await enviar(mesa.mestre, caminho, 1000)).status).toBeLessThan(300)
  await prisma.fichaOP2.update({ where: { id: mesa.op2 }, data: { avatarUrl: await arquivo(1000) } })
  expect((await noDisco()).length).toBe(antes + 6)
  expect((await servidor.pedir(mesa.mestre, 'DELETE', `/salas/${mesa.salaId}`)).status).toBe(204)
  expect((await noDisco()).length).toBe(antes)
})
