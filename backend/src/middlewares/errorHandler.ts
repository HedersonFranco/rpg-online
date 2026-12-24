import type { NextFunction, Request, Response } from 'express'
import { MulterError } from 'multer'
import { comoAppError } from '../errors/AppError.js'

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  const erroDoPedido = comoAppError(err)
  if (erroDoPedido) {
    res.status(erroDoPedido.statusCode).json({ error: erroDoPedido.message })
    return
  }

  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Arquivo muito grande — o limite para mapas é 10MB.' })
    } else {
      res.status(400).json({ error: 'Envie um único arquivo de imagem no campo "imagem".' })
    }
    return
  }

  // Express e body-parser marcam o erro do cliente com `status` (JSON inválido, corpo grande, %ff no endereço).
  // Só o status passa adiante: a mensagem deles é em inglês e pode citar o que foi enviado.
  const status = (err as { status?: unknown } | null)?.status
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ error: status === 413 ? 'O pedido é grande demais.' : 'Pedido inválido: confira o endereço e os dados enviados.' })
    return
  }

  console.error(err)
  res.status(500).json({ error: 'Erro interno do servidor' })
}
