// Mensaje 87 — la barra de menú de abajo es siempre del mismo color. En la demo, con cada perfil, claro y oscuro, a
// 390 px (y en tableta), toca todas las opciones de la barra y abre todas las del menú, y en cada cuadro comprueba que:
//   (a) el fondo de la barra es opaco y es la superficie del tema (#F9FBFD en claro, #101D32 en oscuro), su borde es
//       el mismo, y ni la posición ni el tamaño cambian;
//   (b) lo activo se marca solo en ícono y nombre (sin fondo propio), con 4.5:1 en el nombre y 3:1 en los íconos;
//   (c) la marca de la escuela y un color de menú guardado antes no cambian la barra; en escritorio no aparece.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-87.mjs            (QA_CANAL=chrome usa el Chrome instalado)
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m87'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const FONDO = { claro: 'rgb(249, 251, 253)', oscuro: 'rgb(16, 29, 50)' }
const BORDE = { claro: 'rgb(213, 227, 231)', oscuro: 'rgb(34, 52, 79)' }
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}

/** Anota en cada cuadro el aspecto de la barra, para ver también los estados intermedios al cambiar de sección. */
const vigilar = () => {
  window.__barra = new Set()
  const mirar = () => {
    const nav = document.querySelector('[data-barra-inferior]')
    const ul = nav?.querySelector('ul')
    if (!ul) window.__barra.add('sin barra')
    else {
      const [c, r] = [getComputedStyle(ul), ul.getBoundingClientRect()]
      window.__barra.add(JSON.stringify({ fondo: c.backgroundColor, imagen: c.backgroundImage, opacidad: c.opacity, borde: c.borderTopColor, ancho: c.borderTopWidth, nav: getComputedStyle(nav).backgroundColor, caja: [r.x, r.y, r.width, r.height].map(Math.round) }))
    }
    requestAnimationFrame(mirar)
  }
  mirar()
}

