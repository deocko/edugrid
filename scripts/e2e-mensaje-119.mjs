// Mensaje 119 — doble toque en las pestañas. En la demo, con los cuatro perfiles, claro y oscuro, vista completa y modo
// sencillo, en el inicio y en «Más» o Configuración, comprueba en CADA tarjeta de las pilas que:
//   (a) el primer toque en una pestaña de atrás la trae al frente, lo anuncia y no cambia de pantalla;
//   (b) el segundo toque, ya al frente, abre el destino de la tarjeta (o el de su primer enlace, si trae varios);
//   (c) lo mismo con Enter, sin perder el foco, y con el lector de pantalla; dejar Enter apretado no cuenta doble;
//   (d) un toque que el celular reporta sin tamaño ni presión se comporta igual que cualquier otro;
//   (e) con las pestañas apagadas en Marca, un solo toque abre;
//   (f) dos toques seguidos en el mismo punto abren esa tarjeta, no la que quedó bajo el dedo.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:doble-toque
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
const RUTAS = { admin: ['/admin', '/admin/ajustes'], docente: ['/docente', '/mas'], familia: ['/familia', '/mas'], alumno: ['/alumno', '/mas'] }
/** Las de la captura de Diego: tienen que estar en la pila y abrir su sección. */
const CAPTURA = { 'dato:Alumnado activo': '/admin/alumnos', 'dato:Asistencia (5 días)': '/docente/asistencia', 'dato:Cobrado este mes': '/pagos?vista=recibidos', 'dato:Adeudo vencido': '/pagos?vista=adeudos' }
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let probadas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))
const pieza = (page, id) => page.locator(`#contenido [data-pieza-pila="${id}"]`)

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
/** Un toque de verdad (con el dedo) en la parte que se asoma de una tarjeta de atrás. */
async function tocarPestana(page, li) {
  await li.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await cuadros(page)
  const c = await li.boundingBox()
  await page.touchscreen.tap(c.x + 110, c.y + 24)
  await cuadros(page)
}
/** Trae otra tarjeta de su pila, para que esta quede atrás. */
async function mandarAtras(page, li) {
  if (await li.evaluate((e) => e.hasAttribute('data-detras'))) return
  const otra = await li.evaluate((e) => [...e.parentElement.children].find((x) => x !== e).dataset.piezaPila)
  await tocarPestana(page, pieza(page, otra))
  await page.waitForTimeout(420) // Más seguido, el toque que viene contaría como doble: eso se prueba en (f).
}
/** La primera activación: al frente, anunciada y sin cambiar de pantalla. */
async function alFrente(page, li, titulo, ruta, donde) {
  if ((await rutaDe(page)) !== ruta) {
    falla(`${donde}: la primera activación cambió de pantalla a ${await rutaDe(page)}`)
    await ir(page, ruta)
    return false
  }
  if (!(await li.evaluate((e) => e.hasAttribute('data-frente')))) falla(`${donde}: la primera activación no la trae al frente`)
  const anuncios = await page.locator('#contenido [data-anuncio-pila][role=status]').allInnerTexts()
  if (!anuncios.some((a) => a.startsWith(`«${titulo}» ya está al frente.`))) falla(`${donde}: no anuncia que ya está al frente (${anuncios})`)
  return true
}

