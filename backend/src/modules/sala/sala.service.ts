import { prisma } from '../../lib/prisma.js'
import { AppError } from '../../errors/AppError.js'
import { gerarConvite, validarConvite } from '../../engine/convite.js'
import { emitirParaSala, encerrarSala, esquecerPermissoes, expulsarDaSala } from '../../sockets/emissor.js'
import { removerArquivo } from '../../lib/armazenamento.js'
import { criarNoLimite, nomeObrigatorio, travar } from '../../lib/limites.js'
import { Prisma } from '../../generated/prisma/client.js'

// Entrar por convite e remover/banir pegam a mesma trava: sem ela, quem é banido no meio da própria
// entrada passaria pela conferência do banimento antes de ele existir e voltaria à mesa.
const travaMembros = (salaId: string) => `membros:${salaId}`

// Conta apagada durante o pedido, ou token dela ainda válido em outra aba: a chave estrangeira recusa.
function recusarSemConta(erro: unknown): never {
  if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2003') {
    throw new AppError('Algo mudou durante o pedido. Recarregue a página e tente de novo.', 409)
  }
  throw erro
}

const LIMITE_SALAS_POR_DONO = 3
const SISTEMAS_VALIDOS = ['ORDEM_PARANORMAL_1', 'ORDEM_PARANORMAL_2', 'DND_2024'] as const

function mensagemMotivoConvite(motivo: 'convite_inexistente' | 'token_invalido' | 'convite_expirado') {
  switch (motivo) {
    case 'convite_expirado':
      return 'Convite expirado. Peça um novo link para o dono da sala.'
    default:
      return 'Convite inválido'
  }
}

export async function criarSala(usuarioId: string, nomeEnviado: unknown, sistema: string) {
  const nome = nomeObrigatorio(nomeEnviado, 'Nome da sala é obrigatório')
  if (!SISTEMAS_VALIDOS.includes(sistema as (typeof SISTEMAS_VALIDOS)[number])) {
    throw new AppError(`Sistema inválido — use um de: ${SISTEMAS_VALIDOS.join(', ')}`, 400)
  }

  const convite = gerarConvite()

  return criarNoLimite(usuarioId, LIMITE_SALAS_POR_DONO, `Limite de ${LIMITE_SALAS_POR_DONO} salas por dono atingido`,
    (tx) => tx.sala.count({ where: { donoId: usuarioId } }),
    (tx) => tx.sala.create({
    data: {
      nome,
      sistema: sistema as (typeof SISTEMAS_VALIDOS)[number],
      donoId: usuarioId,
      conviteToken: convite.token,
      conviteExpiraEm: convite.expiraEm,
      membros: {
        create: { usuarioId, papel: 'MESTRE' },
      },
    },
  })).catch(recusarSemConta)
}

// Cada sala vem com o papel do próprio usuário nela (a lista mostra "mestre"/"jogador"), o `membroId` dele
// (é o que "Sair desta mesa" manda) e quantos participam.
export async function listarSalasDoUsuario(usuarioId: string) {
  const salas = await prisma.sala.findMany({
    where: {
      OR: [{ donoId: usuarioId }, { membros: { some: { usuarioId } } }],
    },
    include: { membros: { where: { usuarioId }, select: { id: true, papel: true } }, _count: { select: { membros: true } } },
    orderBy: { createdAt: 'desc' },
  })
  return salas.map(({ membros, _count, ...sala }) => ({
    ...sala,
    papel: membros[0]?.papel ?? null,
    membroId: membros[0]?.id ?? null,
    participantes: _count.membros,
  }))
}

// Não-membro recebe 404 (não 403) para não confirmar que a sala existe.
export async function buscarSalaOuFalhar(salaId: string, usuarioId: string) {
  const sala = await prisma.sala.findUnique({
    where: { id: salaId },
    include: { membros: { include: { usuario: { select: { id: true, nome: true } } } } },
  })

  const souMembro =
    !!sala && (sala.donoId === usuarioId || sala.membros.some((m) => m.usuarioId === usuarioId))

  if (!sala || !souMembro) {
    throw new AppError('Sala não encontrada', 404)
  }

  return sala
}

