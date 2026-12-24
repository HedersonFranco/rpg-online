export type Sistema = 'ORDEM_PARANORMAL_1' | 'ORDEM_PARANORMAL_2' | 'DND_2024'
export type Papel = 'MESTRE' | 'JOGADOR'
export type Classe = 'COMBATENTE' | 'ESPECIALISTA' | 'OCULTISTA'
export type NivelTreino = 'DESTREINADO' | 'TREINADO' | 'VETERANO' | 'EXPERT'

export type Usuario = { id: string; nome: string; email: string }

export type Membro = {
  id: string
  usuarioId: string
  papel: Papel
  usuario: { id: string; nome: string }
}

// Quem o dono baniu da mesa (GET /salas/:id/banidos, só o dono).
export type Banimento = { id: string; usuarioId: string; createdAt: string; usuario: { id: string; nome: string } }

export type SalaResumo = {
  id: string
  nome: string
  sistema: Sistema
  donoId: string
  createdAt: string
}

// GET /salas traz também o papel e o id de membro de quem pediu, e quantos participam (contando o dono).
export type SalaNaLista = SalaResumo & { papel: Papel | null; membroId: string | null; participantes: number }

export type SalaDetalhe = SalaResumo & {
  conviteToken: string | null
  conviteExpiraEm: string | null
  membros: Membro[]
}

export type FichaPericia = {
  id: string
  nivel: NivelTreino
  pericia: { id: string; nome: string; atributoBase: string }
}

export type Ficha = {
  id: string
  usuario_id: string
  salaId: string
  nome: string
  classe: Classe
  origem: string
  trilha: string
  nex: number
  for: number
  agi: number
  int: number
  vig: number
  pre: number
  pv_atual: number
  pv_maximo_cache: number
  pe_atual: number
  pe_maximo_cache: number
  san_atual: number
  san_maximo_cache: number
  // Modificador de Defesa informado pelo jogador (equipamento, habilidades, condições).
  defesa_bonus: number
  // Calculado no backend: Defesa = 10 + Agi + bônus; esquiva/bloqueio = null quando não treinado.
  defesa: { defesa: number; esquiva: number | null; bloqueio: number | null }
  inventario: string | null
  avatarUrl: string | null
  pericias: FichaPericia[]
  // Os 28 testes de perícia, já montados pelo backend (o front só exibe).
  testesPericias: TestePericia[]
  // Habilidades de classe acumuladas até o NEX atual (calculadas no backend, na ordem do livro).
  habilidadesDesbloqueadas: string[]
  entradas: EntradaFicha[]
  createdAt: string
}

export type AtributoOP1 = 'for' | 'agi' | 'int' | 'vig' | 'pre'

// Teste = `dados`d20 (fica com o melhor; `modo: 'menor'` = atributo 0, fica com o pior) + `bonus`.
export type TestePericia = {
  nome: string
  atributoBase: AtributoOP1
  nivel: NivelTreino
  dados: number
  bonus: number
  modo: 'maior' | 'menor'
}

export type TipoEntrada = 'RITUAL' | 'HABILIDADE' | 'PODER' | 'EQUIPAMENTO'
export type ElementoRitual = 'SANGUE' | 'MORTE' | 'CONHECIMENTO' | 'ENERGIA' | 'MEDO' | 'VARIA'

export type EntradaFicha = {
  id: string
  tipo: TipoEntrada
  nome: string
  descricao: string
  circulo: number | null
  elemento: ElementoRitual | null
  preRequisito: string | null
  categoria: number | null
  espacos: number | null
  favorito: boolean
  // Equipamento que é arma (tipoArma null = não é). Valores efetivos, ajustados pelo jogador.
  tipoArma: TipoArma | null
  dano: string | null
  danoExtra: string | null
  bonusAtaque: number | null
  margemAmeaca: number | null
  multiplicadorCritico: number | null
  // Calculado no servidor: o teste de ataque e os textos de dano e crítico. A tela só exibe.
  arma: ArmaCalculada | null
}

