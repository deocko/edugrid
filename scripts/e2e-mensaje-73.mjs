// Mensaje 73: marca y posicionamiento, sobre la compilación (dist/) y en el navegador.
// Uso:
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-73.mjs
// Evidencia en QA_SALIDA (por defecto qa-output/m73): metadatos.md (título, descripción, canonical, Open Graph y
// JSON-LD de cada página generada), iconos.md y capturas del pie.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m73'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const LEMA = 'La gestión escolar, en un solo lugar.'

// 1. Metadatos de cada página generada.
const paginas = []
const recorrer = (dir) => {
  for (const f of readdirSync(dir)) {
    const r = join(dir, f)
    if (statSync(r).isDirectory()) recorrer(r)
    else if (f === 'index.html') paginas.push(r)
  }
}
recorrer('dist')
paginas.sort()
const meta = (html, re) => html.match(re)?.[1] ?? null
const filas = []
const titulos = new Set()
const descripciones = new Set()
for (const archivo of paginas) {
  const html = readFileSync(archivo, 'utf8')
  const ruta = archivo.replace(/^dist/, '').replace(/index\.html$/, '')
  const d = {
    ruta,
    titulo: meta(html, /<title>([^<]*)<\/title>/),
    descripcion: meta(html, /<meta name="description" content="([^"]*)"/),
    canonical: meta(html, /<link rel="canonical" href="([^"]*)"/),
    ogTitulo: meta(html, /<meta property="og:title" content="([^"]*)"/),
    ogDesc: meta(html, /<meta property="og:description" content="([^"]*)"/),
    ogUrl: meta(html, /<meta property="og:url" content="([^"]*)"/),
    ogImagen: meta(html, /<meta property="og:image" content="([^"]*)"/),
    twTitulo: meta(html, /<meta name="twitter:title" content="([^"]*)"/),
  }
  for (const [k, v] of Object.entries(d)) if (!v) fail(`${ruta}: falta ${k}`)
  if (d.canonical !== `https://edugrid.mx${ruta}`) fail(`${ruta}: canonical ${d.canonical}`)
  if (d.ogUrl !== d.canonical || d.ogTitulo !== d.titulo || d.twTitulo !== d.titulo || d.ogDesc !== d.descripcion) fail(`${ruta}: Open Graph distinto del título/descripción`)
  if (titulos.has(d.titulo) || descripciones.has(d.descripcion)) fail(`${ruta}: título o descripción repetidos`)
  titulos.add(d.titulo)
  descripciones.add(d.descripcion)
  if (html.includes('®')) fail(`${ruta}: trae ®`)
  const bloques = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  if (bloques.length !== 1) fail(`${ruta}: ${bloques.length} bloques JSON-LD`)
  const datos = JSON.parse(bloques[0][1])
  const grafo = datos['@graph']
  const tipos = grafo.map((n) => n['@type'])
  const org = grafo.find((n) => n['@type'] === 'Organization')
  if (datos['@context'] !== 'https://schema.org' || !org || org.name !== 'EDUGRID' || org.slogan !== LEMA) fail(`${ruta}: Organization incompleta`)
  if (ruta !== '/') {
    // Mensaje 75: «Quiénes somos» es AboutPage (subtipo de WebPage).
    const pagina = grafo.find((n) => n['@type'] === 'WebPage' || n['@type'] === 'AboutPage')
    const migas = grafo.find((n) => n['@type'] === 'BreadcrumbList')
    if (!pagina || pagina.url !== d.canonical || pagina.name !== d.titulo || pagina.description !== d.descripcion) fail(`${ruta}: WebPage no coincide con la página`)
    if (!migas || migas.itemListElement.at(-1).item !== d.canonical) fail(`${ruta}: migas`)
  }
  if (ruta === '/' || ruta === '/preguntas-frecuentes/') {
    const faq = grafo.find((n) => n['@type'] === 'FAQPage')
    if (!faq) fail(`${ruta}: sin FAQPage`)
    // Google exige que el marcado sea el texto visible: cada pregunta y respuesta está en el HTML de la página.
    // Mensaje 79: en /preguntas-frecuentes/ la respuesta ocupa dos párrafos; se compara con el texto visible.
    const texto = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    for (const q of faq.mainEntity) if (!texto.includes(q.name) || !texto.includes(q.acceptedAnswer.text)) fail(`${ruta}: FAQ no visible: ${q.name}`)
  }
  filas.push({ ...d, tipos })
}
const md = [
  '| Página | Título | Descripción | Canonical = og:url | JSON-LD |',
  '|---|---|---|---|---|',
  ...filas.map((f) => `| \`${f.ruta}\` | ${f.titulo} | ${f.descripcion} | sí | ${f.tipos.join(', ')} |`),
].join('\n')
writeFileSync(`${SALIDA}/metadatos.md`, md + '\n')
step(`${filas.length} páginas generadas: título, descripción, canonical, Open Graph y Twitter propios; un JSON-LD válido en cada una, sin ®`)

