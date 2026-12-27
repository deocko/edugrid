// Mensaje 91 — la tarjeta de cada hija o hijo, con tarjetas dentro. En la demo, con una y con dos hijas o hijos, vista
// completa y modo sencillo, a 390 px y en escritorio, claro y oscuro, comprueba que:
//   (a) cada tarjeta trae asistencia de hoy, próxima actividad y «Ver información académica»; los accesos rápidos, solo
//       en la vista completa, y en modo sencillo «Ver todo» los muestra;
//   (b) cada enlace abre justo lo de esa hija o hijo, y «Volver» regresa al mismo punto con la tarjeta como estaba;
//   (c) la asistencia dice el estado del día (Presente, Retardo, Falta, Justificada, Sin registro) con su color;
//   (d) lo que se toca mide 44 px (56 en modo sencillo), su nombre incluye el de la hija o hijo, el foco se ve, el texto
//       cumple 4.5:1 y los íconos 3:1, y nada se desborda.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-91.mjs            (QA_CANAL=chrome usa el Chrome instalado)
// Datos: la demo pública, con personas ficticias.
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m91'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const semilla = JSON.parse(readFileSync(new URL('../src/data/seed.json', import.meta.url), 'utf8'))
delete semilla.muestraCampus
const FAMILIA = 'tu0'
const HIJOS = semilla.students.filter((s) => s.guardianIds.includes(FAMILIA)).map((s) => ({ id: s.id, nombre: s.firstName }))
const FONDO_TARJETA = { claro: 'rgb(249, 251, 253)', oscuro: 'rgb(16, 29, 50)' }
const VERDE = { claro: 'rgb(227, 245, 236)', oscuro: 'rgb(15, 51, 38)' }

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const NORMAL = (s) => s.replace(/\s+/g, ' ').trim()
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))
const cuadros = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
async function lista(page) {
  await cuadros(page)
  await page.waitForFunction(() => document.querySelector('#contenido h1'))
  await cuadros(page)
}

async function abrir(ancho, tema, { sencillo = false, datos } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript(([t, s, d, familia]) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    localStorage.setItem(`edugrid.sencillo.familia:${familia}`, s ? '1' : '0')
    if (d) localStorage.setItem('edugrid.demo.db.v1', d)
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, [tema, sencillo, datos ? JSON.stringify(datos) : null, FAMILIA])
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${ancho} ${tema}: error de la página: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: 'Ingresar como familia.' }).click()
  await page.locator('[data-tarjeta-hijo]').first().waitFor()
  await lista(page)
  return { ctx, page }
}

/** Medidas, nombres y desbordes dentro de las tarjetas (corre en el navegador). */
const revisar = ([minimo, hijos]) => {
  const out = []
  for (const t of document.querySelectorAll('[data-tarjeta-hijo]')) {
    const hijo = hijos.find((h) => h.id === t.dataset.tarjetaHijo).nombre
    const caja = t.getBoundingClientRect()
    for (const e of t.querySelectorAll('a[href], button')) {
      const r = e.getBoundingClientRect()
      const nombre = e.textContent.replace(/\s+/g, ' ').trim()
      if (r.height < minimo - 0.5 || r.width < minimo - 0.5) out.push(`mide ${Math.round(r.width)}×${Math.round(r.height)} px: «${nombre}»`)
      if (!nombre.includes(hijo)) out.push(`no dice de quién es (${hijo}): «${nombre}»`)
      if (r.right > caja.right + 0.5 || r.left < caja.left - 0.5) out.push(`se sale de la tarjeta: «${nombre}»`)
      if (e.scrollWidth > e.clientWidth + 1) out.push(`el texto no cabe: «${nombre}»`)
    }
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`se desborda a lo ancho (${document.documentElement.scrollWidth} px)`)
  return out
}

async function cuidar(page, et, tema, minimo) {
  for (const m of await page.evaluate(revisar, [minimo, HIJOS])) falla(`${et}: ${m}`)
  for (const x of await medir(page)) falla(`${et}: contraste ${x.contraste}:1 en ${x.tipo} «${x.texto}» (${x.fg} sobre ${x.bg})`)
  const fondo = await page.locator('[data-tarjeta-hijo]').first().evaluate((e) => getComputedStyle(e).backgroundColor)
  if (fondo !== FONDO_TARJETA[tema]) falla(`${et}: la tarjeta es ${fondo} y no ${FONDO_TARJETA[tema]}`)
}

