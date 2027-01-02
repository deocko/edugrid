// Mensaje 89 — la demo sin franjas arriba y «Campus virtual» en «Más». Con cada perfil, a 390 px y en escritorio, claro
// y oscuro, en vista completa y en modo sencillo, comprueba que:
//   (a) en todas las pantallas del menú, el encabezado con el logotipo es lo primero, sin franjas ni marca DEMO; el aviso
//       de la demo está solo al pie, con su liga, legible y sin que lo tape la barra de abajo;
//   (b) «Campus virtual» en «Más»/«Configuración» (y «Mi perfil») activa y desactiva sin cambiar de pantalla, con mouse y
//       teclado, el lector de pantalla recibe su estado, se recuerda al recargar y con otro perfil;
//   (c) «Abrir el campus» solo existe con el campus activado, abre el aula y el atrás del navegador regresa a las opciones;
//   (d) el encabezado y la barra de abajo no se mueven ni cambian mientras carga la página.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-89.mjs            (QA_CANAL=chrome usa el Chrome instalado)
// Que una escuela real no ve ni el aviso ni el interruptor lo revisa scripts/e2e-mensaje-53.mjs (con servidor).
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
const BASE = process.env.QA_URL ?? 'http://localhost:4186/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m89'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const OPCIONES = { admin: '/admin/ajustes', docente: '/mas', familia: '/mas', alumno: '/mas' }
const BARRA = { claro: 'rgb(16, 29, 50)', oscuro: 'rgb(249, 251, 253)' } // en contraste con el tema (Mensaje 97)
const AULA = '/modulo/campus'

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const rutaDe = (page) => page.evaluate(() => location.hash.slice(1))
const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
async function lista(page) {
  await cuadros(page)
  await page.waitForFunction(() => [...document.querySelectorAll('#contenido h1')].some((h) => h.getClientRects().length) && !document.querySelector('#contenido [role=status] .eg-spin'))
  await cuadros(page)
}
const ir = async (page, ruta) => {
  await page.evaluate((r) => (location.hash = r), ruta)
  await page.waitForFunction((r) => location.hash === `#${r}`, ruta)
  await lista(page)
}

/** Encabezado primero, sin avisos arriba; un solo aviso al pie y a la vista al llegar al final. */
const revisarMarco = () => {
  const out = []
  const ve = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'
  const header = document.querySelector('[data-marco] header')
  const h = header.getBoundingClientRect()
  if (header.previousElementSibling || Math.round(h.top) !== 0) out.push(`el encabezado no es lo primero (y=${h.top})`)
  if (header.children.length !== 1) out.push(`hay ${header.children.length - 1} franjas en el encabezado`)
  if (/\bDEMO\b|ficticios|datos de ejemplo|campus virtual/i.test(header.innerText)) out.push(`el encabezado avisa: «${header.innerText.replace(/\s+/g, ' ')}»`)
  if (![...document.querySelectorAll('[data-logo-inicio]')].some((l) => ve(l) && l.getBoundingClientRect().top < 60)) out.push('el logotipo no se ve arriba')
  const pies = [...document.querySelectorAll('[data-aviso-pie]')].filter(ve)
  if (pies.length !== 1) return [...out, `hay ${pies.length} avisos al pie`]
  const pie = pies[0]
  if (!/Datos de ejemplo \(DEMO\)/.test(pie.innerText)) out.push('el pie no dice «Datos de ejemplo (DEMO)»')
  const liga = pie.querySelector('a[href="#/privacidad"]')
  if (!ve(liga)) out.push('el pie no tiene la liga al aviso de ejemplo')
  if (parseFloat(getComputedStyle(pie).fontSize) < 14) out.push('el aviso del pie mide menos de 14 px')
  scrollTo(0, document.documentElement.scrollHeight)
  const barra = document.querySelector('[data-barra-inferior] ul')
  const tope = ve(barra) ? barra.getBoundingClientRect().top : innerHeight
  const p = pie.getBoundingClientRect()
  if (p.bottom > tope + 1 || p.top < h.bottom) out.push(`el aviso del pie queda tapado (termina en ${Math.round(p.bottom)}, la barra empieza en ${Math.round(tope)})`)
  else {
    // La liga puede ocupar dos renglones: se revisa cada uno.
    if ([...liga.getClientRects()].some((c) => !liga.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2)))) out.push('algo tapa la liga del aviso')
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('se desborda a lo ancho')
  scrollTo(0, 0)
  return out
}

