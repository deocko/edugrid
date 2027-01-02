// Mensaje 88 — modo sencillo. En la demo, con cada perfil, a 390 px y en escritorio, claro y oscuro, comprueba que:
//   (a) se activa en las opciones del perfil, se recuerda al recargar, es de cada persona y se sale desde cualquier
//       pantalla sin perderla (ruta, filtros y lo escrito);
//   (b) el inicio tiene solo lo esencial, cada botón abre lo suyo y el atrás del navegador regresa al inicio;
//   (c) «Ver todo» no esconde nada: deja los mismos enlaces, botones y campos que la vista completa, y el menú también;
//   (d) en todas las pantallas del menú: lo que se toca mide al menos 56 px, el texto cumple 4.5:1, el foco se ve, nada
//       se desborda a lo ancho y la barra de abajo no cambia de color.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-88.mjs            (QA_CANAL=chrome usa el Chrome instalado)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
import { tocar } from './pila-pruebas.mjs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m88'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const OPCIONES = { admin: '/admin/ajustes', docente: '/mas', familia: '/mas', alumno: '/mas' }
/** Botón del inicio → título de la pantalla que abre y su ruta. Docente y estudiante abren Avisos desde la barra (Mensaje 101). */
const ESENCIAL = {
  admin: [['Escanear QR', 'Entradas y salidas', /^\/admin\/entradas$/], ['Alumnado', 'Alumnado', /^\/admin\/alumnos$/], ['Pagos', 'Pagos', /^\/pagos$/], ['Avisos', 'Avisos', /^\/avisos$/], ['Grupos', 'Grupos', /^\/admin\/escuela$/]],
  docente: [['Mis grupos', null, /^\/grupos\/./], ['Asistencia', 'Asistencia', /^\/docente\/asistencia$/], ['Tareas', 'Tareas', /^\/docente\/tareas$/], ['Escanear QR', 'Entradas y salidas', /^\/docente\/entradas$/]],
  familia: [['Credencial QR', 'Credencial QR', /^\/familia\/qr$/], ['Pagos', 'Pagos', /^\/familia\/pagos$/], ['Avisos', 'Avisos', /^\/avisos$/]], // Calificaciones y asistencia: en la tarjeta de cada hija o hijo (e2e-mensaje-91).
  alumno: [['Mis tareas', 'Mis tareas', /^\/alumno\/tareas$/], ['Mis clases', 'Mis clases', /^\/alumno\/horario$/], ['Calificaciones', 'Calificaciones', /^\/alumno\/calificaciones$/], ['Mi credencial QR', 'Mi credencial QR', /^\/alumno\/qr$/]],
}
const BARRA = { claro: 'rgb(16, 29, 50)', oscuro: 'rgb(249, 251, 253)' } // en contraste con el tema (Mensaje 97)
const FONDO = { claro: 'rgb(230, 244, 247)', oscuro: 'rgb(10, 19, 34)' }

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const NORMAL = (s) => s.replace(/\s+/g, ' ').trim()
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))
async function lista(page) {
  await page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
  await page.waitForFunction(() => [...document.querySelectorAll('#contenido h1')].some((h) => h.getClientRects().length) || ([...document.querySelectorAll('#contenido p')].some((p) => p.textContent.length > 20) && !document.querySelector('#contenido [role=status] .eg-spin')))
  await page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
}
const ir = async (page, ruta) => {
  // La pantalla anterior se queda a la vista mientras baja la nueva: se marca, y se espera a que ya no esté.
  await page.evaluate((r) => {
    if (location.hash.slice(1).split('?')[0] !== r.split('?')[0]) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior])'), ruta)
  await lista(page)
}

