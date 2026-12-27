import { useState } from 'react'
import { useRolarTeste, type AlvoDnd } from '../../hooks/useRolarTeste'
import type { TipoEntradaDnd, Vantagem } from '../../services/tipos'
import { AnuncioDaRolagem, BilheteRolagem } from '../Chat/BilheteRolagem'
import { Abas, type Aba } from '../ui/Abas'
import { Folha } from '../ui/arquivo'
import { Alerta } from '../ui/Feedback'
import { FotoColada } from '../ui/FotoColada'
import { Icone } from '../ui/Icone'
import { classeAbaFolha, classeBotaoContorno, condensado } from '../ui/estilosArquivo'
import { AbaEntradasDnd, AbaFavoritosDnd } from './AbaEntradasDnd'
import { AbaInventarioDnd } from './AbaInventarioDnd'
import { AbaPericiasDnd } from './AbaPericiasDnd'
import { descreverClasses, focarDepois, useFocoDeReserva, type PropsFicha, type Rolador } from './comum'
import { FormClasses, FormDados } from './formularios'
import { Botao } from './pecas'
import { Atributos, Condicoes, Descanso, Numeros, Vida } from './secoes'

type AbaFicha = 'favoritos' | 'pericias' | TipoEntradaDnd | 'inventario'

const ABAS: Aba<AbaFicha>[] = [
  { chave: 'favoritos', rotulo: <span className="inline-flex items-center gap-1.5"><Icone nome="estrela" className="h-3.5 w-3.5" />Favoritos</span> },
  { chave: 'pericias', rotulo: 'Perícias' },
  { chave: 'MAGIA', rotulo: 'Magias' },
  { chave: 'CARACTERISTICA', rotulo: 'Características' },
  { chave: 'TALENTO', rotulo: 'Talentos' },
  { chave: 'ITEM', rotulo: 'Itens' },
  { chave: 'inventario', rotulo: 'Inventário' },
]

// Rolagens sem d20: vantagem não vale para elas, então também não a gastam.
const SEM_D20: AlvoDnd['tipo'][] = ['dano', 'critico', 'dadoVida']

