import 'dotenv/config'
import { createHmac } from 'node:crypto'
import jwt from 'jsonwebtoken'

// JWT expira em 24h — sem refresh token na v1 (relogin obrigatório, ver CLAUDE.md).
const EXPIRES_IN = '24h'
// Com HS256, um segredo curto se quebra por força bruta offline a partir de qualquer token emitido.
const SEGREDO_MIN = 32

function getSecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < SEGREDO_MIN) {
    throw new Error(`JWT_SECRET ausente ou curto demais (mínimo ${SEGREDO_MIN} caracteres) — veja .env.example`)
  }
  return secret
}
// Confere já ao carregar: sem segredo forte o servidor nem sobe, em vez de falhar no primeiro login.
getSecret()

export type TokenPayload = {
  usuarioId: string
  sessao: number
}

export function assinarToken(payload: TokenPayload): string {
  return jwt.sign(payload, getSecret(), { expiresIn: EXPIRES_IN })
}

// Algoritmo fixo: o servidor nunca aceita um token assinado de outro jeito do que ele mesmo assina.
// Só confere a assinatura e o prazo; se a sessão ainda vale, quem diz é lerSessao() (lib/sessao.ts).
export function verificarToken(token: string): TokenPayload & { exp: number } {
  const payload = jwt.verify(token, getSecret(), { algorithms: ['HS256'] }) as { usuarioId: string; sessao?: number; exp: number }
  // Token de antes de 27/12/2026 não traz a sessão: vale como a primeira.
  return { ...payload, sessao: payload.sessao ?? 0 }
}

// Link de "Esqueci a senha": a chave depende da senha atual, então trocar a senha (por este link ou não) o invalida
// sem precisar guardar nada. E como a chave não é a das sessões, um token nunca passa pelo outro.
const chaveDoLink = (senhaHash: string) => createHmac('sha256', getSecret()).update(`redefinir-senha:${senhaHash}`).digest()

export function assinarLinkDeSenha(usuarioId: string, senhaHash: string): string {
  return jwt.sign({ usuarioId }, chaveDoLink(senhaHash), { expiresIn: '1h' })
}

// De quem o link diz ser, sem conferir nada: serve só para achar a senha atual, que linkDeSenhaVale() exige.
export function lerDonoDoLink(token: unknown): string | null {
  const payload = typeof token === 'string' ? jwt.decode(token) : null
  return typeof payload === 'object' && typeof payload?.usuarioId === 'string' ? payload.usuarioId : null
}

export function linkDeSenhaVale(token: string, senhaHash: string): boolean {
  try {
    jwt.verify(token, chaveDoLink(senhaHash), { algorithms: ['HS256'] })
    return true
  } catch {
    return false
  }
}
