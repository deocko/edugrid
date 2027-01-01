// Mensaje 123 — credencial QR deslizable. En la demo, con Familia (dos hijas e hijos) y Estudiante (una credencial), claro y
// oscuro, vista completa y modo sencillo, a 360, 390, 768 y 1280 px, comprueba que:
//   (a) con dos o más, la siguiente se asoma y hay puntos, contador y flechas; se cambia con el dedo hacia los dos lados, con
//       las flechas, tocando la asomada, con las pestañas de nombre y con el teclado, y la pestaña, el contador y «Hoy» van juntos;
//   (b) cada credencial conserva foto o iniciales, nombre, grupo, código para dictar y un QR cuadrado de 232 px que se lee de
//       verdad en una captura de la pantalla, también a medio deslizar;
//   (c) cada una se anuncia con su nombre y posición; el movimiento es suave y, con «reducir movimiento», inmediato;
//   (d) con una sola no hay carrusel ni controles de más, y la pantalla es la de siempre;
//   (e) contraste 4.5:1, sin desbordes y sin tapar el menú ni el chat.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:qr-deslizable
//   (QA_CANAL=chrome usa el Chrome instalado)
import { createRequire } from 'node:module'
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
const RUTA_JSQR = require.resolve('jsqr')
const BASE = process.env.QA_URL ?? 'http://localhost:4186/edugrid/'
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let leidos = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const TIRA = '#contenido .tira-credencial'

async function abrir(rol, tema, { ancho = 390, movimiento = 'reduce', sencillo = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, reducedMotion: movimiento, serviceWorkers: 'block', hasTouch: true })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => falla(`${rol} ${tema}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${rol === 'familia' ? 'familia' : 'estudiante'}.` }).click()
  await page.waitForSelector('#contenido h1')
  if (sencillo) {
    await page.evaluate(() => (location.hash = '/mas'))
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  await page.evaluate((r) => (location.hash = r), rol === 'familia' ? '/familia/qr' : '/alumno/qr')
  await page.getByRole('img', { name: /^Código QR de / }).first().waitFor()
  await page.addScriptTag({ path: RUTA_JSQR })
  return { ctx, page }
}
/** Quieta: la tira no se mueve durante diez cuadros. */
const quieta = (page) =>
  page.evaluate(async () => {
    const x = () => document.querySelector('.tira')?.scrollLeft
    for (let n = 0, antes = x(); n < 10; ) {
      await new Promise(requestAnimationFrame)
      const ahora = x()
      n = ahora === antes ? n + 1 : 0
      antes = ahora
    }
  })
/** Lo que la pantalla dice de la credencial al frente. */
const estado = (page) =>
  page.evaluate(() => {
    const li = document.querySelector('.tira-credencial [data-frente]')
    const ul = li.parentElement
    const r = li.getBoundingClientRect()
    return {
      i: [...ul.children].indexOf(li),
      nombre: li.querySelector('p').textContent,
      pestana: document.querySelector('#contenido [role=tab][aria-selected=true]').textContent,
      posicion: document.querySelector('[data-tira-posicion]').textContent,
      aLaVista: r.left >= -1 && r.right <= innerWidth + 1,
      anuncio: document.querySelector('[data-anuncio-credencial]').textContent,
      foco: !!document.activeElement.closest('.tira-credencial [data-frente]'),
    }
  })
