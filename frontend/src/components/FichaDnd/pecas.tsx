import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { chaveDoAlvo, type AlvoDnd } from '../../hooks/useRolarTeste'
import { Alerta, Spinner } from '../ui/Feedback'
import { classeBotaoContorno, classeBotaoTinta, classeCampo, classeRotulo, classeSelect, condensado } from '../ui/estilosArquivo'
import type { Envio, Rolador } from './comum'

// aria-disabled no lugar de disabled: o botão que acabou de ser clicado não perde o foco do teclado enquanto
// espera o servidor. `bloqueado` = não dá agora (apagado); `ocupado` = só esperando (não pisca).
export function Botao({ bloqueado = false, ocupado = false, onClick, className = '', ...resto }:
  ButtonHTMLAttributes<HTMLButtonElement> & { bloqueado?: boolean; ocupado?: boolean }) {
  const parado = bloqueado || ocupado
  return (
    <button type="button" {...resto} aria-disabled={parado || undefined} onClick={parado ? undefined : onClick}
      className={`${className} ${bloqueado ? 'cursor-not-allowed opacity-45' : ''}`} />
  )
}

// O próprio valor é o botão de rolar: o servidor monta os dados a partir da ficha.
export function BotaoRolar({ alvo, rolador, leitor, titulo, bloqueado, className = '', children }: {
  alvo: AlvoDnd
  rolador: Rolador
  leitor: string
  titulo?: string
  bloqueado?: boolean
  className?: string
  children: ReactNode
}) {
  const { rolar, rolando } = rolador
  if (!rolar) return <span title={titulo} className={className}>{children}</span>
  return (
    <Botao aria-label={leitor} title={titulo} bloqueado={bloqueado} ocupado={rolando !== null} onClick={() => rolar(alvo)}
      className={`${className} hover:bg-tinta-900/10 focus-visible:outline-2 focus-visible:outline-tinta-900 ${rolando === chaveDoAlvo(alvo) ? 'animate-pulse motion-reduce:animate-none' : ''}`}>
      {children}
    </Botao>
  )
}

// Seção da ficha com o seu estado de envio: spinner no título, erro no pé.
export function Secao({ titulo, envio, children }: { titulo: string; envio?: Envio; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="flex items-center gap-2">
        <h4 id={id} className={`text-sm font-extrabold tracking-[0.12em] uppercase ${condensado}`}>{titulo}</h4>
        {envio?.lento && <Spinner tamanho="sm" />}
      </div>
      {children}
      {envio?.erro && <Alerta tom="papel" mensagem={envio.erro} />}
    </section>
  )
}

const Opcional = () => <span className="font-normal normal-case tracking-normal text-tinta-600"> (opcional)</span>

export function Campo({ rotulo, className = '', ...entrada }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string }) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={classeRotulo}>{rotulo}{!entrada.required && <Opcional />}</label>
      <input id={id} autoComplete="off" {...entrada} className={`${classeCampo} ${className}`} />
    </div>
  )
}

export function Seletor({ rotulo, opcoes, vazio, ...seletor }: SelectHTMLAttributes<HTMLSelectElement> & {
  rotulo: string
  opcoes: Record<string, string>
  vazio?: string // texto da escolha vazia, quando ela existe
}) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={classeRotulo}>{rotulo}</label>
      <select id={id} {...seletor} className={classeSelect(false)}>
        {vazio !== undefined && <option value="">{vazio}</option>}
        {Object.entries(opcoes).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
      </select>
    </div>
  )
}

export function Marcar({ rotulo, ...entrada }: InputHTMLAttributes<HTMLInputElement> & { rotulo: ReactNode }) {
  return (
    <label className="flex min-h-8 items-center gap-2 text-sm has-disabled:text-tinta-600">
      {/* scheme-light: no esquema escuro do site, a caixa vazia sai preenchida e parece marcada. */}
      <input type="checkbox" {...entrada} className="h-4 w-4 shrink-0 scheme-light accent-tinta-900" />
      <span className="min-w-0">{rotulo}</span>
    </label>
  )
}

// Pé de formulário: erro, salvar e cancelar.
export function PeDoFormulario({ enviando, lento, erro, salvar, onCancelar }: {
  enviando: boolean
  lento: boolean
  erro: string | null
  salvar: string
  onCancelar: () => void
}) {
  return (
    <>
      {erro && <Alerta tom="papel" mensagem={erro} />}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={enviando} className={classeBotaoTinta}>
          {lento && <Spinner tamanho="sm" />}
          {enviando ? 'Salvando...' : salvar}
        </button>
        <button type="button" onClick={onCancelar} disabled={enviando} className={classeBotaoContorno}>Cancelar</button>
      </div>
    </>
  )
}
