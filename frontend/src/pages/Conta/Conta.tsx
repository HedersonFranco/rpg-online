import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useUsuarioLogado } from '../../hooks/useAuth'
import { useAtrasado } from '../../hooks/useAtrasado'
import { useRecurso } from '../../hooks/useRecurso'
import { api, limparToken, mensagemDeErro, salvarToken } from '../../services/api'
import type { SalaNaLista } from '../../services/tipos'
import { Alerta, Carregando, Spinner } from '../../components/ui/Feedback'
import { Icone } from '../../components/ui/Icone'
import { Folha, PlacaGaveta } from '../../components/ui/arquivo'
import { CampoSenhaNova } from '../../components/ui/CampoSenhaNova'
import { ConfirmacaoProvider } from '../../components/ui/ConfirmacaoProvider'
import { useConfirmar } from '../../components/ui/confirmacaoContext'
import { classeBotaoTinta, classeCampo, classeLinkArquivo, classeRotulo, classeTituloArquivo } from '../../components/ui/estilosArquivo'

// Estes formulários não desligam os campos durante o envio: campo desligado perde o foco, e quem errou a
// senha pelo teclado teria de voltar até ele.

function FormTrocarSenha({ email }: { email: string }) {
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [trocas, setTrocas] = useState(0)
  const [trocada, setTrocada] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const campoAtual = useRef<HTMLInputElement>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    setErro(null)
    setTrocada(false)
    setEnviando(true)
    try {
      const { token } = await api<{ token: string }>('/auth/me/senha', { method: 'PATCH', body: { senhaAtual: atual, senhaNova: nova } })
      salvarToken(token)
      setAtual('')
      setNova('')
      setTrocas((n) => n + 1)
      setTrocada(true)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setEnviando(false)
      campoAtual.current?.focus()
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      {/* Para o gerenciador de senhas saber de qual conta é a senha nova. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label htmlFor="senha-atual" className={classeRotulo}>Senha atual</label>
        <input id="senha-atual" ref={campoAtual} type="password" autoComplete="current-password" required
          value={atual} onChange={(e) => setAtual(e.target.value)} className={classeCampo} />
      </div>
      {/* key: depois de trocar, o checklist volta ao estado de quem ainda não tentou. */}
      <CampoSenhaNova key={trocas} rotulo="Senha nova" valor={nova} onChange={setNova} />
      <p className="text-sm text-tinta-700">Ao trocar, sua conta sai na hora dos outros aparelhos.</p>
      {erro && <Alerta tom="papel" mensagem={erro} />}
      <p role="status" className="text-sm font-bold text-tinta-900">{trocada && 'Senha trocada. Use a nova na próxima vez que entrar.'}</p>
      <button type="submit" disabled={enviando} className={`${classeBotaoTinta} w-full sm:w-auto`}>
        {mostrarSpinner && <Spinner tamanho="sm" />}
        {enviando ? 'Trocando...' : 'Trocar senha'}
      </button>
    </form>
  )
}

// `participantes` conta o dono, que é quem está lendo.
const outros = (sala: SalaNaLista) => sala.participantes - 1
const quemParticipa = (n: number) => (n === 0 ? 'só você' : n === 1 ? 'você e mais 1 pessoa' : `você e mais ${n} pessoas`)

function FormApagarConta({ minhas }: { minhas: SalaNaLista[] }) {
  const confirmar = useConfirmar()
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    setErro(null)
    const mesas = minhas.length === 0 ? '' : minhas.length === 1 ? ` e a mesa "${minhas[0].nome}"` : ` e as suas ${minhas.length} mesas`
    const ok = await confirmar({
      titulo: 'Apagar sua conta?',
      mensagem: `Sua conta${mesas} ${mesas ? 'serão apagadas' : 'será apagada'} agora. Isso não tem volta.`,
      confirmar: 'Apagar conta',
    })
    if (!ok) return
    setEnviando(true)
    try {
      await api('/auth/me', { method: 'DELETE', body: { senha } })
      // Recarrega em "/": encerrar a sessão por dentro faria a RotaProtegida desviar para o login antes.
      limparToken()
      window.location.replace('/')
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
      campo.current?.focus()
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4 border-t border-papel-300 pt-5">
      <div>
        <label htmlFor="senha-apagar" className={classeRotulo}>Sua senha, para confirmar</label>
        <input id="senha-apagar" ref={campo} type="password" autoComplete="current-password" required
          value={senha} onChange={(e) => setSenha(e.target.value)} className={classeCampo} />
      </div>
      {erro && <Alerta tom="papel" mensagem={erro} />}
      <button type="submit" disabled={enviando} className={`${classeBotaoTinta} w-full sm:w-auto`}>
        {mostrarSpinner && <Spinner tamanho="sm" />}
        {enviando ? 'Apagando...' : 'Apagar minha conta'}
      </button>
    </form>
  )
}

