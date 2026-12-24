import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { ResultadoNaArma } from '../../hooks/useRolarTeste'
import {
  NOME_CLASSE_DND, NOME_ESCOLA, NOME_TIPO_ARMA_DND,
  type EntradaDnd, type FichaDnd, type TipoArmaDnd, type TipoEntradaDnd,
} from '../../services/tipos'
import { BilheteRolagem } from '../Chat/BilheteRolagem'
import { useConfirmar } from '../ui/confirmacaoContext'
import { Alerta, Spinner } from '../ui/Feedback'
import { Icone } from '../ui/Icone'
import { classeBotaoContorno, classeCampo, classeRotulo, condensado } from '../ui/estilosArquivo'
import { focarDepois, lerFormulario, sinal, useEnvioFicha, type Envio, type PropsFicha, type Rolador } from './comum'
import { Botao, BotaoRolar, Campo, Marcar, PeDoFormulario, Seletor } from './pecas'
import { Conjuracao } from './secoes'

const TEXTOS: Record<TipoEntradaDnd, { singular: string; plural: string; vazio: string; dica: string }> = {
  MAGIA: { singular: 'magia', plural: 'Magias', vazio: 'Nenhuma magia cadastrada.', dica: 'Tempo de conjuração, alcance, componentes, duração, efeito...' },
  CARACTERISTICA: { singular: 'característica', plural: 'Características', vazio: 'Nenhuma característica cadastrada.', dica: 'De classe, espécie ou antecedente: o que faz, quantos usos...' },
  TALENTO: { singular: 'talento', plural: 'Talentos', vazio: 'Nenhum talento cadastrado.', dica: 'O que o talento faz' },
  ITEM: { singular: 'item', plural: 'Itens', vazio: 'Nenhum item cadastrado.', dica: 'Alcance, tipo de dano, propriedades, efeito...' },
}
const TIPOS = Object.keys(TEXTOS) as TipoEntradaDnd[]

const nomeDoCirculo = (circulo: number) => (circulo === 0 ? 'Truque' : `${circulo}º círculo`)
const CIRCULOS = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, nomeDoCirculo(i)]))

function detalhes(e: EntradaDnd) {
  const partes = e.tipo === 'MAGIA'
    ? [e.escola && (NOME_ESCOLA[e.escola] ?? e.escola), e.classe && NOME_CLASSE_DND[e.classe], e.concentracao && 'Concentração', e.ritual && 'Ritual']
    : e.tipo === 'ITEM'
      ? [
          e.tipoArma && NOME_TIPO_ARMA_DND[e.tipoArma], e.acuidade && 'Acuidade', e.tipoArma && !e.proficiente && 'Sem proficiência',
          !!e.bonusMagico && `Mágica ${sinal(e.bonusMagico)}`, e.margemCritico !== null && e.margemCritico < 20 && `Crítico ${e.margemCritico}–20`,
          e.quantidade !== null && e.quantidade !== 1 && `Quantidade ${e.quantidade}`, e.sintonizado && 'Sintonizado',
        ]
      : []
  return partes.filter(Boolean).join(' · ')
}

