import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth, useUsuarioLogado } from '../../hooks/useAuth'
import { useRecurso } from '../../hooks/useRecurso'
import { useVideoChamada } from '../../hooks/useVideoChamada'
import { preferenciaBooleana, usePreferencia } from '../../hooks/usePreferencia'
import { NOME_SISTEMA, type Membro, type SalaDetalhe, type Usuario } from '../../services/tipos'
import { Alerta, Carregando } from '../../components/ui/Feedback'
import { focarDepois } from '../../components/FichaDnd/comum'
import { Abas, type Aba } from '../../components/ui/Abas'
import { ConfirmacaoProvider } from '../../components/ui/ConfirmacaoProvider'
import { PastaDeFolhas, type Folha } from '../../components/ui/PastaDeFolhas'
import { Icone, type NomeIcone } from '../../components/ui/Icone'
import {
  classeAbaPasta,
  classeBotaoArquivo,
  classeBotaoIconeArquivo,
  classeLinkArquivo,
  condensado,
} from '../../components/ui/estilosArquivo'
import { AreaMapa } from '../../components/MapaToken/AreaMapa'
import { GerenciarMapas } from '../../components/MapaToken/GerenciarMapas'
import { AvisoCamera, ControlesCamera, FaixaVideo } from '../../components/Video/FaixaVideo'
import { BarraTurno } from '../../components/TurnoTracker/BarraTurno'
import { PainelFicha, type VisaoPainelFicha } from '../../components/FichaOrdemParanormal/PainelFicha'
import { PainelChat } from '../../components/Chat/PainelChat'
import { PainelNpcs } from '../../components/Npc/PainelNpcs'
import { PainelMembros } from '../../components/Membros/PainelMembros'
import { PainelMontarias } from '../../components/Montaria/PainelMontarias'
import { SalaSocketProvider } from '../../hooks/SalaSocketProvider'
import { useEventoSocket, useSalaSocket } from '../../hooks/useSocket'
import { BotaoConvite } from './BotaoConvite'

const ROTULO_CONEXAO = {
  conectando: { texto: 'Conectando...', cor: 'bg-grafite-400' },
  conectado: { texto: 'Ao vivo', cor: 'bg-sinal-vivo' },
  reconectando: { texto: 'Reconectando...', cor: 'bg-kraft-400 animate-pulse motion-reduce:animate-none' },
} as const

function IndicadorConexao() {
  const { status } = useSalaSocket()
  const { texto, cor } = ROTULO_CONEXAO[status]
  return (
    <span role="status" aria-label={`Conexão: ${texto}`} className="inline-flex items-center gap-1.5 text-xs text-grafite-300">
      <span className={`h-2 w-2 rounded-full ${cor}`} aria-hidden="true" />
      {texto}
    </span>
  )
}

type AbaPainel = 'ficha' | 'chat' | 'montarias' | 'npcs' | 'membros'

type CentroDoMapa = () => { x: number; y: number } | null

const ABAS_PAINEL: (Aba<AbaPainel> & { icone: NomeIcone; texto: string })[] = [
  { chave: 'ficha', rotulo: 'Ficha', texto: 'Ficha', icone: 'fichas' },
  { chave: 'chat', rotulo: 'Chat', texto: 'Chat', icone: 'chat' },
  { chave: 'montarias', rotulo: 'Montarias', texto: 'Montarias', icone: 'montaria' },
  { chave: 'npcs', rotulo: 'NPCs', texto: 'NPCs', icone: 'npcs' },
  { chave: 'membros', rotulo: 'Membros', texto: 'Membros', icone: 'membros' },
]

// NPCs são ferramenta do mestre; Membros (expulsar/banir/papel) é só do dono.
const abasDoPainel = (souMestre: boolean, souDono: boolean) =>
  ABAS_PAINEL.filter((a) => (a.chave !== 'npcs' || souMestre) && (a.chave !== 'membros' || souDono))

// Nome da aba conforme a largura do painel (container query na linha das abas): com tudo escrito não
// cabe em 380px a partir de 4 abas. Abaixo do limite de cada quantidade, a ativa fica com o nome e as
// outras só com o ícone; com 5 e o painel bem estreito, todas só com o ícone. O nome continua para o
// leitor de tela (sr-only) e no title. Limites medidos no navegador (área interna da linha, sem os 16px
// de margem): tudo escrito pede 333px com 3 abas, 414px com 4 e 530px com 5; a ativa escrita com 5, 319px.
const ROTULO_POR_QUANTIDADE: Record<number, string> = {
  3: 'sr-only group-aria-selected:not-sr-only @min-[21.25rem]:not-sr-only',
  4: 'sr-only group-aria-selected:not-sr-only @min-[26.25rem]:not-sr-only',
  5: 'sr-only @min-[20.25rem]:group-aria-selected:not-sr-only @min-[33.5rem]:not-sr-only',
}