/** La tarjeta del interruptor: nombre, estado, tamaños. */
const revisarTarjeta = (minimo) => {
  const out = []
  const t = document.querySelector('[data-interruptor-campus-demo]')
  const s = t.querySelector('[role=switch]')
  const d = getComputedStyle(s, '::after')
  if (parseFloat(d.height) < minimo - 0.6 || parseFloat(d.width) < 44) out.push(`el interruptor se toca en ${d.width} × ${d.height}`)
  if (s.labels[0]?.innerText.trim() !== 'Campus virtual') out.push('el interruptor no se llama «Campus virtual»')
  if (!document.getElementById(s.getAttribute('aria-describedby'))?.innerText.trim()) out.push('falta la línea breve')
  const a = t.querySelector('a')
  if (a && a.getBoundingClientRect().height < minimo - 0.5) out.push(`«Abrir el campus» mide ${a.getBoundingClientRect().height}`)
  // Mismo aspecto que «Modo sencillo».
  const cara = (x) => ['backgroundColor', 'borderTopColor', 'borderRadius', 'padding', 'boxShadow'].map((k) => getComputedStyle(x.firstElementChild)[k]).join()
  const otro = document.querySelector('[data-interruptor-sencillo]')
  if (cara(t) !== cara(otro) || t.offsetWidth !== otro.offsetWidth) out.push('la tarjeta no se ve como «Modo sencillo»')
  return out
}

/** Desde el primer cuadro: posición y alto del encabezado, y color y lugar de la barra. */
const vigilar = () => {
  window.__marco = new Set()
  const mirar = () => {
    const [h, b] = [document.querySelector('[data-marco] header'), document.querySelector('[data-barra-inferior] ul')]
    if (h) {
      const [x, y] = [h.getBoundingClientRect(), b.getBoundingClientRect()]
      window.__marco.add(JSON.stringify([x.top, x.height, y.top, y.height].map(Math.round).concat(getComputedStyle(b).backgroundColor)))
    }
    requestAnimationFrame(mirar)
  }
  mirar()
}

