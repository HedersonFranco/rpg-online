import { prisma } from './prisma.js'
import { tamanhoDoArquivo } from './armazenamento.js'
import { AppError } from '../errors/AppError.js'
import type { Prisma } from '../generated/prisma/client.js'

// Quanto cabe em cada mesa. Números escolhidos medindo (05/11/2026) — ver "Limites por mesa" no CLAUDE.md da raiz.
export const LIMITES = {
  mapasPorMesa: 10,
  tokensPorMapa: 100,
  fichasPorMesa: 40,
  entradasPorFicha: 100,
  npcsPorMesa: 200,
  pastasPorMesa: 100,
  montariasPorMesa: 20,
  bytesPorMesa: 150 * 1024 * 1024, // só imagens: mapas, montarias e fotos
} as const

type Tx = Prisma.TransactionClient

export function garantirVaga(quantidade: number, limite: number, mensagem: string) {
  if (quantidade >= limite) throw new AppError(mensagem, 400)
}

// Nome de mesa, agente, NPC, pasta, mapa ou objeto no mapa. Sem teto, um nome de 100 KB iria para
// todos da mesa em cada lista e em cada token. O caractere nulo o Postgres recusa (daria 500).
// Devolve o nome sem espaço nas pontas.
export const LIMITE_NOME = 100
export function nomeObrigatorio(valor: unknown, mensagem: string): string {
  const nome = typeof valor === 'string' ? valor.trim() : ''
  if (!nome || nome.length > LIMITE_NOME || nome.includes('\0')) throw new AppError(`${mensagem} (até ${LIMITE_NOME} caracteres)`, 400)
  return nome
}

// Trava do Postgres por `chave` até o fim da transação: quem pedir a mesma chave espera.
export const travar = (tx: Tx, chave: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chave}))`

// Todas as imagens da mesa: a soma do espaço e o apagar da mesa dependem desta lista. Tabela nova com imagem entra aqui.
export async function imagensDaMesa(tx: Tx, salaId: string): Promise<string[]> {
  const linhas = await tx.$queryRaw<{ url: string }[]>`
    SELECT url FROM (
      SELECT "imagemUrl" AS url FROM "Mapa" WHERE "salaId" = ${salaId}
      UNION ALL SELECT "imagemUrl" FROM "Montaria" WHERE "salaId" = ${salaId}
      UNION ALL SELECT "avatarUrl" FROM "Ficha" WHERE "salaId" = ${salaId}
      UNION ALL SELECT "avatarUrl" FROM "FichaOP2" WHERE "salaId" = ${salaId}
      UNION ALL SELECT "avatarUrl" FROM "FichaDnd" WHERE "salaId" = ${salaId}
      UNION ALL SELECT "avatarUrl" FROM "Npc" WHERE "salaId" = ${salaId}
    ) imagens WHERE url IS NOT NULL`
  return linhas.map((l) => l.url)
}

const emMB = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`

// Antes de gravar no banco uma imagem que já está no disco (`nova`); `antiga` é a que ela substitui. Pega a trava da
// mesa: sem ela, dois envios ao mesmo tempo contariam o mesmo espaço livre.
export async function garantirEspaco(tx: Tx, salaId: string, nova: string, antiga: string | null = null) {
  await travar(tx, salaId)
  if (!(await tx.sala.count({ where: { id: salaId } }))) throw new AppError('Sala não encontrada', 404) // apagada durante o envio
  const tamanhos = await Promise.all((await imagensDaMesa(tx, salaId)).map(tamanhoDoArquivo))
  const uso = tamanhos.reduce((soma, t) => soma + t, 0)
  const entra = await tamanhoDoArquivo(nova)
  const sai = antiga ? await tamanhoDoArquivo(antiga) : 0
  if (uso - sai + entra > LIMITES.bytesPorMesa) {
    throw new AppError(
      `As imagens desta mesa ocupam ${emMB(uso)} do limite de ${emMB(LIMITES.bytesPorMesa)}, e esta, de ${emMB(entra)}, não cabe. Apague um mapa, uma montaria ou uma foto de ficha ou NPC para abrir espaço.`, 400)
  }
}

// Conta e cria na mesma transação, com a trava por `chave` (a mesa, o mapa, a ficha):
// sem ela, dois pedidos ao mesmo tempo contariam 9 de 10 e os dois criariam.
export function criarNoLimite<T>(
  chave: string,
  limite: number,
  mensagem: string,
  contar: (tx: Tx) => Promise<number>,
  criar: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await travar(tx, chave)
    garantirVaga(await contar(tx), limite, mensagem)
    return criar(tx)
  })
}
