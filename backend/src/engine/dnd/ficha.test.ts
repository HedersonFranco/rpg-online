import { describe, expect, it } from 'vitest'
import { PedidoRolagemInvalido, rolar } from '../rolagem.js'
import {
  avisosMulticlasse, CHAVES_CLASSES_DND, CLASSES_DND, ESPACOS_POR_NIVEL, modificador, motivoClassesInvalidas, pactoDoBruxo, PERICIAS_DND,
  type ClasseDnd,
} from './catalogo.js'
import {
  bonusProficiencia, calcularEntrada, calcularFichaDnd, calcularPvMaximo, conferirDano, espacosDeMagia, marcaDoAtaque, pedidoDeTesteDnd,
  rolarDano, type EntradaParaCalculo, type FichaParaCalculo,
} from './ficha.js'
import { RegraDndViolada } from './vida.js'

// Todos os valores esperados foram feitos à mão pelas regras do SRD 5.2.1, não copiados da saída.
const niveis = (lista: Partial<Record<ClasseDnd, number>>) =>
  Object.entries(lista).map(([classe, nivel]) => ({ classe: classe as ClasseDnd, nivel, dadosVidaGastos: 0 }))

// For +3, Des +2, Con +2, Int 0, Sab +1, Car −1
const ficha = (campos: Partial<FichaParaCalculo> = {}): FichaParaCalculo => ({
  for: 16, des: 14, con: 14, int: 10, sab: 12, car: 8,
  classes: niveis({ GUERREIRO: 1 }), pv_atual: 10,
  tipoArmadura: 'NENHUMA', armaduraBase: 10, escudo: false, ca_bonus: 0, iniciativa_bonus: 0, deslocamento: 9,
  exaustao: 0, morteSucessos: 0, morteFalhas: 0,
  proficiencias: [], especializacoes: [], salvaguardasExtras: [], espacosGastos: Array(9).fill(0), pactoGastos: 0,
  ...campos,
})
const calcular = (campos: Partial<FichaParaCalculo> = {}) => calcularFichaDnd(ficha(campos))
const pericia = (campos: Partial<FichaParaCalculo>, chave: string) => calcular(campos).pericias.find((p) => p.chave === chave)!.bonus

describe('catálogo', () => {
  it('18 perícias com chave e sigla únicas, nenhuma sigla igual à de um atributo ou de outro teste', () => {
    const siglas = PERICIAS_DND.map((p) => p.sigla)
    expect(PERICIAS_DND).toHaveLength(18)
    expect(new Set(PERICIAS_DND.map((p) => p.chave)).size).toBe(18)
    expect(new Set([...siglas, 'FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR', 'SAL', 'INI', 'MOR', 'ATQ', 'MAG']).size).toBe(18 + 11)
  })

  it('modificador e proficiência nas viradas', () => {
    expect([1, 7, 9, 10, 11, 12, 20, 30].map(modificador)).toEqual([-5, -2, -1, 0, 0, 1, 5, 10])
    expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(bonusProficiencia)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
  })

  it('valida a lista de classes', () => {
    expect(motivoClassesInvalidas([{ classe: 'MAGO', nivel: 12 }, { classe: 'LADINO', nivel: 8 }])).toBeNull()
    for (const ruim of [
      undefined, [], [null], [{ classe: 'toString', nivel: 1 }], [{ classe: 'MAGO', nivel: 0 }], [{ classe: 'MAGO', nivel: '3' }],
      [{ classe: 'MAGO', nivel: 1 }, { classe: 'MAGO', nivel: 1 }], [{ classe: 'MAGO', nivel: 20 }, { classe: 'LADINO', nivel: 1 }],
    ]) expect(motivoClassesInvalidas(ruim)).toEqual(expect.any(String))
  })

  it('aviso de multiclasse: principal abaixo de 13, contando a classe inicial', () => {
    const atributos = { for: 13, des: 8, con: 10, int: 10, sab: 14, car: 12 }
    expect(avisosMulticlasse(niveis({ MAGO: 5 }), atributos)).toEqual([])
    expect(avisosMulticlasse(niveis({ GUERREIRO: 1, CLERIGO: 1 }), atributos)).toEqual([]) // Força basta ao Guerreiro
    expect(avisosMulticlasse(niveis({ PALADINO: 1, CLERIGO: 1, MONGE: 1 }), atributos)).toEqual([
      'Multiclasse com Paladino pede 13 em Carisma', 'Multiclasse com Monge pede 13 em Destreza',
    ])
    expect(avisosMulticlasse(niveis({ GUERREIRO: 1, CLERIGO: 1 }), { ...atributos, for: 12 }))
      .toEqual(['Multiclasse com Guerreiro pede 13 em Força ou Destreza'])
  })
})

