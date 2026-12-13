// Mensaje 29, de punta a punta: tarjeta en terminal física (Clip), llaves de Conekta de la escuela y de EDUGRID,
// y los colores de la escuela en todos los módulos y perfiles (claro y oscuro).
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_CONEKTA_SIMULADO=si EDUGRID_CLAVE_CIFRADO=<32+ caracteres cualesquiera> \
//   EDUGRID_ADMINS_PLATAFORMA=plataforma.m29@example.com \
//   CONEKTA_PRIVATE_KEY=key_test_ENTORNOsim0001 VITE_CONEKTA_PUBLIC_KEY=key_test_PUBentorno0001 npm run servidor
//   node scripts/e2e-mensaje-29.mjs        (QA_URL=<url> para otra dirección)
// Nada se cobra ni se llama a Conekta: el servidor usa un Conekta simulado (EDUGRID_CONEKTA_SIMULADO, nunca en producción).
// Las llaves de este archivo son inventadas. La prueba real contra Conekta se hace a mano con llaves de pruebas.
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
// Mensaje 49: código TOTP (RFC 6238) de la app autenticadora para entrar al panel de la plataforma.
const totp = (secreto, t = Date.now()) => {
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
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
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m29'
const PLATAFORMA = process.env.PLATAFORMA_CORREO ?? 'plataforma.m29@example.com'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Terminal (prueba)', correo: `dir.m29.${sufijo}@example.com`, contrasena: 'Terminal-2026-ok' }
const MAMA = { correo: `mama.m29.${sufijo}@example.com`, contrasena: 'Familia-M29-ok' }
const ALUMNO = { correo: `alumno.m29.${sufijo}@example.com`, contrasena: 'Alumno-M29-ok' }
const DOCENTE = { correo: `docente.m29.${sufijo}@example.com`, contrasena: 'Docente-M29-ok' }
// Llaves inventadas (formato de Conekta). La privada nunca debe volver del servidor.
const PUBLICA = 'key_test_PUBm29abcdef12'
const PRIVADA = `key_test_PRIVm29secreta${sufijo}9Z1x`
const PRIVADA_PLAT = `key_test_PLATm29privada${sufijo}Q7w3`
const ROJO = '#c8102e'

const hoyMx = (d = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(Date.now() + d * 86_400_000))
/** Todo lo que el servidor contesta (para revisar que la llave privada nunca sale). */
const respuestas = []
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  const texto = await r.text()
  respuestas.push(texto)
  return { status: r.status, body: JSON.parse(texto || '{}') }
}

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }, tema = 'claro') => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t), tema)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', async (r) => {
    if (!r.url().includes('/api/')) return
    try {
      respuestas.push(await r.text())
    } catch {
      /* respuesta sin cuerpo */
    }
  })
  return page
}
const entrar = async (page, correo, contrasena, inicio) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(inicio)
}

