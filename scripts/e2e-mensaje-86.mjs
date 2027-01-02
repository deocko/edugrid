// Mensaje 86 — toda tarjeta lleva a donde dice y se puede volver. Recorre la app de cada perfil en la demo (con el
// campus de muestra prendido), a 390 px y en escritorio, claro y oscuro:
//   (a) en cada pantalla: nada parece tocable sin serlo (mano o efecto al pasar fuera de un enlace o botón), todo lo que
//       se toca mide al menos 44 px y tiene nombre, el texto cumple 4.5:1 y no hay desbordes a lo ancho;
//   (b) cada enlace de la pantalla abre algo que el perfil sí puede ver (nunca «No encontramos…», sin acceso ni en blanco);
//   (c) las tarjetas de tareas, avisos, grupos, pagos, alumnado y cursos abren justo eso (el título está en la tarjeta) y
//       el atrás del navegador y el teclado regresan al mismo punto;
//   (d) filtros, pestañas y ventanas: se conservan al volver, y «atrás» con una ventana abierta solo la cierra.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-86.mjs            (QA_CANAL=chrome usa el Chrome instalado)
// Datos: la demo pública, con personas ficticias.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
import { alFrente, tocar } from './pila-pruebas.mjs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m86'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const inventario = {}

/** Cuántas pantallas del mismo tipo se abren (el resto usa la misma plantilla). */
const POR_PLANTILLA = 2
const FIJOS = new Set(['alta', 'vista', 'registrar', 'facturar', 'consentimiento', 'nivel'])
/** «/avisos/av12» → «/avisos/*»; conserva los parámetros que cambian la pantalla. */
const plantilla = (ruta) => {
  const [camino, q = ''] = ruta.split('?')
  const partes = camino.replace(/^(\/(?:avisos|grupos|alumnos|familia\/hijo|pagos\/estado|pagos\/recibo|alumno\/tareas|docente\/tareas|admin\/calendario\/tarea|modulo\/campus\/curso))\/[^/]+/, '$1/*').replace(/\/tarea\/[^/]+$/, '/tarea/*')
  const params = [...new URLSearchParams(q)].map(([k, v]) => (FIJOS.has(k) ? `${k}=${v}` : k)).join('&')
  return params ? `${partes}?${params}` : partes
}
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))

async function lista(page) {
  await page.waitForFunction(() => document.querySelector('#contenido h1, #contenido [data-pantalla-lista], [data-no-encontrada] h1') || [...document.querySelectorAll('#contenido p')].some((p) => /No encontramos|No tienes/.test(p.textContent)), null, { timeout: 8000 })
  await page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
}

/** Revisión de una pantalla ya abierta (corre en el navegador). */
const revisar = () => {
  const main = document.querySelector('#contenido')
  const out = []
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[aria-hidden="true"], .sr-only, dialog:not([open])')
  }
  const TOCABLE = 'a[href], button, label, input, select, textarea, summary, [role=option], [role=switch], [role=tab]'
  const nombre = (e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 70)
  for (const e of main.querySelectorAll('*')) {
    // Mensaje 118: una tarjeta de atrás se toca para traerla al frente.
    if (e.closest(TOCABLE) || e.closest('[data-detras]') || !visible(e)) continue
    if (getComputedStyle(e).cursor === 'pointer') out.push(`parece tocable y no hace nada: «${nombre(e)}»`)
    if (/(^|\s)hover:/.test(String(e.className?.baseVal ?? e.className)) && !e.querySelector(TOCABLE)) out.push(`cambia al pasar y no hace nada: «${nombre(e)}»`)
  }
  // Una liga dentro de una frase mide lo que su renglón (excepción de WCAG 2.5.8).
  const enTexto = (a) => getComputedStyle(a).display === 'inline' && [...a.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
  for (const e of main.querySelectorAll('a[href], button, select, [role=tab], [role=switch], input:not([type=hidden])')) {
    if (!visible(e)) continue
    const caja = e.matches('.enlace-tarjeta') ? e.closest('.tarjeta-tocable') : e.matches('input[type=checkbox], input[type=radio], [role=switch]') ? (e.closest('label') ?? e.parentElement) : e
    const alto = caja.getBoundingClientRect().height
    if (alto < 43.5 && !enTexto(e)) out.push(`mide ${Math.round(alto)} px de alto: «${nombre(e)}»`)
    if (!nombre(e) && !(e.labels?.length || e.getAttribute('aria-labelledby') || e.title)) out.push(`sin nombre para el lector de pantalla: ${e.outerHTML.slice(0, 80)}`)
  }
  if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(`se desborda a lo ancho (${document.documentElement.scrollWidth} px)`)
  const texto = main.innerText
  if (/No tienes acceso|No encontramos (esta|este)/.test(texto) || document.querySelector('[data-no-encontrada], [data-sin-campus], [data-campus-cerrado]')) out.push('CALLEJÓN: ' + texto.replace(/\s+/g, ' ').slice(0, 90))
  if (texto.trim().length < 20) out.push('CALLEJÓN: en blanco')
  const enlaces = [...document.querySelectorAll('#contenido a[href^="#/"]')].filter(visible).map((a) => ({ to: a.getAttribute('href').slice(1), texto: nombre(a), tarjeta: a.hasAttribute('data-tarjeta') }))
  return { avisos: [...new Set(out)], enlaces, titulo: main.querySelector('h1')?.textContent ?? '' }
}

