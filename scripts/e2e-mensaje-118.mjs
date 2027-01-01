// Mensaje 118 — tarjetas como pestañas encimadas. En la demo, con los cuatro perfiles, claro y oscuro, vista completa y
// modo sencillo, a 360, 390, 768 y 1280 px, comprueba que:
//   (a) cada pila tiene una sola tarjeta al frente, completa, y las demás asoman su pestaña: título entero, 44 px (56 en
//       sencillo), contraste 4.5:1, y nada tapa ni queda tapado por los menús ni el chat;
//   (b) tocar una pestaña la trae al frente sin cambiar de pantalla, y la que estaba regresa a su lugar; tocar la del
//       frente abre lo de siempre; al volver a la pantalla sigue al frente;
//   (c) con teclado se recorren todas en su orden y Enter abre; el lector de pantalla abre directo la de atrás;
//   (d) se mueve con suavidad y, con «reducir movimiento» (del sistema o de la app), cambia de inmediato;
//   (e) con la opción apagada en Marca no hay pilas y cada pantalla ofrece los mismos enlaces y botones; queda en bitácora.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:pestanas
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado; las capturas quedan en qa-output/m118)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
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
const BASE = process.env.QA_URL ?? 'http://localhost:4186/edugrid/'
const SALIDA = 'qa-output/m118'
mkdirSync(SALIDA, { recursive: true })
const ENTRAR = { admin: 'administración', docente: 'docente', familia: 'familia', alumno: 'estudiante' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/avisos', '/admin/aulas', '/admin/escuela', '/admin/calendario'],
  docente: ['/docente', '/mas', '/avisos'],
  familia: ['/familia', '/mas', '/avisos', '/familia/pagos', '/familia/calendario'],
  alumno: ['/alumno', '/mas', '/avisos'],
}
/** Pantallas que con la semilla de la demo siempre tienen al menos una pila. */
const CON_PILA = new Set(['/admin', '/docente', '/familia', '/alumno', '/mas', '/admin/ajustes', '/admin/aulas', '/admin/escuela', '/familia/pagos'])
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let pestanas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : { ignoreDefaultArgs: ['--hide-scrollbars'] })
const cuadros = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))

async function abrir(rol, tema, { ancho = 390, movimiento = 'reduce' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, reducedMotion: movimiento, serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (e) => falla(`${rol} ${tema}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${ENTRAR[rol]}.` }).click()
  await page.waitForSelector('#contenido h1')
  await cuadros(page)
  return { ctx, page }
}
async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta).catch(async (e) => {
    const estado = await page.evaluate(() => `${location.hash}, ${document.querySelector('#contenido') ? `contenido ${document.querySelector('#contenido').hasAttribute('data-anterior') ? 'anterior' : 'nuevo'}: ${document.querySelector('#contenido').innerText.slice(0, 80)}` : document.body.innerText.slice(0, 200)}`)
    throw new Error(`${ruta} no abre (${estado.replace(/\s+/g, ' ')}): ${e.message.split('\n')[0]}`)
  })
  await cuadros(page)
}

/** Abre otra pantalla con `accion` y espera a que esté puesta: si se saliera antes, la anterior se quedaría con su marca. */
async function abre(page, ruta, accion) {
  await page.evaluate(() => (document.querySelector('#contenido').dataset.anterior = ''))
  await accion()
  await page.waitForFunction((r) => location.hash.slice(1) === r && !!document.querySelector('#contenido:not([data-anterior]) h1'), ruta)
  await cuadros(page)
}

