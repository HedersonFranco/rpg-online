import { randomUUID } from 'node:crypto'
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { AppError } from '../errors/AppError.js'

// Único lugar que sabe onde os arquivos moram. Trocar disco local por S3 é
// reescrever este módulo — quem chama só vê uma URL.
export const PASTA_UPLOADS = path.resolve(process.env.UPLOADS_DIR ?? 'uploads')
const PREFIXO_URL = '/uploads/'
// basename: uma URL adulterada no banco não consegue apontar pra fora da pasta.
const caminho = (url: string) => path.join(PASTA_UPLOADS, path.basename(url))

export type TipoImagem = 'png' | 'jpg' | 'webp'

// Pelos primeiros bytes, não pela extensão nem pelo Content-Type que o
// cliente mandou: impede subir HTML/SVG disfarçado de imagem.
export function detectarTipoImagem(conteudo: Buffer): TipoImagem | null {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  if (conteudo.length >= 8 && conteudo.subarray(0, 8).equals(png)) return 'png'
  if (conteudo.length >= 3 && conteudo[0] === 0xff && conteudo[1] === 0xd8 && conteudo[2] === 0xff) return 'jpg'
  if (conteudo.length >= 12 && conteudo.toString('ascii', 0, 4) === 'RIFF' && conteudo.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp'
  }
  return null
}

export async function salvarArquivo(conteudo: Buffer, extensao: TipoImagem): Promise<string> {
  await mkdir(PASTA_UPLOADS, { recursive: true })
  const url = `${PREFIXO_URL}${randomUUID()}.${extensao}`
  await semOrfao(url, writeFile(caminho(url), conteudo)) // disco cheio deixaria um pedaço do arquivo
  return url
}

// Imagem que veio do formulário (multer): confere o tipo pelos bytes, grava e devolve a URL.
export async function salvarImagemEnviada(arquivo: Express.Multer.File | undefined): Promise<string> {
  if (!arquivo) throw new AppError('Envie a imagem no campo "imagem"', 400)
  const tipo = detectarTipoImagem(arquivo.buffer)
  if (!tipo) throw new AppError('A imagem precisa ser PNG, JPEG ou WebP', 400)
  return salvarArquivo(arquivo.buffer, tipo)
}

export async function removerArquivo(url: string) {
  if (!url.startsWith(PREFIXO_URL)) return
  await unlink(caminho(url)).catch(() => {})
}

// Se a gravação que usaria este arquivo falhar, ele sai do disco.
export const semOrfao = <T>(url: string | null, gravacao: Promise<T>) => gravacao.catch(async (erro: unknown) => {
  if (url) await removerArquivo(url)
  throw erro
})

// Arquivo que sumiu do disco não ocupa espaço: conta como 0.
export async function tamanhoDoArquivo(url: string): Promise<number> {
  return stat(caminho(url)).then((s) => s.size, () => 0)
}
