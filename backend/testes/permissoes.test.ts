import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { criarUsuario, subirServidor, type Usuario } from './apoio.js'

let servidor: Awaited<ReturnType<typeof subirServidor>>
let mestre: Usuario, ana: Usuario, beto: Usuario, estranho: Usuario

beforeAll(async () => {
  servidor = await subirServidor()
  ;[mestre, ana, beto, estranho] = await Promise.all(['Mestre', 'Ana', 'Beto', 'Estranho'].map(criarUsuario)) as [Usuario, Usuario, Usuario, Usuario]
}, 30_000)
afterAll(() => servidor?.parar())

// Mesa nova do mestre (outra conta a cada vez: o limite é de 3 por dono), já com os jogadores dentro.
async function criarMesa(dono: Usuario, sistema: string, ...jogadores: Usuario[]) {
  const { status, corpo: sala } = await servidor.pedir(dono, 'POST', '/salas', { nome: 'Mesa de teste', sistema })
  expect(status).toBe(201)
  for (const jogador of jogadores) {
    expect((await servidor.pedir(jogador, 'POST', '/salas/entrar', { token: sala.conviteToken })).status).toBe(201)
  }
  return sala as { id: string; conviteToken: string }
}

describe.each([
  ['ORDEM_PARANORMAL_1', '/fichas', { nome: 'Agente', classe: 'COMBATENTE', origem: 'Origem', trilha: 'Trilha', for: 1, agi: 1, int: 1, vig: 1, pre: 1 }],
  ['DND_2024', '/fichas-dnd', { nome: 'Agente', especie: 'Humano', antecedente: 'Soldado', for: 10, des: 10, con: 10, int: 10, sab: 10, car: 10, classes: [{ classe: 'GUERREIRO', nivel: 1 }] }],
])('ficha em %s', (sistema, rota, dados) => {
  it('jogador não edita a ficha alheia; o dono da ficha e o mestre editam; quem não é da mesa nem a vê', async () => {
    const dono = await criarUsuario('Mestre')
    const sala = await criarMesa(dono, sistema, ana, beto)
    const { status, corpo } = await servidor.pedir(ana, 'POST', `/salas/${sala.id}/fichas`, dados)
    expect(status, JSON.stringify(corpo)).toBe(201)
    const ficha = `${rota}/${corpo.ficha.id}`

    expect((await servidor.pedir(beto, 'PATCH', ficha, { nome: 'Invadida' })).status).toBe(403)
    expect((await servidor.pedir(beto, 'DELETE', ficha)).status).toBe(403)
    expect((await servidor.pedir(estranho, 'GET', ficha)).status).toBe(404)
    expect((await servidor.pedir(estranho, 'PATCH', ficha, { nome: 'Invadida' })).status).toBe(404)
    expect((await servidor.pedir(ana, 'GET', ficha)).corpo.nome).toBe('Agente')

    expect((await servidor.pedir(ana, 'PATCH', ficha, { nome: 'Da Ana' })).status).toBe(200)
    expect((await servidor.pedir(dono, 'PATCH', ficha, { nome: 'Do mestre' })).status).toBe(200)
    expect((await servidor.pedir(ana, 'GET', ficha)).corpo.nome).toBe('Do mestre')
  })
})

describe('mesa e convite', () => {
  it('quem não é membro recebe 404', async () => {
    const sala = await criarMesa(mestre, 'ORDEM_PARANORMAL_1')
    expect((await servidor.pedir(estranho, 'GET', `/salas/${sala.id}`)).status).toBe(404)
    expect((await servidor.pedir(estranho, 'GET', `/salas/${sala.id}/fichas`)).status).toBe(404)
    await expect(servidor.conectar(estranho, sala.id)).rejects.toThrow('Sala não encontrada')
  })

  it('só o dono vê o convite', async () => {
    const sala = await criarMesa(mestre, 'ORDEM_PARANORMAL_1')
    const semConvite = { id: sala.id, conviteToken: null, conviteExpiraEm: null }
    expect((await servidor.pedir(ana, 'POST', '/salas/entrar', { token: sala.conviteToken })).corpo.sala).toMatchObject(semConvite)
    expect((await servidor.pedir(ana, 'GET', `/salas/${sala.id}`)).corpo).toMatchObject(semConvite)
    expect((await servidor.pedir(ana, 'GET', '/salas')).corpo.find((s: { id: string }) => s.id === sala.id)).toMatchObject(semConvite)
    expect((await servidor.pedir(mestre, 'GET', `/salas/${sala.id}`)).corpo.conviteToken).toBe(sala.conviteToken)
  })

  it('banido não volta, nem com um convite novo', async () => {
    const sala = await criarMesa(mestre, 'ORDEM_PARANORMAL_1', beto)
    const { membros } = (await servidor.pedir(mestre, 'GET', `/salas/${sala.id}`)).corpo
    const membro = membros.find((m: { usuarioId: string }) => m.usuarioId === beto.id)
    expect((await servidor.pedir(mestre, 'DELETE', `/salas/${sala.id}/membros/${membro.id}?banir=1`)).status).toBe(204)

    const { token } = (await servidor.pedir(mestre, 'POST', `/salas/${sala.id}/convite`)).corpo
    for (const convite of [sala.conviteToken, token]) {
      expect((await servidor.pedir(beto, 'POST', '/salas/entrar', { token: convite })).status).not.toBe(201)
    }
    expect((await servidor.pedir(beto, 'POST', '/salas/entrar', { token })).status).toBe(403)
    expect((await servidor.pedir(beto, 'GET', `/salas/${sala.id}`)).status).toBe(404)
  })

  it('10 criações ao mesmo tempo → exatamente 3 mesas', async () => {
    const dono = await criarUsuario('Apressado')
    const criar = () => servidor.pedir(dono, 'POST', '/salas', { nome: 'Mesa', sistema: 'ORDEM_PARANORMAL_1' })
    const respostas = await Promise.all(Array.from({ length: 10 }, criar))
    expect(respostas.filter((r) => r.status === 201)).toHaveLength(3)
    expect(respostas.filter((r) => r.status === 400)).toHaveLength(7)
    expect((await servidor.pedir(dono, 'GET', '/salas')).corpo).toHaveLength(3)
  })
})

it('a rolagem do mestre chega a ele e não ao jogador', async () => {
  const dono = await criarUsuario('Mestre')
  const sala = await criarMesa(dono, 'ORDEM_PARANORMAL_1', ana)
  const [doMestre, daAna] = await Promise.all([servidor.conectar(dono, sala.id), servidor.conectar(ana, sala.id)])
  const vistasPor = { mestre: [] as string[], ana: [] as string[] }
  doMestre.on('rolagem:resultado', (r) => vistasPor.mestre.push(r.id))
  daAna.on('rolagem:resultado', (r) => vistasPor.ana.push(r.id))

  const secreta = (await doMestre.emitWithAck('rolagem:rolar', { expressao: '1d20' })).rolagem
  expect(secreta.secreta).toBe(true)
  // O que a mesa guarda para quem entra ou reconecta também não pode entregar o segredo.
  expect(JSON.stringify(await daAna.emitWithAck('turno:estadoSolicitado'))).not.toContain(secreta.id)

  // A da Ana sai depois e vai para todos: quando chega aos dois, a do mestre já teria chegado também.
  const aberta = (await daAna.emitWithAck('rolagem:rolar', { expressao: '1d20' })).rolagem
  await expect.poll(() => vistasPor).toEqual({ mestre: [secreta.id, aberta.id], ana: [aberta.id] })
})
