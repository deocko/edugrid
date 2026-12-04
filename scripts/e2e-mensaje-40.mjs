// Mensaje 40, de punta a punta: contratación con lectura obligatoria (scroll), pago de prueba con la cuenta
// Conekta de EDUGRID, licencia y evidencia de aceptación, suspensión (402) y renovación.
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_CONEKTA_SIMULADO=si EDUGRID_LECTURA_MIN_MS=800 EDUGRID_BUZON=/tmp/buzon-m40.jsonl \
//   CONEKTA_PRIVATE_KEY=key_test_PRIVm40e2e0001 VITE_CONEKTA_PUBLIC_KEY=key_test_PUBm40e2e0001 npm run servidor
//   EDUGRID_BUZON=/tmp/buzon-m40.jsonl node scripts/e2e-mensaje-40.mjs        (QA_URL=<url> para otra dirección)
// Nada se cobra ni se llama a Conekta: el servidor usa un Conekta simulado (EDUGRID_CONEKTA_SIMULADO, nunca en producción)
// y la página de pago de Conekta se sustituye aquí por una que regresa a la app. Las llaves son inventadas.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m40'
const BUZON = process.env.EDUGRID_BUZON ?? ''
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Contrato (prueba)', correo: `dir.m40.${sufijo}@example.com`, contrasena: 'Contrato-2026-ok' }
const DOCS = ['terminos', 'aviso-privacidad', 'tratamiento-datos']

const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  const texto = await r.text()
  return { status: r.status, body: JSON.parse(texto || '{}') }
}

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }, extra = {}) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, acceptDownloads: true, ...extra })
  await ctx.addInitScript(() => localStorage.setItem('edugrid.tema', 'claro'))
  // Página de pago de Conekta simulada: regresa a la app como lo haría Conekta al aprobar el pago.
  await ctx.route('https://pay.conekta.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>Conekta (simulado)</title><p>Pago de prueba aprobado</p><script>location.replace(${JSON.stringify(`${BASE}#/contratar?conekta=ok`)})</script>` }),
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(ADMIN.correo)
  await page.getByLabel('Contraseña').fill(ADMIN.contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(/#\/admin/)
}
const casilla = (page, d) => page.locator(`[data-casilla-documento="${d}"]`)
const caja = (page, d) => page.locator(`[data-scroll-documento="${d}"]`)

// ── Escuela de prueba (registro con la casilla simple del Mensaje 23, sin tocarla) ──
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Contrato ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
if (reg.status !== 201) fail(`registro: ${reg.status} ${reg.body.error}`)
const token = reg.body.token

const page = await nuevaPagina()
await entrar(page)
await page.goto(`${BASE}#/contratar`)
await page.locator('[data-contratar]').waitFor()
await page.locator('[data-alumnos-estimados]').fill('120')
await page.locator('[data-resumen-total="1148.4"]').waitFor()
const resumen = await page.locator('[data-resumen-total]').innerText()
for (const t of ['IVA (16 %)', 'Total a pagar', 'Sin cargos ocultos', 'reembolsan']) if (!resumen.includes(t)) fail(`El resumen no dice «${t}»`)
step('/contratar: plan, 120 alumnos estimados → $990 + IVA $158.40 = $1,148.40, sin cargos ocultos y política de reembolsos')

// (a) La casilla no se activa sin scroll; sí al llegar abajo.
for (const d of DOCS) if (!(await casilla(page, d).isDisabled())) fail(`La casilla de ${d} empieza activa`)
await caja(page, 'terminos').evaluate((el) => el.scrollTo(0, el.scrollHeight / 2))
await page.waitForTimeout(1500)
if (!(await casilla(page, 'terminos').isDisabled())) fail('La casilla se activó a la mitad del documento')
await page.screenshot({ path: `${SALIDA}/01-contratar-a-la-mitad.png`, fullPage: true })
// Teclado: foco en la caja y «Fin».
await caja(page, 'terminos').focus()
await page.keyboard.press('End')
await page.locator('[data-caja-documento="terminos"][data-leido="si"]').waitFor({ timeout: 10_000 })
if (await casilla(page, 'terminos').isDisabled()) fail('La casilla no se activó al llegar al final con el teclado')
// Mouse: rueda hasta abajo.
await caja(page, 'aviso-privacidad').hover()
for (let i = 0; i < 40 && (await page.locator('[data-caja-documento="aviso-privacidad"][data-leido="si"]').count()) === 0; i++) {
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(150)
}
await page.locator('[data-caja-documento="aviso-privacidad"][data-leido="si"]').waitFor({ timeout: 10_000 })
step('(a) la casilla empieza desactivada, sigue así a la mitad y se activa al llegar al final (teclado y rueda del mouse)')

// (b) El pago no avanza sin las 3 casillas, ni falsificando la casilla desde la consola.
await casilla(page, 'terminos').check()
await casilla(page, 'aviso-privacidad').check()
if (!(await page.locator('[data-pagar]').isDisabled())) fail('El pago está activo con 2 casillas')
await casilla(page, 'tratamiento-datos').evaluate((el) => {
  el.disabled = false
  el.click()
})
if (!(await page.locator('[data-pagar]').isDisabled())) fail('Forzar la casilla desde la consola activó el pago')
const lecturaFalsa = await api('cuenta/suscripcion-orden', { plan: 'mensual', alumnosEstimados: 120, lecturas: { terminos: 'lec-falsa', 'aviso-privacidad': 'lec-falsa', 'tratamiento-datos': 'lec-falsa' } }, token)
if (lecturaFalsa.status !== 409) fail(`El servidor aceptó lecturas inventadas: ${lecturaFalsa.status}`)
step('(b) con 2 casillas el pago sigue desactivado; forzar la tercera desde la consola no sirve y el servidor rechaza lecturas inventadas (409)')

// Táctil: celular, deslizar con el dedo dentro de la caja.
const movil = await nuevaPagina({ width: 390, height: 844 }, { hasTouch: true, isMobile: true })
await entrar(movil)
await movil.goto(`${BASE}#/contratar`)
await movil.locator('[data-contratar]').waitFor()
await movil.locator('[data-alumnos-estimados]').fill('120')
const cdp = await movil.context().newCDPSession(movil)
await caja(movil, 'tratamiento-datos').scrollIntoViewIfNeeded()
for (let i = 0; i < 40 && (await movil.locator('[data-caja-documento="tratamiento-datos"][data-leido="si"]').count()) === 0; i++) {
  const b = await caja(movil, 'tratamiento-datos').boundingBox()
  const x = b.x + b.width / 2
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: b.y + b.height - 20 }] })
  for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: b.y + b.height - 20 - k * 35 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await movil.waitForTimeout(120)
}
await movil.locator('[data-caja-documento="tratamiento-datos"][data-leido="si"]').waitFor({ timeout: 10_000 })
await movil.screenshot({ path: `${SALIDA}/02-contratar-movil.png`, fullPage: true })
await movil.context().close()
step('(a) en el celular, deslizando con el dedo dentro de la caja, la casilla se activa al llegar al final')