async function perfil(rol, tema, sencillo) {
  const et = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: true })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (e) => falla(`${et}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${ENTRAR[rol]}.` }).click()
  await page.waitForSelector('#contenido h1')
  if (sencillo) {
    await ir(page, RUTAS[rol][1])
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  let directa
  for (const ruta of RUTAS[rol]) {
    await ir(page, ruta)
    await page.locator('#contenido [data-pila]').first().waitFor()
    const tarjetas = await page.locator('#contenido [data-pieza-pila]').evaluateAll((l) =>
      l.map((e) => {
        const c = e.querySelector(':scope > .pila-cuerpo')
        const ligas = [...c.querySelectorAll('a[href^="#"]')]
        return { id: e.dataset.piezaPila, destino: ligas[0]?.getAttribute('href').slice(1), entera: ligas[0]?.parentElement === c, boton: !!c.querySelector('button') }
      }),
    )
    if (rol === 'admin' && !sencillo && ruta === '/admin')
      for (const [id, destino] of Object.entries(CAPTURA)) if (tarjetas.find((t) => t.id === id)?.destino !== destino) falla(`${et}: «${id}» no está en la pila con destino ${destino}`)
    for (const t of tarjetas) {
      const donde = `${et} ${ruta} «${t.id}»`
      const li = pieza(page, t.id)
      // (a) Primer toque.
      await mandarAtras(page, li)
      const titulo = await li.locator('.pestana-titulo').innerText()
      await tocarPestana(page, li)
      if (!(await alFrente(page, li, titulo, ruta, `${donde}, toque`))) continue
      probadas++
      if (!t.entera) await page.waitForTimeout(420)
      if (!t.destino) continue
      if (t.entera) directa ??= { ruta, ...t, titulo }
      // (b) Segundo toque: el cuerpo de la tarjeta si toda es un enlace; si no, su primer enlace.
      const liga = li.locator('.pila-cuerpo a[href^="#"]').first()
      await abre(page, t.destino, () => liga.tap()).catch(() => falla(`${donde}: el segundo toque no abre ${t.destino}`))
      await ir(page, ruta)
      // (c) Teclado, en las que son un solo enlace.
      if (!t.entera) continue
      await mandarAtras(page, li)
      await liga.focus()
      if (await li.evaluate((e) => e.hasAttribute('data-frente'))) falla(`${donde}: pasa al frente solo con recibir el foco`)
      await page.keyboard.down('Enter')
      await page.keyboard.down('Enter') // Apretado: el sistema lo repite.
      await page.keyboard.up('Enter')
      await cuadros(page)
      if (!(await alFrente(page, li, titulo, ruta, `${donde}, Enter`))) continue
      if (!(await liga.evaluate((e) => e === document.activeElement))) falla(`${donde}: al pasar al frente se pierde el foco`)
      await abre(page, t.destino, () => page.keyboard.press('Enter')).catch(() => falla(`${donde}: el segundo Enter no abre ${t.destino}`))
      await ir(page, ruta)
    }
  }
  if (!directa) falla(`${et}: ninguna tarjeta es un acceso directo`)
  else {
    // (c) Lector de pantalla (activa sin dedo) y (d) toque sin tamaño ni presión.
    await ir(page, directa.ruta)
    const li = pieza(page, directa.id)
    const liga = li.locator('.pila-cuerpo > a[href]')
    for (const [modo, tipo] of [['lector de pantalla', ''], ['toque sin tamaño', 'touch']]) {
      const activar = () =>
        liga.evaluate((a, pointerType) => {
          if (pointerType) for (const t of ['pointerdown', 'pointerup']) a.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType, width: 0, height: 0, pressure: 0 }))
          a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: pointerType ? 1 : 0 }))
        }, tipo)
      await mandarAtras(page, li)
      await activar()
      await cuadros(page)
      if (!(await alFrente(page, li, directa.titulo, directa.ruta, `${et} «${directa.id}», ${modo}`))) continue
      await abre(page, directa.destino, activar).catch(() => falla(`${et} «${directa.id}», ${modo}: la segunda activación no abre ${directa.destino}`))
      await ir(page, directa.ruta)
    }
    // (f) Dos toques seguidos en el mismo punto, con el dedo: abren esa tarjeta y no la que quedó debajo. Con varios enlaces
    // no se elige ninguno, pero tampoco pasa otra al frente.
    const varias = page.locator('#contenido [data-pieza-pila]:not(:has(> .pila-cuerpo > :is(a, button)))').first()
    for (const otra of [li, ...((await varias.count()) ? [pieza(page, await varias.evaluate((e) => e.dataset.piezaPila))] : [])]) {
      await mandarAtras(page, otra)
      const p = await otra.evaluate((e) => {
        e.scrollIntoView({ block: 'center', behavior: 'instant' })
        const r = e.getBoundingClientRect()
        return [r.left + 110, r.top + 24]
      })
      const seguidos = async () => {
        await page.touchscreen.tap(...p)
        await page.waitForTimeout(100)
        await page.touchscreen.tap(...p)
      }
      if (otra === li) {
        await abre(page, directa.destino, seguidos).catch(async () => falla(`${et} «${directa.id}»: dos toques seguidos no abren ${directa.destino}, sino ${await rutaDe(page)}`))
        await ir(page, directa.ruta)
      } else {
        await seguidos()
        await cuadros(page)
        if ((await rutaDe(page)) !== directa.ruta || !(await otra.evaluate((e) => e.hasAttribute('data-frente')))) falla(`${et}: dos toques seguidos en una tarjeta con varios enlaces no la dejan al frente`)
      }
    }
    // (e) Apagadas: un toque y abre. La escuela de la demo vive en el navegador: se cambia lo guardado.
    await page.evaluate(() => {
      const k = 'edugrid.demo.db.v1'
      const db = JSON.parse(localStorage.getItem(k))
      db.meta.appearance = { ...db.meta.appearance, pestanas: false }
      localStorage.setItem(k, JSON.stringify(db))
    })
    await page.reload()
    await page.waitForSelector('#contenido h1')
    if (await page.locator('[data-pila]').count()) falla(`${et}: apagadas, sigue la pila`)
    await abre(page, directa.destino, () => page.locator(`#contenido a[href="#${directa.destino}"]`).first().tap()).catch(() => falla(`${et}: apagadas, un toque no abre ${directa.destino}`))
  }
  await ctx.close()
  console.log(`✓ ${et}`)
}

const t0 = Date.now()
const ROLES = (process.env.QA_ROL ?? Object.keys(ENTRAR).join()).split(',')
const trabajos = ROLES.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [`${r} ${t} ${s ? 'sencillo' : 'completa'}`, () => perfil(r, t, s)])))
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')} ${e.stack.match(/mensaje-119\.mjs:\d+/)?.[0] ?? ''}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 119: doble toque en ${probadas} tarjetas de los cuatro perfiles, claro y oscuro, completa y sencilla`)