describe('classes no nível 1 e no 20', () => {
  // Vida com Con +2; espaços só dos círculos que existem; pacto = [total, círculo].
  const cheio = [4, 3, 3, 3, 3, 2, 2, 1, 1]
  const meio = [4, 3, 3, 3, 2]
  const tabela: [ClasseDnd, string, number, number, string, number[], number[]][] = [
    ['BARBARO', 'for con', 14, 185, '—', [], []],
    ['BARDO', 'des car', 10, 143, 'car', [2], cheio],
    ['BRUXO', 'sab car', 10, 143, 'car', [], []],
    ['CLERIGO', 'sab car', 10, 143, 'sab', [2], cheio],
    ['DRUIDA', 'int sab', 10, 143, 'sab', [2], cheio],
    ['FEITICEIRO', 'con car', 8, 122, 'car', [2], cheio],
    ['GUERREIRO', 'for con', 12, 164, '—', [], []],
    ['LADINO', 'des int', 10, 143, '—', [], []],
    ['MAGO', 'int sab', 8, 122, 'int', [2], cheio],
    ['MONGE', 'for des', 10, 143, '—', [], []],
    ['PALADINO', 'sab car', 12, 164, 'car', [2], meio],
    ['PATRULHEIRO', 'for des', 12, 164, 'sab', [2], meio],
  ]
  it('cobre as 12', () => expect(tabela.map((l) => l[0])).toEqual([...CHAVES_CLASSES_DND]))

  it.each(tabela)('%s', (classe, salvaguardas, pv1, pv20, conjura, espacos1, espacos20) => {
    for (const [nivel, pv, espacos, prof] of [[1, pv1, espacos1, 2], [20, pv20, espacos20, 6]] as const) {
      const classes = niveis({ [classe]: nivel })
      const c = calcular({ classes })
      expect(calcularPvMaximo(classes, 14, 0)).toBe(pv)
      expect(c).toMatchObject({ nivel, proficiencia: prof })
      expect(c.espacos.map((e) => e.total)).toEqual(espacos)
      expect(c.salvaguardas.filter((s) => s.daClasse && s.proficiente).map((s) => s.atributo).sort()).toEqual(salvaguardas.split(' ').sort())
      expect(c.dadosDeVida).toEqual([{ dado: CLASSES_DND[classe].dado, total: nivel, gastos: 0 }])
      const mod = { car: -1, sab: 1, int: 0 }[conjura]
      expect(c.conjuracao).toEqual(mod === undefined ? [] : [{ classe, atributo: conjura, cd: 8 + prof + mod, ataque: prof + mod }])
    }
  })
})

describe('vida máxima', () => {
  it('multiclasse: dado cheio só da classe inicial', () => {
    expect(calcularPvMaximo(niveis({ MAGO: 1, BARBARO: 2 }), 14, 0)).toBe(8 + 9 + 9)
    expect(calcularPvMaximo(niveis({ BARBARO: 2, MAGO: 1 }), 14, 0)).toBe(14 + 9 + 6)
  })

  it('Con negativa: cada nível soma pelo menos 1; total nunca abaixo de 1', () => {
    expect(calcularPvMaximo(niveis({ MAGO: 3 }), 6, 0)).toBe(4 + 2 + 2)
    expect(calcularPvMaximo(niveis({ MAGO: 5 }), 1, 0)).toBe(5)
    expect(calcularPvMaximo(niveis({ GUERREIRO: 1 }), 14, 5)).toBe(17)
    expect(calcularPvMaximo(niveis({ GUERREIRO: 1 }), 14, -50)).toBe(1)
  })
})

