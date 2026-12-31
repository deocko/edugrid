// Mensaje 70: la app (y la PWA instalada) se actualiza sola cuando se publica una versión nueva.
// Sin servidor de la API: sirve dist/ (compilación de Pages) y simula la publicación cambiando de carpeta.
// Uso:
//   EDUGRID_VERSION=prueba70aaaa npm run build && node scripts/e2e-mensaje-70.mjs
// Casos: (1) sin captura → recarga sola y corre la versión nueva; (2) con texto a medio escribir → no recarga,
// muestra el aviso; al borrar y salir del campo se actualiza sola; (3) al volver a primer plano revisa y se
// actualiza; (4) si la red sigue sirviendo la versión vieja, una sola recarga y luego queda el aviso (sin ciclo).
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { extname, join } from 'node:path'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m70'
mkdirSync(SALIDA, { recursive: true })
const A = JSON.parse(readFileSync('dist/version.json', 'utf8')).version
const B = `${A.slice(0, -4)}bbbb`
if (A.length !== B.length || A === B) throw new Error('compila con EDUGRID_VERSION=prueba70aaaa')

// Dos publicaciones: la actual (A) y la nueva (B) con el identificador cambiado en el código y en version.json.
const TMP = '/tmp/edugrid-m70'
rmSync(TMP, { recursive: true, force: true })
cpSync('dist', `${TMP}/a`, { recursive: true })
cpSync('dist', `${TMP}/b`, { recursive: true })
for (const f of readdirSync(`${TMP}/b/assets`).filter((f) => f.endsWith('.js'))) {
  const p = `${TMP}/b/assets/${f}`
  writeFileSync(p, readFileSync(p, 'utf8').replaceAll(A, B))
}
writeFileSync(`${TMP}/b/version.json`, JSON.stringify({ version: B }))

let publicada = 'a'
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' }
const servidor = createServer((req, res) => {
  let ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/edugrid/, '')
  if (ruta === '' || ruta.endsWith('/')) ruta += 'index.html'
  const archivo = join(TMP, publicada, ruta)
  if (!existsSync(archivo)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': tipos[extname(archivo)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  res.end(readFileSync(archivo))
})
await new Promise((r) => servidor.listen(0, r))
const URL_APP = `http://localhost:${servidor.address().port}/edugrid/`

let n = 0
const step = (m) => console.log(`✓ ${++n}. ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const version = (page) => page.evaluate(() => document.documentElement.dataset.version)
const revisar = (page) => page.evaluate(() => window.dispatchEvent(new Event('edugrid:revisar-version')))
const esperarVersion = async (page, v) => {
  await page.waitForFunction((v) => document.documentElement.dataset.version === v, v, { timeout: 10000 })
}

const browser = await chromium.launch()
try {
  const abrir = async () => {
    publicada = 'a'
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-MX' })
    const page = await ctx.newPage()
    const errores = []
    page.on('pageerror', (e) => errores.push(e.message))
    await page.goto(`${URL_APP}#/iniciar-sesion`)
    await page.getByText('Qué gusto verte de nuevo').waitFor()
    await page.evaluate(() => navigator.serviceWorker.ready)
    if ((await version(page)) !== A) fail('no arranca en la versión A')
    return { ctx, page, errores }
  }

  // (1) Sin captura: se publica B y la app recarga sola, sin aviso, en la misma pantalla.
  {
    const { ctx, page, errores } = await abrir()
    publicada = 'b'
    await revisar(page)
    await esperarVersion(page, B)
    await page.getByText('Qué gusto verte de nuevo').waitFor()
    if (!page.url().includes('#/iniciar-sesion')) fail(`cambió de pantalla: ${page.url()}`)
    await page.waitForTimeout(800)
    if (await page.locator('[data-aviso-version]').count()) fail('quedó el aviso después de actualizar')
    if (errores.length) fail(errores.join(' | '))
    step('sin nada capturado, la app se actualiza sola a la versión nueva y se queda en la misma pantalla')
    await ctx.close()
  }

  // (2) Con texto a medio escribir: no recarga, avisa; al borrar y salir del campo, se actualiza sola.
  {
    const { ctx, page } = await abrir()
    // La copia de Pages no trae formularios en el acceso: se agrega un campo de comentario como cualquiera de la app.
    await page.evaluate(() => {
      const t = document.createElement('textarea')
      t.setAttribute('aria-label', 'Comentario de prueba')
      document.querySelector('main, #root')?.prepend(t)
    })
    const campo = page.getByLabel('Comentario de prueba')
    await campo.fill('La reunión de padres es el viernes')
    publicada = 'b'
    await revisar(page)
    await page.locator('[data-aviso-version]').waitFor({ timeout: 5000 })
    if ((await version(page)) !== A) fail('recargó con texto capturado')
    await page.screenshot({ path: `${SALIDA}/aviso-captura-movil.png` })
    // Salir de la app con la captura todavía ahí tampoco recarga.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForTimeout(2000)
    if ((await version(page)) !== A) fail('recargó al pasar a segundo plano con texto capturado')
    await page.evaluate(() => {
      delete document.visibilityState
    })
    step('con texto a medio escribir no recarga (ni en segundo plano) y muestra «Hay una versión nueva»')
    await campo.fill('')
    await campo.blur()
    await esperarVersion(page, B)
    step('al vaciar el campo y salir de él, se actualiza sola')
    await ctx.close()
  }

  // (3) PWA que estaba en segundo plano: al volver a primer plano revisa y se actualiza.
  {
    const { ctx, page } = await abrir()
    publicada = 'b'
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await esperarVersion(page, B)
    step('al volver a la app (segundo plano → primer plano) revisa la versión y se actualiza sola')
    await ctx.close()
  }

  // (4) La red todavía sirve el código viejo aunque version.json ya diga B: una recarga y luego aviso, sin ciclo.
  {
    const { ctx, page } = await abrir()
    writeFileSync(`${TMP}/a/version.json`, JSON.stringify({ version: B }))
    let cargas = 0
    page.on('load', () => cargas++)
    await revisar(page)
    await page.locator('[data-aviso-version]').waitFor({ timeout: 10000 })
    await page.waitForTimeout(2500)
    if (cargas !== 1) fail(`se recargó ${cargas} veces`)
    writeFileSync(`${TMP}/a/version.json`, JSON.stringify({ version: A }))
    step('si la red aún sirve la versión anterior, recarga una sola vez y deja el aviso con «Recargar» (sin ciclo)')
    await ctx.close()
  }
} finally {
  await browser.close()
  servidor.close()
}
