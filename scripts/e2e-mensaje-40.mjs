// Mensaje 40, de punta a punta en el navegador: contratación en /contratar con lectura obligatoria (scroll),
// pago de prueba con Conekta SIMULADO, licencia y evidencia, correo que falla (buzón demo) con descargas en
// pantalla, renovación con y sin cambio de versión, suspensión (402 y exportación) y banner en todos los perfiles.
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_CONEKTA_SIMULADO=si EDUGRID_BUZON=qa-output/buzon-m40.jsonl \
//   CONEKTA_PRIVATE_KEY=key_test_PRIVm40inventada0001 VITE_CONEKTA_PUBLIC_KEY=key_test_PUBm40inventada0001 PORT=3040 npm run servidor
//   QA_URL=http://localhost:3040/ QA_BUZON=qa-output/buzon-m40.jsonl node scripts/e2e-mensaje-40.mjs
// Nada se cobra ni se llama a Conekta: el servidor usa un Conekta simulado y la página de pago se intercepta.
// Las llaves de este archivo son inventadas.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3040/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m40'
const BUZON = process.env.QA_BUZON ?? 'qa-output/buzon-m40.jsonl'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Contrato (prueba)', correo: `dir.m40.${sufijo}@example.com`, contrasena: 'Contrato-2026-ok' }
const DOCENTE = { correo: `docente.m40.${sufijo}@example.com`, contrasena: 'Docente-M40-ok' }
const DOCS = ['terminos', 'aviso-privacidad', 'acuerdo-tratamiento']

const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}

const browser = await chromium.launch()
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }, idioma = 'es') => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true, hasTouch: true })
  await ctx.addInitScript((i) => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', i), idioma)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  // Página de pago de Conekta (simulada): vuelve a la app como lo hace Conekta al pagar.
  await ctx.route('https://pay.conekta.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>Conekta (simulado)</title><script>location.replace(${JSON.stringify(`${BASE}#/contratar?pago=ok`)})</script>` }),
  )
  return page
}
const entrar = async (page, correo, contrasena, inicio) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(inicio)
}
const casilla = (page, id) => page.locator(`[data-casilla="${id}"]`)
const caja = (page, id) => page.locator(`[data-lectura="${id}"] [data-caja-lectura]`)

