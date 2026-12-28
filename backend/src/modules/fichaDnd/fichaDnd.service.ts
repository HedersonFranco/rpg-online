import { prisma } from '../../lib/prisma.js'
import { AppError } from '../../errors/AppError.js'
import { removerArquivo, salvarImagemEnviada, semOrfao } from '../../lib/armazenamento.js'
import { criarNoLimite, garantirEspaco, garantirVaga, LIMITES, travar } from '../../lib/limites.js'
import { emitirParaSala } from '../../sockets/emissor.js'
import { buscarSalaOuFalhar } from '../sala/sala.service.js'
import { garantirAutorizacaoEdicao, validarIdsDeFichas } from '../ficha/ficha.service.js'
import { PedidoRolagemInvalido, rolar } from '../../engine/rolagem.js'
import type { ClasseDnd } from '../../engine/dnd/catalogo.js'
import {
  calcularEntrada, calcularFichaDnd, calcularPvMaximo, conferirDano, marcaDoAtaque, pedidoDeTesteDnd, rolarDano,
  type AlvoDnd, type Vantagem,
} from '../../engine/dnd/ficha.js'
import {
  aplicarMorte, curar, descansoCurto, descansoLongo, estabilizar, pedidoDadoDeVida, RegraDndViolada, rolarDadoDeVida, sofrerDano,
} from '../../engine/dnd/vida.js'
import {
  CAMPOS_ARMA, inteiro, lerClasses, lerCriacao, lerEdicao, lerEntrada, lerPericia, lerProficiencias, logico, umDe, type Corpo,
} from './fichaDnd.validacao.js'
import type { Prisma } from '../../generated/prisma/client.js'

// A ordem das classes decide vida e salvaguardas: a primeira é a inicial.
const COM_CLASSES = { classes: { orderBy: { ordem: 'asc' } } } as const
const COMPLETA = { ...COM_CLASSES, entradas: { orderBy: { createdAt: 'asc' } } } as const
type FichaComClasses = Prisma.FichaDndGetPayload<{ include: typeof COM_CLASSES }>
type FichaCompleta = Prisma.FichaDndGetPayload<{ include: typeof COMPLETA }>
type Tx = Prisma.TransactionClient

// O que sai para a API e o socket. Os gastos de magia saem só em `calculado`, já limitados ao total.
function apresentar(ficha: FichaCompleta) {
  const { espacosGastos: _espacos, pactoGastos: _pacto, ...resto } = ficha
  return {
    ...resto,
    classes: ficha.classes.map(({ classe, nivel, subclasse }) => ({ classe, nivel, subclasse })),
    entradas: ficha.entradas.map((entrada) => ({ ...entrada, rolagem: calcularEntrada(ficha, entrada) })),
    calculado: calcularFichaDnd(ficha),
  }
}

function emitirFicha(ficha: FichaCompleta) {
  const apresentada = apresentar(ficha)
  emitirParaSala(ficha.salaId, 'ficha:atualizada', { ficha: apresentada })
  return { ficha: apresentada }
}

const naoEncontrada = () => new AppError('Ficha não encontrada', 404)

// O motor recusa com erros próprios (não conhece HTTP): aqui viram 400 com a mesma mensagem.
function traduzir(erro: unknown): never {
  if (erro instanceof RegraDndViolada || erro instanceof PedidoRolagemInvalido) throw new AppError(erro.message, 400)
  throw erro
}

// Ver: qualquer membro da mesa (o resto recebe 404). Editar: dono da ficha ou mestre.
export async function garantirPodeEditar(fichaId: string, usuarioId: string) {
  const ficha = await prisma.fichaDnd.findUnique({ where: { id: fichaId }, select: { usuario_id: true, salaId: true } })
  if (!ficha) throw naoEncontrada()
  await buscarSalaOuFalhar(ficha.salaId, usuarioId)
  await garantirAutorizacaoEdicao(ficha, usuarioId)
  return ficha
}

