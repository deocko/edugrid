// Medición de contraste en el navegador (Mensaje 29; compartida desde el Mensaje 72 con e2e-mensaje-72).
// Devuelve los textos, enlaces e íconos visibles que no llegan a WCAG AA contra su fondo efectivo
// (4.5:1 texto normal; 3:1 texto grande e íconos; 7:1 el acento de los héroes públicos).
/**
 * Mide en la página: devuelve los elementos visibles con contraste insuficiente.
 * Mensaje 79: `estricto` (selector CSS) exige 4.5:1 a todo texto, etiqueta e ícono dentro de ese contenedor,
 * también a los grandes y a los íconos (que de otro modo piden 3:1).
 */
export const medir = (page, { estricto = null } = {}) =>
  page.evaluate((estricto) => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) {
        // oklch(), color-mix(), color(srgb …): se pinta un píxel en un canvas y se lee.
        const cv = document.createElement('canvas')
        cv.width = cv.height = 1
        const g = cv.getContext('2d', { willReadFrequently: true })
        g.clearRect(0, 0, 1, 1)
        g.fillStyle = c
        g.fillRect(0, 0, 1, 1)
        const d = g.getImageData(0, 0, 1, 1).data
        return [d[0], d[1], d[2], d[3] / 255]
      }
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p[3] ?? 1]
    }
    const sobre = (top, bot) => {
      const a = top[3]
      return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]
    }
    const lum = ([r, g, b]) => {
      const f = (v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const contraste = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
      return (x + 0.05) / (y + 0.05)
    }
    /** Colores de un degradado (linear-gradient(…)): cada parada es un fondo posible. */
    const paradas = (img) => {
      const out = []
      const re = /(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi
      for (const m of img.matchAll(re)) out.push(parse(m[1]))
      return out
    }
    /**
     * Fondos efectivos: se acumulan los fondos semitransparentes hasta uno opaco. Si hay un degradado,
     * se devuelve un fondo por parada (el texto debe leerse sobre todas). null si hay una imagen detrás.
     */
    const fondos = (el) => {
      const capas = []
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e)
        const img = cs.backgroundImage
        if (img && img !== 'none') {
          if (!img.includes('gradient')) return null
          const ps = paradas(img).filter((c) => c[3] > 0)
          if (ps.length) {
            capas.push(ps)
            if (ps.every((c) => c[3] >= 1)) break
            continue
          }
        }
        const c = parse(cs.backgroundColor)
        if (c[3] > 0) {
          capas.push([c])
          if (c[3] >= 1) break
        }
      }
      let r = [[255, 255, 255, 1]]
      for (let i = capas.length - 1; i >= 0; i--) r = capas[i].flatMap((top) => r.map((bot) => sobre(top, bot)))
      return r
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return false
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
      if (el.closest('[aria-hidden="true"]') && el.tagName !== 'svg' && !el.closest('svg')) return false
      if (el.closest('.sr-only')) return false
      return true
    }
    const malos = []
    const vistos = new Set()
    const revisar = (el, tipo, color) => {
      if (vistos.has(el) || !visible(el)) return
      vistos.add(el)
      const bgs = fondos(el)
      if (!bgs) return
      const cs = getComputedStyle(el)
      const px = parseFloat(cs.fontSize)
      const negrita = Number(cs.fontWeight) >= 700
      const grande = px >= 24 || (negrita && px >= 18.66)
      // El acento de los héroes públicos pide 7:1 (AAA): naranja sobre violeta pasa AA por poco y no se lee.
      const min = el.closest('.text-acento-publico') ? 7 : estricto && el.closest(estricto) ? 4.5 : tipo === 'icono' || grande ? 3 : 4.5
      let c = Infinity
      let fg
      let bg
      for (const b of bgs) {
        const f = sobre(parse(color), b)
        const x = contraste(f, b)
        if (x < c) [c, fg, bg] = [x, f, b]
      }
      if (c + 0.005 < min)
        malos.push({ tipo, texto: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 60), contraste: Math.round(c * 100) / 100, min, fg: `rgb(${fg.slice(0, 3).map(Math.round)})`, bg: `rgb(${bg.slice(0, 3).map(Math.round)})` })
    }
    // Textos (nodos de texto directos), excluyendo controles deshabilitados (WCAG los exime).
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim()) continue
      const el = n.parentElement
      if (!el || el.closest('svg, script, style, [disabled], [aria-disabled="true"], option')) continue
      revisar(el, 'texto', getComputedStyle(el).color)
    }
    // Íconos sueltos (svg con trazo currentColor) fuera de logos e imágenes.
    for (const svg of document.querySelectorAll('svg')) {
      if (svg.closest('[data-logo], [disabled], img') || svg.querySelector('image')) continue
      const cs = getComputedStyle(svg)
      const stroke = cs.stroke && cs.stroke !== 'none' ? cs.stroke : null
      if (!stroke || !(svg.getAttribute('stroke') === 'currentColor' || svg.getAttribute('fill') === 'none')) continue
      revisar(svg, 'icono', stroke.startsWith('url') ? cs.color : stroke)
    }
    return malos
  }, estricto)
