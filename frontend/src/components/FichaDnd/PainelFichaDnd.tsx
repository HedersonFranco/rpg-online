import { useState } from 'react'
import { useAtrasado } from '../../hooks/useAtrasado'
import { useRecurso } from '../../hooks/useRecurso'
import { useAoResincronizar, useEventoSocket } from '../../hooks/useSocket'
import { api, mensagemDeErro } from '../../services/api'
import type { FichaDnd } from '../../services/tipos'
import type { PropsPainel } from '../FichaOrdemParanormal/PainelFicha'
import { Pasta, PastaVazia } from '../ui/arquivo'
import { useConfirmar } from '../ui/confirmacaoContext'
import { Alerta, Carregando, Spinner } from '../ui/Feedback'
import { Icone } from '../ui/Icone'
import { classeBotaoIconeArquivo, classeBotaoKraft, classeLinkArquivo, classeTituloArquivo, condensado } from '../ui/estilosArquivo'
import { descreverClasses, focarDepois } from './comum'
import { FormNovoPersonagem } from './formularios'
import { VisaoFichaDnd } from './VisaoFichaDnd'

// Mesmo funcionamento do painel de Ordem Paranormal (lista, criação, uma ficha), com a ficha da quinta edição.
export function PainelFichaDnd({ sala, usuario, visao, onVisao }: PropsPainel) {
  const { estado, recarregar, revalidar, atualizar } = useRecurso<FichaDnd[]>(`/salas/${sala.id}/fichas`)

  // Criar também emite este evento, que pode chegar antes ou depois da resposta: a mesma ficha nunca entra duas vezes.
  const guardar = (ficha: FichaDnd) =>
    atualizar((lista) => (lista.some((f) => f.id === ficha.id) ? lista.map((f) => (f.id === ficha.id ? ficha : f)) : [...lista, ficha]))
  const tirar = (fichaId: string) => atualizar((lista) => lista.filter((f) => f.id !== fichaId))

  useEventoSocket<{ ficha: FichaDnd }>('ficha:atualizada', ({ ficha }) => guardar(ficha))
  useEventoSocket<{ fichaId: string }>('ficha:removida', ({ fichaId }) => tirar(fichaId))
  useAoResincronizar(revalidar)

  if (estado.tipo === 'carregando') return <Carregando texto="Carregando personagens..." />
  if (estado.tipo === 'erro') return <Alerta tom="arquivo" mensagem={estado.mensagem} onTentarNovamente={recarregar} />

  const fichas = estado.dados
  const souMestre = sala.membros.some((m) => m.usuarioId === usuario.id && m.papel === 'MESTRE')
  const nomeDono = (usuarioId: string) =>
    usuarioId === usuario.id ? 'você' : sala.membros.find((m) => m.usuarioId === usuarioId)?.usuario.nome ?? '—'

  const propria = fichas.find((f) => f.usuario_id === usuario.id)
  const efetiva = visao ?? (propria ? { fichaId: propria.id } : 'lista')
  const ativa = typeof efetiva === 'object' ? fichas.find((f) => f.id === efetiva.fichaId) : undefined

  if (efetiva === 'nova') {
    return (
      <FormNovoPersonagem salaId={sala.id} onCancelar={() => onVisao('lista')}
        // O formulário é mais alto que a ficha: sem o foco no nome, ela abriria rolada para baixo.
        onCriada={(nova) => focarDepois(`ficha-${nova.id}-nome`, () => { guardar(nova); onVisao({ fichaId: nova.id }) })} />
    )
  }
  if (!ativa) {
    return <ListaPersonagens fichas={fichas} nomeDono={nomeDono} onAbrir={(fichaId) => onVisao({ fichaId })} onNova={() => onVisao('nova')} />
  }

  const podeEditar = ativa.usuario_id === usuario.id || souMestre
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => onVisao('lista')}
          className={`inline-flex items-center gap-1 text-sm no-underline ${classeLinkArquivo}`}>
          <Icone nome="voltar" className="h-4 w-4" /> Personagens da mesa
        </button>
        {podeEditar && <ApagarPersonagem key={ativa.id} ficha={ativa} onApagado={() => focarDepois('novo-personagem', () => { tirar(ativa.id); onVisao('lista') })} />}
      </div>
      <VisaoFichaDnd key={ativa.id} ficha={ativa} podeEditar={podeEditar} onAtualizada={guardar} />
    </div>
  )
}

