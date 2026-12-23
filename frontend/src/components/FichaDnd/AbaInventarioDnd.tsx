import { useState } from 'react'
import { Alerta, Spinner } from '../ui/Feedback'
import { classeBotaoTinta, classeCampo } from '../ui/estilosArquivo'
import { focarDepois, useEnvioFicha, type PropsFicha } from './comum'

// Texto livre: dinheiro e coisas soltas. Arma e item com descrição própria vão na aba Itens.
export function AbaInventarioDnd({ ficha, podeEditar, onAtualizada }: PropsFicha) {
  const salvo = ficha.inventario ?? ''
  // Só o que a pessoa digitou e ainda não salvou: sem rascunho, o campo acompanha o que os outros salvam.
  const [rascunho, setRascunho] = useState<string | null>(null)
  const texto = rascunho ?? salvo
  const { enviar, pendente, lento, erro } = useEnvioFicha(ficha.id, onAtualizada)
  const salvando = pendente !== null
  const idSalvo = `inventario-${ficha.id}-salvo`

  async function salvar() {
    if (await enviar('inventario', 'PATCH', '', { inventario: texto })) focarDepois(idSalvo, () => setRascunho(null))
  }

  if (!podeEditar) {
    return salvo.trim()
      ? <p className="font-datilo break-words whitespace-pre-wrap">{salvo}</p>
      : <p className="py-4 text-center text-tinta-700">Inventário vazio.</p>
  }
  return (
    <div className="space-y-3">
      <textarea aria-label="Inventário" rows={8} maxLength={10000} value={texto} onChange={(e) => setRascunho(e.target.value === salvo ? null : e.target.value)} disabled={salvando}
        placeholder="Anotações livres: moedas, itens soltos, tesouros..." className={`${classeCampo} text-sm`} />
      {erro && <Alerta tom="papel" mensagem={erro} />}
      {rascunho !== null ? (
        <button type="button" onClick={salvar} disabled={salvando} className={classeBotaoTinta}>
          {lento && <Spinner tamanho="sm" />}
          {salvando ? 'Salvando...' : 'Salvar inventário'}
        </button>
      ) : (
        <p id={idSalvo} tabIndex={-1} role="status" className="text-tinta-700">Inventário salvo.</p>
      )}
    </div>
  )
}
