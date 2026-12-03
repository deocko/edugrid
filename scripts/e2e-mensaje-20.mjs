// Mensaje 20 (cobro a las familias: en línea, efectivo y depósito con comprobante + recibo), de punta a punta.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si EDUGRID_BUZON=qa-output/buzon.jsonl npm run servidor
//      y luego  EDUGRID_BUZON=qa-output/buzon.jsonl node scripts/e2e-mensaje-20.mjs   (QA_URL=<url> para otra dirección)
// Todo con una escuela de prueba nueva y correos @example.com. Nada se cobra: Conekta está en modo demo.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m20'
const BUZON = process.env.EDUGRID_BUZON ?? 'qa-output/buzon.jsonl'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Cobro (prueba)', correo: `dir.cobro.${sufijo}@example.com`, contrasena: 'Cobro-2026-ok' }
const MAMA = { correo: `mama.cobro.${sufijo}@example.com`, contrasena: 'Familia-Cobro-ok' }
const ALUMNO = { correo: `alumno.cobro.${sufijo}@example.com`, contrasena: 'Alumno-Cobro-ok' }
const CLABE = '002180000123456789'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

const hoyMx = (d = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(Date.now() + d * 86_400_000))
const correos = () => (existsSync(BUZON) ? readFileSync(BUZON, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 2 })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => undefined)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page, correo, contrasena) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

// ── Escuela de prueba: primaria y preparatoria, una mamá con dos hijos (uno en prepa), cargos y una tarjeta guardada
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Cobro ${sufijo} (prueba)`, niveles: ['primaria', 'preparatoria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
if (reg.status >= 300) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const tok = reg.body.token
const db0 = (await api('datos', undefined, tok)).body
const grupoDe = (nivel) => db0.groups.find((g) => db0.grades.find((x) => x.id === g.gradeId)?.level === nivel)
const mama = { id: 'gu-m20', firstName: 'Lucía', lastName: 'Cobro Prueba', relation: 'Madre', email: MAMA.correo, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-11-01' }
const alumno = (id, nombre, nivel, email) => ({ id, firstName: nombre, lastName: 'Cobro Prueba', birthDate: '2012-01-01', curp: '', groupId: grupoDe(nivel).id, guardianIds: [mama.id], enrollmentId: `M20-${id}`, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${id}`, ...(email ? { email } : {}) })
const mateo = alumno('st-m20-mateo', 'Mateo', 'primaria')
const sofia = alumno('st-m20-sofia', 'Sofía', 'preparatoria', ALUMNO.correo)
const cargo = (id, studentId, description, amount, dueDate) => ({ id, studentId, conceptId: 'k-m20', description, amount, dueDate, createdAt: '2026-11-01' })
const CARGOS = [
  cargo('ch-tarjeta', mateo.id, 'Colegiatura tarjeta', 1500, hoyMx(20)),
  cargo('ch-parcial', mateo.id, 'Colegiatura parcial', 1500, hoyMx(21)),
  cargo('ch-efectivo', mateo.id, 'Inscripción efectivo', 800, hoyMx(22)),
  cargo('ch-deposito', mateo.id, 'Colegiatura depósito', 1200, hoyMx(23)),
  cargo('ch-rechazo', mateo.id, 'Material rechazo', 600, hoyMx(24)),
  cargo('ch-prepa', sofia.id, 'Colegiatura prepa', 2000, hoyMx(25)),
  cargo('ch-3dias', mateo.id, 'Colegiatura que vence en 3 días', 1000, hoyMx(3)),
]
const tarjeta = { id: 'card-m20', guardianId: mama.id, brand: 'visa', last4: '4242', holder: 'LUCIA COBRO', expMonth: 12, expYear: 2031, isDefault: true, createdAt: '2026-11-01', demo: true }
let r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [mama] },
  { op: 'insert', tabla: 'students', filas: [mateo, sofia] },
  { op: 'insert', tabla: 'charges', filas: CARGOS },
  { op: 'insert', tabla: 'cards', filas: [tarjeta] },
] }, tok)
if (r.status !== 200) fail(`No se cargaron los datos: ${JSON.stringify(r.body)}`)
r = await api('cuenta/invitar', { personas: [{ tipo: 'familia', referencia: mama.id, correo: MAMA.correo, nombre: 'Lucía' }, { tipo: 'alumno', referencia: sofia.id, correo: ALUMNO.correo, nombre: 'Sofía' }] }, tok)
for (const [i, cred] of [[0, MAMA], [1, ALUMNO]]) {
  const liga = r.body.resultados?.[i]?.liga
  if (!liga) fail(`Sin liga de invitación: ${JSON.stringify(r.body)}`)
  const a = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: cred.contrasena, aceptaTerminos: true })
  if (a.status !== 200) fail(`No se aceptó la invitación: ${JSON.stringify(a.body)}`)
}
step(`Escuela de prueba con mamá (${MAMA.correo}), Mateo en primaria y Sofía en preparatoria, 7 cargos y una tarjeta Visa 4242`)