/** Lo que se ve y se toca en la app: mide menos de 56 px, se desborda, o la barra cambió. */
const revisar = () => {
  const out = []
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[aria-hidden="true"], .sr-only, dialog:not([open])')
  }
  const nombre = (e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  // Una liga dentro de una frase mide lo que su renglón (excepción de WCAG 2.5.8).
  const enTexto = (a) => getComputedStyle(a).display === 'inline' && [...a.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
  for (const e of document.querySelectorAll('[data-marco] :is(a[href], button, select, summary, textarea, input:not([type=hidden]))')) {
    if (!visible(e) || enTexto(e)) continue
    const caja = e.matches('.enlace-tarjeta') ? e.closest('.tarjeta-tocable') : e.matches('input[type=checkbox], input[type=radio], input[type=file], [role=switch]') ? (e.closest('label') ?? e.parentElement) : e
    const r = caja.getBoundingClientRect()
    if (r.height < 55.5) out.push(`mide ${Math.round(r.height)} px de alto: «${nombre(e)}»`)
    // Los días del calendario se reparten el ancho de la pantalla entre siete.
    // El interruptor se toca también alrededor de su dibujo (::after).
    const ancho = e.matches('[role=switch]') ? parseFloat(getComputedStyle(e, '::after').width) : r.width
    if (ancho < 55.5 && !e.closest('[role=grid], table, .grid-cols-7')) out.push(`mide ${Math.round(ancho)} px de ancho: «${nombre(e)}»`)
    if (!nombre(e) && !(e.labels?.length || e.getAttribute('aria-labelledby') || e.title)) out.push(`sin nombre para el lector de pantalla: ${e.outerHTML.slice(0, 80)}`)
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`se desborda a lo ancho (${document.documentElement.scrollWidth} px)`)
  if (![...document.querySelectorAll('[data-salir-sencillo]')].some((e) => e.getClientRects().length)) out.push('no tiene «Salir del modo sencillo»')
  return [...new Set(out)]
}
/** Lo que ofrece la pantalla: enlaces, botones, pestañas y campos (sin lo propio del modo sencillo). */
const ofrece = () => {
  const main = document.querySelector('#contenido')
  return [...main.querySelectorAll('a[href], button, select, input, textarea')]
    .filter((e) => e.offsetParent !== null && !e.closest('[data-ver-todo], [data-salir-sencillo]'))
    .map((e) => `${e.tagName} ${e.getAttribute('href') ?? ''} ${(e.getAttribute('aria-label') ?? (e.matches('select, input, textarea') ? (e.labels?.[0]?.textContent ?? '') : e.textContent)).replace(/\s+/g, ' ').trim()}`)
    .sort()
}

async function abrir(role, ancho, tema) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${role} ${ancho} ${tema}: error de la página: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  await lista(page)
  return { ctx, page }
}

