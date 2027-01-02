// Mensaje 98 — la app se ajusta a lo ancho en móvil, tableta y web. En la demo, con cada perfil, vista completa y modo
// sencillo, claro y oscuro, abre todas las pantallas (menú, hub y un detalle de cada tipo) y en cada ancho comprueba que:
//   (a) nada se sale de la pantalla: sin desplazamiento horizontal, sin texto cortado ni palabras partidas, sin botones encimados; lo que no
//       cabe (tablas) se desplaza dentro de su bloque;
//   (b) los márgenes son los del modo (16 px en móvil, 24 en tableta, 32 en web), iguales a los dos lados y en todas las
//       pantallas, y el contenido usa el ancho disponible hasta su tope;
//   (c) hay un solo menú: el de abajo hasta 1023 px y el lateral desde 1024, con la misma opción activa;
//   (d) los párrafos no pasan de un renglón cómodo;
//   (e) al girar la tableta con el menú deslizable abierto, se cierra y la pantalla sigue respondiendo.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-98.mjs
//   (QA_CANAL=chrome usa el Chrome instalado; QA_ANCHOS=1920,2560 cambia los anchos; QA_FOTOS=1 guarda capturas en
//   qa-output/m98; QA_ROL=familia recorre un solo perfil; QA_LETRA="'DejaVu Sans'" mide con otra letra; QA_PUBLICO=0 omite las páginas públicas; TABLA=1 imprime las medidas)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { tocar } from './pila-pruebas.mjs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m98'
const FOTOS = process.env.QA_FOTOS === '1'
const ANCHOS = (process.env.QA_ANCHOS ?? '360,390,768,1024,1280').split(',').map(Number)
const CAMBIO_DE_MENU = 1024
/** Margen lateral de cada modo y tope del contenido (los mismos de index.css). */
const margenDe = (ancho) => (ancho < 640 ? 16 : ancho < 1280 ? 24 : 32)
const TOPE = 1600
const LETRAS_POR_RENGLON = 110
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const INICIO = { admin: '/admin', docente: '/docente', familia: '/familia', alumno: '/alumno' }
const HUB = { admin: '/admin/ajustes', docente: '/mas', familia: '/mas', alumno: '/mas' }
const ROLES = process.env.QA_ROL ? [process.env.QA_ROL] : Object.keys(ENTRAR)
const PUBLICAS = ['/', '/iniciar-sesion', '/demo', '/registro-escuela', '/precios', '/preguntas-frecuentes', '/quienes-somos', '/modulo/academy', '/terminos', '/privacidad', '/accesibilidad']

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const tabla = new Map()
let medidas = 0

const cuadro = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))))
async function lista(page) {
  await cuadro(page)
  // La pantalla ya llegó: tiene título o contenido propio (el pie no cuenta) y no hay nada cargando.
  await page.waitForFunction(() => {
    const zona = document.querySelector('#contenido [class*="@container/contenido"]')
    return !!zona && !zona.querySelector('[role=status] .eg-spin') && ([...zona.querySelectorAll('h1')].some((h) => h.getClientRects().length) || zona.innerText.trim().length > 40)
  })
  await cuadro(page)
}
const ir = async (page, ruta) => {
  // La pantalla anterior se queda a la vista mientras baja la nueva: se marca, y se espera a que ya no esté.
  await page.evaluate((r) => {
    if (location.hash.slice(1).split('?')[0] !== r.split('?')[0]) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior])'), ruta)
  await lista(page)
}