export type TipoArma = 'CORPO_A_CORPO' | 'ARREMESSO' | 'DISPARO' | 'FOGO'

export type ArmaCalculada = {
  pericia: 'Luta' | 'Pontaria'
  ataque: { quantidade: number; modificador: number; modo: 'maior' | 'menor' }
  dano: string // "1d8+2"
  danoCritico: string // "3d8+2"
  critico: string // "19/x3"
}

// ── Quinta edição (contrato em docs/DND.md) ─────────────────────────────────

export type AtributoDnd = 'for' | 'des' | 'con' | 'int' | 'sab' | 'car'
export type ClasseDnd =
  | 'BARBARO' | 'BARDO' | 'BRUXO' | 'CLERIGO' | 'DRUIDA' | 'FEITICEIRO'
  | 'GUERREIRO' | 'LADINO' | 'MAGO' | 'MONGE' | 'PALADINO' | 'PATRULHEIRO'
export type GrauPericia = 'NENHUM' | 'PROFICIENTE' | 'ESPECIALISTA'
export type TipoArmadura = 'NENHUMA' | 'LEVE' | 'MEDIA' | 'PESADA'
export type EstadoVidaDnd = 'ATIVO' | 'CAIDO' | 'ESTAVEL' | 'MORTO'
export type TipoEntradaDnd = 'MAGIA' | 'CARACTERISTICA' | 'TALENTO' | 'ITEM'
export type TipoArmaDnd = 'CORPO_A_CORPO' | 'DISTANCIA'
export type Vantagem = 'vantagem' | 'desvantagem'
// A primeira da lista é a classe inicial.
export type ClasseDaFicha = { classe: ClasseDnd; nivel: number; subclasse: string }
export type EspacosDeMagia = { circulo: number; total: number; gastos: number }

export type EntradaDnd = {
  id: string
  tipo: TipoEntradaDnd
  nome: string
  descricao: string
  favorito: boolean
  circulo: number | null
  escola: string | null
  classe: ClasseDnd | null
  preparada: boolean
  concentracao: boolean
  ritual: boolean
  quantidade: number | null
  sintonizado: boolean
  tipoArma: TipoArmaDnd | null
  dano: string | null
  danoExtra: string | null
  acuidade: boolean
  proficiente: boolean
  bonusMagico: number | null
  margemCritico: number | null
  // Calculado no servidor: ataque só em arma; dano em arma e em magia com dano.
  rolagem: { ataque: number | null; atributo: AtributoDnd | null; dano: string; danoCritico: string } | null
}

export type FichaDnd = Record<AtributoDnd, number> & {
  id: string
  usuario_id: string
  salaId: string
  nome: string
  especie: string
  antecedente: string
  pv_atual: number
  pv_maximo_cache: number
  pv_ajuste: number
  pv_temp: number
  tipoArmadura: TipoArmadura
  armaduraBase: number
  escudo: boolean
  ca_bonus: number
  iniciativa_bonus: number
  deslocamento: number
  inspiracao: boolean
  exaustao: number
  morteSucessos: number
  morteFalhas: number
  condicoes: string[]
  salvaguardasExtras: AtributoDnd[]
  proficiencias: string[]
  especializacoes: string[]
  inventario: string | null
  avatarUrl: string | null
  createdAt: string
  classes: ClasseDaFicha[]
  entradas: EntradaDnd[]
  // Tudo aqui vem pronto do servidor; a tela só exibe. Os bônus já incluem a exaustão (os modificadores, não).
  calculado: {
    nivel: number
    proficiencia: number
    modificadores: Record<AtributoDnd, number>
    salvaguardas: { atributo: AtributoDnd; proficiente: boolean; daClasse: boolean; bonus: number }[]
    pericias: { chave: string; nome: string; atributo: AtributoDnd; grau: GrauPericia; bonus: number }[]
    ca: number
    iniciativa: number
    percepcaoPassiva: number
    deslocamento: number
    conjuracao: { classe: ClasseDnd; atributo: AtributoDnd; cd: number; ataque: number }[]
    espacos: EspacosDeMagia[]
    pacto: EspacosDeMagia | null
    dadosDeVida: { dado: number; total: number; gastos: number }[]
    estado: EstadoVidaDnd
    avisosMulticlasse: string[]
  }
}