/** (a) Corre en el navegador: las pilas a la vista. */
const revisar = (minimo) => {
  const malos = []
  const pilas = [...document.querySelectorAll('#contenido [data-pila]')].filter((p) => p.getClientRects().length)
  let n = 0
  const libre = (x, y, e) => {
    const t = document.elementFromPoint(x, y)
    return !!t && (e.contains(t) || !document.querySelector('#contenido').contains(t))
  }
  for (const p of pilas) {
    const frentes = p.querySelectorAll(':scope > [data-frente]')
    if (frentes.length !== 1) malos.push(`una pila con ${frentes.length} tarjetas al frente`)
    if (p.children.length < 2 || p.children.length > 6) malos.push(`una pila de ${p.children.length}`)
    const f = frentes[0]?.getBoundingClientRect()
    for (const li of p.children) {
      const nombre = `«${(li.querySelector('.pestana-titulo') ?? li).textContent.trim().slice(0, 40)}»`
      if (li.hasAttribute('data-frente')) {
        if (li.querySelector('[data-pestana]')) malos.push(`${nombre} está al frente y conserva su pestaña`)
        const c = li.firstElementChild
        if (c.scrollHeight > c.clientHeight + 1 && getComputedStyle(c).overflowY !== 'visible') malos.push(`${nombre} está al frente, pero cortada`)
        continue
      }
      n++
      li.scrollIntoView({ block: 'center', behavior: 'instant' })
      const r = li.getBoundingClientRect()
      const t = li.querySelector('.pestana-titulo')
      if (r.height < minimo - 0.5) malos.push(`la pestaña ${nombre} mide ${r.height} px`)
      if (r.top > p.querySelector(':scope > [data-frente]').getBoundingClientRect().top) malos.push(`${nombre} queda debajo de la del frente`)
      if (!t.textContent.trim()) malos.push('una pestaña sin título')
      if (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1) malos.push(`el título ${nombre} no cabe`)
      if (t.getBoundingClientRect().bottom > r.bottom + 0.5 || t.getBoundingClientRect().top < r.top - 0.5) malos.push(`el título ${nombre} queda tapado por la siguiente`)
      const d = li.querySelector('.pestana-dato')
      if (d && (d.scrollWidth > d.clientWidth + 1 || d.getBoundingClientRect().height > r.height)) malos.push(`la cifra de ${nombre} no cabe`)
      if (li.querySelector('[data-pestana]').getAttribute('aria-hidden') !== 'true') malos.push(`${nombre} se lee dos veces`)
      if (!libre(r.left + 60, r.top + 26, li) || !libre(r.right - 40, r.top + 26, li)) malos.push(`algo del contenido tapa la pestaña ${nombre}`)
    }
    if (f && f.width > innerWidth) malos.push('la tarjeta del frente se desborda')
  }
  scrollTo({ top: 0, behavior: 'instant' })
  // Los menús y el chat siempre quedan encima de la pila.
  for (const s of ['[data-barra-inferior] a', '[data-boton-chat]', '[data-marco] header.sticky a']) {
    const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length)
    if (!e) continue
    const r = e.getBoundingClientRect()
    const t = document.elementFromPoint(Math.min(innerWidth - 4, r.left + Math.min(r.width, innerWidth - r.left) / 2), r.top + r.height / 2)
    if (t?.closest('[data-pila]')) malos.push(`la pila tapa ${s}`)
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) malos.push(`se desborda a ${document.documentElement.scrollWidth} px`)
  return { malos: [...new Set(malos)], n, pilas: pilas.length }
}
/** Lo que ofrece la pantalla, sin repetir ni contar lo oculto. */
const ofrece = () =>
  [...document.querySelectorAll('#contenido :is(a[href], button)')].filter((e) => e.getClientRects().length).map((e) => `${e.getAttribute('href') ?? 'botón'} ${(e.getAttribute('aria-label') ?? e.textContent).replace(/\s+/g, ' ').trim()}`).sort()

