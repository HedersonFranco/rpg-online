import { useRef, useState } from 'react'
import { NOME_ATRIBUTO_DND, NOME_CLASSE_DND, NOME_CONDICAO, type FichaDnd } from '../../services/tipos'
import { Carimbo } from '../ui/arquivo'
import { useConfirmar } from '../ui/confirmacaoContext'
import { Joia, Lacre, Tocha } from '../ui/fantasia'
import { Icone } from '../ui/Icone'
import { classeBotaoContorno, classeBotaoIconeFolha, classeBotaoTinta, classeCampo, condensado } from '../ui/estilosArquivo'
import { sinal, useEnvioFicha, useFocoDeReserva, type Envio, type PropsFicha, type Rolador } from './comum'
import { Botao, BotaoRolar, Marcar, Secao } from './pecas'

type PropsSecao = PropsFicha & { rolador: Rolador }

const CARIMBO_ESTADO = { CAIDO: 'Morrendo', ESTAVEL: 'Estável', MORTO: 'Morto' } as const
const AJUSTES = [
  { chave: 'dano', texto: 'Dano', titulo: 'Tira primeiro dos temporários' },
  { chave: 'cura', texto: 'Cura', titulo: 'Até a Vida máxima' },
  { chave: 'temporarios', texto: 'Temp.', titulo: 'Troca os Pontos de Vida temporários por este valor (não soma)' },
] as const

// Dano e cura entram por valor: o servidor desconta os temporários, para em 0 e conta as falhas.
export function Vida({ ficha, podeEditar, onAtualizada, rolador }: PropsSecao) {
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const [valor, setValor] = useState('')
  const [critico, setCritico] = useState(false)
  const { estado } = ficha.calculado
  const idVida = `ficha-${ficha.id}-vida`
  const focoDaMorte = useFocoDeReserva(idVida)
  const caido = estado === 'CAIDO' || estado === 'ESTAVEL'
  const numero = Number(valor)
  const valido = valor.trim() !== '' && Number.isInteger(numero) && numero >= 0 && numero <= 999

  async function aplicar(chave: (typeof AJUSTES)[number]['chave']) {
    const extra = chave === 'dano' && caido && critico ? { critico } : {}
    if (!await envio.enviar(chave, 'POST', '/vida', { [chave]: numero, ...extra })) return
    setValor('')
    setCritico(false)
  }

  return (
    <Secao titulo="Vida" envio={envio}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={idVida} tabIndex={-1} className="font-datilo text-3xl leading-none" aria-live="polite">
          {ficha.pv_atual}<span className="text-xl text-tinta-600">/{ficha.pv_maximo_cache}</span>
          {ficha.pv_temp > 0 && <span className="ml-2 font-arquivo text-sm font-bold">+{ficha.pv_temp} temporários</span>}
        </p>
        {estado !== 'ATIVO' && <Carimbo>{CARIMBO_ESTADO[estado]}</Carimbo>}
      </div>
      <div className="h-3 overflow-hidden rounded-[2px] bg-papel-300/70" aria-hidden="true">
        <div className="h-full bg-recurso-vida transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${Math.min(100, (ficha.pv_atual / ficha.pv_maximo_cache) * 100)}%` }} />
      </div>
      {podeEditar && (
        <div className="grid grid-cols-[4rem_repeat(3,1fr)] gap-1.5">
          <input type="number" inputMode="numeric" min={0} max={999} aria-label="Pontos de Vida a aplicar" placeholder="Valor" value={valor}
            onChange={(e) => setValor(e.target.value)} className={`${classeCampo} px-1 text-center`} />
          {AJUSTES.map(({ chave, texto, titulo }) => (
            <Botao key={chave} title={titulo} aria-label={chave === 'temporarios' ? 'Temp. (pontos temporários)' : undefined}
              // Temporários em 0 apagam os que havia; dano e cura de 0 não fazem nada.
              bloqueado={!valido || (numero === 0 && chave !== 'temporarios')} ocupado={envio.pendente !== null}
              onClick={() => aplicar(chave)} className={`${classeBotaoContorno} px-1!`}>
              {texto}
            </Botao>
          ))}
        </div>
      )}
      {podeEditar && caido && (
        <Marcar rotulo="O dano é de acerto crítico (conta duas falhas)" checked={critico} onChange={(e) => setCritico(e.target.checked)} />
      )}
      {estado !== 'ATIVO' && <div {...focoDaMorte}><Morte ficha={ficha} podeEditar={podeEditar} envio={envio} rolador={rolador} /></div>}
    </Secao>
  )
}