async function sesion(role, ancho, tema) {
  const alto = ancho < 1024 ? 844 : 900
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block', ...(ancho < 1024 ? { hasTouch: true } : {}) })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    // Sin transiciones: el contraste se mide con el color final.
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  const et = `${role} ${ancho} ${tema}`
  page.on('pageerror', (e) => falla(`${et}: error de la página: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  // Mensaje 89: el campus se activa en «Más»/«Configuración».
  const inicio = await page.waitForFunction(() => /^#\/(admin|docente|familia|alumno)$/.test(location.hash) && location.hash).then((h) => h.jsonValue())
  await page.evaluate((r) => (location.hash = r), role === 'admin' ? '/admin/ajustes' : '/mas')
  await page.locator('[data-interruptor-campus-demo]').getByRole('switch').click()
  await page.locator('[data-interruptor-campus-demo="activado"]').waitFor()
  await page.evaluate((r) => (location.hash = r), inicio)
  await page.waitForFunction((r) => location.hash === r && !document.querySelector('[data-interruptor-campus-demo]'), inicio)
  await lista(page)
  return { ctx, page, et, role }
}
const ir = async (page, ruta) => {
  const antes = await rutaDe(page)
  if (antes !== ruta) {
    // La marca evita revisar la pantalla anterior, o el «Cargando…» de una que aún se descarga.
    await page.evaluate((r) => {
      const main = document.querySelector('#contenido')
      if (main) main.dataset.anterior = ''
      location.hash = r
    }, ruta)
    await page.waitForFunction((r) => location.hash === `#${r}` || !location.hash.includes(r.split('?')[0]), ruta)
    if (antes.split('?')[0] !== ruta.split('?')[0]) await page.waitForFunction(() => document.querySelector('#contenido:not([data-anterior]), [data-no-encontrada]'))
  }
  await lista(page)
  // Mensaje 92: las tarjetas de hijas e hijos empiezan cerradas; se despliegan para recorrer lo que traen.
  // Mensaje 119: en una tarjeta de atrás, la primera activación la trae al frente y la segunda la despliega.
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-tarjeta-hijo] button[aria-expanded="false"]')
    b?.click()
    return !b
  })
}

