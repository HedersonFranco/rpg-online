import { afterAll, beforeAll, expect, it } from 'vitest'
import { criarUsuario, subirServidor, type Usuario } from './apoio.js'

let servidor: Awaited<ReturnType<typeof subirServidor>>
let mestre: Usuario, ana: Usuario, beto: Usuario
let salaId: string

beforeAll(async () => {
  servidor = await subirServidor()
  ;[mestre, ana, beto] = await Promise.all(['Mestre', 'Ana', 'Beto'].map(criarUsuario)) as [Usuario, Usuario, Usuario]
  const { corpo: sala } = await servidor.pedir(mestre, 'POST', '/salas', { nome: 'Mesa de teste', sistema: 'DND_2024' })
  salaId = sala.id
  for (const jogador of [ana, beto]) await servidor.pedir(jogador, 'POST', '/salas/entrar', { token: sala.conviteToken })
}, 30_000)
afterAll(() => servidor?.parar())

// Ficha da Ana com 1 de Vida: `caida` tira esse ponto (0 PV e morrendo).
async function criarFicha({ caida }: { caida: boolean }) {
  const { status, corpo } = await servidor.pedir(ana, 'POST', `/salas/${salaId}/fichas`, {
    nome: 'Bruna', especie: 'Humano', antecedente: 'Soldado', for: 10, des: 10, con: 10, int: 10, sab: 10, car: 10,
    classes: [{ classe: 'GUERREIRO', nivel: 1 }],
  })
  expect(status, JSON.stringify(corpo)).toBe(201)
  const { id, pv_atual } = corpo.ficha
  const { corpo: depois } = await servidor.pedir(ana, 'POST', `/fichas-dnd/${id}/vida`, { dano: caida ? pv_atual : pv_atual - 1 })
  expect(depois.ficha.calculado.estado).toBe(caida ? 'CAIDO' : 'ATIVO')
  return id as string
}

it('morte e dado de vida que o mestre rola chegam ao jogador; perícia, não', async () => {
  const [doMestre, daAna] = await Promise.all([servidor.conectar(mestre, salaId), servidor.conectar(ana, salaId)])
  const naAna: string[] = []
  daAna.on('rolagem:resultado', ({ id }) => naAna.push(id))
  const rolar = async (dados: object) => {
    const { ok, erro, rolagem } = await doMestre.timeout(5000).emitWithAck('rolagem:teste', dados)
    expect(ok, erro).toBe(true)
    return rolagem as { id: string; secreta?: true }
  }
  const [caida, ferida] = [await criarFicha({ caida: true }), await criarFicha({ caida: false })]

  const pericia = await rolar({ fichaId: ferida, tipo: 'pericia', nome: 'atletismo' })
  const morte = await rolar({ fichaId: caida, tipo: 'morte' })
  const dadoVida = await rolar({ fichaId: ferida, tipo: 'dadoVida', dado: 10 })
  expect([pericia, morte, dadoVida].map((r) => r.secreta)).toEqual([true, undefined, undefined])
  // As três saem pela mesma conexão, nesta ordem: quando a última chega, a perícia já teria chegado.
  await expect.poll(() => naAna).toContain(dadoVida.id)
  expect(naAna).toEqual([morte.id, dadoVida.id])
})

it('estabilizar só vale para quem está morrendo, e só pelo dono da ficha ou pelo mestre', async () => {
  const estabilizar = (quem: Usuario, ficha: string) => servidor.pedir(quem, 'POST', `/fichas-dnd/${ficha}/vida`, { estabilizar: true })
  const [caida, ferida] = [await criarFicha({ caida: true }), await criarFicha({ caida: false })]

  expect((await estabilizar(ana, ferida)).status).toBe(400)
  expect((await estabilizar(beto, caida)).status).toBe(403)
  expect((await servidor.pedir(ana, 'GET', `/fichas-dnd/${caida}`)).corpo.calculado.estado).toBe('CAIDO')

  const { status, corpo } = await estabilizar(mestre, caida)
  expect([status, corpo.ficha.calculado.estado]).toEqual([200, 'ESTAVEL'])
  expect((await estabilizar(ana, caida)).status).toBe(400) // já está estável
})