const TRES = [0, 1, 2]

// Tocha acesa = sucesso. Falha leva o lacre de cera, para as duas contagens não se confundirem.
function Morte({ ficha, podeEditar, envio, rolador }: { ficha: FichaDnd; podeEditar: boolean; envio: Envio; rolador: Rolador }) {
  const { morteSucessos, morteFalhas, exaustao, calculado: { estado } } = ficha
  return (
    <div role="group" aria-label="Salvaguardas contra a morte" className="space-y-3 rounded-sm border-2 border-tinta-900 p-3">
      <div className="grid grid-cols-2 gap-3 text-center text-sm">
        <div aria-live="polite">
          <p className="flex h-9 items-center justify-center gap-1">{TRES.map((i) => <Tocha key={i} acesa={i < morteSucessos} className="h-8 w-8" />)}</p>
          <p>{morteSucessos} de 3 sucessos</p>
        </div>
        <div aria-live="polite">
          <p className="flex h-9 items-center justify-center gap-1.5">
            {TRES.map((i) => i < morteFalhas
              ? <Lacre key={i} className="h-7 w-7" />
              : <span key={i} aria-hidden="true" className="h-6 w-6 rounded-full border-2 border-dashed border-tinta-600" />)}
          </p>
          <p>{morteFalhas} de 3 falhas</p>
        </div>
      </div>
      {estado === 'CAIDO' && rolador.rolar && (
        <BotaoRolar alvo={{ tipo: 'morte' }} rolador={rolador} leitor="Rolar contra a morte (salvaguarda)"
          className={`${classeBotaoTinta} w-full px-2! whitespace-normal! hover:bg-tinta-700!`}>
          <Icone nome="dados" className="h-4 w-4 shrink-0" /> Rolar contra a morte
        </BotaoRolar>
      )}
      {estado === 'CAIDO' && podeEditar && (
        <Botao title="Alguém socorreu com Medicina ou magia: para de rolar e zera as falhas" ocupado={envio.pendente !== null}
          onClick={() => envio.enviar('estabilizar', 'POST', '/vida', { estabilizar: true })} className={`${classeBotaoContorno} w-full px-2!`}>
          Estabilizar
        </Botao>
      )}
      {estado === 'ESTAVEL' && <p className="text-sm text-tinta-700">Estável: não rola mais. Qualquer cura levanta; novo dano recomeça a contagem.</p>}
      {estado === 'MORTO' && (
        <p className="text-sm text-tinta-700">
          {exaustao >= 6 ? 'A exaustão chegou ao nível 6. Baixe a exaustão se a mesa trouxer o personagem de volta.' : 'Se a mesa trouxer o personagem de volta, use a cura.'}
        </p>
      )}
    </div>
  )
}

const classeCelula = 'flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-sm border-2 px-1 py-2 text-center'

function Celula({ rotulo, valor, destaque = false }: { rotulo: string; valor: string | number; destaque?: boolean }) {
  return (
    <p className={`${classeCelula} ${destaque ? 'border-tinta-900' : 'border-tinta-900/40'}`}>
      <span className="order-2 text-xs leading-tight text-tinta-700">{rotulo}</span>{' '}
      <span className="font-datilo text-xl leading-tight">{valor}</span>
    </p>
  )
}

