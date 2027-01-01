// Mensaje 124 — arrastre horizontal desde el centro de la tarjeta. En la demo, con los cuatro perfiles, claro y oscuro,
// vista completa y modo sencillo, en «Deslizables» y «Mixta», comprueba que:
//   (a) arrastrar de lado desde el centro, el título, las cifras, los enlaces y los botones pasa a la tarjeta de junto, con
//       la tarjeta arriba, en medio o abajo de la pantalla, y no abre nada;
//   (b) también si el pulgar sale en diagonal o sube un poco antes de irse de lado; la tarjeta sigue al dedo;
//   (c) un arrastre corto y lento la regresa a su lugar; corto y rápido la cambia;
//   (d) el gesto vertical desplaza la página y no cambia de tarjeta; un toque corto abre lo de siempre;
//   (e) con el ratón es igual, sin seleccionar texto ni abrir el botón donde empezó;
//   (f) con «reducir movimiento» el cambio es inmediato, y el teclado sigue igual después de arrastrar;
//   (g) la credencial QR del Mensaje 123 se arrastra igual, desde el código, y su pestaña de nombre la sigue.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:arrastre
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado)
import { createRequire } from 'node:module'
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
const ENTRAR = { admin: 'administración', docente: 'docente', familia: 'familia', alumno: 'estudiante' }
/** Con «Mixta» los inicios van encimados: ahí se revisa el primer listado. */
const RUTAS = {
  deslizables: { admin: ['/admin', '/admin/ajustes'], docente: ['/docente', '/mas'], familia: ['/familia', '/familia/pagos', '/familia/qr'], alumno: ['/alumno', '/mas'] },
  mixta: { admin: ['/admin/aulas'], docente: ['/mas'], familia: ['/familia/pagos'], alumno: ['/mas'] },
}
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let arrastres = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

async function abrir(rol, tema, { ancho = 390, movimiento = 'reduce' } = {}) {
  const dedo = ancho < 1024
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, reducedMotion: movimiento, serviceWorkers: 'block', hasTouch: dedo, isMobile: dedo })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => falla(`${rol} ${tema}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${ENTRAR[rol]}.` }).click()
  await page.waitForSelector('#contenido h1')
  const cdp = dedo ? await ctx.newCDPSession(page) : null
  return { ctx, page, cdp }
}
async function poner(page, vistaTarjetas) {
  await page.evaluate((v) => {
    const k = 'edugrid.demo.db.v1'
    const db = JSON.parse(localStorage.getItem(k))
    db.meta.appearance = { ...db.meta.appearance, vistaTarjetas: v }
    localStorage.setItem(k, JSON.stringify(db))
  }, vistaTarjetas)
  await page.reload()
  await page.waitForSelector('#contenido h1')
}
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))
async function ir(page, ruta) {
  if ((await rutaDe(page)) !== ruta) {
    await page.evaluate((r) => {
      document.querySelector('#contenido').dataset.anterior = ''
      location.hash = r
    }, ruta)
    await page.waitForFunction(() => !!document.querySelector('#contenido:not([data-anterior]) h1'))
  }
  await page.waitForSelector('#contenido .tira[data-arrastre]')
}

/** Número (desde 1) de la tarjeta al frente del primer carrusel. */
const lugar = (page) => page.evaluate(() => parseInt(document.querySelector('#contenido [data-tira-posicion]').textContent))
/** Espera a que la tira esté quieta, sin arrastre y en la parada de la del frente. */
const quieta = (page) =>
  page.waitForFunction(
    () => {
      const ul = document.querySelector('#contenido .tira')
      const r = ul.querySelector(':scope > [data-frente]').getBoundingClientRect()
      const firma = `${ul.scrollLeft} ${ul.offsetHeight} ${scrollY}`
      const igual = ul.dataset.firma === firma
      ul.dataset.firma = firma
      const c = ul.getBoundingClientRect()
      return igual && !('arrastrando' in ul.dataset) && !ul.getAnimations().length && r.left >= c.left - 1 && r.right <= c.right + 1
    },
    null,
    { timeout: 4000, polling: 60 },
  ).then(() => true, () => false)

