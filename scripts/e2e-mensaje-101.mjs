// Mensaje 101 — sin accesos duplicados y con la suma total en Pagos de Familia. En la demo, vista completa y modo
// sencillo, claro y oscuro, a 390 y 1280 px, comprueba que:
//   (a) el inicio de docente y estudiante no repite, entre sus accesos, un destino de la barra de abajo; lo que no está
//       en la barra se queda, y todo lo retirado sigue en la barra y en el menú lateral;
//   (b) el encabezado de Familia no lleva Credencial QR ni Chat, que siguen en la barra (o el menú), y «Avisos sin leer» sigue;
//   (c) en Pagos de Familia la suma de «Por pagar» es la del desglose: con la semilla, con centavos y en cero;
//   (d) la tarjeta principal mide 208 px, nada se desborda y todo texto, ícono y etiqueta contrasta.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-101.mjs            (QA_CANAL=chrome usa el Chrome instalado)
// Datos: la demo pública, con personas ficticias. Las capturas quedan en qa-output/m101.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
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
const BASE = process.env.QA_URL ?? 'http://localhost:4186/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m101'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const semilla = JSON.parse(readFileSync(new URL('../src/data/seed.json', import.meta.url), 'utf8'))
delete semilla.muestraCampus

const ENTRAR = { docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
/** Accesos del inicio en cada vista. «todo» = modo sencillo con «Ver todo»: su barra solo tiene Inicio, Avisos y Más. */
const ACCESOS = {
  docente: { completa: ['/docente/calificaciones', '/docente/chat'], sencilla: ['/docente/asistencia', '/docente/tareas', '/docente/entradas'], todo: ['/docente/horario', '/docente/asistencia', '/docente/calificaciones', '/docente/chat'] },
  alumno: { completa: ['/alumno/calificaciones', '/alumno/qr'], sencilla: ['/alumno/tareas', '/alumno/horario', '/alumno/calificaciones', '/alumno/qr'], todo: ['/alumno/horario', '/alumno/tareas', '/alumno/calificaciones', '/alumno/qr'] },
}
/** Lo retirado: tiene que seguir en la barra (celular) y en el menú lateral (escritorio). */
const RETIRADO = {
  docente: { completa: ['/docente/horario', '/docente/asistencia'], sencilla: ['/avisos'] },
  alumno: { completa: ['/alumno/horario', '/alumno/tareas'], sencilla: ['/avisos'] },
  familia: { completa: ['/familia/qr', '/familia/chat'], sencilla: [] },
}

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const cuadros = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))))
async function abrir(role, ancho, tema, sencillo, datos) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript(([t, d]) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    if (d) localStorage.setItem('edugrid.demo.db.v1', d)
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, [tema, datos ? JSON.stringify(datos) : null])
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${role} ${ancho} ${tema}: error de la página: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  await page.locator('#contenido [data-tarjeta-principal]').waitFor()
  if (sencillo) {
    await ir(page, '/mas')
    await page.locator('[data-interruptor-sencillo] [role=switch]').click()
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
    await ir(page, `/${role}`)
    await page.locator('[data-inicio-sencillo]').waitFor()
  }
  await cuadros(page)
  return { ctx, page }
}
const ir = async (page, ruta) => {
  await page.evaluate((r) => (location.hash = r), ruta)
  await page.waitForFunction((r) => location.hash === `#${r}`, ruta)
  await page.waitForLoadState('networkidle')
  await page.locator('#contenido [data-tarjeta-principal]').waitFor()
  await cuadros(page)
}
const ligas = (page, sel) => page.locator(`${sel} a[href^="#/"]`).evaluateAll((l) => l.map((a) => a.getAttribute('href').slice(1)))
const igual = (a, b) => [...a].sort().join() === [...b].sort().join()