const admin = await nuevaPagina()
await entrar(admin, ADMIN.correo, ADMIN.contrasena)
await admin.waitForURL(/#\/admin$/)
const fam = await nuevaPagina({ width: 390, height: 844 })
await entrar(fam, MAMA.correo, MAMA.contrasena)
await fam.waitForURL(/#\/familia$/)

// 1. Sin datos bancarios no se ofrece SPEI (ni depósito); Configuración → Cobro lo explica
await admin.goto(`${BASE}#/admin/ajustes`)
await admin.getByRole('link', { name: /^Cobro\b/ }).first().click()
await admin.waitForURL(/#\/admin\/cobro$/)
await admin.locator('[data-falta-banco="spei"]').waitFor()
await admin.locator('[data-falta-banco="deposito"]').waitFor()
await admin.screenshot({ path: `${SALIDA}/01-configuracion-cobro-sin-banco.png`, fullPage: true })
await fam.goto(`${BASE}#/familia/pagos`)
await fam.getByRole('button', { name: 'Pagar Colegiatura tarjeta de Mateo' }).click()
let dlg = fam.getByRole('dialog')
const pestanas = async () => (await dlg.getByRole('tab').allInnerTexts()).map((t) => t.trim())
if (JSON.stringify(await pestanas()) !== JSON.stringify(['Tarjeta', 'OXXO', 'En la escuela'])) fail(`Sin banco, pestañas: ${await pestanas()}`)
await fam.keyboard.press('Escape')
step('Sin CLABE de la escuela no aparecen SPEI ni Depósito (solo Tarjeta, OXXO y En la escuela); Configuración → Cobro avisa qué falta')

r = await api('datos', { op: 'meta', cambios: { bank: { banco: 'Banco de prueba', clabe: CLABE, beneficiario: 'Colegio Cobro (prueba)', referencia: '' } } }, tok)
if (r.status !== 200) fail('No se guardaron los datos bancarios')

// 2. Tarjeta: pago completo → recibo para la familia y correo registrado
await fam.reload()
await fam.getByRole('button', { name: 'Pagar Colegiatura tarjeta de Mateo' }).click()
dlg = fam.getByRole('dialog')
if (JSON.stringify(await pestanas()) !== JSON.stringify(['Tarjeta', 'SPEI', 'OXXO', 'Depósito', 'En la escuela'])) fail(`Con banco, pestañas: ${await pestanas()}`)
await dlg.locator('[data-pago-tarjeta]').waitFor()
await fam.screenshot({ path: `${SALIDA}/02-pagar-tarjeta-movil.png` })
await dlg.getByRole('button', { name: 'Pagar $1,500.00' }).click()
const hecho = fam.locator('[data-pago-hecho]')
await hecho.waitFor()
const folioTarjeta = await hecho.getByRole('link').innerText()
if (!/^R\d{4}-\d{5}$/.test(folioTarjeta)) fail(`Folio raro: ${folioTarjeta}`)
if (!(await hecho.innerText()).includes('DEMO-TAR-0001')) fail('La referencia de tarjeta no es DEMO-TAR-0001')
await fam.locator(`[data-recibos] [data-recibo="${folioTarjeta}"]`).waitFor()
const mailRecibo = correos().find((m) => m.para === MAMA.correo && m.asunto.includes(folioTarjeta))
if (!mailRecibo) fail('No quedó registrado el correo del recibo')
if (!mailRecibo.texto.includes('no es una factura (CFDI)')) fail('El correo del recibo no aclara que no es CFDI')
await fam.locator(`[data-recibo="${folioTarjeta}"]`).getByRole('link', { name: 'Ver recibo' }).click()
const det = fam.locator(`[data-recibo-detalle="${folioTarjeta}"]`)
await det.getByText('Tarjeta en línea', { exact: true }).waitFor() // Mensaje 29: nunca se confunde con «Tarjeta en terminal (…)»
await det.getByText('DEMO-TAR-0001').waitFor()
await det.getByText('Lucía Cobro Prueba').first().waitFor()
await fam.locator('[data-recibo-correo="demo"]').waitFor()
await fam.screenshot({ path: `${SALIDA}/03-recibo-tarjeta-movil.png`, fullPage: true })
const [pdf] = await Promise.all([fam.waitForEvent('download'), fam.getByRole('button', { name: 'Descargar PDF' }).click()])
if (pdf.suggestedFilename() !== `Recibo-${folioTarjeta}.pdf`) fail(`PDF: ${pdf.suggestedFilename()}`)
const dbT = (await api('datos', undefined, tok)).body
const pagoT = dbT.payments.find((p) => p.chargeId === 'ch-tarjeta')
if (JSON.stringify(pagoT).includes('4242424242') || /cvc|cvv/i.test(JSON.stringify(pagoT))) fail('Se guardó algo de la tarjeta además de marca y últimos 4')
step(`Tarjeta: pago de $1,500.00 (DEMO-TAR-0001) → recibo ${folioTarjeta} en «Recibos», con PDF, y el correo al responsable quedó registrado (modo demo)`)

// 3. SPEI parcial: CLABE + referencia única + monto exacto; luego OXXO por el resto
await fam.goto(`${BASE}#/familia/pagos`)
await fam.getByRole('button', { name: 'Pagar Colegiatura parcial de Mateo' }).click()
dlg = fam.getByRole('dialog')
await dlg.getByRole('tab', { name: 'SPEI' }).click()
await dlg.locator('[data-monto]').fill('500')
const spei = dlg.locator('[data-pago-spei]')
await spei.getByText('0021 8000 0123 4567 89').waitFor()
await spei.getByText('$500.00').waitFor()
const refSpei = await spei.getByText(/^DEMO-SPEI-\d{8}-[A-Z2-9]{5}$/).innerText()
await spei.getByRole('button', { name: 'Copiar clabe' }).click()
await fam.screenshot({ path: `${SALIDA}/04-spei-parcial-movil.png` })
await spei.getByRole('button', { name: 'Simular pago recibido (DEMO)' }).click()
await fam.locator('[data-pago-hecho]').waitFor()
const filaParcial = fam.locator('[data-cargo="ch-parcial"]')
await filaParcial.getByText('pagado $500.00 de $1,500.00').waitFor()
await filaParcial.getByText('Pago parcial').waitFor()
step(`SPEI: muestra CLABE 0021 8000 0123 4567 89, referencia única ${refSpei} y monto exacto; pago parcial de $500 deja saldo de $1,000.00`)

await filaParcial.getByRole('button', { name: /^Pagar/ }).click()
dlg = fam.getByRole('dialog')
await dlg.getByRole('tab', { name: 'OXXO' }).click()
await dlg.getByRole('button', { name: 'Generar referencia OXXO' }).click()
const oxxo = await dlg.locator('[data-pago-oxxo] dd').first().innerText()
if (!/^93\d{2} \d{4} \d{4} \d{2}$/.test(oxxo)) fail(`Referencia OXXO rara: ${oxxo}`)
await fam.screenshot({ path: `${SALIDA}/05-oxxo-movil.png` })
await dlg.getByRole('button', { name: 'Simular pago en OXXO (DEMO)' }).click()
await fam.locator('[data-pago-hecho]').waitFor()
if (await fam.locator('[data-cargo="ch-parcial"]').count()) fail('El cargo sigue pendiente después de pagar el resto en OXXO')
step(`OXXO: referencia ${oxxo}; al simular el pago, el cargo queda liquidado con su recibo`)

// 4. Efectivo: lo registra la escuela; recibo automático visible para la familia
await admin.goto(`${BASE}#/pagos?registrar=1&alumno=${mateo.id}`)
await admin.getByRole('radio', { name: /Inscripción efectivo/ }).check()
await admin.getByLabel('Forma de pago').selectOption('efectivo')
await admin.getByRole('button', { name: 'Registrar pago' }).click()
const folioEfectivo = (await admin.locator('[data-pago-registrado]').getByRole('link', { name: /^Recibo / }).innerText()).replace('Recibo ', '')
await admin.screenshot({ path: `${SALIDA}/06-efectivo-registrado.png`, fullPage: true })
await fam.goto(`${BASE}#/familia/pagos`)
await fam.reload()
await fam.locator(`[data-recibo="${folioEfectivo}"]`).waitFor()
if (!correos().some((m) => m.para === MAMA.correo && m.asunto.includes(folioEfectivo))) fail('No se registró el correo del recibo en efectivo')
step(`Efectivo: la escuela registra el pago y sale el recibo ${folioEfectivo}; la familia lo ve al momento y le llega por correo`)

// 5. Depósito con comprobante: aviso de archivo grande → En revisión → aprobar → recibo
await fam.getByRole('button', { name: 'Pagar Colegiatura depósito de Mateo' }).click()
dlg = fam.getByRole('dialog')
await dlg.getByRole('tab', { name: 'Depósito' }).click()
const dep = dlg.locator('[data-pago-deposito]')
await dep.locator('input[type=file]').setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2 * 1024 * 1024 + 50_000, 1) })
await dep.getByText('el máximo es 2 MB', { exact: false }).waitFor()
await dep.getByLabel('Folio u operación del depósito').fill('OP-778899')
await dep.locator('input[type=file]').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: PNG })
await dep.locator('[data-comprobante-listo]').getByText('ticket.jpg').waitFor()
await fam.screenshot({ path: `${SALIDA}/07-deposito-comprobante-movil.png` })
await dep.getByRole('button', { name: 'Enviar comprobante' }).click()
await fam.locator('[data-deposito-enviado]').waitFor()
await fam.locator('[data-cargo="ch-deposito"]').getByText('En revisión').waitFor()
step('Depósito: un PDF de más de 2 MB se avisa antes de enviar; la foto se comprime a JPEG, se envía con su folio y el cargo queda «En revisión»')

