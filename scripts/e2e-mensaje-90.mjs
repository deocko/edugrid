// Mensaje 90 — el menú lateral sigue el tema. En la demo, con cada perfil, vista completa y modo sencillo, a 390 px
// (menú deslizable) y en escritorio (barra lateral, también compacta), claro y oscuro, comprueba que:
//   (a) el fondo del menú es el del tema, su texto y su logotipo también, y ningún bloque del menú ni de su pie
//       (cuenta, interruptores, «Salir», aviso) queda del tema contrario;
//   (b) cada texto cumple 4.5:1 y cada ícono, borde de «Salir»/«Ver todo» e interruptor 3:1 (el borde de los botones, en claro);
//   (c) la opción activa se distingue sin cambiar el fondo del menú;
//   (d) al cambiar de tema con el menú abierto, todo cambia en el mismo cuadro: ningún color intermedio;
//   (e) con la marca de una escuela, el menú claro sigue claro y el oscuro, oscuro.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-90.mjs            (QA_CANAL=chrome usa el Chrome instalado)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m90'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const MENU = { claro: { fondo: 'rgb(249, 251, 253)', texto: 'rgb(36, 50, 71)' }, oscuro: { fondo: 'rgb(13, 24, 41)', texto: 'rgb(219, 227, 238)' } }
const LOGO = { claro: 'rgb(4, 39, 78)', oscuro: 'rgb(255, 255, 255)' }
const MARCA = { branding: { logo: null, primary: '#8c1d40', accent: '#f0a500' } }

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let medidos = 0
let peor = Infinity

/** Mide todo lo visible del menú: fondos, textos, íconos y bordes. */
const medirMenu = ([zona, tema]) => {
  const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const parse = (c) => {
    const m = c.match(/^rgba?\(([^)]+)\)$/)
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p[3] ?? 1]
    }
    lienzo.clearRect(0, 0, 1, 1)
    lienzo.fillStyle = c
    lienzo.fillRect(0, 0, 1, 1)
    const d = lienzo.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  const sobre = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1)
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contraste = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }
  const raiz = document.querySelector(zona)
  const fondo = (el) => {
    const capas = []
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c[3] > 0) capas.push(c)
      if (c[3] === 1 || e === raiz) break
    }
    return capas.reverse().reduce((b, t) => sobre(t, b), [255, 255, 255, 1])
  }
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only')
  }
  const nombre = (e) => (e.textContent.trim() || e.closest('[aria-label]')?.getAttribute('aria-label') || e.tagName).replace(/\s+/g, ' ').slice(0, 40)
  const malos = []
  let n = 0
  let minimo = Infinity
  const exigir = (e, que, color, bg, min) => {
    const c = contraste(sobre(parse(color), bg), bg)
    n++
    if (min === 4.5) minimo = Math.min(minimo, c)
    if (c + 0.005 < min) malos.push(`${que} «${nombre(e)}» ${c.toFixed(2)}:1 (${color} sobre ${bg.slice(0, 3).map(Math.round)})`)
  }
  const activos = []
  for (const e of [raiz, ...raiz.querySelectorAll('*')]) {
    if (!visible(e)) continue
    const c = getComputedStyle(e)
    if (e.matches('svg')) {
      // El logotipo no se recolorea: su tinta se compara aparte.
      if (c.stroke !== 'none') exigir(e, 'ícono', c.stroke, fondo(e.parentElement), 3)
      continue
    }
    if (e.closest('svg')) continue
    if ([...e.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim())) exigir(e, 'texto', c.color, fondo(e), 4.5)
    // Bloques: ninguno del tema contrario. Quedan fuera los que llevan color propio en ambos temas: lo activo, el
    // contador, la foto, los interruptores y la etiqueta que flota fuera del menú.
    if (parse(c.backgroundColor)[3] > 0 && !e.closest('[aria-current="page"], [role="switch"], .rounded-full, .bg-primary, .pointer-events-none')) {
      const claro = lum(fondo(e)) > 0.4
      if (claro !== (tema === 'claro')) malos.push(`bloque del tema contrario: «${nombre(e)}» ${c.backgroundColor}`)
    }
    if (e.matches('[role="switch"]')) {
      // Se distingue por su contorno contra el menú o, encendido con un color de escuela muy oscuro, por la perilla.
      const perilla = getComputedStyle(e.querySelector('span')).backgroundColor
      if (contraste(parse(c.borderTopColor), fondo(e.parentElement)) >= 3) exigir(e, 'interruptor', c.borderTopColor, fondo(e.parentElement), 3)
      else exigir(e, 'perilla del interruptor', perilla, fondo(e), 3)
    }
    if (tema === 'claro' && e.matches('[data-salir-menu], [data-menu-ver-todo]')) exigir(e, 'borde de', (c.boxShadow.match(/(?:rgba?|oklab|color)\([^)]*\)(?= 0px 0px 0px 1px)/) ?? ['rgb(255, 255, 255)'])[0], fondo(e.parentElement), 3)
    if (e.matches('a[aria-current="page"]')) {
      const menu = parse(getComputedStyle(raiz).backgroundColor)
      const contorno = c.boxShadow.match(/((?:rgba?|oklab|color)\([^)]*\)) 0px 0px 0px 2px inset/)
      activos.push([nombre(e), Math.max(contraste(fondo(e), menu), contorno ? contraste(sobre(parse(contorno[1]), menu), menu) : 0), contraste(parse(c.color), fondo(e))])
    }
  }
  const cs = getComputedStyle(raiz)
  const tinta = raiz.querySelector('[data-logo-inicio] svg path')
  return { malos, n, minimo, activos, fondo: cs.backgroundColor, imagen: cs.backgroundImage, texto: cs.color, logo: tinta && visible(tinta.closest('svg')) ? getComputedStyle(tinta).fill : null }
}

