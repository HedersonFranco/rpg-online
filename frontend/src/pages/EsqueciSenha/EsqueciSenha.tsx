import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAtrasado } from '../../hooks/useAtrasado'
import { api, mensagemDeErro } from '../../services/api'
import { Alerta, Spinner } from '../../components/ui/Feedback'
import { classeBotaoTinta, classeCampo, classeLinkPapel, classeRotulo } from '../../components/ui/estilosArquivo'
import { LayoutAuth } from '../Login/LayoutAuth'

export default function EsqueciSenha() {
  const location = useLocation()
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '')
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    const destino = email.trim()
    setErro(null)
    setEnviadoPara(null)
    setEnviando(true)
    try {
      await api('/auth/esqueci-senha', { method: 'POST', body: { email: destino } })
      setEnviadoPara(destino)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <LayoutAuth titulo="Esqueci a senha" subtitulo="Enviamos um link para você criar outra." rodape={
      <>
        Lembrou?{' '}
        <Link to="/login" state={location.state} className={classeLinkPapel}>Entrar</Link>
      </>
    }>
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label htmlFor="email" className={classeRotulo}>Email</label>
          <input id="email" type="email" autoComplete="email" required maxLength={254} value={email}
            onChange={(e) => setEmail(e.target.value)} className={classeCampo} />
        </div>
        {erro && <Alerta tom="papel" mensagem={erro} />}
        {/* Não diz se a conta existe: a resposta é a mesma nos dois casos. */}
        <p role="status" className="text-sm break-words text-tinta-900">
          {enviadoPara && `Se houver uma conta com ${enviadoPara}, o link chega em alguns minutos e vale 1 hora. Não chegou? Olhe o spam ou peça de novo depois de 2 minutos.`}
        </p>
        <button type="submit" disabled={enviando} className={`${classeBotaoTinta} w-full`}>
          {mostrarSpinner && <Spinner tamanho="sm" />}
          {enviando ? 'Enviando...' : 'Enviar link'}
        </button>
      </form>
    </LayoutAuth>
  )
}