async function perfil(rol, tema, sencillo) {
  const et = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const { ctx, page } = await abrir(rol, tema)
  const inicio = RUTAS[rol][0]
  if (sencillo) {
    await ir(page, RUTAS[rol][1])
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  const conPila = new Map()
  for (const ruta of RUTAS[rol]) {
    await ir(page, ruta)
    for (const ancho of [360, 768, 1280, 390]) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await cuadros(page)
      const r = await page.evaluate(revisar, sencillo ? 56 : 44)
      pestanas += r.n
      for (const m of r.malos) falla(`${et} ${ancho} px ${ruta}: ${m}`)
      if (!r.pilas && CON_PILA.has(ruta)) falla(`${et} ${ancho} px ${ruta}: no hay ninguna pila`)
    }
    for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et} ${ruta}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
    conPila.set(ruta, await page.evaluate(ofrece))
    if (!sencillo || ruta === inicio) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}${ruta.replaceAll('/', '-')}.png`, fullPage: true })
  }

  // (b) Cada pestaña del inicio y de «Más»/Configuración pasa al frente; las demás conservan su orden.
  for (const ruta of RUTAS[rol].slice(0, 2)) {
    await ir(page, ruta)
    const ids = await page.locator('#contenido [data-pieza-pila]').evaluateAll((l) => l.map((e) => e.dataset.piezaPila))
    for (const id of ids) {
      const li = page.locator(`#contenido [data-pieza-pila="${id}"]`)
      const estabaAtras = await li.evaluate((e) => e.hasAttribute('data-detras'))
      const antes = await li.evaluate((e) => [...e.parentElement.children].map((x) => x.dataset.piezaPila).join('|'))
      await alFrente(page, li)
      if ((await rutaDe(page)) !== ruta) {
        falla(`${et} ${ruta}: tocar la pestaña «${id}» cambió de pantalla`)
        await ir(page, ruta)
        continue
      }
      const e = await li.evaluate((x) => {
        const r = x.getBoundingClientRect()
        const otros = [...x.parentElement.children].filter((y) => y !== x).map((y) => y.getBoundingClientRect().top)
        return { orden: [...x.parentElement.children].map((y) => y.dataset.piezaPila).join('|'), subiendo: otros.every((y, i) => !i || y > otros[i - 1]), abajo: otros.every((y) => y < r.top), seVe: r.top >= 60 && r.top < innerHeight - 100 }
      })
      if (e.orden !== antes || !e.subiendo) falla(`${et} ${ruta}: al traer «${id}» las demás pierden su lugar`)
      if (!e.abajo) falla(`${et} ${ruta}: «${id}» no queda encima de las demás`)
      if (estabaAtras && !e.seVe) falla(`${et} ${ruta}: «${id}» pasa al frente fuera de la vista`)
    }
    // Ya al frente, su toque abre lo de siempre; al volver (atrás o por el menú) sigue al frente.
    const liga = page.locator('#contenido [data-frente] > .pila-cuerpo > a[href]').last()
    if (!(await liga.count())) continue
    const [href, id] = await liga.evaluate((a) => [a.getAttribute('href').slice(1), a.closest('li').dataset.piezaPila])
    await abre(page, href, () => liga.click()).catch(() => falla(`${et} ${ruta}: «${id}» al frente no abre ${href}`))
    await abre(page, ruta, () => page.goBack())
    await page.locator(`#contenido [data-pieza-pila="${id}"][data-frente]`).waitFor().catch(() => falla(`${et} ${ruta}: al volver, «${id}» ya no está al frente`))
    await ir(page, '/perfil')
    await ir(page, ruta)
    if (!(await page.locator(`#contenido [data-pieza-pila="${id}"][data-frente]`).count())) falla(`${et} ${ruta}: por el menú, «${id}» ya no está al frente`)
  }

  // (c) Teclado: en orden, cada tarjeta pasa al frente al llegar el foco. Lector de pantalla: abre directo.
  await ir(page, inicio)
  const orden = await page.locator('#contenido [data-pieza-pila]').evaluateAll((l) => l.map((e) => e.dataset.piezaPila))
  await page.locator('#contenido').focus()
  const visto = []
  for (let i = 0; i < 120 && visto.length < orden.length; i++) {
    await page.keyboard.press('Tab')
    const f = await page.evaluate(() => {
      const li = document.activeElement.closest('[data-pieza-pila]')
      return li && { id: li.dataset.piezaPila, frente: li.hasAttribute('data-frente') }
    })
    if (!f) continue
    if (!f.frente) falla(`${et}: con teclado, «${f.id}» recibe el foco y no pasa al frente`)
    if (visto.at(-1) !== f.id) visto.push(f.id)
  }
  if (visto.join() !== orden.join()) falla(`${et}: con teclado se recorre ${visto} y no ${orden}`)
  await ir(page, RUTAS[rol][1])
  const atras = page.locator('#contenido [data-detras] > .pila-cuerpo > a[href]').first()
  const destino = (await atras.getAttribute('href')).slice(1)
  await abre(page, destino, () => atras.evaluate((a) => a.click())).catch(() => falla(`${et}: el lector de pantalla no abre directo ${destino}`))
  await ir(page, RUTAS[rol][1])
  const otra = page.locator('#contenido [data-detras] > .pila-cuerpo > a[href]').last()
  const a = (await otra.getAttribute('href')).slice(1)
  await otra.focus()
  await abre(page, a, () => page.keyboard.press('Enter')).catch(() => falla(`${et}: Enter no abre ${a}`))

  // Contraste alto y letra muy grande.
  await ir(page, inicio)
  await page.evaluate(() => document.documentElement.classList.add('a11y-contraste', 'a11y-letra-muy-grande'))
  await cuadros(page)
  for (const m of (await page.evaluate(revisar, 44)).malos) falla(`${et} contraste alto y letra muy grande: ${m}`)
  const negras = await page.locator('[data-pestana]').evaluateAll((l) => l.every((e) => getComputedStyle(e).backgroundColor === 'rgb(10, 10, 10)' && getComputedStyle(e).color === 'rgb(255, 255, 255)'))
  if (!negras) falla(`${et}: el contraste alto no manda en las pestañas`)
  await page.evaluate(() => document.documentElement.classList.remove('a11y-contraste', 'a11y-letra-muy-grande'))

  // (e) Apagada: sin pilas y con lo mismo en cada pantalla. La escuela de la demo vive en el navegador: se cambia lo guardado.
  await page.evaluate(() => {
    const k = 'edugrid.demo.db.v1'
    const db = JSON.parse(localStorage.getItem(k))
    db.meta.appearance = { ...db.meta.appearance, pestanas: false }
    localStorage.setItem(k, JSON.stringify(db))
  })
  await page.reload()
  await page.waitForSelector('#contenido h1')
  for (const ruta of RUTAS[rol]) {
    await ir(page, ruta)
    if (await page.locator('#contenido :is([data-pila], [data-pestana])').count()) falla(`${et} ${ruta}: con la opción apagada sigue la pila`)
    const sin = await page.evaluate(ofrece)
    const con = conPila.get(ruta)
    if (sin.join('\n') !== con.join('\n')) falla(`${et} ${ruta}: con pestañas falta ${sin.filter((x) => !con.includes(x)).slice(0, 3)} y sobra ${con.filter((x) => !sin.includes(x)).slice(0, 3)}`)
  }
  await ctx.close()
  console.log(`✓ ${et}`)
}