// ── Escuela de prueba: una mamá con un hijo (primaria) y una hija en preparatoria, una docente y cuatro cargos.
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Terminal ${sufijo} (prueba)`, niveles: ['primaria', 'preparatoria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
if (reg.status >= 300) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const tok = reg.body.token
const db0 = (await api('datos', undefined, tok)).body
const grupoDe = (nivel) => db0.groups.find((g) => db0.grades.find((x) => x.id === g.gradeId)?.level === nivel)
const mama = { id: 'gu-m29', firstName: 'Rosa', lastName: 'Terminal Prueba', relation: 'Madre', email: MAMA.correo, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-11-01' }
const alumno = (id, nombre, nivel, email) => ({ id, firstName: nombre, lastName: 'Terminal Prueba', birthDate: '2012-01-01', curp: '', groupId: grupoDe(nivel).id, guardianIds: [mama.id], enrollmentId: `M29-${id}`, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${id}`, ...(email ? { email } : {}) })
const leo = alumno('st-m29-leo', 'Leo', 'primaria')
const ana = alumno('st-m29-ana', 'Ana', 'preparatoria', ALUMNO.correo)
const maestra = { id: 't-m29', firstName: 'Irma', lastName: 'Docente Prueba', email: DOCENTE.correo, phone: '', specialty: 'Matemáticas', active: true }
const cargo = (id, description, amount, d) => ({ id, studentId: leo.id, conceptId: 'k-m29', description, amount, dueDate: hoyMx(d), createdAt: '2026-11-01' })
const CARGOS = [cargo('ch-clip', 'Colegiatura Clip', 1800, 20), cargo('ch-otra', 'Colegiatura otra terminal', 900, 21), cargo('ch-linea', 'Colegiatura en línea', 1200, 22), cargo('ch-oxxo', 'Material OXXO Conekta', 450, 23), cargo('ch-extra', 'Cuota extra', 300, 24)]
const tarjeta = { id: 'card-m29', guardianId: mama.id, brand: 'visa', last4: '4242', holder: 'ROSA TERMINAL', expMonth: 12, expYear: 2031, isDefault: true, createdAt: '2026-11-01', demo: true }
let r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [mama] },
  { op: 'insert', tabla: 'students', filas: [leo, ana] },
  { op: 'insert', tabla: 'teachers', filas: [maestra] },
  { op: 'insert', tabla: 'charges', filas: CARGOS },
  { op: 'insert', tabla: 'cards', filas: [tarjeta] },
] }, tok)
if (r.status !== 200) fail(`No se cargaron los datos: ${JSON.stringify(r.body)}`)
r = await api('cuenta/invitar', { personas: [
  { tipo: 'familia', referencia: mama.id, correo: MAMA.correo, nombre: 'Rosa' },
  { tipo: 'alumno', referencia: ana.id, correo: ALUMNO.correo, nombre: 'Ana' },
  { tipo: 'docente', referencia: maestra.id, correo: DOCENTE.correo, nombre: 'Irma' },
] }, tok)
for (const [i, cred] of [[0, MAMA], [1, ALUMNO], [2, DOCENTE]]) {
  const liga = r.body.resultados?.[i]?.liga
  if (!liga) fail(`Sin liga de invitación: ${JSON.stringify(r.body)}`)
  const a = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: cred.contrasena, aceptaTerminos: true })
  if (a.status !== 200) fail(`No se aceptó la invitación: ${JSON.stringify(a.body)}`)
}
step(`Escuela de prueba con mamá, Leo (primaria), Ana (preparatoria), una docente y 5 cargos`)