async function debe(page, et, i, nombres, { anuncia = true } = {}) {
  await page.waitForFunction((k) => document.querySelectorAll('.tira-credencial .tira > li')[k]?.hasAttribute('data-frente'), i, { timeout: 4000 }).catch(() => undefined)
  await quieta(page)
  const e = await estado(page)
  if (e.i !== i) return falla(`${et}: queda al frente ${e.nombre} y no ${nombres[i]}`)
  if (!e.aLaVista) falla(`${et}: la credencial de ${e.nombre} no queda completa a la vista`)
  if (!e.nombre.startsWith(e.pestana)) falla(`${et}: la pestaña marca ${e.pestana} y la credencial es de ${e.nombre}`)
  if (e.posicion !== `${i + 1} de ${nombres.length}`) falla(`${et}: el contador dice ${e.posicion}`)
  if (anuncia && e.anuncio !== `Credencial de ${nombres[i]} ${i + 1} de ${nombres.length}`) falla(`${et}: anuncia «${e.anuncio}»`)
}
/** Lee el QR de una captura, como una cámara. */
async function leer(page, img) {
  const datos = (await page.screenshot()).toString('base64')
  return page.evaluate(
    async ([png, c]) => {
      const i = new Image()
      i.src = `data:image/png;base64,${png}`
      await i.decode()
      const l = Object.assign(document.createElement('canvas'), { width: Math.ceil(c.width) + 24, height: Math.ceil(c.height) + 24 })
      const x = l.getContext('2d')
      x.drawImage(i, 12 - c.x, 12 - c.y)
      const d = x.getImageData(0, 0, l.width, l.height)
      return window.jsQR(d.data, d.width, d.height)?.data ?? null
    },
    [datos, await img.boundingBox()],
  )
}
async function completa(page, et, li) {
  const c = await li.evaluate((e) => {
    const svg = e.querySelector('svg[role=img]').getBoundingClientRect()
    const p = [...e.querySelectorAll('p')].map((x) => x.textContent.trim())
    return { ancho: svg.width, alto: svg.height, p, retrato: !!e.querySelector('img, [aria-hidden=true].rounded-full'), corta: e.scrollWidth > e.clientWidth + 1, nombre: e.querySelector('svg[role=img]').getAttribute('aria-label') }
  })
  if (Math.abs(c.ancho - 232) > 0.6 || Math.abs(c.alto - 232) > 0.6) falla(`${et}: el QR mide ${c.ancho} × ${c.alto} px`)
  if (!c.retrato) falla(`${et}: falta la foto o las iniciales`)
  const [nombre, grupo, , codigo] = c.p
  if (!nombre || !grupo || !/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(codigo ?? '')) falla(`${et}: faltan datos (${c.p.join(' | ')})`)
  if (c.nombre !== `Código QR de ${nombre}`) falla(`${et}: el QR se anuncia «${c.nombre}»`)
  if (c.corta) falla(`${et}: la credencial se corta`)
  const svg = li.locator('svg[role=img]')
  await svg.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }))
  const leido = await leer(page, svg)
  if (leido !== `EDUGRID:${codigo?.replace('-', '')}`) falla(`${et}: la cámara lee ${leido} y el código es ${codigo}`)
  else leidos++
}
async function cuidar(page, et) {
  for (const x of await medir(page)) if (x.tipo === 'texto') falla(`${et}: «${x.texto}» da ${x.contraste}:1`)
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (sobra > 0) falla(`${et}: se desborda ${sobra} px`)
  // Al final de la página, todo lo de la credencial se puede ver y nada suyo queda encima del menú ni del chat.
  const tapados = await page.evaluate(() => ['[data-barra-inferior] a', '[data-boton-chat]'].filter((s) => {
    const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length)
    if (!e) return false
    const r = e.getBoundingClientRect()
    return !!document.elementFromPoint(Math.min(innerWidth - 4, r.left + 12), r.top + r.height / 2)?.closest('.tira-credencial')
  }))
  for (const s of tapados) falla(`${et}: la credencial tapa ${s}`)
}
/** Un dedo de verdad: los toques pasan por el navegador, que mueve la tira. */
async function deslizar(page, dx, { soltar = true } = {}) {
  const caja = await page.locator(`${TIRA} .tira`).boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const y = Math.min(caja.y + 120, 600)
  const x = dx < 0 ? caja.x + caja.width * 0.75 : caja.x + caja.width * 0.25
  const dedo = (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] })
  await dedo('touchStart', x)
  for (let i = 1; i <= 10; i++) {
    await dedo('touchMove', x + (dx * i) / 10)
    await page.waitForTimeout(16)
  }
  if (soltar) await dedo('touchEnd')
  return () => dedo('touchEnd')
}