/** Un punto de la tarjeta al frente que sí se puede tocar, con ella arriba, en medio o abajo de la pantalla. */
const puntoDe = async (page, sel, alto) => {
  const poner = ([s, k]) => {
    const li = document.querySelector('#contenido .tira > [data-frente]')
    const e = s ? [...li.querySelectorAll(`.pila-cuerpo ${s}`)].find((x) => x.getClientRects().length) : li
    if (!e) return null
    const r = e.getBoundingClientRect()
    if (k) scrollBy({ top: r.top + r.height / 2 - innerHeight * k, behavior: 'instant' })
    const q = e.getBoundingClientRect()
    const c = li.getBoundingClientRect()
    return { x: Math.round(c.left + c.width / 2), y: Math.round(q.top + q.height / 2), bien: !!document.elementFromPoint(c.left + c.width / 2, q.top + q.height / 2)?.closest('.tira') }
  }
  const p = await page.evaluate(poner, [sel, alto])
  // Si la página no alcanza a subir o bajar tanto, el punto puede quedar tras un menú: entonces, en medio.
  return p && !p.bien ? page.evaluate(poner, [sel, 0.5]) : p
}

/** Arrastra con el dedo o el ratón por los puntos de `camino` (de 0 a 1) y dice cuánto se movió la tira antes de soltar. */
async function arrastrar({ page, cdp }, p, camino, { pasos = 8, pausa = 8, espera = 0 } = {}) {
  arrastres++
  // Con su hora en cada punto: la velocidad del gesto no depende de qué tan ocupada esté la máquina.
  let hora = Date.now() / 1000
  const x0 = await page.evaluate(() => document.querySelector('#contenido .tira').scrollLeft)
  const toque = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: hora })
  if (cdp) await toque('touchStart', { x: p.x, y: p.y })
  else {
    await page.mouse.move(p.x, p.y)
    await page.mouse.down()
  }
  for (let i = 1; i <= pasos; i++) {
    const [dx, dy] = camino(i / pasos)
    hora += Math.max(pausa, 12) / 1000
    if (cdp) await toque('touchMove', { x: p.x + dx, y: p.y + dy })
    else await page.mouse.move(p.x + dx, p.y + dy)
    await page.waitForTimeout(pausa)
  }
  hora += (espera || 8) / 1000
  if (espera) await page.waitForTimeout(espera)
  const siguio = await page.evaluate(() => document.querySelector('#contenido .tira').scrollLeft)
  if (cdp) await toque('touchEnd')
  else await page.mouse.up()
  return siguio - x0
}
const recto = (dx) => (t) => [dx * t, 0]
const diagonal = (dx, dy) => (t) => [dx * t, dy * t]
/** El pulgar: primero sube 30 px y luego barre de lado. */
const pulgar = (dx) => (t) => [dx * t * t, -30 * Math.min(1, t * 3)]

/** Arrastra y comprueba que queda en `espera`, sin abrir nada. */
async function pasa(s, et, sel, alto, camino, espera, opciones) {
  const { page } = s
  const ruta = await rutaDe(page)
  const p = await puntoDe(page, sel, alto)
  if (!p) return null
  if (!p.bien) return falla(`${et}: no hay dónde tocar ${sel || 'el centro'}`)
  const siguio = await arrastrar(s, p, camino, opciones)
  await page.waitForFunction((n) => parseInt(document.querySelector('#contenido [data-tira-posicion]')?.textContent) === n, espera, { timeout: 1500 }).catch(() => undefined)
  if (!(await quieta(page))) falla(`${et}: la tira no queda en su lugar`)
  if ((await rutaDe(page)) !== ruta || (await page.locator('dialog[open]').count())) {
    falla(`${et}: arrastrar abrió algo (${await rutaDe(page)})`)
    await page.keyboard.press('Escape')
    await ir(page, ruta)
  }
  const n = await lugar(page)
  if (n !== espera) falla(`${et}: queda en ${n} y no en ${espera}`)
  if (ruta === '/familia/qr') {
    const pestana = await page.locator('#contenido [role=tab]').evaluateAll((l) => l.findIndex((e) => e.getAttribute('aria-selected') === 'true') + 1)
    if (pestana !== espera) falla(`${et}: la pestaña de nombre marca ${pestana} y no ${espera}`)
  }
  return siguio
}

