import { describe, expect, it } from 'vitest'
import {
  aplicarMorte, curar, descansoCurto, descansoLongo, estabilizar, estadoDaVida, pedidoDadoDeVida, RegraDndViolada, rolarDadoDeVida, sofrerDano, type VidaDnd,
} from './vida.js'

const vida = (campos: Partial<VidaDnd> = {}): VidaDnd => ({
  pv_atual: 6, pv_maximo_cache: 12, pv_temp: 0, exaustao: 0, morteSucessos: 0, morteFalhas: 0, ...campos,
})
const caido = (campos: Partial<VidaDnd> = {}) => vida({ pv_atual: 0, ...campos })
const d20 = (dado: number, bonus = 0) => ({ dados: [dado], modo: 'maior', total: dado + bonus })

describe('dano', () => {
  it('tira primeiro dos temporários (exemplo do SRD: 5 temporários, 7 de dano)', () => {
    expect(sofrerDano(vida({ pv_temp: 5 }), 7)).toMatchObject({ pv_atual: 4, pv_temp: 0 })
    expect(sofrerDano(vida({ pv_temp: 5 }), 3)).toMatchObject({ pv_atual: 6, pv_temp: 2 })
  })

  it('morte instantânea quando a sobra alcança o máximo (exemplo do SRD: 12 de máximo, 6 atuais, 18 de dano)', () => {
    expect(sofrerDano(vida(), 17)).toEqual({ pv_atual: 0, pv_temp: 0, morteSucessos: 0, morteFalhas: 0 })
    expect(sofrerDano(vida(), 18)).toEqual({ pv_atual: 0, pv_temp: 0, morteSucessos: 0, morteFalhas: 3 })
    expect(sofrerDano(vida({ pv_temp: 1 }), 18)).toMatchObject({ morteFalhas: 0 }) // o temporário entra na conta
  })

  it('caído: uma falha, deixa de ser estável; dano ≥ máximo mata', () => {
    expect(sofrerDano(caido({ morteSucessos: 2, morteFalhas: 1 }), 1)).toMatchObject({ morteSucessos: 2, morteFalhas: 2 })
    const era = caido({ morteSucessos: 3 })
    const ficou = { ...era, ...sofrerDano(era, 1) }
    expect(ficou).toMatchObject({ morteSucessos: 0, morteFalhas: 1 })
    expect(estadoDaVida(ficou)).toBe('CAIDO')
    expect(sofrerDano(caido(), 11)).toMatchObject({ morteFalhas: 1 })
    expect(sofrerDano(caido(), 12)).toMatchObject({ morteFalhas: 3 })
    expect(sofrerDano(caido({ morteFalhas: 3 }), 1)).toMatchObject({ morteFalhas: 3 })
  })

  it('crítico: duas falhas em quem está caído, sem passar de três; em quem está de pé não muda nada', () => {
    expect(sofrerDano(caido(), 1, true)).toMatchObject({ morteFalhas: 2 })
    expect(sofrerDano(caido({ morteFalhas: 2 }), 1, true)).toMatchObject({ morteFalhas: 3 })
    expect(sofrerDano(caido({ morteSucessos: 3 }), 1, true)).toMatchObject({ morteSucessos: 0, morteFalhas: 2 })
    expect(sofrerDano(caido({ pv_temp: 5 }), 5, true)).toMatchObject({ morteFalhas: 0 })
    expect(sofrerDano(vida(), 6, true)).toMatchObject({ pv_atual: 0, morteFalhas: 0 })
  })

  it('dano 0 ou todo absorvido pelos temporários não marca falha', () => {
    expect(sofrerDano(caido(), 0)).toMatchObject({ morteFalhas: 0 })
    expect(sofrerDano(caido({ pv_temp: 5 }), 5)).toMatchObject({ pv_temp: 0, morteFalhas: 0 })
  })
})

describe('cura', () => {
  it('não passa do máximo e zera a contagem de morte', () => {
    expect(curar(vida(), 100).pv_atual).toBe(12)
    expect(curar(caido({ morteSucessos: 1, morteFalhas: 2 }), 3)).toEqual({ pv_atual: 3, morteSucessos: 0, morteFalhas: 0 })
    expect(curar(caido({ morteFalhas: 2 }), 0)).toEqual({ pv_atual: 0, morteSucessos: 0, morteFalhas: 2 })
  })
})

describe('estabilizar', () => {
  it('apaga as falhas antigas: 1 de dano depois derruba com 1 falha, não mata', () => {
    const era = caido({ morteSucessos: 1, morteFalhas: 2 })
    const estavel = { ...era, ...estabilizar(era) }
    expect(estadoDaVida(estavel)).toBe('ESTAVEL')
    const ferido = { ...estavel, ...sofrerDano(estavel, 1) }
    expect(ferido).toMatchObject({ morteSucessos: 0, morteFalhas: 1 })
    expect(estadoDaVida(ferido)).toBe('CAIDO')
  })

  it('só vale para quem está morrendo', () => {
    for (const v of [vida(), caido({ morteSucessos: 3 }), caido({ morteFalhas: 3 }), caido({ exaustao: 6 })]) {
      expect(() => estabilizar(v)).toThrow(RegraDndViolada)
    }
  })
})

