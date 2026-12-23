import { useState, type FormEvent } from 'react'
import { useAtrasado } from '../../hooks/useAtrasado'
import { api, mensagemDeErro } from '../../services/api'
import { NOME_ARMADURA, NOME_ATRIBUTO_DND, NOME_CLASSE_DND, type AtributoDnd, type ClasseDnd, type FichaDnd, type TipoArmadura } from '../../services/tipos'
import { Folha } from '../ui/arquivo'
import { Icone } from '../ui/Icone'
import { classeBotaoContorno, classeCampo, classeLinkPapel, classeRotulo, classeSelect, classeTituloArquivo } from '../ui/estilosArquivo'
import { classesDe, focarDepois, lerFormulario, novaLinha, useEnvioFicha, type LinhaClasse } from './comum'
import { Campo, Marcar, PeDoFormulario, Seletor } from './pecas'

const ATRIBUTOS = Object.keys(NOME_ATRIBUTO_DND) as AtributoDnd[]
const CLASSES = Object.keys(NOME_CLASSE_DND) as ClasseDnd[]

function CamposDeIdentidade({ ficha }: { ficha?: FichaDnd }) {
  return (
    <>
      <Campo rotulo="Nome do personagem" name="nome" required maxLength={100} defaultValue={ficha?.nome} autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Espécie" name="especie" required maxLength={100} defaultValue={ficha?.especie} />
        <Campo rotulo="Antecedente" name="antecedente" required maxLength={100} defaultValue={ficha?.antecedente} />
      </div>
    </>
  )
}

