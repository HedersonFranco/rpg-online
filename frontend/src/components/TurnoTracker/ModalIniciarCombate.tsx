import { useState, type FormEvent } from 'react'
import { useRecurso } from '../../hooks/useRecurso'
import { useSalaSocket } from '../../hooks/useSocket'
import { mensagemDeErro } from '../../services/api'
import type { Ficha, Npc } from '../../services/tipos'
import { Alerta, Carregando } from '../ui/Feedback'
import { Dialogo } from '../ui/Dialogo'
import { Folha } from '../ui/arquivo'
import { Icone } from '../ui/Icone'
import { classeBotaoContorno, classeBotaoTinta, classeCampo, classeTituloArquivo } from '../ui/estilosArquivo'

type Linha = { chave: string; tipo: 'FICHA' | 'NPC'; refId: string; nome: string }

export function ModalIniciarCombate({ salaId, aberto, onFechar }: { salaId: string; aberto: boolean; onFechar: () => void }) {
  return (
    <Dialogo aberto={aberto} onFechar={onFechar} rotulo="Iniciar combate">
      <FormIniciarCombate salaId={salaId} onFechar={onFechar} />
    </Dialogo>
  )
}

// O mestre informa a iniciativa de cada participante — digitando ou, para as fichas, pedindo ao
// servidor que role a perícia Iniciativa (o resultado aparece no chat e preenche o campo; dá pra ajustar).
// NPC não tem perícias: segue manual.
function FormIniciarCombate({ salaId, onFechar }: { salaId: string; onFechar: () => void }) {
  const fichas = useRecurso<Ficha[]>(`/salas/${salaId}/fichas`)
  const npcs = useRecurso<Npc[]>(`/salas/${salaId}/npcs`)
  const { emitir } = useSalaSocket()
  const [incluidos, setIncluidos] = useState<Record<string, boolean>>({})
  const [quantidades, setQuantidades] = useState<Record<string, string>>({})
  const [iniciativas, setIniciativas] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [rolandoIniciativa, setRolandoIniciativa] = useState(false)

  const carregando = fichas.estado.tipo === 'carregando' || npcs.estado.tipo === 'carregando'
  const erroCarga = fichas.estado.tipo === 'erro' ? fichas.estado.mensagem : npcs.estado.tipo === 'erro' ? npcs.estado.mensagem : null

  const linhas: Linha[] = [
    ...(fichas.estado.tipo === 'ok' ? fichas.estado.dados.map((f): Linha => ({ chave: `F-${f.id}`, tipo: 'FICHA', refId: f.id, nome: f.nome })) : []),
    ...(npcs.estado.tipo === 'ok' ? npcs.estado.dados.map((n): Linha => ({ chave: `N-${n.id}`, tipo: 'NPC', refId: n.id, nome: n.nome })) : []),
  ]
  const escolhidas = linhas.filter((l) => incluidos[l.chave])
  // Só NPC repete (três zumbis = o mesmo NPC três vezes); quem numera é o servidor.
  const quantidade = (l: Linha) => (l.tipo === 'NPC' ? Number(quantidades[l.chave] ?? 1) : 1)
  const total = escolhidas.reduce((soma, l) => soma + quantidade(l), 0)
  const fichasEscolhidas = escolhidas.filter((l) => l.tipo === 'FICHA')

  async function rolarIniciativa() {
    setErro(null)
    setRolandoIniciativa(true)
    try {
      const { iniciativas: roladas } = await emitir<{ iniciativas: Record<string, number> }>('turno:rolarIniciativa', {
        fichaIds: fichasEscolhidas.map((l) => l.refId),
      })
      setIniciativas((s) => ({ ...s, ...Object.fromEntries(Object.entries(roladas).map(([id, total]) => [`F-${id}`, String(total)])) }))
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setRolandoIniciativa(false)
    }
  }

  async function iniciar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)
    try {
      await emitir('turno:iniciar', {
        participantes: escolhidas.flatMap((l) =>
          Array.from({ length: quantidade(l) }, () => ({ tipo: l.tipo, refId: l.refId, iniciativa: Number(iniciativas[l.chave]) }))),
      })
      onFechar()
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }

  return (
    <Folha>
      <form onSubmit={iniciar} aria-labelledby="titulo-combate">
        <h2 id="titulo-combate" className={`text-3xl leading-none ${classeTituloArquivo}`}>Iniciar combate</h2>
        <p className="mt-2 mb-5 text-sm text-tinta-700">Marque quem participa e informe a iniciativa (ou role a das fichas). Maior age primeiro. NPC marcado ganha um campo de quantidade.</p>

        {carregando && <Carregando tom="papel" texto="Carregando participantes..." />}
        {erroCarga && <Alerta tom="papel" mensagem={erroCarga} />}
        {!carregando && !erroCarga && linhas.length === 0 && (
          <p className="text-sm text-tinta-700">Nenhuma ficha ou NPC nesta mesa ainda.</p>
        )}

        <ul className="max-h-72 divide-y divide-papel-300 overflow-y-auto">
          {linhas.map((l) => (
            <li key={l.chave} className="flex items-center gap-3 py-2">
              <input id={`inc-${l.chave}`} type="checkbox" checked={!!incluidos[l.chave]}
                onChange={(e) => setIncluidos((s) => ({ ...s, [l.chave]: e.target.checked }))} className="h-5 w-5 shrink-0 accent-tinta-900" />
              <label htmlFor={`inc-${l.chave}`} className="min-w-0 flex-1 truncate text-sm font-semibold">
                {l.nome} <span className="font-normal text-tinta-700">{l.tipo === 'NPC' ? 'NPC' : 'Ficha'}</span>
              </label>
              {l.tipo === 'NPC' && incluidos[l.chave] && (
                <div className="w-16 shrink-0">
                  <input type="number" min={1} max={20} required aria-label={`Quantidade de ${l.nome}`} title="Quantidade"
                    value={quantidades[l.chave] ?? '1'} onChange={(e) => setQuantidades((s) => ({ ...s, [l.chave]: e.target.value }))}
                    className={`${classeCampo} py-1`} />
                </div>
              )}
              <div className="w-20 shrink-0">
                <input type="number" required aria-label={`Iniciativa de ${l.nome}`} placeholder="Inic." disabled={!incluidos[l.chave]}
                  value={iniciativas[l.chave] ?? ''} onChange={(e) => setIniciativas((s) => ({ ...s, [l.chave]: e.target.value }))}
                  className={`${classeCampo} py-1 disabled:opacity-40`} />
              </div>
            </li>
          ))}
        </ul>

        {linhas.some((l) => l.tipo === 'FICHA') && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-tinta-700">Fichas marcadas: o servidor rola a Iniciativa. NPC é manual.</p>
            <button type="button" onClick={rolarIniciativa} disabled={rolandoIniciativa || fichasEscolhidas.length === 0} className={classeBotaoContorno}>
              <Icone nome="dados" className="h-4 w-4" /> {rolandoIniciativa ? 'Rolando...' : `Rolar iniciativa (${fichasEscolhidas.length})`}
            </button>
          </div>
        )}
        {erro && <div className="mt-3"><Alerta tom="papel" mensagem={erro} /></div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onFechar} className={classeBotaoContorno}>Cancelar</button>
          <button type="submit" disabled={enviando || escolhidas.length === 0} className={classeBotaoTinta}>
            Iniciar ({total})
          </button>
        </div>
      </form>
    </Folha>
  )
}