// Membro que não é mestre recebe 403; não-membro recebe 404 (via buscarSalaOuFalhar).
export async function garantirMestre(salaId: string, usuarioId: string) {
  const sala = await buscarSalaOuFalhar(salaId, usuarioId)
  const membro = sala.membros.find((m) => m.usuarioId === usuarioId)
  if (membro?.papel !== 'MESTRE') {
    throw new AppError('Apenas o mestre da sala pode fazer isso', 403)
  }
  return sala
}

export async function deletarSala(salaId: string, usuarioId: string) {
  const sala = await buscarSalaOuFalhar(salaId, usuarioId)

  if (sala.donoId !== usuarioId) {
    throw new AppError('Apenas o dono pode deletar a sala', 403)
  }

  // Imagens de mapas, montarias e avatares ficam no disco (ou S3), fora do cascade do banco: guarda antes, remove depois.
  const comAvatar = { where: { salaId, avatarUrl: { not: null } }, select: { avatarUrl: true } } as const
  const [mapas, montarias, fichas, fichasDnd, npcs] = await Promise.all([
    prisma.mapa.findMany({ where: { salaId }, select: { imagemUrl: true } }),
    prisma.montaria.findMany({ where: { salaId }, select: { imagemUrl: true } }),
    prisma.ficha.findMany(comAvatar),
    prisma.fichaDnd.findMany(comAvatar),
    prisma.npc.findMany(comAvatar),
  ])
  await prisma.sala.delete({ where: { id: salaId } })
  await encerrarSala(salaId)
  const arquivos = [...mapas.map((m) => m.imagemUrl), ...montarias.map((m) => m.imagemUrl), ...[...fichas, ...fichasDnd, ...npcs].map((a) => a.avatarUrl!)]
  await Promise.all(arquivos.map(removerArquivo))
}

export async function regenerarConvite(salaId: string, usuarioId: string) {
  const sala = await buscarSalaOuFalhar(salaId, usuarioId)

  if (sala.donoId !== usuarioId) {
    throw new AppError('Apenas o dono pode gerar convites', 403)
  }

  const convite = gerarConvite()
  await prisma.sala.update({
    where: { id: salaId },
    data: { conviteToken: convite.token, conviteExpiraEm: convite.expiraEm },
  })

  return convite
}

export async function entrarComConvite(usuarioId: string, token: string) {
  if (!token) {
    throw new AppError('Token de convite é obrigatório', 400)
  }

  const sala = await prisma.sala.findUnique({ where: { conviteToken: token } })

  const resultado = validarConvite(
    sala ? { token: sala.conviteToken!, expiraEm: sala.conviteExpiraEm } : null,
    token,
  )

  if (!resultado.valido) {
    throw new AppError(mensagemMotivoConvite(resultado.motivo), 400)
  }

  const { membro, membroExistente } = await prisma.$transaction(async (tx) => {
    await travar(tx, travaMembros(sala!.id))
    const banido = await tx.banimento.findUnique({ where: { usuarioId_salaId: { usuarioId, salaId: sala!.id } } })
    if (banido) {
      throw new AppError('Você foi banido desta mesa pelo dono.', 403)
    }

    const membroExistente = await tx.membroSala.findUnique({
      where: { usuarioId_salaId: { usuarioId, salaId: sala!.id } },
    })
    const membro = membroExistente ?? (await tx.membroSala.create({ data: { usuarioId, salaId: sala!.id, papel: 'JOGADOR' } }))
    return { membro, membroExistente }
  }).catch(recusarSemConta)

  if (!membroExistente) emitirParaSala(sala!.id, 'sala:membros', { membros: await membrosDaSala(sala!.id) })
  return { sala: sala!, membro }
}