const admin = await nuevaPagina()
await entrar(admin, ADMIN.correo, ADMIN.contrasena, /#\/admin$/)
const fam = await nuevaPagina({ width: 390, height: 844 })
await entrar(fam, MAMA.correo, MAMA.contrasena, /#\/familia$/)

// ───────────── A. Tarjeta en terminal física ─────────────
const registrar = async (cargoId) => {
  await admin.goto(`${BASE}#/pagos?registrar=1&alumno=${leo.id}`)
  await admin.reload()
  await admin.getByRole('radio', { name: new RegExp(CARGOS.find((c) => c.id === cargoId).description) }).check()
  await admin.getByLabel('Forma de pago').selectOption('tarjeta')
}
// (b) Sin folio se rechaza con el mensaje pedido
await registrar('ch-clip')
const canal = admin.locator('[data-canal-tarjeta]')
if (!(await canal.getByRole('radio', { name: /En terminal física/ }).isChecked())) fail('«En terminal física» no viene elegida')
if ((await admin.getByLabel('Terminal', { exact: true }).inputValue()) !== 'clip') fail('Clip no viene preseleccionado')
if (JSON.stringify(await admin.getByLabel('Terminal', { exact: true }).locator('option').allInnerTexts()) !== JSON.stringify(['Clip', 'Mercado Pago Point', 'Otra'])) fail('Proveedores distintos a Clip, Mercado Pago Point y Otra')
await admin.getByRole('button', { name: 'Registrar pago' }).click()
await admin.getByText('Escribe el folio de autorización del voucher de la terminal').waitFor()
if (await admin.locator('[data-pago-registrado]').count()) fail('Se registró un pago con tarjeta en terminal sin folio')
await admin.screenshot({ path: `${SALIDA}/01-terminal-sin-folio.png`, fullPage: true })
step('(b) Tarjeta en terminal sin folio: se rechaza con «Escribe el folio de autorización del voucher de la terminal»')

// (a) Clip con folio → recibo «Tarjeta en terminal (Clip)» con el folio
await admin.getByLabel('Folio de autorización').fill('AUT-482913')
await admin.getByRole('button', { name: 'Registrar pago' }).click()
const reciboClip = admin.locator('[data-pago-registrado]').getByRole('link', { name: /^Recibo / })
await reciboClip.waitFor()
await admin.locator('[data-pago-reciente]').filter({ hasText: 'Tarjeta en terminal (Clip) · Folio AUT-482913' }).first().waitFor()
await admin.screenshot({ path: `${SALIDA}/02-terminal-clip-registrado.png`, fullPage: true })
const folioClip = (await reciboClip.innerText()).replace('Recibo ', '')
await reciboClip.click()
let det = admin.locator(`[data-recibo-detalle="${folioClip}"]`)
await det.getByText('Tarjeta en terminal (Clip)', { exact: true }).waitFor()
await det.getByText('Folio de autorización').waitFor()
await det.getByText('AUT-482913').waitFor()
await admin.screenshot({ path: `${SALIDA}/03-recibo-clip.png`, fullPage: true })
const pagoClip = (await api('datos', undefined, tok)).body.payments.find((p) => p.chargeId === 'ch-clip')
if (pagoClip?.terminalProveedor !== 'clip' || pagoClip.reference !== 'AUT-482913' || pagoClip.channel !== 'ventanilla' || pagoClip.method !== 'tarjeta') fail(`Pago Clip mal guardado: ${JSON.stringify(pagoClip)}`)
await admin.goto(`${BASE}#/pagos/estado/${leo.id}`)
await admin.locator(`[data-pago="${pagoClip.id}"]`).getByText('Tarjeta en terminal (Clip) · Folio AUT-482913', { exact: false }).waitFor()
step(`(a) Caja registra Clip con folio → recibo ${folioClip} dice «Tarjeta en terminal (Clip)» y «Folio de autorización AUT-482913»; también el historial y los pagos recientes (canal ventanilla, proveedor clip)`)

// (c) «Otra»
await registrar('ch-otra')
await admin.getByLabel('Terminal', { exact: true }).selectOption('otra')
await admin.getByLabel('Folio de autorización').fill('V-777001')
await admin.getByRole('button', { name: 'Registrar pago' }).click()
const reciboOtra = admin.locator('[data-pago-registrado]').getByRole('link', { name: /^Recibo / })
await reciboOtra.waitFor()
await admin.locator('[data-pago-reciente]').filter({ hasText: 'Tarjeta en terminal (Otra) · Folio V-777001' }).first().waitFor()
await reciboOtra.click()
await admin.locator('[data-recibo-detalle]').getByText('Tarjeta en terminal (Otra)', { exact: true }).waitFor()
step('(c) Proveedor «Otra» funciona y se muestra «Tarjeta en terminal (Otra)»')

// (d) Tarjeta en línea (demo, sin llaves) sigue igual y nunca se confunde
await fam.goto(`${BASE}#/familia/pagos`)
await fam.getByRole('button', { name: 'Pagar Colegiatura en línea de Leo' }).click()
let dlg = fam.getByRole('dialog')
await dlg.locator('[data-pago-tarjeta]').waitFor()
await dlg.getByText('Pago de demostración (Conekta en modo demo)', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Pagar $1,200.00' }).click()
const hecho = fam.locator('[data-pago-hecho]')
await hecho.waitFor()
if (!(await hecho.innerText()).includes('DEMO-TAR-')) fail('La tarjeta en línea demo cambió de referencia')
await hecho.getByRole('link').click()
await fam.locator('[data-recibo-detalle]').getByText('Tarjeta en línea', { exact: true }).waitFor()
if (await fam.getByText('Tarjeta en terminal').count()) fail('Un pago en línea se mostró como terminal')
await admin.goto(`${BASE}#/pagos?registrar=1&alumno=${leo.id}`)
await admin.reload()
await admin.locator('[data-pago-reciente]').filter({ hasText: /Tarjeta en línea$/ }).first().waitFor()
step('(d) Tarjeta en línea (demo) sigue igual: recibo y pagos recientes dicen «Tarjeta en línea», nunca «terminal»')

// ───────────── B. Llaves de Conekta de la escuela ─────────────
await admin.goto(`${BASE}#/admin/cobro`)
const cobro = admin.locator('[data-conekta]')
await cobro.locator('[data-conekta-form]').waitFor()
await admin.locator('[data-modo-demo]').waitFor()
// (e) Formato inválido → error claro y nada se guarda
await cobro.getByLabel('Llave pública de Conekta', { exact: true }).fill('sk_test_estoNoEsPublica1')
await cobro.getByLabel('Llave privada de Conekta', { exact: true }).fill('hola')
await cobro.getByRole('button', { name: 'Guardar y probar conexión' }).click()
await cobro.locator('[data-conekta-error]').getByText('Esa es una llave privada', { exact: false }).waitFor()
await admin.screenshot({ path: `${SALIDA}/04-llaves-formato-invalido.png`, fullPage: true })
r = await api('cuenta/conekta-guardar', { llavePublica: 'pk_test_bien12345', llavePrivada: 'no-es-llave' }, tok)
if (r.status !== 400 || !/llave privada/.test(r.body.error)) fail(`El servidor aceptó una privada inválida: ${JSON.stringify(r.body)}`)
if ((await api('cuenta/conekta', undefined, tok)).body.estado !== 'sin-configurar') fail('Se guardó algo con llaves inválidas')
step('(e) Llaves con formato inválido: error claro en pantalla y en la API (400); el estado sigue «sin-configurar»')

// Mostrar / ocultar
const campoPriv = cobro.getByLabel('Llave privada de Conekta', { exact: true })
await campoPriv.fill(PRIVADA)
if ((await campoPriv.getAttribute('type')) !== 'password') fail('La llave privada se ve sin pedirlo')
await cobro.getByRole('button', { name: 'Mostrar llave privada de Conekta' }).click()
if ((await campoPriv.getAttribute('type')) !== 'text') fail('«Mostrar» no muestra la llave')
await cobro.getByRole('button', { name: 'Ocultar llave privada de Conekta' }).click()

// (f) Llaves válidas de pruebas → Conectada, el modo demo se apaga
await cobro.getByLabel('Llave pública de Conekta', { exact: true }).fill(PUBLICA)
await cobro.getByRole('button', { name: 'Guardar y probar conexión' }).click()
await cobro.locator('[data-conekta-estado="conectada"]').waitFor()
await cobro.locator('[data-conekta-modo="pruebas"]').getByText('Modo de pruebas: no se hacen cargos reales.').waitFor()
await cobro.getByText('Última prueba: Conectada', { exact: false }).waitFor()
const enmascarada = await cobro.locator('[data-conekta-privada]').innerText()
if (enmascarada !== `${'•'.repeat(12)}9Z1x`) fail(`La privada no está enmascarada (solo últimos 4): ${enmascarada}`)
if ((await cobro.locator('[data-conekta-publica]').innerText()) !== PUBLICA) fail('No se muestra la llave pública')
await admin.waitForFunction(() => !document.querySelector('[data-modo-demo]'))
await admin.screenshot({ path: `${SALIDA}/05-conekta-conectada.png`, fullPage: true })
await cobro.getByRole('button', { name: 'Probar conexión' }).click()
await cobro.locator('[data-conekta-ok]').getByText('Conectada.').waitFor()
// Llaves que Conekta rechaza → «Llaves inválidas» (con el simulado, una llave con «invalida»)
r = await api('cuenta/conekta-guardar', { llavePublica: 'key_test_PUBinvalida01', llavePrivada: 'key_test_PRIVinvalida01' }, tok)
if (r.body.estado !== 'error' || r.body.mensaje !== 'Llaves inválidas') fail(`Llaves rechazadas no dicen «Llaves inválidas»: ${JSON.stringify(r.body)}`)
r = await api('cuenta/conekta-guardar', { llavePublica: 'key_test_PUBcaida0001', llavePrivada: 'key_test_PRIVcaida0001' }, tok)
if (r.body.mensaje !== 'No se pudo conectar') fail(`Sin red no dice «No se pudo conectar»: ${JSON.stringify(r.body)}`)
r = await api('cuenta/conekta-guardar', { llavePublica: 'key_live_PUBm29real01', llavePrivada: 'key_live_PRIVm29real01' }, tok)
if (r.body.modo !== 'real') fail('Llaves reales no se marcan como reales')
await admin.reload()
await cobro.locator('[data-conekta-modo="real"]').getByText('Llaves reales: los cobros en línea ya hacen cargos de verdad.').waitFor()
// De vuelta a las de pruebas con «Cambiar llaves» (pide las dos)
await cobro.getByRole('button', { name: 'Cambiar llaves' }).click()
await cobro.getByLabel('Llave pública de Conekta', { exact: true }).fill(PUBLICA)
await cobro.getByLabel('Llave privada de Conekta', { exact: true }).fill(PRIVADA)
await cobro.getByRole('button', { name: 'Guardar y probar conexión' }).click()
await cobro.locator('[data-conekta-modo="pruebas"]').waitFor()
step('(f) Llaves de pruebas → «Conectada» y «Modo de pruebas»; reales → aviso de cargos de verdad; rechazadas → «Llaves inválidas»; sin red → «No se pudo conectar»; «Cambiar llaves» pide las dos')

// La familia ya paga con la cuenta Conekta de la escuela (adaptador real, contra el Conekta simulado)
await fam.goto(`${BASE}#/familia/pagos`)
await fam.reload()
await fam.getByRole('button', { name: 'Pagar Material OXXO Conekta de Leo' }).click()
dlg = fam.getByRole('dialog')
await dlg.getByRole('tab', { name: 'OXXO' }).click()
await dlg.locator('[data-conekta-real]').waitFor()
if (await dlg.getByText('Conekta en modo demo', { exact: false }).count()) fail('Sigue la etiqueta de modo demo con la escuela conectada')
await dlg.getByRole('button', { name: 'Generar referencia OXXO' }).click()
await dlg.getByText('9300 0012 3456 78').waitFor()
await fam.screenshot({ path: `${SALIDA}/06-familia-oxxo-conekta-movil.png` })
await dlg.getByRole('button', { name: 'Ya pagué: revisar pago' }).click()
await fam.locator('[data-pago-hecho]').waitFor()
const pagoOxxo = (await api('datos', undefined, tok)).body.payments.find((p) => p.chargeId === 'ch-oxxo')
if (!pagoOxxo?.id.startsWith('pg-cnk-') || pagoOxxo.channel !== 'en-linea' || pagoOxxo.method !== 'oxxo') fail(`El servidor no registró el pago de Conekta: ${JSON.stringify(pagoOxxo)}`)
r = await api('cuenta/conekta-confirmar', { ordenId: pagoOxxo.reference }, tok)
if ((await api('datos', undefined, tok)).body.payments.filter((p) => p.chargeId === 'ch-oxxo').length !== 1) fail('Confirmar dos veces duplicó el pago')
step(`Con la escuela conectada, la familia paga en OXXO con la cuenta Conekta de la escuela (sin etiqueta demo); el servidor registra el pago ${pagoOxxo.id} una sola vez`)

// Borrar llaves → vuelve el modo demo
await admin.goto(`${BASE}#/admin/cobro`)
await cobro.getByRole('button', { name: 'Borrar llaves' }).click()
await cobro.locator('[data-conekta-form]').waitFor()
await admin.locator('[data-modo-demo]').waitFor()
await fam.goto(`${BASE}#/familia/pagos`)
await fam.reload()
await fam.getByRole('button', { name: 'Pagar Cuota extra de Leo' }).click()
await fam.getByRole('dialog').getByText('Conekta en modo demo', { exact: false }).first().waitFor()
await fam.keyboard.press('Escape')
step('(f) Al borrar las llaves, la escuela vuelve al modo demo con su etiqueta (Configuración y familia)')

// Solo el Administrador: la familia y la docente no pueden ni leer el estado
for (const [quien, cred] of [['familia', MAMA], ['docente', DOCENTE]]) {
  const ses = await api('cuenta/iniciar', { correo: cred.correo, contrasena: cred.contrasena })
  const t = ses.body.sesion?.token ?? ses.body.token
  const x = await api('cuenta/conekta', undefined, t)
  if (x.status !== 403) fail(`${quien} pudo leer las llaves (${x.status})`)
}
if ((await api('cuenta/conekta')).status !== 401) fail('Sin sesión (demo pública) se pudo leer la cuenta Conekta')
step('Solo el Administrador de la escuela ve y cambia las llaves: familia y docente reciben 403; la demo pública, 401')

// ───────────── C. Llaves de Conekta de EDUGRID ─────────────
let plat = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Plataforma ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `plat.${sufijo}@example.com` }, admin: { nombre: 'Admin EDUGRID', correo: PLATAFORMA, contrasena: 'Plataforma-2026-ok' } })
let tokPlat = plat.body.token
if (!tokPlat) {
  plat = await api('cuenta/iniciar', { correo: PLATAFORMA, contrasena: 'Plataforma-2026-ok' })
  tokPlat = plat.body.sesion?.token
}
if (!tokPlat) fail('No se pudo entrar como administrador de la plataforma')
if ((await api('cuenta/plataforma-conekta', undefined, tok)).status !== 403) fail('El administrador de una escuela pudo ver las llaves de EDUGRID')
const pp = await nuevaPagina()
await entrar(pp, PLATAFORMA, 'Plataforma-2026-ok', /#\/admin$/)
await pp.goto(`${BASE}#/admin/ajustes`)
await pp.locator('[data-liga-plataforma]').click()
await pp.waitForURL(/#\/plataforma$/)
// Mensaje 49: el panel pide segundo factor (alta con la app autenticadora) y las llaves viven en su pestaña.
await pp.locator('[data-segundo-factor="alta"]').waitFor()
await pp.getByRole('button', { name: 'Generar código QR' }).click()
const secreto2fa = (await pp.locator('[data-secreto-2fa]').innerText()).trim()
await pp.getByLabel('Código de 6 dígitos').fill(totp(secreto2fa))
await pp.getByRole('button', { name: 'Activar' }).click()
await pp.getByRole('button', { name: 'Ya los guardé, entrar al panel' }).click()
await pp.getByRole('tab', { name: 'Conekta de EDUGRID' }).click()
const panel = pp.locator('[data-plataforma]')
await panel.waitFor()
const fuenteInicial = await panel.locator('[data-fuente]').getAttribute('data-fuente')
if (fuenteInicial === 'entorno') await panel.getByText('Usando variables de entorno').waitFor()
await panel.getByLabel('Llave pública de Conekta', { exact: true }).count().then(async (n) => {
  if (!n) await panel.getByRole('button', { name: 'Cambiar llaves' }).click()
})
await panel.getByLabel('Llave pública de Conekta', { exact: true }).fill('key_test_PUBplataforma01')
await panel.getByLabel('Llave privada de Conekta', { exact: true }).fill(PRIVADA_PLAT)
await panel.getByRole('button', { name: 'Guardar y probar conexión' }).click()
await panel.locator('[data-fuente="app"]').getByText('Usando llaves guardadas en la app').waitFor()
await panel.locator('[data-conekta-estado="conectada"]').waitFor()
if ((await panel.locator('[data-conekta-privada]').innerText()) !== `${'•'.repeat(12)}Q7w3`) fail('La privada de EDUGRID no está enmascarada')
await pp.screenshot({ path: `${SALIDA}/07-plataforma-llaves-app.png`, fullPage: true })
await panel.getByRole('button', { name: 'Borrar llaves guardadas' }).click()
await panel.locator(`[data-fuente="${fuenteInicial}"]`).waitFor()
if (fuenteInicial === 'entorno') await pp.screenshot({ path: `${SALIDA}/08-plataforma-variables-entorno.png`, fullPage: true })
step(`C. Solo el administrador de la plataforma entra a /plataforma; guarda llaves de EDUGRID («Usando llaves guardadas en la app»), enmascaradas; al borrarlas vuelve «${fuenteInicial === 'entorno' ? 'Usando variables de entorno' : 'sin llaves'}»`)

// (g) La llave privada nunca aparece en ninguna respuesta ni en pantalla
for (const llave of [PRIVADA, PRIVADA_PLAT, 'PRIVm29secreta', 'PLATm29privada']) {
  if (respuestas.some((t) => t.includes(llave))) fail(`La llave privada (${llave.slice(0, 12)}…) salió en una respuesta de la API`)
  for (const p of [admin, fam, pp]) if ((await p.content()).includes(llave)) fail('La llave privada aparece en la pantalla')
}
step(`(g) La llave privada no aparece en ninguna de las ${respuestas.length} respuestas de la API ni en las pantallas (solo los últimos 4)`)

// ───────────── D. Colores de la escuela en todos los módulos y perfiles ─────────────
r = await api('datos', { op: 'meta', cambios: { branding: { logo: null, primary: ROJO, accent: '#f2b632' } } }, tok)
if (r.status !== 200) fail('No se guardó la marca')
const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`
const AZULES = ['rgb(23, 105, 210)', 'rgb(18, 88, 179)', 'rgb(53, 197, 217)', 'rgb(127, 181, 245)', 'rgb(42, 123, 230)', 'rgb(140, 192, 247)']
/** Revisa una pantalla: el color principal es el de la escuela y no queda nada con el azul fijo de EDUGRID. */
const revisarColores = async (p, ruta, esperado) => {
  await p.goto(`${BASE}#${ruta}`)
  await p.locator('header.sticky').waitFor()
  await p.waitForTimeout(300)
  return p.evaluate(([esperado, AZULES]) => {
    const primario = getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim().toLowerCase()
    const activo = document.querySelector('aside nav a[aria-current="page"], nav a[aria-current="page"]')
    const fondoActivo = activo ? getComputedStyle(activo).backgroundColor : ''
    const fijos = []
    for (const el of document.querySelectorAll('main *, aside *, header *, nav *')) {
      const sec = el.closest('[class*="subj-"]')
      // Las tarjetas de sección azul usan su color de sección (Apariencia), no la marca.
      if (sec && /subj-(azul|indigo|turquesa)\b/.test(sec.className)) continue
      const cs = getComputedStyle(el)
      for (const v of [cs.color, cs.backgroundColor, cs.borderTopWidth !== '0px' ? cs.borderTopColor : '']) if (AZULES.includes(v)) fijos.push(`${el.tagName} ${v}`)
    }
    return { primario, fondoActivo, fijos: fijos.slice(0, 5), esperado }
  }, [esperado, AZULES])
}
const PERFILES = [
  ['Administrador', ADMIN, /#\/admin$/, ['/admin', '/admin/alumnos', '/pagos', '/admin/cobro', '/facturacion', '/admin/calificaciones', '/avisos']],
  ['Docente', DOCENTE, /#\/docente$/, ['/docente', '/docente/asistencia', '/docente/calificaciones', '/docente/chat', '/mas']],
  ['Familia', MAMA, /#\/familia$/, ['/familia', '/familia/pagos', '/familia/calendario', '/avisos', '/mas']],
  ['Alumno', ALUMNO, /#\/alumno$/, ['/alumno', '/alumno/calificaciones', '/alumno/pagos', '/mas']],
]
let revisadas = 0
for (const tema of ['claro', 'oscuro']) {
  for (const [nombre, cred, inicio, rutas] of PERFILES) {
    const p = await nuevaPagina({ width: 1280, height: 900 }, tema)
    await entrar(p, cred.correo, cred.contrasena, inicio)
    for (const ruta of rutas) {
      const x = await revisarColores(p, ruta, ROJO)
      if (x.primario !== ROJO) fail(`${nombre} ${ruta} (${tema}): --c-primary = ${x.primario}`)
      if (x.fondoActivo && x.fondoActivo !== rgb(ROJO)) fail(`${nombre} ${ruta} (${tema}): menú activo ${x.fondoActivo}`)
      if (x.fijos.length) fail(`${nombre} ${ruta} (${tema}): quedan colores fijos de EDUGRID: ${x.fijos.join(' | ')}`)
      revisadas++
    }
    if (tema === 'oscuro' || nombre === 'Familia') await p.screenshot({ path: `${SALIDA}/09-marca-${nombre.toLowerCase()}-${tema}.png` })
    await p.context().close()
  }
}
// Celular: la barra de abajo también lleva la marca
const movil = await nuevaPagina({ width: 390, height: 844 }, 'oscuro')
await entrar(movil, MAMA.correo, MAMA.contrasena, /#\/familia$/)
const pill = await movil.locator('nav.fixed a[aria-current="page"]').first().evaluate((a) => getComputedStyle(a).backgroundColor)
if (pill !== rgb(ROJO)) fail(`Barra de abajo en el celular: ${pill}`)
await movil.screenshot({ path: `${SALIDA}/10-marca-familia-movil-oscuro.png` })
// La demo sigue con la paleta de EDUGRID
const demo = await nuevaPagina()
await demo.goto(`${BASE}#/demo`)
await demo.getByRole('button', { name: /^Ingresar como administrador\.$/i }).click()
await demo.waitForURL(/#\/admin$/)
const primDemo = await demo.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim().toLowerCase())
if (primDemo !== '#1769d2') fail(`La demo cambió de color: ${primDemo}`)
step(`(h) Marca roja ${ROJO}: ${revisadas} pantallas de Administrador, Docente, Familia y Alumno en claro y oscuro usan el color de la escuela (menú activo y botones), sin azul fijo; barra del celular también; la demo sigue con #1769d2`)

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 29: todo en verde.')
