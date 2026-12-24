import { escreverExpressao, lerExpressao, LIMITE_DADOS_EXPRESSAO, rolarExpressao, type ExpressaoLida } from '../rolagem.js'
import {
  ATRIBUTOS_DND, avisosMulticlasse, CLASSES_DND, ESPACOS_POR_NIVEL, modificador, NOME_ATRIBUTO_DND, pactoDoBruxo, PERICIAS_DND,
  type AtributoDnd, type ClasseDnd,
} from './catalogo.js'
import { dadoQueValeu, estadoDaVida, RegraDndViolada } from './vida.js'

// Contas da ficha da quinta edição (docs/DND.md → "Regras do motor"). Funções puras: a ficha entra como está no banco.

export type GrauPericia = 'NENHUM' | 'PROFICIENTE' | 'ESPECIALISTA'
export type NivelDeClasse = { classe: ClasseDnd; nivel: number }

// `classes` na ordem da ficha: a primeira é a inicial.
export type FichaParaCalculo = Record<AtributoDnd, number> & {
  classes: (NivelDeClasse & { dadosVidaGastos: number })[]
  pv_atual: number
  tipoArmadura: 'NENHUMA' | 'LEVE' | 'MEDIA' | 'PESADA'
  armaduraBase: number
  escudo: boolean
  ca_bonus: number
  iniciativa_bonus: number
  deslocamento: number
  exaustao: number
  morteSucessos: number
  morteFalhas: number
  proficiencias: string[]
  especializacoes: string[]
  salvaguardasExtras: string[]
  espacosGastos: number[]
  pactoGastos: number
}

export const nivelTotal = (classes: NivelDeClasse[]) => classes.reduce((soma, c) => soma + c.nivel, 0)
export const bonusProficiencia = (nivel: number) => 2 + Math.floor((nivel - 1) / 4)
const nivelEm = (classes: NivelDeClasse[], classe: ClasseDnd) => classes.find((c) => c.classe === classe)?.nivel ?? 0
const penalidade = (exaustao: number) => 0 - 2 * exaustao // `0 -` evita o -0 quando não há exaustão

export function calcularPvMaximo(classes: NivelDeClasse[], con: number, ajuste: number): number {
  const mod = modificador(con)
  const porNivel = classes.reduce((soma, c, i) => {
    const { dado, fixo } = CLASSES_DND[c.classe]
    const primeiro = i === 0 ? Math.max(1, dado + mod) : 0
    return soma + primeiro + (i === 0 ? c.nivel - 1 : c.nivel) * Math.max(1, fixo + mod)
  }, 0)
  return Math.max(1, porNivel + ajuste)
}

export function espacosDeMagia(classes: NivelDeClasse[]): readonly number[] {
  const nivel = classes.reduce((soma, c) => {
    const tipo = CLASSES_DND[c.classe].conjuracao?.tipo
    return soma + (tipo === 'cheia' ? c.nivel : tipo === 'meia' ? Math.ceil(c.nivel / 2) : 0)
  }, 0)
  return ESPACOS_POR_NIVEL[nivel - 1] ?? []
}

function calcularCa(f: FichaParaCalculo, mod: Record<AtributoDnd, number>): number {
  const bases = {
    NENHUMA: [
      10 + mod.des,
      ...(nivelEm(f.classes, 'BARBARO') ? [10 + mod.des + mod.con] : []),
      ...(nivelEm(f.classes, 'MONGE') && !f.escudo ? [10 + mod.des + mod.sab] : []),
    ],
    LEVE: [f.armaduraBase + mod.des],
    MEDIA: [f.armaduraBase + Math.min(2, mod.des)],
    PESADA: [f.armaduraBase],
  }[f.tipoArmadura]
  return Math.max(...bases) + (f.escudo ? 2 : 0) + f.ca_bonus
}

function contarDadosDeVida(classes: FichaParaCalculo['classes']) {
  const porDado = new Map<number, { dado: number; total: number; gastos: number }>()
  for (const c of classes) {
    const { dado } = CLASSES_DND[c.classe]
    const grupo = porDado.get(dado) ?? { dado, total: 0, gastos: 0 }
    grupo.total += c.nivel
    grupo.gastos += Math.min(c.nivel, c.dadosVidaGastos)
    porDado.set(dado, grupo)
  }
  return [...porDado.values()].sort((a, b) => b.dado - a.dado)
}

