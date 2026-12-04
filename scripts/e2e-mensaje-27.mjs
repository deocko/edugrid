// Mensaje 27: el idioma ES/EN elegido en el acceso se mantiene dentro del panel (el marco: barra lateral,
// encabezado, barra inferior del celular, pie y componentes comunes) y se cambia con su interruptor en el encabezado.
// Uso: npx vite build && npx vite preview --port 4173   y luego  node scripts/e2e-mensaje-27.mjs
//      (QA_URL=<url> para otra dirección, por ejemplo la vista previa del PR; QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m27'
mkdirSync(SALIDA, { recursive: true })
const fail = (m) => {
  console.error(`✗ ${m}`)
  process.exit(1)
}
const step = (m) => console.log(`✓ ${m}`)
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Menú lateral por perfil, en el orden de sus grupos (Mensaje 32: menú agrupado; las secciones son las mismas).
const MENU = {
  admin: {
    es: ['Inicio', 'Alumnado', 'Familias', 'Docentes', 'Ciclos y grupos', 'Clases', 'Aulas', 'Calificaciones', 'Avisos', 'Calendario', 'Pagos', 'Facturación', 'Entradas y salidas', 'Configuración', 'Roles y permisos', 'Bitácora'],
    en: ['Home', 'Students', 'Families', 'Teachers', 'School years and groups', 'Classes', 'Classrooms', 'Grades', 'Announcements', 'Calendar', 'Payments', 'Invoicing', 'Check-in and out', 'Settings', 'Roles and permissions', 'Activity log'],
  },
  docente: {
    es: ['Inicio', 'Horario', 'Asistencia', 'Escanear QR', 'Calificaciones', 'Tareas', 'Chat', 'Avisos', 'Novedades'],
    en: ['Home', 'Schedule', 'Attendance', 'Scan QR', 'Grades', 'Homework', 'Chat', 'Announcements', 'Updates'],
  },
  familia: {
    es: ['Mis hijas e hijos', 'Credencial QR', 'Chat', 'Avisos', 'Calendario', 'Pagos', 'Mis tarjetas'],
    en: ['My children', 'QR ID card', 'Chat', 'Announcements', 'Calendar', 'Payments', 'My cards'],
  },
  alumno: {
    es: ['Inicio', 'Horario', 'Tareas', 'Calificaciones', 'Avisos', 'Mi credencial QR', 'Pagos'],
    en: ['Home', 'Schedule', 'Homework', 'Grades', 'Announcements', 'My QR ID card', 'Payments'],
  },
}
// Barra inferior del celular (nombre accesible de cada botón, sin el contador de avisos). Mensaje 32: accesos rápidos por perfil.
const BARRA = {
  admin: { es: ['Inicio', 'Alumnado', 'Pagos', 'Avisos', 'Configuración'], en: ['Home', 'Students', 'Payments', 'News', 'Settings'] },
  familia: { es: ['Hijas e hijos', 'QR', 'Chat', 'Pagos', 'Más'], en: ['My children', 'QR', 'Chat', 'Payments', 'More'] },
}
const PERFIL = { admin: ['Administración', 'Administrator'], docente: ['Docente', 'Teacher'], familia: ['Familia', 'Family'], alumno: ['Estudiante', 'Student'] }
const INICIO = { admin: /#\/admin$/, docente: /#\/docente$/, familia: /#\/familia$/, alumno: /#\/alumno$/ }

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const switchAcceso = (p) => p.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' })
const switchPanel = (p) => p.locator('header.sticky').getByRole('switch', { name: 'English' })
/** Entra a la demo con el perfil dado, en el idioma que tenga el acceso. */
const entrar = async (p, rol) => {
  await p.getByRole('button', { name: new RegExp(`^(Ingresar como|Sign in as) (${PERFIL[rol].join('|')})\\.$`, 'i') }).click()
  await p.waitForURL(INICIO[rol])
  await p.locator('header.sticky').waitFor()
}
// Mensaje 32: todas las opciones del menú agrupado (también las de grupos cerrados), en orden.
const menuLateral = (p) => p.locator('aside nav [data-menu-agrupado] a > span.min-w-0').evaluateAll((ss) => ss.map((s) => s.textContent.trim()))
const barra = (p) =>
  p.locator('body > div > div > nav, nav.fixed').last().locator('a').evaluateAll((as) =>
    as.map((a) => {
      // Nombre accesible: el texto que no está oculto para lectores (aria-hidden), sin el contador.
      const t = [...a.querySelectorAll('span')].filter((s) => !s.closest('[aria-hidden="true"]') && !s.children.length).map((s) => s.textContent).join('')
      return t.replace(/,\s*\d+.*$/, '').replace(/^\d+/, '').trim()
    }),
  )
/** Texto que se ve en la pestaña activa (sin los nombres apilados invisibles ni los que solo oye el lector). */
const visible = (loc) =>
  loc.evaluate((a) => {
    const out = []
    const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT)
    while (w.nextNode()) {
      const el = w.currentNode.parentElement
      const r = el.getBoundingClientRect()
      if (el.closest('.invisible') || r.width <= 1 || r.height <= 1 || getComputedStyle(el).display === 'none') continue
      out.push(w.currentNode.textContent)
    }
    return out.join('').trim()
  })
