// Mensaje 121 — ningún grupo de tarjetas repite color. En la demo, con los cuatro perfiles, claro y oscuro, vista completa
// y modo sencillo, en las cuatro vistas del Mensaje 120, a 390, 768 y 1280 px, comprueba en cada pantalla con grupos que:
//   (a) en una pila o un carrusel no hay dos tarjetas del mismo color; en la pantalla, tampoco mientras alcancen los ocho, y nunca entre
//       dos de junto (al lado, arriba o abajo);
//   (b) cada tarjeta conserva su color al traerla al frente, al cambiar de ancho, al volver y al recargar;
//   (c) título, cifra e ícono contrastan 4.5:1, también en la pestaña que se asoma;
//   (d) con un color fijo, la primera va en el elegido y las demás, en tonos suyos; con «Sin color», en blanco y grises.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:sin-repetir
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m121)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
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
const BASE = process.env.QA_URL ?? 'http://localhost:4186/edugrid/'
const FOTOS = process.env.QA_FOTOS === '1'
if (FOTOS) mkdirSync('qa-output/m121', { recursive: true })
const ENTRAR = { admin: 'administración', docente: 'docente', familia: 'familia', alumno: 'estudiante' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/avisos', '/admin/aulas', '/admin/escuela', '/admin/calendario', '/pagos'],
  docente: ['/docente', '/mas', '/avisos', '/modulo/campus'],
  familia: ['/familia', '/mas', '/avisos', '/familia/pagos', '/familia/calendario', '/modulo/campus'],
  alumno: ['/alumno', '/mas', '/avisos', '/modulo/campus'],
}
const FIJO = '#c93a82'
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let revisadas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
/** Espera a que las pilas acaben de acomodarse (al cambiar el ancho se reparten en otras columnas): seis cuadros iguales. */
const quieta = (page) =>
  page.evaluate(async () => {
    const como = () => [...document.querySelectorAll('#contenido :is([data-pila], .tira)')].map((p) => [...p.children].map((e) => e.dataset.piezaPila + (e.hasAttribute('data-frente') ? '*' : '')).join()).join('|') + innerWidth
    for (let iguales = 0, antes = como(); iguales < 6; ) {
      await new Promise(requestAnimationFrame)
      const ahora = como()
      iguales = ahora === antes ? iguales + 1 : 0
      antes = ahora
    }
  })

async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta)
  await quieta(page)
}
/** La escuela de la demo vive en el navegador: se cambia lo guardado, como lo haría Marca. */
async function marca(page, look) {
  await page.evaluate((l) => {
    const k = 'edugrid.demo.db.v1'
    const db = JSON.parse(localStorage.getItem(k))
    db.meta.appearance = { ...db.meta.appearance, ...l }
    localStorage.setItem(k, JSON.stringify(db))
  }, look)
  await page.reload()
  await page.waitForSelector('#contenido h1')
  await page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important }' })
}

/** Trae una tarjeta al frente como lo hace una persona: tocando lo que se asoma o, en un carrusel, con «Siguiente». */
async function alFrente(page, id) {
  const li = page.locator(`#contenido [data-pieza-pila="${id}"]`)
  const delante = () => li.evaluate((e) => e.parentElement.querySelector(':scope > [data-frente]').dataset.piezaPila)
  for (let i = 0; i < 9; i++) {
    const antes = await delante()
    if (antes === id) return
    const tira = page.locator('#contenido [data-tira]').filter({ has: page.locator(`[data-pieza-pila="${id}"]`) })
    if (await tira.count()) await tira.getByRole('button', { name: 'Siguiente' }).click()
    else await li.click({ position: { x: 110, y: 24 } })
    // Hasta que cambie: un segundo toque antes de tiempo abriría la tarjeta.
    await li.evaluate(async (e, a) => {
      while (e.parentElement.querySelector(':scope > [data-frente]').dataset.piezaPila === a) await new Promise(requestAnimationFrame)
    }, antes)
    await quieta(page)
    // Dos toques seguidos abren la tarjeta (Mensaje 119): el siguiente espera a que pase ese lapso.
    if (!(await tira.count())) await page.waitForTimeout(420)
  }
  falla(`«${id}» no pasa al frente`)
}

