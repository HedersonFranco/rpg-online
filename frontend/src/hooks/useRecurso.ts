import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../services/api'

export type EstadoRecurso<T> =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; mensagem: string; status: number }
  | { tipo: 'ok'; dados: T }

export function useRecurso<T>(caminho: string) {
  const [tentativa, setTentativa] = useState(0)
  const [estado, setEstado] = useState<EstadoRecurso<T>>({ tipo: 'carregando' })
  // O que mudou enquanto a resposta não chega: ela pode ter sido lida do banco antes, e apagaria a novidade.
  const durante = useRef<((dados: T) => T)[] | null>(null)

  useEffect(() => {
    let cancelado = false
    durante.current = []
    api<T>(caminho)
      .then((dados) => {
        if (cancelado) return
        const mudancas = durante.current ?? []
        durante.current = null
        setEstado({ tipo: 'ok', dados: mudancas.reduce((d, transformar) => transformar(d), dados) })
      })
      .catch((erro: unknown) => {
        if (cancelado) return
        durante.current = null
        setEstado({
          tipo: 'erro',
          mensagem: erro instanceof Error ? erro.message : 'Erro desconhecido',
          status: erro instanceof ApiError ? erro.status : 0,
        })
      })
    return () => {
      cancelado = true
    }
  }, [caminho, tentativa])

  const recarregar = useCallback(() => {
    setEstado({ tipo: 'carregando' })
    setTentativa((t) => t + 1)
  }, [])

  // Busca de novo sem voltar pra "carregando" — a tela continua mostrando o que tinha até chegar o novo.
  const revalidar = useCallback(() => setTentativa((t) => t + 1), [])

  // `transformar` pode rodar duas vezes sobre o mesmo item (aqui e na resposta em curso): não pode duplicar.
  const atualizar = useCallback((transformar: (dados: T) => T) => {
    durante.current?.push(transformar)
    setEstado((atual) => (atual.tipo === 'ok' ? { tipo: 'ok', dados: transformar(atual.dados) } : atual))
  }, [])

  return { estado, recarregar, revalidar, atualizar }
}
