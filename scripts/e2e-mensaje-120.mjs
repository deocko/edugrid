// Mensaje 120 — vista de tarjetas: normales, encimadas, deslizables o mixta. En la demo, con los cuatro perfiles, claro y
// oscuro, vista completa y modo sencillo, comprueba que:
//   (a) en las cuatro vistas cada pantalla ofrece los mismos enlaces y botones, con contraste 4.5:1, sin desbordes a 360,
//       390, 768 y 1280 px y sin tapar los menús ni el chat;
//   (b) en los carruseles, una tarjeta va al frente, completa, y la de junto se asoma 32 px o más, con 44 para el toque; los botones las recorren
//       todas en orden, con su posición a la vista y anunciada;
//   (c) tocar la asomada la trae al frente sin cambiar de pantalla; tocar la del frente abre su destino, y al volver sigue ahí;
//   (d) con teclado: Tab las recorre en su orden y siempre se ven; las flechas, Inicio y Fin cambian de tarjeta; Enter abre;
//   (e) se desliza con el dedo; el cambio es suave y, con «reducir movimiento» (del sistema o de la app), inmediato;
//   (f) con contraste alto y letra muy grande se ven completas;
//   (g) en Marca se elige entre las cuatro, con vista previa, queda en bitácora y se hereda lo que ya estaba guardado.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:vistas
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado; las capturas quedan en qa-output/m120)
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
const SALIDA = 'qa-output/m120'
mkdirSync(SALIDA, { recursive: true })
const ENTRAR = { admin: 'administración', docente: 'docente', familia: 'familia', alumno: 'estudiante' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/avisos', '/admin/aulas', '/admin/escuela', '/admin/calendario'],
  docente: ['/docente', '/mas', '/avisos'],
  familia: ['/familia', '/mas', '/avisos', '/familia/pagos', '/familia/calendario'],
  alumno: ['/alumno', '/mas', '/avisos'],
}
/** Pantallas que con la semilla de la demo siempre tienen dos tarjetas o más. */
const CON_VARIAS = new Set(['/admin', '/docente', '/familia', '/alumno', '/mas', '/admin/ajustes', '/admin/aulas', '/admin/escuela', '/familia/pagos'])
const VISTAS = ['normales', 'encimadas', 'deslizables', 'mixta']
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let recorridas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))

async function abrir(rol, tema, { ancho = 390, movimiento = 'reduce' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, reducedMotion: movimiento, serviceWorkers: 'block', hasTouch: ancho < 1024 })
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
  return { ctx, page }
}
/** Cambia de pantalla con `accion` y espera a que la nueva esté puesta. */
async function abre(page, ruta, accion) {
  await page.evaluate(() => (document.querySelector('#contenido').dataset.anterior = ''))
  await accion()
  await page.waitForFunction((r) => location.hash.slice(1) === r && !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta, { timeout: 10_000 })
  await cuadros(page)
}
const ir = async (page, ruta) => {
  if ((await rutaDe(page)) !== ruta) await abre(page, ruta, () => page.evaluate((r) => (location.hash = r), ruta))
}
/** La escuela de la demo vive en el navegador: se cambia lo guardado, como lo haría Marca. */
async function poner(page, guardado) {
  await page.evaluate((g) => {
    const k = 'edugrid.demo.db.v1'
    const db = JSON.parse(localStorage.getItem(k))
    db.meta.appearance = { ...db.meta.appearance, ...g }
    localStorage.setItem(k, JSON.stringify(db))
  }, guardado)
  await page.reload()
  await page.waitForSelector('#contenido h1')
  await cuadros(page)
}

/** Lo que ofrece la pantalla, sin los botones del carrusel. */
const ofrece = () => {
  // Lo mismo que oye el lector de pantalla: ni iniciales ni la cifra que la cabeza de la tarjeta repite sin mostrarla (Mensaje 122).
  const seOye = (e) => {
    const c = e.cloneNode(true)
    for (const x of c.querySelectorAll('[aria-hidden="true"]')) x.remove()
    return c.textContent
  }
  return [...document.querySelectorAll('#contenido :is(a[href], button)')]
    .filter((e) => e.getClientRects().length && !e.closest('[data-tira-controles]'))
    .map((e) => `${e.getAttribute('href') ?? 'botón'} ${(e.getAttribute('aria-label') ?? seOye(e)).replace(/\s+/g, ' ').trim()}`)
    .sort()
}