async function recorrido(role, ancho, tema) {
  const et = `${role} ${ancho} ${tema}`
  const { ctx, page } = await abrir(role, ancho, tema)
  const foto = (n, fullPage = false) => page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${n}.png`, fullPage })
  const sencillo = () => page.evaluate(() => document.documentElement.classList.contains('modo-sencillo'))
  const cuidar = async (donde) => {
    for (const m of await page.evaluate(revisar)) falla(`${et}: ${donde}: ${m}`)
    for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et}: ${donde}: contraste ${x.contraste}:1 «${x.texto}» (${x.fg} sobre ${x.bg})`)
    if (ancho < 1024) {
      const b = await page.evaluate(() => getComputedStyle(document.querySelector('[data-barra-inferior] ul')).backgroundColor)
      if (b !== BARRA[tema]) falla(`${et}: ${donde}: la barra de abajo cambió a ${b}`)
    }
    if ((await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) !== FONDO[tema]) falla(`${et}: ${donde}: cambió el fondo`)
  }
  try {
    const inicio = await rutaDe(page)
    // Vista completa, para comparar después.
    const completas = new Map()
    const menu = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-menu-cajon] nav a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))])
    const rutas = [...new Set([...menu, OPCIONES[role], '/perfil', '/notificaciones'])]
    for (const r of rutas) {
      await ir(page, r)
      completas.set(r, await page.evaluate(ofrece))
    }

    // (a) Activar en las opciones.
    await ir(page, OPCIONES[role])
    const interruptor = page.locator('[data-interruptor-sencillo]').getByRole('switch', { name: 'Modo sencillo' })
    if (!/Menos botones, solo lo esencial/.test(await page.locator('[data-interruptor-sencillo]').innerText())) falla(`${et}: falta la línea que explica el modo`)
    await interruptor.click()
    if (!(await sencillo())) falla(`${et}: el interruptor no activa el modo sencillo`)
    if ((await rutaDe(page)) !== OPCIONES[role]) falla(`${et}: activar cambió de pantalla`)
    await foto('opciones')
    await page.reload()
    await lista(page)
    if (!(await sencillo()) || (await interruptor.getAttribute('aria-checked')) !== 'true') falla(`${et}: no se recuerda al recargar`)

    // (b) Inicio: solo lo esencial.
    await ir(page, inicio)
    await page.locator('[data-inicio-sencillo]').waitFor()
    const botones = page.locator('[data-esencial-boton]')
    const nombres = (await botones.evaluateAll((ls) => ls.map((l) => [...l.querySelectorAll('span:not(.sr-only)')].map((s) => s.firstChild?.nodeType === 3 ? s.firstChild.textContent.trim() : '').find((x) => x && !/^\d+$/.test(x)))))
    const esperado = ESENCIAL[role].map((e) => e[0])
    if (JSON.stringify([...new Set(nombres)]) !== JSON.stringify(esperado)) falla(`${et}: el inicio muestra ${nombres.join(', ')}`)
    await cuidar('inicio')
    await foto('inicio')
    await page.keyboard.press('Tab')
    await botones.first().locator('a, button').focus()
    const foco = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle + getComputedStyle(document.activeElement).outlineWidth)
    if (foco !== 'solid3px') falla(`${et}: el foco no se ve en los botones (${foco})`)
    for (const [i, [nombre, titulo, destino]] of ESENCIAL[role].entries()) {
      await tocar(page, page.locator('[data-esencial-boton]').nth(nombres.indexOf(nombre)).locator('a, button'))
      if (await page.locator('dialog[open]').count()) {
        await cuidar(`${nombre} (lista)`)
        await page.locator('dialog[open] a').first().click()
      }
      await page.waitForFunction((r) => location.hash !== `#${r}`, inicio)
      await lista(page)
      if (!destino.test(await rutaDe(page))) falla(`${et}: «${nombre}» abre ${await rutaDe(page)}`)
      const h1 = NORMAL(await page.locator('#contenido h1').first().innerText())
      if (titulo && h1 !== titulo) falla(`${et}: «${nombre}» abre «${h1}»`)
      await cuidar(nombre)
      await foto(`${i + 1}-${nombre.toLowerCase().replaceAll(' ', '-')}`)
      if ((await page.locator('#contenido [data-acciones] > :visible').count()) > 1) falla(`${et}: «${nombre}» tiene más de una acción principal`)
      await page.goBack()
      await page.waitForFunction((r) => location.hash === `#${r}`, inicio)
      if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape')
      await page.locator('[data-inicio-sencillo]').waitFor()
    }

    // (c) y (d): todas las pantallas del menú, y con «Ver todo» lo mismo que la vista completa.
    for (const r of rutas) {
      await ir(page, r)
      await cuidar(r)
      const boton = page.locator('#contenido :is([data-ver-todo], [data-ver-todo-inicio]):visible')
      if (await boton.count()) {
        await boton.click()
        await lista(page)
        await cuidar(`${r} (ver todo)`)
      }
      const ahora = await page.evaluate(ofrece)
      const faltan = completas.get(r).filter((x) => !ahora.includes(x))
      if (faltan.length) falla(`${et}: ${r}: «Ver todo» no muestra ${faltan.slice(0, 4).join(' | ')}${faltan.length > 4 ? ` y ${faltan.length - 4} más` : ''}`)
    }
    const donde = ancho < 1024 ? '[data-menu-cajon]' : 'aside'
    await ir(page, inicio)
    if (ancho < 1024) await page.locator('[data-abrir-menu]').click()
    await cuidar('menú')
    await foto('menu')
    await page.locator(`${donde} [data-menu-ver-todo]`).click()
    const enMenu = await page.locator(`${donde} [data-menu-agrupado] a[href^="#/"]`).evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
    for (const r of menu) if (!enMenu.includes(r)) falla(`${et}: el menú completo no muestra ${r}`)
    await cuidar('menú completo')
    if (ancho < 1024) await page.keyboard.press('Escape')

    // (a) Salir desde una pantalla con algo escrito: nada se pierde.
    const [ruta, campo] = { admin: ['/admin/alumnos', '#contenido input[type=search]'], docente: ['/docente/asistencia', '#contenido select'], familia: ['/perfil', '#contenido input[type=email]'], alumno: ['/perfil', '#contenido input[type=email]'] }[role]
    await ir(page, ruta)
    const c = page.locator(campo).first()
    if (role === 'docente') await c.selectOption({ index: (await c.locator('option').count()) - 1 })
    else await c.fill('mar')
    const [antes, valor] = [await rutaDe(page), await c.inputValue()]
    await page.locator('[data-salir-sencillo]:visible').click()
    await lista(page)
    if (await sencillo()) falla(`${et}: «Salir del modo sencillo» no lo apaga`)
    if ((await rutaDe(page)) !== antes || (await c.inputValue()) !== valor) falla(`${et}: salir perdió la pantalla o lo escrito`)
    if (!(await page.evaluate(() => document.activeElement?.id === 'contenido'))) falla(`${et}: al salir se pierde el foco`)
    if (await page.locator('[data-salir-sencillo]').count()) falla(`${et}: la salida sigue a la vista`)
    await page.reload()
    await lista(page)
    if (await sencillo()) falla(`${et}: apagado no se recuerda`)
    await ir(page, OPCIONES[role])
    const final = await page.evaluate(ofrece)
    if (JSON.stringify(final) !== JSON.stringify(completas.get(OPCIONES[role]))) falla(`${et}: al salir, las opciones no quedan como antes: ${final.length} de ${completas.get(OPCIONES[role]).length}`)
    console.log(`✓ ${et}: ${rutas.length} pantallas`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} ${String(e.stack).match(/e2e-mensaje-88\.mjs:\d+/g)?.slice(0, 2).join(' ') ?? ''} en ${await rutaDe(page).catch(() => '?')}`)
    await foto('falla').catch(() => undefined)
  }
  await ctx.close()
}

/** La elección es de cada persona: otra que entra en el mismo dispositivo ve la vista completa. También a 360 px y en inglés. */
async function porPersona() {
  const { ctx, page } = await abrir('familia', 360, 'claro')
  await ir(page, '/perfil')
  await page.locator('[data-interruptor-sencillo]').getByRole('switch').click()
  await ir(page, '/familia')
  for (const m of await page.evaluate(revisar)) falla(`familia 360: ${m}`)
  // La tabla más ancha: se desplaza dentro de su tarjeta, sin ensanchar la página.
  await tocar(page, page.locator('[data-tarjeta-hijo] h2 button').first())
  for (const m of await page.evaluate(revisar)) falla(`familia 360 tarjeta desplegada: ${m}`)
  await tocar(page, page.locator('[data-info-academica]').first())
  await page.locator('#contenido table').first().waitFor()
  for (const m of await page.evaluate(revisar)) falla(`familia 360 calificaciones: ${m}`)
  await ir(page, '/familia')
  await page.locator('[data-abrir-menu]').click()
  const idioma = page.locator('[data-menu-cajon]').getByRole('switch', { name: /English|Español/ })
  await idioma.click()
  await page.keyboard.press('Escape')
  await page.locator('[data-inicio-sencillo]').waitFor()
  for (const m of (await page.evaluate(revisar))) falla(`familia 360 inglés: ${m}`)
  if (!/Exit simple mode/.test(await page.locator('[data-salir-sencillo]:visible').innerText())) falla('en inglés no dice «Exit simple mode»')
  await page.locator('[data-abrir-menu]').click()
  await idioma.click()
  await page.locator('[data-salir-menu]').click()
  await page.evaluate(() => (location.hash = '/demo'))
  await page.getByRole('button', { name: ENTRAR.alumno }).click()
  await lista(page)
  if (await page.evaluate(() => document.documentElement.classList.contains('modo-sencillo'))) falla('el modo sencillo de una persona se le aplica a otra')
  await ctx.close()
  console.log('✓ por persona, 360 px e inglés')
}

const t0 = Date.now()
const COMBOS = [[390, 'claro'], [390, 'oscuro'], [1280, 'claro'], [1280, 'oscuro']]
const tareas = [porPersona, ...COMBOS.flatMap(([ancho, tema]) => Object.keys(ENTRAR).map((role) => () => recorrido(role, ancho, tema)))]
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(String(e.message).split('\n')[0]))
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 88: modo sencillo en los cuatro perfiles')
