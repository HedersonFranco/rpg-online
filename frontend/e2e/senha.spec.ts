import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

// Trocar a senha com a mesa aberta em outros lugares. Gasta 4 dos 10 pedidos por minuto de /auth.
const aoVivo = (pagina: Page) => expect(pagina.getByRole('status', { name: 'Conexão: Ao vivo' })).toBeVisible()

test('trocar a senha derruba o outro navegador e mantém a outra aba deste', async ({ browser }) => {
  const email = `${randomUUID()}@teste.local`
  const antiga = 'Senha-de-teste-1'
  const nova = 'Senha-de-teste-2'
  const aqui = await browser.newContext()
  const conta = await aqui.newPage()
  const outroNavegador = await (await browser.newContext()).newPage()

  async function entrar(senha: string) {
    await outroNavegador.getByLabel('Email').fill(email)
    await outroNavegador.getByLabel('Senha', { exact: true }).fill(senha)
    await outroNavegador.getByRole('button', { name: 'Entrar', exact: true }).click()
  }

  await conta.goto('/cadastro')
  await conta.getByLabel('Nome', { exact: true }).fill('Marta')
  await conta.getByLabel('Email').fill(email)
  await conta.getByLabel('Senha', { exact: true }).fill(antiga)
  await conta.getByRole('button', { name: 'Criar conta' }).click()
  await conta.getByLabel('Nome da mesa').fill('Mesa da senha')
  await conta.getByLabel('Sistema de regras').selectOption('ORDEM_PARANORMAL_1')
  await conta.getByRole('button', { name: 'Criar mesa' }).click()
  await aoVivo(conta)
  const mesa = conta.url()

  const outraAba = await aqui.newPage()
  await outraAba.goto(mesa)
  await aoVivo(outraAba)
  await outroNavegador.goto(mesa)
  await entrar(antiga)
  await aoVivo(outroNavegador)

  await conta.goto('/conta')
  await conta.getByLabel('Senha atual').fill(antiga)
  await conta.getByLabel('Senha nova').fill(nova)
  await conta.getByRole('button', { name: 'Trocar senha' }).click()
  await expect(conta.getByText('Senha trocada.')).toBeVisible()

  await expect(outroNavegador.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  await outraAba.getByRole('tab', { name: 'Chat', exact: true }).click()
  await outraAba.getByLabel('Mensagem', { exact: true }).fill('Continuo aqui')
  await outraAba.getByRole('button', { name: 'Enviar', exact: true }).click()
  await expect(outraAba.getByRole('log', { name: 'Mensagens' })).toContainText('Continuo aqui')

  // Entrar de novo volta para a mesma mesa.
  await entrar(nova)
  await aoVivo(outroNavegador)
})
