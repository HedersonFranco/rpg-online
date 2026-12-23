// Tabelas da quinta edição (SRD 5.2.1) — contrato em docs/DND.md. Só dados; as contas ficam em ficha.ts e vida.ts.

export const NOME_ATRIBUTO_DND = {
  for: 'Força', des: 'Destreza', con: 'Constituição', int: 'Inteligência', sab: 'Sabedoria', car: 'Carisma',
} as const
export type AtributoDnd = keyof typeof NOME_ATRIBUTO_DND
export const ATRIBUTOS_DND = Object.keys(NOME_ATRIBUTO_DND) as AtributoDnd[]

export const CHAVES_CLASSES_DND = [
  'BARBARO', 'BARDO', 'BRUXO', 'CLERIGO', 'DRUIDA', 'FEITICEIRO',
  'GUERREIRO', 'LADINO', 'MAGO', 'MONGE', 'PALADINO', 'PATRULHEIRO',
] as const
export type ClasseDnd = (typeof CHAVES_CLASSES_DND)[number]

type DadosClasse = {
  nome: string
  dado: 6 | 8 | 10 | 12
  fixo: number // vida por nível depois do primeiro
  salvaguardas: AtributoDnd[]
  principal: AtributoDnd[]
  bastaUm?: true // Guerreiro: Força ou Destreza; nas outras, o multiclasse pede todos os principais
  conjuracao?: { tipo: 'cheia' | 'meia' | 'pacto'; atributo: AtributoDnd }
}

export const CLASSES_DND: Record<ClasseDnd, DadosClasse> = {
  BARBARO: { nome: 'Bárbaro', dado: 12, fixo: 7, salvaguardas: ['for', 'con'], principal: ['for'] },
  BARDO: { nome: 'Bardo', dado: 8, fixo: 5, salvaguardas: ['des', 'car'], principal: ['car'], conjuracao: { tipo: 'cheia', atributo: 'car' } },
  BRUXO: { nome: 'Bruxo', dado: 8, fixo: 5, salvaguardas: ['sab', 'car'], principal: ['car'], conjuracao: { tipo: 'pacto', atributo: 'car' } },
  CLERIGO: { nome: 'Clérigo', dado: 8, fixo: 5, salvaguardas: ['sab', 'car'], principal: ['sab'], conjuracao: { tipo: 'cheia', atributo: 'sab' } },
  DRUIDA: { nome: 'Druida', dado: 8, fixo: 5, salvaguardas: ['int', 'sab'], principal: ['sab'], conjuracao: { tipo: 'cheia', atributo: 'sab' } },
  FEITICEIRO: { nome: 'Feiticeiro', dado: 6, fixo: 4, salvaguardas: ['con', 'car'], principal: ['car'], conjuracao: { tipo: 'cheia', atributo: 'car' } },
  GUERREIRO: { nome: 'Guerreiro', dado: 10, fixo: 6, salvaguardas: ['for', 'con'], principal: ['for', 'des'], bastaUm: true },
  LADINO: { nome: 'Ladino', dado: 8, fixo: 5, salvaguardas: ['des', 'int'], principal: ['des'] },
  MAGO: { nome: 'Mago', dado: 6, fixo: 4, salvaguardas: ['int', 'sab'], principal: ['int'], conjuracao: { tipo: 'cheia', atributo: 'int' } },
  MONGE: { nome: 'Monge', dado: 8, fixo: 5, salvaguardas: ['for', 'des'], principal: ['des', 'sab'] },
  PALADINO: { nome: 'Paladino', dado: 10, fixo: 6, salvaguardas: ['sab', 'car'], principal: ['for', 'car'], conjuracao: { tipo: 'meia', atributo: 'car' } },
  PATRULHEIRO: { nome: 'Patrulheiro', dado: 10, fixo: 6, salvaguardas: ['for', 'des'], principal: ['des', 'sab'], conjuracao: { tipo: 'meia', atributo: 'sab' } },
}