/** En cada cuadro, los colores de todo el menú y su pie: si algo se queda atrás, aparece un aspecto de más. */
const vigilar = (zona) => {
  window.__menu = []
  window.__seguir = true
  const raiz = document.querySelector(zona)
  const mirar = () => {
    if (!window.__seguir) return
    const foto = [raiz, ...raiz.querySelectorAll('*')].map((e) => {
      const c = getComputedStyle(e)
      // La perilla del interruptor de tema se desliza; aquí solo cuentan los colores.
      return [c.backgroundColor, c.color, c.borderTopColor, c.fill, c.stroke, c.boxShadow].join('|')
    }).join('\n')
    if (window.__menu.at(-1) !== foto) window.__menu.push(foto)
    requestAnimationFrame(mirar)
  }
  mirar()
}

const cuadros = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))

async function abrir(role, tema, ancho, sencillo, meta) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    if (sessionStorage.getItem('m90')) return
    sessionStorage.setItem('m90', '1')
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  const inicio = await page.waitForFunction(() => /^#\/(admin|docente|familia|alumno)$/.test(location.hash) && location.hash).then((h) => h.jsonValue())
  await page.locator('#contenido h1').first().waitFor()
  if (meta) {
    await page.evaluate((m) => {
      const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
      Object.assign(db.meta, m)
      localStorage.setItem('edugrid.demo.db.v1', JSON.stringify(db))
    }, meta)
    await page.reload()
    await page.locator('#contenido h1').first().waitFor()
  }
  if (sencillo) {
    await page.evaluate((r) => (location.hash = r), role === 'admin' ? '/admin/ajustes' : '/mas')
    await page.locator('[data-interruptor-sencillo]').getByRole('switch').click()
    await page.locator('html.modo-sencillo').waitFor({ state: 'attached' })
    await page.evaluate((r) => (location.hash = r), inicio)
    await page.locator('[data-inicio-sencillo]').waitFor()
  }
  return { ctx, page }
}