/** Corre en el navegador: desbordes, menús y chat, y los carruseles a la vista. */
const revisar = (minimo) => {
  const malos = []
  const nombreDe = (li) => li.getAttribute('aria-labelledby').split(' ').map((i) => document.getElementById(i)?.textContent).join(', ')
  if (document.documentElement.scrollWidth > innerWidth + 1) malos.push(`se desborda a ${document.documentElement.scrollWidth} px`)
  for (const s of ['[data-barra-inferior] a', '[data-boton-chat]', '[data-marco] header.sticky a']) {
    const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length)
    if (!e) continue
    const r = e.getBoundingClientRect()
    if (document.elementFromPoint(Math.min(innerWidth - 4, r.left + Math.min(r.width, innerWidth - r.left) / 2), r.top + r.height / 2)?.closest('[data-pilas]')) malos.push(`las tarjetas tapan ${s}`)
  }
  for (const tira of document.querySelectorAll('#contenido [data-tira]')) {
    const ul = tira.querySelector('.tira')
    const lis = [...ul.children]
    if (lis.length < 2 || lis.length > 8) malos.push(`un carrusel de ${lis.length}`)
    const i = lis.findIndex((x) => x.hasAttribute('data-frente'))
    if (lis.filter((x) => x.hasAttribute('data-frente')).length !== 1) malos.push('un carrusel sin una sola tarjeta al frente')
    const caja = ul.getBoundingClientRect()
    const r = lis[i].getBoundingClientRect()
    const nombre = `«${nombreDe(lis[i])}»`
    if (r.left < caja.left - 1 || r.right > Math.min(caja.right, innerWidth) + 1) malos.push(`${nombre} al frente no se ve completa a lo ancho (${Math.round(r.left)} a ${Math.round(r.right)})`)
    const c = lis[i].firstElementChild
    if (c.scrollWidth > c.clientWidth + 1) malos.push(`el contenido de ${nombre} no cabe a lo ancho (${c.scrollWidth} de ${c.clientWidth})`)
    if (r.bottom > caja.bottom + 1) malos.push(`${nombre} al frente queda cortada abajo`)
    // La de junto (la siguiente; en la última, la anterior) se asoma lo suficiente para tocarla.
    const otra = (lis[i + 1] ?? lis[i - 1]).firstElementChild.getBoundingClientRect()
    const asoma = Math.min(otra.right, caja.right, innerWidth) - Math.max(otra.left, caja.left, 0)
    if (asoma < 32) malos.push(`junto a ${nombre} solo se asoman ${Math.round(asoma)} px`)
    for (const b of tira.querySelectorAll('[data-tira-controles] button')) {
      const q = b.getBoundingClientRect()
      if (Math.min(q.width, q.height) < minimo - 0.5) malos.push(`un botón del carrusel mide ${q.width} × ${q.height}`)
    }
    const barra = tira.querySelector('[data-tira-controles]')
    if (barra.scrollWidth > barra.clientWidth + 1) malos.push('los controles del carrusel no caben')
    lis.forEach((li, k) => {
      if (!/^\S.*, \d+ de \d+$/s.test(nombreDe(li)) || !nombreDe(li).endsWith(`, ${k + 1} de ${lis.length}`)) malos.push(`una tarjeta sin nombre ni posición: ${nombreDe(li)}`)
    })
  }
  return [...new Set(malos)]
}

/** Espera a que una tarjeta esté al frente y la tira quieta. */
const alFrente = (page, id) => page.waitForFunction((x) => !!document.querySelector(`#contenido [data-pieza-pila="${CSS.escape(x)}"][data-frente]`), id, { timeout: 3000 }).then(() => cuadros(page)).then(() => true, () => false)

