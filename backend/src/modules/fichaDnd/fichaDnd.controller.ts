import type { NextFunction, Request, Response } from 'express'
import * as service from './fichaDnd.service.js'

// Criação e listagem entram por /salas/:id/fichas (ver ficha.controller.ts, que despacha pelo sistema da mesa).
type ComId = Request<{ id: string }>
type ComEntrada = Request<{ id: string; entradaId: string }>

// Escrita comum: recebe (fichaId, usuarioId, corpo) e devolve { ficha }.
const escrita = (fn: (fichaId: string, usuarioId: string, dados: Record<string, unknown>) => Promise<unknown>, status = 200) =>
  async (req: ComId, res: Response) => {
    res.status(status).json(await fn(req.params.id, req.usuarioId!, req.body ?? {}))
  }

export const atualizarController = escrita(service.atualizarFicha)
export const trocarClassesController = escrita(service.trocarClasses)
export const definirPericiaController = escrita(service.definirPericia)
export const mudarVidaController = escrita(service.mudarVida)
export const definirEspacosController = escrita(service.definirEspacos)
export const descansarController = escrita(service.descansar)
export const criarEntradaController = escrita(service.criarEntrada, 201)

export async function buscarController(req: ComId, res: Response) {
  res.json(await service.buscarFicha(req.params.id, req.usuarioId!))
}

export async function removerController(req: ComId, res: Response) {
  await service.removerFicha(req.params.id, req.usuarioId!)
  res.status(204).send()
}

export async function atualizarEntradaController(req: ComEntrada, res: Response) {
  res.json(await service.atualizarEntrada(req.params.id, req.params.entradaId, req.usuarioId!, req.body ?? {}))
}

export async function removerEntradaController(req: ComEntrada, res: Response) {
  res.json(await service.removerEntrada(req.params.id, req.params.entradaId, req.usuarioId!))
}

export async function antesDoUploadDeAvatar(req: ComId, _res: Response, next: NextFunction) {
  await service.garantirPodeEditar(req.params.id, req.usuarioId!)
  next()
}

export async function trocarAvatarController(req: ComId, res: Response) {
  res.json(await service.trocarAvatar(req.params.id, req.usuarioId!, req.file))
}

export async function removerAvatarController(req: ComId, res: Response) {
  res.json(await service.removerAvatar(req.params.id, req.usuarioId!))
}
