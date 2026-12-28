import bcrypt from 'bcryptjs'
import { prisma } from '../../lib/prisma.js'
import { assinarLinkDeSenha, assinarToken, lerDonoDoLink, linkDeSenhaVale } from '../../lib/jwt.js'
import { emailLigado, enviarEmail, SITE } from '../../lib/email.js'
import { removerArquivo } from '../../lib/armazenamento.js'
import { travar } from '../../lib/limites.js'
import { AppError } from '../../errors/AppError.js'
import { Prisma } from '../../generated/prisma/client.js'
import { derrubarConexoes, emitirParaSala, expulsarDaSala } from '../../sockets/emissor.js'
import { deletarSala, membrosDaSala } from '../sala/sala.service.js'
import { buscarFichaOuFalhar } from '../ficha/ficha.service.js'
import { buscarFicha as buscarFichaDnd } from '../fichaDnd/fichaDnd.service.js'

export const SALT_ROUNDS = 10
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const NOME_MAX = 60
export const EMAIL_MAX = 254 // limite prático de endereço (RFC 5321)
export const SENHA_MIN = 8
// O bcrypt só lê os primeiros 72 bytes: acima disso, duas senhas com o mesmo começo virariam a mesma senha.
export const SENHA_MAX_BYTES = 72
// Checklist clássico (escolha de 21/10/2026, no lugar de "só tamanho + lista de senhas comuns" do NIST/OWASP).
// O cadastro mostra as mesmas regras enquanto a pessoa digita; quem barra é aqui.
// Símbolo é qualquer coisa fora de letra, acento combinado ou número — espaço conta.
const REGRAS_SENHA = [
  { falta: 'uma letra maiúscula', atende: /\p{Lu}/u },
  { falta: 'uma letra minúscula', atende: /\p{Ll}/u },
  { falta: 'um número', atende: /\p{N}/u },
  { falta: 'um símbolo', atende: /[^\p{L}\p{M}\p{N}]/u },
]
const emLista = new Intl.ListFormat('pt-BR', { type: 'conjunction' })

// O que falta para a senha atender ao checklist (lista vazia = atende).
export function faltasNaSenha(senha: string): string[] {
  return REGRAS_SENHA.filter((regra) => !regra.atende.test(senha)).map((regra) => regra.falta)
}

// Senha nova, no cadastro, na troca e no link do email. O login não passa por aqui: contas antigas seguem entrando.
function validarSenhaNova(senha: unknown): asserts senha is string {
  if (typeof senha !== 'string' || senha.length < SENHA_MIN) {
    throw new AppError(`Senha deve ter ao menos ${SENHA_MIN} caracteres`, 400)
  }
  if (Buffer.byteLength(senha) > SENHA_MAX_BYTES) {
    throw new AppError(`Senha deve ter no máximo ${SENHA_MAX_BYTES} caracteres`, 400)
  }
  const faltas = faltasNaSenha(senha)
  if (faltas.length > 0) {
    throw new AppError(`A senha precisa de ${emLista.format(faltas)}`, 400)
  }
}

// Email é guardado e buscado sempre em minúsculas: "Joao@x.com" e "joao@x.com" são a mesma conta.
export function normalizarEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function lerEmailValido(emailBruto: unknown): string {
  const email = normalizarEmail(emailBruto)
  if (email.length > EMAIL_MAX || !EMAIL_REGEX.test(email)) {
    throw new AppError('Email inválido', 400)
  }
  return email
}

type UsuarioPublico = {
  id: string
  nome: string
  email: string
}

function paraPublico(usuario: { id: string; nome: string; email: string }): UsuarioPublico {
  return { id: usuario.id, nome: usuario.nome, email: usuario.email }
}

export async function cadastrar(nomeBruto: string, emailBruto: string, senha: string) {
  const nome = typeof nomeBruto === 'string' ? nomeBruto.trim() : ''
  if (!nome) {
    throw new AppError('Nome é obrigatório', 400)
  }
  if (nome.length > NOME_MAX) {
    throw new AppError(`Nome deve ter no máximo ${NOME_MAX} caracteres`, 400)
  }
  const email = lerEmailValido(emailBruto)
  validarSenhaNova(senha)

  const existente = await prisma.usuario.findUnique({ where: { email } })
  if (existente) {
    throw new AppError('Email já cadastrado', 400)
  }

  const senha_hash = await bcrypt.hash(senha, SALT_ROUNDS)
  const usuario = await prisma.usuario.create({
    data: { nome, email, senha_hash },
  })

  const token = assinarToken({ usuarioId: usuario.id, sessao: usuario.sessao })
  return { usuario: paraPublico(usuario), token }
}

// Hash de uma senha qualquer, só para o login de email inexistente gastar o mesmo tempo de bcrypt.
const HASH_FALSO = bcrypt.hashSync('senha-que-ninguem-tem', SALT_ROUNDS)

