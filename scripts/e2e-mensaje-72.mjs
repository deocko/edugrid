// Mensaje 72: plataforma y campus al siguiente nivel, en el navegador (la demo basta, sin servidor).
// Uso:
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-72.mjs
// Auditoría de contraste a 390 px (y 1280 px) en claro y oscuro, por superficie: inicio, precios, registro, demo
// (docente y estudiante de universidad) y campus (página pública y aula con sesión). Falla con cualquier texto,
// enlace o ícono por debajo de WCAG AA o con desborde horizontal. Evidencia en QA_SALIDA (por defecto qa-output/m72):
// contraste.json, contraste.md y capturas.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
// Con servidor (npm run build:servidor && npm run servidor) también se mide el formulario de registro completo, que la
// copia sin servidor (GitHub Pages) no muestra.
const SERVIDOR = process.env.QA_SERVIDOR ?? ''
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m72'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}

const DOCENTE_UNI = { role: 'docente', personId: 't17', name: 'Andrea Villanueva Rocha' }
const ALUMNA_UNI = { role: 'alumno', personId: 'al-uni-1', name: 'Daniela Fuentes Arriaga' }
// El campus de muestra de la demo es de 4° de primaria A (Mensaje 53): maestra Carmen y Regina.
const DOCENTE_CAMPUS = { role: 'docente', personId: 't14', name: 'Carmen' }
const ALUMNA_CAMPUS = { role: 'alumno', personId: 'al1', name: 'Regina Méndez Ortega' }

/** Superficies del Mensaje 72: [superficie, pantalla, sesión, campus prendido, espera]. */
const PANTALLAS = [
  ['Inicio', '/', null, false, '[data-inicio-precios]'],
  ['Precios', '/precios', null, false, '[data-precios-publicos]'],
  ['Registro', '/registro-escuela', null, false, 'h1'],
  ['Demo', '/demo', null, false, 'select'],
  ['Demo · docente de universidad', '/docente', DOCENTE_UNI, false, 'main'],
  ['Demo · docente de universidad', '/docente/horario', DOCENTE_UNI, false, 'text=Fundamentos de programación'],
  ['Demo · estudiante de universidad', '/alumno', ALUMNA_UNI, false, 'main'],
  ['Demo · estudiante de universidad', '/alumno/horario', ALUMNA_UNI, false, 'text=Fundamentos de programación'],
  ['Campus · página pública', '/modulo/campus', null, false, 'main'],
  ['Campus · aula (docente)', '/modulo/campus', DOCENTE_CAMPUS, true, '[data-curso]'],
  ['Campus · aula (estudiante)', '/modulo/campus', ALUMNA_CAMPUS, true, '[data-curso]'],
  ['Campus · curso (estudiante)', '/modulo/campus#curso', ALUMNA_CAMPUS, true, '[data-curso-detalle]'],
  ['Campus · estudiante de universidad', '/modulo/campus', ALUMNA_UNI, true, '[data-aula-virtual]'],
]