async function perfil(rol, tema, sencillo) {
  const et0 = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const s = await abrir(rol, tema)
  const { ctx, page } = s
  if (sencillo) {
    await page.evaluate((r) => (location.hash = r), rol === 'admin' ? '/admin/ajustes' : '/mas')
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  for (const [vista, rutas] of Object.entries(RUTAS)) {
    await poner(page, vista)
    for (const ruta of rutas[rol]) {
      const et = `${et0} ${vista} ${ruta}`
      await ir(page, ruta)
      await quieta(page)
      // (a) De ida con la tarjeta a una altura y de regreso a otra.
      for (const [nombre, sel, ida, vuelta] of [['el centro', '', 0.5, 0.35], ['el título', ':is(h2, h3)', 0.3, 0.7], ['una cifra', '.tabular-nums', 0.65, 0.25], ['un enlace', 'a[href]', 0.5, 0.7], ['un botón', 'button', 0.7, 0.3], ['el código QR', 'svg[role=img]', 0.5, 0.4], ['el código para dictar', '.font-mono', 0.6, 0.3]]) {
        const siguio = await pasa(s, `${et}, desde ${nombre}`, sel, ida, recto(-170), 2)
        if (siguio === null) continue
        if (siguio !== undefined && siguio < 60) falla(`${et}, desde ${nombre}: la tarjeta no sigue al dedo (${Math.round(siguio)} px)`)
        if ((await pasa(s, `${et}, de regreso desde ${nombre}`, sel, vuelta, recto(170), 1)) === null) await pasa(s, `${et}, de regreso desde el centro`, '', vuelta, recto(170), 1)
      }
      // (b) En diagonal y con la curva del pulgar.
      await pasa(s, `${et}, en diagonal`, '', 0.5, diagonal(-150, -120), 2)
      await pasa(s, `${et}, con la curva del pulgar`, '', 0.5, pulgar(170), 1)
      // (c) Corto y lento regresa; corto y rápido cambia.
      await pasa(s, `${et}, corto y lento`, '', 0.5, recto(-60), 1, { espera: 160 })
      await pasa(s, `${et}, corto y rápido`, '', 0.5, recto(-60), 2, { pasos: 5 })
      await pasa(s, `${et}, de regreso`, '', 0.5, recto(170), 1)
      // (d) Vertical: la página se mueve y la tarjeta no. Hacia donde haya página.
      const p = await puntoDe(page, '', 0.5)
      const y = await page.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight])
      const baja = y[1] - y[0] > y[0]
      await arrastrar(s, p, diagonal(-25, baja ? -130 : 130), { pausa: 16 })
      await quieta(page)
      const movio = Math.abs((await page.evaluate(() => scrollY)) - y[0])
      if (Math.max(...[y[0], y[1] - y[0]]) > 60 && movio < 30) falla(`${et}: el gesto vertical no desplaza la página (${movio} px)`)
      if ((await lugar(page)) !== 1) falla(`${et}: el gesto vertical cambió de tarjeta`)
    }
  }
  // (d) Después de tanto arrastre, un toque corto en la del frente abre lo suyo.
  await ir(page, RUTAS.mixta[rol][0])
  await quieta(page)
  const liga = page.locator('#contenido .tira > [data-frente] .pila-cuerpo a[href^="#"]').filter({ visible: true }).first()
  if (await liga.count()) {
    const destino = (await liga.getAttribute('href')).slice(1)
    await liga.tap()
    await page.waitForFunction((r) => location.hash.slice(1) === r, destino, { timeout: 4000 }).catch(() => falla(`${et0}: un toque corto no abre ${destino}`))
  }
  await ctx.close()
  console.log(`✓ ${et0}`)
}

