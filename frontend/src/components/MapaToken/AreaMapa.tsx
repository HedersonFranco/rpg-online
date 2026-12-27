import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { useRecurso } from '../../hooks/useRecurso'
import { useAoResincronizar, useEventoSocket, useSalaSocket } from '../../hooks/useSocket'
import { api, BASE_URL, mensagemDeErro } from '../../services/api'
import type { EstadoMapa, Ficha, Sistema, Token } from '../../services/tipos'
import { Alerta, Carregando } from '../ui/Feedback'
import { Icone, type NomeIcone } from '../ui/Icone'
import { AdicionarToken } from './AdicionarToken'
import { ID_INSTRUCAO_TOKEN, TAMANHO_MONTARIA, TokenNoMapa } from './TokenNoMapa'
import { nomeDoToken, tipoDoToken } from './token'
import { useViewport } from './useViewport'
import { useConfirmar } from '../ui/confirmacaoContext'
import { Folha } from '../ui/arquivo'
import { RosaDosVentos } from '../ui/fantasia'
import { condensado } from '../ui/estilosArquivo'

type Ferramenta = 'selecionar' | 'mover'
type Arraste = {
  tokenId: string
  quem: number | string // o id do ponteiro ou, pelo teclado, a última seta apertada
  origem: { x: number; y: number }
  atual: { x: number; y: number }
  ultimoEnvio: number
}
// Alça de tamanho da montaria: o canto segue o ponteiro, com o centro do token parado.
type Redimensiona = {
  tokenId: string
  pointerId: number
  centro: { x: number; y: number }
  original: number
  atual: number
  ultimoEnvio: number
}

const INTERVALO_ENVIO_MS = 33 // ~30 atualizações/s durante o arrasto
// Setas do teclado, em pixels de tela: o passo parece o mesmo em qualquer zoom.
const PASSO_SETA = 10
const PASSO_SETA_SHIFT = 50
const SETAS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}
// Mesmos limites do servidor (mapa.service.ts, escalaValida).
const ESCALA_MINIMA = 0.25
const ESCALA_MAXIMA = 10
const limitarEscala = (valor: number) => Math.min(ESCALA_MAXIMA, Math.max(ESCALA_MINIMA, Math.round(valor * 100) / 100))

function BotaoBarra({ id, icone, rotulo, onClick, ativo = false, desabilitado = false }: {
  id?: string; icone: NomeIcone; rotulo: string; onClick?: () => void; ativo?: boolean; desabilitado?: boolean
}) {
  return (
    <button type="button" id={id} aria-label={rotulo} title={rotulo} aria-pressed={ativo} onClick={onClick} disabled={desabilitado}
      className={`flex h-10 w-10 items-center justify-center rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kraft-300 disabled:cursor-not-allowed disabled:opacity-40 ${ativo ? 'bg-kraft-400 text-tinta-900' : 'text-grafite-100 hover:bg-arquivo-800 hover:text-kraft-300'}`}>
      <Icone nome={icone} />
    </button>
  )
}