async function familia(tema, sencillo) {
  const et0 = `familia ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const { ctx, page } = await abrir('familia', tema, { sencillo })
  const lis = page.locator(`${TIRA} .tira > li`)
  const nombres = await lis.evaluateAll((l) => l.map((e) => e.querySelector('p').textContent))
  if (nombres.length < 2) falla(`${et0}: la demo tiene ${nombres.length} credenciales`)
  const fin = nombres.length - 1
  const pestanas = page.locator('#contenido [role=tablist]').getByRole('tab')
  if ((await pestanas.count()) !== nombres.length) falla(`${et0}: faltan pestañas de nombre`)
  for (const ancho of [360, 768, 1280, 390]) {
    const et = `${et0} ${ancho} px`
    await page.setViewportSize({ width: ancho, height: 844 })
    await quieta(page)
    await debe(page, `${et} al abrir`, 0, nombres, { anuncia: false })
    const asoma = await lis.nth(1).evaluate((e) => Math.min(innerWidth, e.closest('.tira').getBoundingClientRect().right) - e.getBoundingClientRect().left)
    if (asoma < 24) falla(`${et}: la siguiente solo se asoma ${asoma} px`)
    if (await page.locator(`${TIRA} .tira-punto`).count() !== nombres.length) falla(`${et}: no hay un punto por credencial`)
    for (const i of nombres.keys()) {
      if (i) await page.locator(TIRA).getByRole('button', { name: 'Siguiente' }).click()
      await debe(page, `${et} flecha`, i, nombres, { anuncia: i > 0 })
      await completa(page, `${et} ${nombres[i]}`, lis.nth(i))
      await cuidar(page, `${et} ${nombres[i]}`)
    }
    await pestanas.nth(0).click()
    await debe(page, `${et} pestaña de nombre`, 0, nombres, { anuncia: false })
  }
  // Tocar la asomada la trae; las pestañas también van hacia adelante.
  await lis.nth(1).tap({ position: { x: 12, y: 150 } })
  await debe(page, `${et0} tocar la asomada`, 1, nombres)
  await pestanas.nth(0).tap()
  await debe(page, `${et0} pestaña`, 0, nombres, { anuncia: false })
  await pestanas.nth(fin).tap()
  await debe(page, `${et0} pestaña`, fin, nombres, { anuncia: false })
  await pestanas.nth(0).tap()
  await quieta(page)
  // Teclado: Tab pasa por cada credencial en orden, con su nombre; las flechas también las cambian.
  await page.locator(TIRA).getByRole('button', { name: 'Siguiente' }).focus()
  for (const i of nombres.keys()) {
    await page.keyboard.press('Tab')
    await debe(page, `${et0} Tab`, i, nombres, { anuncia: i > 0 })
    const e = await estado(page)
    if (!e.foco) falla(`${et0}: con Tab, el foco no llega a la credencial de ${nombres[i]}`)
    if (!(await page.locator(TIRA).getByRole('listitem', { name: `${nombres[i]} ${i + 1} de ${nombres.length}` }).count())) falla(`${et0}: la credencial de ${nombres[i]} no dice su nombre`)
  }
  await page.keyboard.press('Home')
  await debe(page, `${et0} Inicio`, 0, nombres)
  await page.keyboard.press('ArrowRight')
  await debe(page, `${et0} flecha del teclado`, 1, nombres)
  await ctx.close()

  // El dedo, con movimiento normal.
  const con = await abrir('familia', tema, { sencillo, movimiento: 'no-preference' })
  const suya = con.page.locator(`${TIRA} .tira > li`)
  await quieta(con.page)
  const levantar = await deslizar(con.page, -90, { soltar: false })
  const medio = await con.page.locator(`${TIRA} .tira`).evaluate((e) => e.scrollLeft)
  if (medio < 20) falla(`${et0}: la credencial no sigue al dedo (${medio} px)`)
  await completa(con.page, `${et0} a medio deslizar`, suya.nth(0)).finally(levantar)
  await quieta(con.page)
  await con.page.locator('#contenido [role=tab]').first().tap()
  await debe(con.page, `${et0} antes del dedo`, 0, nombres, { anuncia: false })
  await deslizar(con.page, -230)
  await debe(con.page, `${et0} dedo a la izquierda`, 1, nombres)
  await deslizar(con.page, 230)
  await debe(con.page, `${et0} dedo a la derecha`, 0, nombres)
  // Suave con movimiento; inmediato si se pide reducirlo.
  const pasos = (p) =>
    p.evaluate(async () => {
      const ul = document.querySelector('.tira')
      const vistos = new Set()
      document.querySelectorAll('#contenido [role=tab]')[1].click()
      for (let i = 0; i < 40; i++) {
        await new Promise(requestAnimationFrame)
        vistos.add(Math.round(ul.scrollLeft))
      }
      return vistos.size
    })
  if ((await pasos(con.page)) < 5) falla(`${et0}: el cambio no es suave`)
  await con.page.emulateMedia({ reducedMotion: 'reduce' })
  await con.page.locator('#contenido [role=tab]').first().click()
  await quieta(con.page)
  const n = await pasos(con.page)
  if (n > 2) falla(`${et0}: con «reducir movimiento» pasa por ${n} posiciones`)
  await con.ctx.close()
  console.log(`· ${et0}`)
}

async function una(tema, sencillo) {
  const et0 = `estudiante ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const { ctx, page } = await abrir('alumno', tema, { sencillo })
  for (const ancho of [360, 768, 1280, 390]) {
    const et = `${et0} ${ancho} px`
    await page.setViewportSize({ width: ancho, height: 844 })
    await quieta(page)
    if (await page.locator('#contenido :is(.tira, [data-tira-controles], [role=tablist])').count()) falla(`${et}: con una sola credencial hay controles de más`)
    const tarjeta = page.locator('#contenido [data-tarjeta-contenido]').first()
    await completa(page, et, tarjeta)
    await cuidar(page, et)
  }
  await ctx.close()
  console.log(`· ${et0}`)
}

const trabajos = ['claro', 'oscuro'].flatMap((t) => [false, true].flatMap((s) => [[`familia ${t} ${s}`, () => familia(t, s)], [`estudiante ${t} ${s}`, () => una(t, s)]]))
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 123: credencial deslizable con dos o más y sin controles con una sola; ${leidos} códigos QR leídos de la pantalla, claro y oscuro, completa y sencilla`)