/** Toca un enlace de la tarjeta, comprueba a dónde llega y de quién es, y regresa con «Volver». */
async function destino(page, et, hijo, selector, ruta, titulo) {
  const enlace = page.locator(`[data-tarjeta-hijo="${hijo.id}"] ${selector}`)
  if ((await enlace.count()) !== 1) return falla(`${et}: ${hijo.nombre}: hay ${await enlace.count()} «${selector}»`)
  await enlace.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await cuadros(page)
  const antes = await page.evaluate(() => scrollY)
  await enlace.click()
  await page.waitForFunction(() => location.hash !== '#/familia')
  await lista(page)
  const llego = await rutaDe(page)
  if (llego !== ruta) falla(`${et}: ${hijo.nombre}: «${selector}» abre ${llego} y no ${ruta}`)
  const texto = NORMAL(await page.locator('#contenido').innerText())
  if (!texto.includes(titulo)) falla(`${et}: ${hijo.nombre}: ${llego} no muestra «${titulo}»`)
  await page.locator('[data-volver]').click()
  await page.waitForFunction(() => location.hash === '#/familia')
  await lista(page)
  await page.waitForFunction((y) => Math.abs(scrollY - y) <= 4, antes, { timeout: 4000 }).catch(() => falla(`${et}: ${hijo.nombre}: al volver de ${llego} no conserva la posición`))
}

