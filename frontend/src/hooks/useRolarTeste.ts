import { useState } from 'react'
import { mensagemDeErro } from '../services/api'
import type { AtributoDnd, AtributoOP1, ClasseDnd, Rolagem, Vantagem } from '../services/tipos'
import { useSalaSocket } from './useSocket'

export type AlvoTeste =
  | { tipo: 'pericia'; nome: string }
  | { tipo: 'atributo'; nome: AtributoOP1 }
  | { tipo: 'ataque' | 'dano' | 'critico'; entradaId: string }

// Os testes da quinta edição (docs/DND.md → Socket).
export type AlvoDnd =
  | { tipo: 'pericia'; nome: string }
  | { tipo: 'atributo' | 'salvaguarda'; nome: AtributoDnd }
  | { tipo: 'iniciativa' | 'morte' }
  | { tipo: 'dadoVida'; dado: number }
  | { tipo: 'ataque' | 'dano' | 'critico'; entradaId: string }
  | { tipo: 'ataqueMagico'; classe: ClasseDnd }

// Qual botão está rolando: "pericia:Luta", "ataque:<id da arma>", "iniciativa".
export const chaveDoAlvo = ({ tipo, ...qual }: AlvoTeste | AlvoDnd) => [tipo, ...Object.values(qual)].join(':')

// Rolar da ficha: o cliente diz só QUAL teste — o servidor monta os dados e o bônus a partir da
// ficha no banco e manda o resultado pra mesa inteira (chat). `ultima` é o bilhete que a ficha mostra,
// porque o chat pode estar escondido atrás dela. `entradaDaUltima`: a última rolagem foi de uma arma —
// o bilhete vai embaixo dos botões dela, não no pé da ficha (lá ele cobria o Dano logo depois do Ataque).
export function useRolarTeste(fichaId: string) {
  const { emitir, avisarRolagem } = useSalaSocket()
  const [rolando, setRolando] = useState<string | null>(null)
  const [ultima, setUltima] = useState<Rolagem | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [entradaDaUltima, setEntradaDaUltima] = useState<string | null>(null)

  // Devolve se rolou: a ficha da quinta edição só gasta a vantagem escolhida quando deu certo.
  async function rolarTeste(alvo: AlvoTeste | AlvoDnd, vantagem?: Vantagem) {
    setErro(null)
    setRolando(chaveDoAlvo(alvo))
    const entrada = 'entradaId' in alvo ? alvo.entradaId : null
    try {
      const { rolagem } = await emitir<{ rolagem: Rolagem }>('rolagem:teste', { fichaId, ...alvo, vantagem, avisar: avisarRolagem })
      setUltima(rolagem)
      setEntradaDaUltima(entrada)
      return true
    } catch (e) {
      setErro(mensagemDeErro(e))
      setEntradaDaUltima(entrada)
      return false
    } finally {
      setRolando(null)
    }
  }

  function dispensar() {
    setUltima(null)
    setErro(null)
    setEntradaDaUltima(null)
  }

  return { rolarTeste, rolando, ultima, erro, entradaDaUltima, dispensar }
}

export type ResultadoNaArma = { entradaId: string; rolagem: Rolagem | null; erro: string | null; dispensar: () => void }
