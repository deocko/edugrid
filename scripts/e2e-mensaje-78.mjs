// Mensaje 78: pie «© <año> EDUGRID» sin el nombre del dueño, a 390 px en claro y oscuro: legible, contraste ≥ 4.5:1
// de todo texto e ícono del pie (la tinta del isotipo incluida) y enlaces sin cortarse ni encimarse.
// Uso:
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-78.mjs
// Capturas en QA_SALIDA (por defecto qa-output/m78).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m78'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const NOMBRE = /Diego\s+Alonso|D[aá]vila|Ju[aá]rez/i
const ANIO = new Date().getFullYear()
const PUBLICAS = ['/', '/precios', '/quienes-somos', '/preguntas-frecuentes', '/terminos', '/aviso-privacidad', '/accesibilidad', '/cotizador', '/modulo/alumnos', '/iniciar-sesion', '/registro-escuela']

/** Contraste del pie: textos, enlaces e íconos (SVG) contra su fondo efectivo. Devuelve lo que no llega a 4.5:1. */
const medirPie = (page, selector) =>
  page.evaluate((sel) => {
    const pie = document.querySelector(sel)
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const g = cv.getContext('2d', { willReadFrequently: true })
    const rgba = (c) => {
      g.clearRect(0, 0, 1, 1)
      g.fillStyle = c
      g.fillRect(0, 0, 1, 1)
      const d = g.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2], d[3] / 255]
    }
    const lum = ([r, gg, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b)
    }
    const razon = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
      return (x + 0.05) / (y + 0.05)
    }
    const fondo = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor)
        if (c[3] > 0.5) return c
      }
      return [255, 255, 255, 1]
    }
    const malos = []
    const revisados = []
    for (const el of pie.querySelectorAll('*')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const esTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (esTexto) {
        const v = razon(rgba(getComputedStyle(el).color), fondo(el))
        revisados.push(['texto', el.textContent.trim().slice(0, 30), +v.toFixed(2)])
        if (v < 4.5) malos.push(['texto', el.textContent.trim().slice(0, 40), +v.toFixed(2)])
      }
      if (el.tagName === 'svg') {
        // Tinta del ícono: el primer trazo (en el isotipo, el navy que se invierte en oscuro). La cara gris es color fijo del logo.
        const trazo = el.querySelector('path')
        if (!trazo) continue
        const cs = getComputedStyle(trazo)
        const color = cs.fill && cs.fill !== 'none' ? cs.fill : cs.stroke
        const v = razon(rgba(color === 'currentcolor' ? getComputedStyle(el).color : color), fondo(el))
        revisados.push(['icono', el.closest('[aria-label]')?.getAttribute('aria-label') ?? 'isotipo', +v.toFixed(2)])
        if (v < 4.5) malos.push(['icono', 'svg', +v.toFixed(2)])
      }
    }
    return { malos, revisados }
  }, selector)

/** Enlaces del pie: sin cortarse (scrollWidth) ni encimarse entre sí, dentro de la pantalla. */
const geometria = (page, selector) =>
  page.evaluate((sel) => {
    const pie = document.querySelector(sel)
    const ligas = [...pie.querySelectorAll('a, [data-derechos], span')].filter((a) => a.getBoundingClientRect().width)
    const problemas = []
    const rs = ligas.map((a) => a.getBoundingClientRect())
    ligas.forEach((a, i) => {
      if (a.scrollWidth > a.clientWidth + 1 && a.tagName === 'A') problemas.push(`cortado: ${a.textContent}`)
      if (rs[i].left < -0.5 || rs[i].right > innerWidth + 0.5) problemas.push(`fuera de pantalla: ${a.textContent}`)
      if (a.tagName !== 'A') return
      ligas.forEach((b, j) => {
        if (j <= i || b.tagName !== 'A') return
        const [x, y] = [rs[i], rs[j]]
        const enc = Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1
        if (enc) problemas.push(`encimados: ${a.textContent} / ${b.textContent}`)
      })
    })
    if (document.documentElement.scrollWidth > innerWidth) problemas.push(`desborde horizontal ${document.documentElement.scrollWidth}`)
    return problemas
  }, selector)

const navegador = await chromium.launch()
const resumen = []
for (const tema of ['light', 'dark']) {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, colorScheme: tema, deviceScaleFactor: 2 })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'light' ? 'claro' : 'oscuro'), tema)
  const p = await ctx.newPage()
  for (const ruta of PUBLICAS) {
    await p.goto(`${BASE}#${ruta}`)
    await p.waitForLoadState('networkidle')
    const html = await p.content()
    if (NOMBRE.test(html)) fail(`${ruta} (${tema}) trae el nombre del dueño en el HTML servido`)
    const conPie = (await p.locator('[data-pie-publico], [data-derechos]').count()) > 0
    if (!conPie) {
      // /accesibilidad y /cotizador no llevan pie de derechos (así desde antes): solo se revisa que no traigan el nombre.
      resumen.push(`${tema} ${ruta}: sin pie de derechos, sin el nombre`)
      continue
    }
    const texto = await p.locator('body').innerText()
    if (!texto.includes(`© ${ANIO} EDUGRID`)) fail(`${ruta} (${tema}) sin «© ${ANIO} EDUGRID»`)
    if (texto.includes('®')) fail(`${ruta} con ®`)
    const contenedor = (await p.locator('[data-pie-publico]').count()) ? '[data-pie-publico]' : await p.evaluate(() => {
      const d = document.querySelector('[data-derechos]')
      d.parentElement.setAttribute('data-qa-pie', '')
      return '[data-qa-pie]'
    })
    const { malos, revisados } = await medirPie(p, contenedor)
    if (malos.length) fail(`${ruta} (${tema}) contraste < 4.5:1: ${JSON.stringify(malos)}`)
    const geo = await geometria(p, contenedor)
    if (geo.length) fail(`${ruta} (${tema}): ${geo.join('; ')}`)
    const minimo = Math.min(...revisados.map((r) => r[2]))
    resumen.push(`${tema} ${ruta}: ${revisados.length} elementos, mínimo ${minimo}:1`)
    if (ruta === '/' || ruta === '/iniciar-sesion') {
      await p.locator(contenedor).first().scrollIntoViewIfNeeded()
      await p.locator(contenedor).first().screenshot({ path: `${SALIDA}/pie${ruta === '/' ? '-inicio' : '-sesion'}-390-${tema === 'light' ? 'claro' : 'oscuro'}.png` })
    }
  }
  await ctx.close()
}
await navegador.close()
for (const r of resumen) console.log(`  ${r}`)
step(`Pie «© ${ANIO} EDUGRID» sin el nombre en ${PUBLICAS.length} páginas públicas, claro y oscuro a 390 px; contraste ≥ 4.5:1; enlaces sin cortarse ni encimarse`)