async function cuidar(page, et, foto) {
  const alto = await page.locator('#contenido [data-tarjeta-principal]').evaluate((e) => e.getBoundingClientRect().height)
  const debe = page.viewportSize().width < 640 ? 104 : 208
  if (Math.abs(alto - debe) > 0.05) falla(`${et}: la tarjeta principal mide ${alto} px y no ${debe}`)
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (sobra > 0) falla(`${et}: se desborda ${sobra} px a lo ancho`)
  for (const x of await medir(page)) falla(`${et}: contraste ${x.contraste}:1 en ${x.tipo} «${x.texto}» (${x.fg} sobre ${x.bg})`)
  await page.screenshot({ path: `${SALIDA}/${foto}.png`, fullPage: true })
}

/** Lo retirado sigue a la mano: en la barra (celular) o en el menú lateral (escritorio), con el mismo destino. */
async function siguen(page, et, ancho, role, vista) {
  const barra = await ligas(page, '[data-barra-inferior]')
  for (const r of RETIRADO[role][vista]) if (!barra.includes(r)) falla(`${et}: ${r} ya no está en la barra`)
  if (ancho >= 1024) {
    // En la vista completa los grupos del menú están plegados: se abre cada uno, y uno cierra al anterior.
    const hay = new Set(await ligas(page, 'aside'))
    const nombres = await page.locator('aside nav button[aria-expanded]').evaluateAll((l) => l.map((b) => b.textContent))
    for (const n of vista === 'completa' ? nombres : []) {
      const b = page.locator('aside nav button[aria-expanded]').filter({ hasText: n }).first()
      if ((await b.getAttribute('aria-expanded')) === 'false') await b.click()
      for (const r of await ligas(page, 'aside')) hay.add(r)
    }
    for (const r of RETIRADO[role][vista]) if (!hay.has(r)) falla(`${et}: ${r} no está en el menú lateral`)
  }
  return barra
}

async function inicio(role, ancho, tema, sencillo) {
  const vista = sencillo ? 'sencilla' : 'completa'
  const et = `${role} ${ancho} ${tema} ${vista}`
  const { ctx, page } = await abrir(role, ancho, tema, sencillo)
  const revisar = async (cual) => {
    const barra = await siguen(page, `${et} ${cual}`, ancho, role, vista)
    if (role === 'familia') {
      const enc = await ligas(page, '#contenido :is([data-tarjeta-principal], [data-accesos])')
      if (enc.length) falla(`${et} ${cual}: el encabezado lleva ${enc}`)
      if (cual !== 'sencilla' && !(await page.getByRole('region', { name: 'Avisos sin leer' }).count())) falla(`${et} ${cual}: falta «Avisos sin leer»`)
    } else {
      const hay = await ligas(page, cual === 'sencilla' ? '[data-esencial-boton]' : '[data-accesos-rapidos]')
      const enSencillo = cual === 'sencilla' ? hay.filter((r) => !r.startsWith('/grupos/')) : hay
      if (!igual(enSencillo, ACCESOS[role][cual])) falla(`${et} ${cual}: los accesos son ${hay}`)
      for (const r of hay) if (barra.includes(r)) falla(`${et} ${cual}: ${r} está en los accesos y en la barra`)
    }
    await cuidar(page, `${et} ${cual}`, `${role}-${ancho}-${tema}-${cual}`)
  }
  await revisar(vista)
  if (role === 'alumno' && !sencillo) {
    // Los datos de las tarjetas retiradas (siguiente clase y cuántas tareas faltan) siguen en el inicio.
    if (!/Siguiente clase: .+\d\d:\d\d – \d\d:\d\d|Primera clase del .+: .+\d\d:\d\d/.test((await page.locator('[data-siguiente-clase]').allInnerTexts()).join())) falla(`${et}: no dice la siguiente clase`)
    const dice = Number.parseInt(await page.locator('[data-tareas-pendientes]').innerText())
    await ir(page, '/alumno/tareas')
    // La pantalla carga aparte: se cuenta cuando ya es «Mis tareas» y no el inicio que se va.
    await page.locator('#contenido h1', { hasText: 'Mis tareas' }).waitFor()
    const hay = await page.locator('#contenido section').filter({ hasText: 'Por entregar' }).first().locator('ul').first().locator(':scope > li').count()
    if (dice !== hay) falla(`${et}: dice ${dice} tareas pendientes y hay ${hay}`)
  }
  if (sencillo) {
    await page.locator('[data-ver-todo-inicio]').click()
    await page.locator('[data-inicio-sencillo]').waitFor({ state: 'detached' })
    await cuadros(page)
    await revisar('todo')
  }
  await ctx.close()
  console.log(`✓ ${et}`)
}

