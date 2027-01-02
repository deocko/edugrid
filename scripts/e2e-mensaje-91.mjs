// Mensajes 91, 92 y 93 — la tarjeta de cada hija o hijo. En la demo, con una y con dos hijas o hijos, vista completa y modo
// sencillo, a 390 px y en escritorio, claro y oscuro, comprueba que:
//   (a) cerrada (así empieza) es solo el encabezado; al tocarlo se despliega ahí mismo, sin cambiar de pantalla ni mover
//       la página, y las demás tarjetas no cambian. Desplegada trae, en orden, asistencia de hoy, próxima actividad,
//       observación y cifras (vista completa) y «Ver información académica», y ningún otro acceso;
//   (b) cada enlace abre justo lo de esa hija o hijo, y el atrás del navegador regresa al mismo punto con la tarjeta como estaba;
//       tareas y horario siguen en su ficha, y los mensajes, en el menú;
//   (c) la asistencia dice el estado del día (Presente, Retardo, Falta, Justificada, Sin registro) con su color;
//   (d) lo que se toca mide 44 px (56 en modo sencillo), su nombre incluye el de la hija o hijo, el foco se ve, el texto
//       cumple 4.5:1 y los íconos 3:1, y nada se desborda;
//   (e) ninguna pantalla de Familia lleva «Accesos rápidos»: Hijas e hijos, Credencial QR, Chat y Pagos se abren desde la
//       barra de abajo o el menú, y lo pendiente de pago se ve en la tarjeta desplegada y en Pagos.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-91.mjs            (QA_CANAL=chrome usa el Chrome instalado)
// Datos: la demo pública, con personas ficticias.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
import { alFrente } from './pila-pruebas.mjs'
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
const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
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

/** Toca un enlace de la tarjeta, comprueba a dónde llega y de quién es, y regresa con el atrás del navegador. */
async function destino(page, et, hijo, selector, ruta, titulo) {
  const enlace = page.locator(`[data-tarjeta-hijo="${hijo.id}"] ${selector}`)
  if ((await enlace.count()) !== 1) return falla(`${et}: ${hijo.nombre}: hay ${await enlace.count()} «${selector}»`)
  await alFrente(page, enlace)
  await enlace.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await cuadros(page)
  const antes = await page.evaluate(() => scrollY)
  await enlace.click()
  await page.waitForFunction(() => location.hash !== '#/familia')
  await lista(page)
  const llego = await rutaDe(page)
  if (llego !== ruta) falla(`${et}: ${hijo.nombre}: «${selector}» abre ${llego} y no ${ruta}`)
  // La pantalla se descarga al abrirla: se espera su contenido, no solo el encabezado.
  await page.waitForFunction((x) => document.querySelector('#contenido')?.innerText.replace(/\s+/g, ' ').includes(x), titulo).catch(() => falla(`${et}: ${hijo.nombre}: ${llego} no muestra «${titulo}»`))
  await page.goBack()
  await page.waitForFunction(() => location.hash === '#/familia')
  await lista(page)
  await page.waitForFunction((y) => Math.abs(scrollY - y) <= 4, antes, { timeout: 4000 }).catch(() => falla(`${et}: ${hijo.nombre}: al volver de ${llego} no conserva la posición`))
}

/** Cerrada: el encabezado y nada más. */
async function cerrada(page, et, h, sencillo) {
  const alumno = semilla.students.find((s) => s.id === h.id)
  const t = page.locator(`[data-tarjeta-hijo="${h.id}"]`)
  const boton = t.locator('h2 button')
  if ((await boton.getAttribute('aria-expanded')) !== 'false') falla(`${et}: ${h.nombre}: no se anuncia cerrada`)
  if ((await t.locator('a, button').count()) !== 1 || (await t.locator('> *').count()) !== 1) falla(`${et}: ${h.nombre}: cerrada trae más que el encabezado`)
  const texto = NORMAL(await t.innerText())
  if (!texto.includes(`${h.nombre} ${alumno.lastName}`)) falla(`${et}: ${h.nombre}: el encabezado dice «${texto}»`)
  if (!sencillo && !texto.endsWith(`Matrícula: ${alumno.enrollmentId}`)) falla(`${et}: ${h.nombre}: el encabezado no termina en la matrícula: «${texto}»`)
}

/** Toca el encabezado: se despliega sin cambiar de pantalla ni mover la página. */
async function desplegar(page, et, h) {
  const boton = page.locator(`[data-tarjeta-hijo="${h.id}"] h2 button`)
  // Mensaje 118: si está detrás, primero se trae al frente, sin cambiar de pantalla ni desplegarla.
  await alFrente(page, boton)
  if ((await boton.getAttribute('aria-expanded')) !== 'false') falla(`${et}: ${h.nombre}: traerla al frente la despliega`)
  // Al centro: en el borde lo tapa la barra de abajo y el navegador de la prueba movería la página para tocarlo.
  await boton.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await cuadros(page)
  const donde = () => page.evaluate(() => `${location.hash} ${Math.round(scrollY)}`)
  const antes = await donde()
  await boton.click()
  await page.locator(`#expediente-${h.id}`).waitFor()
  await cuadros(page)
  if ((await donde()) !== antes) falla(`${et}: ${h.nombre}: al desplegar pasa de ${antes} a ${await donde()}`)
  if ((await boton.getAttribute('aria-expanded')) !== 'true' || (await boton.getAttribute('aria-controls')) !== `expediente-${h.id}`) falla(`${et}: ${h.nombre}: no se anuncia desplegada`)
}

