import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import { lerSessao } from '../lib/sessao.js'
import { nomeUsuarioSocket, registrarServidorSocket } from './emissor.js'
import { registrarEventosDaSala } from './salaSocket.js'

const EVENTOS_POR_SEGUNDO = 60
const RECONFERIR_SESSAO_MS = 15_000

export function iniciarSocket(httpServer: HttpServer, origin: '*' | string[]) {
  const io = new Server(httpServer, {
    cors: { origin },
    // Queda de rede é detectada em até ~15s (10s + 5s); somado ao backoff de
    // reconexão do cliente (máx. 5s), fica dentro da meta de 30s.
    pingInterval: 10_000,
    pingTimeout: 5_000,
  })

  io.use(async (socket, next) => {
    try {
      const sessao = await lerSessao(socket.handshake.auth?.token)
      if (!sessao) return next(new Error('nao_autenticado'))
      socket.data.usuarioId = sessao.usuarioId
      socket.data.expiraEm = sessao.exp * 1000
      next()
    } catch (erro) {
      // Banco fora do ar não é sessão encerrada: com "nao_autenticado" a tela sairia da conta.
      console.error(erro)
      next(new Error('indisponivel'))
    }
  })

  io.on('connection', (socket) => {
    // O JWT expira, a conexão não: sem isto, uma aba aberta seguiria na mesa para sempre. O cliente
    // tenta reconectar, o token vencido é recusado no aperto de mão e a aba volta para o login.
    const prazo = setTimeout(() => socket.disconnect(true), socket.data.expiraEm - Date.now())

    // Trocar a senha pela API já derruba as conexões (derrubarConexoes). Conferir aqui pega o que ela não alcança: a
    // troca no meio do aperto de mão e a feita por outro processo (scripts/redefinir-senha.ts).
    void socket.join(nomeUsuarioSocket(socket.data.usuarioId))
    const conferir = () => lerSessao(socket.handshake.auth.token).then(
      (sessao) => { if (!sessao) socket.disconnect(true) },
      () => {}, // banco fora do ar: fica para a próxima
    )
    void conferir()
    const ronda = setInterval(conferir, RECONFERIR_SESSAO_MS)

    socket.on('disconnect', () => {
      clearTimeout(prazo)
      clearInterval(ronda)
    })

    // Teto por conexão contra flood. O uso mais intenso é arrastar token (~30 eventos/s).
    let inicioJanela = 0
    let eventosNaJanela = 0
    socket.use((pacote, next) => {
      const agora = Date.now()
      if (agora - inicioJanela >= 1000) {
        inicioJanela = agora
        eventosNaJanela = 0
      }
      if (++eventosNaJanela <= EVENTOS_POR_SEGUNDO) return next()
      const ack = pacote.at(-1)
      if (typeof ack === 'function') ack({ ok: false, erro: 'Muitas ações seguidas. Espere um instante.', status: 429 })
    })

    registrarEventosDaSala(socket)
  })
  registrarServidorSocket(io)
  return io
}