async function recorrido(role, ancho, tema) {
  const et = `${role} ${ancho} ${tema}`
  const movil = ancho < 1024
  const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: movil })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, tema)
  await ctx.addInitScript(vigilar)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${et}: error de la página: ${e.message}`))
  const foto = (n, fullPage = false) => page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${n}.png`, fullPage })
  const tarjeta = page.locator('[data-interruptor-campus-demo]')
  const campus = tarjeta.getByRole('switch', { name: 'Campus virtual' })
  const abrirCampus = page.getByRole('link', { name: 'Abrir el campus' })
  const espera = async (valor, donde) => {
    await page.locator(`[data-interruptor-campus-demo="${valor ? 'activado' : 'desactivado'}"]`).waitFor()
    if ((await campus.getAttribute('aria-checked')) !== String(valor)) falla(`${et}: ${donde}: el lector de pantalla no recibe el estado`)
    if ((await abrirCampus.count()) !== (valor ? 1 : 0)) falla(`${et}: ${donde}: «Abrir el campus» ${valor ? 'falta' : 'sobra'}`)
  }
  const entrar = async (r) => {
    await page.goto(`${BASE}#/demo`)
    await page.getByRole('button', { name: ENTRAR[r] }).click()
    await lista(page)
  }
  try {
    await entrar(role)
    const inicio = await rutaDe(page)
    for (const modo of ['completa', 'sencilla']) {
      const e = `${et} ${modo}`
      const minimo = modo === 'completa' ? 44 : 56
      await ir(page, OPCIONES[role])
      if (modo === 'sencilla') await page.locator('[data-interruptor-sencillo]').getByRole('switch').click()
      await espera(false, `${modo}, al llegar`)
      await foto(`${modo}-1-apagado`)
      const cuidar = async (donde) => {
        for (const m of await page.evaluate(revisarMarco)) falla(`${e}: ${donde}: ${m}`)
        for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${e}: ${donde}: contraste ${x.contraste}:1 «${x.texto}»`)
      }
      for (const m of await page.evaluate(revisarTarjeta, minimo)) falla(`${e}: ${m}`)

      // (b) Activar: misma pantalla, misma posición.
      await campus.click()
      await espera(true, modo)
      if ((await rutaDe(page)) !== OPCIONES[role]) falla(`${e}: activar cambió de pantalla`)
      for (const m of await page.evaluate(revisarTarjeta, minimo)) falla(`${e}: activado: ${m}`)
      await cuidar('opciones')
      await foto(`${modo}-2-activado`)
      await page.reload()
      await lista(page)
      await espera(true, `${modo}, al recargar`)
      const marco = await page.evaluate(() => [...window.__marco])
      if (marco.length !== 1) falla(`${e}: el encabezado o la barra se mueven al cargar: ${marco.join(' ')}`)
      if (movil && !marco[0].includes(BARRA[tema])) falla(`${e}: la barra de abajo cambió de color: ${marco[0]}`)

      // (a) Todas las pantallas del menú, con el campus.
      const menu = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-menu-cajon] nav a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))].filter((r) => r !== '/'))
      if (modo === 'completa' && !menu.includes(AULA)) falla(`${e}: el menú no muestra Campus`)
      for (const r of [...new Set([inicio, ...menu, AULA, '/perfil', '/notificaciones', '/privacidad'])]) {
        await ir(page, r)
        await cuidar(r)
        if (r === inicio) {
          await foto(`${modo}-3-inicio`)
          await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
          await foto(`${modo}-4-pie`)
        }
      }
      await ir(page, '/perfil')
      await espera(true, `${modo}, Mi perfil`)

      // (c) Abrir el campus y volver.
      await ir(page, OPCIONES[role])
      await abrirCampus.click()
      await page.locator('[data-aula-virtual] [data-curso]').first().waitFor()
      if ((await rutaDe(page)) !== AULA) falla(`${e}: «Abrir el campus» abre ${await rutaDe(page)}`)
      await page.goBack()
      await page.waitForFunction((r) => location.hash === `#${r}`, OPCIONES[role])
      await lista(page)

      // Con el teclado, con foco visible, se desactiva; la ruta directa explica dónde se activa.
      await page.keyboard.press('Tab')
      await campus.focus()
      const foco = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle + parseFloat(getComputedStyle(document.activeElement).outlineWidth))
      if (!/^solid[2-9]/.test(foco)) falla(`${e}: el foco no se ve (${foco})`)
      await page.keyboard.press('Space')
      await espera(false, `${modo}, teclado`)
      if ((await rutaDe(page)) !== OPCIONES[role]) falla(`${e}: desactivar cambió de pantalla`)
      if (!(await campus.evaluate((x) => x === document.activeElement))) falla(`${e}: desactivar pierde el foco`)
      await page.evaluate((r) => (location.hash = r), AULA)
      await page.locator('[data-campus-cerrado]').waitFor()
      await cuidar('campus desactivado')
      await page.locator('[data-campus-cerrado] a').click()
      await espera(false, `${modo}, desde el candado`)
    }
    // Se recuerda con otro perfil del mismo dispositivo.
    await campus.click()
    await espera(true, 'antes de cambiar de perfil')
    const otro = role === 'admin' ? 'familia' : 'admin'
    await page.evaluate(() => document.querySelector('[data-salir-menu]').click())
    await entrar(otro)
    await ir(page, OPCIONES[otro])
    await espera(true, `con otro perfil (${otro})`)
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} ${String(e.stack).match(/e2e-mensaje-89\.mjs:\d+/g)?.slice(0, 2).join(' ') ?? ''} en ${await rutaDe(page).catch(() => '?')}`)
    await foto('falla').catch(() => undefined)
  }
  await ctx.close()
}

const t0 = Date.now()
const tareas = [[390, 'claro'], [390, 'oscuro'], [1280, 'claro'], [1280, 'oscuro']].flatMap(([ancho, tema]) => Object.keys(ENTRAR).map((role) => () => recorrido(role, ancho, tema)))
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
console.log('✓ Mensaje 89: demo sin franjas arriba y «Campus virtual» en «Más» en los cuatro perfiles')
