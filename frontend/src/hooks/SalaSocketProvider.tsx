import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { io } from 'socket.io-client'
import { ApiError, BASE_URL, chegouTokenNovo, lerToken } from '../services/api'
import type { AvisoRolagem, Combate, Rolagem } from '../services/tipos'
import { useAuth } from './useAuth'
import { preferenciaBooleana, usePreferencia } from './usePreferencia'
import { SalaSocketContext, type StatusConexao } from './salaSocketContext'

type Resposta = { ok: boolean; erro?: string; status?: number } & Record<string, unknown>
type EstadoSala = { instancia: string; combate: Combate | null; ultimaRolagem: Rolagem | null }

const NOVA_TENTATIVA_MS = 3000

export function SalaSocketProvider({ salaId, children }: { salaId: string; children: ReactNode }) {
  const { sair } = useAuth()
  const navigate = useNavigate()
  // Criado desligado; o efeito conecta e desconecta (sobrevive ao duplo efeito do StrictMode).
  const [{ socket, tokenUsado }] = useState(() => {
    let usado: string | null = null
    const socket = io(BASE_URL, {
      autoConnect: false,
      transports: ['websocket'],
      auth: (cb) => cb({ token: (usado = lerToken()) }),
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    })
    return { socket, tokenUsado: () => usado }
  })
  const [status, setStatus] = useState<StatusConexao>('conectando')
  const [sincronia, setSincronia] = useState(0)
  const [combate, setCombate] = useState<Combate | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [rolagens, setRolagens] = useState<Rolagem[]>([])
  const [avisosRolagem, setAvisosRolagem] = useState<AvisoRolagem[]>([])
  // Aqui, e não em cada tela que rola: a ficha e o painel de rolagem leem o mesmo valor.
  const [avisarRolagem, setAvisarRolagem] = usePreferencia('mesa:avisarRolagem', preferenciaBooleana(false))
  const combateRef = useRef<Combate | null>(null)
  const instanciaRef = useRef<string | null>(null)

  const emitir = useCallback(
    <T,>(evento: string, dados?: unknown) =>
      new Promise<T>((resolver, rejeitar) => {
        socket.timeout(8000).emit(evento, dados ?? {}, (erro: Error | null, resposta: Resposta) => {
          if (erro) return rejeitar(new ApiError('Sem resposta do servidor. Verifique sua conexão.', 0))
          if (!resposta.ok) return rejeitar(new ApiError(resposta.erro ?? 'Erro desconhecido', resposta.status ?? 500))
          resolver(resposta as T)
        })
      }),
    [socket],
  )

  useEffect(() => {
    function aplicarCombate(novo: Combate | null) {
      combateRef.current = novo
      setCombate(novo)
      if (novo) setAviso(null)
    }

    function adicionarRolagem(rolagem: Rolagem) {
      setRolagens((atuais) => (atuais.some((r) => r.id === rolagem.id) ? atuais : [...atuais.slice(-49), rolagem]))
    }
    const adicionarAviso = (aviso: AvisoRolagem) => setAvisosRolagem((atuais) => [...atuais.slice(-49), aviso])

    let encerrado = false
    let novaTentativa: ReturnType<typeof setTimeout> | undefined
    async function entrarNaMesa() {
      try {
        await emitir('sala:entrar', { salaId })
        // Pedido explícito de estado ao (re)conectar — o que perdemos offline volta aqui.
        const estado = await emitir<EstadoSala>('turno:estadoSolicitado')
        const servidorReiniciou = instanciaRef.current !== null && estado.instancia !== instanciaRef.current
        if (combateRef.current && !estado.combate && servidorReiniciou) {
          setAviso('Sessão reiniciada — reinicie o combate.')
        }
        instanciaRef.current = estado.instancia
        aplicarCombate(estado.combate)
        if (estado.ultimaRolagem) adicionarRolagem(estado.ultimaRolagem)
        setStatus('conectado')
        setSincronia((s) => s + 1)
      } catch (erro) {
        // Removido, ou mesa apagada, enquanto estava sem rede: o aviso `sala:removido` não chegou aqui.
        if (erro instanceof ApiError && erro.status === 404) {
          navigate('/salas', { replace: true, state: { aviso: 'Você não faz mais parte desta mesa, ou ela foi apagada.' } })
          return
        }
        setStatus('reconectando')
        // Com a conexão de pé o socket.io não tenta nada sozinho. Se ela caiu, o próximo 'connect' chama de novo.
        if (socket.connected) novaTentativa = setTimeout(entrarNaMesa, NOVA_TENTATIVA_MS)
      }
    }

    const aoDesconectar = (motivo: string) => {
      clearTimeout(novaTentativa)
      setStatus('reconectando')
      // O servidor derruba a conexão quando o JWT vence ou a senha muda, e aí o socket.io não tenta de novo sozinho.
      // Reconectar faz o aperto de mão recusar o token (nao_autenticado) e a aba ir para o login, ou seguir com
      // o token novo, se a senha foi trocada neste navegador.
      if (motivo === 'io server disconnect') socket.connect()
    }
    const aoErroConexao = async (erro: Error) => {
      if (erro.message === 'nao_autenticado') {
        const repetir = await chegouTokenNovo(tokenUsado())
        if (encerrado) return
        if (repetir) socket.connect()
        else sair()
        return
      }
      setStatus('reconectando')
      // Recusado pelo servidor por outro motivo (ex.: banco fora do ar): o socket.io não tenta de novo sozinho.
      if (!socket.active) novaTentativa = setTimeout(() => socket.connect(), NOVA_TENTATIVA_MS)
    }
    const aoEstadoTurno = ({ combate: novo }: { combate: Combate | null }) => aplicarCombate(novo)

    socket.on('connect', entrarNaMesa)
    socket.on('disconnect', aoDesconectar)
    socket.on('connect_error', aoErroConexao)
    socket.on('turno:estado', aoEstadoTurno)
    socket.on('rolagem:resultado', adicionarRolagem)
    socket.on('rolagem:aviso', adicionarAviso)
    socket.connect()

    return () => {
      encerrado = true
      clearTimeout(novaTentativa)
      socket.off('connect', entrarNaMesa)
      socket.off('disconnect', aoDesconectar)
      socket.off('connect_error', aoErroConexao)
      socket.off('turno:estado', aoEstadoTurno)
      socket.off('rolagem:resultado', adicionarRolagem)
      socket.off('rolagem:aviso', adicionarAviso)
      socket.disconnect()
    }
  }, [socket, tokenUsado, salaId, sair, emitir, navigate])

  const limparAviso = useCallback(() => setAviso(null), [])

  const valor = useMemo(
    () => ({ socket, status, sincronia, combate, aviso, limparAviso, rolagens, avisosRolagem, avisarRolagem, setAvisarRolagem, emitir }),
    [socket, status, sincronia, combate, aviso, limparAviso, rolagens, avisosRolagem, avisarRolagem, setAvisarRolagem, emitir],
  )

  return <SalaSocketContext.Provider value={valor}>{children}</SalaSocketContext.Provider>
}
