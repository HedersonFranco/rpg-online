import { expect, test, type Page } from '@playwright/test'
import { abrirAba, conversa, mesaParaDois } from './apoio.ts'

// O que só existe na quinta edição: Vida por valor, morte, armas com vantagem, espaços de magia e descanso.
const vida = (pagina: Page) => pagina.getByRole('region', { name: 'Vida' })
const morte = (pagina: Page) => pagina.getByRole('group', { name: 'Salvaguardas contra a morte' })
const espacos = (pagina: Page) => pagina.getByRole('group', { name: 'Espaços de magia: 1º círculo' })

test('mestre e jogador jogam uma mesa da quinta edição', async ({ browser }) => {
  const { mestre, jogador, erros, fechar } = await mesaParaDois(browser, 'A Torre do Farol', 'DND_2024')

  async function aplicar(pagina: Page, pontos: number, botao: 'Dano' | 'Cura') {
    await vida(pagina).getByLabel('Pontos de Vida a aplicar').fill(String(pontos))
    await vida(pagina).getByRole('button', { name: botao, exact: true }).click()
  }

  await test.step('o jogador cria a personagem e o mestre a abre', async () => {
    await jogador.getByRole('button', { name: 'Novo personagem' }).click()
    await jogador.getByLabel('Nome do personagem').fill('Bruna do Vale')
    await jogador.getByLabel('Espécie').fill('Humana')
    await jogador.getByLabel('Antecedente').fill('Sábia')
    await jogador.getByRole('group', { name: 'Classe inicial' }).getByRole('combobox').selectOption('MAGO')
    await jogador.getByLabel('Constituição').fill('14')
    await jogador.getByLabel('Inteligência').fill('16')
    await jogador.getByRole('button', { name: 'Criar personagem' }).click()
    await expect(jogador.getByRole('heading', { name: 'Bruna do Vale' })).toBeVisible()
    await mestre.getByRole('button', { name: /^Nível 1.*Bruna do Vale/ }).click()
    // Mago de nível 1: d6 cheio + 2 da Constituição.
    await expect(vida(mestre).getByText('8/8')).toBeVisible()
  })

  await test.step('o jogador ataca com vantagem, usando uma arma da ficha', async () => {
    await abrirAba(jogador, 'Itens')
    await jogador.getByRole('button', { name: 'Adicionar item' }).click()
    const formulario = jogador.getByRole('form', { name: 'Adicionar item' })
    await formulario.getByLabel('Nome', { exact: true }).fill('Punhal')
    await formulario.getByRole('combobox', { name: 'Arma' }).selectOption('CORPO_A_CORPO')
    await formulario.getByLabel('Dano', { exact: true }).fill('1d4')
    await formulario.getByRole('button', { name: 'Adicionar' }).click()

    await abrirAba(mestre, 'Chat')
    await jogador.getByRole('button', { name: 'Vantagem', exact: true }).click()
    // Força 10 e proficiência +2.
    await jogador.getByRole('button', { name: 'Rolar d20+2 Ataque: Punhal' }).click()
    await expect(conversa(mestre).getByText(/Punhal.*Bruna do Vale: Joel rolou 2d20/)).toBeAttached()
    // A vantagem vale para uma rolagem só.
    await expect(jogador.getByRole('button', { name: 'Vantagem', exact: true })).toHaveAttribute('aria-pressed', 'false')
  })

  await test.step('o jogador gasta um espaço de magia e o mestre vê', async () => {
    await abrirAba(mestre, 'Ficha')
    await abrirAba(mestre, 'Magias')
    await abrirAba(jogador, 'Magias')
    await expect(espacos(mestre).getByText('2/2')).toBeVisible()
    await espacos(jogador).getByRole('button', { name: 'Gastar espaço: 1º círculo' }).last().click()
    await expect(espacos(mestre).getByText('1/2')).toBeVisible()
  })

  await test.step('a personagem cai e a salvaguarda contra a morte rolada pelo mestre é aberta', async () => {
    await aplicar(jogador, 8, 'Dano')
    await expect(vida(mestre).getByText('Morrendo')).toBeVisible()
    await abrirAba(jogador, 'Chat')
    await morte(mestre).getByRole('button', { name: /^Rolar contra a morte/ }).click()
    await expect(conversa(jogador).getByText(/Bruna do Vale: Marta rolou/)).toBeAttached()
  })

  await test.step('a cura levanta, e o descanso longo devolve o espaço de magia', async () => {
    await abrirAba(jogador, 'Ficha')
    await aplicar(jogador, 8, 'Cura')
    await expect(vida(mestre).getByText('8/8')).toBeVisible()
    await expect(morte(mestre)).toBeHidden()
    await jogador.getByRole('button', { name: 'Descanso longo' }).click()
    await jogador.getByRole('dialog').getByRole('button', { name: 'Descansar' }).click()
    await expect(espacos(mestre).getByText('2/2')).toBeVisible()
  })

  expect(erros).toEqual([])
  await fechar()
})
