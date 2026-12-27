import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth, useUsuarioLogado } from '../../hooks/useAuth'
import { useAtrasado } from '../../hooks/useAtrasado'
import { useRecurso } from '../../hooks/useRecurso'
import { api, mensagemDeErro } from '../../services/api'
import { NOME_SISTEMA, type SalaDetalhe, type SalaNaLista, type SalaResumo, type Sistema } from '../../services/tipos'
import { Alerta, Carregando, Spinner } from '../../components/ui/Feedback'
import { Icone } from '../../components/ui/Icone'
import { CarimboPapel, Folha, Pasta, PastaVazia, PlacaGaveta } from '../../components/ui/arquivo'
import { Capa } from '../../components/ui/fantasia'
import { ConfirmacaoProvider } from '../../components/ui/ConfirmacaoProvider'
import { useConfirmar } from '../../components/ui/confirmacaoContext'
import {
  classeBotaoArquivo,
  classeBotaoContorno,
  classeBotaoTinta,
  classeCampo,
  classeLinkArquivo,
  classeRotulo,
  classeSelect,
  classeTituloArquivo,
  condensado,
} from '../../components/ui/estilosArquivo'

// Aceita tanto o código puro quanto o link inteiro (…/convite/<código>).
function extrairCodigoConvite(texto: string) {
  const limpo = texto.trim()
  const marcador = '/convite/'
  const indice = limpo.lastIndexOf(marcador)
  return indice >= 0 ? limpo.slice(indice + marcador.length).replace(/\/+$/, '') : limpo
}

function FormCriarMesa({ mesasComoDono }: { mesasComoDono: number | null }) {
  const navigate = useNavigate()
  const [nome, setNome] = useState('')
  const [sistema, setSistema] = useState<Sistema | ''>('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      const sala = await api<SalaResumo>('/salas', { method: 'POST', body: { nome: nome.trim(), sistema } })
      navigate(`/salas/${sala.id}`)
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div>
        <label htmlFor="nome-mesa" className={classeRotulo}>Nome da mesa</label>
        <input id="nome-mesa" required value={nome} onChange={(e) => setNome(e.target.value)}
          disabled={enviando} className={classeCampo} placeholder="Ex.: Mesa de sexta" />
      </div>
      <div>
        <label htmlFor="sistema" className={classeRotulo}>Sistema de regras</label>
        <select id="sistema" required value={sistema} onChange={(e) => setSistema(e.target.value as Sistema)}
          disabled={enviando} className={classeSelect(sistema === '')}>
          <option value="" disabled>Escolha o sistema</option>
          <option value="ORDEM_PARANORMAL_1">{NOME_SISTEMA.ORDEM_PARANORMAL_1}</option>
          <option value="ORDEM_PARANORMAL_2">{NOME_SISTEMA.ORDEM_PARANORMAL_2}</option>
          <option value="DND_2024">{NOME_SISTEMA.DND_2024}</option>
        </select>
        <p className="mt-1 text-xs text-tinta-700">Não dá pra trocar depois — as fichas herdam o sistema da mesa.</p>
        {/* Sempre na página: o leitor de tela só anuncia o que muda numa região que já existia. */}
        <div role="status">
          {sistema === 'ORDEM_PARANORMAL_2' && (
            <p className="mt-2 text-sm font-bold text-tinta-900">
              Este sistema ainda não tem ficha de personagem. Mapa, vídeo, chat, dados e NPCs funcionam.
            </p>
          )}
        </div>
      </div>
      {mesasComoDono !== null && (
        <p className="text-sm text-tinta-700">
          {mesasComoDono === 0 ? 'Você pode criar até 3 mesas.' : `Você é dono de ${mesasComoDono} de 3 mesas possíveis.`}
        </p>
      )}
      {erro && <Alerta tom="papel" mensagem={erro} />}
      <button type="submit" disabled={enviando} className={`${classeBotaoTinta} w-full sm:w-auto`}>
        {mostrarSpinner && <Spinner tamanho="sm" />}
        {enviando ? 'Criando...' : 'Criar mesa'}
      </button>
    </form>
  )
}

function FormEntrarComConvite() {
  const navigate = useNavigate()
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      const { sala } = await api<{ sala: SalaDetalhe }>('/salas/entrar', {
        method: 'POST',
        body: { token: extrairCodigoConvite(codigo) },
      })
      navigate(`/salas/${sala.id}`)
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div>
        <label htmlFor="convite" className={classeRotulo}>Link ou código do convite</label>
        <input id="convite" required value={codigo} onChange={(e) => setCodigo(e.target.value)}
          disabled={enviando} className={classeCampo} placeholder="Cole aqui o que o mestre te enviou" />
      </div>
      {erro && <Alerta tom="papel" mensagem={erro} />}
      <button type="submit" disabled={enviando} className={`${classeBotaoContorno} w-full sm:w-auto`}>
        {mostrarSpinner && <Spinner tamanho="sm" />}
        {enviando ? 'Entrando...' : 'Entrar na mesa'}
      </button>
    </form>
  )
}