await admin.goto(`${BASE}#/pagos?vista=validar`)
await admin.getByRole('tab', { name: 'Por validar (1)' }).waitFor()
const filaDep = admin.locator('[data-por-validar] li', { hasText: 'OP-778899' })
await filaDep.getByRole('button', { name: 'Ver comprobante' }).click()
await admin.getByRole('dialog').locator('[data-comprobante] img').waitFor()
await admin.screenshot({ path: `${SALIDA}/08-por-validar-comprobante.png` })
await admin.keyboard.press('Escape')
await filaDep.getByRole('button', { name: 'Aprobar' }).click()
await admin.getByRole('status').getByText('Depósito aprobado', { exact: false }).waitFor()
const folioDeposito = await admin.getByRole('status').getByRole('link').innerText()
await fam.reload()
await fam.locator(`[data-recibo="${folioDeposito}"]`).waitFor()
if (await fam.locator('[data-cargo="ch-deposito"]').count()) fail('El cargo del depósito aprobado sigue pendiente')
step(`«Por validar»: la escuela ve el comprobante y aprueba → pago aplicado y recibo ${folioDeposito} para la familia`)

// 6. Rechazo con motivo → la familia lo ve y vuelve a subir
await fam.getByRole('button', { name: 'Pagar Material rechazo de Mateo' }).click()
dlg = fam.getByRole('dialog')
await dlg.getByRole('tab', { name: 'Depósito' }).click()
await dlg.getByLabel('Folio u operación del depósito').fill('OP-111')
await dlg.locator('[data-pago-deposito] input[type=file]').setInputFiles({ name: 'borroso.png', mimeType: 'image/png', buffer: PNG })
await dlg.locator('[data-comprobante-listo]').waitFor()
await dlg.getByRole('button', { name: 'Enviar comprobante' }).click()
await fam.locator('[data-deposito-enviado]').waitFor()
await admin.reload()
await admin.locator('[data-por-validar] li', { hasText: 'OP-111' }).getByRole('button', { name: 'Rechazar' }).click()
await admin.getByRole('dialog').getByLabel('Motivo del rechazo').fill('El comprobante no se lee; sube una foto más clara.')
await admin.getByRole('dialog').getByRole('button', { name: 'Rechazar depósito' }).click()
await admin.getByText('Depósito rechazado.', { exact: false }).waitFor()
await fam.reload()
const rech = fam.locator('[data-revision="rechazado"]')
await rech.locator('[data-motivo-rechazo]').getByText('El comprobante no se lee; sube una foto más clara.', { exact: false }).waitFor()
await fam.screenshot({ path: `${SALIDA}/09-rechazado-motivo-movil.png`, fullPage: true })
await rech.getByRole('button', { name: 'Volver a subir' }).click()
dlg = fam.getByRole('dialog')
await dlg.locator('[data-pago-deposito]').waitFor()
await dlg.getByLabel('Folio u operación del depósito').fill('OP-112')
await dlg.locator('[data-pago-deposito] input[type=file]').setInputFiles({ name: 'clara.png', mimeType: 'image/png', buffer: PNG })
await dlg.locator('[data-comprobante-listo]').waitFor()
await dlg.getByRole('button', { name: 'Enviar comprobante' }).click()
await fam.locator('[data-deposito-enviado]').waitFor()
await fam.locator('[data-revision="en-revision"]').getByText('Folio OP-112', { exact: false }).waitFor()
if (await fam.locator('[data-revision="rechazado"]').count()) fail('El rechazo anterior sigue a la vista después de volver a subir')
step('Rechazo: la escuela escribe el motivo, la familia lo ve, vuelve a subir y queda otra vez «En revisión»')

