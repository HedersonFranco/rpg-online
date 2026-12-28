import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { useAtrasado } from '../../hooks/useAtrasado'
import { mensagemDeErro } from '../../services/api'
import { Alerta, Spinner } from '../../components/ui/Feedback'
import { classeBotaoTinta, classeCampo, classeLinkPapel, classeRotulo } from '../../components/ui/estilosArquivo'
import { LayoutAuth } from './LayoutAuth'

export default function Login() {
  const { entrar } = useAuth()
  const location = useLocation()
  const aviso = (location.state as { aviso?: string } | null)?.aviso
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      await entrar(email.trim(), senha)
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }

  return (
    <LayoutAuth titulo="Entrar" subtitulo="Acesse suas mesas de Ordem Paranormal e da quinta edição (5E)." rodape={
      <>
        Não tem conta?{' '}
        <Link to="/cadastro" state={location.state} className={classeLinkPapel}>Criar conta</Link>
      </>
    }>
      <p id="aviso-login" role="status" className="text-sm font-bold text-tinta-900 not-empty:mb-4">{aviso}</p>
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label htmlFor="email" className={classeRotulo}>Email</label>
          {/* Com aviso, o foco vem para cá: a região nasce já com o texto, e é o campo que o faz ser lido. */}
          <input id="email" type="email" autoComplete="email" required maxLength={254} value={email}
            autoFocus={!!aviso} aria-describedby={aviso && 'aviso-login'}
            onChange={(e) => setEmail(e.target.value)} disabled={enviando} className={classeCampo} />
        </div>
        <div>
          <label htmlFor="senha" className={classeRotulo}>Senha</label>
          <input id="senha" type="password" autoComplete="current-password" required value={senha}
            onChange={(e) => setSenha(e.target.value)} disabled={enviando} className={classeCampo} />
          <p className="mt-2 text-right text-sm">
            <Link to="/esqueci-senha" state={{ ...location.state, email: email.trim() }} className={classeLinkPapel}>Esqueci a senha</Link>
          </p>
        </div>
        {erro && <Alerta tom="papel" mensagem={erro} />}
        <button type="submit" disabled={enviando} className={`${classeBotaoTinta} w-full`}>
          {mostrarSpinner && <Spinner tamanho="sm" />}
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </LayoutAuth>
  )
}
