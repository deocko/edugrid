// Mensaje 108 — tarjetas de colores sólidos e iconos con diseño, en el navegador. Con cada perfil de la demo, claro y
// oscuro, vista completa y modo sencillo (y en inglés), abre todas sus secciones y comprueba que:
//   (a) todo texto, liga y contador contrasta 4.5:1 (3:1 los grandes) contra su fondo real;
//   (b) cada tarjeta sólida usa un color de la paleta de rubros, sin degradados, y las de contenido, la misma forma;
//   (c) todo ícono de tarjeta es de los llenos con diseño y contrasta 3:1 con su contenedor;
//   (d) el mismo destino tiene el mismo color en todas las pantallas, salvo dentro de un grupo, donde cede el suyo si otra
//       tarjeta ya lo lleva (Mensaje 121);
//   (e) en 360, 390, 768, 1024 y 1280 px nada se desborda y las tarjetas de un mismo renglón miden igual;
//   (f) al presionar responden, y con «reducir movimiento» quedan quietas.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/ npm run prueba:solidas
//   (QA_ROL y QA_TEMAS acotan; QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m108)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
import { medir as medirContraste } from './contraste-medir.mjs'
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
const FOTOS = process.env.QA_FOTOS === '1'
const lista = (v, d) => (process.env[v] ?? d).split(',')
if (FOTOS) mkdirSync('qa-output/m108', { recursive: true })
const PALETA = [...readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').matchAll(/\.rubro-\w+ \{ --r: #(\w{2})(\w{2})(\w{2});/g)].map((m) => `rgb(${m.slice(1).map((h) => parseInt(h, 16)).join(', ')})`)
const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const COMUNES = ['/avisos', '/notificaciones', '/perfil', '/ajustes/notificaciones', '/privacidad']
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/admin/alumnos', '/admin/familias', '/admin/docentes', '/admin/calificaciones', '/admin/calendario', '/admin/clases', '/admin/aulas', '/admin/escuela', '/pagos', '/facturacion', '/admin/cobro', '/admin/datos-bancarios', '/admin/configuracion', '/admin/lugares-qr', '/admin/permisos', '/admin/respaldo', '/admin/entradas', '/admin/bitacora'],
  docente: ['/docente', '/mas', '/docente/horario', '/docente/asistencia', '/docente/calificaciones', '/docente/tareas', '/docente/chat', '/docente/novedades', '/docente/entradas'],
  familia: ['/familia', '/mas', '/familia/qr', '/familia/chat', '/familia/calendario', '/familia/pagos', '/familia/tarjetas'],
  alumno: ['/alumno', '/mas', '/alumno/horario', '/alumno/tareas', '/alumno/calificaciones', '/alumno/qr', '/alumno/pagos'],
}
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const colorDe = new Map()
let pantallas = 0
let tarjetas = 0
let iconos = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadro = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
async function ir(page, ruta) {
  // La marca se va con la pantalla anterior: así no se mide dos veces la misma.
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) [data-tarjeta-principal]') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta)
  await cuadro(page)
}

