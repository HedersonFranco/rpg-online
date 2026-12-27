import { useState } from 'react'
import { useAtrasado } from '../../hooks/useAtrasado'
import { useRolarTeste } from '../../hooks/useRolarTeste'
import { api, mensagemDeErro } from '../../services/api'
import { NEX_TIERS, NOME_CLASSE, type Ficha, type TipoEntrada } from '../../services/tipos'
import { Alerta, Spinner } from '../ui/Feedback'
import { Abas, type Aba } from '../ui/Abas'
import { AnuncioDaRolagem, BilheteRolagem } from '../Chat/BilheteRolagem'
import { Botao } from '../FichaDnd/pecas'
import { Folha } from '../ui/arquivo'
import { FotoColada } from '../ui/FotoColada'
import { Icone } from '../ui/Icone'
import { classeAbaFolha, classeBotaoIconeFolha, classeRotulo, classeSelect, condensado } from '../ui/estilosArquivo'
import { AbaEntradas, AbaFavoritos } from './AbaEntradas'
import { AbaInventario } from './AbaInventario'
import { AbaPericias } from './AbaPericias'
import { DefesaFicha } from './DefesaFicha'
import { HabilidadesDeClasse } from './HabilidadesDeClasse'
import { PentagonoAtributos } from './PentagonoAtributos'

type Recurso = 'pv' | 'pe' | 'san'

// Mesmo teto do servidor (ficha.service.ts, TETO_RECURSO) — só evita pedir o que ele recusaria.
const TETO_RECURSO = 999

// Ordem e nomes da ficha oficial: Vida, Sanidade, Esforço. Cada recurso tem a sua tinta.
// `passaDoMaximo`: habilidades do sistema dão Vida/Sanidade acima do máximo (o servidor aceita);
// Esforço para no máximo. `passo5`: botões de −5/+5 (dano e gasto de PE vêm em blocos).
const RECURSOS: { chave: Recurso; rotulo: string; cor: string; passaDoMaximo: boolean; passo5: boolean }[] = [
  { chave: 'pv', rotulo: 'Vida', cor: 'bg-recurso-vida', passaDoMaximo: true, passo5: true },
  { chave: 'san', rotulo: 'Sanidade', cor: 'bg-recurso-sanidade', passaDoMaximo: true, passo5: false },
  { chave: 'pe', rotulo: 'Esforço', cor: 'bg-recurso-esforco', passaDoMaximo: false, passo5: true },
]

const ABAS: Aba<AbaFicha>[] = [
  { chave: 'favoritos', rotulo: <span className="inline-flex items-center gap-1.5"><Icone nome="estrela" className="h-3.5 w-3.5" />Favoritos</span> },
  { chave: 'pericias', rotulo: 'Perícias' },
  { chave: 'RITUAL', rotulo: 'Rituais' },
  { chave: 'HABILIDADE', rotulo: 'Habilidades' },
  { chave: 'PODER', rotulo: 'Poderes' },
  { chave: 'EQUIPAMENTO', rotulo: 'Equipamentos' },
  { chave: 'inventario', rotulo: 'Inventário' },
]

type AbaFicha = 'favoritos' | 'pericias' | TipoEntrada | 'inventario'

const TIPOS_ENTRADA: readonly string[] = ['RITUAL', 'HABILIDADE', 'PODER', 'EQUIPAMENTO'] satisfies TipoEntrada[]

function atualDe(ficha: Ficha, recurso: Recurso) {
  return ficha[`${recurso}_atual`]
}

function maximoDe(ficha: Ficha, recurso: Recurso) {
  return ficha[`${recurso}_maximo_cache`]
}