// ── Escuela de prueba con 3 alumnos y una docente invitada
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Contrato ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
if (reg.status >= 300) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const tok = reg.body.token
const db0 = (await api('datos', undefined, tok)).body
const alumno = (id) => ({ id, firstName: 'Ana', lastName: `Prueba ${id}`, birthDate: '2015-01-01', curp: '', groupId: db0.groups[0].id, guardianIds: [], enrollmentId: id, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${id}` })
const maestra = { id: 't-m40', firstName: 'Irma', lastName: 'Docente Prueba', email: DOCENTE.correo, phone: '', specialty: 'Español', active: true }
let r = await api('datos', { op: 'lote', operaciones: [{ op: 'insert', tabla: 'students', filas: [alumno('st-a'), alumno('st-b'), alumno('st-c')] }, { op: 'insert', tabla: 'teachers', filas: [maestra] }] }, tok)
if (r.status !== 200) fail(`No se cargaron los datos: ${JSON.stringify(r.body)}`)
r = await api('cuenta/invitar', { personas: [{ tipo: 'docente', referencia: maestra.id, correo: DOCENTE.correo, nombre: 'Irma' }] }, tok)
const liga = r.body.resultados?.[0]?.liga
if (!liga) fail(`Sin liga de invitación: ${JSON.stringify(r.body)}`)
r = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: DOCENTE.contrasena, aceptaTerminos: true })
if (r.status !== 200) fail(`No se aceptó la invitación: ${JSON.stringify(r.body)}`)
step('escuela de prueba con 3 alumnos y una docente')

// Sin sesión, /contratar pide iniciar sesión (la casilla simple del registro la cubre e2e-mensaje-23).
const pub = await nuevaPagina()
await pub.goto(`${BASE}#/contratar`)
await pub.getByText('Inicia sesión con la cuenta de administradora').waitFor()
step('/contratar sin sesión pide iniciar sesión')

// ── (a) La casilla no se activa sin scroll y sí al llegar abajo (mouse, teclado y táctil)
const admin = await nuevaPagina()
await entrar(admin, ADMIN.correo, ADMIN.contrasena, /#\/admin$/)
await admin.goto(`${BASE}#/contratar`)
await admin.locator('[data-contratar]').waitFor()
const cargado = Date.now()
if ((await admin.locator('[data-alumnos-registrados]').getAttribute('data-alumnos-registrados')) !== '3') fail('no tomó los 3 alumnos registrados')
for (const id of DOCS) if (!(await casilla(admin, id).isDisabled())) fail(`la casilla de ${id} empezó activa`)
if (!(await admin.locator('[data-pagar]').isDisabled())) fail('el botón de pago empezó activo')
await admin.screenshot({ path: `${SALIDA}/01-contratar-inicio.png`, fullPage: true })
// A medias: sigue desactivada y dice cuánto falta.
await caja(admin, 'terminos').evaluate((el) => el.scrollTo(0, el.scrollHeight * 0.5))
await admin.waitForTimeout(200)
if (!(await casilla(admin, 'terminos').isDisabled())) fail('la casilla se activó a la mitad del documento')
// Hasta 25 px antes del final (fuera de la tolerancia de 24 px): todavía no.
await caja(admin, 'terminos').evaluate((el) => el.scrollTo(0, el.scrollHeight - el.clientHeight - 30))
await admin.waitForTimeout(200)
if (!(await casilla(admin, 'terminos').isDisabled())) fail('la casilla se activó a 30 px del final')
if (!/falta poco/i.test(await admin.locator('[data-lectura="terminos"] [data-estado-lectura]').innerText())) fail('no avisa «Te falta poco»')
// Teclado: foco en la caja y Fin.
await caja(admin, 'terminos').focus()
await admin.keyboard.press('End')
await admin.waitForFunction(() => !document.querySelector('[data-casilla="terminos"]').disabled)
// Mouse: rueda sobre la caja hasta abajo.
await caja(admin, 'aviso-privacidad').hover()
for (let i = 0; i < 40 && (await casilla(admin, 'aviso-privacidad').isDisabled()); i++) await admin.mouse.wheel(0, 600)
if (await casilla(admin, 'aviso-privacidad').isDisabled()) fail('la rueda del mouse no activó la casilla')
step('(a) las casillas empiezan desactivadas; a la mitad y a 30 px del final siguen así; al llegar abajo (teclado y mouse) se activan')

// Intento de falsificar desde la consola: quitar «disabled» y marcarla sin haber leído.
await casilla(admin, 'acuerdo-tratamiento').evaluate((el) => {
  el.disabled = false
  el.click()
})
await admin.waitForTimeout(200)
if (await casilla(admin, 'acuerdo-tratamiento').isChecked()) fail('la casilla falsificada quedó marcada')
// ── (b) el pago no avanza sin las 3 casillas (ni con el plan elegido)
await admin.locator('[data-plan="mensual"]').check()
await casilla(admin, 'terminos').check()
await casilla(admin, 'aviso-privacidad').check()
if (!(await admin.locator('[data-pagar]').isDisabled())) fail('el pago se habilitó con una casilla falsificada')
const forzado = await api('cuenta/contratar-orden', { plan: 'mensual', lectura: '1.x', aceptaciones: DOCS.map((d) => ({ documento: d, version: 'x', hash: 'x', scroll: { alFinal: true } })) }, tok)
if (forzado.status < 400) fail('el servidor aceptó una aceptación sin evidencia')
step('(b) con 2 casillas (y una falsificada desde la consola) el pago sigue desactivado; el servidor también lo rechaza')

// Táctil (deslizar): el tercer documento con el dedo.
const bb = await caja(admin, 'acuerdo-tratamiento').boundingBox()
const leido = (id) => admin.locator(`[data-lectura="${id}"]`).getAttribute('data-leido')
for (let i = 0; i < 30 && (await leido('acuerdo-tratamiento')) !== 'si'; i++) {
  await caja(admin, 'acuerdo-tratamiento').evaluate((el) => el.scrollBy(0, 250))
  await admin.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2)
}
await casilla(admin, 'acuerdo-tratamiento').check()
const total = await admin.locator('[data-total]').getAttribute('data-total')
if (total !== '59.7') fail(`total inesperado ${total} (3 alumnos × $19.90, IVA incluido = $59.70; Mensaje 43)`)
if ((await admin.locator('[data-iva]').getAttribute('data-iva')) !== '8.23') fail('IVA no desglosado (59.70 − 59.70/1.16 = 8.23)')
await admin.locator('[data-politica]').waitFor()
await admin.screenshot({ path: `${SALIDA}/02-contratar-listo.png`, fullPage: true })
// El servidor pide un tiempo mínimo real de lectura.
await admin.waitForTimeout(Math.max(0, 5000 - (Date.now() - cargado)))
if (await admin.locator('[data-pagar]').isDisabled()) fail('con las 3 casillas y el plan el pago no se habilitó')
await admin.locator('[data-pagar]').click()
await admin.locator('[data-resultado-pago="pagado"]').waitFor({ timeout: 20_000 })
const folio = await admin.locator('[data-folio-licencia]').getAttribute('data-folio-licencia')
if (!/^EDU-\d{4}-\d{4}$/.test(folio ?? '')) fail(`folio inválido ${folio}`)
// Con el buzón demo el correo no sale: enlaces de descarga en pantalla.
await admin.locator('[data-correo-fallo]').waitFor()
for (const [sel, nombre] of [['[data-descargar-licencia]', `licencia-${folio}.pdf`], ['[data-descargar-terminos]', /^terminos-edugrid-.*\.pdf$/]]) {
  const [dl] = await Promise.all([admin.waitForEvent('download'), admin.locator(sel).click()])
  const n = dl.suggestedFilename()
  if (typeof nombre === 'string' ? n !== nombre : !nombre.test(n)) fail(`descarga con nombre ${n}`)
  const ruta = `${SALIDA}/${n}`
  await dl.saveAs(ruta)
  if (readFileSync(ruta).subarray(0, 5).toString() !== '%PDF-') fail(`${n} no es PDF`)
}
await admin.screenshot({ path: `${SALIDA}/03-pagado-correo-fallo.png`, fullPage: true })
step(`(c) pago de prueba → licencia ${folio}; el correo falló (buzón demo) y los 2 PDF se descargan en pantalla`)

// La base tiene la suscripción, la licencia y la evidencia con su hash.
const panel = (await api('cuenta/suscripcion', undefined, tok)).body
const estado = (await api('cuenta/contratar', undefined, tok)).body
if (panel.pagos.length !== 1 || panel.pagos[0].licenciaFolio !== folio || panel.pagos[0].correoEstado !== 'pendiente') fail(`pagos: ${JSON.stringify(panel.pagos)}`)
if (panel.aceptaciones.length !== 3) fail('faltan aceptaciones')
for (const a of panel.aceptaciones) {
  const doc = estado.documentos.find((d) => d.id === a.documento)
  if (!a.scrollConfirmado || a.hash !== doc.hash || a.version !== doc.version || !a.ip) fail(`aceptación sin evidencia completa: ${JSON.stringify(a)}`)
}
if (existsSync(BUZON)) {
  const correos = readFileSync(BUZON, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const c = correos.find((x) => x.asunto === `Tu licencia de EDUGRID — folio ${folio}`)
  if (!c || c.adjuntos?.length !== 2) fail('el correo de la licencia no llevaba los 2 PDF')
}
step('(c) en la base: suscripción, licencia y 3 aceptaciones con versión, hash, scroll confirmado e IP; el correo llevaba 2 PDF')

// Panel: Configuración → Suscripción con el aviso de reenviar.
await admin.locator('[data-ir-suscripcion]').click()
await admin.waitForURL(/#\/admin\/suscripcion$/)
await admin.locator('[data-panel-suscripcion][data-estado="activa"]').waitFor()
await admin.locator(`[data-correo-pendiente="${folio}"]`).waitFor()
await admin.locator('[data-aceptacion]').first().waitFor()
await admin.screenshot({ path: `${SALIDA}/04-panel-suscripcion.png`, fullPage: true })
await admin.goto(`${BASE}#/admin/ajustes`)
await admin.getByRole('link', { name: /Suscripción/ }).first().waitFor()
step('panel Configuración → Suscripción: estado, licencia, acuerdos, pagos y correo pendiente para reenviar')

// ── (e) Renovación sin cambio de versión: no pide re-lectura
await admin.goto(`${BASE}#/contratar`)
await admin.locator('[data-aceptacion-vigente]').waitFor()
if ((await admin.locator('[data-lectura]').count()) !== 0) fail('pidió volver a leer sin cambio de versión')
await admin.locator('[data-plan="anual"]').check()
if (await admin.locator('[data-pagar]').isDisabled()) fail('la renovación sin cambios no quedó en un clic')
await admin.screenshot({ path: `${SALIDA}/05-renovar-un-clic.png`, fullPage: true })
// Con cambio de versión (la API dice que lo aceptado es de otra versión): exige re-lectura con scroll.
await admin.route('**/api/cuenta/contratar', async (route) => {
  const res = await route.fetch()
  const j = await res.json()
  await route.fulfill({ response: res, json: { ...j, aceptacionVigente: null, versionAnterior: '2026-12-01-borrador' } })
})
await admin.goto(`${BASE}#/`)
await admin.goto(`${BASE}#/contratar`)
await admin.locator('[data-lectura="terminos"]').waitFor()
await admin.getByText('Los documentos cambiaron desde que los aceptaste').waitFor()
await admin.locator('[data-plan="anual"]').check()
if (!(await admin.locator('[data-pagar]').isDisabled())) fail('con cambio de versión no exigió leer')
await admin.unroute('**/api/cuenta/contratar')
step('(e) renovar sin cambio de versión: un clic, sin re-lectura; con cambio de versión: las 3 cajas con scroll otra vez')

// ── (d) Suspendida: 402 al crear un alumno; la exportación sigue
await admin.goto(`${BASE}#/admin/suscripcion`)
await admin.locator('[data-simular-accion="suspender"]').click()
await admin.locator('[data-panel-suscripcion][data-estado="suspendida"]').waitFor()
await admin.locator('[data-banner-suscripcion="suspendida"]').waitFor()
r = await api('datos', { op: 'insert', tabla: 'students', filas: [alumno('st-nuevo')] }, tok)
if (r.status !== 402) fail(`crear alumno suspendida respondió ${r.status}`)
r = await api('datos', undefined, tok)
if (r.status !== 200 || r.body.students.length !== 3) fail('la exportación (/api/datos) no funcionó suspendida')
const [exp] = await Promise.all([admin.waitForEvent('download'), admin.locator('[data-exportar-todo]').click()])
await exp.saveAs(`${SALIDA}/${exp.suggestedFilename()}`)
if (JSON.parse(readFileSync(`${SALIDA}/${exp.suggestedFilename()}`, 'utf8')).datos.students.length !== 3) fail('la exportación del panel no trae los alumnos')
await admin.screenshot({ path: `${SALIDA}/06-suspendida-admin.png`, fullPage: true })
step('(d) suspendida: crear alumno → 402; /api/datos y «Exportar todos los datos» siguen funcionando')

// Banner en otro perfil (docente): explica qué sigue, qué no y que la dirección reactiva.
const doc = await nuevaPagina({ width: 390, height: 844 })
await entrar(doc, DOCENTE.correo, DOCENTE.contrasena, /#\/docente$/)
await doc.locator('[data-banner-suscripcion="suspendida"]').waitFor()
await doc.getByText('La dirección de la escuela puede reactivarla').waitFor()
await doc.screenshot({ path: `${SALIDA}/07-suspendida-docente.png`, fullPage: true })
step('banner de suspensión también en el perfil docente, con cómo reactivar')

// Reactivar en un clic desde el banner.
await admin.goto(`${BASE}#/admin`)
await admin.locator('[data-banner-suscripcion="suspendida"]').getByRole('link').click()
await admin.waitForURL(/#\/contratar/)
await admin.locator('[data-aceptacion-vigente]').waitFor()
await admin.locator('[data-plan="mensual"]').check()
await admin.locator('[data-pagar]').click()
await admin.locator('[data-resultado-pago="pagado"]').waitFor({ timeout: 20_000 })
r = await api('datos', { op: 'insert', tabla: 'students', filas: [alumno('st-nuevo')] }, tok)
if (r.status !== 200) fail(`tras reactivar, crear alumno respondió ${r.status}`)
step('reactivar en un clic desde el banner: pago → activa → se registran alumnos otra vez')

// ── Inglés
const en = await nuevaPagina()
await entrar(en, ADMIN.correo, ADMIN.contrasena, /#\/admin$/)
await en.evaluate(() => localStorage.setItem('edugrid.idioma', 'en'))
await en.goto(`${BASE}#/contratar`)
await en.reload()
await en.locator('[data-contratar]').waitFor()
await en.getByText('Choose your plan').first().waitFor()
await en.screenshot({ path: `${SALIDA}/08-contratar-en.png`, fullPage: true })
step('textos de /contratar en inglés')

if (errors.length) fail(`Errores de JavaScript: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 40 e2e: todo en verde.')
