import type { Request, Response } from 'express'
import * as usuarioService from './usuario.service.js'

export async function cadastrarController(req: Request, res: Response) {
  const { nome, email, senha } = req.body ?? {}
  const resultado = await usuarioService.cadastrar(nome, email, senha)
  res.status(201).json(resultado)
}

export async function loginController(req: Request, res: Response) {
  const { email, senha } = req.body ?? {}
  const resultado = await usuarioService.login(email, senha)
  res.json(resultado)
}

export async function meController(req: Request, res: Response) {
  const usuario = await usuarioService.buscarPorId(req.usuarioId!)
  res.json(usuario)
}

export async function trocarSenhaController(req: Request, res: Response) {
  const { senhaAtual, senhaNova } = req.body ?? {}
  res.json(await usuarioService.trocarSenha(req.usuarioId!, senhaAtual, senhaNova))
}

export function esqueciSenhaController(req: Request, res: Response) {
  usuarioService.pedirLinkDeSenha(req.body?.email)
  res.json({ ok: true })
}

export async function redefinirSenhaController(req: Request, res: Response) {
  const { token, senhaNova } = req.body ?? {}
  await usuarioService.redefinirSenha(token, senhaNova)
  res.status(204).send()
}

export async function apagarContaController(req: Request, res: Response) {
  const { senha } = req.body ?? {}
  await usuarioService.apagarConta(req.usuarioId!, senha)
  res.status(204).send()
}