function CamposDeAtributos({ ficha }: { ficha?: FichaDnd }) {
  return (
    <fieldset>
      <legend className={classeRotulo}>Atributos</legend>
      <div className="grid grid-cols-3 gap-3 @min-[30rem]:grid-cols-6">
        {ATRIBUTOS.map((a) => (
          <label key={a} className="min-w-0 text-center text-xs text-tinta-700">
            {NOME_ATRIBUTO_DND[a]}
            <input type="number" name={a} min={1} max={30} required defaultValue={ficha?.[a] ?? 10} className={`${classeCampo} mt-1 px-1 text-center`} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Uma linha por classe; a primeira é a inicial. O servidor confere repetição e a soma dos níveis.
function CamposDeClasses({ linhas, onMudar }: { linhas: LinhaClasse[]; onMudar: (linhas: LinhaClasse[]) => void }) {
  const mudar = (id: number, novo: Partial<LinhaClasse>) => onMudar(linhas.map((l) => (l.id === id ? { ...l, ...novo } : l)))
  const idDe = (linha: LinhaClasse) => `classe-${linha.id}`

  return (
    <fieldset className="space-y-3">
      <legend className={classeRotulo}>Classes</legend>
      {linhas.map((linha, i) => (
        <div key={linha.id} role="group" aria-label={i === 0 ? 'Classe inicial' : `Classe ${i + 1}`} className="space-y-2 rounded-[2px] bg-papel-50 p-3">
          <div className="flex min-h-6 items-center justify-between gap-2 text-sm">
            <span className="font-bold">{i === 0 ? 'Classe inicial' : `Classe ${i + 1}`}</span>
            {i > 0 && (
              <span className="flex gap-4">
                <button type="button" className={`inline-flex min-h-6 items-center ${classeLinkPapel}`}
                  onClick={() => focarDepois(idDe(linha), () => onMudar([linha, ...linhas.filter((l) => l !== linha)]))}>
                  Tornar inicial
                </button>
                <button type="button" className={`inline-flex min-h-6 items-center ${classeLinkPapel}`} aria-label={`Tirar classe ${i + 1}`}
                  onClick={() => focarDepois('adicionar-classe', () => onMudar(linhas.filter((l) => l !== linha)))}>
                  Tirar
                </button>
              </span>
            )}
          </div>
          <div className="grid grid-cols-[1fr_4.5rem] gap-3">
            <label className="min-w-0 text-xs text-tinta-700">
              Classe
              <select id={idDe(linha)} required value={linha.classe} onChange={(e) => mudar(linha.id, { classe: e.target.value as ClasseDnd })}
                className={classeSelect(linha.classe === '')}>
                <option value="" disabled>Escolha</option>
                {CLASSES.map((c) => (
                  <option key={c} value={c} disabled={linhas.some((l) => l !== linha && l.classe === c)}>{NOME_CLASSE_DND[c]}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-tinta-700">
              Nível
              <input type="number" min={1} max={20} required value={linha.nivel} onChange={(e) => mudar(linha.id, { nivel: e.target.value })} className={classeCampo} />
            </label>
          </div>
          <label className="block text-xs text-tinta-700">
            Subclasse (opcional)
            <input maxLength={100} autoComplete="off" value={linha.subclasse} onChange={(e) => mudar(linha.id, { subclasse: e.target.value })} className={classeCampo} />
          </label>
        </div>
      ))}
      <p className="text-xs text-tinta-700">A classe inicial dá as salvaguardas e o dado de vida cheio do 1º nível.</p>
      <button type="button" id="adicionar-classe" className={`${classeBotaoContorno} w-full`}
        onClick={() => { const nova = novaLinha(); focarDepois(idDe(nova), () => onMudar([...linhas, nova])) }}>
        <Icone nome="mais" className="h-4 w-4" /> Adicionar classe
      </button>
    </fieldset>
  )
}

// Só coleta as escolhas; Vida, CA e o resto voltam calculados do servidor.
export function FormNovoPersonagem({ salaId, onCriada, onCancelar }: {
  salaId: string
  onCriada: (ficha: FichaDnd) => void
  onCancelar: () => void
}) {
  const [linhas, setLinhas] = useState(() => [novaLinha()])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const lento = useAtrasado(enviando)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { texto, numero } = lerFormulario(evento.currentTarget)
    setErro(null)
    setEnviando(true)
    try {
      const { ficha } = await api<{ ficha: FichaDnd }>(`/salas/${salaId}/fichas`, {
        method: 'POST',
        body: {
          nome: texto('nome'),
          especie: texto('especie'),
          antecedente: texto('antecedente'),
          ...Object.fromEntries(ATRIBUTOS.map((a) => [a, numero(a)])),
          classes: classesDe(linhas),
        },
      })
      onCriada(ficha)
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEnviando(false)
    }
  }

  return (
    <Folha className="@container p-4!">
      <form onSubmit={enviar} className="space-y-5">
        <h3 className={`text-3xl leading-none ${classeTituloArquivo}`}>Novo personagem</h3>
        <CamposDeIdentidade />
        <CamposDeClasses linhas={linhas} onMudar={setLinhas} />
        <CamposDeAtributos />
        <p className="text-sm text-tinta-700">Perícias, armadura, magias e itens entram depois, na ficha.</p>
        <PeDoFormulario enviando={enviando} lento={lento} erro={erro} salvar="Criar personagem" onCancelar={onCancelar} />
      </form>
    </Folha>
  )
}

type PropsEdicao = { ficha: FichaDnd; onAtualizada: (ficha: FichaDnd) => void; onFechar: () => void }

// Também é aqui que se sobe de nível.
export function FormClasses({ ficha, onAtualizada, onFechar }: PropsEdicao) {
  const [linhas, setLinhas] = useState(() => ficha.classes.map(novaLinha))
  const { enviar, pendente, lento, erro } = useEnvioFicha(ficha.id, onAtualizada)

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (await enviar('classes', 'PUT', '/classes', { classes: classesDe(linhas) })) onFechar()
  }

  return (
    <form onSubmit={salvar} aria-label="Classes e nível" className="space-y-5">
      <CamposDeClasses linhas={linhas} onMudar={setLinhas} />
      <p className="text-sm text-tinta-700">
        Ao subir de nível, a Vida máxima aumenta e a atual fica como está: use a cura na ficha se a mesa quiser completar.
      </p>
      <PeDoFormulario enviando={pendente !== null} lento={lento !== null} erro={erro} salvar="Salvar classes" onCancelar={onFechar} />
    </form>
  )
}

// O que muda pouco. Manda só o que foi alterado, para não desfazer o que outra pessoa mudou nesse meio-tempo.
export function FormDados({ ficha, onAtualizada, onFechar }: PropsEdicao) {
  const [armadura, setArmadura] = useState(ficha.tipoArmadura)
  // Como a ficha estava ao abrir: é contra isto que se decide o que mudou.
  const [original] = useState(ficha)
  const { enviar, pendente, lento, erro } = useEnvioFicha(ficha.id, onAtualizada)
  const salvaguardas = original.calculado.salvaguardas

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { texto, numero, marcado } = lerFormulario(evento.currentTarget)
    const lidos: Partial<FichaDnd> = {
      nome: texto('nome'),
      especie: texto('especie'),
      antecedente: texto('antecedente'),
      ...Object.fromEntries(ATRIBUTOS.map((a) => [a, numero(a)])),
      pv_ajuste: numero('pv_ajuste'),
      tipoArmadura: armadura,
      ...(armadura === 'NENHUMA' ? {} : { armaduraBase: numero('armaduraBase') }),
      escudo: marcado('escudo'),
      ca_bonus: numero('ca_bonus'),
      iniciativa_bonus: numero('iniciativa_bonus'),
      deslocamento: numero('deslocamento'),
      // As da classe aparecem travadas; se uma delas também estava marcada à mão, continua marcada.
      salvaguardasExtras: ATRIBUTOS.filter((a) =>
        salvaguardas.find((s) => s.atributo === a)?.daClasse ? original.salvaguardasExtras.includes(a) : marcado(`salvaguarda-${a}`)),
    }
    const igual = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? [...a].sort().join() === [...b].sort().join() : a === b)
    const mudou = Object.entries(lidos).filter(([campo, valor]) => !igual(valor, original[campo as keyof FichaDnd]))
    if (mudou.length === 0 || await enviar('dados', 'PATCH', '', Object.fromEntries(mudou))) onFechar()
  }

  return (
    <form onSubmit={salvar} aria-label="Editar ficha" className="space-y-5">
      <CamposDeIdentidade ficha={original} />
      <CamposDeAtributos ficha={original} />
      <fieldset className="space-y-3">
        <legend className={classeRotulo}>Defesa</legend>
        <div className="grid grid-cols-2 items-end gap-3">
          <Seletor rotulo="Armadura" opcoes={NOME_ARMADURA} value={armadura} onChange={(e) => setArmadura(e.target.value as TipoArmadura)} />
          {armadura !== 'NENHUMA' && (
            <Campo rotulo="CA da armadura" name="armaduraBase" type="number" min={0} max={30} required defaultValue={original.armaduraBase} />
          )}
          <Campo rotulo="Bônus de CA" name="ca_bonus" type="number" min={-50} max={50} required defaultValue={original.ca_bonus} />
          <Marcar rotulo="Usa escudo" name="escudo" defaultChecked={original.escudo} />
        </div>
        <p className="text-xs text-tinta-700">Destreza, escudo e a defesa sem armadura de Bárbaro e Monge entram sozinhos na CA. O bônus é para item mágico e afins.</p>
      </fieldset>
      <div className="grid grid-cols-2 items-end gap-3">
        <Campo rotulo="Bônus de iniciativa" name="iniciativa_bonus" type="number" min={-50} max={50} required defaultValue={original.iniciativa_bonus} />
        <Campo rotulo="Deslocamento (m)" name="deslocamento" type="number" min={0} max={300} step="any" required defaultValue={original.deslocamento} />
        <Campo rotulo="Ajuste da Vida máxima" name="pv_ajuste" type="number" min={-500} max={500} required defaultValue={original.pv_ajuste} />
      </div>
      <fieldset>
        <legend className={classeRotulo}>Salvaguardas com proficiência</legend>
        <div className="grid grid-cols-2 gap-x-3">
          {salvaguardas.map(({ atributo, daClasse }) => (
            <Marcar key={atributo} name={`salvaguarda-${atributo}`} disabled={daClasse}
              defaultChecked={daClasse || original.salvaguardasExtras.includes(atributo)}
              rotulo={<>{NOME_ATRIBUTO_DND[atributo]}{daClasse && ' (classe)'}</>} />
          ))}
        </div>
      </fieldset>
      <PeDoFormulario enviando={pendente !== null} lento={lento !== null} erro={erro} salvar="Salvar ficha" onCancelar={onFechar} />
    </form>
  )
}
