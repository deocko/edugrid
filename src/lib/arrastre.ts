// Mensaje 124: arrastrar de lado desde cualquier punto de una tarjeta (texto, cifras, enlaces o botones) para cambiarla.
// Con el desplazamiento del navegador se perdían dos gestos: el pulgar que sale un poco hacia arriba o hacia abajo antes
// de irse de lado, que se tomaba como vertical, y el arrastre con el ratón, que solo seleccionaba texto.
// Va en su propio archivo, que solo bajan las pantallas con carrusel (Tira.tsx); mientras llega, se desliza como antes.

type Eje = 'h' | 'v'
interface Punto {
  x: number
  y: number
  t: number
}

/** Hasta aquí es un toque y no un arrastre. */
const HOLGURA = 8
/** ¿De lado o vertical? Un pulgar casi nunca va derecho: hasta unos 53° todavía cuenta como de lado. */
const ejeDe = (dx: number, dy: number): Eje | null => (Math.hypot(dx, dy) < HOLGURA ? null : Math.abs(dx) >= Math.abs(dy) * 0.75 ? 'h' : 'v')
/** Empezó vertical y se fue de lado: cuenta si lo recorrido de lado le gana con claridad a lo más que subió o bajó. */
const seFueDeLado = (dx: number, masVertical: number) => Math.abs(dx) >= 48 && Math.abs(dx) >= masVertical * 1.5
/** Al soltar: 1 avanza, -1 regresa y 0 se queda. Cuenta la distancia o, si fue rápido, hacia dónde iba. */
const pasoDe = (dx: number, velocidad: number, ancho: number): -1 | 0 | 1 => {
  const rapido = Math.abs(velocidad) > 0.3 && Math.abs(dx) >= 24
  if (rapido ? Math.sign(velocidad) !== Math.sign(dx) : Math.abs(dx) < Math.min(ancho * 0.25, 120)) return 0
  return dx < 0 ? 1 : -1
}

/** Aquí arrastrar ya sirve para otra cosa: un diálogo, mover un control o, con el ratón, escribir y seleccionar. */
const esAjeno = (en: Element, conCursor: boolean) => !!en.closest('dialog, input[type=range], [role=slider]') || (conCursor && !!en.closest('input, textarea, select, [contenteditable]'))
/** ¿Hay algo dentro de la tarjeta que todavía se pueda recorrer hacia ese lado, como una tabla ancha? */
const recorreAdentro = (desde: Element, lista: Element, dx: number) => {
  for (let e: Element | null = desde; e && e !== lista; e = e.parentElement) {
    const sobra = e.scrollWidth - e.clientWidth
    if (sobra > 1 && /auto|scroll/.test(getComputedStyle(e).overflowX) && (dx < 0 ? e.scrollLeft < sobra - 1 : e.scrollLeft > 1)) return true
  }
  return false
}

/**
 * Arrastre horizontal de una lista con paradas (`scroll-snap`). Mientras dura, la lista lleva `data-arrastrando` y sigue al
 * dedo o al cursor; al soltar llama a `alSoltar` con el paso. El toque corto y el gesto vertical siguen siendo del navegador.
 * La hoja de estilos pone `touch-action: pan-y pinch-zoom` con `data-arrastre` y quita las paradas con `data-arrastrando` y
 * `data-sin-paradas`. Devuelve cómo quitarlo.
 */