// Divisões prontas da mesa (no lugar de arrastar bordas): cada botão do cabeçalho é um desenho da tela.
type Divisao = 'padrao' | 'cameras' | 'ficha' | 'semBarras'
const DIVISOES: { chave: Divisao; rotulo: string; icone: NomeIcone }[] = [
  { chave: 'padrao', rotulo: 'Padrão: mapa, câmeras e painel', icone: 'divisaoPadrao' },
  { chave: 'cameras', rotulo: 'Câmeras maiores, mapa menor', icone: 'divisaoCameras' },
  { chave: 'ficha', rotulo: 'Painel da ficha maior', icone: 'divisaoFicha' },
  { chave: 'semBarras', rotulo: 'Mapa maior e câmeras, sem barras laterais', icone: 'divisaoSemBarras' },
]
const preferenciaDivisao = (salvo: unknown) => DIVISOES.find((d) => d.chave === salvo)?.chave ?? 'padrao'

function BotoesDivisao({ ativa, onEscolher }: { ativa: Divisao; onEscolher: (divisao: Divisao) => void }) {
  return (
    <div role="group" aria-label="Divisão da mesa" className="flex items-center gap-1">
      {DIVISOES.map(({ chave, rotulo, icone }) => (
        <button key={chave} type="button" onClick={() => onEscolher(chave)} aria-pressed={chave === ativa} aria-label={rotulo} title={rotulo}
          className={classeBotaoIconeArquivo}>
          <Icone nome={icone} className="h-5 w-5" />
        </button>
      ))}
    </div>
  )
}

// Coluna direita: uma pasta aberta com abas. Recolhida, sobra uma faixa com os atalhos.
function PainelDireito({ sala, usuario, souMestre, aberto, largo, aba, onAbrir, onRecolher, visaoFicha, onVisaoFicha, centroDoMapa }: {
  sala: SalaDetalhe
  souMestre: boolean
  usuario: Usuario
  aberto: boolean
  largo: boolean
  aba: AbaPainel
  onAbrir: (aba: AbaPainel) => void
  onRecolher: () => void
  visaoFicha: VisaoPainelFicha
  onVisaoFicha: (visao: VisaoPainelFicha) => void
  centroDoMapa: CentroDoMapa
}) {
  if (!aberto) {
    return (
      <PastaDeFolhas lado="direita" rotulo="Painel lateral (recolhido)" onEscolher={onAbrir}
        folhas={abasDoPainel(souMestre, sala.donoId === usuario.id).map(({ chave, texto, icone }) => ({ chave, rotulo: texto, icone }))} />
    )
  }
  const abas = abasDoPainel(souMestre, sala.donoId === usuario.id)
  const abaAtiva = abas.find((a) => a.chave === aba) ?? abas[0]
  const classeRotulo = ROTULO_POR_QUANTIDADE[abas.length] ?? ''
  const abasComIcone = abas.map(({ chave, texto, icone }) => ({
    chave,
    titulo: texto,
    rotulo: (
      <span className="inline-flex items-center gap-1.5">
        <Icone nome={icone} className="h-4 w-4 shrink-0" />
        <span className={classeRotulo}>{texto}</span>
      </span>
    ),
  }))
  return (
    <aside aria-label="Painel lateral" data-reserva={`folha-${abaAtiva.chave}`} className={`relative flex shrink-0 flex-col border-l border-arquivo-700 bg-arquivo-850 ${largo ? 'w-[clamp(512px,40vw,640px)]' : 'w-[380px]'}`}>
      <div className="@container flex shrink-0 items-end gap-1 border-b-2 border-kraft-500 px-2 pt-2">
        <button type="button" onClick={onRecolher} aria-label="Recolher painel" title="Recolher painel"
          className="mb-1 flex h-8 w-8 items-center justify-center rounded-[3px] text-grafite-300 hover:bg-arquivo-800 hover:text-kraft-300 focus-visible:outline-2 focus-visible:outline-kraft-400">
          <Icone nome="recolher" className="h-4 w-4" />
        </button>
        <Abas abas={abasComIcone} ativa={abaAtiva.chave} onTrocar={onAbrir} rotulo="Painel lateral" idBase="painel"
          classeAba={(ativa) => `group ${classeAbaPasta(ativa)}`} />
      </div>
      <div role="tabpanel" id="painel-painel" aria-labelledby={`painel-aba-${abaAtiva.chave}`} data-reserva={`painel-aba-${abaAtiva.chave}`} className="min-h-0 flex-1 overflow-y-auto p-4">
        <h2 className="sr-only">{abaAtiva.texto}</h2>
        {abaAtiva.chave === 'ficha' && <PainelFicha sala={sala} usuario={usuario} visao={visaoFicha} onVisao={onVisaoFicha} />}
        {abaAtiva.chave === 'chat' && <PainelChat salaId={sala.id} />}
        {abaAtiva.chave === 'montarias' && (
          <PainelMontarias salaId={sala.id} usuarioId={usuario.id} souMestre={souMestre} centroDoMapa={centroDoMapa} />
        )}
        {abaAtiva.chave === 'npcs' && <PainelNpcs salaId={sala.id} sistema={sala.sistema} />}
        {abaAtiva.chave === 'membros' && <PainelMembros sala={sala} usuario={usuario} />}
      </div>
    </aside>
  )
}

