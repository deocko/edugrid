// Mensaje 25: burbuja para instalar EDUGRID en el celular, de punta a punta (app construida).
// Uso: npx vite build && npx vite preview --port 4173   y luego  node scripts/e2e-mensaje-25.mjs
//      (QA_URL=<url> para otra dirección, por ejemplo la vista previa del PR)
// El aviso de instalación de Chrome (beforeinstallprompt) se simula: Playwright no lo dispara solo.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m25'
mkdirSync(SALIDA, { recursive: true })
const fail = (m) => {
  console.error(`✗ ${m}`)
  process.exit(1)
}
const step = (m) => console.log(`✓ ${m}`)

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const MOVIL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const contexto = async (opciones, initScript) => {
  const ctx = await browser.newContext(opciones)
  if (initScript) await ctx.addInitScript(initScript)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
/** Aviso de instalación simulado: llega al cargar (antes de entrar), como en Chrome. */
const conEvento = (resultado) => `
  window.__instalar = { prompts: 0 }
  window.addEventListener('load', () => {
    const e = new Event('beforeinstallprompt', { cancelable: true })
    let elegir
    e.userChoice = new Promise((r) => (elegir = r))
    e.prompt = async () => { window.__instalar.prompts++; setTimeout(() => elegir({ outcome: '${resultado}', platform: 'web' }), 50) }
    window.dispatchEvent(e)
    window.__instalar.cancelado = e.defaultPrevented
  })`
const entrarComoFamilia = async (page) => {
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: 'Ingresar como familia.' }).click()
  await page.waitForURL(/#\/familia$/)
}
const burbuja = (page) => page.getByRole('dialog', { name: 'Instala EDUGRID en tu celular' })
const sinBurbuja = async (page, motivo) => {
  await page.waitForTimeout(2500)
  if (await burbuja(page).count()) fail(`La burbuja apareció ${motivo}`)
}
/** Contraste del texto contra el fondo de la burbuja (WCAG). */
const contraste = (page) =>
  burbuja(page).evaluate((el) => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number)
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (a, b) => {
      const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m)
      return (x + 0.05) / (y + 0.05)
    }
    const fondo = getComputedStyle(el).backgroundColor
    const textos = [...el.querySelectorAll('h2, p, strong')].map((n) => ratio(getComputedStyle(n).color, fondo))
    const boton = el.querySelector('button[aria-label="Instalar EDUGRID"]')
    if (boton) textos.push(ratio(getComputedStyle(boton).color, getComputedStyle(boton).backgroundColor))
    return Math.min(...textos)
  })

