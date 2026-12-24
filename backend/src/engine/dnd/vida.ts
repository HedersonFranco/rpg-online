import { rolar, type PedidoRolagem } from '../rolagem.js'
import { CLASSES_DND, modificador, type ClasseDnd } from './catalogo.js'

// Vida, morte e descansos da quinta edição (docs/DND.md). Cada função recebe a ficha como está no banco e
// devolve só os campos que mudam, prontos para o update.

// O pedido é válido, mas a regra não deixa agora (quem chama responde 400 com a mensagem).
export class RegraDndViolada extends Error {}

export type VidaDnd = {
  pv_atual: number
  pv_maximo_cache: number
  pv_temp: number
  exaustao: number
  morteSucessos: number
  morteFalhas: number
}
export type EstadoDnd = 'ATIVO' | 'CAIDO' | 'ESTAVEL' | 'MORTO'

export function estadoDaVida(v: Pick<VidaDnd, 'pv_atual' | 'exaustao' | 'morteSucessos' | 'morteFalhas'>): EstadoDnd {
  if (v.exaustao >= 6 || v.morteFalhas >= 3) return 'MORTO'
  if (v.pv_atual > 0) return 'ATIVO'
  return v.morteSucessos >= 3 ? 'ESTAVEL' : 'CAIDO'
}

// `critico`: só muda alguma coisa para quem já está com 0 PV.
export function sofrerDano(v: VidaDnd, dano: number, critico = false) {
  const absorvido = Math.min(v.pv_temp, dano)
  const resto = dano - absorvido
  const depois = { pv_atual: v.pv_atual, pv_temp: v.pv_temp - absorvido, morteSucessos: v.morteSucessos, morteFalhas: v.morteFalhas }
  // Os temporários seguraram tudo: nem quem está caído marca falha.
  if (resto === 0) return depois

  depois.pv_atual = Math.max(0, v.pv_atual - resto)
  if (resto - v.pv_atual >= v.pv_maximo_cache) return { ...depois, morteSucessos: 0, morteFalhas: 3 } // morte instantânea
  if (v.pv_atual === 0) {
    depois.morteFalhas = Math.min(3, v.morteFalhas + (critico ? 2 : 1))
    if (v.morteSucessos >= 3) depois.morteSucessos = 0 // deixa de ser estável e recomeça a contagem
  }
  return depois
}

// Também levanta quem morreu por falhas (magia de reviver): quem decide se pode é a mesa.
export function curar(v: VidaDnd, cura: number) {
  if (cura <= 0) return { pv_atual: v.pv_atual, morteSucessos: v.morteSucessos, morteFalhas: v.morteFalhas }
  return { pv_atual: Math.min(v.pv_maximo_cache, v.pv_atual + cura), morteSucessos: 0, morteFalhas: 0 }
}

// Socorro (Medicina, magia): estável, com a contagem limpa. Se o teste passou, quem decide é a mesa.
export function estabilizar(v: VidaDnd) {
  if (estadoDaVida(v) !== 'CAIDO') throw new RegraDndViolada('Só dá para estabilizar quem está morrendo, com 0 Pontos de Vida')
  return { morteSucessos: 3, morteFalhas: 0 }
}

// O d20 que valeu: o único, o maior (vantagem) ou o menor (desvantagem).
export const dadoQueValeu = (r: { dados: number[]; modo: string }) => (r.modo === 'menor' ? Math.min(...r.dados) : Math.max(...r.dados))

// Resultado da salvaguarda contra a morte. Quem pode rolar já foi conferido em pedidoDeTesteDnd.
export function aplicarMorte(v: VidaDnd, rolagem: { dados: number[]; modo: string; total: number }) {
  const natural = dadoQueValeu(rolagem)
  if (natural === 20) return { pv_atual: 1, morteSucessos: 0, morteFalhas: 0 }
  if (natural !== 1 && rolagem.total >= 10) {
    const sucessos = v.morteSucessos + 1
    return { pv_atual: 0, morteSucessos: sucessos, morteFalhas: sucessos >= 3 ? 0 : v.morteFalhas }
  }
  return { pv_atual: 0, morteSucessos: v.morteSucessos, morteFalhas: Math.min(3, v.morteFalhas + (natural === 1 ? 2 : 1)) }
}

function garantirQueDescansa(v: VidaDnd) {
  if (estadoDaVida(v) !== 'ATIVO') throw new RegraDndViolada('Para descansar, é preciso estar vivo e com pelo menos 1 Ponto de Vida')
}

export function descansoCurto(v: VidaDnd) {
  garantirQueDescansa(v)
  return { pactoGastos: 0 }
}

// `ficha` vai no update da ficha; `classes`, em todas as linhas de classe dela.
export function descansoLongo(v: VidaDnd) {
  garantirQueDescansa(v)
  return {
    ficha: {
      pv_atual: v.pv_maximo_cache,
      pv_temp: 0,
      exaustao: Math.max(0, v.exaustao - 1),
      morteSucessos: 0,
      morteFalhas: 0,
      espacosGastos: Array<number>(9).fill(0),
      pactoGastos: 0,
    },
    classes: { dadosVidaGastos: 0 },
  }
}

// Gastar um dado de vida: o pedido vai para rolarDadoDeVida(); `classe` é a linha que soma 1 em dadosVidaGastos.
export function pedidoDadoDeVida(
  ficha: VidaDnd & { con: number; classes: { classe: ClasseDnd; nivel: number; dadosVidaGastos: number }[] },
  dado: number,
) {
  garantirQueDescansa(ficha)
  const linha = ficha.classes.find((c) => CLASSES_DND[c.classe].dado === dado && c.dadosVidaGastos < c.nivel)
  if (!linha) throw new RegraDndViolada(`Nenhum d${dado} de vida disponível`)
  return { classe: linha.classe, nomeTeste: `Dado de vida (d${dado})`, pedido: { quantidade: 1, faces: dado, modificador: modificador(ficha.con) } }
}

// Constituição negativa nunca zera a cura: o mínimo é 1, também no bilhete que a mesa vê.
export function rolarDadoDeVida(pedido: PedidoRolagem, aleatorio?: (faces: number) => number) {
  const r = rolar(pedido, aleatorio)
  return { ...r, total: Math.max(1, r.total) }
}
