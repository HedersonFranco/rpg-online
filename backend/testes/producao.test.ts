import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { subirServidor } from './apoio.js'

// Cada teste tem o próprio servidor (as variáveis mudam), então rodam lado a lado.
const servidores: Awaited<ReturnType<typeof subirServidor>>[] = []
async function subir(env: Record<string, string> = {}) {
  const servidor = await subirServidor(env)
  servidores.push(servidor)
  return servidor
}
afterAll(() => Promise.all(servidores.map((s) => s.parar())))

// Prazo maior: são oito servidores subindo juntos, e numa máquina ocupada só isso já passa dos 5 s padrão.
describe.concurrent('configuração de produção', { timeout: 30_000 }, () => {
  it.each([
    ['produção sem CORS_ORIGIN', { NODE_ENV: 'production' }, 'CORS_ORIGIN ausente'],
    ['TRUST_PROXY=true', { TRUST_PROXY: 'true' }, 'TRUST_PROXY inválido'],
    ['sem DATABASE_URL', { DATABASE_URL: '' }, 'DATABASE_URL ausente'],
  ])('%s: não sobe e diz por quê', async (_caso, env: Record<string, string>, mensagem) => {
    await expect(subir(env)).rejects.toThrow(mensagem)
  })

  it('/health: 200 com o banco de pé, 503 com ele fora', async () => {
    const [comBanco, semBanco] = await Promise.all([subir(), subir({ DATABASE_URL: 'postgresql://ninguem:nada@127.0.0.1:1/teste' })])
    expect((await fetch(`${comBanco.url}/health`)).status).toBe(200)
    expect((await fetch(`${semBanco.url}/health`)).status).toBe(503)
  })

  const tentarLogin = async (url: string, encaminhado: string) =>
    (await fetch(`${url}/auth/login`, { method: 'POST', headers: { 'X-Forwarded-For': encaminhado } })).status

  it('TRUST_PROXY=1: cada visitante tem a própria contagem, e forjar o começo da lista não adianta', async () => {
    const { url } = await subir({ TRUST_PROXY: '1' })
    for (let i = 0; i < 10; i++) expect(await tentarLogin(url, `10.9.9.${i}, 203.0.113.1`)).not.toBe(429)
    expect(await tentarLogin(url, '10.9.9.99, 203.0.113.1')).toBe(429)
    expect(await tentarLogin(url, '203.0.113.2')).not.toBe(429)
  })

  it('TRUST_PROXY=0: o cabeçalho é ignorado e todos dividem a mesma contagem', async () => {
    const { url } = await subir({ TRUST_PROXY: '0' })
    for (let i = 0; i < 10; i++) expect(await tentarLogin(url, `203.0.113.${i}`)).not.toBe(429)
    expect(await tentarLogin(url, '203.0.113.99')).toBe(429)
  })

  it('CORS só para as origens configuradas: API, PeerJS e Socket.IO', async () => {
    const { url } = await subir({ NODE_ENV: 'production', CORS_ORIGIN: 'https://a.exemplo, https://b.exemplo' })
    for (const caminho of ['/health', '/peerjs/', '/socket.io/?EIO=4&transport=polling']) {
      const liberada = async (origem: string) => {
        const resposta = await fetch(url + caminho, { headers: { Origin: origem } })
        expect(resposta.status, caminho).toBe(200)
        return resposta.headers.get('access-control-allow-origin')
      }
      expect(await liberada('https://a.exemplo'), caminho).toBe('https://a.exemplo')
      expect(await liberada('https://b.exemplo'), caminho).toBe('https://b.exemplo')
      expect(await liberada('https://outra.exemplo'), caminho).toBeNull()
    }
  })

  it('imagem enviada fica em cache por um ano, sem deixar o navegador adivinhar o tipo', async () => {
    const { url, uploads } = await subir()
    await writeFile(path.join(uploads, 'x.png'), 'x')
    const { headers } = await fetch(`${url}/uploads/x.png`)
    expect(headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(headers.get('x-content-type-options')).toBe('nosniff')
  })
})