/** Botones de la barra: color, fondo propio y contraste contra la barra. */
const botones = () => {
  const lum = (c) => {
    const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ul = document.querySelector('[data-barra-inferior] ul')
  const barra = getComputedStyle(ul).backgroundColor
  return [...ul.querySelectorAll('a')].map((a) => {
    const [c, caja] = [getComputedStyle(a), a.getBoundingClientRect()]
    const [x, y] = [lum(c.color), lum(barra)].sort((m, n) => n - m)
    return { to: a.getAttribute('href').slice(1), activo: a.getAttribute('aria-current') === 'page', nombre: a.textContent, color: c.color, trazo: getComputedStyle(a.querySelector('svg')).stroke, fondo: c.backgroundColor, sombra: c.boxShadow, transicion: c.transitionDuration, contraste: (x + 0.05) / (y + 0.05), alto: caja.height, ancho: caja.width }
  })
}

async function abrir(role, tema, ancho, meta) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  // Mensaje 89: el campus se activa en «Más»/«Configuración».
  const inicio = await page.waitForFunction(() => /^#\/(admin|docente|familia|alumno)$/.test(location.hash) && location.hash).then((h) => h.jsonValue())
  await page.evaluate((r) => (location.hash = r), role === 'admin' ? '/admin/ajustes' : '/mas')
  await page.locator('[data-interruptor-campus-demo]').getByRole('switch').click()
  await page.locator('[data-interruptor-campus-demo="activado"]').waitFor()
  await page.evaluate((r) => (location.hash = r), inicio)
  await page.waitForFunction((r) => location.hash === r && !document.querySelector('[data-interruptor-campus-demo]'), inicio)
  if (meta) {
    await page.evaluate((m) => {
      const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
      Object.assign(db.meta, m)
      localStorage.setItem('edugrid.demo.db.v1', JSON.stringify(db))
    }, meta)
    await page.reload()
  }
  await page.locator('#contenido h1').first().waitFor()
  return { ctx, page }
}

async function revisar(role, tema, ancho, meta, nombre = '') {
  const et = `${role} ${tema} ${ancho}${nombre}`
  const { ctx, page } = await abrir(role, tema, ancho, meta)
  const ruta = () => page.evaluate(() => location.hash.slice(1))
  try {
    if (meta && !(await page.evaluate((p) => getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim() === p, meta.branding.primary))) falla(`${et}: la marca de prueba no se aplicó`)
    await page.evaluate(vigilar)
    const enBarra = await page.locator('[data-barra-inferior] a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
    const enMenu = await page.locator('[data-menu-cajon] a[href^="#/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
    const otras = [...new Set([...enMenu, '/perfil', '/notificaciones'])].filter((r) => r !== '/' && !enBarra.includes(r))
    if (enBarra.length < 5 || otras.length < 3) falla(`${et}: faltan opciones por recorrer (${enBarra.length} y ${otras.length})`)
    let vistas = 0
    for (const to of [...enBarra, ...otras]) {
      if (enBarra.includes(to)) await page.locator(`[data-barra-inferior] a[href="#${to}"]`).click()
      else await page.evaluate((r) => (location.hash = r), to)
      await page.waitForFunction((r) => location.hash.startsWith(`#${r}`), to)
      // Primero se quita la pantalla anterior y luego llega la nueva (cada una se descarga al abrirla).
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      await page.locator('#contenido h1').first().waitFor()
      // El cursor fuera de la barra: se mide el color en reposo, no el de «al pasar».
      await page.mouse.move(5, 300)
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      vistas++
      const bs = await page.evaluate(botones)
      const act = bs.filter((b) => b.activo)
      if (enBarra.includes(to) && (act.length !== 1 || act[0].to !== to)) falla(`${et}: ${to} no queda marcada en la barra`)
      if (act.length > 1) falla(`${et}: ${to}: ${act.length} opciones activas`)
      for (const b of bs) {
        if (b.fondo !== 'rgba(0, 0, 0, 0)') falla(`${et}: ${to}: «${b.nombre}» trae fondo propio (${b.fondo})`)
        if (b.transicion !== '0s') falla(`${et}: ${to}: «${b.nombre}» cambia de color con transición`)
        if (b.trazo !== b.color) falla(`${et}: ${to}: el ícono de «${b.nombre}» no lleva el color del nombre`)
        if (b.contraste < 4.5) falla(`${et}: ${to}: «${b.nombre}» da ${b.contraste.toFixed(2)}:1`)
        if (Math.min(b.alto, b.ancho) < 43.5) falla(`${et}: ${to}: «${b.nombre}» mide ${b.ancho}×${b.alto}`)
        if (act[0] && !b.activo && b.color === act[0].color) falla(`${et}: ${to}: la opción activa no se distingue`)
      }
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) falla(`${et}: ${to} se desborda a lo ancho`)
      if (enBarra.includes(to) && ancho === 390) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${enBarra.indexOf(to) + 1}.png` })
    }
    const vistos = [...(await page.evaluate(() => [...window.__barra]))]
    if (vistos.length !== 1) falla(`${et}: la barra tuvo ${vistos.length} aspectos: ${vistos.slice(0, 4).join(' | ')}`)
    const b = vistos[0] === 'sin barra' ? {} : JSON.parse(vistos[0])
    if (b.fondo !== FONDO[tema] || b.imagen !== 'none' || b.opacidad !== '1') falla(`${et}: fondo de la barra ${b.fondo} (se espera ${FONDO[tema]})`)
    if (b.borde !== BORDE[tema] || b.ancho !== '1px') falla(`${et}: borde de la barra ${b.ancho} ${b.borde}`)
    console.log(`✓ ${et}: ${vistas} secciones, barra ${b.fondo}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} en ${await ruta().catch(() => '?')}`)
  }
  await ctx.close()
}

async function escritorio() {
  const { ctx, page } = await abrir('admin', 'claro', 1280)
  if (await page.locator('[data-barra-inferior]').isVisible()) falla('en escritorio no debe verse la barra de abajo')
  await ctx.close()
}

const t0 = Date.now()
// Escuela con marca propia y con el color de menú que antes se podía elegir.
const MARCA = { branding: { logo: null, primary: '#8c1d40', accent: '#f0a500' }, appearance: { cards: 'verde', menu: 'rosa' } }
const TEMAS = ['claro', 'oscuro']
const tareas = [
  ...TEMAS.flatMap((tema) => Object.keys(ENTRAR).map((role) => () => revisar(role, tema, 390))),
  ...TEMAS.map((tema) => () => revisar('familia', tema, 390, MARCA, ' con marca')),
  () => revisar('admin', 'claro', 768),
  escritorio,
]
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(String(e.message).split('\n')[0]))
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 87: la barra de abajo es del mismo color en todas las secciones')
