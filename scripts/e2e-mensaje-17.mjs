// Mensaje 17 (identidad institucional en la pantalla de acceso): textos de la demo y del login, en móvil y escritorio.
// Uso: npm run build:servidor && npm run servidor   y luego  node scripts/e2e-mensaje-17.mjs
//      (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m17'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }

const ENCABEZADO = [
  'Plataforma integral de control escolar',
  'Toda tu escuela. En una sola plataforma.',
  'Conectamos la gestión académica y administrativa para hacer más eficiente la vida escolar.',
  'Dirección, administración, docentes, estudiantes y familias conectados en un mismo entorno. Gestiona alumnos, grupos, calificaciones, asistencia, pagos, comunicación y seguimiento académico desde un solo lugar.',
  'Elige cómo quieres entrar a la demo del',
  'EDUGRID: La gestión escolar, en un solo lugar.',
]
const AVISO = 'Esta es una versión de demostración de EDUGRID. Explora sus funcionalidades con información y usuarios ficticios. No se requieren contraseñas.'
const ADMIN = 'Gestión institucional y control escolar: alumnos, docentes, grupos, inscripciones, pagos, reportes y configuración de la plataforma.'
const PERFILES = [['administrador', '#/admin'], ['docente', '#/docente'], ['familia', '#/familia'], ['alumno', '#/alumno']]

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const sinDesborde = async (page, donde) => {
  const d = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (d > 0) fail(`${donde}: la página se desborda ${d}px a lo ancho`)
}

for (const [nombre, viewport] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 900 }]]) {
  const p = await nuevaPagina(viewport)
  await p.goto(`${BASE}#/demo`)
  await p.getByRole('heading', { name: 'Toda tu escuela. En una sola plataforma.' }).waitFor()
  const texto = (await p.locator('.bg-navy').first().innerText()).replace(/\s+/g, ' ')
  let desde = 0
  for (const t of ENCABEZADO) {
    const i = texto.toLowerCase().indexOf(t.toLowerCase(), desde)
    if (i < 0) fail(`${nombre}: falta o está fuera de orden «${t}»\n${texto}`)
    desde = i + t.length
  }
  if (!texto.includes('PLATAFORMA INTEGRAL DE CONTROL ESCOLAR') && (await p.getByText('Plataforma integral de control escolar').evaluate((e) => getComputedStyle(e).textTransform)) !== 'uppercase') fail('El identificador no va en mayúsculas')
  const aviso = p.locator('main > div').first()
  await aviso.getByText('ENTORNO DEMO', { exact: true }).waitFor()
  await aviso.getByText(AVISO, { exact: true }).waitFor()
  await p.getByText(ADMIN, { exact: true }).waitFor()
  for (const [rol] of PERFILES) await p.getByRole('button', { name: `Ingresar como ${rol}.` }).waitFor()
  if (await p.getByText(/Entrar como|Una escuela\. Todos conectados|Esta es una demostración:/).count()) fail('Quedan textos anteriores en la demo')
  await sinDesborde(p, `Demo ${nombre}`)
  await p.screenshot({ path: `${SALIDA}/demo-${nombre}.png`, fullPage: true })
  step(`Demo (${nombre}): encabezado en orden, aviso «ENTORNO DEMO», textos de perfiles y botones nuevos, sin desbordes`)

  await p.goto(`${BASE}#/iniciar-sesion`)
  await p.getByText('Conectamos la gestión académica y administrativa para hacer más eficiente la vida escolar.', { exact: true }).waitFor()
  const pie = (await p.locator('main p').last().innerText()).replace(/\s+/g, ' ')
  if (pie !== 'Aviso de privacidad · EDUGRID: La gestión escolar, en un solo lugar.') fail(`Pie del login: «${pie}»`)
  await sinDesborde(p, `Login ${nombre}`)
  await p.screenshot({ path: `${SALIDA}/login-${nombre}.png`, fullPage: true })
  step(`Login (${nombre}): subtítulo y pie nuevos`)
}

// Idioma: con el interruptor ES/EN del acceso (Mensaje 23) la identidad sale traducida y al volver a ES queda idéntica
const en = await nuevaPagina({ width: 1280, height: 900 })
await en.goto(`${BASE}#/demo`)
await en.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' }).click()
await en.getByRole('heading', { name: 'Your whole school. On a single platform.' }).waitFor()
for (const t of ['We connect academic and administrative management to make school life more efficient.', 'EDUGRID: School management, all in one place.', 'DEMO ENVIRONMENT'])
  await en.getByText(t, { exact: true }).first().waitFor()
for (const [rol] of PERFILES) await en.getByRole('button', { name: `Sign in as ${({ administrador: 'administrator', docente: 'teacher', familia: 'family', alumno: 'student' })[rol]}.` }).waitFor()
await en.screenshot({ path: `${SALIDA}/demo-en.png`, fullPage: true })
await en.goto(`${BASE}#/iniciar-sesion`)
await en.getByText('We connect academic and administrative management to make school life more efficient.', { exact: true }).waitFor()
const pieEn = (await en.locator('main p').last().innerText()).replace(/\s+/g, ' ')
if (pieEn !== 'Privacy notice · EDUGRID: School management, all in one place.') fail(`Pie del login en EN: «${pieEn}»`)
await en.screenshot({ path: `${SALIDA}/login-en.png`, fullPage: true })
await en.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' }).click()
await en.getByText('Conectamos la gestión académica y administrativa para hacer más eficiente la vida escolar.', { exact: true }).waitFor()
await en.context().close()
step('EN: demo y login traducidos (título, descripción, eslogan, «DEMO ENVIRONMENT», botones); al volver a ES regresan los textos exactos')

// Regresión: los 4 perfiles de la demo entran igual (mismas cuentas demo por defecto)
const r = await nuevaPagina({ width: 1280, height: 900 })
await r.goto(`${BASE}#/demo`)
await r.getByRole('button', { name: 'Ingresar como administrador.' }).waitFor()
const opciones = await r.locator('select').evaluateAll((ss) => ss.map((s) => s.options.length))
if (opciones.length !== 4 || opciones.some((n) => n === 0)) fail('Algún selector de cuenta demo quedó vacío')
for (const [rol, ruta] of PERFILES) {
  const q = await nuevaPagina({ width: 1280, height: 900 })
  await q.goto(`${BASE}#/demo`)
  await q.getByRole('button', { name: `Ingresar como ${rol}.` }).click()
  await q.waitForURL((u) => u.hash === ruta)
  await q.context().close()
}
step(`Los 4 perfiles entran a la demo como antes (cuentas por selector: ${opciones.join(', ')})`)
const salud = await (await fetch(new URL('api/salud', BASE))).json()
console.log(`  /api/salud: migración ${salud.migracion}/${salud.migracionEsperada}`)

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 17: todo correcto.')