function FormEntrada({ ficha, tipo, entrada, onSalva, onCancelar }: {
  ficha: FichaDnd
  tipo: TipoEntradaDnd
  entrada?: EntradaDnd
  onSalva: (ficha: FichaDnd) => void
  onCancelar: () => void
}) {
  const [tipoArma, setTipoArma] = useState<TipoArmaDnd | ''>(entrada?.tipoArma ?? '')
  const envio = useEnvioFicha(ficha.id, onSalva)
  const idDescricao = useId()

  // Só manda os campos do tipo: o servidor recusa campo de outro tipo.
  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { texto, numero, marcado } = lerFormulario(evento.currentTarget)
    const base = { nome: texto('nome'), descricao: texto('descricao') }
    const corpo = tipo === 'MAGIA'
      ? {
          ...base, circulo: numero('circulo'), escola: texto('escola'), classe: texto('classe') || null, dano: texto('dano') || null,
          preparada: marcado('preparada'), concentracao: marcado('concentracao'), ritual: marcado('ritual'),
        }
      : tipo === 'ITEM'
        ? {
            ...base, quantidade: numero('quantidade'), sintonizado: marcado('sintonizado'),
            // tipoArma null: deixa de ser arma, e o servidor limpa o resto dela.
            ...(tipoArma ? {
              tipoArma, dano: texto('dano'), danoExtra: texto('danoExtra') || null, acuidade: marcado('acuidade'),
              proficiente: marcado('proficiente'), bonusMagico: numero('bonusMagico'), margemCritico: numero('margemCritico'),
            } : { tipoArma: null }),
          }
        : base
    await (entrada
      ? envio.enviar('entrada', 'PATCH', `/entradas/${entrada.id}`, corpo)
      : envio.enviar('entrada', 'POST', '/entradas', { tipo, ...corpo }))
  }

  return (
    <form onSubmit={salvar} aria-label={`${entrada ? 'Editar' : 'Adicionar'} ${TEXTOS[tipo].singular}`}
      className="space-y-4 rounded-[2px] bg-papel-50 p-3 shadow-[0_1px_3px_rgb(0_0_0/0.25)]">
      <Campo rotulo="Nome" name="nome" required maxLength={100} defaultValue={entrada?.nome} autoFocus />

      {tipo === 'MAGIA' && (
        <>
          <div className="grid grid-cols-2 items-end gap-3">
            <Seletor rotulo="Círculo" name="circulo" opcoes={CIRCULOS} defaultValue={entrada?.circulo ?? 0} />
            <Seletor rotulo="Escola" name="escola" opcoes={NOME_ESCOLA} defaultValue={entrada?.escola ?? 'EVOCACAO'} />
            <Seletor rotulo="Classe" name="classe" opcoes={NOME_CLASSE_DND} vazio="Nenhuma"
              defaultValue={entrada ? entrada.classe ?? '' : ficha.calculado.conjuracao[0]?.classe ?? ''} />
            <Campo rotulo="Dano" name="dano" maxLength={60} spellCheck={false} placeholder="8d6" defaultValue={entrada?.dano ?? ''} />
          </div>
          <div className="flex flex-wrap gap-x-4">
            <Marcar rotulo="Preparada" name="preparada" defaultChecked={entrada?.preparada} />
            <Marcar rotulo="Concentração" name="concentracao" defaultChecked={entrada?.concentracao} />
            <Marcar rotulo="Ritual" name="ritual" defaultChecked={entrada?.ritual} />
          </div>
        </>
      )}

      {tipo === 'ITEM' && (
        <>
          <div className="grid grid-cols-2 items-end gap-3">
            <Seletor rotulo="Arma" opcoes={NOME_TIPO_ARMA_DND} vazio="Não é arma" value={tipoArma} onChange={(e) => setTipoArma(e.target.value as TipoArmaDnd | '')} />
            <Campo rotulo="Quantidade" name="quantidade" type="number" min={0} max={9999} required defaultValue={entrada?.quantidade ?? 1} />
          </div>
          <Marcar rotulo="Sintonizado" name="sintonizado" defaultChecked={entrada?.sintonizado} />
          {tipoArma && (
            <fieldset className="space-y-3">
              <legend className="sr-only">Dados da arma</legend>
              <div className="grid grid-cols-2 items-end gap-3">
                <Campo rotulo="Dano" name="dano" required maxLength={60} spellCheck={false} placeholder="1d8" defaultValue={entrada?.dano ?? ''} />
                <Campo rotulo="Extra" name="danoExtra" maxLength={60} spellCheck={false} placeholder="1d6" defaultValue={entrada?.danoExtra ?? ''} />
                <Campo rotulo="Bônus mágico" name="bonusMagico" type="number" min={-50} max={50} required defaultValue={entrada?.bonusMagico ?? 0} />
                <Campo rotulo="Crítico a partir de" name="margemCritico" type="number" min={2} max={20} required defaultValue={entrada?.margemCritico ?? 20} />
              </div>
              <div className="flex flex-wrap gap-x-4">
                <Marcar rotulo="Proficiente" name="proficiente" defaultChecked={entrada?.tipoArma ? entrada.proficiente : true} />
                <Marcar rotulo="Acuidade" name="acuidade" defaultChecked={entrada?.acuidade} />
              </div>
              <p className="text-xs text-tinta-700">
                Força ou Destreza, proficiência e bônus mágico entram sozinhos: ponha só os dados da arma (ou o número, se o dano for fixo). No crítico, todos os dados dobram.
              </p>
            </fieldset>
          )}
        </>
      )}

      <div>
        <label htmlFor={idDescricao} className={classeRotulo}>Descrição</label>
        <textarea id={idDescricao} name="descricao" rows={4} maxLength={4000} defaultValue={entrada?.descricao} placeholder={TEXTOS[tipo].dica} className={`${classeCampo} text-sm`} />
      </div>
      <PeDoFormulario enviando={envio.pendente !== null} lento={envio.lento !== null} erro={envio.erro} salvar={entrada ? 'Salvar' : 'Adicionar'} onCancelar={onCancelar} />
    </form>
  )
}