// `aoRegistrarCentro`: entrega à mesa um jeito de saber onde pôr um token novo (o ponto livre no centro
// da vista) — a aba Montarias usa no "Pôr no mapa".
export function AreaMapa({ salaId, sistema, usuarioId, souMestre, aoRegistrarCentro }: {
  salaId: string
  sistema: Sistema
  usuarioId: string
  souMestre: boolean
  aoRegistrarCentro?: (centro: (() => { x: number; y: number }) | null) => void
}) {
  const { estado, recarregar, revalidar, atualizar } = useRecurso<EstadoMapa>(`/salas/${salaId}/mapa-ativo`)
  const { socket, emitir } = useSalaSocket()
  const confirmar = useConfirmar()
  const container = useRef<HTMLDivElement>(null)
  const { visao, zoomNoCentro, ajustar, telaParaMapa, relativo, trazerParaDentro, manipuladores } = useViewport(container)
  const [ferramenta, setFerramenta] = useState<Ferramenta>('selecionar')
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [novoTokenEm, setNovoTokenEm] = useState<{ x: number; y: number } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tamanho, setTamanho] = useState<{ largura: number; altura: number } | null>(null)
  const [arrastandoId, setArrastandoId] = useState<string | null>(null)
  const arraste = useRef<Arraste | null>(null)
  const inicioDoPonteiro = useRef({ x: 0, y: 0 })
  const redimensiona = useRef<Redimensiona | null>(null)

  const moverLocal = (tokenId: string, x: number, y: number) =>
    atualizar((e) => ({ ...e, tokens: e.tokens.map((t) => (t.id === tokenId ? { ...t, x, y } : t)) }))
  const escalarLocal = (tokenId: string, escala: number) =>
    atualizar((e) => ({ ...e, tokens: e.tokens.map((t) => (t.id === tokenId ? { ...t, escala } : t)) }))

  useAoResincronizar(revalidar)
  useEventoSocket<EstadoMapa>('mapa:ativo', (novo) => {
    atualizar(() => novo)
    // O token some sem onKeyUp nem onBlur: sem isto, o movimento pela metade voltaria com o mapa.
    if (typeof arraste.current?.quem === 'string') arraste.current = null
    setSelecionado(null)
    setTamanho(null)
  })
  useEventoSocket<{ token: Token }>('token:criado', ({ token }) =>
    atualizar((e) => (e.mapa?.id === token.mapaId && !e.tokens.some((t) => t.id === token.id) ? { ...e, tokens: [...e.tokens, token] } : e)),
  )
  useEventoSocket<{ tokenId: string }>('token:removido', ({ tokenId }) =>
    atualizar((e) => ({ ...e, tokens: e.tokens.filter((t) => t.id !== tokenId) })),
  )
  useEventoSocket<{ tokenId: string; x: number; y: number }>('token:movido', ({ tokenId, x, y }) => {
    if (arraste.current?.tokenId === tokenId) return // quem arrasta manda na posição local
    moverLocal(tokenId, x, y)
  })
  useEventoSocket<{ tokenId: string; escala: number }>('token:escalado', ({ tokenId, escala }) => {
    if (redimensiona.current?.tokenId === tokenId) return
    escalarLocal(tokenId, escala)
  })
  // Token de ficha mostra dados vivos da ficha (PV muda no painel → muda no mapa).
  useEventoSocket<{ ficha: Ficha }>('ficha:atualizada', ({ ficha }) =>
    atualizar((e) => ({
      ...e,
      tokens: e.tokens.map((t) =>
        t.ficha && t.fichaId === ficha.id
          ? { ...t, ficha: { ...t.ficha, nome: ficha.nome, avatarUrl: ficha.avatarUrl, pv_atual: ficha.pv_atual, pv_maximo_cache: ficha.pv_maximo_cache } }
          : t,
      ),
    })),
  )
  // Token de NPC: nome e foto mudam no painel do mestre → mudam no mapa (o servidor só avisa se o NPC está no mapa da mesa).
  useEventoSocket<{ npc: NonNullable<Token['npc']> }>('npc:atualizado', ({ npc }) =>
    atualizar((e) => ({ ...e, tokens: e.tokens.map((t) => (t.npc?.id === npc.id ? { ...t, npc } : t)) })),
  )

  // Montaria: qualquer membro move, redimensiona e tira do mapa.
  const podeMover = (token: Token) => souMestre || token.ficha?.usuario_id === usuarioId || !!token.montaria

  function aoPressionarToken(e: PointerEvent<HTMLElement>, token: Token) {
    aoPerderFoco() // uma seta ainda apertada: grava antes que o ponteiro tome o lugar dela
    if (ferramenta === 'mover') return // deixa o evento subir: arrastar o mapa por cima do token
    e.stopPropagation()
    setSelecionado(token.id)
    if (!podeMover(token)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    inicioDoPonteiro.current = relativo(e.clientX, e.clientY)
    comecarArraste(token, e.pointerId)
  }

  function comecarArraste(token: Token, quem: Arraste['quem']) {
    const posicao = { x: token.x, y: token.y }
    setArrastandoId(token.id)
    arraste.current = { tokenId: token.id, quem, origem: posicao, atual: posicao, ultimoEnvio: 0 }
  }

  function levarPara(x: number, y: number, agora: number) {
    const a = arraste.current
    if (!a) return
    a.atual = { x, y }
    moverLocal(a.tokenId, x, y)
    if (agora - a.ultimoEnvio >= INTERVALO_ENVIO_MS) {
      a.ultimoEnvio = agora
      // volatile: posição intermediária pode ser descartada se a rede engasgar; a final não.
      socket.volatile.emit('token:mover', { tokenId: a.tokenId, x, y, final: false })
    }
  }

  // Fim do movimento, do ponteiro ou do teclado: uma gravação só.
  function gravarArraste(a: Arraste) {
    arraste.current = null
    setArrastandoId(null)
    if (a.atual.x === a.origem.x && a.atual.y === a.origem.y) return
    emitir('token:mover', { tokenId: a.tokenId, x: a.atual.x, y: a.atual.y, final: true }).catch((erroEnvio: unknown) => {
      setErro(mensagemDeErro(erroEnvio))
      moverLocal(a.tokenId, a.origem.x, a.origem.y)
    })
  }

  function aoMoverToken(e: PointerEvent<HTMLElement>) {
    const a = arraste.current
    if (!a || a.quem !== e.pointerId) return
    const p = relativo(e.clientX, e.clientY)
    const inicio = inicioDoPonteiro.current
    levarPara(a.origem.x + (p.x - inicio.x) / visao.escala, a.origem.y + (p.y - inicio.y) / visao.escala, e.timeStamp)
  }

  function aoSoltarToken(e: PointerEvent<HTMLElement>) {
    const a = arraste.current
    if (a?.quem === e.pointerId) gravarArraste(a)
  }

  // Enter e Espaço chegam como clique com detail 0. O clique do mouse fica de fora: ele também vem depois de
  // arrastar o mapa por cima do token, e a seleção do ponteiro já é feita em aoPressionarToken.
  function aoClicarToken(e: MouseEvent<HTMLElement>, token: Token) {
    if (e.detail === 0) setSelecionado((atual) => (atual === token.id ? null : token.id))
  }

  function aoTeclarToken(e: KeyboardEvent<HTMLElement>, token: Token) {
    const direcao = SETAS[e.key]
    if (!direcao || e.ctrlKey || e.altKey || e.metaKey || !podeMover(token)) return
    e.preventDefault()
    const a = arraste.current
    if (typeof a?.quem === 'number') return // o ponteiro está arrastando
    const de = a?.tokenId === token.id ? a.atual : token
    if (a?.tokenId === token.id) a.quem = e.key
    else comecarArraste(token, e.key)
    const passo = (e.shiftKey ? PASSO_SETA_SHIFT : PASSO_SETA) / visao.escala
    levarPara(de.x + direcao.x * passo, de.y + direcao.y * passo, e.timeStamp)
  }

  // Só a última seta apertada repete: soltar outra, no meio de uma diagonal, não encerra o movimento.
  function aoSoltarTecla(e: KeyboardEvent<HTMLElement>) {
    const a = arraste.current
    if (a?.quem !== e.key) return
    gravarArraste(a)
    // O token levado para fora da vista: o mapa vai atrás (direita e embaixo rolam; o resto, ver useViewport).
    trazerParaDentro(e.currentTarget)
    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  function aoPerderFoco() {
    const a = arraste.current
    if (typeof a?.quem === 'string') gravarArraste(a)
  }

  // Tamanho da montaria: grava (final) e, se o servidor recusar, volta ao que era.
  function gravarEscala(tokenId: string, escala: number, original: number) {
    emitir('token:escalar', { tokenId, escala, final: true }).catch((erroEnvio: unknown) => {
      setErro(mensagemDeErro(erroEnvio))
      escalarLocal(tokenId, original)
    })
  }

  function aoPressionarAlca(e: PointerEvent<HTMLElement>, token: Token) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    redimensiona.current = { tokenId: token.id, pointerId: e.pointerId, centro: { x: token.x, y: token.y }, original: token.escala, atual: token.escala, ultimoEnvio: 0 }
  }

  function aoMoverAlca(e: PointerEvent<HTMLElement>) {
    const r = redimensiona.current
    if (!r || r.pointerId !== e.pointerId) return
    const p = telaParaMapa(relativo(e.clientX, e.clientY))
    // O canto vai até o ponteiro: metade do lado = maior distância do centro em x ou y.
    r.atual = limitarEscala((2 * Math.max(Math.abs(p.x - r.centro.x), Math.abs(p.y - r.centro.y))) / TAMANHO_MONTARIA)
    escalarLocal(r.tokenId, r.atual)
    const agora = performance.now()
    if (agora - r.ultimoEnvio >= INTERVALO_ENVIO_MS) {
      r.ultimoEnvio = agora
      socket.volatile.emit('token:escalar', { tokenId: r.tokenId, escala: r.atual, final: false })
    }
  }

  function aoSoltarAlca(e: PointerEvent<HTMLElement>) {
    const r = redimensiona.current
    if (!r || r.pointerId !== e.pointerId) return
    redimensiona.current = null
    if (r.atual !== r.original) gravarEscala(r.tokenId, r.atual, r.original)
  }

  function mudarEscala(token: Token, passo: number) {
    const nova = limitarEscala(token.escala + passo)
    if (nova === token.escala) return
    escalarLocal(token.id, nova)
    gravarEscala(token.id, nova, token.escala)
  }

  async function removerToken(token: Token) {
    const ok = await confirmar({
      titulo: 'Remover token?',
      mensagem: `"${nomeDoToken(token)}" sai do mapa para todos na mesa.`,
      confirmar: 'Remover token',
    })
    if (!ok) return
    try {
      await api(`/tokens/${token.id}`, { method: 'DELETE' })
      setSelecionado(null)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  async function alternarTelaCheia() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await container.current?.requestFullscreen()
    } catch {
      setErro('O navegador não permitiu tela cheia.')
    }
  }

  const mapa = estado.tipo === 'ok' ? estado.dados.mapa : null
  const tokens = estado.tipo === 'ok' ? estado.dados.tokens : []
  // Montarias primeiro: desenhadas antes, ficam sempre por baixo dos outros tokens.
  const emCamadas = [...tokens].sort((a, b) => Number(!!b.montaria) - Number(!!a.montaria))
  const tokenSelecionado = tokens.find((t) => t.id === selecionado)
  // Chamado no clique (não no render): o token novo nasce no centro do que está
  // visível — deslocado pro lado se já houver token ali, pra não nascer escondido embaixo de outro.
  function posicaoLivre() {
    const r = container.current?.getBoundingClientRect()
    const posicao = telaParaMapa({ x: (r?.width ?? 0) / 2, y: (r?.height ?? 0) / 2 })
    // Em pixels de TELA: o que importa é não nascer visualmente em cima de outro no zoom atual.
    const ocupado = (p: { x: number; y: number }) => tokens.some((t) => Math.hypot(t.x - p.x, t.y - p.y) * visao.escala < 90)
    for (let tentativa = 0; tentativa < 20 && ocupado(posicao); tentativa++) posicao.x += 110 / visao.escala
    return posicao
  }
  function alternarAdicionar() {
    if (novoTokenEm) return setNovoTokenEm(null)
    setNovoTokenEm(posicaoLivre())
  }
  // A cada render (posicaoLivre usa os tokens e a visão atuais); ao desmontar, a mesa fica sem centro.
  useEffect(() => { aoRegistrarCentro?.(posicaoLivre) })
  useEffect(() => () => aoRegistrarCentro?.(null), [aoRegistrarCentro])
  const pararPropagacao = { onPointerDown: (e: PointerEvent) => e.stopPropagation() }

  return (
    <section
      ref={container}
      id="mapa"
      data-reserva="mapa"
      tabIndex={-1}
      aria-label="Mapa"
      className={`relative flex-1 touch-none overflow-hidden bg-arquivo-950 select-none ${ferramenta === 'mover' ? 'cursor-move' : ''}`}
      // Tampo da mesa: pontos de grade discretos, como papel quadriculado no escuro.
      style={{ backgroundImage: 'radial-gradient(rgb(124 96 53 / 0.35) 1px, transparent 1px)', backgroundSize: '24px 24px' }}
      {...manipuladores}
      onPointerDown={(e) => {
        setSelecionado(null)
        manipuladores.onPointerDown(e)
      }}
    >
      {mapa && (
        <div data-testid="camada-mapa" className="absolute top-0 left-0" style={{ transform: `translate(${visao.x}px, ${visao.y}px)` }}>
          <img
            src={BASE_URL + mapa.imagemUrl}
            alt={`Mapa: ${mapa.nome}`}
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth: largura, naturalHeight: altura } = e.currentTarget
              setTamanho({ largura, altura })
              ajustar(largura, altura)
            }}
            className="pointer-events-none block max-w-none shadow-[0_18px_40px_-18px_rgb(0_0_0/0.95)]"
            style={{ width: tamanho ? tamanho.largura * visao.escala : undefined }}
          />
          <p id={ID_INSTRUCAO_TOKEN} hidden>Enter seleciona. As setas movem o token; com Shift, o passo é maior.</p>
          {emCamadas.map((token) => (
            <TokenNoMapa
              key={token.id}
              token={token}
              escala={visao.escala}
              selecionado={token.id === selecionado}
              podeMover={podeMover(token)}
              arrastando={token.id === arrastandoId}
              onPointerDown={(e) => aoPressionarToken(e, token)}
              onPointerMove={aoMoverToken}
              onPointerUp={aoSoltarToken}
              onClick={(e) => aoClicarToken(e, token)}
              onKeyDown={(e) => aoTeclarToken(e, token)}
              onKeyUp={aoSoltarTecla}
              onFocus={(e) => trazerParaDentro(e.currentTarget)}
              onBlur={aoPerderFoco}
              onAlcaPointerDown={token.montaria ? (e) => aoPressionarAlca(e, token) : undefined}
              onAlcaPointerMove={aoMoverAlca}
              onAlcaPointerUp={aoSoltarAlca}
            />
          ))}
        </div>
      )}

      {estado.tipo === 'carregando' && <div className="absolute inset-0 flex items-center justify-center"><Carregando texto="Carregando mapa..." /></div>}
      {estado.tipo === 'erro' && (
        <div className="absolute inset-0 flex items-center justify-center p-6" {...pararPropagacao}>
          <div className="w-full max-w-sm"><Alerta tom="arquivo" mensagem={estado.mensagem} onTentarNovamente={recarregar} /></div>
        </div>
      )}
      {estado.tipo === 'ok' && !mapa && (
        <div className="pointer-events-none flex h-full flex-col items-center justify-center px-6 text-center">
          {sistema === 'DND_2024' ? <RosaDosVentos className="h-24 w-24 text-kraft-600" /> : <Icone nome="mapa" className="h-10 w-10 text-kraft-700" />}
          <p className={`mt-3 text-2xl leading-none font-extrabold text-grafite-100 ${sistema === 'DND_2024' ? 'font-titulo' : 'uppercase'} ${condensado}`}>Nenhum mapa na mesa</p>
          <p className="mt-2 text-sm text-grafite-300">
            {souMestre ? 'Envie um mapa na folha "Mapas", na pasta à esquerda, e mostre na mesa.' : 'Quando o mestre mostrar um mapa, ele aparece aqui.'}
          </p>
        </div>
      )}

      <div role="toolbar" aria-label="Ferramentas do mapa" aria-orientation="vertical" className="absolute top-3 left-3 flex flex-col gap-1 rounded-[4px] border border-arquivo-700 bg-arquivo-900/95 p-1 shadow-[0_8px_20px_-10px_rgb(0_0_0/0.9)]" {...pararPropagacao}>
        <BotaoBarra icone="cursor" rotulo="Selecionar e arrastar tokens" ativo={ferramenta === 'selecionar'} onClick={() => setFerramenta('selecionar')} />
        <BotaoBarra icone="mover" rotulo="Mover mapa" ativo={ferramenta === 'mover'} onClick={() => setFerramenta('mover')} />
        {souMestre && <BotaoBarra id="adicionar-token" icone="mais" rotulo="Adicionar token" onClick={alternarAdicionar} desabilitado={!mapa} ativo={novoTokenEm !== null} />}
      </div>

      {novoTokenEm && mapa && (
        <AdicionarToken salaId={salaId} mapaId={mapa.id} posicao={novoTokenEm} onFechar={() => setNovoTokenEm(null)} />
      )}

      {tokenSelecionado && (
        <div role="dialog" aria-label={`Detalhes de ${nomeDoToken(tokenSelecionado)}`} {...pararPropagacao}
          className="absolute top-3 left-1/2 w-max max-w-[90%] -translate-x-1/2">
          <Folha className="flex items-center gap-4 px-4 py-2.5 sm:px-4 sm:py-2.5">
            <p className="min-w-0">
              <span className={`block truncate text-lg leading-tight font-extrabold ${condensado}`}>{nomeDoToken(tokenSelecionado)}</span>
              <span className="text-xs text-tinta-700">{tipoDoToken(tokenSelecionado)}</span>
            </p>
            {tokenSelecionado.ficha && (
              <p className="font-datilo text-sm">PV {tokenSelecionado.ficha.pv_atual}/{tokenSelecionado.ficha.pv_maximo_cache}</p>
            )}
            {tokenSelecionado.montaria && (
              // Tamanho pelo teclado; com o ponteiro, a alça no canto da montaria faz o mesmo.
              <div role="group" aria-label="Tamanho da montaria" className="flex items-center gap-1">
                <button type="button" onClick={() => mudarEscala(tokenSelecionado, -0.25)} aria-label="Diminuir montaria" title="Diminuir"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-sm text-tinta-700 hover:bg-tinta-900/10 hover:text-tinta-900 focus-visible:outline-2 focus-visible:outline-tinta-900">
                  <Icone nome="menos" className="h-4 w-4" />
                </button>
                <span className="w-12 text-center font-datilo text-sm" aria-live="polite">{tokenSelecionado.escala.toLocaleString('pt-BR')}×</span>
                <button type="button" onClick={() => mudarEscala(tokenSelecionado, 0.25)} aria-label="Aumentar montaria" title="Aumentar"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-sm text-tinta-700 hover:bg-tinta-900/10 hover:text-tinta-900 focus-visible:outline-2 focus-visible:outline-tinta-900">
                  <Icone nome="mais" className="h-4 w-4" />
                </button>
              </div>
            )}
            {(souMestre || tokenSelecionado.montaria) && (
              <button type="button" onClick={() => removerToken(tokenSelecionado)} aria-label="Remover token" title="Remover token"
                className="inline-flex h-10 w-10 items-center justify-center rounded-sm text-tinta-700 hover:bg-tinta-900/10 hover:text-tinta-900 focus-visible:outline-2 focus-visible:outline-tinta-900">
                <Icone nome="lixeira" className="h-4 w-4" />
              </button>
            )}
          </Folha>
        </div>
      )}

      {erro && (
        <div role="alert" className="absolute right-3 bottom-3 flex max-w-xs items-start gap-3 rounded-sm border border-carimbo-300/50 bg-carimbo-800/90 px-3 py-2 text-sm text-carimbo-100" {...pararPropagacao}>
          <span className="min-w-0 flex-1">{erro}</span>
          <button type="button" onClick={() => setErro(null)} className="shrink-0 text-xs font-bold text-carimbo-100 underline underline-offset-2">Dispensar</button>
        </div>
      )}

      <div role="toolbar" aria-label="Zoom" className="absolute bottom-3 left-3 flex items-center gap-1 rounded-[4px] border border-arquivo-700 bg-arquivo-900/95 p-1 shadow-[0_8px_20px_-10px_rgb(0_0_0/0.9)]" {...pararPropagacao}>
        <BotaoBarra icone="zoomMenos" rotulo="Diminuir zoom" onClick={() => zoomNoCentro(1 / 1.25)} desabilitado={!mapa} />
        <BotaoBarra icone="zoomMais" rotulo="Aumentar zoom" onClick={() => zoomNoCentro(1.25)} desabilitado={!mapa} />
        <BotaoBarra icone="ajustar" rotulo="Ajustar mapa à tela" onClick={() => tamanho && ajustar(tamanho.largura, tamanho.altura)} desabilitado={!tamanho} />
        <BotaoBarra icone="telaCheia" rotulo="Tela cheia" onClick={alternarTelaCheia} />
        <span className="px-2 font-datilo text-sm text-grafite-300"><span className="sr-only">Nível de zoom: </span>{Math.round(visao.escala * 100)}%</span>
      </div>
    </section>
  )
}