export type Mensagem = {
  id: string
  conteudo: string
  createdAt: string
  usuario: { id: string; nome: string }
}

export type Rolagem = {
  id: string
  autor: { id: string; nome: string }
  // O que foi rolado, quando vem da ficha: "Fortitude · Helena Duarte".
  rotulo?: string
  // Resumo da rolagem da ficha para o bilhete compacto ("FRT (VIG) · Helena" ⬡2 +5); d20 = -1 quando o atributo é 0.
  teste?: { sigla: string; atributo: string | null; ficha: string; d20: number; bonus: number; vantagem?: Vantagem }
  // Rolagem do mestre: só os mestres recebem (o servidor não manda para os jogadores).
  secreta?: true
  // Ataque com arma: o d20 que valeu atingiu a margem — se acertar, é crítico.
  ameacaCritico?: true
  // Quinta edição, só em ataque: 20 natural (acerta sempre) ou 1 natural (erra sempre).
  natural?: 'critico' | 'falha'
  expressao: string
  dados: number[]
  // Dados de cada grupo + modificador, formatados no servidor: "[3, 5] + [7] + 3".
  detalhe: string
  total: number
  modo: 'soma' | 'maior' | 'menor'
  criadoEm: string
}

// O que o jogador recebe quando o mestre rola em segredo com o aviso ligado: só uma frase, sem resultado.
export type AvisoRolagem = { id: string; frase: string; criadoEm: string }

export type Participante = {
  id: string
  nome: string
  iniciativa: number
  tipo: 'FICHA' | 'NPC'
  refId: string
  usuarioId: string | null
}

export type Combate = {
  id: string
  rodada: number
  indiceAtivo: number
  ordem: Participante[]
}

export type Npc = { id: string; nome: string }

// Bloco de estatística fixo (não passa pelo motor de cálculo). pv/pe/san são de OP1; pv/pd de OP2; pv/ca da quinta edição.
export type NpcDetalhe = Npc & {
  pv: number | null
  pe: number | null
  san: number | null
  pd: number | null
  ca: number | null
  atributos: string | null
  avatarUrl: string | null
}

export type Mapa = { id: string; nome: string; imagemUrl: string; salaId: string }

// Dados que o backend libera pro token: da ficha, nome e PV; do NPC, só nome/avatar.
export type Token = {
  id: string
  mapaId: string
  x: number
  y: number
  nome: string | null
  fichaId: string | null
  npcId: string | null
  ficha: { id: string; nome: string; usuario_id: string; avatarUrl: string | null; pv_atual: number; pv_maximo_cache: number } | null
  npc: { id: string; nome: string; avatarUrl: string | null } | null
  montariaId: string | null
  montaria: { id: string; nome: string; imagemUrl: string } | null
  // Tamanho em relação ao padrão (só montaria muda).
  escala: number
}

// Montaria da biblioteca da mesa: qualquer membro salva, põe no mapa e move; apaga quem salvou ou o mestre.
export type Montaria = {
  id: string
  salaId: string
  usuarioId: string
  nome: string
  imagemUrl: string
  createdAt: string
  usuario: { id: string; nome: string }
}

export type EstadoMapa = { mapa: Mapa | null; tokens: Token[] }

export type ParticipanteVideo = { usuarioId: string; nome: string; peerId: string; temCamera: boolean }

export const NOME_SISTEMA: Record<Sistema, string> = {
  ORDEM_PARANORMAL_1: 'Ordem Paranormal RPG',
  ORDEM_PARANORMAL_2: 'Ordem Paranormal RPG II (playtest)',
  DND_2024: 'Quinta edição (5E 2024)',
}

export const NOME_CLASSE: Record<Classe, string> = {
  COMBATENTE: 'Combatente',
  ESPECIALISTA: 'Especialista',
  OCULTISTA: 'Ocultista',
}