function ApagarConta({ usuarioId }: { usuarioId: string }) {
  const { estado, recarregar } = useRecurso<SalaNaLista[]>('/salas')
  // Sem a lista não há formulário: ninguém apaga a conta sem ver quais mesas vão junto.
  if (estado.tipo === 'carregando') return <Carregando tom="papel" texto="Conferindo suas mesas..." />
  if (estado.tipo === 'erro') return <Alerta tom="papel" mensagem={estado.mensagem} onTentarNovamente={recarregar} />
  const minhas = estado.dados.filter((s) => s.donoId === usuarioId)

  return (
    <div className="space-y-5 text-sm text-tinta-700">
      <div>
        <h3 className={classeRotulo}>O que é apagado</h3>
        {minhas.length > 0 && (
          <>
            <p>As mesas que você criou, com fichas, mapas, NPCs e mensagens de todo mundo:</p>
            <ul className="my-3 divide-y divide-papel-300 border-y border-papel-300">
              {minhas.map((sala) => (
                <li key={sala.id} className="py-2">
                  <span className="block font-bold break-words text-tinta-900">{sala.nome}</span>
                  {quemParticipa(outros(sala))}
                </li>
              ))}
            </ul>
            {minhas.some((s) => outros(s) > 0) && (
              <p className="mb-3 font-bold text-tinta-900">Avise o grupo antes: a mesa some para todos na mesma hora.</p>
            )}
          </>
        )}
        <p>Seu nome, seu email, as mensagens que você escreveu em qualquer mesa e as fotos das suas fichas.</p>
      </div>
      <div>
        <h3 className={classeRotulo}>O que fica</h3>
        <p>
          Nas mesas de outras pessoas, inclusive nas que você já deixou, suas fichas (sem a foto) e montarias passam para o
          dono da mesa. Mapas e NPCs que você pôs nelas também ficam.
        </p>
      </div>
      <FormApagarConta minhas={minhas} />
    </div>
  )
}

export default function Conta() {
  const usuario = useUsuarioLogado()
  return (
    <div className="mundo-arquivo">
      <header className="border-b border-arquivo-700 bg-arquivo-950/60">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <PlacaGaveta />
          <Link to="/salas" className={`inline-flex min-h-10 items-center gap-1 text-sm ${classeLinkArquivo}`}>
            <Icone nome="voltar" className="h-4 w-4" /> Suas mesas
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-8 pb-16 sm:pt-12">
        <h1 className={`text-5xl leading-none sm:text-6xl ${classeTituloArquivo}`}>Sua conta</h1>
        <p className="mt-3 mb-8 text-sm break-words text-grafite-300">{usuario.nome} · {usuario.email}</p>
        <div className="grid items-start gap-6 md:grid-cols-2">
          <section aria-labelledby="titulo-senha">
            <Folha>
              <h2 id="titulo-senha" className={`mb-5 text-3xl leading-none ${classeTituloArquivo}`}>Trocar senha</h2>
              <FormTrocarSenha email={usuario.email} />
            </Folha>
          </section>
          <section aria-labelledby="titulo-apagar">
            <Folha>
              <h2 id="titulo-apagar" className={`mb-5 text-3xl leading-none ${classeTituloArquivo}`}>Apagar conta</h2>
              <ConfirmacaoProvider>
                <ApagarConta usuarioId={usuario.id} />
              </ConfirmacaoProvider>
            </Folha>
          </section>
        </div>
      </main>
    </div>
  )
}
