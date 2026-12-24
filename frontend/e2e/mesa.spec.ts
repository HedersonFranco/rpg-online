import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

// O fluxo principal, com o mestre e um jogador em navegadores separados. /auth aceita 10 pedidos por minuto
// por IP: este roteiro gasta 2 cadastros e o /auth/me de cada página aberta não conta.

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
const abrirAba = (pagina: Page, nome: string) => pagina.getByRole('tab', { name: nome, exact: true }).click()
const recursos = (pagina: Page) => pagina.getByRole('group', { name: 'Recursos' })
const conversa = (pagina: Page) => pagina.getByRole('log', { name: 'Mensagens' })
const turno = (pagina: Page) => pagina.getByRole('region', { name: 'Turno' })

async function dizer(pagina: Page, texto: string) {
  await pagina.getByLabel('Mensagem', { exact: true }).fill(texto)
  await pagina.getByRole('button', { name: 'Enviar', exact: true }).click()
}

test('mestre e jogador jogam uma mesa de Ordem Paranormal RPG', async ({ browser }) => {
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
    await mestre.getByLabel('Nome da mesa').fill('Mesa de teste')
    await mestre.getByLabel('Sistema de regras').selectOption('ORDEM_PARANORMAL_1')
    await mestre.getByRole('button', { name: 'Criar mesa' }).click()
    await aoVivo(mestre)
    await mestre.getByRole('button', { name: 'Copiar convite' }).click()
    await expect(mestre.getByRole('button', { name: 'Link copiado!' })).toBeVisible()
    const convite = await mestre.evaluate<string>('navigator.clipboard.readText()')

    await jogador.goto(convite)
    await expect(jogador.getByRole('heading', { name: 'Mesa de teste' })).toBeVisible()
    await aoVivo(jogador)
  })

  await test.step('o jogador cria a ficha', async () => {
    await jogador.getByRole('button', { name: 'Novo agente' }).click()
    await jogador.getByLabel('Nome do personagem').fill('Lia Prado')
    await jogador.getByLabel('Origem').fill('Jornalista')
    await jogador.getByLabel('Trilha').fill('Nenhuma')
    await jogador.getByRole('button', { name: 'Criar ficha' }).click()
    await expect(jogador.getByRole('heading', { name: 'Lia Prado' })).toBeVisible()
  })

  await test.step('a Vida muda numa tela e aparece na outra', async () => {
    await mestre.getByRole('button', { name: 'Acessar ficha de Lia Prado' }).click()
    // Combatente, NEX 5%, Vigor 1: 20 + 1.
    await expect(recursos(mestre).getByText('21/21')).toBeVisible()
    await jogador.getByRole('button', { name: 'Diminuir 5 de Vida' }).click()
    await expect(recursos(mestre).getByText('16/21')).toBeVisible()
    await mestre.getByRole('button', { name: 'Aumentar Vida' }).click()
    await expect(recursos(jogador).getByText('17/21')).toBeVisible()
  })

  await test.step('o mestre mostra um mapa com o token da ficha', async () => {
    await mestre.getByRole('navigation', { name: 'Vistas da mesa' }).getByRole('button', { name: 'Mapas' }).click()
    await mestre.getByLabel(/^Imagem/).setInputFiles('public/apresentacao/mesa.jpg')
    await mestre.getByLabel('Nome', { exact: true }).fill('Galpão')
    await mestre.getByRole('button', { name: 'Enviar mapa' }).click()
    await mestre.getByRole('button', { name: 'Mostrar na mesa' }).click()
    await expect(mestre.getByRole('img', { name: 'Mapa: Galpão' })).toBeVisible()
    await expect(jogador.getByRole('img', { name: 'Mapa: Galpão' })).toBeVisible()

    await mestre.getByRole('button', { name: 'Adicionar token' }).click()
    const formulario = mestre.getByRole('form', { name: 'Adicionar token' })
    await formulario.getByRole('combobox', { name: 'Ficha' }).selectOption({ label: 'Lia Prado' })
    await formulario.getByRole('button', { name: 'Adicionar' }).click()
  })

  await test.step('o jogador move o token pelo teclado e o mestre vê', async () => {
    const token = (pagina: Page) => pagina.getByRole('button', { name: 'Token Lia Prado (Ficha)' })
    await expect(token(mestre)).toBeVisible()
    await expect(token(jogador)).toBeVisible()
    const xNoMestre = async () => (await token(mestre).boundingBox())!.x
    const antes = await xNoMestre()
    await token(jogador).press('Shift+ArrowRight')
    await expect.poll(xNoMestre).toBeGreaterThan(antes + 20)
  })

  await test.step('o mestre inicia o combate com a ficha e dois do mesmo NPC', async () => {
    await abrirAba(mestre, 'NPCs')
    await mestre.getByRole('button', { name: 'Novo NPC' }).click()
    await mestre.getByLabel('Nome', { exact: true }).fill('Vulto')
    await mestre.getByRole('button', { name: 'Criar NPC' }).click()
    await expect(mestre.getByRole('button', { name: 'Editar NPC Vulto' })).toBeVisible()

    await mestre.getByRole('button', { name: 'Iniciar combate' }).click()
    const dialogo = mestre.getByRole('dialog', { name: 'Iniciar combate' })
    await dialogo.getByRole('checkbox', { name: 'Lia Prado Ficha' }).check()
    await dialogo.getByLabel('Iniciativa de Lia Prado').fill('18')
    await dialogo.getByRole('checkbox', { name: 'Vulto NPC' }).check()
    await dialogo.getByLabel('Quantidade de Vulto').fill('2')
    await dialogo.getByLabel('Iniciativa de Vulto').fill('9')
    await dialogo.getByRole('button', { name: 'Iniciar (3)' }).click()
    await expect(dialogo).toBeHidden()
    await expect(turno(jogador).getByText('Sua vez')).toBeVisible()
    await expect(turno(jogador).getByRole('list', { name: 'Próximos' }).getByRole('listitem')).toHaveText([/Vulto 1.*9/, /Vulto 2.*9/])
  })

  await test.step('o jogador rola e encerra a vez', async () => {
    await abrirAba(mestre, 'Chat')
    await jogador.getByRole('button', { name: /^Rolar Luta/ }).click()
    await expect(conversa(mestre).getByText('Luta · Lia Prado: Joel rolou')).toBeAttached()
    await turno(jogador).getByRole('button', { name: 'Encerrar turno' }).click()
    await expect(turno(mestre).getByText('Vulto 1', { exact: true })).toBeVisible()
    await expect(turno(jogador).getByText('Sua vez')).toBeHidden()
  })

  await test.step('a conversa vai e volta, e a rolagem do mestre não chega ao jogador', async () => {
    await abrirAba(jogador, 'Chat')
    await dizer(jogador, 'Corro para a porta.')
    await expect(conversa(mestre).getByText('Corro para a porta.')).toBeVisible()

    await mestre.getByRole('button', { name: 'Rolagem' }).click()
    await mestre.getByRole('form', { name: 'Rolar dados' }).getByRole('button', { name: 'Rolar' }).click()
    await expect(conversa(mestre).getByText('Segredo')).toBeVisible()
    // Mandada depois da rolagem, pela mesma conexão: quando chega, a rolagem já teria chegado.
    await dizer(mestre, 'A porta está trancada.')
    await expect(conversa(jogador).getByText('A porta está trancada.')).toBeVisible()
    await expect(conversa(jogador).getByText('Joel rolou')).toHaveCount(1)
    await expect(conversa(jogador).getByText('Marta rolou')).toHaveCount(0)
  })

  expect(erros).toEqual([])
  await contextoMestre.close()
  await contextoJogador.close()
})