const formatoData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

function ListaPersonagens({ fichas, nomeDono, onAbrir, onNova }: {
  fichas: FichaDnd[]
  nomeDono: (usuarioId: string) => string
  onAbrir: (fichaId: string) => void
  onNova: () => void
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={`text-2xl leading-none ${classeTituloArquivo}`}>
          Personagens <span className="font-arquivo text-base font-normal text-grafite-300">{fichas.length}</span>
        </h3>
        <button type="button" id="novo-personagem" onClick={onNova} className={`${classeBotaoKraft} px-3!`}>
          <Icone nome="mais" className="h-4 w-4" /> Novo personagem
        </button>
      </div>

      {fichas.length === 0 ? (
        <PastaVazia>
          <h4 className="text-xl font-bold text-kraft-300">Nenhum personagem nesta mesa</h4>
          <p className="mt-2 text-sm text-grafite-300">Crie o primeiro com "Novo personagem".</p>
        </PastaVazia>
      ) : (
        <ul className="space-y-6">
          {fichas.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => onAbrir(f.id)} aria-label={`Abrir a ficha de ${f.nome}`}
                className="pasta-gaveta block w-full rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-kraft-300">
                <Pasta aba={`Nível ${f.calculado.nivel}`}>
                  <div className="space-y-3 p-3">
                    <p className={`rounded-[2px] bg-papel-50 px-3 py-2 text-lg leading-tight font-bold break-words text-tinta-900 shadow-[0_1px_2px_rgb(0_0_0/0.25)] ${condensado}`}>
                      {f.nome}
                      <span className="block text-sm font-normal text-tinta-700">{f.especie} · {descreverClasses(f.classes)}</span>
                    </p>
                    <p className="text-sm leading-snug text-tinta-700">
                      Jogador: <span className="font-datilo text-tinta-900">{nomeDono(f.usuario_id)}</span><br />
                      Registrado em <span className="font-datilo text-tinta-900">{formatoData.format(new Date(f.createdAt))}</span>
                    </p>
                  </div>
                </Pasta>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ApagarPersonagem({ ficha, onApagado }: { ficha: FichaDnd; onApagado: () => void }) {
  const confirmar = useConfirmar()
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const lento = useAtrasado(apagando)

  async function apagar() {
    const ok = await confirmar({
      titulo: `Apagar "${ficha.nome}"?`,
      mensagem: 'O personagem some para a mesa toda: ficha, perícias, magias, características, talentos, itens e inventário. O token dele sai dos mapas. Isso não pode ser desfeito.',
      confirmar: 'Apagar personagem',
    })
    if (!ok) return
    setErro(null)
    setApagando(true)
    try {
      await api(`/fichas-dnd/${ficha.id}`, { method: 'DELETE' })
      onApagado()
    } catch (e) {
      setErro(mensagemDeErro(e))
      setApagando(false)
    }
  }

  return (
    <>
      <button type="button" onClick={apagar} disabled={apagando} className={`${classeBotaoIconeArquivo} h-8 w-auto gap-1.5 px-2.5 text-xs`}>
        {lento ? <Spinner tamanho="sm" /> : <Icone nome="lixeira" className="h-4 w-4" />} Apagar personagem
      </button>
      {erro && <div className="basis-full"><Alerta tom="arquivo" mensagem={erro} /></div>}
    </>
  )
}