describe('espaços de magia', () => {
  it('as 20 linhas da tabela de conjurador', () => {
    const srd = `2|3|4 2|4 3|4 3 2|4 3 3|4 3 3 1|4 3 3 2|4 3 3 3 1|4 3 3 3 2|4 3 3 3 2 1|4 3 3 3 2 1|4 3 3 3 2 1 1|4 3 3 3 2 1 1
      |4 3 3 3 2 1 1 1|4 3 3 3 2 1 1 1|4 3 3 3 2 1 1 1 1|4 3 3 3 3 1 1 1 1|4 3 3 3 3 2 1 1 1|4 3 3 3 3 2 2 1 1`
    const linhas = srd.split('|').map((l) => l.trim().split(' ').map(Number))
    expect(ESPACOS_POR_NIVEL).toEqual(linhas)
    linhas.forEach((linha, i) => expect(espacosDeMagia(niveis({ MAGO: i + 1 }))).toEqual(linha))
  })

  it('Paladino puro bate com a tabela própria da classe nos 20 níveis', () => {
    const srd = '2|2|3|3|4 2|4 2|4 3|4 3|4 3 2|4 3 2|4 3 3|4 3 3|4 3 3 1|4 3 3 1|4 3 3 2|4 3 3 2|4 3 3 3 1|4 3 3 3 1|4 3 3 3 2|4 3 3 3 2'
    srd.split('|').forEach((linha, i) => {
      expect(espacosDeMagia(niveis({ PALADINO: i + 1 }))).toEqual(linha.split(' ').map(Number))
    })
  })

  it('multiclasse: exemplo do SRD e arredondamento de cada meia classe', () => {
    expect(espacosDeMagia(niveis({ PATRULHEIRO: 4, FEITICEIRO: 3 }))).toEqual([4, 3, 2])
    expect(espacosDeMagia(niveis({ PALADINO: 1, PATRULHEIRO: 1 }))).toEqual([3]) // 1 + 1 = 2
    expect(espacosDeMagia(niveis({ GUERREIRO: 10, LADINO: 5 }))).toEqual([])
  })

  it('pacto: 20 níveis do Bruxo, à parte dos espaços', () => {
    const srd = '1x1 2x1 2x2 2x2 2x3 2x3 2x4 2x4 2x5 2x5 3x5 3x5 3x5 3x5 3x5 3x5 4x5 4x5 4x5 4x5'.split(' ')
    srd.forEach((linha, i) => {
      const p = pactoDoBruxo(i + 1)!
      expect(`${p.total}x${p.circulo}`).toBe(linha)
    })
    const misto = calcular({ classes: niveis({ BRUXO: 3, MAGO: 2 }), espacosGastos: [1, 0, 0, 0, 0, 0, 0, 0, 0], pactoGastos: 1 })
    expect(misto.espacos).toEqual([{ circulo: 1, total: 3, gastos: 1 }])
    expect(misto.pacto).toEqual({ circulo: 2, total: 2, gastos: 1 })
    expect(calcular().pacto).toBeNull()
  })

  it('gastos gravados acima do total (perdeu nível) saem limitados', () => {
    const c = calcular({ classes: [{ classe: 'BRUXO', nivel: 1, dadosVidaGastos: 4 }, { classe: 'MAGO', nivel: 1, dadosVidaGastos: 0 }], espacosGastos: [4, 3], pactoGastos: 2 })
    expect(c.espacos).toEqual([{ circulo: 1, total: 2, gastos: 2 }])
    expect(c.pacto).toEqual({ circulo: 1, total: 1, gastos: 1 })
    expect(c.dadosDeVida).toEqual([{ dado: 8, total: 1, gastos: 1 }, { dado: 6, total: 1, gastos: 0 }])
  })
})

describe('classe de armadura', () => {
  const ca = (campos: Partial<FichaParaCalculo>) => calcular(campos).ca
  it('sem armadura: Bárbaro soma Con com ou sem escudo; Monge soma Sab só sem escudo', () => {
    expect(ca({})).toBe(12)
    expect(ca({ classes: niveis({ BARBARO: 1 }) })).toBe(14)
    expect(ca({ classes: niveis({ BARBARO: 1 }), escudo: true })).toBe(16)
    expect(ca({ classes: niveis({ BARBARO: 1 }), con: 6 })).toBe(12) // Con negativa: fica a base comum
    expect(ca({ classes: niveis({ MONGE: 1 }) })).toBe(13)
    expect(ca({ classes: niveis({ MONGE: 1 }), escudo: true })).toBe(14)
    expect(ca({ classes: niveis({ MONGE: 1, BARBARO: 1 }) })).toBe(14) // a melhor, nunca as duas
  })

  it('leve, média e pesada; com armadura a defesa do Bárbaro não vale', () => {
    expect(ca({ tipoArmadura: 'LEVE', armaduraBase: 11, des: 18 })).toBe(15)
    expect(ca({ tipoArmadura: 'MEDIA', armaduraBase: 14, des: 18 })).toBe(16)
    expect(ca({ tipoArmadura: 'MEDIA', armaduraBase: 14, des: 8 })).toBe(13)
    expect(ca({ tipoArmadura: 'PESADA', armaduraBase: 18, des: 8, escudo: true, ca_bonus: 1 })).toBe(21)
    expect(ca({ tipoArmadura: 'LEVE', armaduraBase: 11, classes: niveis({ BARBARO: 1 }) })).toBe(13)
  })
})