// Toda escrita passa por aqui: permissão, trava da ficha, leitura já dentro da trava (dois cliques juntos
// não se perdem), a mudança e o aviso à mesa. Dentro da transação, só `tx`.
async function alterar(fichaId: string, usuarioId: string, mudar: (tx: Tx, ficha: FichaComClasses) => Promise<unknown>) {
  await garantirPodeEditar(fichaId, usuarioId)
  const ficha = await prisma.$transaction(async (tx) => {
    await travar(tx, `ficha-dnd:${fichaId}`)
    const atual = await tx.fichaDnd.findUnique({ where: { id: fichaId }, include: COM_CLASSES })
    if (!atual) throw naoEncontrada()
    await mudar(tx, atual)
    return tx.fichaDnd.findUniqueOrThrow({ where: { id: fichaId }, include: COMPLETA })
  // Espera por conexão acima dos 2s padrão: numa rajada de cliques, melhor demorar do que responder 500.
  }, { maxWait: 10_000 }).catch(traduzir)
  return emitirFicha(ficha)
}

const gravar = (tx: Tx, id: string, data: Prisma.FichaDndUpdateInput) => tx.fichaDnd.update({ where: { id }, data })

export async function criarFicha(usuarioId: string, salaId: string, dados: Corpo) {
  const campos = lerCriacao(dados)
  const classes = lerClasses(dados.classes)
  const proficiencias = lerProficiencias(dados.proficiencias ?? [])
  const pv = calcularPvMaximo(classes, campos.con, 0)

  const ficha = await criarNoLimite(salaId, LIMITES.fichasPorMesa,
    `Esta mesa já tem ${LIMITES.fichasPorMesa} personagens, o máximo. Apague um para criar outro.`,
    (tx) => tx.fichaDnd.count({ where: { salaId } }),
    (tx) => tx.fichaDnd.create({
      data: { ...campos, usuario_id: usuarioId, salaId, proficiencias, pv_atual: pv, pv_maximo_cache: pv, classes: { create: classes } },
      include: COMPLETA,
    }))
  return emitirFicha(ficha)
}

export async function listarFichasDaSala(salaId: string) {
  const fichas = await prisma.fichaDnd.findMany({ where: { salaId }, orderBy: { createdAt: 'asc' }, include: COMPLETA })
  return fichas.map(apresentar)
}

export async function buscarFicha(fichaId: string, usuarioId: string) {
  const ficha = await prisma.fichaDnd.findUnique({ where: { id: fichaId }, include: COMPLETA })
  if (!ficha) throw naoEncontrada()
  await buscarSalaOuFalhar(ficha.salaId, usuarioId)
  return apresentar(ficha)
}

// Máximo novo quando mudam classes, Constituição ou ajuste. Se caiu, a Vida atual desce junto; se subiu, fica
// onde estava (igual à ficha de Ordem Paranormal).
function vidaRecalculada(ficha: FichaComClasses, classes: { classe: ClasseDnd; nivel: number }[], con: number, ajuste: number) {
  const pv_maximo_cache = calcularPvMaximo(classes, con, ajuste)
  return { pv_maximo_cache, pv_atual: Math.min(ficha.pv_atual, pv_maximo_cache) }
}

export function atualizarFicha(fichaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const campos = lerEdicao(dados)
    await gravar(tx, fichaId, {
      ...campos,
      ...vidaRecalculada(ficha, ficha.classes, campos.con ?? ficha.con, campos.pv_ajuste ?? ficha.pv_ajuste),
    })
  })
}

export function trocarClasses(fichaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const classes = lerClasses(dados.classes)
    const gastos = new Map(ficha.classes.map((c) => [c.classe, c.dadosVidaGastos]))
    await tx.fichaDndClasse.deleteMany({ where: { fichaId } })
    await tx.fichaDndClasse.createMany({
      data: classes.map((c) => ({ ...c, fichaId, dadosVidaGastos: Math.min(c.nivel, gastos.get(c.classe) ?? 0) })),
    })
    await gravar(tx, fichaId, vidaRecalculada(ficha, classes, ficha.con, ficha.pv_ajuste))
  })
}

