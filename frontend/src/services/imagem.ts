// Foto de celular leva o local onde foi tirada (Exif). Redesenhar no navegador deixa só os pixels, já na rotação
// certa, e reduz o arquivo antes do envio. O servidor confere tipo e tamanho de novo.
const LADO_MAXIMO = 1024
const LIMITE_MB = 2 // o mesmo do servidor (upload.ts), para o resultado

export async function prepararImagem(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo).catch(() => {
    throw new Error('Não foi possível abrir esse arquivo como imagem. Use PNG, JPG ou WebP.')
  })
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * escala))
  canvas.height = Math.max(1, Math.round(bitmap.height * escala))
  const contexto = canvas.getContext('2d')
  if (contexto) {
    contexto.imageSmoothingQuality = 'high'
    contexto.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  }
  bitmap.close()

  // Formato que o navegador não sabe gerar (WebP no Safari) sai em PNG.
  const imagem = contexto && await new Promise<Blob | null>((pronto) => canvas.toBlob(pronto, arquivo.type, 0.9))
  if (!imagem) throw new Error('O navegador não conseguiu preparar essa imagem. Tente outra.')
  if (imagem.size > LIMITE_MB * 1024 * 1024) {
    throw new Error(`Mesmo reduzida, essa imagem tem ${(imagem.size / 1024 / 1024).toFixed(1)}MB, e o limite é ${LIMITE_MB}MB. Tente em JPG.`)
  }
  return imagem
}