// O objeto `calculado` da API. Os bônus já trazem a exaustão; `modificadores` e a CD, não.
export function calcularFichaDnd(f: FichaParaCalculo) {
  const nivel = nivelTotal(f.classes)
  const proficiencia = bonusProficiencia(nivel)
  const mod = Object.fromEntries(ATRIBUTOS_DND.map((a) => [a, modificador(f[a])])) as Record<AtributoDnd, number>
  const pena = penalidade(f.exaustao)
  const semProficiencia = nivelEm(f.classes, 'BARDO') >= 2 ? Math.floor(proficiencia / 2) : 0 // pau pra toda obra

  const inicial = f.classes[0]
  const daInicial = inicial ? CLASSES_DND[inicial.classe].salvaguardas : []
  const pericias = PERICIAS_DND.map(({ chave, nome, atributo }) => {
    const grau: GrauPericia = f.especializacoes.includes(chave) ? 'ESPECIALISTA' : f.proficiencias.includes(chave) ? 'PROFICIENTE' : 'NENHUM'
    const treino = { NENHUM: semProficiencia, PROFICIENTE: proficiencia, ESPECIALISTA: 2 * proficiencia }[grau]
    return { chave, nome, atributo, grau, bonus: mod[atributo] + treino + pena }
  })
  const pacto = pactoDoBruxo(nivelEm(f.classes, 'BRUXO'))

  return {
    nivel,
    proficiencia,
    modificadores: mod,
    salvaguardas: ATRIBUTOS_DND.map((atributo) => {
      const daClasse = daInicial.includes(atributo)
      const proficiente = daClasse || f.salvaguardasExtras.includes(atributo)
      return { atributo, proficiente, daClasse, bonus: mod[atributo] + (proficiente ? proficiencia : 0) + pena }
    }),
    pericias,
    ca: calcularCa(f, mod),
    iniciativa: mod.des + f.iniciativa_bonus + pena,
    percepcaoPassiva: 10 + pericias.find((p) => p.chave === 'percepcao')!.bonus,
    deslocamento: Math.max(0, f.deslocamento - 1.5 * f.exaustao),
    conjuracao: f.classes.flatMap(({ classe }) => {
      const atributo = CLASSES_DND[classe].conjuracao?.atributo
      if (!atributo) return []
      return [{ classe, atributo, cd: 8 + proficiencia + mod[atributo], ataque: proficiencia + mod[atributo] + pena }]
    }),
    // Perder nível pode deixar gastos acima do total gravados: aqui nunca aparecem.
    espacos: espacosDeMagia(f.classes).map((total, i) => ({ circulo: i + 1, total, gastos: Math.min(total, f.espacosGastos[i] ?? 0) })),
    pacto: pacto && { ...pacto, gastos: Math.min(pacto.total, f.pactoGastos) },
    dadosDeVida: contarDadosDeVida(f.classes),
    estado: estadoDaVida(f),
    avisosMulticlasse: avisosMulticlasse(f.classes, f),
  }
}

export type EntradaParaCalculo = {
  tipo: string
  tipoArma: 'CORPO_A_CORPO' | 'DISTANCIA' | null
  dano: string | null
  danoExtra: string | null
  acuidade: boolean
  proficiente: boolean
  bonusMagico: number | null
}

// O limite de dados vale para o que a pessoa digita; o dano crítico tem o dobro. Dano fixo existe: zarabatana e
// ataque desarmado causam 1.
const lerDano = (texto: string) => lerExpressao(texto, { semDados: true })
const DANO_PRONTO = { semDados: true, maxDados: 2 * LIMITE_DADOS_EXPRESSAO }

const dobrarDados = (e: ExpressaoLida): ExpressaoLida => ({ ...e, grupos: e.grupos.map((g) => ({ ...g, quantidade: g.quantidade * 2 })) })

// O campo `rolagem` da entrada: arma (ITEM com tipoArma) ou magia com dano; `null` no resto.
export function calcularEntrada(f: FichaParaCalculo, e: EntradaParaCalculo) {
  const arma = e.tipo === 'ITEM' ? e.tipoArma : null
  if (!e.dano || (!arma && e.tipo !== 'MAGIA')) return null

  const base = lerDano(e.dano)
  if (!arma) return { ataque: null, atributo: null, dano: escreverExpressao(base), danoCritico: escreverExpressao(dobrarDados(base)) }

  const [forca, destreza] = [modificador(f.for), modificador(f.des)]
  const usaDestreza = e.acuidade ? destreza > forca : arma === 'DISTANCIA'
  const mod = usaDestreza ? destreza : forca
  const magico = e.bonusMagico ?? 0
  const extra = e.danoExtra ? lerDano(e.danoExtra) : { grupos: [], modificador: 0 }
  const dano = { grupos: [...base.grupos, ...extra.grupos], modificador: base.modificador + extra.modificador + mod + magico }
  return {
    ataque: (e.proficiente ? bonusProficiencia(nivelTotal(f.classes)) : 0) + mod + magico + penalidade(f.exaustao),
    atributo: (usaDestreza ? 'des' : 'for') as AtributoDnd,
    dano: escreverExpressao(dano),
    danoCritico: escreverExpressao(dobrarDados(dano)),
  }
}