// Tercer documento en la computadora y pago.
await caja(page, 'tratamiento-datos').evaluate((el) => el.scrollTo(0, el.scrollHeight))
await page.locator('[data-caja-documento="tratamiento-datos"][data-leido="si"]').waitFor({ timeout: 10_000 })
await casilla(page, 'tratamiento-datos').check()
if (await page.locator('[data-pagar]').isDisabled()) fail('Con las 3 casillas el pago sigue desactivado')
await page.screenshot({ path: `${SALIDA}/03-contratar-listo.png`, fullPage: true })
await page.locator('[data-pagar]').click()
await page.locator('[data-resultado-pago]').waitFor({ timeout: 20_000 })
const folio = await page.locator('[data-resultado-pago] [data-folio-licencia]').getAttribute('data-folio-licencia')
if (!/^EDU-\d{4}-\d{4}$/.test(folio ?? '')) fail(`Folio inesperado: ${folio}`)
await page.locator('[data-correo-pendiente]').waitFor()
await page.screenshot({ path: `${SALIDA}/04-pago-listo-correo-pendiente.png`, fullPage: true })
const descarga = page.waitForEvent('download')
await page.locator('[data-descargar="licencia"]').click()
const pdf = await descarga
if (!/^Licencia-EDUGRID-EDU-\d{4}-\d{4}\.pdf$/.test(pdf.suggestedFilename())) fail(`Descarga: ${pdf.suggestedFilename()}`)

