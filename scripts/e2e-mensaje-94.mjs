// Mensaje 94 — sin etiquetas de módulo («EDUGRID Family», «EDUGRID Pay»…) arriba de las tarjetas. En la demo, con cada
// perfil, vista completa y modo sencillo, a 390 px y en escritorio, claro y oscuro, en todas las pantallas del menú:
//   (a) ninguna etiqueta de módulo se ve y la pantalla se titula sola (un h1 visible);
//   (b) el lector de pantalla sigue oyendo el módulo, y la pestaña conserva su título;
//   (c) no queda hueco: la tarjeta empieza justo debajo de «Volver» o, en el inicio, del renglón
//       reservado para «Volver» (Mensaje 100: la tarjeta empieza en el mismo punto en todas las pantallas).
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-94.mjs            (QA_CANAL=chrome usa el Chrome instalado)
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m94'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const FOTOS = { admin: ['/admin', '/pagos'], docente: ['/docente', '/docente/chat'], familia: ['/familia', '/familia/chat', '/familia/pagos'], alumno: ['/alumno', '/alumno/pagos'] }
/** Módulo que oye el lector de pantalla en las pantallas del pedido y en el inicio de cada perfil. */
const MODULO = {
  '/admin': 'EDUGRID Admin', '/docente': 'EDUGRID Academy', '/familia': 'EDUGRID Family', '/alumno': 'EDUGRID Student',
  '/pagos': 'EDUGRID Pay', '/familia/pagos': 'EDUGRID Pay', '/alumno/pagos': 'EDUGRID Pay',
  '/avisos': 'EDUGRID Connect', '/familia/chat': 'EDUGRID Connect', '/docente/chat': 'EDUGRID Connect',
}
/** Máximo entre la tarjeta y lo que tiene arriba: los márgenes del marco (20 px), sin el renglón de la etiqueta (24 px). */
const HUECO = 21

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}

const revisar = () => {
  const main = document.querySelector('#contenido')
  const seVe = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'
  }
  const h1 = [...main.querySelectorAll('h1')].find(seVe)
  const etiqueta = main.querySelector('[data-modulo]')
  const arriba = [...main.querySelectorAll('[data-volver], [data-salir-sencillo]')].filter(seVe).map((e) => e.getBoundingClientRect().bottom)
  const tarjeta = h1?.closest('header')
  return {
    visibles: [...main.querySelectorAll('*')].filter((e) => /^EDUGRID (Admin|Academy|Family|Student|Pay|Connect|Campus)$/.test(e.textContent.trim()) && seVe(e)).map((e) => e.textContent.trim()),
    titulo: h1?.textContent.trim() ?? '',
    modulo: etiqueta && getComputedStyle(etiqueta).display !== 'none' && !etiqueta.closest('[aria-hidden="true"]') ? etiqueta.textContent.trim() : '',
    pestana: document.title,
    hueco: tarjeta ? tarjeta.getBoundingClientRect().top - (arriba.length ? Math.max(...arriba) : (main.querySelector('[data-renglon-volver]') ?? main).getBoundingClientRect().bottom) : null,
  }
}

let pantallas = 0
async function recorrido(role, ancho, tema) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${role} ${ancho} ${tema}: error de la página: ${e.message}`))
  const lista = () => page.waitForFunction(() => [...document.querySelectorAll('#contenido h1')].some((h) => h.getClientRects().length))
  const ir = async (r) => {
    await page.evaluate((x) => {
      // Una marca en el marco actual: al cambiar de pantalla se crea otro, y solo entonces se busca el título.
      if (location.hash.slice(1).split('?')[0] !== x.split('?')[0]) document.querySelector('#contenido').dataset.anterior = ''
      location.hash = x
    }, r)
    await page.waitForFunction(() => !!document.querySelector('#contenido:not([data-anterior])'))
    await page.waitForFunction((x) => location.hash === `#${x}`, r)
    // Dos cuadros: el marco cambia de pantalla antes de buscar su título.
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
    await lista()
  }
  try {
    await page.goto(`${BASE}#/demo`)
    await page.getByRole('button', { name: ENTRAR[role] }).click()
    await page.locator('[data-marco]').waitFor()
    await lista()
    const menu = await page.evaluate(() => [...document.querySelectorAll('[data-menu-cajon] nav a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))
    const rutas = [...new Set([`/${role}`, ...menu, ...FOTOS[role], '/avisos', '/notificaciones', '/perfil'])]
    for (const modo of ['completo', 'sencillo']) {
      if (modo === 'sencillo') {
        await ir(role === 'admin' ? '/admin/ajustes' : '/mas')
        await page.locator('[data-interruptor-sencillo]').getByRole('switch', { name: 'Modo sencillo' }).click()
        await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
      }
      for (const r of rutas) {
        await ir(r)
        const v = await page.evaluate(revisar)
        const et = `${role} ${ancho} ${tema} ${modo} ${r}`
        pantallas++
        if (v.visibles.length) falla(`${et}: se ve «${v.visibles[0]}»`)
        if (!v.titulo) falla(`${et}: la pantalla no tiene título visible`)
        if (MODULO[r] && v.modulo !== MODULO[r]) falla(`${et}: el lector de pantalla oye «${v.modulo}» y no «${MODULO[r]}»`)
        if (!/\S+ · \S+/.test(v.pestana)) falla(`${et}: la pestaña dice «${v.pestana}»`)
        if (v.hueco !== null && (v.hueco < 0 || v.hueco > HUECO)) falla(`${et}: hay ${Math.round(v.hueco)} px arriba de la tarjeta`)
        if (FOTOS[role].includes(r)) await page.screenshot({ path: `${SALIDA}/${et.replace(/[ /]+/g, '-')}.png` })
      }
    }
  } catch (e) {
    falla(`${role} ${ancho} ${tema}: ${e.message.split('\n')[0]}`)
  }
  await ctx.close()
}

const pendientes = Object.keys(ENTRAR).flatMap((r) => [390, 1280].flatMap((a) => ['claro', 'oscuro'].map((t) => [r, a, t])))
await Promise.all([1, 2, 3].map(async () => {
  for (let p = pendientes.shift(); p; p = pendientes.shift()) await recorrido(...p)
}))
await browser.close()
console.log(fallas.size ? `\n${fallas.size} fallas` : `✓ ${pantallas} pantallas sin etiquetas de módulo a la vista, con su título, su módulo para el lector de pantalla y sin huecos`)
process.exit(fallas.size ? 1 : 0)