// Aba da pasta: o sistema da mesa, curto o bastante para caber.
const ABA_SISTEMA: Record<Exclude<Sistema, 'DND_2024'>, string> = {
  ORDEM_PARANORMAL_1: 'Ordem Paranormal',
  ORDEM_PARANORMAL_2: 'Ordem Paranormal II · playtest',
}

function PastaDaMesa({ sala, souDono }: { sala: SalaNaLista; souDono: boolean }) {
  const classeLink = 'pasta-gaveta block h-full rounded-[5px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-kraft-300'
  if (sala.sistema === 'DND_2024') {
    return (
      <Link to={`/salas/${sala.id}`} className={`mundo-fantasia ${classeLink}`}>
        <Capa titulo={NOME_SISTEMA[sala.sistema]} className="h-full">
          <p className="font-titulo text-2xl leading-tight font-bold break-words">{sala.nome}</p>
          <div className="flex items-end justify-between gap-3">
            <p className="text-sm leading-tight text-papel-200">
              Aberta em {new Date(sala.createdAt).toLocaleDateString('pt-BR')}
              {souDono && <><br />Criada por você</>}
            </p>
            {sala.papel && <CarimboPapel papel={sala.papel} />}
          </div>
        </Capa>
      </Link>
    )
  }
  return (
    <Link to={`/salas/${sala.id}`} className={classeLink}>
      <Pasta aba={ABA_SISTEMA[sala.sistema]} className="h-full">
        <div className="flex h-full min-h-44 flex-col justify-between gap-4 p-4">
          <p className={`rounded-[2px] bg-papel-50 px-3 py-2.5 text-xl leading-tight font-bold break-words text-tinta-900 shadow-[0_1px_2px_rgb(0_0_0/0.25)] ${condensado}`}>
            {sala.nome}
          </p>
          <div className="flex items-end justify-between gap-3">
            <p className="font-datilo text-sm leading-tight text-tinta-900">
              Aberta em {new Date(sala.createdAt).toLocaleDateString('pt-BR')}
              {souDono && <><br />Criada por você</>}
            </p>
            {sala.papel && <CarimboPapel papel={sala.papel} />}
          </div>
        </div>
      </Pasta>
    </Link>
  )
}

type PropsMesas = { salas: SalaNaLista[]; usuarioId: string; saindo: string | null; onSair: (sala: SalaNaLista) => void }

