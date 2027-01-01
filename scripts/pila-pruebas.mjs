// Mensaje 118: con las tarjetas como pestañas, lo que está detrás se trae al frente antes de tocarlo, igual que una persona.
/** Si el elemento está en una tarjeta de atrás, toca su pestaña y espera a que quede al frente. */
export async function alFrente(page, lugar) {
  const li = (await lugar.evaluateHandle((e) => e.closest('[data-detras]'))).asElement()
  if (!li) return
  await li.click({ position: { x: 110, y: 24 } })
  await li.evaluate(async (e) => {
    while (!e.hasAttribute('data-frente')) await new Promise(requestAnimationFrame)
    await Promise.all(e.parentElement.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)))
    // Antes de 400 ms, otro toque en el mismo punto cuenta como doble toque sobre esta tarjeta.
    await new Promise((r) => setTimeout(r, 420))
  })
}
/** Toca un elemento esté donde esté en su pila. */
export async function tocar(page, lugar) {
  await alFrente(page, lugar)
  await lugar.click()
}