/** (e) y (f): el ratón en la web, «Pagar» con dedo y ratón, y el movimiento. */
async function raton(ancho) {
  const s = await abrir('familia', 'claro', { ancho, movimiento: 'no-preference' })
  const { ctx, page } = s
  await poner(page, 'deslizables')
  await ir(page, '/familia/pagos')
  await quieta(page)
  const et = `familia ${ancho} px`
  const dx = ancho < 1024 ? 170 : 260
  for (const [nombre, sel] of [['la cifra', '[data-por-pagar-de]'], ['«Pagar»', '[data-cargo] button'], ['«Estado de cuenta y facturas»', 'a[href*="/pagos/estado/"]']]) {
    const p = await puntoDe(page, sel, 0.5)
    if (!p) {
      falla(`${et}: la primera tarjeta ya no trae ${nombre}`)
      continue
    }
    // Justo encima del botón, no en el centro de la tarjeta.
    const caja = await page.locator(`#contenido .tira > [data-frente] ${sel}`).first().boundingBox()
    const ruta = await rutaDe(page)
    for (const [d, espera] of [[-dx, 2], [dx, 1]]) {
      await arrastrar(s, d < 0 ? { x: caja.x + caja.width / 2, y: p.y } : await puntoDe(page, '', 0.5), recto(d), { pausa: 14 })
      await page.waitForTimeout(350)
      await quieta(page)
      if ((await lugar(page)) !== espera) falla(`${et}: arrastrar desde ${nombre} queda en ${await lugar(page)} y no en ${espera}`)
      if ((await rutaDe(page)) !== ruta || (await page.locator('dialog[open]').count())) return falla(`${et}: arrastrar desde ${nombre} lo abrió`)
      if (await page.evaluate(() => getSelection().toString().length)) falla(`${et}: arrastrar desde ${nombre} selecciona texto`)
    }
  }
  // «Pagar» con un toque o un clic sigue abriendo su ventana.
  const pagar = page.locator('#contenido .tira > [data-frente] [data-cargo] button').first()
  await (s.cdp ? pagar.tap() : pagar.click())
  await page.locator('dialog[open]').waitFor({ timeout: 4000 }).catch(() => falla(`${et}: «Pagar» ya no abre`))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('dialog[open]'))
  // (f) Al soltar, el resto del camino es suave; con «reducir movimiento», inmediato.
  const alSoltar = async () => {
    await arrastrar(s, await puntoDe(page, '', 0.5), recto(-dx), { pausa: 14 })
    await page.waitForFunction(() => parseInt(document.querySelector('[data-tira-posicion]').textContent) === 2)
    const falta = await page.evaluate(() => {
      const ul = document.querySelector('#contenido .tira')
      return Math.abs(ul.scrollWidth - ul.clientWidth - ul.scrollLeft)
    })
    await quieta(page)
    await arrastrar(s, await puntoDe(page, '', 0.5), recto(dx), { pausa: 14 })
    await page.waitForTimeout(400)
    await quieta(page)
    return falta
  }
  await page.evaluate(() => document.documentElement.classList.add('a11y-sin-movimiento'))
  const falta = await alSoltar()
  if (falta > 2) falla(`${et}: con «reducir movimiento» faltan ${falta} px al soltar`)
  await page.evaluate(() => document.documentElement.classList.remove('a11y-sin-movimiento'))
  // El teclado, después de arrastrar.
  await page.locator('#contenido [data-tira-controles] button').last().focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(400)
  if ((await lugar(page)) !== 2) falla(`${et}: la flecha ya no cambia de tarjeta`)
  await ctx.close()
  console.log(`✓ «Pagar» y estado de cuenta, ${et}`)
}

const roles = process.env.QA_ROL ? [process.env.QA_ROL] : Object.keys(ENTRAR)
const tareas = roles.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((x) => () => perfil(r, t, x))))
if (roles.includes('familia')) tareas.unshift(...[390, 768, 1280].map((a) => () => raton(a)))
// De seis en seis: cada una en su propia ventana.
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(e.stack))
  }),
)
await browser.close()
if (fallas.size) {
  console.error(`\n${fallas.size} fallas del arrastre (Mensaje 124)`)
  process.exit(1)
}
console.log(`\nMensaje 124: ${arrastres} arrastres, todos bien.`)
