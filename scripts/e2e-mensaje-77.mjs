// Mensaje 77: tarjeta «¿Aún tienes dudas?» en celular, claro y oscuro (la demo basta, sin servidor).
// Uso:
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-77.mjs
// Capturas en QA_SALIDA (por defecto qa-output/m77).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m77'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const VIEJO = /no tenemos un canal|canal de contacto directo|mientras tanto|direct contact channel|in the meantime|Se muestran? \d+ pregunta|Escalera vigente|escalera vigente|datos ficticios|EDUGRID en breve/i
const PUBLICAS = ['/', '/preguntas-frecuentes', '/precios', '/quienes-somos', '/accesibilidad', '/cotizador', '/modulo/academico']

const navegador = await chromium.launch()
for (const tema of ['light', 'dark']) {
  for (const ancho of [390, 320]) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: 900 }, colorScheme: tema, deviceScaleFactor: 2 })
    const p = await ctx.newPage()
    await p.goto(`${BASE}#/`)
    const tarjeta = p.locator('[data-inicio-contacto]')
    await tarjeta.scrollIntoViewIfNeeded()
    if (!(await tarjeta.innerText()).includes('Consulta los precios completos o prueba EDUGRID 30 días gratis, sin tarjeta, con tus propios grupos.')) fail('la tarjeta no trae el texto nuevo')
    const b = await p.evaluate(() => {
      const a = document.querySelector('[data-inicio-contacto-boton]')
      const texto = a.querySelector('span')
      const flecha = a.querySelector('svg')
      const r = a.getBoundingClientRect(), t = texto.getBoundingClientRect(), f = flecha.getBoundingClientRect()
      const linea = parseFloat(getComputedStyle(texto).lineHeight)
      // Última línea del texto: la flecha debe quedar centrada con ella (no flotando en otra altura).
      const rango = document.createRange()
      rango.selectNodeContents(texto)
      const rects = [...rango.getClientRects()]
      const ultima = rects.filter((x) => x.width > 2 && x.height < 40).at(-1)
      return {
        alto: r.height, lineas: Math.round(t.height / linea), centrado: getComputedStyle(texto).textAlign,
        holguraIzq: t.left - r.left, holguraDer: r.right - t.right,
        flechaVsLinea: Math.abs((f.top + f.height / 2) - (ultima.top + ultima.height / 2)),
        flechaDentroDeTexto: f.right <= t.right + 1 && f.left >= t.left - 1,
      }
    })
    if (b.alto < 44) fail(`${tema} ${ancho}: botón de ${b.alto}px de alto`)
    if (b.centrado !== 'center') fail(`${tema} ${ancho}: texto sin centrar`)
    if (ancho === 390 && b.lineas !== 1) fail(`${tema} 390: el botón se parte en ${b.lineas} líneas`)
    if (b.lineas > 2) fail(`${tema} ${ancho}: ${b.lineas} líneas`)
    if (b.flechaVsLinea > 3) fail(`${tema} ${ancho}: flecha desalineada ${b.flechaVsLinea}px`)
    if (!b.flechaDentroDeTexto) fail(`${tema} ${ancho}: la flecha no va junto al texto`)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (desborde > 0) fail(`${tema} ${ancho}: desborde de ${desborde}px`)
    // Contraste de todo texto e icono visible del inicio (incluye la tarjeta y su botón): ≥ 4.5:1 texto, 3:1 íconos.
    const malos = await medir(p)
    if (malos.length) fail(`${tema} ${ancho}: contraste insuficiente ${JSON.stringify(malos)}`)
    const enTarjeta = await tarjeta.evaluate((el) => el.querySelectorAll('h3, p, span, svg').length)
    if (enTarjeta < 5) fail('la tarjeta perdió título, texto, icono o botón')
    await tarjeta.screenshot({ path: `${SALIDA}/contacto-${tema}-${ancho}.png` })
    step(`${tema} ${ancho}px: ${b.lineas} línea(s), centrado, flecha alineada (${b.flechaVsLinea.toFixed(1)}px), ${b.alto}px de alto, sin desborde`)
    await ctx.close()
  }
}
// Páginas tocadas por el Mensaje 77 ampliado: textos nuevos, contraste y sin desborde a 390 px, claro y oscuro.
const NUEVOS = {
  '/precios': ['Montos en pesos mexicanos (MXN) con IVA incluido.', 'Gestión escolar por alumno, según el tamaño de tu escuela.', 'demostración con datos de ejemplo.'],
  '/quienes-somos': ['EDUGRID de un vistazo', 'No confundir con otros proyectos'],
  '/preguntas-frecuentes': ['¿Aún tienes dudas?'],
  '/modulo/academico': [],
}
for (const tema of ['light', 'dark']) {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 900 }, colorScheme: tema })
  const p = await ctx.newPage()
  for (const [r, textos] of Object.entries(NUEVOS)) {
    await p.goto(`${BASE}#${r}`)
    await p.waitForTimeout(500)
    const t = await p.locator('body').innerText()
    for (const x of textos) if (!t.includes(x)) fail(`${r}: falta «${x}»`)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (desborde > 0) fail(`${r} ${tema}: desborde de ${desborde}px`)
    const malos = await medir(p)
    if (malos.length) fail(`${r} ${tema}: contraste insuficiente ${JSON.stringify(malos)}`)
  }
  await p.goto(`${BASE}#/preguntas-frecuentes`)
  await p.locator('[data-inicio-filtro="soporte"]').click()
  if (/Se muestran? \d/.test(await p.locator('body').innerText())) fail('el filtro muestra un conteo')
  await ctx.close()
  step(`${tema} 390px: precios, quiénes somos, preguntas y módulo con los textos nuevos, contraste AA y sin desborde`)
}
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 900 } })
  const p = await ctx.newPage()
  for (const r of PUBLICAS) {
    await p.goto(`${BASE}#${r}`)
    await p.waitForTimeout(400)
    const t = await p.locator('body').innerText()
    if (VIEJO.test(t)) fail(`${r} todavía dice «${t.match(VIEJO)[0]}»`)
  }
  await ctx.close()
  step(`${PUBLICAS.length} páginas públicas sin el texto viejo`)
}
await navegador.close()
console.log('Mensaje 77 en el navegador: todo en verde.')
