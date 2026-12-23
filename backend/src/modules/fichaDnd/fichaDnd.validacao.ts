import { AppError } from '../../errors/AppError.js'
import { nomeObrigatorio } from '../../lib/limites.js'
import {
  ATRIBUTOS_DND, CHAVES_CLASSES_DND, CONDICOES_DND, ESCOLAS_DND, motivoClassesInvalidas, NOME_ATRIBUTO_DND, PERICIAS_DND,
  type ClasseDnd,
} from '../../engine/dnd/catalogo.js'

// Leitura do que o cliente manda: cada leitor devolve o valor já no tipo certo ou lança 400. Sem banco.

type Leitor<T> = (valor: unknown) => T
export type Corpo = Record<string, unknown>

const vazio = (valor: unknown) => valor === undefined || valor === null || valor === ''

export const inteiro = (rotulo: string, min: number, max: number): Leitor<number> => (v) => {
  if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw new AppError(`${rotulo} deve ser um inteiro de ${min} a ${max}`, 400)
  return v as number
}

export const logico = (rotulo: string): Leitor<boolean> => (v) => {
  if (typeof v !== 'boolean') throw new AppError(`${rotulo} deve ser true ou false`, 400)
  return v
}

export const umDe = <T extends string | number>(rotulo: string, opcoes: readonly T[]): Leitor<T> => (v) => {
  if (!opcoes.includes(v as T)) throw new AppError(`${rotulo}: use um de ${opcoes.join(', ')}`, 400)
  return v as T
}

// Sem o caractere nulo: o Postgres o recusa e a resposta seria 500.
const texto = (rotulo: string, max: number): Leitor<string> => (v) => {
  if (typeof v !== 'string' || v.length > max || v.includes('\0')) throw new AppError(`${rotulo} deve ser um texto de até ${max} caracteres`, 400)
  return v
}

const lista = <T extends string>(rotulo: string, validas: readonly T[]): Leitor<T[]> => (v) => {
  if (!Array.isArray(v) || !v.every((x) => validas.includes(x)) || new Set(v).size !== v.length) {
    throw new AppError(`${rotulo}: lista sem repetição com ${validas.join(', ')}`, 400)
  }
  return v
}

const opcional = <T>(ler: Leitor<T>): Leitor<T | null> => (v) => (vazio(v) ? null : ler(v))
const nome = (mensagem: string): Leitor<string> => (v) => nomeObrigatorio(v, mensagem)
const atributo = (chave: keyof typeof NOME_ATRIBUTO_DND) => inteiro(NOME_ATRIBUTO_DND[chave], 1, 30)

export const lerPericia = umDe('Perícia', PERICIAS_DND.map((p) => p.chave))
export const lerProficiencias = lista('Proficiências', PERICIAS_DND.map((p) => p.chave))

const CAMPOS_CRIACAO = {
  nome: nome('Nome da ficha é obrigatório'),
  especie: nome('Espécie é obrigatória'),
  antecedente: nome('Antecedente é obrigatório'),
  for: atributo('for'),
  des: atributo('des'),
  con: atributo('con'),
  int: atributo('int'),
  sab: atributo('sab'),
  car: atributo('car'),
}

const CAMPOS_EDICAO = {
  ...CAMPOS_CRIACAO,
  pv_ajuste: inteiro('Ajuste de Vida', -500, 500),
  tipoArmadura: umDe('Tipo de armadura', ['NENHUMA', 'LEVE', 'MEDIA', 'PESADA'] as const),
  armaduraBase: inteiro('CA base da armadura', 0, 30),
  escudo: logico('Escudo'),
  ca_bonus: inteiro('Bônus de CA', -50, 50),
  iniciativa_bonus: inteiro('Bônus de Iniciativa', -50, 50),
  deslocamento: (v: unknown) => {
    if (typeof v !== 'number' || !(v >= 0 && v <= 300)) throw new AppError('Deslocamento deve ser um número de 0 a 300 metros', 400)
    return v
  },
  inspiracao: logico('Inspiração'),
  exaustao: inteiro('Exaustão', 0, 6),
  condicoes: lista('Condições', CONDICOES_DND),
  salvaguardasExtras: lista('Salvaguardas', ATRIBUTOS_DND),
  inventario: opcional(texto('Inventário', 10_000)),
}

type Lidos<C> = { [K in keyof C]: C[K] extends Leitor<infer T> ? T : never }

function lerCampos<C extends Record<string, Leitor<unknown>>>(campos: C, dados: Corpo, chaves: string[]) {
  return Object.fromEntries(chaves.map((c) => [c, campos[c]!(dados[c])])) as Lidos<C>
}

export const lerCriacao = (dados: Corpo) => lerCampos(CAMPOS_CRIACAO, dados, Object.keys(CAMPOS_CRIACAO))