const sinDesborde = async (p, donde) => {
  const w = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  if (w[0] > w[1]) fail(`${donde}: la página se desborda a lo ancho (${w[0]} > ${w[1]})`)
}

// (1) EN en el acceso → entrar como dirección: todo el marco en inglés, con el interruptor en el encabezado
const a = await nuevaPagina()
await a.goto(`${BASE}#/demo`)
await switchAcceso(a).click()
await a.getByRole('button', { name: 'Sign in as administrator.' }).waitFor()
await entrar(a, 'admin')
if ((await switchPanel(a).getAttribute('aria-checked')) !== 'true') fail('El interruptor del encabezado no está en EN')
if (!igual(await menuLateral(a), MENU.admin.en)) fail(`Menú de dirección en EN: ${await menuLateral(a)}`)
await a.getByRole('link', { name: 'Skip to content' }).waitFor({ state: 'attached' })
await a.locator('aside').getByText('Edit my profile').waitFor()
await a.locator('aside').getByRole('link', { name: 'Privacy notice' }).waitFor()
await a.locator('aside').getByText('· Demo with fictitious data.').waitFor()
await a.locator('aside').getByText('School management, all in one place.').waitFor()
await a.locator('header.sticky').getByRole('link', { name: 'Notifications' }).waitFor()
await a.locator('header.sticky').getByRole('switch', { name: 'Dark mode' }).waitFor()
await a.locator('header.sticky').getByRole('button', { name: 'Leave the demo account' }).getByText('Sign out').waitFor()
await a.locator('header.sticky').getByText('DEMO MODE').waitFor()
await a.locator('[data-franja-demo]').getByText(/^DEMO · .+ · Fictitious data, not real people$/).waitFor()
await a.locator('footer').getByText(/Sample data \(DEMO\), not real people\./).waitFor()
// El puesto de la dirección es dato de la escuela: no se traduce.
const puesto = await a.locator('[data-rol-lateral]').innerText()
if (/administration|administrator/i.test(puesto)) fail(`El puesto de la escuela se tradujo: ${puesto}`)
// Los nombres de módulo son marca y el contenido sigue en español (este mensaje solo cubre el marco).
if ((await a.locator('[data-modulo]').innerText()) !== 'EDUGRID Admin') fail('El nombre del módulo cambió')
await a.screenshot({ path: `${SALIDA}/01-admin-en-escritorio.png` })
// Hub de configuración
await a.goto(`${BASE}#/admin/ajustes`)
await a.getByRole('heading', { name: 'Settings' }).waitFor()
await a.getByText('Everything the school office manages, all in one place.').waitFor()
for (const t of ['Branding', 'Collections', 'Bank details', 'Backup and storage', 'Privacy']) await a.locator('main').getByRole('link', { name: new RegExp(`^${t}`) }).first().waitFor()
await a.screenshot({ path: `${SALIDA}/02-configuracion-en.png` })
step('(1) EN en el acceso se mantiene al entrar: barra lateral, encabezado (con el interruptor ES/EN), franja demo, pie y hub de configuración en inglés; el puesto y el módulo no se traducen')