// `sigla`: 3 letras para o bilhete compacto; nenhuma repete a de um atributo.
export const PERICIAS_DND: { chave: string; nome: string; atributo: AtributoDnd; sigla: string }[] = [
  { chave: 'acrobacia', nome: 'Acrobacia', atributo: 'des', sigla: 'ACR' },
  { chave: 'adestrarAnimais', nome: 'Adestrar Animais', atributo: 'sab', sigla: 'ADE' },
  { chave: 'arcanismo', nome: 'Arcanismo', atributo: 'int', sigla: 'ARC' },
  { chave: 'atletismo', nome: 'Atletismo', atributo: 'for', sigla: 'ATL' },
  { chave: 'atuacao', nome: 'Atuação', atributo: 'car', sigla: 'ATU' },
  { chave: 'enganacao', nome: 'Enganação', atributo: 'car', sigla: 'ENG' },
  { chave: 'furtividade', nome: 'Furtividade', atributo: 'des', sigla: 'FUR' },
  { chave: 'historia', nome: 'História', atributo: 'int', sigla: 'HIS' },
  { chave: 'intimidacao', nome: 'Intimidação', atributo: 'car', sigla: 'ITM' },
  { chave: 'intuicao', nome: 'Intuição', atributo: 'sab', sigla: 'ITU' },
  { chave: 'investigacao', nome: 'Investigação', atributo: 'int', sigla: 'INV' },
  { chave: 'medicina', nome: 'Medicina', atributo: 'sab', sigla: 'MED' },
  { chave: 'natureza', nome: 'Natureza', atributo: 'int', sigla: 'NAT' },
  { chave: 'percepcao', nome: 'Percepção', atributo: 'sab', sigla: 'PER' },
  { chave: 'persuasao', nome: 'Persuasão', atributo: 'car', sigla: 'PRS' },
  { chave: 'prestidigitacao', nome: 'Prestidigitação', atributo: 'des', sigla: 'PRE' },
  { chave: 'religiao', nome: 'Religião', atributo: 'int', sigla: 'REL' },
  { chave: 'sobrevivencia', nome: 'Sobrevivência', atributo: 'sab', sigla: 'SOB' },
]

export const CONDICOES_DND = [
  'AGARRADO', 'AMEDRONTADO', 'ATORDOADO', 'CAIDO', 'CEGO', 'ENFEITICADO', 'ENVENENADO', 'IMPEDIDO',
  'INCAPACITADO', 'INCONSCIENTE', 'INVISIVEL', 'PARALISADO', 'PETRIFICADO', 'SURDO',
] as const

export const ESCOLAS_DND = [
  'ABJURACAO', 'ADIVINHACAO', 'CONJURACAO', 'ENCANTAMENTO', 'EVOCACAO', 'ILUSAO', 'NECROMANCIA', 'TRANSMUTACAO',
] as const

// Linha = nível de conjurador (1 a 20); coluna = círculo (1 a 9).
export const ESPACOS_POR_NIVEL: readonly (readonly number[])[] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
]

export function pactoDoBruxo(nivel: number): { circulo: number; total: number } | null {
  if (nivel < 1) return null
  return { circulo: Math.min(5, Math.ceil(nivel / 2)), total: nivel === 1 ? 1 : nivel < 11 ? 2 : nivel < 17 ? 3 : 4 }
}

export const modificador = (valor: number) => Math.floor((valor - 10) / 2)

const comoLista = new Intl.ListFormat('pt-BR', { type: 'conjunction' })

// `null` = lista válida. Uma linha por classe, níveis inteiros, total de 1 a 20.
export function motivoClassesInvalidas(classes: unknown): string | null {
  if (!Array.isArray(classes) || classes.length === 0) return 'Informe pelo menos uma classe'
  const vistas = new Set<string>()
  let total = 0
  for (const c of classes as ({ classe?: unknown; nivel?: unknown } | null)[]) {
    const chave = c?.classe
    if (typeof chave !== 'string' || !Object.hasOwn(CLASSES_DND, chave)) {
      return `Classe inválida — use uma de: ${CHAVES_CLASSES_DND.join(', ')}`
    }
    const nome = CLASSES_DND[chave as ClasseDnd].nome
    if (vistas.has(chave)) return `${nome} aparece mais de uma vez — some os níveis em uma linha só`
    vistas.add(chave)
    if (!Number.isInteger(c!.nivel) || (c!.nivel as number) < 1) return `O nível de ${nome} deve ser um inteiro a partir de 1`
    total += c!.nivel as number
  }
  return total > 20 ? `A soma dos níveis vai até 20 (está em ${total})` : null
}

// Criação livre: atributo principal abaixo de 13 avisa, não bloqueia. Vale para todas as classes, inclusive a inicial.
export function avisosMulticlasse(classes: { classe: ClasseDnd }[], atributos: Record<AtributoDnd, number>): string[] {
  if (classes.length < 2) return []
  return classes.flatMap(({ classe }) => {
    const { nome, principal, bastaUm } = CLASSES_DND[classe]
    const faltam = principal.filter((a) => atributos[a] < 13)
    if (faltam.length < (bastaUm ? principal.length : 1)) return []
    const pedido = bastaUm ? principal.map((a) => NOME_ATRIBUTO_DND[a]).join(' ou ') : comoLista.format(faltam.map((a) => NOME_ATRIBUTO_DND[a]))
    return [`Multiclasse com ${nome} pede 13 em ${pedido}`]
  })
}
