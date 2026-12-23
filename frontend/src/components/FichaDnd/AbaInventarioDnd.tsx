import { useState } from 'react'
import { Alerta, Spinner } from '../ui/Feedback'
import { classeBotaoTinta, classeCampo } from '../ui/estilosArquivo'
import { useEnvioFicha, type PropsFicha } from './comum'

// Texto livre: dinheiro e coisas soltas. Arma e item com descrição própria vão na aba Itens.
export function AbaInventarioDnd({ ficha, podeEditar, onAtualizada }: PropsFicha) {
  const salvo = ficha.inventario ?? ''
  const [texto, setTexto] = useState(salvo)
  const { enviar, pendente, lento, erro } = useEnvioFicha(ficha.id, onAtualizada)
  const salvando = pendente !== null

  if (!podeEditar) {
    return salvo.trim()
      ? <p className="font-datilo break-words whitespace-pre-wrap">{salvo}</p>
      : <p className="py-4 text-center text-tinta-700">Inventário vazio.</p>
  }
  return (
    <div className="space-y-3">
      <textarea aria-label="Inventário" rows={8} maxLength={10000} value={texto} onChange={(e) => setTexto(e.target.value)} disabled={salvando}
        placeholder="Anotações livres: moedas, itens soltos, tesouros..." className={`${classeCampo} text-sm`} />
      {erro && <Alerta tom="papel" mensagem={erro} />}
      {texto !== salvo || salvando ? (
        <button type="button" onClick={() => enviar('inventario', 'PATCH', '', { inventario: texto })} disabled={salvando} className={classeBotaoTinta}>
          {lento && <Spinner tamanho="sm" />}
          {salvando ? 'Salvando...' : 'Salvar inventário'}
        </button>
      ) : (
        <p role="status" className="text-tinta-700">Inventário salvo.</p>
      )}
    </div>
  )
}