// 2. Íconos y manifiesto servidos.
const navegador = await chromium.launch()
{
  const p = await navegador.newPage()
  await p.goto(BASE)
  const r = await p.evaluate(async () => {
    const enlace = document.querySelector('link[rel="manifest"]')
    const m = await (await fetch(enlace.href)).json()
    const base = new URL(enlace.href)
    const medir = (src) =>
      new Promise((ok) => {
        const i = new Image()
        i.onload = () => ok([i.naturalWidth, i.naturalHeight])
        i.onerror = () => ok(null)
        i.src = new URL(src, base).href
      })
    const iconos = []
    for (const i of m.icons) iconos.push({ src: i.src, sizes: i.sizes, purpose: i.purpose, real: await medir(i.src) })
    const enlaces = []
    for (const l of document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]'))
      enlaces.push({ rel: l.rel, sizes: l.getAttribute('sizes'), href: l.getAttribute('href'), real: await medir(l.href) })
    return { m, iconos, enlaces }
  })
  for (const i of r.iconos) {
    if (!i.real) fail(`manifiesto: no carga ${i.src}`)
    if (i.sizes !== 'any' && i.sizes !== `${i.real[0]}x${i.real[1]}`) fail(`manifiesto: ${i.src} dice ${i.sizes} y mide ${i.real.join('x')}`)
  }
  for (const l of r.enlaces) if (!l.real) fail(`index.html: no carga ${l.href}`)
  writeFileSync(
    `${SALIDA}/iconos.md`,
    ['| Ícono | Declarado | Medido | Propósito |', '|---|---|---|---|', ...r.iconos.map((i) => `| \`${i.src}\` | ${i.sizes} | ${i.real.join('×')} | ${i.purpose} |`), '', '| Enlace en index.html | sizes | Medido |', '|---|---|---|', ...r.enlaces.map((l) => `| \`${l.rel}\` ${l.href} | ${l.sizes ?? '—'} | ${l.real.join('×')} |`)].join('\n') + '\n',
  )
  if (r.m.theme_color !== '#101D32' || r.m.background_color !== '#E6F4F7' || !r.m.description.startsWith(LEMA)) fail('manifiesto sin colores o lema')
  step(`manifiesto «${r.m.name}» servido con ${r.iconos.length} íconos que miden lo que declaran; ${r.enlaces.length} íconos enlazados en index.html cargan`)
  await p.close()
}

// 3. Pie: precios, preguntas frecuentes y módulos en las páginas públicas; la página de preguntas abre.
for (const tema of ['light', 'dark'])
  for (const ancho of [390, 1280]) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: 900 }, colorScheme: tema })
    const p = await ctx.newPage()
    for (const ruta of ['/', '/precios', '/modulo/academico', '/preguntas-frecuentes', '/terminos', '/aviso-privacidad', '/iniciar-sesion']) {
      await p.goto(`${BASE}#${ruta}`)
      const pie = p.locator('footer').filter({ has: p.locator('[data-pie-precios]') })
      await pie.waitFor()
      for (const s of ['[data-pie-precios]', '[data-pie-preguntas]', '[data-pie-modulo="academico"]', '[data-pie-modulo="alumnos"]', '[data-pie-modulo="asistencia"]', '[data-pie-modulo="administracion"]'])
        if (!(await pie.locator(s).isVisible())) fail(`${ruta} (${tema}, ${ancho}): falta ${s} en el pie`)
      const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      if (desborde > 0) fail(`${ruta} (${tema}, ${ancho}): desborde de ${desborde}px`)
    }
    await p.locator('[data-pie-preguntas]').click()
    await p.waitForURL(/#\/preguntas-frecuentes$/)
    await p.getByRole('heading', { level: 1, name: 'Preguntas frecuentes' }).waitFor()
    if (ancho === 390) await p.locator('footer').last().screenshot({ path: `${SALIDA}/pie-${tema}-390.png` })
    await p.goto(`${BASE}#/registro-escuela`)
    await p.locator('footer [data-pie-preguntas]').waitFor()
    await p.locator('footer [data-pie-modulo="academico"]').waitFor()
    await ctx.close()
  }
step('pie de inicio, precios, módulos, preguntas, legales e inicio de sesión con precios, preguntas frecuentes y los 4 módulos (claro/oscuro, 390/1280, sin desborde); el registro enlaza las preguntas')

// 4. La dirección propia /preguntas-frecuentes/ abre la pantalla de la app.
{
  const p = await navegador.newPage()
  await p.goto(`${BASE}preguntas-frecuentes/`)
  await p.waitForURL(/#\/preguntas-frecuentes$/)
  await p.getByRole('heading', { level: 1, name: 'Preguntas frecuentes' }).waitFor()
  if ((await p.title()) !== 'Preguntas frecuentes · EDUGRID') fail(`título en el navegador: ${await p.title()}`)
  const desc = await p.locator('meta[name="description"]').getAttribute('content')
  if (!desc.startsWith('Preguntas frecuentes sobre EDUGRID')) fail(`descripción en el navegador: ${desc}`)
  step('edugrid.mx/preguntas-frecuentes/ abre #/preguntas-frecuentes con su título y descripción')
}
await navegador.close()
console.log('\n' + md + '\n')
console.log('\nMensaje 73 en el navegador: todo en verde.')