/** Corre en el navegador: las tarjetas de los grupos en el orden de la pantalla, con su color y su contraste. */
const leer = () => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgb = (c) => {
    cv.clearRect(0, 0, 1, 1)
    cv.fillStyle = c
    cv.fillRect(0, 0, 1, 1)
    return [...cv.getImageData(0, 0, 1, 1).data]
  }
  const lum = (c) => rgb(c).slice(0, 3).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  const cr = (a, b) => ((x, y) => (x + 0.05) / (y + 0.05))(...[lum(a), lum(b)].sort((m, n) => n - m))
  const TARJETA = '.solido, .mosaico, .card-tint, [data-tarjeta-hijo]'
  const zona = document.querySelector('#contenido')
  const pilas = [...zona.querySelectorAll('[data-pila], [data-tira] > .tira')]
  const piezas = pilas.length
    ? pilas.flatMap((p) => [...p.children])
    : [...zona.querySelectorAll(':is([data-grupo-tarjetas], [data-accesos-rapidos]) :is(.solido, .mosaico, .card-tint, [data-tarjeta-hijo])')].filter((e) => !e.parentElement.closest(TARJETA))
  return piezas
    .filter((e) => e.getClientRects().length)
    .map((e) => {
      const pestana = e.querySelector(':scope > [data-pestana]')
      let cuerpo = pestana ?? (e.matches(TARJETA) ? e : e.querySelector(TARJETA))
      // La tarjeta de cada hija o hijo lleva su color en el encabezado.
      if (cuerpo.matches('[data-tarjeta-hijo]')) cuerpo = cuerpo.querySelector('.solido')
      const fondo = getComputedStyle(cuerpo).backgroundColor
      const r = e.getBoundingClientRect()
      const nombre = (pestana?.querySelector('.pestana-titulo') ?? cuerpo.querySelector('h2') ?? cuerpo).textContent.replace(/\s+/g, ' ').trim().slice(0, 40)
      const malos = []
      if (pestana)
        for (const t of pestana.querySelectorAll('.pestana-titulo, .pestana-dato, .pestana-dato *')) {
          if (![...t.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue
          let f = t
          while (getComputedStyle(f).backgroundColor === 'rgba(0, 0, 0, 0)') f = f.parentElement
          const c = cr(getComputedStyle(t).color, getComputedStyle(f).backgroundColor)
          if (c < 4.5) malos.push(`«${t.textContent.trim()}» da ${c.toFixed(2)}:1 en su pestaña`)
        }
      const icono = pestana ? pestana.querySelector('.caja-icono') : cuerpo.querySelector('[data-icono-gigante]')
      if (icono) {
        const suyo = pestana ? getComputedStyle(icono).backgroundColor : fondo
        const c = Math.max(...[...icono.querySelectorAll('path, rect, circle')].map((p) => getComputedStyle(p).fill).filter((x) => x !== 'none').map((x) => cr(x, suyo)))
        if (c < 4.5) malos.push(`su ícono da ${c.toFixed(2)}:1`)
      }
      return { id: e.dataset.piezaPila ?? nombre, nombre, fondo: rgb(fondo).join(), pila: pilas.indexOf(e.parentElement), caja: [r.left, r.top, r.right, r.bottom], malos }
    })
}
/** (a) Ninguna repetida donde no debe. */
function repetidas(l) {
  const malos = []
  l.forEach((a, i) => {
    malos.push(...a.malos.map((m) => `«${a.nombre}»: ${m}`))
    l.slice(0, i).forEach((b, j) => {
      if (a.fondo !== b.fondo) return
      const [x, y] = [a.caja, b.caja]
      const lejos = Math.max(Math.max(x[0], y[0]) - Math.min(x[2], y[2]), Math.max(x[1], y[1]) - Math.min(x[3], y[3]))
      if (l.length <= 8) malos.push(`«${a.nombre}» y «${b.nombre}» llevan el mismo color en la pantalla`)
      else if (i - j < 8 || (a.pila >= 0 && a.pila === b.pila)) malos.push(`«${a.nombre}» y «${b.nombre}» llevan el mismo color en su grupo`)
      else if (a.pila < 0 && lejos < 30) malos.push(`«${a.nombre}» y «${b.nombre}» quedan juntas con el mismo color`)
    })
  })
  return malos
}
const mapa = (l) => JSON.stringify(Object.fromEntries(l.map((t) => [t.id, t.fondo]).sort()))

async function perfil(rol, tema, sencillo) {
  const et0 = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', deviceScaleFactor: FOTOS ? 2 : 1 })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (e) => falla(`${et0}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${ENTRAR[rol]}.` }).click()
  await page.waitForSelector('#contenido h1')
  if (sencillo) {
    await ir(page, RUTAS[rol][1])
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  const enPila = new Map()
  const VISTAS = [...['encimadas', 'normales', 'deslizables', 'mixta'].map((v) => [v, v, 'seccion']), ['color fijo', 'encimadas', FIJO], ['sin color', 'encimadas', 'blanco']]
  for (const [vista, vistaTarjetas, cards] of VISTAS) {
    await marca(page, { vistaTarjetas, cards })
    const principal = ['encimadas', 'normales', 'deslizables'].includes(vista)
    for (const [n, ruta] of RUTAS[rol].entries()) {
      const et = `${et0}, ${vista} ${ruta}`
      await ir(page, ruta)
      let antes = ''
      for (const ancho of principal ? [768, 1280, 390] : [390]) {
        await page.setViewportSize({ width: ancho, height: 844 })
        await quieta(page)
        const l = await page.evaluate(leer)
        if (!l.length && n < 2) falla(`${et} ${ancho} px: no hay tarjetas que revisar`)
        revisadas += l.length
        for (const m of repetidas(l)) falla(`${et} ${ancho} px: ${m}`)
        if (antes && mapa(l) !== antes) falla(`${et} ${ancho} px: los colores cambian con el ancho`)
        antes = mapa(l)
        if (FOTOS && ancho !== 768) await page.screenshot({ path: `qa-output/m121/${et.replace(/[ ,/]+/g, '-')}-${ancho}.png`, fullPage: true })
      }
      for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
      const l = await page.evaluate(leer)
      if (vista === 'color fijo' && l.length && !l.some((t) => t.fondo === '201,58,130,255')) falla(`${et}: ninguna tarjeta va en el color que eligió la escuela`)
      if (vista === 'encimadas') enPila.set(ruta, l.map((t) => t.fondo).join(' '))
      if (cards === 'seccion' && l.map((t) => t.fondo).join(' ') !== enPila.get(ruta)) falla(`${et}: los colores no son los de las encimadas`)
      // (b) Cada una al frente, y de regreso a la pantalla, sin cambiar de color.
      if (n > 1 || !['encimadas', 'deslizables'].includes(vista)) continue
      for (const t of l) {
        await alFrente(page, t.id)
        const ahora = await page.evaluate(leer)
        if (mapa(ahora) !== antes) falla(`${et}: los colores cambian al traer «${t.nombre}» al frente`)
        for (const m of repetidas(ahora)) falla(`${et}, con «${t.nombre}» al frente: ${m}`)
      }
      for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
      await ir(page, '/perfil')
      await ir(page, ruta)
      if (mapa(await page.evaluate(leer)) !== antes) falla(`${et}: los colores cambian al volver a la pantalla`)
      await page.reload()
      await page.waitForSelector('#contenido h1')
      await ir(page, ruta)
      if (mapa(await page.evaluate(leer)) !== antes) falla(`${et}: los colores cambian al recargar`)
    }
  }
  await ctx.close()
  console.log(`· ${et0}`)
}

const roles = (process.env.QA_ROL ?? Object.keys(ENTRAR).join()).split(',')
const trabajos = roles.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [`${r} ${t} ${s ? 'sencillo' : 'completa'}`, () => perfil(r, t, s)])))
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')}`))
}
const t0 = Date.now()
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 121: ${revisadas} tarjetas en los cuatro perfiles sin repetir color en su grupo, claro y oscuro, completa y sencilla, en las cuatro vistas`)