describe('testes da ficha', () => {
  it('perícia: sem treino, proficiente e especialista', () => {
    const campos = { classes: niveis({ LADINO: 5 }), proficiencias: ['furtividade', 'percepcao'], especializacoes: ['furtividade'] }
    expect(pericia(campos, 'acrobacia')).toBe(2)
    expect(pericia(campos, 'percepcao')).toBe(1 + 3)
    expect(pericia(campos, 'furtividade')).toBe(2 + 6)
    expect(calcular(campos).percepcaoPassiva).toBe(14)
  })

  it('pau pra toda obra: Bardo 2+, metade para baixo, só em perícia sem proficiência', () => {
    expect(pericia({ classes: niveis({ BARDO: 1 }) }, 'acrobacia')).toBe(2)
    expect(pericia({ classes: niveis({ BARDO: 2 }) }, 'acrobacia')).toBe(3)
    expect(pericia({ classes: niveis({ GUERREIRO: 3, BARDO: 2 }) }, 'acrobacia')).toBe(3) // prof. 3 → 1
    expect(pericia({ classes: niveis({ BARDO: 9 }) }, 'acrobacia')).toBe(4)
    expect(pericia({ classes: niveis({ BARDO: 9 }), proficiencias: ['acrobacia'] }, 'acrobacia')).toBe(6)
    const c = calcular({ classes: niveis({ BARDO: 9 }) })
    expect(c.iniciativa).toBe(2)
    expect(c.salvaguardas.find((s) => s.atributo === 'con')!.bonus).toBe(2)
    expect(pedidoDeTesteDnd(ficha({ classes: niveis({ BARDO: 9 }) }), { tipo: 'atributo', nome: 'des' })!.modificador).toBe(2)
  })

  it('salvaguarda: só a classe inicial dá; o resto é marcado à mão', () => {
    const s = calcular({ classes: niveis({ GUERREIRO: 1, MAGO: 1 }), salvaguardasExtras: ['sab', 'for'] }).salvaguardas
    expect(s).toEqual([
      { atributo: 'for', proficiente: true, daClasse: true, bonus: 5 },
      { atributo: 'des', proficiente: false, daClasse: false, bonus: 2 },
      { atributo: 'con', proficiente: true, daClasse: true, bonus: 4 },
      { atributo: 'int', proficiente: false, daClasse: false, bonus: 0 },
      { atributo: 'sab', proficiente: true, daClasse: false, bonus: 3 },
      { atributo: 'car', proficiente: false, daClasse: false, bonus: -1 },
    ])
  })

  it('exaustão 2: −4 nos testes e na passiva, −3 m; CD, CA e modificadores não mudam', () => {
    const cansado = ficha({ classes: niveis({ CLERIGO: 1 }), exaustao: 2, proficiencias: ['atletismo'], iniciativa_bonus: 5 })
    const c = calcularFichaDnd(cansado)
    expect(c.pericias.find((p) => p.chave === 'atletismo')!.bonus).toBe(3 + 2 - 4)
    expect(c.salvaguardas.find((s) => s.atributo === 'sab')!.bonus).toBe(1 + 2 - 4)
    expect(c).toMatchObject({ iniciativa: 3, percepcaoPassiva: 7, deslocamento: 6, ca: 12, modificadores: { for: 3 } })
    expect(c.conjuracao).toEqual([{ classe: 'CLERIGO', atributo: 'sab', cd: 11, ataque: -1 }])
    expect(pedidoDeTesteDnd(cansado, { tipo: 'atributo', nome: 'for' })!.modificador).toBe(-1)
    expect(pedidoDeTesteDnd({ ...cansado, pv_atual: 0 }, { tipo: 'morte' })!.modificador).toBe(-4)
    expect(calcular({ exaustao: 6, deslocamento: 7.5 })).toMatchObject({ deslocamento: 0, estado: 'MORTO' })
  })

  it('pedido de cada teste, com sigla, atributo e vantagem', () => {
    const mago = ficha({ classes: niveis({ MAGO: 1 }), int: 16 })
    expect(pedidoDeTesteDnd(mago, { tipo: 'pericia', nome: 'arcanismo' }, 'vantagem'))
      .toEqual({ quantidade: 2, faces: 20, modificador: 3, modo: 'maior', nomeTeste: 'Arcanismo', sigla: 'ARC', atributo: 'INT' })
    expect(pedidoDeTesteDnd(mago, { tipo: 'atributo', nome: 'car' }, 'desvantagem'))
      .toEqual({ quantidade: 2, faces: 20, modificador: -1, modo: 'menor', nomeTeste: 'Carisma', sigla: 'CAR', atributo: null })
    expect(pedidoDeTesteDnd(mago, { tipo: 'salvaguarda', nome: 'int' })).toMatchObject({ quantidade: 1, modificador: 5, sigla: 'SAL', atributo: 'INT' })
    expect(pedidoDeTesteDnd(mago, { tipo: 'iniciativa' })).toMatchObject({ modificador: 2, sigla: 'INI', atributo: 'DES' })
    expect(pedidoDeTesteDnd(mago, { tipo: 'ataqueMagico', classe: 'MAGO' })).toMatchObject({ modificador: 5, sigla: 'MAG', atributo: 'INT' })
    expect(pedidoDeTesteDnd({ ...mago, pv_atual: 0 }, { tipo: 'morte' })).toMatchObject({ modificador: 0, sigla: 'MOR', atributo: null })
    const r = rolar(pedidoDeTesteDnd(mago, { tipo: 'pericia', nome: 'arcanismo' }, 'desvantagem')!, (() => { const d = [15, 4]; return () => d.shift()! })())
    expect(r.total).toBe(7)
  })

  it('o que a ficha não tem devolve null; morte só para quem está caído', () => {
    for (const tipo of ['pericia', 'atributo', 'salvaguarda'] as const) expect(pedidoDeTesteDnd(ficha(), { tipo, nome: 'toString' })).toBeNull()
    expect(pedidoDeTesteDnd(ficha(), { tipo: 'ataqueMagico', classe: 'MAGO' })).toBeNull()
    for (const campos of [{}, { pv_atual: 0, morteSucessos: 3 }, { pv_atual: 0, morteFalhas: 3 }, { pv_atual: 0, exaustao: 6 }]) {
      expect(() => pedidoDeTesteDnd(ficha(campos), { tipo: 'morte' })).toThrow(RegraDndViolada)
    }
  })
})