// Especialista fica nas duas listas (é proficiência dobrada).
export function definirPericia(fichaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const pericia = lerPericia(dados.pericia)
    const grau = umDe('Grau', ['NENHUM', 'PROFICIENTE', 'ESPECIALISTA'])(dados.grau)
    const com = (lista: string[], entra: boolean) => [...lista.filter((p) => p !== pericia), ...(entra ? [pericia] : [])]
    await gravar(tx, fichaId, {
      proficiencias: com(ficha.proficiencias, grau !== 'NENHUM'),
      especializacoes: com(ficha.especializacoes, grau === 'ESPECIALISTA'),
    })
  })
}

export function mudarVida(fichaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const acoes = (['dano', 'cura', 'temporarios', 'estabilizar'] as const).filter((a) => dados[a] !== undefined)
    const acao = acoes[0]
    if (!acao || acoes.length > 1) throw new AppError('Informe só um: dano, cura, temporarios ou estabilizar', 400)
    if (acao === 'estabilizar') {
      if (dados.estabilizar !== true) throw new AppError('Estabilizar só aceita true', 400)
      return gravar(tx, fichaId, estabilizar(ficha))
    }
    const valor = inteiro('O valor', 0, 999)(dados[acao])
    const critico = logico('Crítico')(dados.critico ?? false)
    // Pontos temporários não somam: o valor novo substitui o antigo.
    return gravar(tx, fichaId, acao === 'dano' ? sofrerDano(ficha, valor, critico) : acao === 'cura' ? curar(ficha, valor) : { pv_temp: valor })
  })
}

export function definirEspacos(fichaId: string, usuarioId: string, { circulo, gastos }: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const { espacos, pacto } = calcularFichaDnd(ficha)
    if (circulo === 'pacto') {
      if (!pacto) throw new AppError('Esta ficha não tem magia de pacto', 400)
      return gravar(tx, fichaId, { pactoGastos: inteiro('Espaços gastos', 0, pacto.total)(gastos) })
    }
    const alvo = inteiro('Círculo (ou "pacto")', 1, 9)(circulo)
    const espaco = espacos.find((e) => e.circulo === alvo)
    if (!espaco) throw new AppError(`Esta ficha não tem espaços de ${alvo}º círculo`, 400)
    const novo = inteiro('Espaços gastos', 0, espaco.total)(gastos)
    return gravar(tx, fichaId, { espacosGastos: Array.from({ length: 9 }, (_, i) => (i === alvo - 1 ? novo : ficha.espacosGastos[i] ?? 0)) })
  })
}

export function descansar(fichaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    if (umDe('Descanso', ['curto', 'longo'])(dados.tipo) === 'curto') return gravar(tx, fichaId, descansoCurto(ficha))
    const depois = descansoLongo(ficha)
    await tx.fichaDndClasse.updateMany({ where: { fichaId }, data: depois.classes })
    return gravar(tx, fichaId, depois.ficha)
  })
}

// Classes e entradas caem em cascata; os tokens saem dos mapas (só com o SetNull do banco virariam objeto sem nome).
export async function removerFicha(fichaId: string, usuarioId: string) {
  const { salaId } = await garantirPodeEditar(fichaId, usuarioId)
  const { tokens, avatarUrl } = await prisma.$transaction(async (tx) => {
    await travar(tx, `ficha-dnd:${fichaId}`)
    const ficha = await tx.fichaDnd.findUnique({ where: { id: fichaId }, select: { avatarUrl: true, tokens: { select: { id: true } } } })
    if (!ficha) throw naoEncontrada()
    await tx.token.deleteMany({ where: { fichaDndId: fichaId } })
    await tx.fichaDnd.delete({ where: { id: fichaId } })
    return ficha
  })
  for (const { id } of tokens) emitirParaSala(salaId, 'token:removido', { tokenId: id })
  emitirParaSala(salaId, 'ficha:removida', { fichaId })
  if (avatarUrl) await removerArquivo(avatarUrl)
}