// Tudo que aparece aqui vem do backend. Os botões +/− só PEDEM um novo valor
// atual; o servidor valida (≥ 0; Esforço ≤ máximo) e a tela exibe o que ele devolver.
export function VisaoFicha({
  ficha,
  podeEditar,
  onAtualizada,
}: {
  ficha: Ficha
  podeEditar: boolean
  onAtualizada: (ficha: Ficha) => void
}) {
  const [aba, setAba] = useState<AbaFicha>('pericias')
  const [pendente, setPendente] = useState<Recurso | 'nex' | 'defesa' | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [erroFoto, setErroFoto] = useState<string | null>(null)
  const mostrarSpinner = useAtrasado(pendente !== null)
  // Rolar perícia/atributo: só quem pode editar a ficha (o servidor confere a mesma regra).
  const teste = useRolarTeste(ficha.id)
  const rolar = podeEditar ? teste.rolarTeste : undefined
  // Rolagem de arma: o bilhete fica embaixo dos botões da arma; o resto continua no pé da ficha.
  const naArma = teste.entradaDaUltima
    ? { entradaId: teste.entradaDaUltima, rolagem: teste.ultima, erro: teste.erro, dispensar: teste.dispensar }
    : null

  // scroll-mb: quem anda pelo teclado não para com o foco escondido atrás do bilhete.
  const bilheteNoPe = (teste.ultima || teste.erro) && !naArma

  async function enviar(campo: Recurso | 'nex' | 'defesa', corpo: Record<string, number>) {
    setErro(null)
    setPendente(campo)
    try {
      const { ficha: atualizada } = await api<{ ficha: Ficha }>(`/fichas/${ficha.id}`, { method: 'PATCH', body: corpo })
      onAtualizada(atualizada)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setPendente(null)
    }
  }

  // −5 com 3 de Vida pede 0; +5 de Esforço com 33/35 pede 35 — o botão não pede o que o servidor recusaria.
  const ajustar = (recurso: Recurso, delta: number, teto: number) =>
    enviar(recurso, { [`${recurso}_atual`]: Math.min(teto, Math.max(0, atualDe(ficha, recurso) + delta)) })

  return (
    // @container: o painel tem largura ajustável (320–560px) — as divisórias e a Defesa se ajustam
    // à largura da FOLHA, não da janela. Abaixo de 18.5rem de conteúdo, "Equipamentos" não cabe em 3 colunas.
    <Folha reserva={`ficha-${ficha.id}-aba-${aba}`} className={`@container space-y-6 p-4 sm:p-4 ${bilheteNoPe ? '[&_:is(button,input,select,textarea)]:scroll-mb-32' : ''}`}>
      <AnuncioDaRolagem rolagem={teste.ultima} />
      <div className="flex items-center gap-3">
        <FotoColada nome={ficha.nome} url={ficha.avatarUrl} caminho={`/fichas/${ficha.id}/avatar`} podeEditar={podeEditar}
          onSalvo={({ ficha: atualizada }: { ficha: Ficha }) => onAtualizada(atualizada)} onErro={setErroFoto} className="h-16 w-14 text-2xl" />
        <div className="min-w-0">
          <h3 className={`truncate text-2xl leading-tight font-extrabold ${condensado}`}>{ficha.nome}</h3>
          <p className="text-sm text-tinta-700">
            {ficha.origem} · {NOME_CLASSE[ficha.classe]} · {ficha.trilha}
          </p>
        </div>
      </div>
      {erroFoto && <Alerta tom="papel" mensagem={erroFoto} />}

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          {podeEditar ? (
            <label htmlFor={`nex-${ficha.id}`} className={`${classeRotulo} mb-0`}>NEX</label>
          ) : (
            <span className={`${classeRotulo} mb-0`}>NEX</span>
          )}
          {podeEditar ? (
            <div className="w-24">
              <select id={`nex-${ficha.id}`} value={ficha.nex} disabled={pendente !== null}
                onChange={(e) => enviar('nex', { nex: Number(e.target.value) })} className={`${classeSelect(false)} py-1`}>
                {NEX_TIERS.map((n) => <option key={n} value={n}>{n}%</option>)}
              </select>
            </div>
          ) : (
            <span className="font-datilo text-base">{ficha.nex}%</span>
          )}
        </div>
        <div className="h-2 rounded-[2px] bg-papel-300/70" aria-hidden="true">
          <div className="h-2 rounded-[2px] bg-tinta-900" style={{ width: `${ficha.nex}%` }} />
        </div>
      </div>

      <PentagonoAtributos atributos={ficha} onRolar={rolar && ((nome) => rolar({ tipo: 'atributo', nome }))} rolando={teste.rolando} />

      <DefesaFicha ficha={ficha} podeEditar={podeEditar} pendente={pendente !== null}
        onBonus={(bonus) => enviar('defesa', { defesa_bonus: bonus })} />

      <div className="space-y-4" role="group" aria-label="Recursos">
        {RECURSOS.map(({ chave, rotulo, cor, passaDoMaximo, passo5 }) => {
          const atual = atualDe(ficha, chave)
          const maximo = maximoDe(ficha, chave)
          const acima = atual > maximo
          const teto = passaDoMaximo ? TETO_RECURSO : maximo
          const ocupado = pendente !== null // Botao: o foco do teclado fica no −/+ enquanto salva
          return (
            <div key={chave}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <p className={`text-sm font-extrabold tracking-[0.12em] uppercase ${condensado}`}>{rotulo}</p>
                <p className="flex items-baseline gap-1.5 font-datilo text-base" aria-live="polite">
                  {pendente === chave && mostrarSpinner ? <Spinner tamanho="sm" /> : (
                    <>
                      {acima && <span className={`rounded-[2px] bg-tinta-900 px-1 font-arquivo text-xs font-bold tracking-[0.08em] text-papel-50 uppercase ${condensado}`}>acima do máx.</span>}
                      <span>{atual}<span className="text-tinta-600">/{maximo}</span></span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {podeEditar && passo5 && (
                  <Botao aria-label={`Diminuir 5 de ${rotulo}`} title={`−5 de ${rotulo}`} onClick={() => ajustar(chave, -5, teto)}
                    ocupado={ocupado} bloqueado={atual <= 0} className={`${classeBotaoIconeFolha} font-datilo text-sm`}>
                    −5
                  </Botao>
                )}
                {podeEditar && (
                  <Botao aria-label={`Diminuir ${rotulo}`} onClick={() => ajustar(chave, -1, teto)}
                    ocupado={ocupado} bloqueado={atual <= 0} className={classeBotaoIconeFolha}>
                    <Icone nome="menos" className="h-4 w-4" />
                  </Botao>
                )}
                {/* Acima do máximo: barra cheia com tracejado de tinta por cima (o excedente não cabe na régua). */}
                <div className="relative h-3 min-w-6 flex-1 overflow-hidden rounded-[2px] bg-papel-300/70" aria-hidden="true">
                  <div className={`h-full ${cor} transition-[width] duration-200 motion-reduce:transition-none`} style={{ width: `${maximo > 0 ? Math.min(100, (atual / maximo) * 100) : 0}%` }} />
                  {acima && <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_4px,rgb(255_255_255/0.45)_4px_6px)]" />}
                </div>
                {podeEditar && (
                  <Botao aria-label={`Aumentar ${rotulo}`} onClick={() => ajustar(chave, 1, teto)}
                    ocupado={ocupado} bloqueado={atual >= teto} className={classeBotaoIconeFolha}>
                    <Icone nome="mais" className="h-4 w-4" />
                  </Botao>
                )}
                {podeEditar && passo5 && (
                  <Botao aria-label={`Aumentar 5 de ${rotulo}`} title={`+5 de ${rotulo}`} onClick={() => ajustar(chave, 5, teto)}
                    ocupado={ocupado} bloqueado={atual >= teto} className={`${classeBotaoIconeFolha} font-datilo text-sm`}>
                    +5
                  </Botao>
                )}
              </div>
            </div>
          )
        })}
        {erro && <Alerta tom="papel" mensagem={erro} />}
      </div>

      <div>
        <Abas abas={ABAS} ativa={aba} onTrocar={setAba} rotulo="Seções da ficha" idBase={`ficha-${ficha.id}`}
          // Favoritos ocupa a linha de cima inteira: é o atalho; as seis divisórias seguem em 3×2 embaixo.
          classeAba={(ativa, chave) => `${classeAbaFolha(ativa)}${chave === 'favoritos' ? ' col-span-full' : ''}`}
          classeLista="grid grid-cols-2 gap-1.5 @min-[18.5rem]:grid-cols-3" />
        <div role="tabpanel" id={`ficha-${ficha.id}-painel`} aria-labelledby={`ficha-${ficha.id}-aba-${aba}`} className="pt-4 text-sm">
          {aba === 'favoritos' && <AbaFavoritos ficha={ficha} podeEditar={podeEditar} onAtualizada={onAtualizada}
            onRolar={rolar} rolando={teste.rolando} naArma={naArma} />}
          {aba === 'pericias' && <AbaPericias ficha={ficha} podeEditar={podeEditar} onAtualizada={onAtualizada}
            onRolar={rolar && ((nome) => rolar({ tipo: 'pericia', nome }))} rolando={teste.rolando} />}
          {aba === 'HABILIDADE' && <HabilidadesDeClasse ficha={ficha} />}
          {TIPOS_ENTRADA.includes(aba) && (
            <AbaEntradas key={aba} ficha={ficha} tipo={aba as TipoEntrada} podeEditar={podeEditar} onAtualizada={onAtualizada}
              onRolar={rolar} rolando={teste.rolando} naArma={naArma} />
          )}
          {aba === 'inventario' && <AbaInventario ficha={ficha} podeEditar={podeEditar} onAtualizada={onAtualizada} />}
        </div>
      </div>
      {bilheteNoPe && (
        // Fica grudado no pé do painel enquanto se rola a lista: o resultado aparece onde a pessoa está.
        <div className="sticky bottom-2 z-10">
          {teste.erro ? <Alerta tom="papel" mensagem={teste.erro} /> : teste.ultima && <BilheteRolagem rolagem={teste.ultima} onFechar={teste.dispensar} />}
        </div>
      )}
    </Folha>
  )
}
