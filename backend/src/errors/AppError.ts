import { Prisma } from '../generated/prisma/client.js'

export class AppError extends Error {
  statusCode: number

  constructor(message: string, statusCode: number) {
    super(message)
    this.statusCode = statusCode
  }
}

// O que vira resposta 4xx, no REST (errorHandler) e no socket (tratar); null = erro nosso, 500.
// Dado que o banco recusa é pedido malformado, em qualquer rota ou evento: a classe 22 do Postgres
// ("data exception": caractere nulo, número fora da coluna) e o tipo errado que o Prisma barra antes.
export function comoAppError(erro: unknown): AppError | null {
  if (erro instanceof AppError) return erro
  const recusado = new AppError('O pedido tem um valor inválido', 400)
  if (erro instanceof Prisma.PrismaClientKnownRequestError) {
    const { cause } = (erro.meta?.driverAdapterError ?? {}) as { cause?: { originalCode?: string } }
    return cause?.originalCode?.startsWith('22') ? recusado : null
  }
  if (erro instanceof Prisma.PrismaClientValidationError) {
    console.error(erro) // também pode ser consulta errada nossa: fica no log
    return recusado
  }
  return null
}
