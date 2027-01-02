// Mensaje 104 — la opción QR en el modo sencillo. En la demo, con los cuatro perfiles, vista completa y modo sencillo,
// a 360, 390, 768 y 1280 px, claro y oscuro, comprueba que:
//   (a) en modo sencillo el inicio tiene un solo botón QR, a la vista sin desplazarse, grande (56 px o más),
//       con su nombre completo, que abre la pantalla de siempre; el atrás del navegador regresa al inicio y el menú también lo tiene;
//   (b) no se repite: ningún otro botón lleva al mismo lugar ni está en la barra de abajo;
//   (c) en la vista completa el QR sigue donde estaba: la barra, el inicio o el menú;
//   (d) la pantalla que abre funciona (la credencial se dibuja o el lector acepta un código), la tarjeta principal mide
//       208 px (104 en celular), nada se desborda y todo contrasta.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-104.mjs            (QA_CANAL=chrome usa el Chrome instalado)
// Datos: la demo pública, con personas ficticias. Las capturas quedan en qa-output/m104.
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
const BASE = process.env.QA_URL ?? 'http://localhost:4186/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m104'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

/** Por perfil: cómo entra, a dónde lleva su QR, cómo se llama en modo sencillo, qué título abre y dónde está en la vista completa. */
const ROLES = {
  admin: { entrar: 'Ingresar como administración.', ruta: '/admin/entradas', nombre: 'Escanear QR', titulo: 'Entradas y salidas', completa: '[data-accesos]', opciones: '/admin/ajustes' },
  docente: { entrar: 'Ingresar como docente.', ruta: '/docente/entradas', nombre: 'Escanear QR', titulo: 'Entradas y salidas', completa: '[data-accesos]', opciones: '/mas' },
  familia: { entrar: 'Ingresar como familia.', ruta: '/familia/qr', nombre: 'Credencial QR', titulo: 'Credencial QR', completa: '[data-barra-inferior]', opciones: '/mas' },
  alumno: { entrar: 'Ingresar como estudiante.', ruta: '/alumno/qr', nombre: 'Mi credencial QR', titulo: 'Mi credencial QR', completa: '[data-accesos-rapidos]', opciones: '/mas' },
}

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const cuadros = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))))
/** Marca la pantalla que se va y espera a que ya no esté, para no medir la anterior. */
const cambiar = async (page, ruta, accion) => {
  await page.evaluate(() => (document.querySelector('#contenido').dataset.anterior = ''))
  await accion()
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) [data-tarjeta-principal]'), ruta)
  await cuadros(page)
}
const ir = (page, ruta) => cambiar(page, ruta, () => page.evaluate((r) => (location.hash = r), ruta))
const cuantos = (page, zona, ruta) => page.locator(`${zona} a[href="#${ruta}"]`).count()

async function cuidar(page, et) {
  const alto = await page.locator('#contenido [data-tarjeta-principal]').evaluate((e) => e.getBoundingClientRect().height)
  const debe = page.viewportSize().width < 640 ? 104 : 208
  if (Math.abs(alto - debe) > 0.05) falla(`${et}: la tarjeta principal mide ${alto} px y no ${debe}`)
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (sobra > 0) falla(`${et}: se desborda ${sobra} px a lo ancho`)
  for (const x of await medir(page)) falla(`${et}: contraste ${x.contraste}:1 en ${x.tipo} «${x.texto}» (${x.fg} sobre ${x.bg})`)
}

/** La pantalla del QR hace lo suyo: dibuja la credencial con su código o registra un código tecleado. */
async function funciona(page, et, role) {
  const h1 = (await page.locator('#contenido h1').first().innerText()).trim()
  if (h1 !== ROLES[role].titulo) falla(`${et}: el QR abre «${h1}»`)
  if (role === 'familia' || role === 'alumno') {
    const caja = await page.getByRole('img', { name: /^Código QR de / }).first().boundingBox()
    if (!caja || caja.width < 180) falla(`${et}: la credencial no dibuja el código QR`)
  } else if (!(await page.locator('#contenido form input').first().isVisible())) falla(`${et}: no se puede teclear un código`)
}