/** Tarjetas e íconos a la vista. */
const revisar = (paleta) => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgb = (c) => {
    cv.clearRect(0, 0, 1, 1)
    cv.fillStyle = c
    cv.fillRect(0, 0, 1, 1)
    return [...cv.getImageData(0, 0, 1, 1).data]
  }
  const lum = (c) => rgb(c).slice(0, 3).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  const cr = (a, b) => ((x, y) => (x + 0.05) / (y + 0.05))(...[lum(a), lum(b)].sort((m, n) => n - m))
  const visible = (e) => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 1
  const nombre = (e) => `«${(e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}»`
  const malos = []
  const destinos = []
  const zona = document.querySelector('#contenido')
  const solidas = [...zona.querySelectorAll('.solido, .banda')].filter(visible)
  for (const e of solidas) {
    const c = getComputedStyle(e)
    if (c.backgroundColor === 'rgba(0, 0, 0, 0)') continue
    if (!paleta.includes(c.backgroundColor)) malos.push(`${nombre(e)} usa un color fuera de la paleta: ${c.backgroundColor}`)
    if (c.backgroundImage !== 'none') malos.push(`${nombre(e)} lleva un degradado`)
    if (e.matches('a[href^="#"]') && !e.closest('[data-tarjeta-hijo], [data-pilas], [data-grupo-tarjetas], [data-accesos-rapidos]')) destinos.push([e.getAttribute('href').slice(1).split('?')[0], c.backgroundColor])
  }
  const contenido = [...zona.querySelectorAll('[data-tarjeta-contenido]')].filter(visible)
  for (const e of contenido) if (getComputedStyle(e).borderTopLeftRadius !== getComputedStyle(contenido[0]).borderTopLeftRadius) malos.push(`${nombre(e)} tiene otra forma`)
  const cajas = [...zona.querySelectorAll('.caja-icono')].filter(visible)
  for (const e of cajas) {
    const svg = e.querySelector('svg')
    if (!svg.matches('[data-icono]') && !e.matches('.bg-current')) malos.push(`${nombre(e.parentElement)}: su ícono es de línea fina`)
    const fondo = getComputedStyle(e).backgroundColor
    const cuerpo = svg.matches('[data-icono]') ? [...svg.children].map((p) => getComputedStyle(p).fill).filter((f) => f !== 'none') : [getComputedStyle(svg).color]
    const mejor = Math.max(...cuerpo.map((f) => cr(f, fondo)))
    if (mejor < 3) malos.push(`${nombre(e.parentElement)}: el ícono da ${mejor.toFixed(2)}:1 en su contenedor`)
  }
  // Íconos enormes del mosaico: a todo color, con contraste sobre su pieza y sin texto encima.
  const gigantes = [...zona.querySelectorAll('[data-icono-gigante]')].filter(visible)
  for (const e of gigantes) {
    const pieza = e.closest('.solido, .banda, .mosaico')
    const fondo = getComputedStyle(pieza).backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(pieza.parentElement).backgroundColor : getComputedStyle(pieza).backgroundColor
    const mejor = Math.max(...[...e.querySelectorAll('path')].map((p) => getComputedStyle(p).fill).filter((f) => f !== 'none').map((f) => cr(f, fondo)))
    if (mejor < 3) malos.push(`${nombre(pieza)}: el ícono enorme da ${mejor.toFixed(2)}:1`)
    const trazos = [...e.querySelectorAll('path')].map((p) => p.getBoundingClientRect())
    const letras = document.createTreeWalker(pieza, NodeFilter.SHOW_TEXT)
    for (let n = letras.nextNode(); n; n = letras.nextNode()) {
      if (!n.data.trim() || n.parentElement.closest('.sr-only')) continue
      const r = document.createRange()
      r.selectNodeContents(n)
      for (const q of r.getClientRects()) if (trazos.some((t) => Math.min(t.right, q.right) - Math.max(t.left, q.left) > 2 && Math.min(t.bottom, q.bottom) - Math.max(t.top, q.top) > 2)) malos.push(`«${n.data.trim().slice(0, 40)}» queda sobre el ícono enorme`)
    }
  }
  return { malos: [...new Set(malos)], destinos, tarjetas: solidas.length + contenido.length, iconos: cajas.length + gigantes.length }
}

/** Desborde a lo ancho y tarjetas disparejas en un renglón. */
const acomodo = () => {
  const malos = []
  if (document.documentElement.scrollWidth > innerWidth + 1) malos.push(`se desborda a ${document.documentElement.scrollWidth} px`)
  for (const lista of document.querySelectorAll('#contenido ul.grid, #contenido div.grid')) {
    const filas = {}
    for (const e of lista.querySelectorAll(':scope > .solido, :scope > li > .solido')) {
      const r = e.getBoundingClientRect()
      if (r.width) (filas[Math.round(r.top)] ??= []).push(r)
    }
    for (const f of Object.values(filas)) if (f.some((r) => Math.abs(r.height - f[0].height) > 1)) malos.push('un renglón con tarjetas de distinto alto')
  }
  return malos
}