async function recorrido(ancho, tema, cuantos, sencillo) {
  const et = `${ancho} ${tema} ${cuantos === 1 ? 'una' : 'dos'} ${sencillo ? 'sencillo' : 'completa'}`
  const hijos = HIJOS.slice(0, cuantos)
  const datos = structuredClone(semilla)
  for (const s of datos.students) if (HIJOS.slice(cuantos).some((h) => h.id === s.id)) s.guardianIds = s.guardianIds.filter((g) => g !== FAMILIA)
  const { ctx, page } = await abrir(ancho, tema, { sencillo, datos })
  const foto = (n) => page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}${n}.png`, fullPage: true })
  try {
    const tarjetas = page.locator('[data-tarjeta-hijo]')
    if ((await tarjetas.count()) !== cuantos) falla(`${et}: hay ${await tarjetas.count()} tarjetas`)
    if ((await page.locator('[data-accesos-hijo]').count()) !== (sencillo ? 0 : cuantos)) falla(`${et}: accesos rápidos de más o de menos`)
    await cuidar(page, et, tema, sencillo ? 56 : 44)
    await foto('')
    for (const h of hijos) {
      const alumno = semilla.students.find((s) => s.id === h.id)
      const ficha = `/familia/hijo/${h.id}`
      const nombre = `${h.nombre} ${alumno.lastName}`
      const t = page.locator(`[data-tarjeta-hijo="${h.id}"]`)
      await destino(page, et, h, '[data-resumen-hijo] [data-tarjeta="asistencia"]', `${ficha}?vista=asistencia`, `Asistencia de ${h.nombre}`)
      const prox = await t.locator('[data-proxima]').getAttribute('data-tarjeta')
      if (!prox.startsWith(`${ficha}/tarea/`) && !prox.startsWith('/familia/calendario?fecha=')) falla(`${et}: la próxima actividad de ${h.nombre} abre ${prox}`)
      await destino(page, et, h, 'a[data-proxima]', prox, NORMAL(await t.locator('[data-proxima] .font-bold.text-heading').innerText()))
      await destino(page, et, h, '[data-info-academica]', `${ficha}?vista=calificaciones`, nombre)
      if (sencillo) continue
      const hilo = semilla.chatThreads.find((c) => c.studentId === h.id && c.guardianId === FAMILIA)
      const accesos = t.locator('[data-accesos-hijo] a')
      const nombres = (await accesos.allInnerTexts()).map((x) => NORMAL(x).split(' ')[0])
      if (nombres.join() !== 'Calificaciones,Tareas,Horario,Mensajes') falla(`${et}: ${h.nombre}: accesos ${nombres}`)
      for (const v of ['calificaciones', 'tareas', 'horario']) await destino(page, et, h, `[data-accesos-hijo] a[href="#${ficha}?vista=${v}"]`, `${ficha}?vista=${v}`, nombre)
      await destino(page, et, h, '[data-accesos-hijo] a[href^="#/familia/chat"]', hilo ? `/familia/chat?c=${hilo.id}` : '/familia/chat', hilo ? `Sobre ${h.nombre}` : 'Conversaciones')
    }
    if (sencillo) {
      await page.locator('[data-ver-todo-inicio]').click()
      await page.locator('[data-accesos-hijo]').first().waitFor()
      await cuidar(page, `${et} (ver todo)`, tema, 56)
      await foto('-ver-todo')
    } else {
      // Desplegar: abre con el teclado, el foco se ve y al volver sigue abierta.
      const boton = tarjetas.first().locator('h2 button')
      await page.keyboard.press('Tab')
      await boton.focus()
      if ((await boton.evaluate((e) => getComputedStyle(e).outlineStyle + getComputedStyle(e).outlineOffset)) !== 'solid-4px') falla(`${et}: el foco no se ve al desplegar`)
      await page.keyboard.press('Enter')
      await page.locator(`#expediente-${hijos[0].id}`).waitFor()
      await cuidar(page, `${et} (desplegada)`, tema, 44)
      await foto('-desplegada')
      for (const v of ['asistencia', 'calificaciones', 'pagos']) await destino(page, et, hijos[0], `#expediente-${hijos[0].id} a[href="#/familia/hijo/${hijos[0].id}?vista=${v}"]`, `/familia/hijo/${hijos[0].id}?vista=${v}`, hijos[0].nombre)
      await destino(page, et, hijos[0], `#expediente-${hijos[0].id} [data-tarjeta="dia"]`, `/familia/hijo/${hijos[0].id}?vista=dia`, `Día a día de ${hijos[0].nombre}`)
      if ((await page.locator('[data-tarjeta-hijo] button[aria-expanded="true"]').count()) !== 1) falla(`${et}: al volver no sigue desplegada`)
      await boton.click()
      if (await page.locator(`#expediente-${hijos[0].id}`).count()) falla(`${et}: no se contrae`)
    }
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} ${String(e.stack).match(/e2e-mensaje-91\.mjs:\d+/g)?.slice(0, 2).join(' ') ?? ''} en ${await rutaDe(page).catch(() => '?')}`)
    await foto('-falla').catch(() => undefined)
  }
  await ctx.close()
}

/** (c) Cada estado del día, y una semana sin actividades próximas. A 360 px, donde menos cabe. */
async function estados(tema) {
  const dia = semilla.meta.today ?? semilla.attendance.filter((a) => a.studentId === HIJOS[0].id).map((a) => a.date).sort().at(-1)
  for (const [estado, texto] of [['presente', 'Presente'], ['retardo', 'Retardo'], ['falta', 'Falta'], ['justificada', 'Justificada'], [null, 'Sin registro']]) {
    const datos = structuredClone(semilla)
    const base = datos.attendance.find((a) => a.studentId === HIJOS[0].id)
    datos.attendance = datos.attendance.filter((a) => a.studentId !== HIJOS[0].id || a.date !== dia)
    if (estado) datos.attendance.push({ ...base, id: 'as-m91', date: dia, status: estado })
    else {
      datos.checkins = datos.checkins.filter((c) => c.studentId !== HIJOS[0].id)
      datos.homework = []
      datos.events = []
    }
    const { ctx, page } = await abrir(360, tema, { datos })
    const et = `360 ${tema} ${texto}`
    const caja = page.locator(`[data-tarjeta-hijo="${HIJOS[0].id}"] [data-tarjeta="asistencia"]`).first()
    if ((await caja.getAttribute('data-estado')) !== (estado ?? 'sinRegistro') || !(await caja.innerText()).includes(texto)) falla(`${et}: dice «${NORMAL(await caja.innerText())}»`)
    const verde = (await caja.evaluate((e) => getComputedStyle(e).backgroundColor)) === VERDE[tema]
    if (verde !== (estado === 'presente')) falla(`${et}: ${verde ? 'está en verde' : 'no está en verde'}`)
    if (!estado && !(await page.locator('p[data-proxima]').first().innerText()).includes('Sin actividades próximas')) falla(`${et}: falta «Sin actividades próximas»`)
    await cuidar(page, et, tema, 44)
    await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}.png` })
    await ctx.close()
  }
  console.log(`✓ estados del día, ${tema}`)
}

const t0 = Date.now()
const COMBOS = [390, 1280].flatMap((ancho) => ['claro', 'oscuro'].flatMap((tema) => [1, 2].flatMap((n) => [false, true].map((s) => () => recorrido(ancho, tema, n, s)))))
const tareas = [() => estados('claro'), () => estados('oscuro'), ...COMBOS]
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
console.log('✓ Mensaje 91: la tarjeta de cada hija o hijo lleva a donde dice')