export async function login(email: string, senha: string) {
  const usuario = await prisma.usuario.findUnique({ where: { email: normalizarEmail(email) } })

  // Mensagem genérica de propósito — não revela se o email existe. E sempre roda o bcrypt: sem ele,
  // a resposta para email inexistente saía mais rápido, e o tempo entregava quem tem conta.
  const confere = await bcrypt.compare(typeof senha === 'string' ? senha : '', usuario?.senha_hash ?? HASH_FALSO)
  if (!usuario || !confere) {
    throw new AppError('Email ou senha inválidos', 401)
  }

  const token = assinarToken({ usuarioId: usuario.id, sessao: usuario.sessao })
  return { usuario: paraPublico(usuario), token }
}

// Conta apagada durante o próprio pedido (antes dele, quem barra é autenticar): 401, que é o que faz a tela encerrar a sessão.
async function buscarOuFalhar(id: string) {
  const usuario = await prisma.usuario.findUnique({ where: { id } })
  if (!usuario) {
    throw new AppError('Esta conta não existe mais', 401)
  }
  return usuario
}

export async function buscarPorId(id: string) {
  return paraPublico(await buscarOuFalhar(id))
}

// Senha errada aqui é 400, nunca 401: com 401 a tela encerraria a sessão de quem só errou a digitação.
// Devolve o hash conferido.
async function conferirSenha(id: string, senha: unknown): Promise<string> {
  const { senha_hash } = await buscarOuFalhar(id)
  if (!(await bcrypt.compare(typeof senha === 'string' ? senha : '', senha_hash))) {
    throw new AppError('Senha incorreta', 400)
  }
  return senha_hash
}

// Grava a senha e encerra todas as sessões, na mesma escrita. Só grava se a senha ainda for a que foi conferida
// (`hashConferido`): de duas trocas ao mesmo tempo, uma vale e a outra recebe null. Devolve o número da sessão nova.
async function gravarSenha(id: string, hashConferido: string, senhaNova: string): Promise<number | null> {
  const [gravado] = await prisma.usuario.updateManyAndReturn({
    where: { id, senha_hash: hashConferido },
    data: { senha_hash: await bcrypt.hash(senhaNova, SALT_ROUNDS), sessao: { increment: 1 } },
    select: { sessao: true },
  })
  if (!gravado) return null
  derrubarConexoes(id)
  return gravado.sessao
}

// Devolve um token novo: só quem trocou a senha continua dentro.
export async function trocarSenha(id: string, senhaAtual: unknown, senhaNova: unknown) {
  const hash = await conferirSenha(id, senhaAtual)
  validarSenhaNova(senhaNova)
  const sessao = await gravarSenha(id, hash, senhaNova)
  if (sessao === null) throw new AppError('Senha incorreta', 400)
  return { token: assinarToken({ usuarioId: id, sessao }) }
}

const ESPERA_ENTRE_EMAILS_MS = 2 * 60 * 1000
// Contas que receberam o link há pouco. Em memória basta: se o servidor reiniciar, o pior é um email a mais.
const linkRecente = new Set<string>()

// Responde igual, e no mesmo tempo, exista ou não a conta: a busca e o envio correm depois da resposta.
export function pedirLinkDeSenha(emailBruto: unknown) {
  const email = lerEmailValido(emailBruto)
  if (!emailLigado) {
    throw new AppError('A recuperação por email não está ligada neste site. Fale com quem cuida dele.', 503)
  }
  enviarLinkDeSenha(email).catch((erro: { code?: string; responseCode?: number; name?: string }) => {
    // Só os códigos: a mensagem do servidor de email pode repetir o endereço da pessoa.
    console.error('Email de redefinição não enviado para', email.replace(/^(.).*@/, '$1***@'), erro.code ?? erro.name, erro.responseCode ?? '')
  })
}

async function enviarLinkDeSenha(email: string) {
  const usuario = await prisma.usuario.findUnique({ where: { email }, select: { id: true, senha_hash: true } })
  if (!usuario || linkRecente.has(usuario.id)) return
  linkRecente.add(usuario.id)
  setTimeout(() => linkRecente.delete(usuario.id), ESPERA_ENTRE_EMAILS_MS).unref()
  const link = `${SITE}/redefinir-senha#${assinarLinkDeSenha(usuario.id, usuario.senha_hash)}`
  try {
    // Sem o nome da pessoa: quem cria a conta escolhe o nome, e poderia usá-lo para pôr um recado na caixa de outra.
    await enviarEmail(email, 'Criar outra senha no RPG Online', [
      'Alguém pediu para criar outra senha para a sua conta no RPG Online. Se foi você, abra este link:',
      link,
      'Ele vale por 1 hora e só pode ser usado uma vez.',
      'Se não foi você, ignore este email: sua senha continua a mesma.',
    ].join('\n\n'))
  } catch (erro) {
    linkRecente.delete(usuario.id) // não chegou nada: a pessoa pode pedir de novo
    throw erro
  }
}