async function recorrido(role, ancho, tema, sencillo) {
  const { entrar, ruta, nombre, completa, opciones } = ROLES[role]
  const et = `${role} ${ancho} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 800 : 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${et}: error de la página: ${e.message}`))
  const foto = (n) => page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${n}.png` })
  try {
    await page.goto(`${BASE}#/demo`)
    await page.getByRole('button', { name: entrar }).click()
    await page.locator('#contenido [data-tarjeta-principal]').waitFor()
    const celular = ancho < 1024
    if (sencillo) {
      await ir(page, opciones)
      await page.locator('[data-interruptor-sencillo] [role=switch]').click()
      await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
      await ir(page, `/${role}`)
      const inicio = page.locator('[data-inicio-sencillo]')
      await inicio.waitFor()
      const enlace = inicio.locator(`[data-esencial-boton] a[href="#${ruta}"]`)
      const n = await enlace.count()
      if (n !== 1 || (await cuantos(page, '#contenido', ruta)) !== 1) return falla(`${et}: el inicio tiene ${n} botones QR y debe tener uno`)
      if (await cuantos(page, '[data-barra-inferior]', ruta)) falla(`${et}: el QR está en los botones y también en la barra`)
      await alFrente(page, enlace)
      // Se compara lo que se ve en el botón, no el código: el texto completo y sin cortar.
      const b = await enlace.evaluate((a) => {
        const r = a.getBoundingClientRect()
        const barra = document.querySelector('[data-barra-inferior]')?.getBoundingClientRect()
        return { texto: a.innerText.trim(), alto: r.height, ancho: r.width, abajo: r.bottom, tope: barra?.height ? barra.top : innerHeight, cortado: [...a.querySelectorAll('*')].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') }
      })
      if (b.texto !== nombre) falla(`${et}: el botón dice «${b.texto}» y no «${nombre}»`)
      if (b.alto < 56 || b.ancho < 56) falla(`${et}: el botón mide ${Math.round(b.ancho)} × ${Math.round(b.alto)} px`)
      if (b.cortado) falla(`${et}: el botón corta su texto`)
      if (b.abajo > b.tope) falla(`${et}: el botón QR no se ve sin desplazarse (${Math.round(b.abajo)} de ${Math.round(b.tope)} px)`)
      const huecos = await inicio.locator('ul:has(> [data-esencial-boton])').first().evaluate((u) => {
        // Cada renglón de botones llena el ancho: ninguno se queda solo a la mitad.
        const w = u.getBoundingClientRect()
        const filas = Map.groupBy([...u.children].map((l) => l.getBoundingClientRect()), (r) => Math.round(r.top))
        return [...filas.values()].filter((f) => Math.abs(Math.max(...f.map((r) => r.right)) - w.right) > 2).length
      })
      if (huecos) falla(`${et}: hay renglones de botones incompletos`)
      await cuidar(page, `${et} inicio`)
      await foto('inicio')
      await cambiar(page, ruta, () => enlace.click())
      await funciona(page, et, role)
      await cuidar(page, `${et} QR`)
      await foto('qr')
      await cambiar(page, `/${role}`, () => page.goBack())
      await inicio.waitFor()
      // El menú del modo sencillo también lo lleva, sin abrir «Ver todo».
      if (celular) await page.locator('[data-abrir-menu]').click()
      const enMenu = await page.locator(`${celular ? '[data-menu-cajon]' : 'aside'} [data-menu-sencillo] a[href="#${ruta}"]:visible`).count()
      if (enMenu !== 1) falla(`${et}: el menú tiene ${enMenu} opciones QR`)
    } else {
      // En escritorio no hay barra de abajo: Familia lo abre desde su menú lateral.
      const enMenu = role === 'familia' && !celular
      if (enMenu) for (const b of await page.locator('aside nav button[aria-expanded="false"]').filter({ hasText: /acceso/i }).all()) await b.click()
      const enlace = page.locator(`${enMenu ? 'aside' : completa} a[href="#${ruta}"]:visible`)
      if ((await enlace.count()) !== 1) return falla(`${et}: el QR ya no está en ${enMenu ? 'el menú' : completa} (${await enlace.count()})`)
      await cuidar(page, `${et} inicio`)
      await alFrente(page, enlace)
      await cambiar(page, ruta, () => enlace.click())
      await funciona(page, et, role)
      await cuidar(page, `${et} QR`)
    }
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} ${String(e.stack).match(/e2e-mensaje-104\.mjs:\d+/)?.[0] ?? ''}`)
    await foto('falla').catch(() => undefined)
  } finally {
    await ctx.close()
  }
}

const t0 = Date.now()
const tareas = Object.keys(ROLES).flatMap((r) => [360, 390, 768, 1280].flatMap((a) => ['claro', 'oscuro'].flatMap((t) => [true, false].map((s) => () => recorrido(r, a, t, s)))))
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t()
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 104: la opción QR está en el modo sencillo de los cuatro perfiles')