/** Desplegada: estos enlaces, en este orden y ninguno más. */
async function contenido(page, et, h, sencillo) {
  const t = page.locator(`[data-tarjeta-hijo="${h.id}"] [data-resumen-hijo]`)
  const v = (x) => `#/familia/hijo/${h.id}?vista=${x}`
  const hay = await t.locator('a').evaluateAll((l) => l.map((a) => (a.hasAttribute('data-proxima') ? 'próxima' : a.getAttribute('href'))))
  const debe = [v('asistencia'), 'próxima', ...(sencillo ? [] : [v('dia'), v('asistencia'), v('calificaciones'), v('pagos')]), v('calificaciones')]
  if (hay.join() !== debe.join()) falla(`${et}: ${h.nombre}: desplegada trae ${hay}`)
  const pendientes = await t.locator('[data-proxima] [data-tareas-pendientes]').count()
  if (sencillo ? pendientes : !pendientes) falla(`${et}: ${h.nombre}: tareas pendientes ${sencillo ? 'de más' : 'sin decir'}`)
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
    for (const h of hijos) await cerrada(page, et, h, sencillo)
    await cuidar(page, `${et} (cerrada)`, tema, sencillo ? 56 : 44)
    await foto('-cerrada')
    for (const [i, h] of hijos.entries()) {
      await desplegar(page, et, h)
      for (const otra of hijos.slice(i + 1)) await cerrada(page, et, otra, sencillo)
      await contenido(page, et, h, sencillo)
    }
    await cuidar(page, `${et} (desplegada)`, tema, sencillo ? 56 : 44)
    await foto('-desplegada')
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
      for (const v of ['asistencia', 'calificaciones', 'pagos']) await destino(page, et, h, `[data-resumen-hijo] .grid-cols-3 a[href="#${ficha}?vista=${v}"]`, `${ficha}?vista=${v}`, h.nombre)
      await destino(page, et, h, '[data-tarjeta="dia"]', `${ficha}?vista=dia`, `Día a día de ${h.nombre}`)
    }
    if (sencillo) {
      await page.locator('[data-ver-todo-inicio]').click()
      await page.locator('[data-tarjeta="dia"]').first().waitFor()
      for (const h of hijos) await contenido(page, `${et} (ver todo)`, h, false)
      await cuidar(page, `${et} (ver todo)`, tema, 56)
      await foto('-ver-todo')
    } else {
      // Con el teclado: el foco se ve, Enter cierra y vuelve a abrir, y el foco se queda en el encabezado.
      if ((await page.locator('[data-tarjeta-hijo] button[aria-expanded="true"]').count()) !== cuantos) falla(`${et}: al volver no siguen desplegadas`)
      const boton = tarjetas.first().locator('h2 button')
      // Mensaje 119: en una tarjeta de atrás, el primer Enter la trae al frente, sin cerrarla ni perder el foco.
      await boton.focus()
      if (await boton.evaluate((b) => !!b.closest('[data-detras]'))) {
        await page.keyboard.press('Enter')
        await cuadros(page)
        if ((await boton.evaluate((b) => !!b.closest('[data-detras]') || b !== document.activeElement)) || (await boton.getAttribute('aria-expanded')) !== 'true') falla(`${et}: el primer Enter no se limita a traerla al frente`)
      }
      await page.keyboard.press('Tab')
      await boton.focus()
      if ((await boton.evaluate((e) => getComputedStyle(e).outlineStyle + getComputedStyle(e).outlineOffset)) !== 'solid-4px') falla(`${et}: el foco no se ve en el encabezado`)
      await page.keyboard.press('Enter')
      await cuadros(page)
      await cerrada(page, et, hijos[0], false)
      await page.keyboard.press('Enter')
      await contenido(page, et, hijos[0], false)
      if (!(await boton.evaluate((e) => e === document.activeElement))) falla(`${et}: el encabezado pierde el foco`)
      // Lo que ya no está en la tarjeta: tareas y horario en su ficha; mensajes en el menú.
      if (!(await page.locator('aside a[href="#/familia/chat"], nav a[href="#/familia/chat"]').count())) falla(`${et}: el menú no lleva a los mensajes`)
      await tarjetas.first().locator('[data-info-academica]').click()
      for (const v of ['Calificaciones', 'Tareas', 'Horario']) await page.getByRole('tab', { name: v }).waitFor().catch(() => falla(`${et}: la ficha no tiene «${v}»`))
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
    await desplegar(page, et, HIJOS[0])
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

/** (e) Mensaje 93: sin accesos rápidos en ninguna pantalla, y cada destino a un toque en la barra de abajo o el menú. */
const DESTINOS = [['/familia', 'Hola, '], ['/familia/qr', 'QR'], ['/familia/chat', 'Chat'], ['/familia/pagos', 'Por pagar']]
const PANTALLAS = ['/familia', '/familia/qr', '/familia/chat', '/familia/pagos', '/familia/calendario', '/familia/tarjetas', `/familia/hijo/${HIJOS[0].id}`, '/avisos', '/mas', '/perfil']
async function sinAccesos(ancho, tema, sencillo) {
  const et = `${ancho} ${tema} ${sencillo ? 'sencillo' : 'completa'} sin accesos`
  const { ctx, page } = await abrir(ancho, tema, { sencillo })
  const ir = async (ruta) => {
    await page.evaluate((r) => (location.hash = r), ruta)
    await lista(page)
  }
  for (const ruta of PANTALLAS) {
    await ir(ruta)
    // La pantalla se descarga al abrirla: se espera a que termine.
    await page.waitForLoadState('networkidle')
    await lista(page)
    if ((await rutaDe(page)) !== ruta) falla(`${et}: ${ruta} termina en ${await rutaDe(page)}`)
    if ((await page.locator('[data-accesos-rapidos]').count()) || /accesos rápidos/i.test(await page.locator('#contenido').innerText())) falla(`${et}: ${ruta} lleva accesos rápidos`)
  }
  const celular = ancho < 1024
  if (celular) {
    const barra = await page.locator('nav.fixed').locator('a').evaluateAll((l) => l.map((a) => a.getAttribute('href').slice(1)))
    const debe = sencillo ? ['/familia', '/avisos', '/mas'] : [...DESTINOS.map(([r]) => r), '/mas']
    if (barra.join() !== debe.join()) falla(`${et}: la barra de abajo lleva a ${barra}`)
  }
  for (const [ruta, texto] of DESTINOS) {
    await ir('/avisos')
    // En el celular, la barra; en escritorio y en modo sencillo, el menú: sus grupos y «Ver todo» se despliegan al tocarlos.
    const enBarra = celular && (!sencillo || ruta === '/familia')
    if (celular && !enBarra) await page.getByRole('button', { name: /^Abrir menú/ }).click()
    const menu = page.locator(enBarra ? 'nav.fixed' : celular ? 'dialog[open]' : 'aside')
    const enlace = menu.locator(`a[href="#${ruta}"]:visible`).first()
    // Abrir un grupo cierra el anterior: se toca cada uno una sola vez, por su nombre.
    const tocados = new Set()
    while (!(await enlace.count())) {
      const nombres = await menu.locator('button[aria-expanded="false"]:visible').allInnerTexts()
      const i = nombres.findIndex((n) => !tocados.has(n))
      if (i < 0) break
      tocados.add(nombres[i])
      await menu.locator('button[aria-expanded="false"]:visible').nth(i).click()
      await cuadros(page)
    }
    if (!(await enlace.count())) {
      falla(`${et}: no hay enlace a ${ruta}`)
      continue
    }
    await enlace.click()
    await page.waitForFunction((r) => location.hash === `#${r}`, ruta).catch(() => falla(`${et}: el enlace a ${ruta} no llega`))
    await page.waitForFunction((x) => document.querySelector('#contenido')?.innerText.includes(x), texto).catch(() => falla(`${et}: ${ruta} no muestra «${texto}»`))
  }
  // Lo pendiente de cada hija o hijo: la misma cifra en Pagos y en su tarjeta desplegada.
  await ir('/familia/pagos')
  await page.getByText('Por pagar').first().waitFor()
  const enPagos = await page.locator('[data-por-pagar-de]').evaluateAll((l) => l.map((p) => p.textContent.replace(/\.00$/, '')))
  if (enPagos.length !== HIJOS.length || !enPagos.some((m) => /[1-9]/.test(m))) falla(`${et}: Pagos no dice lo pendiente: ${enPagos}`)
  if (!sencillo) {
    await ir('/familia')
    for (const h of HIJOS) await desplegar(page, et, h)
    const enTarjeta = await page.locator('[data-resumen-hijo] a[href$="vista=pagos"] .tabular-nums').allTextContents()
    if (enTarjeta.join() !== enPagos.join()) falla(`${et}: la tarjeta dice ${enTarjeta} y Pagos ${enPagos}`)
  }
  await ctx.close()
  console.log(`✓ ${et}`)
}

const t0 = Date.now()
const COMBOS = [390, 1280].flatMap((ancho) => ['claro', 'oscuro'].flatMap((tema) => [1, 2].flatMap((n) => [false, true].map((s) => () => recorrido(ancho, tema, n, s)))))
const SIN_ACCESOS = [390, 1280].flatMap((ancho) => ['claro', 'oscuro'].flatMap((tema) => [false, true].map((s) => () => sinAccesos(ancho, tema, s))))
const tareas = [() => estados('claro'), () => estados('oscuro'), ...COMBOS, ...SIN_ACCESOS]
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
console.log('✓ Mensajes 91 a 93: la tarjeta de cada hija o hijo lleva a donde dice, y Familia no repite accesos')
