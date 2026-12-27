import type { NextFunction, Request, Response } from 'express'
import { lerSessao } from '../lib/sessao.js'
import { AppError } from '../errors/AppError.js'

declare global {
  namespace Express {
    interface Request {
      usuarioId?: string
    }
  }
}

export async function autenticar(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization

  if (!header?.startsWith('Bearer ')) {
    throw new AppError('Token de autenticação ausente', 401)
  }

  const sessao = await lerSessao(header.slice('Bearer '.length))
  if (!sessao) {
    throw new AppError('Token de autenticação inválido ou expirado', 401)
  }
  req.usuarioId = sessao.usuarioId
  next()
}