export function ponerArrastre(ul: HTMLElement, alSoltar: (paso: -1 | 0 | 1) => void): () => void {
  let g: { id: number | 'cursor'; en: Element; inicio: Punto; puntos: Punto[]; eje: Eje | null; vertical: number; base: number; desde: number } | null = null
  let sinClic = false
  let espera = 0
  let paradas = 0

  const empezar = (id: number | 'cursor', en: EventTarget | null, x: number, y: number, t: number) => {
    sinClic = false
    if (!(en instanceof Element) || esAjeno(en, id === 'cursor')) return
    const p = { x, y, t }
    g = { id, en, inicio: p, puntos: [p], eje: null, vertical: 0, base: 0, desde: 0 }
  }
  /** Devuelve si el gesto es de la lista. */
  const mover = (x: number, y: number, t: number) => {
    if (!g) return false
    const dx = x - g.inicio.x
    const dy = y - g.inicio.y
    g.vertical = Math.max(g.vertical, Math.abs(dy))
    g.puntos = [...g.puntos.filter((p) => t - p.t < 100), { x, y, t }]
    if (g.eje !== 'h') {
      const eje = g.eje === 'v' && seFueDeLado(dx, g.vertical) ? 'h' : (g.eje ?? ejeDe(dx, dy))
      if (eje === 'h') {
        if (recorreAdentro(g.en, ul, dx)) {
          g = null
          return false
        }
        // Parte de donde va el dedo: la tarjeta no brinca lo que ya se recorrió.
        g.base = ul.scrollLeft
        g.desde = x
        window.clearTimeout(paradas)
        ul.dataset.arrastrando = ''
        if (g.id === 'cursor') getSelection()?.removeAllRanges()
      }
      g.eje = eje
    }
    if (g.eje !== 'h') return false
    ul.scrollLeft = g.base - (x - g.desde)
    return true
  }
  const terminar = (cancelado: boolean, t = 0) => {
    const fin = g
    g = null
    if (fin?.eje !== 'h') return
    const a = fin.puntos[0]!
    const b = fin.puntos.at(-1)!
    // Si se detuvo antes de soltar, ya no iba rápido.
    const quieto = t - b.t > 100
    const paso = cancelado ? 0 : pasoDe(b.x - fin.inicio.x, quieto ? 0 : (b.x - a.x) / Math.max(1, b.t - a.t), ul.clientWidth)
    // Las paradas vuelven cuando la lista ya llegó: antes, el navegador la haría brincar.
    ul.dataset.sinParadas = ''
    delete ul.dataset.arrastrando
    paradas = window.setTimeout(() => delete ul.dataset.sinParadas, 950)
    sinClic = true
    window.clearTimeout(espera)
    espera = window.setTimeout(() => (sinClic = false), 300)
    alSoltar(paso)
  }

  const suyo = (l: TouchList) => [...l].find((t) => t.identifier === g?.id)
  const alTocar = (e: TouchEvent) => {
    // Con dos dedos es acercar: la tarjeta regresa a su lugar.
    if (e.touches.length > 1) return g && terminar(true)
    const t = e.changedTouches[0]
    if (t) empezar(t.identifier, e.target, t.clientX, t.clientY, e.timeStamp)
  }
  const alMoverDedo = (e: TouchEvent) => {
    const t = suyo(e.changedTouches)
    if (t && mover(t.clientX, t.clientY, e.timeStamp) && e.cancelable) e.preventDefault()
  }
  const alLevantar = (e: TouchEvent) => {
    const t = suyo(e.changedTouches)
    if (!t) return
    // Con la página en movimiento, el navegador avisa de menos puntos: el último llega al soltar.
    const u = g?.puntos.at(-1)
    if (u && (u.x !== t.clientX || u.y !== t.clientY)) mover(t.clientX, t.clientY, e.timeStamp)
    terminar(false, e.timeStamp)
  }
  const alCancelar = (e: TouchEvent) => suyo(e.changedTouches) && terminar(true)

  const quitarCursor = () => {
    window.removeEventListener('pointermove', alMoverCursor)
    window.removeEventListener('pointerup', alSoltarCursor)
    window.removeEventListener('pointercancel', alSoltarCursor)
  }
  const alMoverCursor = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    if (e.buttons & 1) mover(e.clientX, e.clientY, e.timeStamp)
    else alSoltarCursor(e)
  }
  const alSoltarCursor = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    quitarCursor()
    if (g?.id === 'cursor') terminar(e.type === 'pointercancel', e.timeStamp)
  }
  const alPresionar = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0) return
    quitarCursor()
    empezar('cursor', e.target, e.clientX, e.clientY, e.timeStamp)
    window.addEventListener('pointermove', alMoverCursor)
    window.addEventListener('pointerup', alSoltarCursor)
    window.addEventListener('pointercancel', alSoltarCursor)
  }
  // Un enlace o una foto no se «despegan» con el cursor: se mueve la tarjeta.
  const alDespegar = (e: DragEvent) => g?.id === 'cursor' && e.preventDefault()
  /**
   * El botón o enlace donde empezó el arrastre no se abre al soltar. Con el teclado (`detail` 0) siempre. Se escucha en la
   * ventana porque React atiende los clics desde la raíz de la página, antes de que lleguen a la lista.
   */
  const alClic = (e: MouseEvent) => {
    if (!sinClic || !e.detail || !ul.contains(e.target as Node)) return
    sinClic = false
    e.preventDefault()
    e.stopPropagation()
  }

  ul.dataset.arrastre = ''
  ul.addEventListener('touchstart', alTocar, { passive: true })
  ul.addEventListener('touchmove', alMoverDedo, { passive: false })
  ul.addEventListener('touchend', alLevantar)
  ul.addEventListener('touchcancel', alCancelar)
  ul.addEventListener('pointerdown', alPresionar)
  ul.addEventListener('dragstart', alDespegar)
  window.addEventListener('click', alClic, true)
  return () => {
    window.clearTimeout(paradas)
    window.clearTimeout(espera)
    for (const d of ['arrastre', 'arrastrando', 'sinParadas']) delete ul.dataset[d]
    quitarCursor()
    ul.removeEventListener('touchstart', alTocar)
    ul.removeEventListener('touchmove', alMoverDedo)
    ul.removeEventListener('touchend', alLevantar)
    ul.removeEventListener('touchcancel', alCancelar)
    ul.removeEventListener('pointerdown', alPresionar)
    ul.removeEventListener('dragstart', alDespegar)
    window.removeEventListener('click', alClic, true)
  }
}