// Ao salvar a entrada: os dois danos prontos precisam caber em rolarDano().
// Lança PedidoRolagemInvalido.
export function conferirDano(f: FichaParaCalculo, e: EntradaParaCalculo) {
  const rolagem = calcularEntrada(f, e)
  if (!rolagem) return
  lerDano(rolagem.dano)
  lerExpressao(rolagem.danoCritico, DANO_PRONTO)
}

// Penalidade pode zerar o dano, nunca deixá-lo negativo.
export function rolarDano(expressao: string, aleatorio?: (faces: number) => number) {
  const r = rolarExpressao(expressao, aleatorio, DANO_PRONTO)
  return { ...r, total: Math.max(0, r.total) }
}

export type Vantagem = 'vantagem' | 'desvantagem'
export type AlvoDnd =
  | { tipo: 'pericia' | 'atributo' | 'salvaguarda'; nome: string }
  | { tipo: 'iniciativa' | 'morte' }
  | { tipo: 'ataque'; entrada: EntradaParaCalculo & { nome: string } }
  | { tipo: 'ataqueMagico'; classe: string }

function testeDoAlvo(f: FichaParaCalculo, alvo: AlvoDnd): { nomeTeste: string; sigla: string; atributo: AtributoDnd | null; bonus: number } | null {
  const c = calcularFichaDnd(f)
  switch (alvo.tipo) {
    case 'pericia': {
      const p = c.pericias.find((x) => x.chave === alvo.nome)
      return p ? { nomeTeste: p.nome, sigla: PERICIAS_DND.find((x) => x.chave === p.chave)!.sigla, atributo: p.atributo, bonus: p.bonus } : null
    }
    case 'atributo': {
      const a = ATRIBUTOS_DND.find((x) => x === alvo.nome)
      return a ? { nomeTeste: NOME_ATRIBUTO_DND[a], sigla: a.toUpperCase(), atributo: null, bonus: c.modificadores[a] + penalidade(f.exaustao) } : null
    }
    case 'salvaguarda': {
      const s = c.salvaguardas.find((x) => x.atributo === alvo.nome)
      return s ? { nomeTeste: `Salvaguarda de ${NOME_ATRIBUTO_DND[s.atributo]}`, sigla: 'SAL', atributo: s.atributo, bonus: s.bonus } : null
    }
    case 'iniciativa':
      return { nomeTeste: 'Iniciativa', sigla: 'INI', atributo: 'des', bonus: c.iniciativa }
    case 'morte':
      if (c.estado !== 'CAIDO') throw new RegraDndViolada('Só rola salvaguarda contra a morte quem está com 0 Pontos de Vida, sem estar estável nem morto')
      return { nomeTeste: 'Salvaguarda contra a morte', sigla: 'MOR', atributo: null, bonus: penalidade(f.exaustao) }
    case 'ataque': {
      const r = calcularEntrada(f, alvo.entrada)
      return r && r.ataque !== null ? { nomeTeste: `Ataque com ${alvo.entrada.nome}`, sigla: 'ATQ', atributo: r.atributo, bonus: r.ataque } : null
    }
    case 'ataqueMagico': {
      const m = c.conjuracao.find((x) => x.classe === alvo.classe)
      return m ? { nomeTeste: `Ataque mágico de ${CLASSES_DND[m.classe].nome}`, sigla: 'MAG', atributo: m.atributo, bonus: m.ataque } : null
    }
  }
}

// Pedido pronto para rolar() e para o bilhete ("ACR (DES)"). `null` = perícia, atributo, arma ou classe que a ficha não tem.
export function pedidoDeTesteDnd(f: FichaParaCalculo, alvo: AlvoDnd, vantagem?: Vantagem) {
  const teste = testeDoAlvo(f, alvo)
  if (!teste) return null
  return {
    quantidade: vantagem ? 2 : 1,
    faces: 20 as const,
    modificador: teste.bonus,
    modo: vantagem === 'desvantagem' ? ('menor' as const) : ('maior' as const),
    nomeTeste: teste.nomeTeste,
    sigla: teste.sigla,
    atributo: teste.atributo && teste.atributo.toUpperCase(),
  }
}

// Só ataques: 1 natural erra sempre e 20 natural acerta sempre. Na margem da arma (19, 18) só é crítico se o total
// passar da CA, e quem compara é a mesa.
export function marcaDoAtaque(rolagem: { dados: number[]; modo: string }, margemCritico = 20): { natural?: 'critico' | 'falha'; ameacaCritico?: true } {
  const valeu = dadoQueValeu(rolagem)
  if (valeu === 1) return { natural: 'falha' }
  if (valeu === 20) return { natural: 'critico' }
  return valeu >= margemCritico ? { ameacaCritico: true } : {}
}
