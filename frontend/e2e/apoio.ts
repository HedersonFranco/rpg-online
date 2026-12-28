import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'

// Peças dos roteiros com duas pessoas, por papel e nome acessível.

function vigiarErros(pagina: Page, quem: string, erros: string[]) {
  pagina.on('console', (m) => { if (m.type() === 'error') erros.push(`${quem}: ${m.text()}`) })
  pagina.on('pageerror', (e) => erros.push(`${quem}: ${e.message}`))
}

async function cadastrar(pagina: Page, nome: string) {
  await pagina.goto('/cadastro')
  await pagina.getByLabel('Nome', { exact: true }).fill(nome)
  await pagina.getByLabel('Email').fill(`${randomUUID()}@teste.local`)
  await pagina.getByLabel('Senha', { exact: true }).fill('Senha-de-teste-1')
  await pagina.getByRole('button', { name: 'Criar conta' }).click()
  await expect(pagina.getByRole('heading', { name: 'Suas mesas' })).toBeVisible()
}

const aoVivo = (pagina: Page) => expect(pagina.getByRole('status', { name: 'Conexão: Ao vivo' })).toBeVisible()
export const abrirAba = (pagina: Page, nome: string) => pagina.getByRole('tab', { name: nome, exact: true }).click()
export const recursos = (pagina: Page) => pagina.getByRole('group', { name: 'Recursos' })
export const conversa = (pagina: Page) => pagina.getByRole('log', { name: 'Mensagens' })
export const turno = (pagina: Page) => pagina.getByRole('region', { name: 'Turno' })

export async function dizer(pagina: Page, texto: string) {
  await pagina.getByLabel('Mensagem', { exact: true }).fill(texto)
  await pagina.getByRole('button', { name: 'Enviar', exact: true }).click()
}

// Mestre e jogador em navegadores separados, já dentro de uma mesa nova. Gasta 2 dos 10 pedidos por minuto de /auth.
export async function mesaParaDois(browser: Browser, nome: string, sistema: string) {
  const erros: string[] = []
  const contextoMestre = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const contextoJogador = await browser.newContext()
  const mestre = await contextoMestre.newPage()
  const jogador = await contextoJogador.newPage()
  vigiarErros(mestre, 'mestre', erros)
  vigiarErros(jogador, 'jogador', erros)

  await test.step('os dois se cadastram', async () => {
    await cadastrar(mestre, 'Marta')
    await cadastrar(jogador, 'Joel')
  })

  await test.step('o mestre cria a mesa e o jogador entra pelo convite', async () => {
    await mestre.getByLabel('Nome da mesa').fill(nome)
    await mestre.getByLabel('Sistema de regras').selectOption(sistema)
    await mestre.getByRole('button', { name: 'Criar mesa' }).click()
    await aoVivo(mestre)
    await mestre.getByRole('button', { name: 'Copiar convite' }).click()
    await expect(mestre.getByRole('button', { name: 'Link copiado!' })).toBeVisible()
    const convite = await mestre.evaluate<string>('navigator.clipboard.readText()')

    await jogador.goto(convite)
    await expect(jogador.getByRole('heading', { name: nome })).toBeVisible()
    await aoVivo(jogador)
  })

  const fechar = async () => { await contextoMestre.close(); await contextoJogador.close() }
  return { mestre, jogador, erros, fechar }
}