/** Lo que se sale, se corta o se encima en la pantalla abierta, y sus medidas. */
const medir = ({ publico, letras }) => {
  const zona = publico ? document.body : document.querySelector('[data-marco]')
  const malos = []
  const W = document.documentElement.clientWidth
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[aria-hidden="true"], .sr-only, dialog:not([open]), [data-inicio-estatico]')
  }
  const nombre = (e) => `${e.tagName.toLowerCase()} «${(e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 45)}»`
  /** El bloque que se desplaza a lo ancho (tabla, pestañas) y que por eso puede traer más de lo que se ve. */
  const deslizable = (e) => {
    for (let p = e; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p
    return null
  }
  if (document.documentElement.scrollWidth > W + 1) malos.push(`se desplaza a lo ancho (${document.documentElement.scrollWidth} px)`)
  const tocables = []
  for (const e of zona.querySelectorAll('*')) {
    if (e.closest('svg') && !e.matches('svg')) continue
    // Mensaje 113: el botón del chat se asoma a la mitad a propósito; lo revisa e2e-mensaje-113.
    if (e.closest('[data-chat-ayuda]')) continue
    if (!visible(e)) continue
    const c = getComputedStyle(e)
    const r = e.getBoundingClientRect()
    const des = deslizable(e.parentElement ?? e)
    const conTexto = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    const tocable = e.matches('a[href], button, select, input, textarea')
    if ((conTexto || tocable || e.matches('svg, img')) && !des && (r.left < -1 || r.right > W + 1)) malos.push(`se sale de la pantalla: ${nombre(e)} (${Math.round(r.left)} a ${Math.round(r.right)})`)
    if (conTexto && c.display !== 'inline') {
      // Texto más ancho que su caja: cortado (overflow hidden) o encimado sobre lo de al lado. line-clamp recorta a propósito.
      const caja = document.createRange()
      caja.selectNodeContents(e)
      const t = caja.getBoundingClientRect()
      if (!e.matches('select, textarea, [data-vista-previa]') && !e.closest('[data-previa-menu], [data-previa-barra], [aria-label="Vista previa de la marca"]') && (t.right > r.right + 2 || t.left < r.left - 2) && !e.querySelector('.absolute, .sr-only') && !/auto|scroll/.test(c.overflowX)) malos.push(`${c.overflowX === 'hidden' ? 'texto cortado' : 'texto fuera de su caja'}: ${nombre(e)}`)
      // Palabra partida a la mitad por falta de espacio (folios, correos y CURP llevan números o signos y sí se parten).
      for (const n of e.childNodes)
        if (n.nodeType === 3 && n.data.length < 200)
          for (const p of n.data.matchAll(/\p{L}{5,}/gu)) {
            const w = document.createRange()
            w.setStart(n, p.index)
            w.setEnd(n, p.index + p[0].length)
            const q = w.getClientRects()
            if (q.length > 1 && q[q.length - 1].top > q[0].top + 4 && !/[@\d._-]/.test(n.data[p.index - 1] ?? '') && !/[@\d._-]/.test(n.data[p.index + p[0].length] ?? '')) malos.push(`palabra partida «${p[0]}» en ${nombre(e)}`)
          }
      if (e.matches('p, li, dd, h1, h2, h3') && e.closest(publico ? 'body' : '#contenido')) {
        const alto = parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.5
        const renglones = Math.max(1, Math.round(t.height / alto))
        const porRenglon = Math.round(e.textContent.trim().length / renglones)
        if (renglones > 1 && porRenglon > letras) malos.push(`renglón de ${porRenglon} letras: ${nombre(e)}`)
      }
    }
    // Dentro de un bloque que se desplaza (menú lateral) solo cuenta la parte que se ve.
    const v = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue
      const q = p.getBoundingClientRect()
      v.top = Math.max(v.top, q.top)
      v.bottom = Math.min(v.bottom, q.bottom)
    }
    if (tocable && !des && !e.matches('.enlace-tarjeta') && c.position !== 'fixed' && !e.closest('[data-barra-inferior], header.sticky, .boton-accesibilidad, [class*="fixed"]')) tocables.push([e, v])
  }
  for (let i = 0; i < tocables.length; i++)
    for (let j = i + 1; j < tocables.length; j++) {
      const [a, x] = tocables[i]
      const [b, y] = tocables[j]
      if (a.contains(b) || b.contains(a)) continue
      if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 3 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) {
        if (a.closest('.tarjeta-tocable') || a.closest('label') !== null || [a, b].some((e) => e.matches('input[type=file], input[type=color], [aria-label="Elegir en el calendario"]'))) continue
        malos.push(`se enciman ${nombre(a)} y ${nombre(b)}`)
      }
    }
  if (publico) return { malos: [...new Set(malos)] }
  const main = document.querySelector('#contenido')
  const aside = document.querySelector('[data-marco] > aside')
  const barra = document.querySelector('[data-barra-inferior]')
  const se_ve = (e) => !!e && e.getClientRects().length > 0
  const inicio = se_ve(aside) ? aside.getBoundingClientRect().right : 0
  // Mensaje 123: las tarjetas de un carrusel salen por la orilla a propósito; cuenta el lugar del carrusel.
  const cajas = [...main.querySelectorAll('header, section, article, .card-tint, h1, .tira-marco')].filter((e) => visible(e) && !e.closest('.tira')).map((e) => e.getBoundingClientRect())
  const izq = Math.min(...cajas.map((r) => r.left)) - inicio
  const der = W - Math.max(...cajas.map((r) => r.right))
  const cab = document.querySelector('[data-marco] header.sticky > div')
  const cs = getComputedStyle(cab)
  const cr = cab.getBoundingClientRect()
  const activa = (z) => [...(z?.querySelectorAll('[aria-current="page"]') ?? [])].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('href'))
  return {
    malos: [...new Set(malos)],
    disponible: W - inicio,
    izq: Math.round(izq),
    der: Math.round(der),
    cabIzq: Math.round(cr.left - inicio + parseFloat(cs.paddingLeft)),
    cabDer: Math.round(W - cr.right + parseFloat(cs.paddingRight)),
    lateral: se_ve(aside),
    barra: se_ve(barra),
    cajon: se_ve(document.querySelector('[data-abrir-menu]')),
    activas: [...activa(barra), ...activa(aside)],
  }
}