// ── 1. Android/Chrome con el aviso: aparece tras entrar, «Instalar» abre el diálogo y al aceptar no vuelve
let p = await contexto({ ...MOVIL, userAgent: ANDROID }, conEvento('accepted'))
await p.goto(`${BASE}#/demo`)
await sinBurbujaEnAcceso(p)
await entrarComoFamilia(p)
if (await burbuja(p).count()) fail('La burbuja salió de inmediato; debe esperar a que cargue el inicio')
await burbuja(p).waitFor({ timeout: 5000 })
if ((await burbuja(p).getAttribute('data-instalar-app')) !== 'evento') fail('Con el aviso del navegador la burbuja no ofrece «Instalar»')
if (!(await p.evaluate(() => window.__instalar.cancelado))) fail('No se evitó la mini barra de Chrome (preventDefault)')
await burbuja(p).locator('img').first().waitFor()
const caja = await burbuja(p).boundingBox()
const menu = await p.getByRole('navigation', { name: 'Navegación principal' }).locator('ul').boundingBox()
if (!caja || !menu || caja.y + caja.height > menu.y) fail('La burbuja tapa la barra de abajo')
if (caja.x + caja.width < 390 - 20) fail('La burbuja no está abajo a la derecha')
const cClaro = await contraste(p)
if (cClaro < 4.5) fail(`Contraste insuficiente en claro: ${cClaro.toFixed(2)}`)
await p.screenshot({ path: `${SALIDA}/01-familia-android-claro.png` })
await burbuja(p).getByRole('button', { name: 'Instalar EDUGRID' }).click()
await burbuja(p).waitFor({ state: 'detached' })
if ((await p.evaluate(() => window.__instalar.prompts)) !== 1) fail('«Instalar» no abrió el diálogo del sistema (prompt)')
const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem('edugrid.instalarApp') ?? '{}'))
if (guardado.instalada !== true) fail(`Al aceptar no quedó como instalada: ${JSON.stringify(guardado)}`)
await p.reload()
await p.waitForURL(/#\/familia$/)
await sinBurbuja(p, 'después de instalar la app')
step(`Android: tras entrar como familia (390 px) la burbuja aparece con icono, texto y «Instalar» (contraste ${cClaro.toFixed(1)}:1), queda arriba de la barra de abajo; «Instalar» abre el diálogo del sistema y al aceptar no vuelve`)
await p.context().close()

async function sinBurbujaEnAcceso(page) {
  await page.getByRole('button', { name: 'Ingresar como familia.' }).waitFor()
  await sinBurbuja(page, 'en la pantalla de acceso')
}

// ── 2. Si cancela el diálogo, la burbuja sigue disponible; contraste en oscuro
p = await contexto({ ...MOVIL, userAgent: ANDROID, colorScheme: 'dark' }, conEvento('dismissed'))
await entrarComoFamilia(p)
await burbuja(p).waitFor({ timeout: 5000 })
const cOscuro = await contraste(p)
if (cOscuro < 4.5) fail(`Contraste insuficiente en oscuro: ${cOscuro.toFixed(2)}`)
await p.screenshot({ path: `${SALIDA}/02-familia-android-oscuro.png` })
await burbuja(p).getByRole('button', { name: 'Instalar EDUGRID' }).click()
await p.waitForFunction(() => window.__instalar.prompts === 1)
await burbuja(p).locator('[data-pasos-manual]').waitFor()
step(`Oscuro: contraste ${cOscuro.toFixed(1)}:1; si la persona cancela el diálogo, la burbuja queda con los pasos para instalar desde el menú`)
await p.context().close()

// ── 3. Sin el aviso (navegador sin soporte): pasos manuales; la X la quita en la sesión y 7 días
p = await contexto({ ...MOVIL, userAgent: ANDROID })
await entrarComoFamilia(p)
await burbuja(p).waitFor({ timeout: 5000 })
if ((await burbuja(p).getAttribute('data-instalar-app')) !== 'manual') fail('Sin el aviso no se muestran los pasos manuales')
if (await burbuja(p).getByRole('button', { name: 'Instalar EDUGRID' }).count()) fail('Sin el aviso no debe haber botón «Instalar»')
await burbuja(p).getByRole('button', { name: /Cerrar/ }).click()
await burbuja(p).waitFor({ state: 'detached' })
const cerrada = await p.evaluate(() => JSON.parse(localStorage.getItem('edugrid.instalarApp') ?? '{}'))
const dias = (new Date(cerrada.cerradaHasta).getTime() - Date.now()) / 86_400_000
if (!(dias > 6.9 && dias <= 7.01)) fail(`La X no guardó 7 días: ${JSON.stringify(cerrada)}`)
await p.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link').nth(1).click()
await sinBurbuja(p, 'en otra pantalla de la misma sesión tras cerrarla')
await p.reload()
await sinBurbuja(p, 'al recargar dentro de los 7 días')
await p.evaluate(() => localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: new Date(Date.now() - 1000).toISOString() })))
await p.reload()
await burbuja(p).waitFor({ timeout: 5000 })
step('Sin el aviso del navegador: pasos «menú → Instalar app»; la X la quita en esa sesión y por 7 días (clave edugrid.instalarApp); pasados los 7 días vuelve')
await p.context().close()