/** (b), (c) y (d) en los carruseles de una pantalla. */
async function carruseles(page, et, ruta) {
  await ir(page, ruta)
  const pieza = (id) => page.locator(`#contenido [data-pieza-pila="${id}"]`)
  const tiras = await page.locator('#contenido [data-tira]').evaluateAll((l) =>
    l.map((t) =>
      [...t.querySelectorAll('.tira > li')].map((e) => {
        const ligas = [...e.querySelectorAll(':scope > .pila-cuerpo a[href^="#"]')]
        return { id: e.dataset.piezaPila, nombre: document.getElementById(e.getAttribute('aria-labelledby').split(' ')[0]).textContent, destino: ligas[0]?.getAttribute('href').slice(1) }
      }),
    ),
  )
  for (const [k, ts] of tiras.entries()) {
    const tira = page.locator('#contenido [data-tira]').nth(k)
    for (const [i, t] of ts.entries()) {
      const donde = `${et} ${ruta} «${t.id}»`
      // (b) Con el botón «Siguiente», una por una.
      if (i) await tira.getByRole('button', { name: 'Siguiente' }).click()
      if (!(await alFrente(page, t.id))) return falla(`${donde}: «Siguiente» no la trae al frente`)
      recorridas++
      for (const m of await page.evaluate(revisar, 44)) falla(`${donde}: ${m}`)
      if ((await tira.locator('[data-tira-posicion]').innerText()) !== `${i + 1} de ${ts.length}`) falla(`${donde}: la posición no dice ${i + 1} de ${ts.length}`)
      if (i) {
        const anuncios = (await page.locator('#contenido [data-anuncio-pila][role=status]').allTextContents()).join()
        if (!anuncios.includes(`«${t.nombre}» ya está al frente.`) || !anuncios.includes(`${i + 1} de ${ts.length}`)) falla(`${donde}: no anuncia su nombre y posición (${anuncios})`)
      }
      // (c) La del frente abre lo suyo; al volver sigue al frente.
      if (!t.destino) continue
      const liga = pieza(t.id).locator('.pila-cuerpo a[href^="#"]').first()
      // Como una persona: si quedó detrás del menú de abajo, primero desplaza la página.
      await liga.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }))
      await abre(page, t.destino, () => liga.tap()).catch(() => falla(`${donde}: tocarla al frente no abre ${t.destino}`))
      await ir(page, ruta)
      if (!(await alFrente(page, t.id))) falla(`${donde}: al volver ya no está al frente`)
      for (const m of await page.evaluate(revisar, 44)) falla(`${donde}, al volver: ${m}`)
    }
    // En los extremos el botón no hace nada, pero sigue ahí y conserva el foco.
    const sig = tira.getByRole('button', { name: 'Siguiente' })
    if ((await sig.getAttribute('aria-disabled')) !== 'true') falla(`${et} ${ruta}: «Siguiente» no avisa que es la última`)
    // (d) Inicio, flechas y Fin desde los controles.
    await sig.focus()
    for (const [tecla, i] of [['Home', 0], ['ArrowRight', 1], ['ArrowLeft', 0]]) {
      await page.keyboard.press(tecla)
      if (!(await alFrente(page, ts[i].id))) falla(`${et} ${ruta}: con ${tecla} no llega «${ts[i].id}»`)
    }
    // (c) Tocar la parte asomada de la siguiente, de verdad con el dedo.
    const r = await pieza(ts[1].id).evaluate((e) => {
      const ul = e.parentElement
      ul.scrollIntoView({ block: 'center', behavior: 'instant' })
      // Con una tarjeta más alta que la pantalla, al centrarla su orilla de arriba queda detrás del encabezado.
      if (e.getBoundingClientRect().top < 120) window.scrollBy({ top: e.getBoundingClientRect().top - 200, behavior: 'instant' })
      const q = e.getBoundingClientRect()
      return { x: q.left + Math.min(20, (Math.min(ul.getBoundingClientRect().right, innerWidth) - q.left) / 2), y: q.top + Math.min(30, q.height / 2) }
    })
    await cuadros(page)
    await page.touchscreen.tap(r.x, r.y)
    if (!(await alFrente(page, ts[1].id))) falla(`${et} ${ruta}: tocar la asomada «${ts[1].id}» no la trae al frente`)
    if ((await rutaDe(page)) !== ruta) {
      falla(`${et} ${ruta}: tocar la asomada «${ts[1].id}» cambió de pantalla`)
      await ir(page, ruta)
    }
    await tira.getByRole('button', { name: 'Anterior' }).click()
    await alFrente(page, ts[0].id)
  }
  // (d) Tab las recorre todas en su orden y el foco siempre está en la del frente, a la vista.
  await page.waitForTimeout(420) // Lo que tarda en cerrarse el toque anterior.
  const orden = tiras.flat().map((t) => t.id)
  await page.locator('#contenido').focus()
  const visto = []
  for (let i = 0; i < 200 && visto.length < orden.length; i++) {
    await page.keyboard.press('Tab')
    await cuadros(page)
    const f = await page.evaluate(() => {
      const a = document.activeElement
      const li = a.closest('[data-pieza-pila]')
      const r = a.getBoundingClientRect()
      return li && { id: li.dataset.piezaPila, seVe: li.hasAttribute('data-frente') && r.left >= -1 && r.right <= innerWidth + 1 && r.bottom > 0 && r.top < innerHeight }
    })
    if (!f) continue
    if (!f.seVe) falla(`${et} ${ruta}: con Tab, «${f.id}» recibe el foco y no se ve`)
    if (visto.at(-1) !== f.id) visto.push(f.id)
  }
  if (visto.join() !== orden.join()) falla(`${et} ${ruta}: con Tab se recorre ${visto} y no ${orden}`)
  // Flecha con el foco dentro de una tarjeta: el foco pasa a la nueva y Enter la abre.
  const [a, b] = tiras.flatMap((ts) => ts.slice(1).map((t, i) => [ts[i], t])).find(([, t]) => t.destino) ?? []
  if (!a) return
  const foco = pieza(a.id).locator('.pila-cuerpo :is(a[href], button)').first()
  if (!(await foco.count())) return
  await foco.focus()
  await alFrente(page, a.id)
  await page.keyboard.press('ArrowRight')
  if (!(await alFrente(page, b.id)) || !(await pieza(b.id).evaluate((e) => e.contains(document.activeElement)))) falla(`${et} ${ruta}: la flecha no lleva el foco a «${b.id}»`)
  else if (await pieza(b.id).evaluate((e) => document.activeElement.matches('a[href^="#"]'))) {
    const destino = await page.evaluate(() => document.activeElement.getAttribute('href').slice(1))
    await abre(page, destino, () => page.keyboard.press('Enter')).catch(() => falla(`${et} ${ruta}: Enter en «${b.id}» no abre ${destino}`))
  }
}

