// Mensaje 76: la pieza «Respaldos automáticos» del panel de activación en cada estado del respaldo
// (al día con respaldo semanal —el caso real del 18 de diciembre—, exitoso, fallido y vencido), en claro y oscuro,
// con la medición de contraste WCAG AA de cada texto de la tarjeta.
// Uso:
//   npm run build:servidor
//   EDUGRID_ADMINS_PLATAFORMA=plataforma.m74@example.com EDUGRID_CLAVE_CIFRADO=clave-de-prueba-m76-inventada-0123456789 \
//     PORT=3074 npm run servidor
//   M76_ESCENARIOS=/tmp/m76 node node_modules/.tmp/prueba-mensaje-76.mjs   (después de esbuild, o npm run prueba:api)
//   M76_ESCENARIOS=/tmp/m76 node scripts/e2e-mensaje-76.mjs
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3074/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m76'
const ESCENARIOS = process.env.M76_ESCENARIOS ?? '/tmp/m76'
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

const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: 'Oficina EDUGRID M76 (prueba)', niveles: ['primaria'], correoContacto: 'oficina.m76@example.com' }, admin: { nombre: 'Soporte (prueba)', correo: PLATAFORMA, contrasena: CLAVE } })
if (reg.status >= 300) fail(`registro plataforma: ${JSON.stringify(reg.body)}`)

const browser = await chromium.launch()
const errors = []
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
await ctx.addInitScript(() => localStorage.setItem('edugrid.tema', sessionStorage.getItem('m76.tema') || 'claro'))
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


await page.getByRole('tab', { name: 'Activación' }).click()
await page.locator('[data-activacion]').waitFor()

/** Contraste de cada texto visible de la tarjeta contra su fondo efectivo (WCAG AA: 4.5:1; 3:1 si es grande). */
const medir = () =>
  page.locator('[data-activacion-pieza="respaldos"]').evaluate((raiz) => {
    const tarjeta = raiz.closest('section, article, [class*="rounded"]') ?? raiz
    const rgb = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) return null
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p[3] ?? 1]
    }
    const fondo = (el) => {
      const capas = []
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor)
        if (c && c[3] > 0) capas.push(c)
        if (c && c[3] >= 1) break
      }
      let base = [255, 255, 255, 1]
      for (const c of capas.reverse()) base = [c[0] * c[3] + base[0] * (1 - c[3]), c[1] * c[3] + base[1] * (1 - c[3]), c[2] * c[3] + base[2] * (1 - c[3]), 1]
      return base
    }
    const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
    const res = []
    const walker = document.createTreeWalker(tarjeta, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent.trim()
      const el = n.parentElement
      if (!t || !el || !el.getClientRects().length) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue
      const bg = fondo(el)
      let c = rgb(cs.color)
      c = [c[0] * c[3] + bg[0] * (1 - c[3]), c[1] * c[3] + bg[1] * (1 - c[3]), c[2] * c[3] + bg[2] * (1 - c[3])]
      const [a, b] = [lum(c), lum(bg)].sort((x, y) => y - x)
      const ratio = (a + 0.05) / (b + 0.05)
      const grande = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700)
      res.push({ t: t.slice(0, 50), ratio: Math.round(ratio * 100) / 100, minimo: grande ? 3 : 4.5 })
    }
    return res
  })

const escenario = async (nombre, tema) => {
  const datos = readFileSync(`${ESCENARIOS}/${nombre}.json`, 'utf8')
  const pieza = JSON.parse(datos).piezas.find((p) => p.id === 'respaldos')
  await page.route('**/api/cuenta/plataforma-activacion', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: datos }))
  await page.getByRole('tab', { name: 'Escuelas' }).click()
  await page.getByRole('tab', { name: 'Activación' }).click()
  const tarjeta = page.locator(`[data-activacion-pieza="respaldos"][data-estado="${pieza.estado}"]`)
  await tarjeta.waitFor()
  const texto = await tarjeta.innerText()
  if (!texto.includes(pieza.resumen.slice(0, 30))) fail(`${nombre}: no se ve el resumen «${pieza.resumen}»`)
  const medidas = await medir()
  const malas = medidas.filter((m) => m.ratio < m.minimo)
  if (malas.length) fail(`${nombre} ${tema}: contraste insuficiente ${JSON.stringify(malas)}`)
  const caja = page.locator('[data-activacion-pieza="respaldos"]').locator('xpath=ancestor::*[contains(@class,"rounded")][1]')
  await caja.screenshot({ path: `${SALIDA}/${nombre}-${tema}.png` })
  await page.unroute('**/api/cuenta/plataforma-activacion')
  step(`«${nombre}» en ${tema}: ${pieza.estado}; ${medidas.length} textos, el menor contraste ${Math.min(...medidas.map((m) => m.ratio))}:1`)
}
for (const tema of ['claro', 'oscuro']) {
  await page.evaluate((t) => {
    sessionStorage.setItem('m76.tema', t)
    localStorage.setItem('edugrid.tema', t)
  }, tema)
  await page.reload()
  await page.locator('[data-tablero], [data-activacion], [role="tablist"]').first().waitFor()
  const esOscuro = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (esOscuro !== (tema === 'oscuro')) fail(`no se aplicó el tema ${tema}`)
  for (const nombre of ['al-dia-semanal', 'exitoso', 'fallido', 'vencido']) await escenario(nombre, tema)
}

await browser.close()
if (errors.length) fail(`errores en la página: ${errors.join(' | ')}`)
console.log('Mensaje 76 e2e OK')