describe('salvaguarda contra a morte', () => {
  it('10 ou mais é sucesso, contando a exaustão', () => {
    expect(aplicarMorte(caido(), d20(10))).toEqual({ pv_atual: 0, morteSucessos: 1, morteFalhas: 0 })
    expect(aplicarMorte(caido(), d20(9))).toEqual({ pv_atual: 0, morteSucessos: 0, morteFalhas: 1 })
    expect(aplicarMorte(caido({ exaustao: 1 }), d20(11, -2))).toMatchObject({ morteFalhas: 1 })
  })

  it('1 natural são duas falhas; 20 natural volta com 1 PV mesmo exausto', () => {
    expect(aplicarMorte(caido(), d20(1))).toMatchObject({ morteFalhas: 2 })
    expect(aplicarMorte(caido({ morteFalhas: 2 }), d20(1))).toMatchObject({ morteFalhas: 3 })
    expect(aplicarMorte(caido({ morteSucessos: 1, morteFalhas: 2 }), d20(20, -10))).toEqual({ pv_atual: 1, morteSucessos: 0, morteFalhas: 0 })
    expect(aplicarMorte(caido(), { dados: [20, 1], modo: 'menor', total: 1 })).toMatchObject({ morteFalhas: 2 })
  })

  it('três sucessos estabilizam, três falhas matam', () => {
    const estavel = aplicarMorte(caido({ morteSucessos: 2, morteFalhas: 2 }), d20(15))
    expect(estavel).toEqual({ pv_atual: 0, morteSucessos: 3, morteFalhas: 0 })
    expect(estadoDaVida({ ...estavel, exaustao: 0 })).toBe('ESTAVEL')
    expect(estadoDaVida({ ...aplicarMorte(caido({ morteFalhas: 2 }), d20(5)), exaustao: 0 })).toBe('MORTO')
  })
})

describe('descansos', () => {
  it('longo: tudo volta e a exaustão cai 1', () => {
    expect(descansoLongo(vida({ pv_atual: 1, pv_temp: 4, exaustao: 2 }))).toEqual({
      ficha: {
        pv_atual: 12, pv_temp: 0, exaustao: 1, morteSucessos: 0, morteFalhas: 0, espacosGastos: [0, 0, 0, 0, 0, 0, 0, 0, 0], pactoGastos: 0,
      },
      classes: { dadosVidaGastos: 0 },
    })
    expect(descansoLongo(vida()).ficha.exaustao).toBe(0)
  })

  it('curto: volta o pacto e mais nada', () => expect(descansoCurto(vida())).toEqual({ pactoGastos: 0 }))

  it('quem está com 0 PV ou morto de exaustão não descansa nem gasta dado', () => {
    for (const v of [caido(), vida({ exaustao: 6 })]) {
      expect(() => descansoCurto(v)).toThrow(RegraDndViolada)
      expect(() => descansoLongo(v)).toThrow(RegraDndViolada)
      expect(() => pedidoDadoDeVida({ ...v, con: 10, classes: [{ classe: 'MAGO', nivel: 1, dadosVidaGastos: 0 }] }, 6)).toThrow(RegraDndViolada)
    }
  })

  it('dado de vida: gasta da classe que ainda tem, soma Con, cura no mínimo 1', () => {
    const ficha = {
      ...vida(), con: 6,
      classes: [
        { classe: 'GUERREIRO' as const, nivel: 2, dadosVidaGastos: 2 },
        { classe: 'PALADINO' as const, nivel: 1, dadosVidaGastos: 0 },
        { classe: 'MAGO' as const, nivel: 1, dadosVidaGastos: 1 },
      ],
    }
    expect(pedidoDadoDeVida(ficha, 10)).toEqual({ classe: 'PALADINO', nomeTeste: 'Dado de vida (d10)', pedido: { quantidade: 1, faces: 10, modificador: -2 } })
    expect(() => pedidoDadoDeVida(ficha, 6)).toThrow('Nenhum d6 de vida disponível')
    expect(() => pedidoDadoDeVida(ficha, 12)).toThrow(RegraDndViolada)
    const { pedido } = pedidoDadoDeVida(ficha, 10)
    expect(rolarDadoDeVida(pedido, () => 1).total).toBe(1) // 1 - 2: o bilhete mostra o que foi curado
    expect(rolarDadoDeVida(pedido, () => 6).total).toBe(4)
  })
})
