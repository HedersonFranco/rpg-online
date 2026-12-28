import { verificarToken } from './jwt.js'
import { prisma } from './prisma.js'

// O token vale? Assinatura, prazo e a sessão da conta no banco (trocar a senha encerra as anteriores).
// null = não vale. Banco fora do ar lança: quem chama não pode confundir isso com sessão encerrada.
export async function lerSessao(token: unknown) {
  let payload
  try {
    payload = verificarToken(token as string)
  } catch {
    return null
  }
  const usuario = await prisma.usuario.findUnique({ where: { id: payload.usuarioId }, select: { sessao: true } })
  return usuario?.sessao === payload.sessao ? payload : null
}