// O botão de sair fica embaixo da pasta, fora do link. Em colunas, a linha dele existe em todas: as pastas ficam da mesma altura.
function GradeDeMesas({ salas, usuarioId, saindo, onSair }: PropsMesas) {
  const temSair = salas.some((s) => s.donoId !== usuarioId)
  return (
    <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {salas.map((sala) => (
        <li key={sala.id} className={temSair ? 'grid sm:grid-rows-[1fr_2.75rem]' : ''}>
          <PastaDaMesa sala={sala} souDono={sala.donoId === usuarioId} />
          {sala.donoId !== usuarioId && (
            <button type="button" onClick={() => onSair(sala)} disabled={saindo !== null}
              aria-label={`Sair desta mesa: ${sala.nome}`} className={`min-h-11 justify-self-start text-sm disabled:opacity-60 ${classeLinkArquivo}`}>
              {saindo === sala.id ? 'Saindo...' : 'Sair desta mesa'}
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

// Um jogo só: a grade direto, sem título. Com os dois, uma seção para cada (as duas edições de Ordem
// ficam juntas: a aba da pasta já diz qual é).
function MesasPorSistema({ salas, ...resto }: PropsMesas) {
  const fantasia = salas.filter((s) => s.sistema === 'DND_2024')
  const ordem = salas.filter((s) => s.sistema !== 'DND_2024')
  if (!fantasia.length || !ordem.length) return <GradeDeMesas salas={salas} {...resto} />
  const classeTitulo = 'mb-5 border-b border-arquivo-700 pb-2 text-2xl leading-none text-kraft-300'
  return (
    <div className="space-y-12">
      <section aria-labelledby="titulo-ordem">
        <h2 id="titulo-ordem" className={`${classeTitulo} ${classeTituloArquivo}`}>Ordem Paranormal</h2>
        <GradeDeMesas salas={ordem} {...resto} />
      </section>
      <section aria-labelledby="titulo-fantasia" className="mundo-fantasia">
        <h2 id="titulo-fantasia" className={`${classeTitulo} font-bold`}>Quinta edição</h2>
        <GradeDeMesas salas={fantasia} {...resto} />
      </section>
    </div>
  )
}

// O diálogo de confirmação fica dentro da raiz da tela: fora dela perderia a fonte do arquivo.
export default function ListaSalas() {
  return (
    <div className="mundo-arquivo">
      <ConfirmacaoProvider><Mesas /></ConfirmacaoProvider>
    </div>
  )
}

function Mesas() {
  const usuario = useUsuarioLogado()
  const { sair } = useAuth()
  const { estado, recarregar, revalidar, atualizar } = useRecurso<SalaNaLista[]>('/salas')
  // Aviso vindo de outra tela (ex.: removido de uma mesa pelo dono). Some ao dispensar.
  const location = useLocation()
  const [aviso, setAviso] = useState((location.state as { aviso?: string; negado?: boolean } | null) ?? {})
  const mesasComoDono = estado.tipo === 'ok' ? estado.dados.filter((s) => s.donoId === usuario.id).length : null
  const confirmar = useConfirmar()
  const [saindo, setSaindo] = useState<string | null>(null)
  const [erroAoSair, setErroAoSair] = useState<string | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  async function sairDaMesa(sala: SalaNaLista) {
    const ok = await confirmar({
      titulo: `Sair de "${sala.nome}"?`,
      mensagem: 'Suas fichas continuam na mesa, com o mestre. Para voltar, você vai precisar de um convite válido.',
      confirmar: 'Sair da mesa',
    })
    if (!ok) return
    setErroAoSair(null)
    setAviso({})
    setSaindo(sala.id)
    try {
      await api(`/salas/${sala.id}/membros/${sala.membroId}`, { method: 'DELETE' })
      atualizar((lista) => lista.filter((s) => s.id !== sala.id))
      setAviso({ aviso: `Você saiu de "${sala.nome}".` })
      // O botão clicado some junto com a pasta: sem isto, quem usa teclado voltaria ao começo da página.
      titulo.current?.focus()
    } catch (e) {
      setErroAoSair(mensagemDeErro(e))
      revalidar() // a mesa pode ter sido apagada, ou a pessoa já ter saído em outra aba
    } finally {
      setSaindo(null)
    }
  }

  return (
    <>
      <header className="border-b border-arquivo-700 bg-arquivo-950/60">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <PlacaGaveta />
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/conta" title="Sua conta" className={`truncate text-sm ${classeLinkArquivo}`}>
              <span className="sr-only">Sua conta: </span>{usuario.nome}
            </Link>
            <button type="button" onClick={sair} className={classeBotaoArquivo}>
              <Icone nome="sair" className="h-4 w-4" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main data-reserva="titulo-mesas" className="mx-auto max-w-5xl space-y-12 px-4 pt-8 pb-16 sm:pt-12">
        {/* Sempre na página, senão a mudança não é anunciada. Vermelho só quando a pessoa perdeu o acesso. */}
        <div role={aviso.negado ? 'alert' : 'status'} className="empty:mb-0">
          {aviso.aviso && <div className={`flex items-start justify-between gap-4 rounded-sm border px-4 py-3 text-sm ${aviso.negado ? 'border-carimbo-300/50 bg-carimbo-800/25 text-carimbo-100' : 'border-kraft-600 bg-arquivo-850 text-grafite-100'}`}>
            <span>{aviso.aviso}</span>
            <button type="button" onClick={() => setAviso({})} className="shrink-0 text-xs font-bold underline underline-offset-2">Dispensar</button>
          </div>}
        </div>
        <section aria-labelledby="titulo-mesas">
          <div className="mb-8 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 id="titulo-mesas" ref={titulo} tabIndex={-1} className={`focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-kraft-300 text-5xl leading-none sm:text-6xl ${classeTituloArquivo}`}>Suas mesas</h1>
            {estado.tipo === 'ok' && estado.dados.length > 0 && (
              <p className="text-sm text-grafite-300">
                {estado.dados.length === 1 ? '1 mesa no arquivo' : `${estado.dados.length} mesas no arquivo`}
              </p>
            )}
          </div>
          {erroAoSair && <div className="mb-8"><Alerta tom="arquivo" mensagem={erroAoSair} /></div>}
          {estado.tipo === 'carregando' && <Carregando texto="Carregando suas mesas..." />}
          {estado.tipo === 'erro' && <Alerta tom="arquivo" mensagem={estado.mensagem} onTentarNovamente={recarregar} />}
          {estado.tipo === 'ok' && estado.dados.length === 0 && (
            <PastaVazia>
              <p className={`text-2xl text-kraft-300 ${classeTituloArquivo}`}>Nenhuma mesa nesta gaveta</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-grafite-300">
                Você ainda não está em nenhuma mesa. Crie uma abaixo ou entre com o convite do seu mestre.
              </p>
            </PastaVazia>
          )}
          {estado.tipo === 'ok' && estado.dados.length > 0 && (
            <MesasPorSistema salas={estado.dados} usuarioId={usuario.id} saindo={saindo} onSair={sairDaMesa} />
          )}
        </section>

        <div className="grid items-start gap-6 md:grid-cols-2">
          <section aria-labelledby="titulo-criar">
            <Folha>
              <h2 id="titulo-criar" className={`mb-5 text-3xl leading-none ${classeTituloArquivo}`}>Criar mesa</h2>
              <FormCriarMesa mesasComoDono={mesasComoDono} />
            </Folha>
          </section>
          <section aria-labelledby="titulo-entrar">
            <Folha>
              <h2 id="titulo-entrar" className={`mb-5 text-3xl leading-none ${classeTituloArquivo}`}>Entrar com convite</h2>
              <FormEntrarComConvite />
            </Folha>
          </section>
        </div>
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-10">
        <Link to="/sobre" className={`text-sm ${classeLinkArquivo}`}>Sobre o RPG Online</Link>
      </footer>
    </>
  )
}