export function Numeros({ ficha, podeEditar, onAtualizada, rolador }: PropsSecao) {
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const { ca, iniciativa, percepcaoPassiva, proficiencia, deslocamento } = ficha.calculado
  const inspiracao = (
    <>
      <span className="flex h-6 items-center">
        {ficha.inspiracao ? <Lacre className="h-6 w-6" /> : <span aria-hidden="true" className="h-5 w-5 rounded-full border-2 border-dashed border-tinta-600" />}
      </span>
      <span className="text-xs leading-tight text-tinta-700">Inspiração</span>
    </>
  )
  return (
    <Secao titulo="Em jogo" envio={envio}>
      <div className="grid grid-cols-3 gap-1.5">
        <Celula rotulo="Classe de Armadura" valor={ca} destaque />
        <BotaoRolar alvo={{ tipo: 'iniciativa' }} rolador={rolador} leitor={`Rolar ${sinal(iniciativa)} Iniciativa`} className={`${classeCelula} border-tinta-900`}>
          <span className="font-datilo text-xl leading-tight">{sinal(iniciativa)}</span>{' '}
          <span className="flex items-center gap-1 text-xs leading-tight text-tinta-700">
            {rolador.rolar && <Icone nome="dados" className="h-3.5 w-3.5" />}Iniciativa
          </span>
        </BotaoRolar>
        {podeEditar ? (
          <Botao aria-pressed={ficha.inspiracao} ocupado={envio.pendente !== null} title={ficha.inspiracao ? 'Gastar a inspiração' : 'Ganhar inspiração'}
            onClick={() => envio.enviar('inspiracao', 'PATCH', '', { inspiracao: !ficha.inspiracao })}
            className={`${classeCelula} border-tinta-900 hover:bg-tinta-900/10 focus-visible:outline-2 focus-visible:outline-tinta-900`}>
            {inspiracao}
          </Botao>
        ) : (
          <div className={`${classeCelula} border-tinta-900/40`}>{inspiracao}<span className="sr-only">: {ficha.inspiracao ? 'sim' : 'não'}</span></div>
        )}
        <Celula rotulo="Percepção passiva" valor={percepcaoPassiva} />
        <Celula rotulo="Proficiência" valor={sinal(proficiencia)} />
        <Celula rotulo="Deslocamento" valor={`${deslocamento.toLocaleString('pt-BR')} m`} />
      </div>
    </Secao>
  )
}