// (c) Licencia y evidencia en la base.
const panel = await api('cuenta/suscripcion', null, token)
if (panel.body.suscripcion?.estado !== 'activa' || panel.body.suscripcion.folio !== folio) fail(`Suscripción: ${JSON.stringify(panel.body.suscripcion)}`)
if (panel.body.aceptaciones.length !== 3) fail('No están las 3 aceptaciones')
for (const a of panel.body.aceptaciones) {
  const vig = panel.body.documentos.find((d) => d.id === a.documento)
  if (!/^[0-9a-f]{64}$/.test(a.hash) || a.hash !== vig.hash || a.version !== '2026-12-04-borrador' || !a.scrollConfirmado || !a.ip) fail(`Aceptación incompleta: ${JSON.stringify(a)}`)
}
if (!panel.body.pendientes.some((p) => p.tipo === 'licencia' && p.folio === folio)) fail('El correo pendiente no quedó registrado')
if (BUZON && existsSync(BUZON)) {
  const correo = readFileSync(BUZON, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((m) => m.asunto === `Tu licencia de EDUGRID — folio ${folio}`)
  if (!correo || correo.adjuntos?.length !== 2) fail('El correo de la licencia no llevaba los 2 PDF')
}
step(`(c) pago de prueba → licencia ${folio}, 3 aceptaciones (versión 2026-12-04-borrador, hash SHA-256, scroll confirmado, IP); correo con 2 PDF y, como no salió, descargas en pantalla y pendiente registrado`)

// Panel Configuración → Suscripción.
await page.goto(`${BASE}#/admin/suscripcion`)
await page.locator('[data-panel-suscripcion][data-estado="activa"]').waitFor()
await page.locator('[data-pendiente="licencia"]').waitFor()
await page.screenshot({ path: `${SALIDA}/05-configuracion-suscripcion.png`, fullPage: true })

// (d) Suspendida: alumno nuevo → 402; exportar sigue.
let r = await api('cuenta/suscripcion-simular', { accion: 'suspendida' }, token)
if (r.status !== 200) fail(`simular: ${r.status} ${r.body.error}`)
r = await api('datos', { op: 'insert', tabla: 'students', filas: [{ id: `st-m40-${sufijo}`, firstName: 'Nueva', lastName: 'Alumna', status: 'activo', guardianIds: [] }] }, token)
if (r.status !== 402 || !/suspendida/.test(r.body.error)) fail(`Alumno nuevo suspendida: ${r.status} ${r.body.error}`)
r = await api('cuenta/conekta-orden', { cargoId: 'x', metodo: 'tarjeta' }, token)
if (r.status !== 402) fail(`Cobro a familias suspendida: ${r.status}`)
r = await api('datos', null, token)
if (r.status !== 200 || !Array.isArray(r.body.students)) fail(`Exportar (GET /api/datos) suspendida: ${r.status}`)
await page.goto(`${BASE}#/admin`)
await page.reload()
await page.locator('[data-banner-suscripcion="suspendida"]').waitFor()
const banner = await page.locator('[data-banner-suscripcion="suspendida"]').innerText()
for (const t of ['suspendida', 'exportar', 'registrar alumnos nuevos', 'Reactivar']) if (!banner.toLowerCase().includes(t.toLowerCase())) fail(`El aviso no dice «${t}»`)
await page.screenshot({ path: `${SALIDA}/06-banner-suspendida.png` })
await page.goto(`${BASE}#/admin/suscripcion`)
await page.locator('[data-panel-suscripcion][data-estado="suspendida"]').waitFor()
const json = page.waitForEvent('download')
await page.locator('[data-exportar-todo]').click()
if (!(await json).suggestedFilename().endsWith('.json')) fail('La exportación no bajó un JSON')
step('(d) suspendida: crear alumno → 402 y cobro a familias → 402 con mensaje claro; /api/datos y «Exportar todos los datos» siguen; aviso con qué funciona, qué no y «Reactivar»')

// (e) Renovar sin cambio de versión: sin re-lectura, un clic.
await page.goto(`${BASE}#/contratar`)
await page.locator('[data-aceptacion-vigente]').waitFor()
if ((await page.locator('[data-caja-documento]').count()) !== 0) fail('Pidió volver a leer sin cambio de versión')
if (await page.locator('[data-pagar]').isDisabled()) fail('La renovación no quedó en un clic')
await page.screenshot({ path: `${SALIDA}/07-renovar-un-clic.png`, fullPage: true })
await page.locator('[data-pagar]').click()
await page.locator('[data-resultado-pago]').waitFor({ timeout: 20_000 })
const folio2 = await page.locator('[data-resultado-pago] [data-folio-licencia]').getAttribute('data-folio-licencia')
if (folio2 === folio) fail('La renovación no emitió licencia nueva')
r = await api('cuenta/sesion', null, token)
if (r.body.suscripcion?.estado !== 'activa') fail('La renovación no reactivó la suscripción')
// Con versión nueva de los documentos: se exige volver a leer.
r = await api('cuenta/suscripcion-simular', { accion: 'nueva-version' }, token)
await page.goto(`${BASE}#/admin`)
await page.goto(`${BASE}#/contratar`)
await page.locator('[data-cambio-version]').waitFor()
if ((await page.locator('[data-caja-documento]').count()) !== 3) fail('Con versión nueva no aparecieron las 3 cajas')
if (!(await page.locator('[data-pagar]').isDisabled())) fail('Con versión nueva el pago no exige las casillas')
await page.screenshot({ path: `${SALIDA}/08-version-nueva-releer.png`, fullPage: true })
step(`(e) renovación sin cambio de versión en un clic (licencia ${folio2}, vuelve a «activa»); con versión nueva se exige leer con scroll`)

// Inglés: la pantalla sigue el idioma.
await page.evaluate(() => localStorage.setItem('edugrid.idioma', 'en'))
await page.reload()
await page.getByRole('heading', { name: 'Subscribe to EDUGRID' }).waitFor()
await page.getByText('I have read this document to the end').first().waitFor()
await page.screenshot({ path: `${SALIDA}/09-contratar-en.png` })
await page.evaluate(() => localStorage.setItem('edugrid.idioma', 'es'))
step('textos de /contratar en inglés')

if (errors.length) fail(`Errores de la página: ${errors.join(' | ')}`)
await browser.close()
console.log('Mensaje 40: e2e en verde')