export async function promoverMembro(
  salaId: string,
  membroId: string,
  usuarioId: string,
  novoPapel: string,
) {
  if (novoPapel !== 'MESTRE' && novoPapel !== 'JOGADOR') {
    throw new AppError('Papel inválido — use MESTRE ou JOGADOR', 400)
  }

  const sala = await buscarSalaOuFalhar(salaId, usuarioId)

  if (sala.donoId !== usuarioId) {
    throw new AppError('Apenas o dono pode alterar papéis', 403)
  }

  const membro = await prisma.membroSala.findFirst({ where: { id: membroId, salaId } })
  if (!membro) {
    throw new AppError('Membro não encontrado', 404)
  }
  // O dono é sempre mestre: rebaixá-lo tiraria dele as ferramentas de mestre da própria mesa.
  if (membro.usuarioId === sala.donoId) {
    throw new AppError('O dono da mesa é sempre mestre', 400)
  }

  const atualizado = await prisma.membroSala.update({ where: { id: membro.id }, data: { papel: novoPapel } })
  await esquecerPermissoes(salaId, membro.usuarioId)
  emitirParaSala(salaId, 'sala:membros', { membros: await membrosDaSala(salaId) })
  return atualizado
}

// Lista de membros no mesmo formato de GET /salas/:id — é o que a mesa recebe a cada mudança.
export function membrosDaSala(salaId: string) {
  return prisma.membroSala.findMany({
    where: { salaId },
    include: { usuario: { select: { id: true, nome: true } } },
    orderBy: { createdAt: 'asc' },
  })
}

async function garantirDono(salaId: string, usuarioId: string) {
  const sala = await buscarSalaOuFalhar(salaId, usuarioId)
  if (sala.donoId !== usuarioId) {
    throw new AppError('Apenas o dono pode remover ou banir membros', 403)
  }
  return sala
}

// O dono remove qualquer um; quem não é dono só remove a si mesmo ("Sair desta mesa"). As fichas da pessoa
// ficam na mesa (decisão de 29/09/2026): o mestre segue usando ou apaga. Banir também impede a volta por
// qualquer convite, até o dono desbanir.
export async function removerMembro(salaId: string, membroId: string, usuarioId: string, banir: boolean) {
  const sala = await buscarSalaOuFalhar(salaId, usuarioId)
  const membro = sala.membros.find((m) => m.id === membroId)
  const saindo = membro?.usuarioId === usuarioId
  if (sala.donoId !== usuarioId && (!saindo || banir)) {
    throw new AppError('Apenas o dono pode remover ou banir membros', 403)
  }
  if (!membro) {
    throw new AppError('Membro não encontrado', 404)
  }
  if (membro.usuarioId === sala.donoId) {
    throw new AppError('O dono não pode ser removido da própria mesa', 400)
  }

  await prisma.$transaction(async (tx) => {
    await travar(tx, travaMembros(salaId))
    // deleteMany: se a pessoa sair enquanto o dono a bane, o banimento ainda precisa ser gravado.
    await tx.membroSala.deleteMany({ where: { id: membro.id } })
    if (banir) {
      await tx.banimento.upsert({
        where: { usuarioId_salaId: { usuarioId: membro.usuarioId, salaId } },
        create: { usuarioId: membro.usuarioId, salaId },
        update: {},
      })
    }
  })

  await expulsarDaSala(salaId, membro.usuarioId, banir ? 'banido' : saindo ? 'saiu' : 'expulso')
  emitirParaSala(salaId, 'sala:membros', { membros: await membrosDaSala(salaId) })
}

export async function listarBanidos(salaId: string, usuarioId: string) {
  await garantirDono(salaId, usuarioId)
  return prisma.banimento.findMany({
    where: { salaId },
    include: { usuario: { select: { id: true, nome: true } } },
    orderBy: { createdAt: 'desc' },
  })
}

// Desbanir não devolve a pessoa à mesa: ela volta a poder entrar por um convite válido.
export async function desbanir(salaId: string, usuarioAlvoId: string, usuarioId: string) {
  await garantirDono(salaId, usuarioId)
  const banimento = await prisma.banimento.findUnique({ where: { usuarioId_salaId: { usuarioId: usuarioAlvoId, salaId } } })
  if (!banimento) {
    throw new AppError('Banimento não encontrado', 404)
  }
  await prisma.banimento.delete({ where: { id: banimento.id } })
}