// Tudo que aparece aqui vem calculado do servidor; os botões só pedem.
export function VisaoFichaDnd({ ficha, podeEditar, onAtualizada }: PropsFicha) {
  const [aba, setAba] = useState<AbaFicha>('pericias')
  const [editando, setEditando] = useState<'dados' | 'classes' | null>(null)
  const [vantagem, setVantagem] = useState<Vantagem | null>(null)
  const [erroFoto, setErroFoto] = useState<string | null>(null)
  const teste = useRolarTeste(ficha.id)
  const { calculado } = ficha

  async function rolar(alvo: AlvoDnd) {
    const usada = SEM_D20.includes(alvo.tipo) ? null : vantagem
    // Vale para uma rolagem só; se o servidor recusar, a escolha continua.
    if (await teste.rolarTeste(alvo, usada ?? undefined) && usada) setVantagem(null)
  }

  const rolador: Rolador = {
    rolar: podeEditar ? rolar : undefined,
    rolando: teste.rolando,
    naArma: teste.entradaDaUltima
      ? { entradaId: teste.entradaDaUltima, rolagem: teste.ultima, erro: teste.erro, dispensar: teste.dispensar }
      : null,
  }
  const focoDaAba = useFocoDeReserva(`ficha-${ficha.id}-aba-${aba}`)
  const bilheteNoPe = (teste.ultima !== null || teste.erro !== null) && !rolador.naArma
  const props = { ficha, podeEditar, onAtualizada, rolador }
  const idBotao = (qual: string) => `ficha-${ficha.id}-editar-${qual}`
  function fechar() {
    if (editando) focarDepois(idBotao(editando), () => setEditando(null))
  }

  return (
    // scroll-m: quem anda pelo teclado não para com o foco escondido atrás da barra de vantagem nem do bilhete.
    <Folha reserva={`ficha-${ficha.id}-aba-${aba}`} className={`@container space-y-6 p-4! [&_:is(button,input,select,textarea,summary)]:scroll-mt-16 ${bilheteNoPe ? '[&_:is(button,input,select,textarea,summary)]:scroll-mb-32' : ''}`}>
      <AnuncioDaRolagem rolagem={teste.ultima} />
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <FotoColada nome={ficha.nome} url={ficha.avatarUrl} caminho={`/fichas-dnd/${ficha.id}/avatar`} podeEditar={podeEditar}
            onSalvo={({ ficha: nova }: { ficha: typeof ficha }) => onAtualizada(nova)} onErro={setErroFoto} className="h-16 w-14 text-2xl" />
          <div className="min-w-0">
            <h3 id={`ficha-${ficha.id}-nome`} tabIndex={-1} className={`text-2xl leading-tight font-extrabold break-words ${condensado}`}>{ficha.nome}</h3>
            <p className="text-sm break-words text-tinta-700">{ficha.especie} · {ficha.antecedente}</p>
          </div>
        </div>
        {erroFoto && <Alerta tom="papel" mensagem={erroFoto} />}
        <p className="text-sm break-words">
          <strong>Nível {calculado.nivel}</strong> · {descreverClasses(ficha.classes)}
          {ficha.classes.some((c) => c.subclasse) && (
            <span className="block text-tinta-700">{ficha.classes.map((c) => c.subclasse).filter(Boolean).join(' / ')}</span>
          )}
        </p>
        {calculado.avisosMulticlasse.length > 0 && (
          <div role="note" aria-label="Avisos de multiclasse" className="rounded-[2px] border-2 border-dashed border-tinta-600 px-3 py-2 text-sm">
            {calculado.avisosMulticlasse.map((aviso) => <p key={aviso}>{aviso}</p>)}
            <p className="text-xs text-tinta-700">É só um aviso: a mesa decide se vale.</p>
          </div>
        )}
        {podeEditar && (
          <div className="grid grid-cols-2 gap-2">
            {([['dados', 'Editar ficha'], ['classes', 'Classes e nível']] as const).map(([qual, texto]) => (
              <button key={qual} type="button" id={idBotao(qual)} aria-expanded={editando === qual}
                onClick={() => setEditando(editando === qual ? null : qual)}
                className={`${classeBotaoContorno} min-h-10! px-2! aria-expanded:bg-tinta-900 aria-expanded:text-papel-50`}>
                {texto}
              </button>
            ))}
          </div>
        )}
      </div>

      {editando === 'dados' && <FormDados ficha={ficha} onAtualizada={onAtualizada} onFechar={fechar} />}
      {editando === 'classes' && <FormClasses ficha={ficha} onAtualizada={onAtualizada} onFechar={fechar} />}

      {!editando && (
        <>
          <Vida {...props} />

          {podeEditar && (
            // Grudada no topo do painel (-top-4 desconta a margem interna dele): as rolagens ficam espalhadas pela ficha toda.
            <div role="group" aria-label="Próximo d20" className="sticky -top-4 z-10 -mx-4 flex items-center gap-2 border-y border-papel-300 bg-papel-100 px-4 py-2">
              <span aria-hidden="true" className="flex-1 text-xs leading-tight text-tinta-700">Próximo d20</span>
              {([['vantagem', 'Vantagem'], ['desvantagem', 'Desvantagem']] as const).map(([valor, texto]) => (
                <Botao key={valor} aria-pressed={vantagem === valor} ocupado={teste.rolando !== null}
                  onClick={() => setVantagem(vantagem === valor ? null : valor)}
                  title={`Rola 2d20 e fica com o ${valor === 'vantagem' ? 'maior' : 'menor'}; vale para uma rolagem`}
                  className={`min-h-9 rounded-sm border-2 border-tinta-900 px-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta-900 ${vantagem === valor ? 'bg-tinta-900 text-papel-50' : 'hover:bg-tinta-900/10'}`}>
                  {texto}
                </Botao>
              ))}
            </div>
          )}

          <Numeros {...props} />
          <Atributos {...props} />
          <Condicoes {...props} />
          <Descanso {...props} />

          <div>
            <Abas abas={ABAS} ativa={aba} onTrocar={setAba} rotulo="Seções da ficha" idBase={`ficha-${ficha.id}`}
              classeAba={(ativa, chave) => `${classeAbaFolha(ativa)}${chave === 'favoritos' ? ' col-span-full' : ''}`}
              classeLista="grid grid-cols-2 gap-1.5 @min-[26rem]:grid-cols-3" />
            <div role="tabpanel" id={`ficha-${ficha.id}-painel`} aria-labelledby={`ficha-${ficha.id}-aba-${aba}`} className="pt-4 text-sm" {...focoDaAba}>
              {aba === 'favoritos' && <AbaFavoritosDnd {...props} />}
              {aba === 'pericias' && <AbaPericiasDnd {...props} />}
              {aba === 'inventario' && <AbaInventarioDnd {...props} />}
              {aba !== 'favoritos' && aba !== 'pericias' && aba !== 'inventario' && <AbaEntradasDnd key={aba} tipo={aba} {...props} />}
            </div>
          </div>
        </>
      )}

      {bilheteNoPe && (
        <div className="sticky bottom-2 z-10">
          {teste.erro ? <Alerta tom="papel" mensagem={teste.erro} /> : teste.ultima && <BilheteRolagem rolagem={teste.ultima} onFechar={teste.dispensar} />}
        </div>
      )}
    </Folha>
  )
}