// (2) Cambiar a ES dentro del panel: vuelve de inmediato, persiste al recargar y también en el acceso
await a.goto(`${BASE}#/admin`)
await switchPanel(a).click()
if (!igual(await menuLateral(a), MENU.admin.es)) fail(`Menú tras cambiar a ES: ${await menuLateral(a)}`)
await a.locator('header.sticky').getByRole('link', { name: 'Notificaciones' }).waitFor()
await a.locator('header.sticky').getByRole('switch', { name: 'Modo oscuro' }).waitFor()
if ((await a.evaluate(() => localStorage.getItem('edugrid.idioma'))) !== 'es') fail('No se guardó edugrid.idioma=es')
await a.reload()
await a.locator('header.sticky').waitFor()
if (!igual(await menuLateral(a), MENU.admin.es)) fail('Tras recargar el menú no quedó en ES')
if ((await switchPanel(a).getAttribute('aria-checked')) !== 'false') fail('Tras recargar el interruptor no quedó en ES')
await a.locator('header.sticky').getByRole('button', { name: 'Salir de la cuenta demo' }).click()
await a.waitForURL((u) => !/#\/admin/.test(u.href))
await a.getByText('Qué gusto verte de nuevo').waitFor()
if ((await switchAcceso(a).getAttribute('aria-checked')) !== 'false') fail('El acceso no quedó en español tras cambiar dentro del panel')
step('(2) ES dentro del panel: el marco vuelve a español de inmediato, persiste tras recargar y el acceso también queda en español')

// (3) Español idéntico al de siempre en todo el marco (dirección, escritorio)
const e = await nuevaPagina()
await e.goto(`${BASE}#/demo`)
await entrar(e, 'admin')
if (!igual(await menuLateral(e), MENU.admin.es)) fail(`Menú ES: ${await menuLateral(e)}`)
await e.getByRole('link', { name: 'Saltar al contenido' }).waitFor({ state: 'attached' })
await e.locator('aside').getByText('Editar mi perfil').waitFor()
await e.locator('aside').getByText('La gestión escolar, en un solo lugar.').waitFor()
await e.locator('aside').getByText('· Demo con datos ficticios.').waitFor()
await e.locator('header.sticky').getByText('MODO DEMO').waitFor()
await e.locator('header.sticky').getByRole('button', { name: 'Salir de la cuenta demo' }).getByText('Salir').waitFor()
await e.locator('[data-franja-demo]').getByText(/^DEMO · .+ · Datos ficticios, no son de personas reales$/).waitFor()
await e.locator('footer').getByText(/Datos de ejemplo \(DEMO\), no corresponden a personas reales\./).waitFor()
await e.goto(`${BASE}#/admin/ajustes`)
await e.getByRole('heading', { name: 'Configuración' }).waitFor()
await e.getByText('Todo lo que administra la dirección, en un solo lugar.').waitFor()
for (const t of ['Marca', 'Cobro', 'Datos bancarios', 'Respaldo y almacenamiento', 'Privacidad']) await e.locator('main').getByRole('link', { name: new RegExp(`^${t}`) }).first().waitFor()
await e.screenshot({ path: `${SALIDA}/03-admin-es-escritorio.png` })
step('(3) el marco en español es idéntico al de siempre (menú, encabezado, franja, pie y hub)')

// (4) Celular: barra inferior, pie y «Configuración» en celular angosto, en los dos idiomas
for (const ancho of [390, 360]) {
  const m = await nuevaPagina({ width: ancho, height: 844 })
  await m.goto(`${BASE}#/demo`)
  await entrar(m, 'admin')
  if (!igual(await barra(m), BARRA.admin.es)) fail(`Barra ES ${ancho}: ${await barra(m)}`)
  await m.locator('main').getByText('Datos de ejemplo (DEMO).').waitFor()
  await switchPanel(m).click()
  if (!igual(await barra(m), BARRA.admin.en)) fail(`Barra EN ${ancho}: ${await barra(m)}`)
  await m.locator('main').getByText('Sample data (DEMO).').waitFor()
  await m.locator('main').getByRole('link', { name: 'Privacy notice' }).waitFor()
  await sinDesborde(m, `Encabezado a ${ancho}px`)
  await m.screenshot({ path: `${SALIDA}/04-admin-en-${ancho}.png` })
  // «Configuración» activa: en EN se ve «Settings» (también en angosto); en ES, «Ajustes» solo en angosto.
  await m.goto(`${BASE}#/admin/ajustes`)
  const activo = m.locator('nav.fixed a[aria-current="page"]')
  const vistoEn = await visible(activo)
  if (vistoEn !== 'Settings') fail(`Pestaña activa EN a ${ancho}px: «${vistoEn}»`)
  await m.screenshot({ path: `${SALIDA}/05-settings-en-${ancho}.png` })
  await switchPanel(m).click()
  const vistoEs = await visible(activo)
  if (vistoEs !== (ancho < 400 ? 'Ajustes' : 'Configuración')) fail(`Pestaña activa ES a ${ancho}px: «${vistoEs}»`)
  await sinDesborde(m, `Configuración a ${ancho}px`)
}
step('(4) celular: la barra inferior y el pie cambian de idioma; «Configuración» se ve «Settings» en inglés y «Ajustes» en español solo en angosto')

// (5) Familia en celular y escritorio, docente y alumno: menú en inglés y etiqueta del perfil traducida
const f = await nuevaPagina({ width: 390, height: 844 })
await f.goto(`${BASE}#/demo`)
await switchAcceso(f).click()
await entrar(f, 'familia')
if (!igual(await barra(f), BARRA.familia.en)) fail(`Barra de familia EN: ${await barra(f)}`)
if ((await visible(f.locator('nav.fixed a[aria-current="page"]'))) !== 'My children') fail('La pestaña activa de familia no dice «My children»')
await f.screenshot({ path: `${SALIDA}/06-familia-en-390.png` })
await f.goto(`${BASE}#/mas`)
await f.getByRole('heading', { name: 'More options' }).waitFor()
await f.getByText('Everything that doesn’t fit in the bottom bar, all in one place.').waitFor()
await f.locator('main').getByRole('link', { name: /^My cards/ }).waitFor()
await f.screenshot({ path: `${SALIDA}/07-familia-mas-en-390.png` })
await f.setViewportSize({ width: 1280, height: 900 })
await f.goto(`${BASE}#/familia`)
await f.locator('aside nav').waitFor()
if (!igual(await menuLateral(f), MENU.familia.en)) fail(`Menú de familia EN: ${await menuLateral(f)}`)
if ((await f.locator('[data-rol-lateral]').innerText()) !== 'Family') fail('La etiqueta del perfil de familia no está en inglés')
if ((await f.locator('[data-rol-encabezado]').innerText()) !== 'Family') fail('La etiqueta del perfil en el encabezado no está en inglés')
await switchPanel(f).click()
if (!igual(await menuLateral(f), MENU.familia.es)) fail(`Menú de familia ES: ${await menuLateral(f)}`)
if ((await f.locator('[data-rol-lateral]').innerText()) !== 'Familia') fail('La etiqueta del perfil no volvió a «Familia»')
for (const rol of ['docente', 'alumno']) {
  const p = await nuevaPagina()
  await p.goto(`${BASE}#/demo`)
  await switchAcceso(p).click()
  await entrar(p, rol)
  if (!igual(await menuLateral(p), MENU[rol].en)) fail(`Menú de ${rol} EN: ${await menuLateral(p)}`)
  if ((await p.locator('[data-rol-lateral]').innerText()) !== PERFIL[rol][1]) fail(`Etiqueta del perfil ${rol} en EN`)
  await switchPanel(p).click()
  if (!igual(await menuLateral(p), MENU[rol].es)) fail(`Menú de ${rol} ES: ${await menuLateral(p)}`)
  if ((await p.locator('[data-rol-lateral]').innerText()) !== PERFIL[rol][0]) fail(`Etiqueta del perfil ${rol} en ES`)
}
step('(5) familia, docente y alumno: menú, barra, «Más» y etiqueta del perfil en inglés, y de vuelta en español')

// (6) EN dentro del panel → el acceso queda en inglés; los textos legales siguen con el cuerpo en español
await f.locator('header.sticky').getByRole('switch', { name: 'English' }).click()
await f.locator('header.sticky').getByRole('button', { name: 'Leave the demo account' }).click()
await f.getByText('Welcome back').waitFor()
if ((await switchAcceso(f).getAttribute('aria-checked')) !== 'true') fail('El acceso no quedó en inglés tras cambiar dentro del panel')
await f.goto(`${BASE}#/terminos`)
await f.getByRole('link', { name: 'Back to home' }).waitFor()
await f.getByText('The legal text is available in Spanish only for now.').waitFor()
await f.locator('[data-documento-legal]').getByText('Quiénes somos y aceptación').waitFor()
step('(6) EN elegido dentro del panel se mantiene en el acceso; /terminos sigue con su cromo en inglés y el cuerpo en español')

// (7) Componentes comunes: «Ver lista» de las tarjetas de datos y «Cerrar» de las ventanas (en Pagos)
const c = await nuevaPagina()
await c.goto(`${BASE}#/demo`)
await entrar(c, 'admin')
await c.goto(`${BASE}#/pagos`)
const verEs = await c.locator('main').getByText('Ver lista', { exact: true }).count()
if (!verEs) fail('Pagos no muestra «Ver lista»')
await switchPanel(c).click()
const verEn = await c.locator('main').getByText('View list', { exact: true }).count()
if (verEn !== verEs || (await c.locator('main').getByText('Ver lista', { exact: true }).count())) fail(`«Ver lista»: ${verEs} en ES y ${verEn} en EN`)
await c.locator('main').getByText('View list', { exact: true }).first().click()
await c.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
await switchPanel(c).click()
await c.locator('main').getByText('Ver lista', { exact: true }).first().click()
await c.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
step(`(7) componentes comunes: ${verEs} «Ver lista» → «View list» y el botón «Cerrar» → «Close» de la ventana, y de vuelta`)

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 27: todo correcto.')
