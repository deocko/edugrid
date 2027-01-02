// Títulos de las secciones de tarjetas. En la demo, con los cuatro perfiles, claro y oscuro, vista completa y modo sencillo,
// en las cuatro vistas de tarjetas, comprueba que:
//   (a) todo grupo de tarjetas lleva arriba un título visible, sin cortar y con contraste ≥4.5:1, a 360, 390, 768 y 1280 px;
//   (b) en «Configuración» y «Más» las tarjetas van por tema, no se pierde ninguna y cada tema aparece una vez;
//   (c) el lector de pantalla anuncia cada sección con ese título, y en inglés también se traduce.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:titulos
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const BASE = process.env.QA_URL ?? 'http://localhost:4186/edugrid/'
const SALIDA = 'qa-output/titulos'
mkdirSync(SALIDA, { recursive: true })
const ENTRAR = { admin: 'administración', docente: 'docente', familia: 'familia', alumno: 'estudiante' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/avisos', '/admin/aulas', '/admin/escuela', '/admin/calendario', '/pagos'],
  docente: ['/docente', '/mas', '/avisos'],
  familia: ['/familia', '/mas', '/avisos', '/familia/pagos', '/familia/calendario', '/familia/qr'],
  alumno: ['/alumno', '/mas', '/avisos'],
}
const HUB = {
  admin: ['Mi cuenta', 'Comunidad escolar', 'Organización académica', 'Finanzas', 'Control de acceso', 'Administración del sistema'],
  docente: ['Mi cuenta', 'Mi jornada', 'Gestión académica', 'Comunicación'],
  familia: ['Mi cuenta', 'Comunicación y agenda', 'Finanzas familiares'],
  alumno: ['Mi cuenta', 'Mi escuela'],
}
/** Cuántas tarjetas hay en «Configuración» o «Más» de la demo. */
const TARJETAS = { admin: 22, docente: 11, familia: 7, alumno: 7 }
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let revisados = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))

/** Corre en el navegador: los grupos de tarjetas a la vista que no tienen un título visible justo arriba. */
const revisar = () => {
  const malos = []
  const seVe = (e) => e.getClientRects().length > 0
  if (document.documentElement.scrollWidth > innerWidth + 1) malos.push(`se desborda a ${document.documentElement.scrollWidth} px`)
  const titulos = [...document.querySelectorAll('#contenido [data-titulo-seccion]')].filter(seVe)
  for (const t of titulos) {
    const r = t.getBoundingClientRect()
    if (t.tagName !== 'H2' || !t.textContent.trim()) malos.push('un título vacío o que no es encabezado')
    if (r.left < 0 || r.right > innerWidth + 1 || t.scrollWidth > t.clientWidth + 1) malos.push(`«${t.textContent}» se corta`)
  }
  const grupos = [...document.querySelectorAll('#contenido :is([data-seccion-tarjetas], [data-tira], [data-pila], [data-grupo-tarjetas])')].filter(seVe)
  for (const g of grupos) {
    const arriba = g.getBoundingClientRect().top
    const t = titulos.filter((x) => g.contains(x) || x.getBoundingClientRect().bottom <= arriba + 1).at(-1)
    if (!t) malos.push(`un grupo sin título (${g.textContent.slice(0, 40)})`)
  }
  for (const s of document.querySelectorAll('#contenido [data-seccion-tarjetas]')) {
    const t = document.getElementById(s.getAttribute('aria-labelledby') ?? '')
    if (!t || !s.contains(t)) malos.push('una sección que el lector de pantalla no nombra')
  }
  return { malos: [...new Set(malos)], titulos: titulos.map((t) => t.textContent), grupos: grupos.length, tarjetas: new Set([...document.querySelectorAll('#contenido :is([data-pieza-pila], [data-grupo-tarjetas] > li)')].filter(seVe)).size }
}

async function perfil(rol, tema, sencillo) {
  const et0 = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript((t) => {
    if (!localStorage.getItem('edugrid.idioma')) localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => falla(`${et0}: ${e.message}`))
  const ir = async (ruta) => {
    if ((await page.evaluate(() => location.hash.slice(1))) !== ruta) {
      await page.evaluate((r) => {
        document.querySelector('#contenido').dataset.anterior = ''
        location.hash = r
      }, ruta)
      await page.waitForFunction(() => !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'))
    }
    await cuadros(page)
  }
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${ENTRAR[rol]}.` }).click()
  await page.waitForSelector('#contenido h1')
  if (sencillo) {
    await ir(RUTAS[rol][1])
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  for (const vista of ['normales', 'encimadas', 'deslizables', 'mixta']) {
    await page.evaluate((v) => {
      const k = 'edugrid.demo.db.v1'
      const db = JSON.parse(localStorage.getItem(k))
      db.meta.appearance = { ...db.meta.appearance, vistaTarjetas: v }
      localStorage.setItem(k, JSON.stringify(db))
    }, vista)
    await page.reload()
    await page.waitForSelector('#contenido h1')
    for (const ruta of RUTAS[rol]) {
      const et = `${et0} ${vista} ${ruta}`
      await ir(ruta)
      for (const ancho of [360, 768, 1280, 390]) {
        await page.setViewportSize({ width: ancho, height: 844 })
        await cuadros(page)
        const r = await page.evaluate(revisar)
        revisados += r.grupos
        for (const m of r.malos) falla(`${et} ${ancho} px: ${m}`)
        if (ruta !== RUTAS[rol][1]) continue
        const esperados = sencillo ? HUB[rol].slice(0, 1) : HUB[rol]
        if (r.titulos.join() !== esperados.join()) falla(`${et} ${ancho} px: los títulos son ${r.titulos} y no ${esperados}`)
        if (r.tarjetas !== (sencillo ? 3 : TARJETAS[rol])) falla(`${et} ${ancho} px: hay ${r.tarjetas} tarjetas`)
      }
      for (const x of (await medir(page, { estricto: '[data-titulo-seccion]' })).filter((v) => v.tipo === 'texto' || v.min === 4.5)) falla(`${et}: «${x.texto}» da ${x.contraste}:1`)
      if (tema === 'claro' && !sencillo) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(/[ /]+/g, '-')}.png`, fullPage: true })
    }
  }
  // (c) En inglés no queda ningún título en español.
  const enEspanol = new Map()
  for (const ruta of RUTAS[rol]) {
    await ir(ruta)
    enEspanol.set(ruta, (await page.evaluate(revisar)).titulos)
  }
  await page.evaluate(() => localStorage.setItem('edugrid.idioma', 'en'))
  await page.reload()
  await page.waitForSelector('#contenido h1')
  for (const ruta of RUTAS[rol]) {
    await ir(ruta)
    await page.waitForFunction((es) => ![...document.querySelectorAll('#contenido [data-titulo-seccion]')].some((e) => es.includes(e.textContent)), enEspanol.get(ruta), { timeout: 4000 }).catch(() => falla(`${et0} ${ruta}: un título sigue en español en inglés`))
  }
  await ctx.close()
  console.log(`✓ ${et0}`)
}

const roles = process.env.QA_ROL ? [process.env.QA_ROL] : Object.keys(ENTRAR)
const tareas = roles.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((x) => () => perfil(r, t, x))))
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(e.stack))
  }),
)
await browser.close()
if (fallas.size) {
  console.error(`\n${fallas.size} fallas en los títulos de las secciones`)
  process.exit(1)
}
console.log(`\nTítulos de las secciones: ${revisados} grupos de tarjetas revisados, todos con su título.`)