const navegador = await chromium.launch()
const resultados = []
const externas = new Set()
let v = 0
for (const tema of ['claro', 'oscuro']) {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
  const page = await ctx.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !u.protocol.startsWith('data')) externas.add(u.hostname)
  })
  await page.goto(`${BASE}#/demo`)
  for (const [superficie, ruta, sesion, campus, espera] of PANTALLAS) {
    await page.evaluate(
      ([s, c]) => {
        if (s) localStorage.setItem('edugrid.demo.sesion', s)
        else localStorage.removeItem('edugrid.demo.sesion')
        if (c) localStorage.setItem('edugrid.demo.campus', 'si')
        else localStorage.removeItem('edugrid.demo.campus')
      },
      [sesion ? JSON.stringify(sesion) : null, campus],
    )
    for (const ancho of [390, 1280]) {
      await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 900 })
      await page.goto(`${BASE}?v=${++v}#${ruta.replace('#curso', '')}`)
      if (ruta.endsWith('#curso')) {
        await page.locator('[data-curso="cur-demo-espanol"]').click()
      }
      await page.locator(espera).first().waitFor({ timeout: 15000 })
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(150)
      const malos = await medir(page)
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      // La tipografía de la marca está cargada (servida desde el propio sitio).
      const fuentes = await page.evaluate(async () => {
        await document.fonts.ready
        // Familias que la pantalla usa (Inter en el texto; Sora en los títulos) y si alguna de sus caras cargó.
        const usa = (f) => [...document.querySelectorAll('body, h1, h2, h3, p, a, button')].some((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim() === f)
        const cargo = (f) => [...document.fonts].some((x) => x.family.replace(/["']/g, '') === f && x.status === 'loaded')
        return { sora: !usa('Sora') || cargo('Sora'), inter: !usa('Inter') || cargo('Inter'), usadas: ['Inter', 'Sora'].filter(usa) }
      })
      const pantalla = ruta.replace('#curso', '/curso')
      resultados.push({ superficie, pantalla, tema, ancho, fallos: malos, desborde, fuentes })
      if (ancho === 390) await page.screenshot({ path: `${SALIDA}/${tema}-${pantalla.replace(/\//g, '_') || 'inicio'}-${sesion?.personId ?? 'publico'}.png`, fullPage: true })
    }
  }
  if (errores.length) fail(`${tema}: errores de JavaScript: ${errores.join(' | ')}`)
  await ctx.close()
  step(`${tema}: ${PANTALLAS.length} pantallas × 2 anchos medidas`)
}

if (SERVIDOR)
  for (const tema of ['claro', 'oscuro']) {
    const ctx = await navegador.newContext({ colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
    await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
    const page = await ctx.newPage()
    for (const ancho of [390, 1280]) {
      await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 900 })
      await page.goto(`${SERVIDOR}?v=${++v}#/registro-escuela`)
      await page.locator('[data-registro-producto]').waitFor()
      await page.waitForTimeout(150)
      const malos = await medir(page)
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      const fuentes = await page.evaluate(async () => {
        await document.fonts.ready
        // Familias que la pantalla usa (Inter en el texto; Sora en los títulos) y si alguna de sus caras cargó.
        const usa = (f) => [...document.querySelectorAll('body, h1, h2, h3, p, a, button')].some((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim() === f)
        const cargo = (f) => [...document.fonts].some((x) => x.family.replace(/["']/g, '') === f && x.status === 'loaded')
        return { sora: !usa('Sora') || cargo('Sora'), inter: !usa('Inter') || cargo('Inter'), usadas: ['Inter', 'Sora'].filter(usa) }
      })
      resultados.push({ superficie: 'Registro · formulario (servidor)', pantalla: '/registro-escuela', tema, ancho, fallos: malos, desborde, fuentes })
      if (ancho === 390) await page.screenshot({ path: `${SALIDA}/${tema}-registro-formulario.png`, fullPage: true })
    }
    await ctx.close()
    step(`${tema}: formulario de registro (servidor) medido`)
  }

// Contenido del Mensaje 72 visible en el navegador.
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } })
  const p = await ctx.newPage()
  await p.goto(`${BASE}#/precios`)
  await p.getByText('Para las primeras 5 escuelas: 50 % de descuento el primer año', { exact: false }).waitFor()
  await p.screenshot({ path: `${SALIDA}/precios-fundador-390.png` })
  step('Precios: «Para las primeras 5 escuelas: 50 % de descuento el primer año…»')
  await p.evaluate((s) => localStorage.setItem('edugrid.demo.sesion', s), JSON.stringify(DOCENTE_UNI))
  await p.goto(`${BASE}?v=docente#/docente/horario`)
  await p.getByText('Fundamentos de programación', { exact: false }).first().waitFor()
  await p.evaluate((s) => localStorage.setItem('edugrid.demo.sesion', s), JSON.stringify(ALUMNA_UNI))
  await p.goto(`${BASE}?v=alumna#/alumno/horario`)
  await p.getByText('Fundamentos de programación', { exact: false }).first().waitFor()
  step('Demo: la docente y la estudiante de universidad ven su horario de Ingeniería en Sistemas')
  await ctx.close()
}
// Carga bajo demanda: si el archivo de una pantalla ya no existe (se publicó una versión nueva con la app abierta),
// la página se recarga una sola vez y la pantalla abre; si sigue sin existir, no hay ciclo de recargas.
// Sin service worker en este contexto: si no, él atiende la petición y la prueba no puede simular el archivo perdido.
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const p = await ctx.newPage()
  await p.goto(`${BASE}#/demo`)
  await p.evaluate((s) => localStorage.setItem('edugrid.demo.sesion', s), JSON.stringify(DOCENTE_UNI))
  let fallas = 1
  await p.route(/\/assets\/TeacherHome-[^/]+\.js$/, (r) => (fallas-- > 0 ? r.abort() : r.continue()))
  let cargas = 0
  p.on('load', () => cargas++)
  await p.goto(`${BASE}?v=perezosa#/docente`)
  await p.getByText('Esto es lo que tienes para hoy.').waitFor()
  if (cargas !== 2) fail(`pantalla bajo demanda: se esperaba 1 recarga, hubo ${cargas - 1}`)
  await p.unroute(/\/assets\/TeacherHome-[^/]+\.js$/)
  await p.route(/\/assets\/TeacherHome-[^/]+\.js$/, (r) => r.abort())
  cargas = 0
  const errores = []
  p.on('pageerror', (e) => errores.push(e.message))
  await p.goto(`${BASE}?v=perezosa2#/docente`)
  await p.getByRole('alert').getByText('No pudimos abrir esta pantalla.', { exact: false }).waitFor()
  await p.getByRole('button', { name: 'Volver a cargar' }).waitFor()
  await p.locator('[data-abrir-menu]').waitFor()
  await p.waitForTimeout(2000)
  if (cargas > 2) fail(`pantalla bajo demanda: ${cargas} cargas, ciclo de recargas`)
  await p.screenshot({ path: `${SALIDA}/pantalla-no-cargo-390.png` })
  step(`pantalla bajo demanda: con su archivo perdido se recarga una vez y abre; si sigue perdido, sin ciclo (${cargas} cargas) y con aviso «Volver a cargar» dentro del marco`)
  await ctx.close()
}
await navegador.close()