// Régua recolhida: uma faixa fina que ainda diz de quem é a vez, para o combate não sumir junto.
function ReguaRecolhida({ onAbrir }: { onAbrir: () => void }) {
  const { combate } = useSalaSocket()
  const ativo = combate?.ordem[combate.indiceAtivo]
  return (
    <div className="flex h-9 shrink-0 items-center gap-3 border-t border-arquivo-700 bg-arquivo-950 px-3">
      <button type="button" id="abrir-regua" onClick={onAbrir} className={`${classeBotaoIconeArquivo} h-7 w-auto gap-1.5 px-2 text-xs`}>
        <Icone nome="recolher" className="h-4 w-4 -rotate-90" /> Vídeo e turno
      </button>
      {combate && ativo && (
        <p className="truncate text-xs text-grafite-100">
          Rodada {combate.rodada} · vez de <strong className="font-bold text-kraft-300">{ativo.nome}</strong>
        </p>
      )}
    </div>
  )
}

// De quem é a vez, para o leitor de tela. Fica sempre na página: a régua pode estar recolhida, e uma região que nasce
// junto com o combate não é anunciada.
function AnuncioDoTurno({ usuarioId }: { usuarioId: string }) {
  const { combate } = useSalaSocket()
  const ativo = combate?.ordem[combate.indiceAtivo]
  return (
    <p role="status" className="sr-only">
      {combate && ativo && `Rodada ${combate.rodada}, ${ativo.usuarioId === usuarioId ? 'sua vez' : 'vez'}: ${ativo.nome}`}
    </p>
  )
}

function TelaCentral({ children }: { children: ReactNode }) {
  return <main className="mundo-arquivo flex items-center justify-center px-4"><div className="w-full max-w-md">{children}</div></main>
}

export default function Sala() {
  const { id } = useParams()
  const { estado, recarregar } = useRecurso<SalaDetalhe>(`/salas/${id}`)

  if (estado.tipo === 'carregando') return <TelaCentral><Carregando texto="Abrindo a mesa..." /></TelaCentral>
  if (estado.tipo === 'erro') {
    return (
      <TelaCentral>
        {estado.status === 404 ? (
          <Alerta tom="arquivo" mensagem="Mesa não encontrada — ou você não faz parte dela." />
        ) : (
          <Alerta tom="arquivo" mensagem={estado.mensagem} onTentarNovamente={recarregar} />
        )}
        <Link to="/salas" className={`mt-4 inline-block text-sm ${classeLinkArquivo}`}>Voltar para suas mesas</Link>
      </TelaCentral>
    )
  }
  const mesa = (
    <SalaSocketProvider salaId={estado.dados.id}>
      <ConfirmacaoProvider>
        <Mesa sala={estado.dados} />
      </ConfirmacaoProvider>
    </SalaSocketProvider>
  )
  // O tema envolve também o diálogo de confirmação, que é irmão da mesa. `contents`: não cria caixa no layout.
  return <div className={`${estado.dados.sistema === 'DND_2024' ? 'mundo-fantasia' : 'mundo-arquivo'} contents`}>{mesa}</div>
}

type Vista = 'mesa' | 'mapas'
const VISTAS: Folha<Vista>[] = [
  { chave: 'mesa', rotulo: 'Mesa', icone: 'mesa' },
  { chave: 'mapas', rotulo: 'Mapas', icone: 'mapa' },
]