describe('arma e magia com dano', () => {
  const arma = (campos: Partial<EntradaParaCalculo> = {}): EntradaParaCalculo => ({
    tipo: 'ITEM', tipoArma: 'CORPO_A_CORPO', dano: '1d8', danoExtra: null, acuidade: false, proficiente: true, bonusMagico: null, ...campos,
  })

  it('atributo: Força de perto, Destreza de longe, o maior com acuidade', () => {
    expect(calcularEntrada(ficha(), arma())).toEqual({ ataque: 5, atributo: 'for', dano: '1d8+3', danoCritico: '2d8+3' })
    expect(calcularEntrada(ficha(), arma({ tipoArma: 'DISTANCIA' }))).toMatchObject({ ataque: 4, atributo: 'des', dano: '1d8+2' })
    expect(calcularEntrada(ficha(), arma({ acuidade: true }))).toMatchObject({ atributo: 'for' })
    expect(calcularEntrada(ficha({ des: 18 }), arma({ acuidade: true }))).toMatchObject({ ataque: 6, atributo: 'des', dano: '1d8+4' })
  })

  it('crítico dobra todos os dados, inclusive o extra, e nenhum bônus fixo', () => {
    expect(calcularEntrada(ficha(), arma({ dano: '1d8+1', danoExtra: '2d6+2', bonusMagico: 1 })))
      .toEqual({ ataque: 6, atributo: 'for', dano: '1d8+2d6+7', danoCritico: '2d8+4d6+7' })
  })

  it('sem proficiência e com exaustão: só o ataque cai', () => {
    expect(calcularEntrada(ficha({ exaustao: 1 }), arma({ proficiente: false }))).toMatchObject({ ataque: 1, dano: '1d8+3' })
  })

  it('magia com dano não soma atributo nem tem ataque; o resto não rola', () => {
    const magia = arma({ tipo: 'MAGIA', tipoArma: null, dano: '8d6' })
    expect(calcularEntrada(ficha(), magia)).toEqual({ ataque: null, atributo: null, dano: '8d6', danoCritico: '16d6' })
    expect(pedidoDeTesteDnd(ficha(), { tipo: 'ataque', entrada: { ...magia, nome: 'Bola' } })).toBeNull()
    expect(calcularEntrada(ficha(), arma({ tipoArma: null }))).toBeNull()
    expect(calcularEntrada(ficha(), arma({ tipo: 'TALENTO' }))).toBeNull()
    expect(calcularEntrada(ficha(), arma({ tipo: 'MAGIA', dano: null }))).toBeNull()
  })

  it('ataque pronto para rolar', () => {
    expect(pedidoDeTesteDnd(ficha(), { tipo: 'ataque', entrada: { ...arma(), nome: 'Machado' } }))
      .toEqual({ quantidade: 1, faces: 20, modificador: 5, modo: 'maior', nomeTeste: 'Ataque com Machado', sigla: 'ATQ', atributo: 'FOR' })
  })

  it('conferirDano barra expressão inválida e mais de 50 dados; o crítico pode ter o dobro (40d6 do SRD)', () => {
    const chuva = arma({ tipo: 'MAGIA', tipoArma: null, dano: '20d6+20d6' })
    expect(() => conferirDano(ficha(), chuva)).not.toThrow()
    expect(rolarDano(calcularEntrada(ficha(), chuva)!.danoCritico, () => 1).total).toBe(80)
    expect(() => conferirDano(ficha(), arma({ dano: '50d6' }))).not.toThrow()
    expect(() => conferirDano(ficha(), arma({ dano: '51d6' }))).toThrow('Use no máximo 50 dados')
    expect(() => conferirDano(ficha(), arma({ dano: '30d6', danoExtra: '21d6' }))).toThrow(PedidoRolagemInvalido)
    expect(() => conferirDano(ficha(), arma({ danoExtra: 'fogo' }))).toThrow(PedidoRolagemInvalido)
  })

  it('dano fixo (ataque desarmado, zarabatana): soma o atributo e o crítico não dobra', () => {
    const desarmado = calcularEntrada(ficha(), arma({ dano: '1' }))!
    expect(desarmado).toEqual({ ataque: 5, atributo: 'for', dano: '4', danoCritico: '4' })
    expect(rolarDano(desarmado.dano)).toMatchObject({ total: 4, expressao: '4', detalhe: '4', dados: [] })
    const fraco = arma({ dano: '1', tipoArma: 'DISTANCIA' })
    expect(() => conferirDano(ficha({ des: 8 }), fraco)).not.toThrow()
    expect(rolarDano(calcularEntrada(ficha({ des: 8 }), fraco)!.dano)).toMatchObject({ total: 0, detalhe: '0' })
    expect(rolarDano(calcularEntrada(ficha({ des: 6 }), fraco)!.dano).total).toBe(0)
  })

  it('dano nunca fica negativo', () => {
    expect(rolarDano('1d4-5', () => 2).total).toBe(0)
    expect(rolarDano('1d4+3', () => 2).total).toBe(5)
  })

  it('marca do ataque: vale o d20 que ficou; na margem abaixo de 20 é só ameaça', () => {
    expect(marcaDoAtaque({ dados: [20], modo: 'maior' }, 18)).toEqual({ natural: 'critico' })
    expect(marcaDoAtaque({ dados: [19], modo: 'maior' })).toEqual({})
    expect(marcaDoAtaque({ dados: [18], modo: 'maior' }, 18)).toEqual({ ameacaCritico: true })
    expect(marcaDoAtaque({ dados: [17], modo: 'maior' }, 18)).toEqual({})
    expect(marcaDoAtaque({ dados: [1, 20], modo: 'maior' })).toEqual({ natural: 'critico' })
    expect(marcaDoAtaque({ dados: [1, 20], modo: 'menor' })).toEqual({ natural: 'falha' })
  })
})
