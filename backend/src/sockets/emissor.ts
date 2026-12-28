import type { Server } from 'socket.io'
import { combates, nomeSalaSocket, ultimasRolagens } from './estado.js'

// Separado de io.ts de propósito: os services importam só isto, sem puxar
// salaSocket.ts (que importa services) — evita dependência circular.
let servidor: Server | null = null

export function registrarServidorSocket(io: Server) {
  servidor = io
}

// Usado pelos services REST depois de gravar — a escrita continua passando
// pela validação do REST; o socket só distribui o resultado pra sala.
export function emitirParaSala(salaId: string, evento: string, dados: unknown) {
  servidor?.to(nomeSalaSocket(salaId)).emit(evento, dados)
}

// Cada conexão entra nesta sala de socket (io.ts), para dar para derrubar todas as de uma pessoa.
export const nomeUsuarioSocket = (usuarioId: string) => `usuario:${usuarioId}`

// Senha trocada ou conta apagada: fecha todas as conexões da pessoa. A aba tenta reconectar sozinha e, se o token dela
// não vale mais, volta para o login.
export function derrubarConexoes(usuarioId: string) {
  servidor?.in(nomeUsuarioSocket(usuarioId)).disconnectSockets(true)
}

// Tira um usuário da sala em tempo real (expulso, banido ou saiu sozinho): avisa as abas dele, remove-as da sala
// de socket e do vídeo, e reenvia a presença de vídeo para quem ficou. Sem isso, a aba aberta de
// quem saiu continuaria recebendo e mandando eventos da mesa até recarregar.
export async function expulsarDaSala(salaId: string, usuarioId: string, motivo: 'expulso' | 'banido' | 'saiu') {
  if (!servidor) return
  const sala = nomeSalaSocket(salaId)
  const sockets = await servidor.in(sala).fetchSockets()
  for (const s of sockets) {
    if (s.data.usuarioId !== usuarioId) continue
    s.emit('sala:removido', { salaId, motivo })
    s.leave(sala)
    s.data.salaId = undefined
    s.data.video = undefined
  }
  const restantes = await servidor.in(sala).fetchSockets()
  const participantes = restantes
    .filter((s) => s.data.video)
    .map((s) => ({ usuarioId: s.data.usuarioId, nome: s.data.nome, peerId: s.data.video.peerId, temCamera: s.data.video.temCamera }))
  servidor.to(sala).emit('video:participantes', { participantes })
}

// Papel trocado: quem pode mover qual token mudou, e as abas abertas dessa pessoa voltam a consultar.
export async function esquecerPermissoes(salaId: string, usuarioId: string) {
  if (!servidor) return
  for (const s of await servidor.in(nomeSalaSocket(salaId)).fetchSockets()) {
    if (s.data.usuarioId === usuarioId) s.data.permissaoToken?.clear()
  }
}

// Mesa apagada pelo dono: todas as abas abertas nela recebem o aviso e saem da sala de socket,
// e o estado em memória (combate, última rolagem) é descartado.
export async function encerrarSala(salaId: string) {
  combates.delete(salaId)
  ultimasRolagens.delete(salaId)
  if (!servidor) return
  const sala = nomeSalaSocket(salaId)
  servidor.to(sala).emit('sala:removido', { salaId, motivo: 'apagada' })
  for (const s of await servidor.in(sala).fetchSockets()) {
    s.leave(sala)
    s.data.salaId = undefined
    s.data.video = undefined
  }
}