function Mesa({ sala: salaInicial }: { sala: SalaDetalhe }) {
  const usuario = useUsuarioLogado()
  const { sair } = useAuth()
  const { aviso, limparAviso } = useSalaSocket()
  const navigate = useNavigate()
  // Membros ao vivo: entrou alguém, trocou papel, saiu alguém — a mesa inteira (vídeo, ficha, turno) acompanha.
  const [membros, setMembros] = useState<Membro[]>(salaInicial.membros)
  const sala = { ...salaInicial, membros }
  useEventoSocket<{ membros: Membro[] }>('sala:membros', ({ membros: novos }) => setMembros(novos))
  // Expulso, banido, saiu (em outra aba) ou mesa apagada: volta pra lista de mesas com o aviso.
  useEventoSocket<{ salaId: string; motivo: 'expulso' | 'banido' | 'saiu' | 'apagada' }>('sala:removido', ({ salaId, motivo }) => {
    if (salaId !== salaInicial.id) return
    navigate('/salas', {
      replace: true,
      state: {
        negado: motivo === 'banido' || motivo === 'expulso',
        aviso: motivo === 'apagada'
          ? `A mesa "${salaInicial.nome}" foi apagada${salaInicial.donoId === usuario.id ? '' : ' pelo dono'}.`
          : motivo === 'banido'
            ? `Você foi banido de "${salaInicial.nome}" pelo dono da mesa.`
            : motivo === 'saiu'
              ? `Você saiu de "${salaInicial.nome}".`
              : `Você foi removido de "${salaInicial.nome}" pelo dono da mesa.`,
      },
    })
  })
  const video = useVideoChamada()
  const [vista, setVista] = useState<Vista>('mesa')
  const [painelAberto, setPainelAberto] = usePreferencia('mesa:painelAberto', preferenciaBooleana(true))
  const [reguaAberta, setReguaAberta] = usePreferencia('mesa:reguaAberta', preferenciaBooleana(true))
  const [divisao, setDivisao] = usePreferencia('mesa:divisao', preferenciaDivisao)
  const [abaPainel, setAbaPainel] = useState<AbaPainel>('ficha')
  const [visaoFicha, setVisaoFicha] = useState<VisaoPainelFicha>(null)
  // O mapa diz onde fica o ponto livre no centro da vista; a aba Montarias usa no "Pôr no mapa".
  const centroDoMapa = useRef<CentroDoMapa | null>(null)
  const registrarCentro = useCallback((centro: CentroDoMapa | null) => { centroDoMapa.current = centro }, [])
  const lerCentroDoMapa = useCallback(() => centroDoMapa.current?.() ?? null, [])

  function abrirPainel(aba: AbaPainel) {
    setAbaPainel(aba)
    setPainelAberto(true)
  }
  // A tela fica igual ao desenho do botão: o que estava recolhido volta.
  function escolherDivisao(nova: Divisao) {
    setDivisao(nova)
    setPainelAberto(true)
    setReguaAberta(true)
  }
  function recolherPainel() {
    setPainelAberto(false)
  }
  const souMestre = sala.membros.some((m) => m.usuarioId === usuario.id && m.papel === 'MESTRE')
  const semBarras = divisao === 'semBarras'
  const camerasMaiores = divisao === 'cameras'
  // Só o mestre alterna para os mapas (material de preparo); o jogador sempre vê a mesa.
  // Sem as barras não há por onde voltar de "Mapas", então vale a mesa.
  const vistaEfetiva = souMestre && !semBarras ? vista : 'mesa'

  return (
    <div className="mundo-arquivo flex h-full flex-col">
      <title>{sala.nome}</title>
      <p className="bg-kraft-700 px-4 py-1.5 text-center text-xs text-papel-50 xl:hidden">
        A mesa foi feita para telas a partir de 1280px de largura. Em telas menores, role para os lados.
      </p>
      <div className="min-h-0 flex-1 overflow-x-auto">
        {/* relative + overflow-clip: nada aqui dentro cria sobra de rolagem (um rótulo sr-only do painel escapava
            para baixo da tela e a rodinha no fim da ficha arrastava a mesa inteira). clip, não hidden: nem foco rola. */}
        <div className="relative flex h-full min-w-[1280px] flex-col overflow-clip">
          <AnuncioDoTurno usuarioId={usuario.id} />
          <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-arquivo-700 bg-arquivo-950 px-4">
            <div className="flex min-w-0 items-center gap-3">
              <Link to="/salas" className={`inline-flex shrink-0 items-center gap-1 text-sm ${classeLinkArquivo} no-underline`}>
                <Icone nome="voltar" className="h-4 w-4" /> Mesas
              </Link>
              <h1 className={`textura-fibra min-w-0 truncate rounded-[2px] bg-papel-50 px-3 py-1 text-lg leading-tight font-extrabold text-tinta-900 ${condensado}`}>
                {sala.nome}
              </h1>
              <span className={`shrink-0 text-xs font-bold tracking-[0.12em] text-grafite-300 uppercase ${condensado}`}>{NOME_SISTEMA[sala.sistema]}</span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <IndicadorConexao />
              <BotoesDivisao ativa={divisao} onEscolher={escolherDivisao} />
              <ControlesCamera video={video} />
              {sala.donoId === usuario.id && <BotaoConvite sala={sala} />}
              <span className="max-w-40 truncate text-sm text-grafite-300">{usuario.nome}</span>
              <button type="button" onClick={sair} className={classeBotaoArquivo}>
                <Icone nome="sair" className="h-4 w-4" /> Sair
              </button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1">
            {/* Só o mestre tem mais de uma vista; pro jogador a pasta teria uma folha só. */}
            {souMestre && !semBarras && (
              <PastaDeFolhas lado="esquerda" rotulo="Vistas da mesa" comoNavegacao folhas={VISTAS} ativa={vista} onEscolher={setVista} />
            )}
            <div className="@container flex min-w-0 flex-1 flex-col">
              <main data-reserva="folha-mapas" className="flex min-h-0 flex-1 flex-col" aria-label={vistaEfetiva === 'mesa' ? 'Mapa da mesa' : 'Mapas'}>
                {vistaEfetiva === 'mesa' ? (
                  <AreaMapa salaId={sala.id} sistema={sala.sistema} usuarioId={usuario.id} souMestre={souMestre} aoRegistrarCentro={registrarCentro} />
                ) : (
                  <GerenciarMapas salaId={sala.id} souMestre={souMestre} onMostrado={() => setVista('mesa')} />
                )}
              </main>

              {aviso && (
                <div role="alert" data-reserva="mapa" className="flex items-center justify-between gap-3 border-t border-carimbo-300/50 bg-carimbo-800/25 px-4 py-2 text-sm text-carimbo-100">
                  <span>{aviso}</span>
                  <button type="button" onClick={limparAviso} className={`${classeBotaoIconeArquivo} h-8 w-auto px-3 text-xs`}>Dispensar</button>
                </div>
              )}
              <AvisoCamera video={video} />
              {!reguaAberta && <ReguaRecolhida onAbrir={() => focarDepois('recolher-regua', () => setReguaAberta(true))} />}
              {/* Recolhida ou em outra divisão, a régua só muda de classe: desmontar cortaria o áudio dos outros
                  participantes. Câmeras maiores: fotos em grade e o turno embaixo. Nas outras, o turno
                  desce para a segunda linha quando o centro é estreito (ver FaixaVideo). */}
              <div className={`relative shrink-0 border-t border-arquivo-700 bg-arquivo-950 px-3 ${reguaAberta ? 'flex' : 'hidden'} ${
                camerasMaiores ? 'h-[60%] flex-col gap-2 py-2' : 'min-h-24 items-center gap-x-3 gap-y-1 py-1.5 @max-[56.25rem]:flex-wrap'}`}>
                {/* Aba sobre a borda, fora da linha: a régua não tem largura sobrando. */}
                <button type="button" id="recolher-regua" onClick={() => focarDepois('abrir-regua', () => setReguaAberta(false))} aria-label="Recolher vídeo e turno" title="Recolher vídeo e turno"
                  className="absolute right-3 bottom-full z-30 flex h-5 w-9 items-center justify-center rounded-t-[3px] border border-b-0 border-arquivo-700 bg-arquivo-950 text-grafite-300 hover:text-kraft-300 focus-visible:outline-2 focus-visible:outline-kraft-400">
                  <Icone nome="recolher" className="h-3.5 w-3.5 rotate-90" />
                </button>
                <FaixaVideo sala={sala} usuario={usuario} video={video} grade={camerasMaiores} />
                <div className={camerasMaiores ? 'flex shrink-0' : 'contents'}>
                  <BarraTurno salaId={sala.id} usuarioId={usuario.id} souMestre={souMestre} sistema={sala.sistema} />
                </div>
              </div>
            </div>

            {!semBarras && (
              <PainelDireito sala={sala} usuario={usuario} souMestre={souMestre} aberto={painelAberto} largo={divisao === 'ficha'} aba={abaPainel}
                onAbrir={abrirPainel} onRecolher={recolherPainel} visaoFicha={visaoFicha} onVisaoFicha={setVisaoFicha}
                centroDoMapa={lerCentroDoMapa} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