async function perfil(rol, tema, sencillo, idioma = 'es') {
  const et = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'} ${idioma}`
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: FOTOS ? 2 : 1 })
  await ctx.addInitScript((t) => {
    if (sessionStorage.getItem('m108')) return
    sessionStorage.setItem('m108', '1')
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => falla(`${et}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[rol] }).click()
  await page.waitForSelector('#contenido [data-tarjeta-principal]')
  if (sencillo) {
    await ir(page, rol === 'admin' ? '/admin/ajustes' : '/mas')
    await page.click('[data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  if (idioma === 'en') {
    await page.evaluate(() => localStorage.setItem('edugrid.idioma', 'en'))
    await page.reload()
    await page.waitForSelector('#contenido [data-tarjeta-principal]')
  }
  // Sin transiciones: se mide el color final.
  await page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important }' })
  const rutas = idioma === 'en' ? RUTAS[rol].slice(0, 2) : [...RUTAS[rol], ...COMUNES]
  for (const ruta of rutas) {
    await ir(page, ruta)
    if (ruta === '/familia') {
      const cerradas = page.locator('[data-tarjeta-hijo] button[aria-expanded="false"]')
      for (let n = await cerradas.count(); n > 0; n--) await tocar(page, cerradas.first())
      await cuadro(page)
    }
    pantallas++
    const m = await page.evaluate(revisar, PALETA)
    tarjetas += m.tarjetas
    iconos += m.iconos
    for (const x of m.malos) falla(`${et} ${ruta}: ${x}`)
    for (const [to, color] of m.destinos) {
      const antes = colorDe.get(`${tema} ${to}`)
      if (antes && antes !== color) falla(`${et} ${ruta}: ${to} va en ${color}; en otra pantalla, en ${antes}`)
      colorDe.set(`${tema} ${to}`, color)
    }
    for (const x of await medirContraste(page)) falla(`${et} ${ruta}: ${x.tipo} «${x.texto}» da ${x.contraste}:1 (mínimo ${x.min}; ${x.fg} sobre ${x.bg})`)
    for (const ancho of [360, 768, 1024, 1280, 390]) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await cuadro(page)
      for (const x of await page.evaluate(acomodo)) falla(`${et} ${ancho} px ${ruta}: ${x}`)
      if (FOTOS && (ancho === 390 || ancho === 1280)) await page.screenshot({ path: `qa-output/m108/${et.replaceAll(' ', '-')}${ruta.replaceAll('/', '-')}-${ancho}.png`, fullPage: true })
    }
  }
  // (f) Presión con el cursor y, con movimiento reducido (sistema o panel), nada se mueve.
  if (!sencillo && tema === 'claro' && idioma === 'es') {
    await ir(page, RUTAS[rol][1])
    const presion = async () => {
      const t = page.locator('#contenido .tarjeta-viva').first()
      await t.scrollIntoViewIfNeeded()
      const r = await t.boundingBox()
      await page.mouse.move(r.x + 20, r.y + 20)
      await page.mouse.down()
      await cuadro(page)
      const s = await t.evaluate((e) => getComputedStyle(e).scale)
      await page.mouse.move(2, 2)
      await page.mouse.up()
      return s
    }
    if ((await presion()) !== '0.97') falla(`${et}: la tarjeta no responde al presionarla`)
    await page.evaluate(() => document.documentElement.classList.add('a11y-sin-movimiento'))
    if ((await presion()) !== 'none') falla(`${et}: la tarjeta se mueve con «reducir movimiento» de la app`)
    await page.evaluate(() => document.documentElement.classList.remove('a11y-sin-movimiento'))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    if ((await presion()) !== 'none') falla(`${et}: la tarjeta se mueve con el movimiento reducido del sistema`)
  }
  console.log(`· ${et}`)
  await ctx.close()
}

const trabajos = lista('QA_ROL', 'admin,docente,familia,alumno').flatMap((r) => lista('QA_TEMAS', 'claro,oscuro').flatMap((t) => [() => perfil(r, t, false), () => perfil(r, t, true), ...(t === 'claro' ? [() => perfil(r, t, false, 'en'), () => perfil(r, t, true, 'en')] : [])]))
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t().catch((e) => falla(`el recorrido se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas en ${pantallas} pantallas`)
  process.exit(1)
}
console.log(`\n✓ ${pantallas} pantallas: ${tarjetas} tarjetas en colores de la paleta y ${iconos} iconos con diseño, con contraste suficiente en claro y oscuro`)
