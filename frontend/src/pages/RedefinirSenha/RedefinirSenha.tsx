import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { useAtrasado } from '../../hooks/useAtrasado'
import { api, mensagemDeErro } from '../../services/api'
import { Alerta, Spinner } from '../../components/ui/Feedback'
import { CampoSenhaNova } from '../../components/ui/CampoSenhaNova'
import { classeBotaoTinta, classeLinkPapel } from '../../components/ui/estilosArquivo'
import { LayoutAuth } from '../Login/LayoutAuth'

function FormRedefinir({ token }: { token: string }) {
  const { sair } = useAuth()
  const navigate = useNavigate()
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const mostrarSpinner = useAtrasado(enviando)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    setErro(null)
    setEnviando(true)
    try {
      await api('/auth/redefinir-senha', { method: 'POST', body: { token, senhaNova: senha } })
      // Quem estiver logado aqui sai, mesmo que seja outra conta: senão /login desviaria para as mesas.
      sair()
      navigate('/login', { replace: true, state: { aviso: 'Senha trocada. Entre com a nova.' } })
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <CampoSenhaNova rotulo="Senha nova" valor={senha} onChange={setSenha} />
      {erro && <Alerta tom="papel" mensagem={erro} />}
      <button type="submit" disabled={enviando} className={`${classeBotaoTinta} w-full`}>
        {mostrarSpinner && <Spinner tamanho="sm" />}
        {enviando ? 'Trocando...' : 'Trocar senha'}
      </button>
    </form>
  )
}

export default function RedefinirSenha() {
  const { hash, pathname, state } = useLocation()
  // O token sai da barra de endereço na hora e fica no estado do histórico, que resiste ao recarregar desta aba.
  if (hash) return <Navigate to={pathname} replace state={{ token: hash.slice(1) }} />
  const token = (state as { token?: string } | null)?.token

  return (
    <LayoutAuth titulo="Criar outra senha" subtitulo="Ao trocar, sua conta sai de todos os aparelhos." rodape={
      <>
        O link não funciona?{' '}
        <Link to="/esqueci-senha" className={classeLinkPapel}>Pedir outro</Link>
      </>
    }>
      {token
        ? <FormRedefinir key={token} token={token} />
        : <Alerta tom="papel" mensagem="Este endereço está sem o link de troca. Abra o link inteiro que chegou por email ou peça outro." />}
    </LayoutAuth>
  )
}