/** (d) El cambio de frente, con y sin movimiento. */
async function movimiento(rol) {
  const { ctx, page } = await abrir(rol, 'claro', { movimiento: 'no-preference', ancho: 1280 })
  const cambio = async () => {
    const li = page.locator('#contenido [data-detras]').first()
    await li.scrollIntoViewIfNeeded()
    return li.evaluate(async (e) => {
      const r = e.getBoundingClientRect()
      for (const t of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'mouse', width: 1, height: 1, pressure: 0.5 }))
      e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: r.left + 90, clientY: r.top + 20 }))
      await new Promise(requestAnimationFrame)
      const n = e.parentElement.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length
      const frente = e.hasAttribute('data-frente')
      await new Promise((r) => setTimeout(r, 450))
      return { n, frente }
    })
  }
  const con = await cambio()
  if (!con.frente || !con.n) falla(`${rol}: el cambio de frente no se desliza (${JSON.stringify(con)})`)
  await page.evaluate(() => document.documentElement.classList.add('a11y-sin-movimiento'))
  const app = await cambio()
  if (!app.frente || app.n) falla(`${rol}: con «reducir movimiento» de la app, el cambio se anima`)
  await page.evaluate(() => document.documentElement.classList.remove('a11y-sin-movimiento'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sistema = await cambio()
  if (!sistema.frente || sistema.n) falla(`${rol}: con el movimiento reducido del sistema, el cambio se anima`)
  await ctx.close()
  console.log(`✓ movimiento, ${rol}`)
}

/** (e) El interruptor de Marca: vista previa, efecto al momento, memoria y bitácora. */
async function marca() {
  const { ctx, page } = await abrir('admin', 'claro', { ancho: 1280 })
  await ir(page, '/admin/configuracion')
  const caja = page.locator('[data-tarjetas-pestanas]')
  const sw = caja.getByRole('switch', { name: 'Tarjetas como pestañas' })
  const previa = async (v) => (await caja.locator(`[data-previa-pestanas=${v}]`).count()) === 2
  if ((await sw.getAttribute('aria-checked')) !== 'true' || !(await previa('pila'))) falla('Marca: no empieza encendida con su vista previa')
  await caja.screenshot({ path: `${SALIDA}/marca-encendida.png` })
  await sw.click()
  await caja.getByText('Guardado: Apagadas').waitFor()
  if (!(await previa('cuadricula'))) falla('Marca: la vista previa no cambia al apagar')
  await caja.screenshot({ path: `${SALIDA}/marca-apagada.png` })
  await page.reload()
  await sw.waitFor()
  if ((await sw.getAttribute('aria-checked')) !== 'false') falla('Marca: apagada no se recuerda al recargar')
  await ir(page, '/admin')
  if (await page.locator('[data-pila]').count()) falla('Marca: apagada, el inicio sigue con pestañas')
  await ir(page, '/admin/bitacora')
  if (!(await page.locator('#contenido').innerText()).includes('Cambió las tarjetas como pestañas')) falla('Marca: el cambio no queda en la bitácora')
  await ir(page, '/admin/configuracion')
  await sw.click()
  await caja.getByText('Guardado: Encendidas').waitFor()
  // Con «Sin color» y con un color fijo, las pestañas siguen legibles.
  for (const nombre of ['Sin color', 'Color de cada sección']) {
    await page.locator('[data-colores-tarjetas]').getByRole('radio', { name: nombre }).click()
    await page.getByText(/^Guardado: Tarjetas/).waitFor()
    await ir(page, '/admin')
    for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`Marca, ${nombre}: «${x.texto}» da ${x.contraste}:1`)
    const fondo = await page.locator('[data-pestana]').first().evaluate((e) => getComputedStyle(e).backgroundColor)
    if ((fondo === 'rgb(255, 255, 255)') !== (nombre === 'Sin color')) falla(`Marca, ${nombre}: la pestaña va en ${fondo}`)
    await ir(page, '/admin/configuracion')
  }
  await ctx.close()
  console.log('✓ Marca')
}

const t0 = Date.now()
const ROLES = (process.env.QA_ROL ?? Object.keys(ENTRAR).join()).split(',')
const trabajos = [['Marca', marca], ...ROLES.map((r) => [`movimiento ${r}`, () => movimiento(r)]), ...ROLES.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [`${r} ${t} ${s ? 'sencillo' : 'completa'}`, () => perfil(r, t, s)])))]
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')} ${e.stack.match(/mensaje-118\.mjs:\d+/)?.[0] ?? ''}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 118: ${pestanas} pestañas revisadas en los cuatro perfiles, claro y oscuro, completa y sencilla`)