async function perfil(rol, tema, sencillo) {
  const et0 = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const { ctx, page } = await abrir(rol, tema)
  if (sencillo) {
    await ir(page, RUTAS[rol][1])
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  const normal = new Map()
  for (const vista of VISTAS) {
    const et = `${et0} ${vista}`
    await poner(page, { vistaTarjetas: vista })
    for (const ruta of RUTAS[rol]) {
      await ir(page, ruta)
      const inicio = ruta === RUTAS[rol][0]
      const acomodo = vista !== 'mixta' ? vista : inicio ? 'encimadas' : 'deslizables'
      // (a) Cada pantalla va en la vista elegida y ofrece lo mismo.
      const hay = await page.evaluate(() => ({ encimadas: document.querySelectorAll('#contenido [data-pila]').length, deslizables: document.querySelectorAll('#contenido [data-tira]').length }))
      for (const v of ['encimadas', 'deslizables']) if (v !== acomodo ? hay[v] : !hay[v] && CON_VARIAS.has(ruta)) falla(`${et} ${ruta}: debe ir en ${acomodo} y hay ${JSON.stringify(hay)}`)
      const que = await page.evaluate(ofrece)
      if (vista === 'normales') normal.set(ruta, que)
      else if (que.join('\n') !== normal.get(ruta).join('\n')) falla(`${et} ${ruta}: falta ${normal.get(ruta).filter((x) => !que.includes(x)).slice(0, 3)} y sobra ${que.filter((x) => !normal.get(ruta).includes(x)).slice(0, 3)}`)
      for (const ancho of [360, 768, 1280, 390]) {
        await page.setViewportSize({ width: ancho, height: 844 })
        await cuadros(page)
        for (const m of await page.evaluate(revisar, sencillo ? 56 : 44)) falla(`${et} ${ancho} px ${ruta}: ${m}`)
      }
      for (const x of (await medir(page, { estricto: '[data-tira-controles]' })).filter((v) => v.tipo === 'texto' || v.min === 4.5)) falla(`${et} ${ruta}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
      if (inicio || (vista === 'mixta' && ruta === RUTAS[rol][1])) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}${ruta.replaceAll('/', '-')}.png`, fullPage: true })
    }
    // (b) a (d): en «Deslizables», el inicio y «Más» o Configuración; en «Mixta», un listado.
    if (vista === 'deslizables') for (const ruta of RUTAS[rol].slice(0, 2)) await carruseles(page, et, ruta)
    if (vista === 'mixta' && rol === 'admin') await carruseles(page, et, '/admin/aulas')
    // (f) Contraste alto y letra muy grande.
    if (vista !== 'deslizables') continue
    await ir(page, RUTAS[rol][0])
    await page.evaluate(() => document.documentElement.classList.add('a11y-contraste', 'a11y-letra-muy-grande'))
    for (const ancho of [360, 390]) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await page.waitForTimeout(150) // El carrusel se vuelve a acomodar al cambiar de ancho.
      for (const m of await page.evaluate(revisar, 44)) falla(`${et} contraste alto y letra muy grande, ${ancho} px: ${m}`)
    }
    const punto = await page.locator('.tira-punto[data-aqui]').first().evaluate((e) => getComputedStyle(e).backgroundColor)
    if (punto !== 'rgb(255, 255, 255)') falla(`${et}: el contraste alto no manda en el carrusel (${punto})`)
    for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et} contraste alto: «${x.texto}» da ${x.contraste}:1`)
  }
  await ctx.close()
  console.log(`✓ ${et0}: las cuatro vistas`)
}

/** (e) Con el dedo, y con y sin movimiento. */
async function movimiento(rol) {
  const { ctx, page } = await abrir(rol, 'claro', { movimiento: 'no-preference' })
  await poner(page, { vistaTarjetas: 'deslizables' })
  await ir(page, RUTAS[rol][1])
  const tira = page.locator('#contenido [data-tira]').first()
  const ul = tira.locator('.tira')
  const lugar = () => tira.locator('[data-tira-posicion]').innerText()
  const pos = () => ul.evaluate((e) => e.scrollLeft)
  await ul.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // El dedo, de derecha a izquierda y de regreso.
  const cdp = await ctx.newCDPSession(page)
  const c = await ul.boundingBox()
  for (const [dx, espera] of [[-200, 2], [-200, 3], [200, 2]]) {
    const x = dx < 0 ? c.x + c.width - 90 : c.x + 90
    const toque = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await toque('touchStart', { x, y: c.y + 60 })
    for (let i = 1; i <= 12; i++) {
      await toque('touchMove', { x: x + (dx * i) / 12, y: c.y + 60 })
      await page.waitForTimeout(14)
    }
    await toque('touchEnd')
    await page.waitForFunction((n) => document.querySelector('[data-tira-posicion]').textContent.startsWith(`${n} de`), espera, { timeout: 4000 }).catch(() => undefined)
    await page.waitForTimeout(700) // Lo que tarda en quedar quieta.
    if (!(await lugar()).startsWith(`${espera} de`)) falla(`${rol}: al deslizar con el dedo queda en ${await lugar()} y no en ${espera}`)
    if ((await rutaDe(page)) !== RUTAS[rol][1]) return falla(`${rol}: deslizar cambió de pantalla`)
  }
  await page.waitForTimeout(700)
  for (const m of await page.evaluate(revisar, 44)) falla(`${rol}, después de deslizar: ${m}`)
  /** ¿Cuánto avanzó en el primer cuadro y cuánto al final? */
  const cambio = async (nombre) => {
    const antes = await pos()
    const [luego, n] = await tira.getByRole('button', { name: nombre }).evaluate(async (b) => {
      b.click()
      await new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))
      const u = b.closest('[data-tira]').querySelector('.tira')
      return [u.scrollLeft, u.getAnimations().length]
    })
    await page.waitForTimeout(1000)
    const fin = await pos()
    return { inmediato: Math.abs(luego - fin) < 2 && !n, total: Math.abs(fin - antes) }
  }
  // Un toque que empieza en la asomada no la abre, aunque la tira la ponga al frente antes de soltar.
  const ruta = await rutaDe(page)
  const otra = tira.locator('.tira > li[data-frente] + li')
  const id = await otra.getAttribute('data-pieza-pila')
  await otra.evaluate((e) => e.querySelector('a').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })))
  await ul.evaluate((e) => e.scrollBy({ left: 300, behavior: 'instant' }))
  const li = tira.locator(`[data-pieza-pila="${id}"][data-frente]`)
  await li.waitFor()
  await li.locator('a').first().evaluate((a) => a.click())
  await cuadros(page)
  if ((await rutaDe(page)) !== ruta) return falla(`${rol}: un toque con la tira en movimiento abre la tarjeta que se asomaba`)
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup')))
  await tira.getByRole('button', { name: 'Anterior' }).click()
  await page.waitForTimeout(1000)
  const con = await cambio('Siguiente')
  if (con.inmediato || con.total < 200) falla(`${rol}: el cambio no se desliza (${JSON.stringify(con)})`)
  await page.evaluate(() => document.documentElement.classList.add('a11y-sin-movimiento'))
  const app = await cambio('Anterior')
  if (!app.inmediato || app.total < 200) falla(`${rol}: con «reducir movimiento» de la app, el cambio no es inmediato (${JSON.stringify(app)})`)
  await page.evaluate(() => document.documentElement.classList.remove('a11y-sin-movimiento'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sistema = await cambio('Siguiente')
  if (!sistema.inmediato || sistema.total < 200) falla(`${rol}: con el movimiento reducido del sistema, el cambio no es inmediato (${JSON.stringify(sistema)})`)
  await ctx.close()
  console.log(`✓ dedo y movimiento, ${rol}`)
}

/** (g) Configuración → Marca. */
async function marca(tema) {
  const { ctx, page } = await abrir('admin', tema, { ancho: 1280 })
  const caja = page.locator('[data-vista-tarjetas]')
  const opcion = (n) => caja.getByRole('radio', { name: n, exact: true })
  const enUso = async () => (await caja.locator('[role=radio][aria-checked=true]').evaluateAll((l) => l.map((e) => e.dataset.vista))).join()
  const debe = (que, es, esperado) => es === esperado || falla(`Marca ${tema}, ${que}: ${es} y debe ser ${esperado}`)
  await ir(page, '/admin/configuracion')
  debe('sin elección', await enUso(), 'encimadas')
  // Lo guardado antes de este cambio.
  await poner(page, { pestanas: false })
  debe('si estaban apagadas', await enUso(), 'normales')
  await poner(page, { pestanas: true })
  debe('si estaban encendidas', await enUso(), 'encimadas')
  for (const [nombre, id] of [['Normales', 'normales'], ['Deslizables', 'deslizables'], ['Mixta', 'mixta'], ['Encimadas', 'encimadas']]) {
    if ((await opcion(nombre).locator(`[data-previa-pestanas=${id}]`).count()) !== 2) falla(`Marca: «${nombre}» no trae su vista previa en claro y oscuro`)
    await opcion(nombre).click()
    await caja.getByText(`Guardado: ${nombre}`).waitFor()
    debe(nombre, await enUso(), id)
    await page.reload()
    await opcion(nombre).waitFor()
    debe(`${nombre} al recargar`, await enUso(), id)
  }
  for (const ancho of [360, 390, 768, 1280]) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await cuadros(page)
    for (const m of await page.evaluate(revisar, 44)) falla(`Marca ${tema} ${ancho} px: ${m}`)
    await caja.screenshot({ path: `${SALIDA}/marca-${tema}-${ancho}.png` })
  }
  for (const x of await medir(page, { estricto: '[data-vista-tarjetas]' })) falla(`Marca ${tema}: «${x.texto}» da ${x.contraste}:1 (mínimo ${x.min})`)
  // Con teclado: las flechas recorren y Enter elige.
  await opcion('Encimadas').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await caja.getByText('Guardado: Deslizables').waitFor()
  // Otro cambio de Marca conserva la vista.
  await page.locator('[data-colores-tarjetas]').getByRole('radio', { name: 'Sin color' }).click()
  await page.getByText('Guardado: Tarjetas: sin color').waitFor()
  debe('al cambiar el color de las tarjetas', await enUso(), 'deslizables')
  await page.setViewportSize({ width: 390, height: 844 })
  await ir(page, '/admin')
  for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`Marca ${tema}, sin color: «${x.texto}» da ${x.contraste}:1`)
  await ir(page, '/admin/bitacora')
  const bitacora = await page.locator('#contenido').innerText()
  if (!bitacora.includes('Cambió la vista de tarjetas') || !bitacora.includes('Mixta')) falla('Marca: el cambio no queda en la bitácora')
  await ctx.close()
  console.log(`✓ Marca, ${tema}`)
}

const t0 = Date.now()
const ROLES = (process.env.QA_ROL ?? Object.keys(ENTRAR).join()).split(',')
const trabajos = [
  ...ROLES.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [`${r} ${t} ${s ? 'sencillo' : 'completa'}`, () => perfil(r, t, s)]))),
  ...['claro', 'oscuro'].map((t) => [`Marca ${t}`, () => marca(t)]),
  ...ROLES.map((r) => [`movimiento ${r}`, () => movimiento(r)]),
]
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')} ${e.stack.match(/mensaje-120\.mjs:\d+/)?.[0] ?? ''}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 120: las cuatro vistas en los cuatro perfiles, claro y oscuro, completa y sencilla; ${recorridas} tarjetas recorridas en carrusel`)