// Evidencia por superficie.
const filas = new Map()
for (const r of resultados) {
  const k = `${r.superficie}|${r.pantalla}`
  const f = filas.get(k) ?? { superficie: r.superficie, pantalla: r.pantalla, medidas: 0, fallos: 0, desborde: 0, fuentes: true }
  f.medidas++
  f.fallos += r.fallos.length
  f.desborde = Math.max(f.desborde, r.desborde)
  f.fuentes &&= r.fuentes.sora && r.fuentes.inter
  filas.set(k, f)
}
const md = [
  '| Superficie | Pantalla | Claro y oscuro × 390/1280 px | Textos/íconos sin contraste AA | Desborde a lo ancho | Sora e Inter cargadas |',
  '|---|---|---|---|---|---|',
  ...[...filas.values()].map((f) => `| ${f.superficie} | \`#${f.pantalla}\` | ${f.medidas} mediciones | ${f.fallos} | ${f.desborde} px | ${f.fuentes ? 'sí' : 'no'} |`),
].join('\n')
writeFileSync(`${SALIDA}/contraste.json`, JSON.stringify(resultados, null, 1))
writeFileSync(`${SALIDA}/contraste.md`, md + '\n')
console.log('\n' + md + '\n')

const malos = resultados.filter((r) => r.fallos.length || r.desborde > 0)
for (const r of malos) {
  for (const m of r.fallos) console.log(`  ✗ ${r.tema}/${r.ancho} ${r.pantalla} «${m.texto}» (${m.tipo}) ${m.contraste}:1 < ${m.min} fg ${m.fg} bg ${m.bg}`)
  if (r.desborde > 0) console.log(`  ✗ ${r.tema}/${r.ancho} ${r.pantalla}: desborde de ${r.desborde}px`)
}
if (externas.size) fail(`La página pidió recursos externos: ${[...externas].join(', ')}`)
if (resultados.some((r) => !r.fuentes.sora || !r.fuentes.inter)) fail('Sora o Inter no cargaron')
if (malos.length) fail(`${malos.length} pantallas con textos sin contraste o desborde`)
step('Cero textos, enlaces o íconos sin contraste AA y sin desborde, en claro y oscuro; sin recursos externos; Sora e Inter servidas desde el sitio')