// ── 4. iOS: «Compartir → Agregar a inicio», sin botón de instalar
p = await contexto({ ...MOVIL, userAgent: IPHONE })
await entrarComoFamilia(p)
await burbuja(p).waitFor({ timeout: 5000 })
const pasos = burbuja(p).locator('[data-pasos-ios]')
await pasos.getByText('Compartir').waitFor()
await pasos.getByText('Agregar a inicio').waitFor()
if (await pasos.locator('svg').count() < 1) fail('iOS: falta el icono de Compartir')
if (await burbuja(p).getByRole('button', { name: 'Instalar EDUGRID' }).count()) fail('iOS no debe tener botón «Instalar»')
await p.screenshot({ path: `${SALIDA}/03-familia-ios.png` })
step('iOS: la burbuja muestra «Toca Compartir → Agregar a inicio» con el icono de Compartir y sin botón de instalar')
await p.context().close()

// ── 5. Ya instalada (standalone): no aparece; en escritorio tampoco
p = await contexto({ ...MOVIL, userAgent: ANDROID }, `
  const original = window.matchMedia.bind(window)
  window.matchMedia = (q) => (q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : original(q))`)
await entrarComoFamilia(p)
await sinBurbuja(p, 'con la app ya instalada (standalone)')
await p.context().close()
p = await contexto({ ...MOVIL, userAgent: IPHONE }, `Object.defineProperty(navigator, 'standalone', { get: () => true })`)
await entrarComoFamilia(p)
await sinBurbuja(p, 'en iOS abierta desde la pantalla de inicio (navigator.standalone)')
await p.context().close()
p = await contexto({ viewport: { width: 1280, height: 900 } }, conEvento('accepted'))
await entrarComoFamilia(p)
await sinBurbuja(p, 'en escritorio')
await p.context().close()
step('No aparece con la app instalada (display-mode: standalone y navigator.standalone de iOS) ni en escritorio')

// ── 6. Otros perfiles también la ven (cualquier sesión)
for (const [boton, ruta] of [['Ingresar como administración.', /#\/admin$/], ['Ingresar como docente.', /#\/docente$/], ['Ingresar como estudiante.', /#\/alumno$/]]) {
  p = await contexto({ ...MOVIL, userAgent: ANDROID }, conEvento('accepted'))
  await p.goto(`${BASE}#/demo`)
  await p.getByRole('button', { name: boton }).click()
  await p.waitForURL(ruta)
  await burbuja(p).waitFor({ timeout: 5000 })
  await p.context().close()
}
step('Administrador, docente y alumno también la ven después de entrar')

// ── 7. Manifiesto y service worker intactos (rutas relativas: se instala por origen)
p = await contexto({ ...MOVIL, userAgent: ANDROID })
await p.goto(`${BASE}#/iniciar-sesion`)
const m = await p.evaluate(async () => {
  const link = document.querySelector('link[rel="manifest"]')
  const r = await fetch(link.href)
  const sw = await fetch(new URL('sw.js', document.baseURI))
  const reg = await navigator.serviceWorker.ready
  return { ok: r.ok, manifest: await r.json(), sw: sw.ok, scope: reg.scope, base: document.baseURI.split('#')[0] }
})
if (!m.ok || !m.sw) fail('No se sirve el manifiesto o sw.js')
const mf = m.manifest
if (mf.display !== 'standalone' || mf.start_url !== './' || mf.scope !== './' || mf.short_name !== 'EDUGRID') fail(`Manifiesto cambiado: ${JSON.stringify(mf)}`)
const tamanos = mf.icons.map((i) => `${i.sizes}/${i.purpose ?? 'any'}`)
for (const t of ['192x192/any', '512x512/any', '512x512/maskable']) if (!tamanos.includes(t)) fail(`Falta el icono ${t}`)
if (!m.base.startsWith(m.scope)) fail(`El service worker no cubre la app: ${m.scope}`)
step(`Manifiesto (standalone, start_url y scope relativos, iconos 192/512/maskable) y service worker (scope ${new URL(m.scope).pathname}) intactos`)
await p.context().close()

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\nMensaje 25: todo correcto.')