export const NOME_NIVEL_TREINO: Record<NivelTreino, string> = {
  DESTREINADO: 'Destreinado',
  TREINADO: 'Treinado',
  VETERANO: 'Veterano',
  EXPERT: 'Expert',
}

// Os 20 degraus de NEX do livro — a UI só oferece esses valores; o cálculo é do backend.
export const NEX_TIERS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99]

export const NOME_ELEMENTO: Record<ElementoRitual, string> = {
  SANGUE: 'Sangue',
  MORTE: 'Morte',
  CONHECIMENTO: 'Conhecimento',
  ENERGIA: 'Energia',
  MEDO: 'Medo',
  VARIA: 'Varia',
}

export const BONUS_NIVEL_TREINO: Record<NivelTreino, string> = {
  DESTREINADO: '+0',
  TREINADO: '+5',
  VETERANO: '+10',
  EXPERT: '+15',
}

// Categoria de equipamento no livro: 0, I, II, III, IV.
export const CATEGORIAS_EQUIPAMENTO = ['0', 'I', 'II', 'III', 'IV'] as const

export const NOME_TIPO_ARMA: Record<TipoArma, string> = {
  CORPO_A_CORPO: 'Corpo a corpo',
  ARREMESSO: 'Arremesso',
  DISPARO: 'Disparo',
  FOGO: 'Fogo',
}

export const NOME_CLASSE_DND: Record<ClasseDnd, string> = {
  BARBARO: 'Bárbaro',
  BARDO: 'Bardo',
  BRUXO: 'Bruxo',
  CLERIGO: 'Clérigo',
  DRUIDA: 'Druida',
  FEITICEIRO: 'Feiticeiro',
  GUERREIRO: 'Guerreiro',
  LADINO: 'Ladino',
  MAGO: 'Mago',
  MONGE: 'Monge',
  PALADINO: 'Paladino',
  PATRULHEIRO: 'Patrulheiro',
}

export const NOME_ATRIBUTO_DND: Record<AtributoDnd, string> = {
  for: 'Força',
  des: 'Destreza',
  con: 'Constituição',
  int: 'Inteligência',
  sab: 'Sabedoria',
  car: 'Carisma',
}

export const NOME_GRAU_PERICIA: Record<GrauPericia, string> = {
  NENHUM: 'Sem treino',
  PROFICIENTE: 'Proficiente',
  ESPECIALISTA: 'Especialista',
}

export const NOME_ARMADURA: Record<TipoArmadura, string> = { NENHUMA: 'Sem armadura', LEVE: 'Leve', MEDIA: 'Média', PESADA: 'Pesada' }

export const NOME_TIPO_ARMA_DND: Record<TipoArmaDnd, string> = { CORPO_A_CORPO: 'Corpo a corpo', DISTANCIA: 'À distância' }

export const NOME_ESCOLA: Record<string, string> = {
  ABJURACAO: 'Abjuração',
  ADIVINHACAO: 'Adivinhação',
  CONJURACAO: 'Conjuração',
  ENCANTAMENTO: 'Encantamento',
  EVOCACAO: 'Evocação',
  ILUSAO: 'Ilusão',
  NECROMANCIA: 'Necromancia',
  TRANSMUTACAO: 'Transmutação',
}

export const NOME_CONDICAO: Record<string, string> = {
  AGARRADO: 'Agarrado',
  AMEDRONTADO: 'Amedrontado',
  ATORDOADO: 'Atordoado',
  CAIDO: 'Caído',
  CEGO: 'Cego',
  ENFEITICADO: 'Enfeitiçado',
  ENVENENADO: 'Envenenado',
  IMPEDIDO: 'Impedido',
  INCAPACITADO: 'Incapacitado',
  INCONSCIENTE: 'Inconsciente',
  INVISIVEL: 'Invisível',
  PARALISADO: 'Paralisado',
  PETRIFICADO: 'Petrificado',
  SURDO: 'Surdo',
}