// Avatar só por aqui, nunca pelo PATCH: cada foto é um arquivo só desta ficha (motivo em ficha.service.ts).
async function gravarAvatar(fichaId: string, usuarioId: string, avatarUrl: string | null) {
  let antigo: string | null = null
  const resposta = await semOrfao(avatarUrl, alterar(fichaId, usuarioId, async (tx, ficha) => {
    antigo = ficha.avatarUrl
    if (avatarUrl) await garantirEspaco(tx, ficha.salaId, avatarUrl, antigo)
    await gravar(tx, fichaId, { avatarUrl })
  }))
  if (antigo) await removerArquivo(antigo)
  return resposta
}

export const trocarAvatar = async (fichaId: string, usuarioId: string, arquivo?: Express.Multer.File) =>
  gravarAvatar(fichaId, usuarioId, await salvarImagemEnviada(arquivo))
export const removerAvatar = (fichaId: string, usuarioId: string) => gravarAvatar(fichaId, usuarioId, null)

// ── Entradas ────────────────────────────────────────────────────────────────

export function criarEntrada(fichaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const entrada = lerEntrada(dados.tipo, dados)
    conferirDano(ficha, entrada)
    // A trava da ficha já está presa: contar e criar não correm com outro pedido.
    garantirVaga(await tx.fichaDndEntrada.count({ where: { fichaId } }), LIMITES.entradasPorFicha,
      `Esta ficha já tem ${LIMITES.entradasPorFicha} magias, características, talentos e itens somados, o máximo. Apague um para cadastrar outro.`)
    await tx.fichaDndEntrada.create({ data: { ...entrada, fichaId } })
  })
}

async function entradaDaFicha(tx: Tx, fichaId: string, id: string) {
  const entrada = await tx.fichaDndEntrada.findFirst({ where: { id, fichaId } })
  if (!entrada) throw new AppError('Entrada não encontrada nesta ficha', 404)
  return entrada
}

export function atualizarEntrada(fichaId: string, entradaId: string, usuarioId: string, dados: Corpo) {
  return alterar(fichaId, usuarioId, async (tx, ficha) => {
    const atual = await entradaDaFicha(tx, fichaId, entradaId)
    if (dados.tipo !== undefined && dados.tipo !== atual.tipo) {
      throw new AppError('O tipo de uma entrada não pode ser trocado — apague e crie outra', 400)
    }
    // Ausente mantém o gravado. `tipoArma: null` deixa de ser arma e limpa o resto dela.
    const base = dados.tipoArma === null && atual.tipoArma ? { ...atual, ...Object.fromEntries(CAMPOS_ARMA.map((c) => [c, null])) } : atual
    const entrada = lerEntrada(atual.tipo, { ...base, ...dados })
    conferirDano(ficha, entrada)
    await tx.fichaDndEntrada.update({ where: { id: entradaId }, data: entrada })
  })
}

export function removerEntrada(fichaId: string, entradaId: string, usuarioId: string) {
  return alterar(fichaId, usuarioId, async (tx) => {
    await entradaDaFicha(tx, fichaId, entradaId)
    await tx.fichaDndEntrada.delete({ where: { id: entradaId } })
  })
}

// ── Rolagens (socket) ───────────────────────────────────────────────────────

const VANTAGENS = ['vantagem', 'desvantagem'] as const

function rolarTeste(ficha: FichaComClasses, alvo: AlvoDnd, vantagem: Vantagem | undefined, nomeNoBilhete = ficha.nome) {
  const pedido = pedidoDeTesteDnd(ficha, alvo, vantagem)
  if (!pedido) throw new AppError('Esta ficha não tem esse teste', 400)
  const { nomeTeste, sigla, atributo, quantidade, modificador } = pedido
  return {
    resultado: rolar(pedido),
    origem: {
      rotulo: `${nomeTeste} · ${ficha.nome}`,
      teste: { sigla, atributo, ficha: nomeNoBilhete, d20: quantidade, bonus: modificador, ...(vantagem ? { vantagem } : {}) },
    },
  }
}

const comMarca = <R extends { resultado: { dados: number[]; modo: string } }>(rolagem: R, margem?: number | null) =>
  ({ ...rolagem, resultado: { ...rolagem.resultado, ...marcaDoAtaque(rolagem.resultado, margem ?? 20) } })