export function Atributos({ ficha, rolador }: PropsSecao) {
  const { modificadores, salvaguardas } = ficha.calculado
  return (
    <Secao titulo="Atributos">
      <div className="grid grid-cols-3 gap-1.5 @min-[30rem]:grid-cols-6">
        {salvaguardas.map(({ atributo, proficiente, bonus }) => {
          const nome = NOME_ATRIBUTO_DND[atributo]
          return (
            <div key={atributo} role="group" aria-label={nome} className="flex min-w-0 flex-col items-stretch rounded-sm border-2 border-tinta-900 text-center">
              <p className={`pt-1.5 text-xs font-bold tracking-[0.1em] uppercase ${condensado}`} title={nome}>
                {atributo} <span className="font-datilo text-sm font-normal text-tinta-700">{ficha[atributo]}</span>
              </p>
              <BotaoRolar alvo={{ tipo: 'atributo', nome: atributo }} rolador={rolador}
                leitor={`Rolar teste de ${nome}: ${sinal(modificadores[atributo])}`} className="min-h-10 px-1 font-datilo text-2xl leading-tight">
                {sinal(modificadores[atributo])}
              </BotaoRolar>
              <BotaoRolar alvo={{ tipo: 'salvaguarda', nome: atributo }} rolador={rolador} titulo={`Salvaguarda de ${nome}`}
                leitor={`Rolar salvaguarda de ${nome}: Salv. ${sinal(bonus)}${proficiente ? ', proficiente' : ''}`}
                className="flex min-h-9 items-center justify-center gap-1 border-t border-tinta-900/40 px-1 text-sm">
                <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full border-2 border-tinta-900 ${proficiente ? 'bg-tinta-900' : ''}`} />
                Salv. <span className="font-datilo">{sinal(bonus)}</span>
                {proficiente && <span className="sr-only">, proficiente</span>}
              </BotaoRolar>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-tinta-700">Salv. = salvaguarda; ponto cheio, com proficiência.{ficha.exaustao > 0 && ' A exaustão já está nas salvaguardas e entra sozinha ao rolar o atributo.'}</p>
    </Secao>
  )
}

// Marcadas à mão: só a exaustão mexe nos números, e quem faz isso é o servidor.
export function Condicoes({ ficha, podeEditar, onAtualizada }: PropsSecao) {
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const { exaustao, condicoes } = ficha
  const ocupado = envio.pendente !== null
  // A lista vai inteira: cada clique parte da última pedida, não da que o servidor ainda não devolveu, e os
  // pedidos saem em fila. Se um falhar, as caixas voltam ao que está gravado.
  const [pedida, setPedida] = useState<string[] | null>(null)
  const fila = useRef(Promise.resolve())
  const marcadas = pedida ?? condicoes
  function marcar(chave: string, entra: boolean) {
    const lista = entra ? [...marcadas, chave] : marcadas.filter((c) => c !== chave)
    setPedida(lista)
    fila.current = fila.current.then(async () => {
      await envio.enviar('condicoes', 'PATCH', '', { condicoes: lista })
      setPedida((atual) => (atual === lista ? null : atual))
    })
  }
  const mudarExaustao = (nova: number) => envio.enviar('exaustao', 'PATCH', '', { exaustao: nova })
  return (
    <Secao titulo="Condições" envio={envio}>
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm">
          Exaustão <span className="font-datilo text-base" aria-live="polite">{exaustao}<span className="text-tinta-600">/6</span></span>
          <span className="block text-xs text-tinta-700">Cada nível: −2 em todo d20 e −1,5 m. No 6, morre.</span>
        </p>
        {podeEditar && (
          <>
            <Botao aria-label="Diminuir exaustão" bloqueado={exaustao <= 0} ocupado={ocupado} onClick={() => mudarExaustao(exaustao - 1)} className={classeBotaoIconeFolha}>
              <Icone nome="menos" className="h-4 w-4" />
            </Botao>
            <Botao aria-label="Aumentar exaustão" bloqueado={exaustao >= 6} ocupado={ocupado} onClick={() => mudarExaustao(exaustao + 1)} className={classeBotaoIconeFolha}>
              <Icone nome="mais" className="h-4 w-4" />
            </Botao>
          </>
        )}
      </div>
      {condicoes.length > 0 ? (
        <ul aria-label="Condições ativas" className="flex flex-wrap gap-1.5">
          {condicoes.map((c) => <li key={c} className="rounded-[2px] bg-tinta-900 px-2 py-0.5 text-sm font-bold text-papel-50">{NOME_CONDICAO[c] ?? c}</li>)}
        </ul>
      ) : !podeEditar && <p className="text-sm text-tinta-700">Nenhuma outra condição.</p>}
      {podeEditar && (
        <details className="text-sm">
          <summary className="cursor-pointer rounded-sm py-1 font-bold underline decoration-tinta-600 underline-offset-4 focus-visible:outline-2 focus-visible:outline-tinta-900">Marcar condições</summary>
          <div className="mt-1 grid grid-cols-2 gap-x-3 @min-[30rem]:grid-cols-3">
            {Object.entries(NOME_CONDICAO).map(([chave, nome]) => (
              <Marcar key={chave} rotulo={nome} checked={marcadas.includes(chave)} onChange={(e) => marcar(chave, e.target.checked)} />
            ))}
          </div>
        </details>
      )}
    </Secao>
  )
}

export function Descanso({ ficha, podeEditar, onAtualizada, rolador }: PropsSecao) {
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const confirmar = useConfirmar()

  async function longo() {
    const ok = await confirmar({
      titulo: 'Fazer descanso longo?',
      mensagem: 'Volta toda a Vida, os dados de vida e os espaços de magia; tira um nível de exaustão e zera os temporários. Não dá para desfazer.',
      confirmar: 'Descansar',
    })
    if (ok) void envio.enviar('longo', 'POST', '/descanso', { tipo: 'longo' })
  }

  return (
    <Secao titulo="Dados de vida e descanso" envio={envio}>
      <div className="flex flex-wrap gap-1.5">
        {ficha.calculado.dadosDeVida.map(({ dado, total, gastos }) => (
          <BotaoRolar key={dado} alvo={{ tipo: 'dadoVida', dado }} rolador={rolador} bloqueado={gastos >= total}
            leitor={`Gastar d${dado} ${total - gastos} de ${total} disponíveis: dado de vida, cura`} titulo="Rola o dado, soma a Constituição e cura"
            className="flex min-h-10 items-center gap-2 rounded-sm border-2 border-tinta-900 px-3 text-sm">
            <span className="font-datilo text-lg">d{dado}</span> {total - gastos} de {total}
          </BotaoRolar>
        ))}
      </div>
      {podeEditar && (
        <>
          <p className="text-xs text-tinta-700">Clique num dado para gastá-lo e recuperar Vida.</p>
          <div className="grid grid-cols-2 gap-2">
            <Botao ocupado={envio.pendente !== null} onClick={() => envio.enviar('curto', 'POST', '/descanso', { tipo: 'curto' })}
              title="Volta os espaços de pacto" className={`${classeBotaoContorno} px-1!`}>
              Descanso curto
            </Botao>
            <Botao ocupado={envio.pendente !== null} onClick={longo} className={`${classeBotaoContorno} px-1!`}>Descanso longo</Botao>
          </div>
        </>
      )}
    </Secao>
  )
}

// Topo da aba Magias: CD, ataque e os espaços. Joia cheia = espaço disponível; clicar gasta, clicar na vazia devolve.
export function Conjuracao({ ficha, podeEditar, onAtualizada, rolador }: PropsSecao) {
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const { conjuracao, espacos, pacto } = ficha.calculado
  if (conjuracao.length === 0) return null
  const linhas = [
    ...espacos.map((e) => ({ ...e, alvo: e.circulo as number | 'pacto', rotulo: `${e.circulo}º círculo` })),
    ...(pacto ? [{ ...pacto, alvo: 'pacto' as const, rotulo: `Pacto (${pacto.circulo}º)` }] : []),
  ]
  return (
    <Secao titulo="Conjuração" envio={envio}>
      <ul className="space-y-1.5">
        {conjuracao.map(({ classe, atributo, cd, ataque }) => (
          <li key={classe} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span><strong>{NOME_CLASSE_DND[classe]}</strong> <span className="text-xs uppercase">({atributo})</span></span>
            <span className="flex items-center gap-2">
              <span>CD <span className="font-datilo text-base">{cd}</span></span>
              <BotaoRolar alvo={{ tipo: 'ataqueMagico', classe }} rolador={rolador} leitor={`Rolar Ataque ${sinal(ataque)}: magia de ${NOME_CLASSE_DND[classe]}`}
                className="min-h-9 rounded-sm border-2 border-tinta-900 px-2.5">
                Ataque <span className="font-datilo text-base">{sinal(ataque)}</span>
              </BotaoRolar>
            </span>
          </li>
        ))}
      </ul>
      {linhas.map(({ alvo, rotulo, total, gastos }) => {
        const livres = total - gastos
        return (
          <div key={alvo} role="group" aria-label={`Espaços de magia: ${rotulo}`} className="flex items-center gap-2">
            {/* Sem shrink-0: no painel estreito, com quatro joias, a largura do rótulo cede e o número não sai da folha. */}
            <span className="w-20">{rotulo}</span>
            <span className="flex flex-1">
              {Array.from({ length: total }, (_, i) => {
                const cheia = i < livres
                if (!podeEditar) return <Joia key={i} cheia={cheia} className="m-1 h-6 w-6" />
                return (
                  // Todas as cheias fazem o mesmo, e todas as vazias também: no Tab entram só a última cheia e a primeira vazia.
                  <Botao key={i} ocupado={envio.pendente !== null} tabIndex={i === livres - 1 || i === livres ? 0 : -1}
                    aria-label={`${cheia ? 'Gastar' : 'Recuperar'} espaço: ${rotulo}`} title={cheia ? 'Gastar' : 'Recuperar'}
                    onClick={() => envio.enviar(`espaco-${alvo}`, 'POST', '/espacos', { circulo: alvo, gastos: gastos + (cheia ? 1 : -1) })}
                    className="flex h-10 w-10 items-center justify-center rounded-sm hover:bg-tinta-900/10 focus-visible:outline-2 focus-visible:outline-tinta-900">
                    <Joia cheia={cheia} className="h-7 w-7" />
                  </Botao>
                )
              })}
            </span>
            <span className="font-datilo" aria-live="polite">{livres}/{total}<span className="sr-only"> disponíveis</span></span>
          </div>
        )
      })}
    </Secao>
  )
}