async function revisar(role, tema, ancho, sencillo, meta) {
  const et = `${role} ${sencillo ? 'sencillo' : 'completa'} ${ancho} ${tema}${meta ? ' con marca' : ''}`
  const { ctx, page } = await abrir(role, tema, ancho, sencillo, meta)
  const celular = ancho < 1024
  const zona = celular ? '[data-menu-cajon]' : '[data-marco] > aside'
  const menu = page.locator(zona)
  const foto = (n) => page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${n}.png` })
  let fondos = new Set()
  const cuidar = async (donde, t = tema) => {
    await cuadros(page)
    await page.waitForTimeout(250) // la perilla y las flechas terminan de moverse
    const m = await page.evaluate(medirMenu, [zona, t])
    medidos += m.n
    peor = Math.min(peor, m.minimo)
    fondos.add(m.fondo)
    for (const x of m.malos) falla(`${et}: ${donde}: ${x}`)
    if (m.imagen !== 'none') falla(`${et}: ${donde}: el fondo del menú lleva imagen`)
    if (meta && t === 'oscuro' ? m.fondo === MENU.claro.fondo : m.fondo !== MENU[t].fondo) falla(`${et}: ${donde}: fondo del menú ${m.fondo}`)
    if (m.texto !== MENU[t].texto) falla(`${et}: ${donde}: texto del menú ${m.texto}`)
    if (m.logo && m.logo !== LOGO[t]) falla(`${et}: ${donde}: logotipo ${m.logo}`)
    for (const [n, contraFondo, texto] of m.activos) if (contraFondo < 3 || texto < 4.5) falla(`${et}: ${donde}: la opción activa «${n}» no se distingue (${contraFondo.toFixed(2)} y ${texto.toFixed(2)})`)
    return m
  }
  const abrirMenu = async () => {
    if (celular) await page.locator('[data-abrir-menu]').click()
    await menu.waitFor()
  }
  const desplegar = async (donde) => {
    const grupos = menu.locator('[data-menu-agrupado] button[data-grupo]:visible')
    for (let i = 0; i < (await grupos.count()); i++) {
      if ((await grupos.nth(i).getAttribute('aria-expanded')) !== 'true') await grupos.nth(i).click()
      await cuidar(`${donde}, grupo ${await grupos.nth(i).getAttribute('data-grupo')}`)
    }
  }
  try {
    await abrirMenu()
    const m = await cuidar('inicio')
    if (!m.logo) falla(`${et}: no se ve el logotipo del menú`)
    if (!m.activos.length) falla(`${et}: el inicio no queda marcado en el menú`)
    if (m.n < 12) falla(`${et}: solo se midieron ${m.n} elementos`)
    await foto('menu')
    if (sencillo) await menu.locator('[data-menu-ver-todo]').click()
    await desplegar(sencillo ? 'ver todo' : 'menú')
    // Al pasar el cursor.
    if (!celular) {
      await menu.locator('nav a:not([aria-current]):visible').first().hover()
      await cuidar('al pasar el cursor')
      await page.mouse.move(ancho - 5, 400)
    }

    // (d) Cambio de tema con el menú abierto, ida y vuelta.
    const otro = tema === 'claro' ? 'oscuro' : 'claro'
    const interruptor = celular ? menu.getByRole('switch', { name: 'Modo oscuro' }) : page.locator('header').getByRole('switch', { name: 'Modo oscuro' })
    for (const t of [otro, tema]) {
      fondos = new Set()
      await page.evaluate(vigilar, zona)
      await interruptor.click()
      await cuidar(`cambio a ${t}`, t)
      const vistos = await page.evaluate(() => {
        window.__seguir = false
        return window.__menu.length
      })
      // Al tocar, el interruptor puede tomar antes su foco o su cursor; los colores del tema, solo dos: antes y después.
      if (vistos !== 2) falla(`${et}: al cambiar a ${t} el menú tuvo ${vistos} aspectos (se esperan 2)`)
      if (t === otro) await foto(`cambio-a-${otro}`)
    }

    // (c) Mi perfil y otra opción activas.
    fondos = new Set()
    await menu.locator('a[href="#/perfil"]').last().click()
    await page.waitForFunction(() => location.hash === '#/perfil')
    await page.mouse.move(ancho - 5, 400)
    await abrirMenu()
    if (!(await cuidar('Mi perfil')).activos.length) falla(`${et}: «Mi perfil» no queda marcado`)
    if (!sencillo) await foto('perfil')
    const avisos = menu.locator('a[href="#/avisos"]').first()
    if (!(await avisos.isVisible())) await menu.locator('[data-grupo-menu]').filter({ has: page.locator('a[href="#/avisos"]') }).locator('button[data-grupo]').first().click()
    await avisos.click()
    await page.waitForFunction(() => location.hash === '#/avisos')
    await page.mouse.move(ancho - 5, 400)
    await abrirMenu()
    if (!(await cuidar('Avisos')).activos.length) falla(`${et}: «Avisos» no queda marcado`)
    if (fondos.size !== 1) falla(`${et}: el fondo del menú cambia con la sección (${[...fondos].join(' y ')})`)

    // Barra lateral compacta, con las opciones al lado.
    if (!celular && !sencillo) {
      await menu.locator('[data-alternar-compacto]').click()
      await page.mouse.move(ancho - 5, 400)
      await cuidar('compacto')
      await desplegar('compacto')
      await foto('compacto')
    }
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`)
  }
  await ctx.close()
}

const t0 = Date.now()
const TEMAS = ['claro', 'oscuro']
const tareas = [
  ...Object.keys(ENTRAR).flatMap((role) => [390, 1280].flatMap((ancho) => [false, true].flatMap((sencillo) => TEMAS.map((tema) => () => revisar(role, tema, ancho, sencillo))))),
  ...[390, 1280].flatMap((ancho) => TEMAS.map((tema) => () => revisar('familia', tema, ancho, false, MARCA))),
]
const total = tareas.length
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(String(e.message).split('\n')[0]))
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${total} recorridos, ${medidos} mediciones, texto más justo ${peor.toFixed(2)}:1, ${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 90: el menú lateral y su pie siguen el tema en todos los perfiles y vistas')
