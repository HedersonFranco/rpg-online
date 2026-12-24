import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Prisma } from '../generated/prisma/client.js'
import { errorHandler } from './errorHandler.js'
import { uploadAvatar } from './upload.js'

const doBanco = (code: string, originalCode?: string) =>
  new Prisma.PrismaClientKnownRequestError('detalhe interno', {
    code, clientVersion: 'x', meta: { driverAdapterError: { cause: { originalCode } } },
  })

const LANCADOS: Record<string, unknown> = {
  nulo: doBanco('P2039', '22021'),
  foraDaColuna: doBanco('P2020', '22003'),
  tipoErrado: new Prisma.PrismaClientValidationError('detalhe interno', { clientVersion: 'x' }),
  repetido: doBanco('P2002', '23505'),
  semMeta: new Prisma.PrismaClientKnownRequestError('detalhe interno', { code: 'P1001', clientVersion: 'x' }),
  bug: new TypeError('detalhe interno'),
  status500: Object.assign(new Error('detalhe interno'), { status: 503 }),
  vazio: Object.create(null),
}

// Express de verdade: os erros do body-parser e do roteador são os que ele lança, não imitações.
describe('errorHandler', () => {
  const app = express()
  app.use(express.json())
  app.post('/envio', uploadAvatar, (_req, res) => void res.json({ ok: true }))
  app.all('/lanca/:qual', (req) => { throw LANCADOS[req.params.qual] })
  app.all('/:id', (_req, res) => void res.json({ ok: true }))
  app.use(errorHandler)
  const servidor = app.listen(0, '127.0.0.1')

  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    if (!servidor.listening) await once(servidor, 'listening')
  })
  afterAll(() => {
    vi.restoreAllMocks()
    servidor.close()
  })

  async function pedir(caminho: string, body?: string, tipo = 'application/json') {
    const resposta = await fetch(`http://127.0.0.1:${(servidor.address() as AddressInfo).port}${caminho}`,
      body === undefined ? {} : { method: 'POST', headers: { 'content-type': tipo }, body })
    return { status: resposta.status, error: ((await resposta.json()) as { error?: string }).error }
  }

  it('erro do Express e do body-parser mantém o status 4xx, com mensagem em português', async () => {
    const invalido = 'Pedido inválido: confira o endereço e os dados enviados.'
    expect(await pedir('/x', '{"nome":')).toEqual({ status: 400, error: invalido })
    expect(await pedir('/%ff')).toEqual({ status: 400, error: invalido })
    expect(await pedir('/x', '{}', 'application/json; charset=xyz')).toEqual({ status: 415, error: invalido })
    expect(await pedir('/x', JSON.stringify('a'.repeat(101 * 1024)))).toEqual({ status: 413, error: 'O pedido é grande demais.' })
  })

  it('dado que o banco recusa vira 400, sem expor o detalhe', async () => {
    for (const qual of ['nulo', 'foraDaColuna', 'tipoErrado']) {
      expect(await pedir(`/lanca/${qual}`), qual).toEqual({ status: 400, error: 'O pedido tem um valor inválido' })
    }
  })

  it('formulário de imagem malformado vira 400', async () => {
    const error = 'O envio da imagem veio incompleto ou malformado.'
    expect(await pedir('/envio', 'x', 'multipart/form-data')).toEqual({ status: 400, error })
    expect(await pedir('/envio', '--a\r\n', 'multipart/form-data; boundary=a')).toEqual({ status: 400, error })
  })

  it('erro nosso continua 500, sem detalhe', async () => {
    for (const qual of ['repetido', 'semMeta', 'bug', 'status500', 'vazio']) {
      expect(await pedir(`/lanca/${qual}`), qual).toEqual({ status: 500, error: 'Erro interno do servidor' })
    }
  })
})