/** Cargos de la semilla cambiados: con centavos que no suman exacto en binario, todo pagado, o una sola hija o hijo. */
const HIJOS = semilla.students.filter((s) => s.guardianIds.includes('tu0')).map((s) => s.id)
const CASOS = {
  semilla: null,
  centavos: (d) => {
    const base = d.charges.find((c) => HIJOS.includes(c.studentId))
    HIJOS.forEach((id, i) => d.charges.push({ ...base, id: `cg-m101-${i}`, studentId: id, amount: i ? 0.2 : 0.1, dueDate: '2027-01-10' }))
  },
  cero: (d) => (d.charges = d.charges.filter((c) => !HIJOS.includes(c.studentId))),
  una: (d) => d.students.forEach((s) => s.id === HIJOS[1] && (s.guardianIds = s.guardianIds.filter((g) => g !== 'tu0'))),
}
const centavos = (t) => Math.round(Number(t.replace(/[^\d.]/g, '')) * 100)
async function pagos(ancho, tema, sencillo, caso) {
  const et = `pagos ${ancho} ${tema} ${sencillo ? 'sencilla' : 'completa'} ${caso}`
  const datos = CASOS[caso] && structuredClone(semilla)
  CASOS[caso]?.(datos)
  const { ctx, page } = await abrir('familia', ancho, tema, sencillo, datos)
  await ir(page, '/familia/pagos')
  await page.locator('[data-por-pagar-de]').first().waitFor()
  const total = page.locator('[data-total-por-pagar]')
  const partes = await page.locator('[data-por-pagar-de]').allInnerTexts()
  if (caso === 'una') {
    if (partes.length !== 1 || (await total.count())) falla(`${et}: ${partes.length} en el desglose y ${await total.count()} sumas`)
  } else {
    const dice = await total.innerText()
    const suma = partes.reduce((n, p) => n + centavos(p), 0)
    if (partes.length !== HIJOS.length || centavos(dice) !== suma) falla(`${et}: la suma dice ${dice} y el desglose, ${partes}`)
    if (!/^\$[\d,]+\.\d\d$/.test(dice) || partes.some((p) => !/^\$[\d,]+\.\d\d$/.test(p))) falla(`${et}: el formato es ${dice} y ${partes}`)
    if ((caso === 'cero') !== (suma === 0)) falla(`${et}: el desglose suma ${suma} centavos`)
    const tarjeta = page.locator('section').filter({ has: total })
    if ((await tarjeta.locator('h2').innerText()) !== 'Por pagar') falla(`${et}: la suma no está en «Por pagar»`)
    if (caso === 'cero' && !(await tarjeta.innerText()).includes('No hay nada pendiente')) falla(`${et}: en cero no lo dice`)
    if (caso === 'semilla') console.log(`  ${et}: ${partes.join(' + ')} = ${dice}`)
  }
  await cuidar(page, et, et.replaceAll(' ', '-'))
  await ctx.close()
  console.log(`✓ ${et}`)
}

const t0 = Date.now()
const COMBOS = [390, 1280].flatMap((a) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [a, t, s])))
const tareas = COMBOS.flatMap(([a, t, s]) => [...Object.keys(ENTRAR).map((r) => [`${r} ${a} ${t} ${s}`, () => inicio(r, a, t, s)]), ...Object.keys(CASOS).map((c) => [`pagos ${a} ${t} ${s} ${c}`, () => pagos(a, t, s, c)])])
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t[1]().catch((e) => falla(`${t[0]}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`))
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 101: sin accesos duplicados y la suma de Pagos coincide con el desglose')