// `rolagem:teste` numa mesa da quinta edição: o cliente diz só QUAL rolagem; bônus e dados saem do banco.
// Morte e dado de vida mudam a ficha: rolam e gravam dentro da mesma trava.
export async function rolarDaFicha(salaId: string, usuarioId: string, dados: Corpo) {
  const { fichaId, tipo } = dados
  if (typeof fichaId !== 'string') throw new AppError('Informe fichaId', 400)
  const vantagem = dados.vantagem == null ? undefined : umDe('Vantagem', VANTAGENS)(dados.vantagem)
  if ((await garantirPodeEditar(fichaId, usuarioId)).salaId !== salaId) throw naoEncontrada()
  try {
    if (tipo === 'morte') {
      let rolagem!: ReturnType<typeof rolarTeste>
      await alterar(fichaId, usuarioId, (tx, ficha) => {
        rolagem = rolarTeste(ficha, { tipo }, vantagem)
        return gravar(tx, fichaId, aplicarMorte(ficha, rolagem.resultado))
      })
      return rolagem
    }
    if (tipo === 'dadoVida') {
      const dado = umDe('Dado de vida', [6, 8, 10, 12])(dados.dado)
      let rolagem!: { resultado: ReturnType<typeof rolar>; origem: { rotulo: string } }
      await alterar(fichaId, usuarioId, async (tx, ficha) => {
        const { classe, nomeTeste, pedido } = pedidoDadoDeVida(ficha, dado)
        rolagem = { resultado: rolarDadoDeVida(pedido), origem: { rotulo: `${nomeTeste} · ${ficha.nome}` } }
        await tx.fichaDndClasse.update({ where: { fichaId_classe: { fichaId, classe } }, data: { dadosVidaGastos: { increment: 1 } } })
        await gravar(tx, fichaId, curar(ficha, rolagem.resultado.total))
      })
      return rolagem
    }

    const ficha = await prisma.fichaDnd.findUnique({ where: { id: fichaId }, include: COM_CLASSES })
    if (!ficha) throw naoEncontrada()
    if (tipo === 'iniciativa') return rolarTeste(ficha, { tipo }, vantagem)
    if ((tipo === 'pericia' || tipo === 'atributo' || tipo === 'salvaguarda') && typeof dados.nome === 'string') {
      return rolarTeste(ficha, { tipo, nome: dados.nome }, vantagem)
    }
    if (tipo === 'ataqueMagico' && typeof dados.classe === 'string') {
      return comMarca(rolarTeste(ficha, { tipo, classe: dados.classe }, vantagem))
    }
    if ((tipo === 'ataque' || tipo === 'dano' || tipo === 'critico') && typeof dados.entradaId === 'string') {
      const entrada = await entradaDaFicha(prisma, fichaId, dados.entradaId)
      const contas = calcularEntrada(ficha, entrada)
      if (!contas || (tipo === 'ataque' && contas.ataque === null)) throw new AppError(`"${entrada.nome}" não tem ${tipo === 'ataque' ? 'ataque' : 'dano'} para rolar`, 400)
      if (tipo === 'ataque') return comMarca(rolarTeste(ficha, { tipo, entrada }, vantagem, `${entrada.nome} · ${ficha.nome}`), entrada.margemCritico)
      const critico = tipo === 'critico'
      return {
        resultado: rolarDano(critico ? contas.danoCritico : contas.dano),
        origem: { rotulo: `${critico ? 'Dano crítico' : 'Dano'} · ${entrada.nome} · ${ficha.nome}` },
      }
    }
  } catch (erro) {
    traduzir(erro)
  }
  throw new AppError('Rolagem inválida: informe o tipo e o que ele pede (nome, entradaId, classe ou dado)', 400)
}

// Mesmo formato de montarIniciativas() da ficha de Ordem Paranormal.
export async function montarIniciativas(salaId: string, fichaIds: unknown) {
  const fichas = await prisma.fichaDnd.findMany({ where: { salaId, id: { in: validarIdsDeFichas(fichaIds) } }, include: COM_CLASSES })
  return fichas.map((ficha) => ({ fichaId: ficha.id, fichaNome: ficha.nome, pedido: pedidoDeTesteDnd(ficha, { tipo: 'iniciativa' })! }))
}
