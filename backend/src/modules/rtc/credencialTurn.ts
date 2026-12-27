import { createHmac } from 'node:crypto'

// O mesmo prazo do JWT: quem pode estar na mesa tem uma credencial que ainda vale.
const VALIDADE_S = 24 * 60 * 60

// Formato do coturn com `use-auth-secret`: ele refaz a mesma conta com o segredo e confere o vencimento,
// então nenhuma senha fixa chega ao navegador.
export function credencialTurn(segredo: string, usuarioId: string, agora = Date.now()) {
  const username = `${Math.floor(agora / 1000) + VALIDADE_S}:${usuarioId}`
  return { username, credential: createHmac('sha1', segredo).update(username).digest('base64') }
}
