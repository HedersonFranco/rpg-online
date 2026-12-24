import { describe, it, expect, vi } from 'vitest'
import { AppError } from '../errors/AppError.js'
import { Prisma } from '../generated/prisma/client.js'
import { tratar, validarParticipantes } from './salaSocket.js'

// Quem decide o que vai no lugar do ack é o cliente. O que não for função é ignorado:
// chamar outra coisa lançava dentro do catch, e a rejeição solta derrubava o processo.
describe('tratar — ack', () => {
  const sucesso = tratar(async () => ({ valor: 1 }))
  const falha = tratar(async () => {
    throw new AppError('Entre na sala antes', 400)
  })

  it('responde pelo ack quando ele é função (com ou sem dados antes)', async () => {
    const ack = vi.fn()
    await sucesso({}, ack)
    await falha(ack)
    expect(ack).toHaveBeenNthCalledWith(1, { ok: true, valor: 1 })
    expect(ack).toHaveBeenNthCalledWith(2, { ok: false, erro: 'Entre na sala antes', status: 400 })
  })

  it('ack que não é função é ignorado, sem rejeitar', async () => {
    for (const naoFuncao of ['x', 42, null]) {
      await expect(sucesso({}, naoFuncao)).resolves.toBeUndefined()
      await expect(falha({}, naoFuncao)).resolves.toBeUndefined()
    }
  })
})

describe('tratar — pedido malformado', () => {
  it('dado que o banco recusa (id com caractere nulo) responde 400, não 500', async () => {
    const ack = vi.fn()
    await tratar(async () => {
      throw new Prisma.PrismaClientKnownRequestError('detalhe interno', {
        code: 'P2039', clientVersion: 'x', meta: { driverAdapterError: { cause: { originalCode: '22021' } } },
      })
    })({}, ack)
    expect(ack).toHaveBeenCalledWith({ ok: false, erro: 'O pedido tem um valor inválido', status: 400 })
  })
})

describe('validarParticipantes', () => {
  const bom = { tipo: 'NPC', refId: 'a', iniciativa: 3 }

  it('devolve a lista quando todos estão completos', () => {
    expect(validarParticipantes([bom])).toEqual([bom])
  })

  it('participante que não é objeto, ou incompleto, é recusado com 400', () => {
    for (const ruim of [null, undefined, 1, 'x', [], {}, { ...bom, tipo: 'X' }, { ...bom, refId: 1 }, { ...bom, iniciativa: 1.5 }]) {
      expect(() => validarParticipantes([bom, ruim])).toThrow(expect.objectContaining({ statusCode: 400 }))
    }
    for (const lista of [undefined, null, {}, [], Array(51).fill(bom)]) {
      expect(() => validarParticipantes(lista)).toThrow(expect.objectContaining({ statusCode: 400 }))
    }
  })
})