// 7. Alumno de prepa: sin la opción no tiene botón; con la opción paga (recibo a nombre del responsable)
const alu = await nuevaPagina({ width: 390, height: 844 })
await entrar(alu, ALUMNO.correo, ALUMNO.contrasena)
await alu.waitForURL(/#\/alumno$/)
await alu.goto(`${BASE}#/alumno/pagos`)
await alu.locator('[data-cargo="ch-prepa"]').waitFor()
if (await alu.getByRole('button', { name: /^Pagar/ }).count()) fail('El alumno tiene «Pagar» con la opción apagada')
if (await alu.locator('[data-cargo="ch-tarjeta"], [data-cargo="ch-deposito"]').count()) fail('El alumno ve cargos de su hermano')
await alu.getByRole('link', { name: 'Mi estado de cuenta' }).click()
await alu.waitForURL(new RegExp(`#/pagos/estado/${sofia.id}$`))
await alu.getByRole('heading', { name: 'Estado de cuenta' }).waitFor()
await alu.goto(`${BASE}#/pagos/estado/${mateo.id}`)
await alu.getByText(/no tienes acceso|Acceso restringido|No tienes permiso/i).first().waitFor()
step('Alumno de prepa con la opción apagada: ve solo sus cargos y su estado de cuenta, sin «Pagar»; el estado de cuenta de su hermano no se abre')

await admin.goto(`${BASE}#/admin/cobro`)
await admin.getByRole('switch', { name: 'Los alumnos de secundaria y preparatoria pueden pagar sus cargos' }).click()
await admin.getByText('Guardado.', { exact: false }).waitFor()
await alu.goto(`${BASE}#/alumno/pagos`)
await alu.reload()
await alu.getByRole('button', { name: 'Pagar Colegiatura prepa de Sofía' }).click()
dlg = alu.getByRole('dialog')
await dlg.getByRole('tab', { name: 'Tarjeta' }).click()
await dlg.getByText('Las tarjetas guardadas son de tu familia', { exact: false }).waitFor()
await dlg.getByRole('tab', { name: 'OXXO' }).click()
await dlg.getByRole('button', { name: 'Generar referencia OXXO' }).click()
await dlg.getByRole('button', { name: 'Simular pago en OXXO (DEMO)' }).click()
const folioAlumno = await alu.locator('[data-pago-hecho]').getByRole('link').innerText()
await alu.screenshot({ path: `${SALIDA}/10-alumno-pago-movil.png`, fullPage: true })
await alu.locator('[data-pago-hecho]').getByRole('link').click()
await alu.locator(`[data-recibo-detalle="${folioAlumno}"]`).getByText('Lucía Cobro Prueba').first().waitFor()
await fam.reload()
await fam.locator(`[data-recibo="${folioAlumno}"]`).waitFor()
step(`Con la opción encendida Sofía (prepa) paga su cargo; el recibo ${folioAlumno} sale a nombre de su mamá y la familia también lo ve`)

// 8. Un método apagado no se ofrece
await admin.goto(`${BASE}#/admin/cobro`)
await admin.getByRole('switch', { name: 'OXXO' }).click()
await admin.getByText('Guardado.', { exact: false }).waitFor()
await fam.reload()
await fam.getByRole('button', { name: 'Pagar Colegiatura que vence en 3 días de Mateo' }).click()
dlg = fam.getByRole('dialog')
if ((await pestanas()).includes('OXXO')) fail('OXXO apagado sigue en el diálogo')
await fam.keyboard.press('Escape')
await admin.getByRole('switch', { name: 'OXXO' }).click()
step('Con OXXO apagado en Configuración → Cobro, la familia ya no lo ve')

// 9. Cancelar un pago: el saldo vuelve y el recibo queda cancelado (con quién y cuándo en la bitácora)
await admin.goto(`${BASE}#/pagos/estado/${mateo.id}`)
await admin.getByRole('button', { name: 'Cancelar pago DEMO-TAR-0001' }).click()
await admin.getByRole('dialog').getByRole('button', { name: 'Cancelar pago' }).click()
await admin.getByRole('dialog').getByText('Escribe el motivo', { exact: false }).waitFor()
await admin.getByRole('dialog').getByLabel('Motivo').fill('Cargo duplicado en el banco (prueba)')
await admin.getByRole('dialog').getByRole('button', { name: 'Cancelar pago' }).click()
await admin.locator('[data-pago-cancelado]').getByText('Cargo duplicado en el banco (prueba)', { exact: false }).waitFor()
await admin.screenshot({ path: `${SALIDA}/11-pago-cancelado.png`, fullPage: true })
await fam.reload()
await fam.locator('[data-cargo="ch-tarjeta"]').getByText('$1,500.00').first().waitFor()
await fam.locator(`[data-recibo="${folioTarjeta}"]`).getByText('Cancelado').waitFor()
const dbC = (await api('datos', undefined, tok)).body
const pc = dbC.payments.find((p) => p.reference === 'DEMO-TAR-0001')
if (!pc || !pc.cancelledAt || !pc.cancelledBy) fail('El pago cancelado no guarda quién y cuándo')
if (!dbC.audit.some((a) => a.action === 'Canceló pago' && a.detail.includes(folioTarjeta))) fail('La cancelación no quedó en la bitácora')
step(`Cancelar: el pago no se borra, el saldo de $1,500.00 vuelve al cargo, el recibo ${folioTarjeta} queda «Cancelado» y la bitácora guarda quién y cuándo`)

// 10. Recordatorio automático 3 días antes, uno por cargo
const auto = dbC.reminders.filter((x) => x.auto)
if (auto.length !== 1 || auto[0].chargeId !== 'ch-3dias') fail(`Recordatorios automáticos: ${JSON.stringify(auto)}`)
r = await api('cuenta/cobro-recordatorios', { hoy: hoyMx() }, tok)
if (r.body.creados !== 0) fail('El recordatorio automático se repitió')
await fam.goto(`${BASE}#/familia/pagos`)
await fam.locator('[data-recordatorios]').getByText('Colegiatura que vence en 3 días', { exact: false }).waitFor()
if (correos().filter((m) => m.para === MAMA.correo && m.asunto.startsWith('Recordatorio de pago')).length !== 1) fail('El correo del recordatorio no se registró una sola vez')
step('Recordatorio automático: solo el cargo que vence en 3 días, uno solo aunque la app lo pida varias veces, y por correo')

// 11. Pay, CFDI y la demo siguen igual
await admin.goto(`${BASE}#/pagos`)
await admin.getByRole('heading', { name: 'Pagos y cuotas' }).waitFor()
await admin.locator('[data-parciales]').count()
await admin.goto(`${BASE}#/facturacion`)
await admin.getByRole('heading', { name: /Facturación/ }).first().waitFor()
const salud = (await api('salud')).body
if (salud.migracion < 6 || salud.migracion !== salud.migracionEsperada) fail(`/api/salud: ${JSON.stringify(salud)}`)
const demo = await nuevaPagina()
await demo.goto(`${BASE}#/demo`)
await demo.getByRole('heading').first().waitFor()
step(`Pagos, Facturación y la demo abren igual; /api/salud: migración ${salud.migracion}/${salud.migracionEsperada}`)

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log(`\nMensaje 20: todo correcto. Capturas en ${SALIDA}`)