/** (a) y (b): abre cada pantalla a la que lleva algún enlace del perfil, empezando por el inicio y el menú. */
async function recorrer({ page, et, role }) {
  const cola = [{ to: await rutaDe(page), desde: 'inicio de sesión' }]
  const menu = await page.evaluate(() => [...document.querySelectorAll('aside a[href^="#/"], [data-menu-cajon] a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))
  cola.push(...menu.filter((to) => to !== '/').map((to) => ({ to, desde: 'menú' })))
  const cuenta = new Map()
  const vistas = new Set()
  const tarjetas = (inventario[role] ??= new Map())
  for (let i = 0; i < cola.length; i++) {
    const { to, desde } = cola[i]
    const p = plantilla(to)
    if (vistas.has(to) || (cuenta.get(p) ?? 0) >= POR_PLANTILLA || /^\/(contratar|terminos|precios|plataforma|aviso-privacidad|acuerdo|licencia)?$/.test(to)) continue
    vistas.add(to)
    cuenta.set(p, (cuenta.get(p) ?? 0) + 1)
    try {
      await ir(page, to)
    } catch (e) {
      falla(`${et}: ${to} (desde ${desde}) no abre: ${String(e.message).split('\n')[0]}`)
      continue
    }
    const r = await page.evaluate(revisar)
    for (const m of (await medir(page)).filter((x) => x.tipo === 'texto')) r.avisos.push(`contraste ${m.contraste}:1 en ${m.tipo} «${m.texto}» (${m.fg} sobre ${m.bg})`)
    for (const a of r.avisos) falla(`${et}: ${p}: ${a}${a.startsWith('CALLEJÓN') ? ` (desde ${desde})` : ''}`)
    for (const l of r.enlaces) {
      const k = `${p} → ${plantilla(l.to)}`
      if (!tarjetas.has(k)) tarjetas.set(k, l.texto)
      cola.push({ to: l.to, desde: `${p}, «${l.texto}»` })
    }
    if (await page.locator('dialog[open]').count()) {
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => !document.querySelector('dialog[open]'))
      await page.waitForTimeout(50)
    }
  }
  console.log(`✓ ${et}: ${vistas.size} pantallas de ${cuenta.size} tipos`)
}

const NORMAL = (s) => s.replace(/\s+/g, ' ').trim()
/** (c): toca la tarjeta, comprueba el destino y regresa con el atrás del navegador al mismo punto, con ratón y con teclado. */
async function abrirYVolver({ page, et }, origen, selector, destino, { titulo = true } = {}) {
  await ir(page, origen)
  const tarjeta = page.locator(`#contenido ${selector}`).first()
  await tarjeta.waitFor()
  await alFrente(page, tarjeta)
  const formas = ['atrás', 'teclado']
  for (const forma of formas) {
    await tarjeta.scrollIntoViewIfNeeded()
    await page.evaluate((s) => document.querySelector(`#contenido ${s}`).scrollIntoView({ block: 'center' }), selector)
    await page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
    const antes = await page.evaluate(() => scrollY)
    const ruta = await rutaDe(page)
    const texto = await tarjeta.evaluate((a) => (a.closest('.tarjeta-tocable') ?? a).innerText)
    // Una marca en el marco actual: cada pantalla crea el suyo, y así no se lee el título de la que se va.
    await page.evaluate(() => (document.querySelector('#contenido').dataset.anterior = ''))
    if (forma === 'teclado') {
      await tarjeta.focus()
      await page.keyboard.press('Enter')
    } else await tarjeta.click()
    await page.waitForFunction((r) => location.hash !== `#${r}` && (location.hash.slice(1).split('?')[0] === r.split('?')[0] || !!document.querySelector('#contenido:not([data-anterior])')), ruta)
    await lista(page)
    const llego = await rutaDe(page)
    if (!destino.test(llego)) falla(`${et}: ${origen} ${selector} abre ${llego}`)
    const h1 = NORMAL(await page.locator('#contenido h1').first().innerText())
    if (titulo && !NORMAL(texto).includes(h1)) falla(`${et}: ${origen}: la tarjeta «${NORMAL(texto).slice(0, 60)}» abre «${h1}»`)
    if ((await page.evaluate(() => scrollY)) > 2) falla(`${et}: ${llego} no empieza arriba`)
    if (await page.locator('[data-volver]').count()) falla(`${et}: ${llego} tiene «Volver» (Mensaje 106)`)
    await page.goBack()
    await page.waitForFunction((r) => location.hash === `#${r}`, ruta).catch(async () => falla(`${et}: «${forma}» desde ${llego} no regresa a ${ruta} sino a ${await rutaDe(page)}`))
    await lista(page)
    await page.waitForFunction((y) => Math.abs(scrollY - y) <= 4, antes, { timeout: 4000 }).catch(async () => falla(`${et}: ${ruta} no conserva la posición con «${forma}» (${antes} → ${await page.evaluate(() => scrollY)})`))
    if (forma === 'teclado' && !(await tarjeta.evaluate((a) => a === document.activeElement))) falla(`${et}: ${ruta}: el foco no regresa a la tarjeta`)
  }
}

const TARJETAS = {
  admin: [
    ['/admin', '[data-tarjeta^="/avisos/"]', /^\/avisos\/./],
    ['/admin', '[data-tarjeta^="/alumnos/"]', /^\/alumnos\/./],
    ['/admin', '[data-tarjeta^="/admin/alumnos?nivel"]', /^\/admin\/alumnos\?nivel=/, { titulo: false }],
    ['/admin/escuela', '[data-tarjeta^="/grupos/"]', /^\/grupos\/./],
    ['/pagos?vista=recibidos', '[data-tarjeta^="/pagos/"]', /^\/pagos\/(recibo|estado)\/./, { titulo: false }],
    ['/modulo/campus', '[data-curso]', /^\/modulo\/campus\/curso\/./],
  ],
  docente: [
    ['/docente', '[data-tarjeta*="/tarea"]', /\/tareas?\/./],
    ['/docente', '[data-tarjeta^="/avisos/"]', /^\/avisos\/./],
    ['/docente', '[data-tarjeta^="/grupos/"]', /^\/grupos\/./],
    ['/docente/tareas', '[data-tarjeta*="/tarea"]', /\/tareas?\/./],
    ['/modulo/campus', '[data-curso]', /^\/modulo\/campus\/curso\/./],
  ],
  familia: [
    ['/familia', '[data-tarjeta^="/avisos/"]', /^\/avisos\/./],
    ['/familia', '[data-tarjeta^="/familia/calendario?fecha"]', /^\/familia\/calendario\?fecha=/, { titulo: false }],
    ['/familia', '[data-tarjeta="asistencia"]', /vista=asistencia/, { titulo: false }],
    ['/avisos', '[data-tarjeta^="/avisos/"]', /^\/avisos\/./],
    ['/familia/pagos', 'a[href^="#/pagos/estado/"]', /^\/pagos\/estado\/./, { titulo: false }],
    ['/modulo/campus', '[data-curso]', /^\/modulo\/campus\/curso\/./],
  ],
  alumno: [
    ['/alumno', '[data-tarjeta*="/tarea"]', /\/tareas?\/./],
    ['/alumno', '[data-tarjeta^="/avisos/"]', /^\/avisos\/./],
    ['/alumno/tareas', '[data-tarjeta*="/tarea"]', /\/tareas?\/./],
    ['/modulo/campus', '[data-curso]', /^\/modulo\/campus\/curso\/./],
  ],
}

/** El caso que reportó la escuela: entrar al campus, abrir el curso, tocar la tarea, y regresar paso a paso. */
async function tareaDelCampus(s) {
  const { page, et, role } = s
  await ir(page, '/modulo/campus')
  await tocar(page, page.locator('[data-curso]').first())
  await page.waitForFunction(() => location.hash.includes('/curso/'))
  await lista(page)
  const curso = await rutaDe(page)
  await abrirYVolver(s, curso, '[data-tarjeta*="/tarea/"]', /^\/modulo\/campus\/curso\/[^/]+\/tarea\/./)
  await page.locator('#contenido [data-tarjeta*="/tarea/"]').first().click()
  await page.locator('[data-tarea-detalle]').waitFor()
  if (role === 'docente' || role === 'admin') await page.locator('[data-lista-entregas]').waitFor()
  await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-tarea.png`, fullPage: true })
  await page.goBack()
  await page.goBack()
  await page.locator('[data-aula-virtual]').waitFor()
}

/** (d) Filtros, pestañas, ventanas y ligas directas. */
async function contexto(s) {
  const { page, et, role } = s
  if (role === 'admin') {
    await ir(page, '/admin/alumnos')
    await page.locator('#contenido').getByLabel('Buscar', { exact: true }).fill('a')
    await page.getByLabel('Nivel').selectOption({ index: 1 })
    const [n, nivel] = [await page.locator('#contenido tbody tr').count(), await page.getByLabel('Nivel').inputValue()]
    await page.locator('#contenido tbody a').nth(3).click()
    await page.waitForFunction(() => location.hash.startsWith('#/alumnos/'))
    await lista(page)
    await page.goBack()
    await lista(page)
    if ((await page.locator('#contenido').getByLabel('Buscar', { exact: true }).inputValue()) !== 'a' || (await page.getByLabel('Nivel').inputValue()) !== nivel || (await page.locator('#contenido tbody tr').count()) !== n) falla(`${et}: Alumnado no conserva los filtros al volver`)
    // Una ventana abierta: «atrás» solo la cierra.
    await page.getByRole('button', { name: 'Inscribir alumna o alumno' }).click()
    await page.locator('dialog[open]').waitFor()
    await page.goBack()
    await page.waitForFunction(() => !document.querySelector('dialog[open]')).catch(() => falla(`${et}: «atrás» no cierra la ventana`))
    if (!(await rutaDe(page)).startsWith('/admin/alumnos')) falla(`${et}: «atrás» con una ventana abierta salió de la pantalla`)
    // El indicador con lista: se abre, se entra a un renglón y al volver la lista sigue abierta.
    await ir(page, '/pagos')
    await page.getByRole('button', { name: /Estudiantes con atraso/ }).click()
    await page.locator('dialog[open] a').first().click()
    await page.waitForFunction(() => location.hash.startsWith('#/pagos/estado/'))
    await page.goBack()
    await page.locator('dialog[open]').waitFor().catch(() => falla(`${et}: al volver no sigue abierta la lista del indicador`))
    await page.keyboard.press('Escape')
  }
  if (role === 'familia') {
    await ir(page, '/familia')
    const abiertas = await page.locator('[data-tarjeta-hijo] button[aria-expanded="true"]').count()
    await tocar(page, page.getByRole('link', { name: /% Asistencia de / }).first())
    await page.waitForFunction(() => location.hash.includes('vista=asistencia'))
    await lista(page)
    await page.getByRole('tab', { name: 'Tareas' }).click()
    await page.locator('#contenido [data-tarjeta*="/tarea/"]').first().click()
    await page.locator('[data-tarea-detalle]').waitFor()
    await page.goBack()
    await lista(page)
    if ((await page.getByRole('tab', { name: 'Tareas' }).getAttribute('aria-selected')) !== 'true') falla(`${et}: la ficha no conserva la pestaña al volver`)
    await page.goBack()
    await lista(page)
    if ((await page.locator('[data-tarjeta-hijo] button[aria-expanded="true"]').count()) !== abiertas || !abiertas) falla(`${et}: el inicio no conserva las tarjetas desplegadas`)
  }
  if (role === 'alumno') {
    // Menú deslizable (celular): «atrás» lo cierra y no cambia de pantalla.
    if (page.viewportSize().width < 1024) {
      await ir(page, '/alumno/horario')
      await page.locator('[data-abrir-menu]').click()
      await page.locator('[data-menu-cajon][open]').waitFor()
      await page.goBack()
      await page.waitForFunction(() => !document.querySelector('[data-menu-cajon][open]')).catch(() => falla(`${et}: «atrás» no cierra el menú`))
      if ((await rutaDe(page)) !== '/alumno/horario') falla(`${et}: «atrás» con el menú abierto salió de la pantalla`)
    }
    // Abierta por una liga, sin pantalla anterior: el menú lleva a su sección.
    await ir(page, '/alumno/tareas')
    const liga = await page.locator('#contenido [data-tarjeta*="/tarea"]').first().getAttribute('data-tarjeta')
    const otra = await s.ctx.newPage()
    await otra.goto(`${BASE}#${liga}`)
    await lista(otra)
    await otra.locator('a[href="#/alumno/tareas"]:visible').first().click()
    await otra.waitForFunction(() => location.hash === '#/alumno/tareas').catch(() => falla(`${et}: el menú no lleva a la sección de una tarea abierta por su liga`))
    await lista(otra)
    await otra.close()
  }
  if (role === 'docente') {
    // Buscador: el aviso abre ese aviso.
    await ir(page, '/docente')
    const titulo = await page.locator('#contenido [data-tarjeta^="/avisos/"] p').first().innerText()
    if (page.viewportSize().width < 768) await page.locator('[data-buscador-lupa]').click()
    await page.locator('input[role=combobox]:visible').fill(titulo)
    await page.locator('[data-resultado="avisos"]:visible').first().click()
    await page.locator('[data-aviso-detalle]').waitFor()
    if (NORMAL(await page.locator('#contenido h1').innerText()) !== NORMAL(titulo)) falla(`${et}: el buscador abre otro aviso`)
  }
}

const t0 = Date.now()
const COMBOS = [[390, 'claro'], [390, 'oscuro'], [1280, 'claro'], [1280, 'oscuro']]
const tareas = COMBOS.flatMap(([ancho, tema]) => Object.keys(ENTRAR).map((role) => ({ ancho, tema, role })))
async function trabajador() {
  for (let t = tareas.shift(); t; t = tareas.shift()) {
    const s = await sesion(t.role, t.ancho, t.tema)
    try {
      await s.page.screenshot({ path: `${SALIDA}/${s.et.replaceAll(' ', '-')}-inicio.png`, fullPage: true })
      await tareaDelCampus(s)
      for (const [origen, sel, destino, op] of TARJETAS[t.role]) await abrirYVolver(s, origen, sel, destino, op)
      await contexto(s)
      console.log(`✓ ${s.et}: destino y regreso`)
      await recorrer(s)
    } catch (e) {
      falla(`${s.et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} ${String(e.stack).match(/e2e-mensaje-86\.mjs:\d+/g)?.slice(0, 2).join(' ') ?? ''} en ${await rutaDe(s.page).catch(() => '?')}`)
    }
    await s.ctx.close()
  }
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
if (process.env.QA_INVENTARIO) for (const [role, m] of Object.entries(inventario)) for (const [k, texto] of m) console.log(`${role}\t${k}\t${texto}`)
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 86: toda tarjeta lleva a donde dice y se puede volver')