async function abrir(ancho, tema, { sencillo = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript(({ t, letra }) => {
    if (location.protocol === 'about:') return
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    // La app usa la letra del sistema y cada equipo trae otra: se mide con Inter (la que la app ya incluye, un poco más
    // ancha que la de los celulares) para que el resultado sea el mismo aquí y en CI. QA_LETRA prueba con otra.
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: `:root { --fuente-sistema: ${letra}, sans-serif !important }` })))
  }, { t: tema, letra: process.env.QA_LETRA ?? "'Inter'" })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => falla(`error de la página: ${e.message}`))
  return { ctx, page, sencillo }
}

async function medirAnchos(page, et, ruta, publico = false) {
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 900 })
    await cuadro(page)
    const m = await page.evaluate(medir, { publico, letras: LETRAS_POR_RENGLON })
    medidas++
    const donde = `${et} ${ancho} px ${ruta}`
    for (const x of m.malos) falla(`${donde}: ${x}`)
    if (FOTOS) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}${ruta.replace(/[/?=]+/g, '-')}-${ancho}.png`, fullPage: process.env.QA_COMPLETA === '1' })
    if (publico) continue
    const margen = Math.max(margenDe(ancho), Math.round((m.disponible - TOPE) / 2))
    if (Math.abs(m.izq - margen) > 1 || Math.abs(m.der - margen) > 1) falla(`${donde}: márgenes de ${m.izq} y ${m.der} px; deben ser ${margen}`)
    if (m.cabIzq !== m.cabDer) falla(`${donde}: el encabezado no está centrado (${m.cabIzq} y ${m.cabDer} px)`)
    const lateral = ancho >= CAMBIO_DE_MENU
    if (m.lateral !== lateral || m.barra === lateral || m.cajon === lateral) falla(`${donde}: menú equivocado (lateral ${m.lateral}, abajo ${m.barra}, botón de menú ${m.cajon})`)
    tabla.set(ancho, { ...(tabla.get(ancho) ?? {}), menu: m.lateral ? 'lateral' : 'abajo', disponible: m.disponible, margen: `${m.izq}/${m.der}`, contenido: m.disponible - m.izq - m.der })
  }
}

/** Una dirección por tipo de pantalla: los identificadores se quitan para no repetir. */
const tipo = (ruta) => ruta.split('?')[0].split('/').map((s) => (/\d|-/.test(s) && !['lugares-qr', 'datos-bancarios', 'usuarios-campus'].includes(s) ? ':id' : s)).join('/')

async function perfil(role, tema, sencillo) {
  const et = `${role} ${tema} ${sencillo ? 'sencillo' : 'completo'}`
  const { ctx, page } = await abrir(1280, tema)
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  await lista(page)
  const rutas = new Map([[INICIO[role], INICIO[role]], [HUB[role], HUB[role]]])
  if (sencillo) {
    await ir(page, HUB[role])
    await page.locator('[data-interruptor-sencillo] [role=switch]').click()
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  for (const [, ruta] of rutas) {
    // Un mapa que crece mientras se recorre: cada pantalla aporta las de sus enlaces.
    await page.setViewportSize({ width: 1280, height: 900 })
    await ir(page, ruta)
    for (const h of await page.evaluate(() => [...document.querySelectorAll('[data-marco] a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))) if (h !== '/' && !rutas.has(tipo(h))) rutas.set(tipo(h), h.split('?')[0])
    // Las tarjetas de hijas e hijos se miden abiertas, que es cuando más llevan.
    for (const b of await page.locator('[data-tarjeta-hijo] h2 button').all()) await tocar(page, b)
    await medirAnchos(page, et, ruta)
    // En modo sencillo también se mide la pantalla completa, la que abre «Ver todo», con la letra grande.
    const todo = page.locator('#contenido').locator('[data-ver-todo], [data-ver-todo-inicio]').first()
    if (sencillo && (await todo.isVisible())) {
      await todo.click()
      await page.mouse.move(0, 0) // el cursor no se queda sobre una tarjeta (su flecha se mueve al pasar encima)
      await cuadro(page)
      for (const b of await page.locator('[data-tarjeta-hijo] h2 button[aria-expanded=false]').all()) await tocar(page, b)
      await medirAnchos(page, `${et} «Ver todo»`, ruta)
    }
  }
  // (c) La misma opción activa al pasar de un menú a otro, y (e) girar con el menú deslizable abierto.
  for (const ruta of [INICIO[role], '/avisos']) {
    await ir(page, ruta)
    for (const ancho of [768, 1024, 768]) {
      await page.setViewportSize({ width: ancho, height: ancho === 768 ? 1024 : 768 })
      await cuadro(page)
      const { activas } = await page.evaluate(medir, { publico: false, letras: LETRAS_POR_RENGLON })
      if (activas.length !== 1) falla(`${et}: en ${ruta} a ${ancho} px hay ${activas.length} opciones activas (${activas})`)
    }
  }
  await page.locator('[data-abrir-menu]').click()
  await page.waitForSelector('[data-menu-cajon][open]')
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForFunction(() => !document.querySelector('[data-menu-cajon]').open, null, { timeout: 3000 }).then(
    () => page.locator('aside a[href="#/avisos"]').first().click({ timeout: 3000 }).catch(() => falla(`${et}: al girar con el menú abierto, el menú lateral no responde`)),
    () => falla(`${et}: al girar con el menú deslizable abierto, se queda abierto sin verse y bloquea la pantalla`),
  )
  console.log(`· ${et}: ${rutas.size} pantallas`)
  await ctx.close()
}

async function publicas(tema) {
  const { ctx, page } = await abrir(1280, tema)
  for (const ruta of PUBLICAS) {
    await page.goto('about:blank')
    await page.goto(`${BASE}#${ruta}`)
    await page.waitForFunction(() => [...document.querySelectorAll('h1')].some((h) => h.getClientRects().length))
    await cuadro(page)
    await medirAnchos(page, `público ${tema}`, ruta, true)
  }
  console.log(`· páginas públicas ${tema}: ${PUBLICAS.length}`)
  await ctx.close()
}

const trabajos = ROLES.flatMap((r) => [false, true].flatMap((s) => (process.env.QA_TEMAS ?? 'claro,oscuro').split(',').map((t) => () => perfil(r, t, s))))
if (process.env.QA_PUBLICO !== '0') trabajos.push(() => publicas('claro'), () => publicas('oscuro'))
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t().catch((e) => falla(`el recorrido se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
if (process.env.TABLA) console.table(Object.fromEntries([...tabla].sort((a, b) => a[0] - b[0])))
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas en ${medidas} medidas`)
  process.exit(1)
}
console.log(`\n✓ ${medidas} pantallas medidas en ${ANCHOS.join(', ')} px, claro y oscuro: sin desbordes, márgenes constantes y el menú que toca en cada ancho`)