// PATCH: campo ausente = não mexe. PV tem rota própria; os outros campos desconhecidos são ignorados (avatarUrl entre eles).
export function lerEdicao(dados: Corpo): Partial<Lidos<typeof CAMPOS_EDICAO>> {
  if (['pv_atual', 'pv_maximo_cache', 'pv_temp'].some((c) => dados[c] !== undefined)) {
    throw new AppError('Pontos de Vida mudam por dano, cura ou temporários, não pela edição da ficha', 400)
  }
  return lerCampos(CAMPOS_EDICAO, dados, Object.keys(CAMPOS_EDICAO).filter((c) => dados[c] !== undefined))
}

export function lerClasses(valor: unknown) {
  const motivo = motivoClassesInvalidas(valor)
  if (motivo) throw new AppError(motivo, 400)
  return (valor as { classe: ClasseDnd; nivel: number; subclasse?: unknown }[]).map((c, ordem) => ({
    classe: c.classe,
    nivel: c.nivel,
    subclasse: texto('Subclasse', 100)(c.subclasse ?? '').trim(),
    ordem,
  }))
}

// ── Entradas: magias, características, talentos e itens ──────────────────────

const TIPOS = ['MAGIA', 'CARACTERISTICA', 'TALENTO', 'ITEM'] as const
export const CAMPOS_ARMA = ['dano', 'danoExtra', 'acuidade', 'proficiente', 'bonusMagico', 'margemCritico'] as const
const CAMPOS_POR_TIPO: Record<(typeof TIPOS)[number], readonly string[]> = {
  MAGIA: ['circulo', 'escola', 'classe', 'preparada', 'concentracao', 'ritual', 'dano'],
  CARACTERISTICA: [],
  TALENTO: [],
  ITEM: ['quantidade', 'sintonizado', 'tipoArma', ...CAMPOS_ARMA],
}
const ESPECIFICOS = [...new Set(Object.values(CAMPOS_POR_TIPO).flat())]

const expressao = (rotulo: string): Leitor<string> => (v) => {
  if (vazio(v)) throw new AppError(`${rotulo} da arma é obrigatório (ex.: 1d8)`, 400)
  return texto(rotulo, 60)(v).trim()
}

// Lê o estado FINAL da entrada (na edição, já mesclado com o gravado) e devolve as colunas prontas.
// Coluna de outro tipo no banco é nula ou false, então esses valores contam como "não mandou".
// Se o dano é uma expressão que dá para rolar, quem confere é conferirDano() no motor (depende da ficha).
export function lerEntrada(tipoEnviado: unknown, d: Corpo) {
  const tipo = umDe('Tipo da entrada', TIPOS)(tipoEnviado)
  const sobra = (campos: readonly string[]) => campos.find((c) => !vazio(d[c]) && d[c] !== false)
  const deOutro = sobra(ESPECIFICOS.filter((c) => !CAMPOS_POR_TIPO[tipo].includes(c)))
  if (deOutro) throw new AppError(`Campo "${deOutro}" não se aplica a este tipo de entrada`, 400)

  const magia = tipo === 'MAGIA'
  const item = tipo === 'ITEM'
  const arma = item && !vazio(d.tipoArma)
  const soDeArma = item && !arma && sobra(CAMPOS_ARMA)
  if (soDeArma) throw new AppError(`Campo "${soDeArma}" só vale para arma — escolha o tipo de arma`, 400)

  const marcado = (campo: string) => logico(`Campo "${campo}"`)(d[campo] ?? false)
  return {
    tipo,
    nome: nomeObrigatorio(d.nome, 'Nome é obrigatório'),
    descricao: texto('Descrição', 4000)(d.descricao ?? '').trim(),
    favorito: marcado('favorito'),
    circulo: magia ? inteiro('Círculo da magia', 0, 9)(d.circulo) : null,
    escola: magia ? umDe('Escola', ESCOLAS_DND)(d.escola) : null,
    classe: magia ? opcional(umDe('Classe', CHAVES_CLASSES_DND))(d.classe) : null,
    preparada: magia && marcado('preparada'),
    concentracao: magia && marcado('concentracao'),
    ritual: magia && marcado('ritual'),
    quantidade: item ? inteiro('Quantidade', 0, 9999)(d.quantidade ?? 1) : null,
    sintonizado: item && marcado('sintonizado'),
    tipoArma: arma ? umDe('Tipo de arma', ['CORPO_A_CORPO', 'DISTANCIA'] as const)(d.tipoArma) : null,
    dano: arma ? expressao('Dano')(d.dano) : magia ? opcional(expressao('Dano'))(d.dano) : null,
    danoExtra: arma ? opcional(expressao('Dano extra'))(d.danoExtra) : null,
    acuidade: arma && marcado('acuidade'),
    proficiente: arma && marcado('proficiente'),
    bonusMagico: arma ? inteiro('Bônus mágico', -50, 50)(d.bonusMagico ?? 0) : null,
    margemCritico: arma ? inteiro('Margem de crítico', 2, 20)(d.margemCritico ?? 20) : null,
  }
}
