import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { flushSync } from 'react-dom'
import { useAtrasado } from '../../hooks/useAtrasado'
import type { AlvoDnd, ResultadoNaArma } from '../../hooks/useRolarTeste'
import { api, mensagemDeErro } from '../../services/api'
import { NOME_CLASSE_DND, type ClasseDaFicha, type ClasseDnd, type FichaDnd } from '../../services/tipos'

export const sinal = (n: number) => (n < 0 ? String(n) : `+${n}`)

export const descreverClasses = (classes: ClasseDaFicha[]) =>
  classes.map((c) => `${NOME_CLASSE_DND[c.classe]} ${c.nivel}`).join(' / ')

// Quem abre ou fecha um formulário troca o que está na tela: sem isto, o foco do teclado cairia no começo da página.
// flushSync, e não o próximo quadro: numa janela em segundo plano o quadro pode não vir.
export function focarDepois(id: string, mudar: () => void) {
  flushSync(mudar)
  document.getElementById(id)?.focus()
}

// O controle em foco pode sumir porque a ficha mudou (a última rolagem contra a morte, a estrela tirada): o foco vai
// para o vizinho fixo, não para o começo da página. Quando o elemento sai da tela, o React não chama o onBlur.
export function useFocoDeReserva(idReserva: string) {
  const emFoco = useRef<Element | null>(null)
  useEffect(() => {
    if (!emFoco.current || emFoco.current.isConnected) return
    emFoco.current = null
    if (document.activeElement === document.body) document.getElementById(idReserva)?.focus()
  })
  return {
    onFocus: (e: FocusEvent) => { emFoco.current = e.target },
    onBlur: () => { emFoco.current = null },
  }
}

// Sem `rolar` (quem não pode editar a ficha), os valores aparecem só como texto.
export type Rolador = { rolar?: (alvo: AlvoDnd) => void; rolando: string | null; naArma: ResultadoNaArma | null }

export type PropsFicha = { ficha: FichaDnd; podeEditar: boolean; onAtualizada: (ficha: FichaDnd) => void }

export type Envio = ReturnType<typeof useEnvioFicha>

// Toda escrita da ficha: o servidor valida, calcula e devolve a ficha inteira. Cada seção tem o seu, para o
// erro aparecer ao lado do que foi clicado. `lento`: o que está demorando (vira spinner).
export function useEnvioFicha(fichaId: string, onAtualizada: (ficha: FichaDnd) => void) {
  const [pendente, setPendente] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const atrasado = useAtrasado(pendente !== null)

  async function enviar(chave: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', caminho: string, body?: unknown) {
    setErro(null)
    setPendente(chave)
    try {
      const { ficha } = await api<{ ficha: FichaDnd }>(`/fichas-dnd/${fichaId}${caminho}`, { method, body })
      onAtualizada(ficha)
      return true
    } catch (e) {
      setErro(mensagemDeErro(e))
      return false
    } finally {
      setPendente(null)
    }
  }

  return { enviar, pendente, lento: atrasado ? pendente : null, erro }
}

// Leitura dos formulários (campos não controlados: o rascunho mora no próprio HTML).
export function lerFormulario(form: HTMLFormElement) {
  const dados = new FormData(form)
  const texto = (nome: string) => String(dados.get(nome) ?? '').trim()
  return { texto, numero: (nome: string) => Number(texto(nome)), marcado: (nome: string) => dados.has(nome) }
}

// Linhas do editor de classes. `id` é só da tela: a classe pode mudar e a ordem também.
export type LinhaClasse = { id: number; classe: ClasseDnd | ''; nivel: string; subclasse: string }

let proximaLinha = 0
export const novaLinha = (c?: ClasseDaFicha): LinhaClasse => ({
  id: proximaLinha++,
  classe: c?.classe ?? '',
  nivel: String(c?.nivel ?? 1),
  subclasse: c?.subclasse ?? '',
})
export const classesDe = (linhas: LinhaClasse[]) =>
  linhas.map(({ classe, nivel, subclasse }) => ({ classe, nivel: Number(nivel), subclasse: subclasse.trim() }))
