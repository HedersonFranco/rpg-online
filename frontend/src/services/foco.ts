// Quando o elemento em foco fica `disabled` durante um envio, ou sai da tela, o navegador larga o foco no começo da
// página e quem usa teclado ou leitor de tela se perde. Aqui ele volta: ao próprio elemento, assim que é liberado; se
// saiu da tela, ao id em `data-reserva` mais próximo em volta dele. Uma vez só, em main.tsx, para o produto inteiro.
type Parada = { el: HTMLElement; reservas: string[] }

export function cuidarDoFoco() {
  let ultima: Parada | null = null
  let antesDoDialogo: Parada | null = null // o botão que abriu o diálogo pode sumir enquanto ele está aberto
  const perdido = () => document.activeElement === document.body

  // Clicar no vazio também tira o foco, mas de propósito.
  document.addEventListener('pointerdown', () => { ultima = antesDoDialogo = null }, true)
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement
    const reservas: string[] = []
    let em = el.closest<HTMLElement>('[data-reserva]')
    while (em) {
      reservas.push(em.dataset.reserva!)
      em = em.parentElement?.closest<HTMLElement>('[data-reserva]') ?? null
    }
    ultima = { el, reservas }
    if (!el.closest('dialog')) antesDoDialogo = ultima
  })

  new MutationObserver(() => {
    if (!perdido()) return
    for (const parada of [ultima, antesDoDialogo]) {
      if (!parada) continue
      parada.el.focus()
      if (!perdido() || (parada.el.isConnected && parada.el.matches(':disabled'))) return
      for (const id of parada.reservas) {
        document.getElementById(id)?.focus()
        if (!perdido()) return
      }
    }
    // `open`: com o diálogo aberto, o resto da página não recebe foco; ao fechar, tenta de novo.
  }).observe(document, { subtree: true, childList: true, attributeFilter: ['disabled', 'open'] })
}
