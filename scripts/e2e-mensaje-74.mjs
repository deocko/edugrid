// Mensaje 74: panel de activación en /plataforma, de punta a punta (app construida + API + base en memoria).
//   (a) Estado EN VIVO del servidor local: las 5 piezas, el paso que falta y la liga a la guía; la bitácora lo anota.
//   (b) Escenarios simulados calculados por scripts/prueba-mensaje-74.ts (hoy, a medias, todo listo), en escritorio y celular.
// Uso:
//   npm run build:servidor
//   EDUGRID_ADMINS_PLATAFORMA=plataforma.m74@example.com EDUGRID_CLAVE_CIFRADO=clave-de-prueba-m74-inventada-0123456789 \
//     PORT=3074 npm run servidor
//   M74_ESCENARIOS=/tmp/m74 node node_modules/.tmp/prueba-mensaje-74.mjs   (después de esbuild, o npm run prueba:api)
//   M74_ESCENARIOS=/tmp/m74 node scripts/e2e-mensaje-74.mjs
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3074/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m74'
const ESCENARIOS = process.env.M74_ESCENARIOS ?? '/tmp/m74'
const PLATAFORMA = 'plataforma.m74@example.com'
const CLAVE = 'Activa-2026-ok'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const api = async (ruta, cuerpo, token, pase) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  if (pase) headers['x-edugrid-pase'] = pase
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo !== undefined ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const totp = (secreto, t = Date.now()) => {
  let bits = 0
  let valor = 0
  const bytes = []
  for (const c of secreto.replace(/[^A-Z2-7]/g, '')) {
    valor = (valor << 5) | B32.indexOf(c)
    bits += 5
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(Math.floor(t / 30000)))
  const h = createHmac('sha1', Buffer.from(bytes)).update(contador).digest()
  return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: 'Oficina EDUGRID M74 (prueba)', niveles: ['primaria'], correoContacto: 'oficina.m74@example.com' }, admin: { nombre: 'Soporte (prueba)', correo: PLATAFORMA, contrasena: CLAVE } })
if (reg.status >= 300) fail(`registro plataforma: ${JSON.stringify(reg.body)}`)

const browser = await chromium.launch()
const errors = []
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
const page = await ctx.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${BASE}#/iniciar-sesion`)
await page.getByLabel('Correo electrónico').fill(PLATAFORMA)
await page.getByLabel('Contraseña').fill(CLAVE)
await page.getByRole('button', { name: 'Entrar' }).click()
await page.waitForURL(/#\/admin$/)
await page.goto(`${BASE}#/plataforma`)
await page.getByRole('button', { name: 'Generar código QR' }).click()
const secreto = (await page.locator('[data-secreto-2fa]').innerText()).trim()
await page.getByLabel('Código de 6 dígitos').fill(totp(secreto))
await page.getByRole('button', { name: 'Activar' }).click()
await page.getByRole('button', { name: 'Ya los guardé, entrar al panel' }).click()
await page.locator('[data-tablero]').waitFor()

// ── (a) En vivo
await page.getByRole('tab', { name: 'Activación' }).click()
await page.locator('[data-activacion]').waitFor()
const piezas = await page.locator('[data-activacion-pieza]').evaluateAll((xs) => xs.map((x) => `${x.getAttribute('data-activacion-pieza')}:${x.getAttribute('data-estado')}`))
if (piezas.length !== 5) fail(`se esperaban 5 piezas: ${piezas}`)
const ligas = await page.getByRole('link', { name: 'Guía paso a paso' }).evaluateAll((xs) => xs.map((x) => x.getAttribute('href')))
if (!ligas.every((l) => /^https:\/\/github\.com\/deocko\/edugrid\/blob\/main\/docs\/activacion\/[A-Z0-9-]+\.md$/.test(l))) fail(`ligas: ${ligas}`)
await page.screenshot({ path: `${SALIDA}/01-en-vivo-servidor-local.png`, fullPage: true })
step(`en vivo: ${piezas.join(', ')}; 5 ligas a docs/activacion/`)
const token = await page.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null')?.token)
const pase = await page.evaluate(() => sessionStorage.getItem('edugrid.plataforma.pase'))
const bit = await api('cuenta/plataforma-bitacora', undefined, token, pase)
const act = (bit.body?.entradas ?? []).filter((x) => x.accion.startsWith('activacion-'))
if (!act.length || act.some((x) => /@/.test(x.detalle ?? ''))) fail(`bitácora: ${JSON.stringify(act)}`)
await page.getByRole('tab', { name: 'Bitácora' }).click()
await page.getByText('activacion-', { exact: false }).first().waitFor()
await page.screenshot({ path: `${SALIDA}/02-bitacora-cambios.png` })
step(`bitácora: ${act.length} entradas activacion-* sin correos`)

// ── (b) Escenarios simulados (respuestas calculadas por la prueba de la API)
const escenario = async (nombre, archivo, movil = false) => {
  const datos = readFileSync(`${ESCENARIOS}/${nombre}.json`, 'utf8')
  await page.route('**/api/cuenta/plataforma-activacion', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: datos }))
  if (movil) await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('tab', { name: 'Escuelas' }).click()
  await page.getByRole('tab', { name: 'Activación' }).click()
  const listos = JSON.parse(datos).listos
  await page.locator(`[data-activacion="${listos}/5"]`).waitFor()
  await page.screenshot({ path: `${SALIDA}/${archivo}`, fullPage: true })
  await page.unroute('**/api/cuenta/plataforma-activacion')
  if (movil) await page.setViewportSize({ width: 1280, height: 900 })
  step(`escenario «${nombre}»: ${listos} de 5 → ${archivo}`)
}
await escenario('hoy', '03-hoy-escritorio.png')
await escenario('hoy', '04-hoy-celular.png', true)
await escenario('a-medias', '05-a-medias.png')
await escenario('todo-listo', '06-todo-listo.png')

await browser.close()
if (errors.length) fail(`errores en la página: ${errors.join(' | ')}`)
console.log('Mensaje 74 e2e OK')