// Magias em ordem de círculo, com um título por círculo; o resto é uma lista só.
function agrupar(tipo: TipoEntradaDnd, entradas: EntradaDnd[]): [string | null, EntradaDnd[]][] {
  if (tipo !== 'MAGIA') return [[null, entradas]]
  return Array.from({ length: 10 }, (_, c): [string, EntradaDnd[]] => [c === 0 ? 'Truques' : nomeDoCirculo(c), entradas.filter((e) => e.circulo === c)])
    .filter(([, doCirculo]) => doCirculo.length > 0)
}

const classeTituloGrupo = `text-xs font-bold tracking-[0.1em] text-tinta-700 uppercase ${condensado}`

export function AbaEntradasDnd(props: PropsFicha & { tipo: TipoEntradaDnd; rolador: Rolador }) {
  const { ficha, tipo, podeEditar, onAtualizada, rolador } = props
  const [editando, setEditando] = useState<string | null>(null) // 'nova' ou o id da entrada
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const confirmar = useConfirmar()
  const entradas = ficha.entradas.filter((e) => e.tipo === tipo)
  const { singular, vazio } = TEXTOS[tipo]
  const idBotao = (qual: string) => `entrada-${qual}-editar`

  const fechar = (qual: string) => focarDepois(idBotao(qual), () => setEditando(null))

  async function remover(entrada: EntradaDnd) {
    const ok = await confirmar({
      titulo: `Apagar ${singular}?`,
      mensagem: `"${entrada.nome}" sai da ficha. Isso não pode ser desfeito.`,
      confirmar: `Apagar ${singular}`,
    })
    if (ok && await envio.enviar(entrada.id, 'DELETE', `/entradas/${entrada.id}`)) document.getElementById(idBotao('nova'))?.focus()
  }

  const formulario = (qual: string, entrada?: EntradaDnd) => (
    <FormEntrada ficha={ficha} tipo={tipo} entrada={entrada} onCancelar={() => fechar(qual)}
      onSalva={(nova) => { onAtualizada(nova); fechar(qual) }} />
  )

  return (
    <div className="space-y-4">
      {tipo === 'MAGIA' && <Conjuracao {...props} />}
      {podeEditar && editando !== 'nova' && (
        <button type="button" id={idBotao('nova')} onClick={() => setEditando('nova')} className={`${classeBotaoContorno} w-full px-2!`}>
          <Icone nome="mais" className="h-4 w-4" /> Adicionar {singular}
        </button>
      )}
      {editando === 'nova' && formulario('nova')}
      {envio.erro && <Alerta tom="papel" mensagem={envio.erro} />}
      {entradas.length === 0 && editando !== 'nova' && <p className="py-4 text-center text-tinta-700">{vazio}</p>}

      {entradas.length > 0 && agrupar(tipo, entradas).map(([titulo, doGrupo]) => (
        <section key={titulo ?? tipo} aria-label={titulo ?? TEXTOS[tipo].plural}>
          {titulo && <h4 className={classeTituloGrupo}>{titulo}</h4>}
          <ul className="divide-y divide-papel-300">
            {doGrupo.map((entrada) => (
              <li key={entrada.id} className="py-3">
                {editando === entrada.id ? formulario(entrada.id, entrada) : (
                  <CartaoEntrada entrada={entrada} podeEditar={podeEditar} envio={envio} rolador={rolador}>
                    <button type="button" id={idBotao(entrada.id)} onClick={() => setEditando(entrada.id)}
                      aria-label={`Editar ${singular} ${entrada.nome}`} title="Editar" className={classeAcao}>
                      <Icone nome="notas" className="h-4 w-4" />
                    </button>
                    <Botao ocupado={envio.pendente !== null} onClick={() => remover(entrada)}
                      aria-label={`Apagar ${singular} ${entrada.nome}`} title="Apagar" className={classeAcao}>
                      {envio.lento === entrada.id ? <Spinner tamanho="sm" /> : <Icone nome="lixeira" className="h-4 w-4" />}
                    </Botao>
                  </CartaoEntrada>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

// O que levou a estrela, agrupado por tipo. Editar e apagar continuam na aba do tipo.
export function AbaFavoritosDnd({ ficha, podeEditar, onAtualizada, rolador }: PropsFicha & { rolador: Rolador }) {
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const favoritas = ficha.entradas.filter((e) => e.favorito)
  if (favoritas.length === 0) {
    return (
      <p className="py-4 text-center text-tinta-700">
        {podeEditar ? 'Nenhum favorito ainda. Marque a estrela de uma magia, característica, talento ou item para ele aparecer aqui.' : 'Nenhum favorito nesta ficha.'}
      </p>
    )
  }
  return (
    <div className="space-y-4">
      {envio.erro && <Alerta tom="papel" mensagem={envio.erro} />}
      {TIPOS.map((tipo) => {
        const doTipo = favoritas.filter((e) => e.tipo === tipo)
        if (doTipo.length === 0) return null
        return (
          <section key={tipo} aria-label={TEXTOS[tipo].plural}>
            <h4 className={classeTituloGrupo}>{TEXTOS[tipo].plural}</h4>
            <ul className="divide-y divide-papel-300">
              {doTipo.map((entrada) => (
                <li key={entrada.id} className="py-3"><CartaoEntrada entrada={entrada} podeEditar={podeEditar} envio={envio} rolador={rolador} /></li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

const classeAcao =
  'inline-flex h-10 w-10 items-center justify-center rounded-sm text-tinta-700 hover:bg-tinta-900/10 hover:text-tinta-900 ' +
  'focus-visible:outline-2 focus-visible:outline-tinta-900'

function CartaoEntrada({ entrada, podeEditar, envio, rolador, children }: {
  entrada: EntradaDnd
  podeEditar: boolean
  envio: Envio
  rolador: Rolador
  children?: ReactNode // editar e apagar, só na aba do tipo
}) {
  const { naArma } = rolador
  const marcar = (campo: 'favorito' | 'preparada', valor: boolean) =>
    envio.enviar(`${campo}-${entrada.id}`, 'PATCH', `/entradas/${entrada.id}`, { [campo]: valor })
  // Truque está sempre pronto: não se prepara.
  const preparavel = entrada.tipo === 'MAGIA' && entrada.circulo !== 0
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-base leading-tight font-extrabold break-words ${condensado}`}>{entrada.nome}</p>
          {detalhes(entrada) && <p className="mt-1 text-xs text-tinta-700">{detalhes(entrada)}</p>}
          {preparavel && !podeEditar && entrada.preparada && <p className="mt-1 text-xs font-bold">Preparada</p>}
        </div>
        {podeEditar && (
          <div className="flex shrink-0">
            <Botao ocupado={envio.pendente !== null} onClick={() => marcar('favorito', !entrada.favorito)} aria-pressed={entrada.favorito}
              aria-label={`Favorito: ${entrada.nome}`} title={entrada.favorito ? 'Tirar dos favoritos' : 'Pôr nos favoritos'} className={classeAcao}>
              {envio.lento === `favorito-${entrada.id}` ? <Spinner tamanho="sm" /> : <Icone nome={entrada.favorito ? 'estrelaCheia' : 'estrela'} className="h-4 w-4" />}
            </Botao>
            {children}
          </div>
        )}
      </div>
      {preparavel && podeEditar && (
        <div className="flex items-center gap-2">
          {/* Não trava enquanto salva: preparar várias magias seguidas perderia cliques. O servidor enfileira. */}
          <Marcar rotulo={<>Preparada<span className="sr-only">: {entrada.nome}</span></>} checked={entrada.preparada}
            onChange={(e) => marcar('preparada', e.target.checked)} />
          {envio.lento === `preparada-${entrada.id}` && <Spinner tamanho="sm" />}
        </div>
      )}
      {entrada.rolagem && <BotoesRolagem entrada={entrada} rolagem={entrada.rolagem} rolador={rolador} />}
      {naArma?.entradaId === entrada.id && (naArma.rolagem || naArma.erro) && <ResultadoDaRolagem resultado={naArma} />}
      {entrada.descricao && <p className="mt-2 text-sm break-words whitespace-pre-wrap">{entrada.descricao}</p>}
    </>
  )
}

// Ataque (só arma), dano e crítico, com os textos prontos do servidor.
function BotoesRolagem({ entrada, rolagem, rolador }: { entrada: EntradaDnd; rolagem: NonNullable<EntradaDnd['rolagem']>; rolador: Rolador }) {
  const botoes = [
    ...(rolagem.ataque === null ? [] : [{ tipo: 'ataque' as const, valor: `d20${sinal(rolagem.ataque)}`, nome: 'Ataque', leitor: `Rolar ataque com ${entrada.nome}` }]),
    { tipo: 'dano' as const, valor: rolagem.dano, nome: 'Dano', leitor: `Rolar dano de ${entrada.nome}` },
    { tipo: 'critico' as const, valor: rolagem.danoCritico, nome: 'Crítico', leitor: `Rolar dano crítico de ${entrada.nome}` },
  ]
  return (
    <div role="group" aria-label={`Rolagens de ${entrada.nome}`} className={`mt-2 grid gap-1.5 ${botoes.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {botoes.map(({ tipo, valor, nome, leitor }) => (
        <BotaoRolar key={tipo} alvo={{ tipo, entradaId: entrada.id }} rolador={rolador} leitor={`${leitor} (${valor})`}
          className="flex min-h-11 min-w-0 flex-col items-start justify-between rounded-[2px] border border-tinta-900/60 px-2 py-1 text-left">
          {/* Expressão comprida quebra a linha em vez de ser cortada. */}
          <span className="max-w-full font-datilo text-sm leading-tight wrap-anywhere">{valor}</span>
          <span className="text-xs text-tinta-700">{nome}</span>
        </BotaoRolar>
      ))}
    </div>
  )
}

// Logo embaixo dos botões, rolando o painel só o necessário (mesma razão da ficha de Ordem: no pé, cobriria o Dano).
function ResultadoDaRolagem({ resultado }: { resultado: ResultadoNaArma }) {
  const ref = useRef<HTMLDivElement>(null)
  const chave = resultado.rolagem?.id ?? resultado.erro
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest' }) }, [chave])
  return (
    <div ref={ref} className="mt-2 scroll-mt-16" aria-live="polite">
      {resultado.erro ? <Alerta tom="papel" mensagem={resultado.erro} /> : resultado.rolagem && <BilheteRolagem rolagem={resultado.rolagem} onFechar={resultado.dispensar} />}
    </div>
  )
}
