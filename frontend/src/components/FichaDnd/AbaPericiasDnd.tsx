import { useState } from 'react'
import { NOME_GRAU_PERICIA, type GrauPericia } from '../../services/tipos'
import { Alerta, Spinner } from '../ui/Feedback'
import { Icone } from '../ui/Icone'
import { classeCampo, classeSelect, condensado } from '../ui/estilosArquivo'
import { sinal, useEnvioFicha, type PropsFicha, type Rolador } from './comum'
import { BotaoRolar } from './pecas'

const GRAUS = Object.entries(NOME_GRAU_PERICIA) as [GrauPericia, string][]

export function AbaPericiasDnd({ ficha, podeEditar, onAtualizada, rolador }: PropsFicha & { rolador: Rolador }) {
  const [busca, setBusca] = useState('')
  const [soTreinadas, setSoTreinadas] = useState(false)
  const envio = useEnvioFicha(ficha.id, onAtualizada)
  const termo = busca.trim().toLocaleLowerCase('pt-BR')
  const visiveis = ficha.calculado.pericias.filter(
    (p) => (!soTreinadas || p.grau !== 'NENHUM') && (!termo || p.nome.toLocaleLowerCase('pt-BR').includes(termo)),
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <input type="search" aria-label="Buscar perícia" placeholder="Buscar perícia" value={busca} onChange={(e) => setBusca(e.target.value)}
          className={`${classeCampo} min-w-32 flex-1 basis-0 py-1.5`} />
        <div role="group" aria-label="Filtrar perícias" className="flex shrink-0 overflow-hidden rounded-sm border-2 border-tinta-900">
          {([[false, 'Todas'], [true, 'Treinadas']] as const).map(([valor, rotulo]) => (
            <button key={rotulo} type="button" aria-pressed={soTreinadas === valor} onClick={() => setSoTreinadas(valor)}
              className={`min-h-10 px-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:-outline-offset-4 ${soTreinadas === valor ? 'bg-tinta-900 text-papel-50 focus-visible:outline-papel-50' : 'hover:bg-tinta-900/10 focus-visible:outline-tinta-900'}`}>
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      {envio.erro && <Alerta tom="papel" mensagem={envio.erro} />}

      {visiveis.length === 0 ? (
        <p className="py-4 text-center text-tinta-700">{soTreinadas && !termo ? 'Nenhuma perícia treinada ainda.' : 'Nenhuma perícia encontrada.'}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className={`text-left text-xs tracking-[0.06em] text-tinta-700 uppercase ${condensado}`}>
              <th className="pb-1.5 font-bold">Perícia</th>
              <th className="px-1.5 pb-1.5 text-center font-bold">
                {rolador.rolar ? <span className="inline-flex items-center gap-1">Bônus <Icone nome="dados" className="h-3.5 w-3.5" /><span className="sr-only">(clique para rolar)</span></span> : 'Bônus'}
              </th>
              <th className="pb-1.5 pl-1.5 font-bold">Treino</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-papel-300">
            {visiveis.map(({ chave, nome, atributo, grau, bonus }) => {
              const treinada = grau !== 'NENHUM'
              return (
                <tr key={chave} className={treinada ? '' : 'text-tinta-600'}>
                  <td className="py-1.5 pr-1">
                    <span className={treinada ? 'font-bold' : ''}>{nome}</span>{' '}
                    <span className="text-xs uppercase">{atributo}</span>
                    {envio.lento === chave && <span className="ml-1.5 align-middle"><Spinner tamanho="sm" /></span>}
                  </td>
                  <td className="py-1 text-center">
                    <BotaoRolar alvo={{ tipo: 'pericia', nome: chave }} rolador={rolador} leitor={`Rolar ${nome} (${sinal(bonus)})`}
                      className={`inline-block min-w-10 rounded-sm px-1 py-1 font-datilo text-base ${rolador.rolar ? 'underline decoration-tinta-600 decoration-dotted underline-offset-4' : ''}`}>
                      {sinal(bonus)}
                    </BotaoRolar>
                  </td>
                  <td className="w-31 py-1">
                    {podeEditar ? (
                      // Não trava enquanto salva: travado, o seletor perderia o foco do teclado. O servidor enfileira.
                      <select aria-label={`Treino em ${nome}`} value={grau}
                        onChange={(e) => envio.enviar(chave, 'POST', '/pericias', { pericia: chave, grau: e.target.value })}
                        className={`${classeSelect(false)} py-1! pr-7! pl-1! text-sm! ${treinada ? '' : 'border-transparent! bg-transparent! hover:border-tinta-600! focus:border-tinta-900!'}`}>
                        {GRAUS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                      </select>
                    ) : NOME_GRAU_PERICIA[grau]}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