export async function redefinirSenha(token: unknown, senhaNova: unknown) {
  const id = lerDonoDoLink(token)
  const usuario = id && await prisma.usuario.findUnique({ where: { id }, select: { id: true, senha_hash: true } })
  const linkInvalido = new AppError('Este link não vale mais. Peça outro.', 400)
  if (!usuario || !linkDeSenhaVale(token as string, usuario.senha_hash)) throw linkInvalido
  validarSenhaNova(senhaNova)
  if (await gravarSenha(usuario.id, usuario.senha_hash, senhaNova) === null) throw linkInvalido
}

// Apaga a conta e o que é só da pessoa; o que faz parte da mesa dos outros passa para o dono da mesa.
// Se falhar no meio, a conta continua de pé com menos mesas, e pedir de novo termina o serviço.
export async function apagarConta(id: string, senha: unknown) {
  await conferirSenha(id, senha)
  let apagado
  try {
    for (const mesa of await prisma.sala.findMany({ where: { donoId: id }, select: { id: true } })) {
      await deletarSala(mesa.id, id)
    }
    apagado = await prisma.$transaction((tx) => apagarUsuario(tx, id))
  } catch (erro) {
    // P2003: criou ficha ou entrou numa mesa durante o pedido, e a chave estrangeira segurou a conta.
    // P2025 e 404: outro pedido (clique duplo, outra aba) apagou a mesma mesa antes.
    const codigo = erro instanceof Prisma.PrismaClientKnownRequestError ? erro.code : erro instanceof AppError ? erro.statusCode : null
    if (codigo === 'P2003' || codigo === 'P2025' || codigo === 404) {
      throw contaMudou()
    }
    throw erro
  }

  // A conta já não existe: falha daqui em diante vai para o log, não para a resposta.
  const { fichas, fichasDnd, fotos, mesas } = apagado
  const avisos = await Promise.allSettled([
    ...fotos.map(removerArquivo),
    ...mesas.map(async (salaId) => {
      await expulsarDaSala(salaId, id, 'saiu')
      emitirParaSala(salaId, 'sala:membros', { membros: await membrosDaSala(salaId) })
    }),
    // Sem isto, as telas abertas ficariam com a foto quebrada e o dono antigo.
    ...fichas.map(async (f) => emitirParaSala(f.salaId, 'ficha:atualizada', { ficha: await buscarFichaOuFalhar(f.id, f.sala.donoId) })),
    ...fichasDnd.map(async (f) => emitirParaSala(f.salaId, 'ficha:atualizada', { ficha: await buscarFichaDnd(f.id, f.sala.donoId) })),
  ])
  for (const aviso of avisos) if (aviso.status === 'rejected') console.error('Conta apagada, aviso à mesa falhou:', aviso.reason)
  derrubarConexoes(id)
}

const contaMudou = () => new AppError('Algo mudou na sua conta durante o pedido. Tente de novo.', 409)

// Busca pelo usuário, não pelas mesas em que ainda é membro: quem saiu ou foi expulso deixou fichas para trás.
async function apagarUsuario(tx: Prisma.TransactionClient, id: string) {
  // A trava de quem cria mesa (criarSala). Sobrou mesa: para já, antes de mexer nos membros. Se outro pedido a estivesse
  // apagando, cada um esperaria pelo outro até o Postgres derrubar um deles.
  await travar(tx, id)
  if (await tx.sala.count({ where: { donoId: id } })) throw contaMudou()

  const campos = { id: true, salaId: true, avatarUrl: true, sala: { select: { donoId: true } } } as const
  const fichas = await tx.ficha.findMany({ where: { usuario_id: id }, select: campos })
  const fichasDnd = await tx.fichaDnd.findMany({ where: { usuario_id: id }, select: campos })
  const fichasOP2 = await tx.fichaOP2.findMany({ where: { usuarioId: id }, select: campos })
  const montarias = await tx.montaria.findMany({ where: { usuarioId: id }, select: { salaId: true, sala: { select: { donoId: true } } } })
  const participacoes = await tx.membroSala.findMany({ where: { usuarioId: id }, select: { salaId: true } })

  const donos = new Map([...fichas, ...fichasDnd, ...fichasOP2, ...montarias].map((x) => [x.salaId, x.sala.donoId]))
  for (const [salaId, donoId] of donos) {
    await tx.ficha.updateMany({ where: { salaId, usuario_id: id }, data: { usuario_id: donoId, avatarUrl: null } })
    await tx.fichaDnd.updateMany({ where: { salaId, usuario_id: id }, data: { usuario_id: donoId, avatarUrl: null } })
    await tx.fichaOP2.updateMany({ where: { salaId, usuarioId: id }, data: { usuarioId: donoId, avatarUrl: null } })
    await tx.montaria.updateMany({ where: { salaId, usuarioId: id }, data: { usuarioId: donoId } })
  }
  await tx.mensagem.deleteMany({ where: { usuarioId: id } })
  await tx.membroSala.deleteMany({ where: { usuarioId: id } })
  await tx.usuario.delete({ where: { id } })

  const fotos = [...fichas, ...fichasDnd, ...fichasOP2].flatMap((f) => f.avatarUrl ?? [])
  return { fichas, fichasDnd, fotos, mesas: participacoes.map((p) => p.salaId) }
}
