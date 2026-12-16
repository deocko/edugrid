// Mensaje 74: panel de activación de punta a punta (app construida + API + base en memoria).
//   (a) /plataforma → Activación: las 5 tarjetas con su estado, el paso que falta, dónde y el enlace a su guía.
//   (b) Bitácora: la consulta (activacion-ver) y una alerta por servicio (activacion-*), sin secretos.
//   (c) /api/salud: el resumen «activacion».
//   (d) Celular: el panel se lee en 390 px.
// Uso (servidor con correo «listo», sin R2, sin VAPID; sin DATABASE_URL usa PGlite):
//   npm run build:servidor
//   RESEND_API_KEY=re_inventada_e2e74 CRON_SECRET=cron-inventado-e2e74-0123456789 EDUGRID_ADMINS_PLATAFORMA=plataforma.m74@example.com \
//     EDUGRID_CLAVE_CIFRADO=clave-de-prueba-m74-inventada-0123456789 PORT=3074 npm run servidor
//   node scripts/e2e-mensaje-74.mjs
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3074/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m74'
const PLATAFORMA = 'plataforma.m74@example.com'
const CLAVE = 'Activa-2026-ok'
const SECRETOS = ['re_inventada_e2e74', 'cron-inventado-e2e74', 'clave-de-prueba-m74']
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sinSecretos = (texto, donde) => {
  for (const s of SECRETOS) if (texto.includes(s)) fail(`${donde}: apareció un secreto`)
}
const api = async (ruta, cuerpo, token, pase) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  if (pase) headers['x-edugrid-pase'] = pase
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo !== undefined ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json().catch(() => null), texto: '' }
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

const sufijo = Date.now().toString(36)
const plat = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Oficina EDUGRID ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `oficina.${sufijo}@example.com` }, admin: { nombre: 'Soporte (prueba)', correo: PLATAFORMA, contrasena: CLAVE } })
if (plat.status >= 300) fail(`registro plataforma: ${JSON.stringify(plat.body)}`)

const browser = await chromium.launch()
const errores = []
const pagina = async (viewport) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errores.push(e.message))
  return p
}

// (a) Panel en escritorio
const p = await pagina({ width: 1280, height: 900 })
await p.goto(`${BASE}#/iniciar-sesion`)
await p.getByLabel('Correo electrónico').fill(PLATAFORMA)
await p.getByLabel('Contraseña').fill(CLAVE)
await p.getByRole('button', { name: 'Entrar' }).click()
await p.waitForURL(/#\/admin$/)
await p.goto(`${BASE}#/plataforma`)
await p.getByRole('button', { name: 'Generar código QR' }).click()
const secreto = (await p.locator('[data-secreto-2fa]').innerText()).trim()
await p.getByLabel('Código de 6 dígitos').fill(totp(secreto))
await p.getByRole('button', { name: 'Activar' }).click()
await p.getByRole('button', { name: 'Ya los guardé, entrar al panel' }).click()
await p.locator('[data-tablero]').waitFor()
await p.getByRole('tab', { name: 'Activación' }).click()
await p.locator('[data-activacion]').waitFor()
const estados = await p.locator('[data-servicio]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-servicio')}=${e.getAttribute('data-estado')}`))
const esperado = ['correo=listo', 'respaldos=verificar', 'copia-externa=pendiente', 'push=pendiente', 'base-pruebas=error']
if (JSON.stringify(estados) !== JSON.stringify(esperado)) fail(`estados: ${estados.join(', ')}`)
if ((await p.locator('[data-activacion]').getAttribute('data-activacion')) !== '1/5') fail('contador')
const r2 = p.locator('[data-servicio="copia-externa"]')
const pasoR2 = await r2.locator('[data-paso]').innerText()
if (!/Activate R2/.test(pasoR2) || !/edugrid-respaldos/.test(pasoR2) || !/Cloudflare → R2 Object Storage → Activate R2/.test(pasoR2)) fail(`paso R2: ${pasoR2}`)
const guia = await r2.locator('a[data-guia]').getAttribute('href')
if (guia !== 'https://github.com/deocko/edugrid/blob/main/docs/RESPALDOS-R2.md#pantalla-por-pantalla') fail(`guía R2: ${guia}`)
if (!/VAPID_PRIVATE_KEY/.test(await p.locator('[data-servicio="push"] [data-paso]').innerText())) fail('paso push')
if ((await p.locator('[data-servicio="correo"] [data-paso]').count()) !== 0) fail('correo listo no debe pedir pasos')
if (!/verificado en Resend el 2026-12-15/.test(await p.locator('[data-servicio="correo"]').innerText())) fail('referencia de Resend')
sinSecretos(await p.locator('[data-plataforma]').innerText(), 'panel')
await p.screenshot({ path: `${SALIDA}/activacion-escritorio.png`, fullPage: true })
step(`Activación: ${estados.join(' · ')}; paso exacto y guía en cada tarjeta, sin secretos`)

// (b) Bitácora
await p.getByRole('tab', { name: 'Bitácora' }).click()
await p.locator('[data-bitacora]').waitFor()
const acciones = await p.locator('[data-bitacora] tr').evaluateAll((trs) => trs.map((t) => t.getAttribute('data-accion')))
const alertas = acciones.filter((a) => a?.startsWith('activacion-') && a !== 'activacion-ver')
if (!acciones.includes('activacion-ver')) fail('falta activacion-ver')
if (alertas.length !== 5) fail(`alertas de activación: ${alertas.join(', ')}`)
sinSecretos(await p.locator('[data-bitacora]').innerText(), 'bitácora')
await p.screenshot({ path: `${SALIDA}/bitacora.png` })
step(`Bitácora: activacion-ver + ${alertas.length} alertas (${[...new Set(alertas)].join(', ')}), sin secretos`)

// (c) /api/salud
const salud = await fetch(new URL('api/salud', BASE))
const s = await salud.json()
sinSecretos(JSON.stringify(s), '/api/salud')
if (s.activacion?.total !== 5 || s.activacion.servicios['copia-externa'] !== 'pendiente') fail(`salud: ${JSON.stringify(s.activacion)}`)
step(`/api/salud → activacion ${JSON.stringify(s.activacion)}`)

// (d) Celular
const token = await p.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null')?.token)
const pase = await p.evaluate(() => sessionStorage.getItem('edugrid.plataforma.pase'))
const m = await pagina({ width: 390, height: 844 })
await m.goto(`${BASE}#/`)
await m.evaluate(([t, ps, ses]) => {
  localStorage.setItem('edugrid.sesion', ses)
  sessionStorage.setItem('edugrid.plataforma.pase', ps)
  void t
}, [token, pase, await p.evaluate(() => localStorage.getItem('edugrid.sesion'))])
await m.goto(`${BASE}#/plataforma`)
await m.getByRole('tab', { name: 'Activación' }).click()
await m.locator('[data-activacion]').waitFor()
const ancho = await m.evaluate(() => document.documentElement.scrollWidth)
if (ancho > 390) fail(`el panel se desborda en el celular: ${ancho}px`)
await m.screenshot({ path: `${SALIDA}/activacion-celular.png`, fullPage: true })
step('celular (390 px): sin desbordarse')

await browser.close()
if (errores.length) fail(`errores en la página: ${errores.join(' | ')}`)
step(`capturas en ${SALIDA}/`)
