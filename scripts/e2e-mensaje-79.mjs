// Mensaje 79: canónicas propias y /preguntas-frecuentes/ con contenido propio, en el navegador.
//   1. Cada URL del sitemap abre su propio documento (sin redirección por JavaScript a la portada) y, ya montada la
//      app, su <link rel="canonical"> sigue siendo la propia.
//   2. /preguntas-frecuentes/ a 390 px en claro y oscuro: introducción y respuestas ampliadas visibles, contraste
//      ≥ 4.5:1 en todo texto, etiqueta e ícono de la sección, sin texto cortado ni encimado y sin desplazamiento
//      horizontal. La portada sigue con la sección corta.
// Uso (la app en la raíz del dominio, como en Vercel):
//   VERCEL=1 npm run build && npx vite preview --port 4179
//   QA_URL=http://localhost:4179/ node scripts/e2e-mensaje-79.mjs
// Capturas en QA_SALIDA (por defecto qa-output/m79).
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4179/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m79'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const locs = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
if (locs.length !== 13) fail(`sitemap con ${locs.length} URL`)

const navegador = await chromium.launch()

// 1. Sin redirección y canónica propia en el documento ya montado.
{
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } })
  const p = await ctx.newPage()
  for (const u of locs) {
    const camino = new URL(u).pathname
    await p.goto(`${BASE}${camino.slice(1)}`)
    await p.waitForFunction(() => !document.querySelector('[data-inicio-estatico]') || document.querySelector('#root > :not([data-inicio-estatico])'), null, { timeout: 15000 }).catch(() => {})
    await p.waitForTimeout(300)
    const r = await p.evaluate(() => ({
      documento: performance.getEntriesByType('navigation')[0].name,
      canonicas: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
      hash: location.hash,
    }))
    // El documento en pantalla es el que se pidió: con una redirección (location.replace) sería el de la portada.
    if (new URL(r.documento).pathname !== camino) fail(`${camino}: el documento cargado es ${r.documento}`)
    if (r.canonicas.length !== 1 || r.canonicas[0] !== u) fail(`${camino}: canonical ${JSON.stringify(r.canonicas)}`)
    if (camino !== '/' && r.hash !== `#${camino.replace(/\/$/, '')}`) fail(`${camino}: la app abrió ${r.hash}`)
  }
  await ctx.close()
  step(`las ${locs.length} URL del sitemap abren su propio documento, sin redirección, y conservan su canonical al montar la app`)
}

// 2. /preguntas-frecuentes/ a 390 px, claro y oscuro.
for (const tema of ['light', 'dark']) {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, colorScheme: tema, deviceScaleFactor: 2 })
  const p = await ctx.newPage()
  await p.goto(`${BASE}preguntas-frecuentes/`)
  await p.waitForSelector('[data-pagina-preguntas] [data-preguntas-intro]')
  const oscuro = await p.evaluate(() => document.documentElement.classList.contains('dark'))
  if (oscuro !== (tema === 'dark')) fail(`${tema}: el tema no se aplicó`)
  const conteo = await p.evaluate(() => ({ intro: document.querySelectorAll('[data-preguntas-intro]').length, detalle: document.querySelectorAll('[data-preguntas-detalle]').length }))
  if (conteo.intro !== 1 || conteo.detalle !== 5) fail(`${tema}: introducción ${conteo.intro}, ampliaciones ${conteo.detalle}`)
  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (desborde > 0) fail(`${tema}: desplazamiento horizontal de ${desborde}px`)
  const malos = await medir(p, { estricto: '[data-inicio-preguntas]' })
  if (malos.length) fail(`${tema}: contraste insuficiente ${JSON.stringify(malos)}`)
  const problemas = await p.evaluate(() => {
    const out = []
    const seccion = document.querySelector('[data-inicio-preguntas]')
    for (const el of seccion.querySelectorAll('h1, h2, h3, p, span, button, a')) {
      const r = el.getBoundingClientRect()
      if (r.width < 1) continue
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') out.push(`cortado: ${el.textContent.slice(0, 40)}`)
      if (r.right > window.innerWidth + 0.5 || r.left < -0.5) out.push(`fuera de la pantalla: ${el.textContent.slice(0, 40)}`)
    }
    // Tarjetas sin encimarse (una columna a 390 px).
    const tarjetas = [...seccion.querySelectorAll('[data-inicio-pregunta], [data-inicio-contacto]')].map((t) => t.getBoundingClientRect())
    for (let i = 1; i < tarjetas.length; i++) if (tarjetas[i].top < tarjetas[i - 1].bottom - 0.5) out.push(`tarjetas ${i} y ${i + 1} encimadas`)
    // Dentro de cada tarjeta, los bloques van uno debajo del otro.
    for (const t of seccion.querySelectorAll('[data-inicio-pregunta]')) {
      const hijos = [...t.children].map((h) => h.getBoundingClientRect())
      for (let i = 1; i < hijos.length; i++) if (hijos[i].top < hijos[i - 1].bottom - 0.5) out.push(`texto encimado en «${t.querySelector('h3').textContent}»`)
    }
    return out
  })
  if (problemas.length) fail(`${tema}: ${problemas.join('; ')}`)
  await p.screenshot({ path: `${SALIDA}/preguntas-frecuentes-390-${tema === 'dark' ? 'oscuro' : 'claro'}.png`, fullPage: true })
  // La portada conserva su sección corta.
  await p.goto(BASE)
  await p.waitForSelector('[data-inicio-preguntas]')
  const enPortada = await p.evaluate(() => document.querySelectorAll('[data-inicio-preguntas] [data-preguntas-detalle], [data-inicio-preguntas] [data-preguntas-intro]').length)
  if (enPortada) fail(`${tema}: la portada muestra contenido de la página completa`)
  await ctx.close()
  step(`${tema === 'dark' ? 'oscuro' : 'claro'} 390 px: introducción y 5 respuestas ampliadas, contraste ≥ 4.5:1 (texto, etiquetas e íconos), sin cortes, sin encimarse, sin desplazamiento horizontal; portada con la sección corta`)
}
await navegador.close()
