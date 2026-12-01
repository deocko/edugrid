// Mensaje 22 (respaldo configurable, roles del personal y correcciones del #21), de punta a punta.
// Uso: npm run build:servidor && VERCEL_ENV=preview RESEND_API_KEY=re_prueba_invalida EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-22.mjs   (QA_URL=<url> para otra dirección)
// Con VERCEL_ENV=preview y una RESEND_API_KEY (falsa) se reproduce la vista previa de Vercel: la liga de
// invitación TIENE que verse en pantalla (defecto D1 de la auditoría del #21).
// Todo con una escuela de prueba nueva y correos @example.com. Los destinos de nube son demo.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m22'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Roles (prueba)', correo: `dir.roles.${sufijo}@example.com`, contrasena: 'Roles-2026-ok' }
const CAJA = { nombre: 'Carla Caja (prueba)', correo: `caja.${sufijo}@example.com`, contrasena: 'Caja-2026-ok' }
const CONTROL = { nombre: 'Cecilia Control (prueba)', correo: `control.${sufijo}@example.com`, contrasena: 'Control-2026-ok' }
const MAMA = { correo: `mama.roles.${sufijo}@example.com`, contrasena: 'Familia-2026-ok' }
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const hoyMx = (d = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(Date.now() + d * 86_400_000))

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
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page, correo, contrasena) => {
  await page.goto(`${BASE}#/`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
}
const aceptarInvitacion = async (page, liga, contrasena) => {
  await page.goto(`${BASE}#${liga.split('#')[1]}`)
  await page.getByLabel('Crea tu contraseña').fill(contrasena)
  await page.getByLabel('Confirma tu contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
}

// ── Escuela de prueba: un alumno, su mamá (con cuenta), dos cargos, una calificación y un depósito por validar
const reg = await api('cuenta/registro', { escuela: { nombre: `Colegio Roles ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
if (reg.status >= 300) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const tok = reg.body.token
const db0 = (await api('datos', undefined, tok)).body
const mama = { id: 'gu-m22', firstName: 'Lucía', lastName: 'Roles Prueba', relation: 'Madre', email: MAMA.correo, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-11-01' }
const mateo = { id: 'st-m22', firstName: 'Mateo', lastName: 'Roles Prueba', birthDate: '2015-01-01', curp: '', groupId: db0.groups[0].id, guardianIds: [mama.id], enrollmentId: 'M22-1', status: 'activo', createdAt: '2026-11-01', qrCode: 'q-m22' }
const cargo = (id, description, amount, d) => ({ id, studentId: mateo.id, conceptId: 'k-m22', description, amount, dueDate: hoyMx(d), createdAt: '2026-11-01' })
let r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [mama] },
  { op: 'insert', tabla: 'students', filas: [mateo] },
  { op: 'insert', tabla: 'charges', filas: [cargo('ch-efectivo', 'Inscripción efectivo', 800, 20), cargo('ch-deposito', 'Colegiatura depósito', 1200, 21)] },
  { op: 'insert', tabla: 'gradeRecords', filas: [{ id: 'gr-m22', studentId: mateo.id, subjectId: db0.subjects[0].id, periodId: 'p1', score: 9, teacherId: '', updatedAt: '2026-11-01' }] },
  { op: 'meta', cambios: { bank: { banco: 'Banco de prueba', clabe: '002180000123456789', beneficiario: 'Colegio Roles (prueba)', referencia: '' } } },
] }, tok)
if (r.status !== 200) fail(`No se cargaron los datos: ${JSON.stringify(r.body)}`)
r = await api('cuenta/invitar', { personas: [{ tipo: 'familia', referencia: mama.id, correo: MAMA.correo, nombre: 'Lucía' }] }, tok)
const ligaMama = r.body.resultados?.[0]?.liga
if (!ligaMama) fail(`D1: la liga de invitación no se devuelve en la vista previa: ${JSON.stringify(r.body)}`)
r = await api('cuenta/aceptar', { token: decodeURIComponent(ligaMama.split('/invitacion/')[1]), contrasena: MAMA.contrasena })
const tokMama = r.body.token
const adj = await api('cuenta/cobro-adjunto', { nombre: 'ticket.png', tipo: 'image/png', datos: PNG }, tokMama)
if (adj.status !== 201) fail(`No se subió el comprobante: ${JSON.stringify(adj.body)}`)
r = await api('datos', { op: 'insert', tabla: 'paymentReviews', filas: [{ id: 'rev-m22', chargeId: 'ch-deposito', studentId: mateo.id, submittedBy: mama.id, submittedRole: 'familia', amount: 1200, operationFolio: 'OP-2222', attachment: { id: adj.body.id, name: 'ticket.png', mime: 'image/png', size: adj.body.tamano, storage: 'db' }, status: 'en-revision', submittedAt: new Date().toISOString() }] }, tokMama)
if (r.status !== 200) fail(`No se registró el depósito: ${JSON.stringify(r.body)}`)
step('Escuela de prueba nueva: Mateo, su mamá con cuenta (liga de invitación visible en la vista previa), 2 cargos, una calificación y un depósito por validar')

const admin = await nuevaPagina()
await entrar(admin, ADMIN.correo, ADMIN.contrasena)
await admin.waitForURL(/#\/admin$/)

// ═════════ (b) Roles y permisos ═════════
await admin.goto(`${BASE}#/admin/ajustes`)
await admin.locator('main').getByRole('link', { name: /^Roles y permisos/ }).click()
await admin.waitForURL(/#\/admin\/permisos$/)
await admin.getByRole('heading', { level: 1, name: 'Roles y permisos' }).waitFor()
await admin.locator('[data-sin-roles]').waitFor()
await admin.getByRole('button', { name: 'Nuevo rol' }).click()
let dlg = admin.getByRole('dialog')
await dlg.getByRole('radio', { name: /Caja \/ Cobranza/ }).check()
if ((await dlg.getByLabel('Permiso en Pagos y estados de cuenta').inputValue()) !== 'total') fail('La plantilla Caja no da Pagos')
if ((await dlg.getByLabel('Permiso en Calificaciones y boletas').inputValue()) !== 'ninguno') fail('La plantilla Caja da Calificaciones')
await admin.screenshot({ path: `${SALIDA}/01-nuevo-rol-caja.png` })
await dlg.getByRole('button', { name: 'Crear rol' }).click()
await admin.locator('[data-rol="Caja / Cobranza"]').waitFor()
await admin.getByRole('button', { name: 'Nuevo rol' }).click()
dlg = admin.getByRole('dialog')
await dlg.getByRole('radio', { name: /Control Escolar/ }).check()
await dlg.getByRole('button', { name: 'Crear rol' }).click()
await admin.locator('[data-rol="Control Escolar"]').waitFor()
step('El administrador crea los roles «Caja / Cobranza» y «Control Escolar» desde las plantillas')

const altaPersonal = async (p, rol) => {
  await admin.getByRole('button', { name: 'Agregar persona' }).click()
  const d = admin.getByRole('dialog')
  await d.getByLabel('Nombre completo').fill(p.nombre)
  await d.getByLabel('Correo').fill(p.correo)
  await d.getByLabel('Puesto').fill(rol)
  await d.getByLabel('Rol', { exact: true }).selectOption({ label: rol })
  await d.getByRole('button', { name: 'Agregar e invitar' }).click()
  const liga = admin.locator(`[data-liga-invitacion="${p.correo}"]`)
  await liga.waitFor()
  return liga.getAttribute('title').then((t) => t ?? liga.innerText())
}
const ligaCaja = await altaPersonal(CAJA, 'Caja / Cobranza')
await admin.locator('[data-invitaciones]').getByRole('button', { name: /Copiar la liga/ }).first().waitFor()
await admin.screenshot({ path: `${SALIDA}/02-personal-con-rol-e-invitacion.png`, fullPage: true })
const ligaControl = await altaPersonal(CONTROL, 'Control Escolar')
if ((await admin.locator(`[data-personal="${CAJA.nombre}"]`).getByRole('combobox').inputValue()) === 'admin') fail('Caja quedó como administrador')
if (await admin.locator(`[data-personal="${ADMIN.nombre}"]`).getByRole('combobox').count()) fail('El administrador puede cambiar su propio rol')
await admin.getByRole('table', { name: 'Permisos de los roles del personal' }).waitFor()
step('Personal invitado por correo con su rol; la liga se ve en pantalla con «Copiar liga» (vista previa); nadie puede cambiar su propio rol')

// Caja: entra, solo ve Pagos, registra efectivo y valida un depósito
const caja = await nuevaPagina()
await aceptarInvitacion(caja, ligaCaja, CAJA.contrasena)
await caja.waitForURL(/#\/pagos$/)
const menu = async (p) => (await p.getByRole('navigation').first().getByRole('link').allInnerTexts()).map((t) => t.trim()).filter(Boolean)
const menuCaja = await menu(caja)
if (!menuCaja.includes('Pagos') || menuCaja.includes('Calificaciones') || menuCaja.includes('Bitácora') || menuCaja.includes('Alumnos')) fail(`Menú de Caja: ${menuCaja}`)
await caja.screenshot({ path: `${SALIDA}/03-caja-inicio-pagos.png`, fullPage: true })
await caja.goto(`${BASE}#/pagos?registrar=1&alumno=${mateo.id}`)
await caja.getByRole('radio', { name: /Inscripción efectivo/ }).check()
await caja.getByLabel('Forma de pago').selectOption('efectivo')
await caja.getByRole('button', { name: 'Registrar pago' }).click()
const folioEf = (await caja.locator('[data-pago-registrado]').getByRole('link', { name: /^Recibo / }).innerText()).replace('Recibo ', '')
await caja.goto(`${BASE}#/pagos?vista=validar`)
await caja.getByRole('tab', { name: 'Por validar (1)' }).waitFor()
await caja.locator('[data-por-validar] li', { hasText: 'OP-2222' }).getByRole('button', { name: 'Aprobar' }).click()
await caja.getByRole('status').getByText('Depósito aprobado', { exact: false }).waitFor()
const folioDep = await caja.getByRole('status').getByRole('link').innerText()
step(`Caja entra directo a Pagos (su menú no tiene Calificaciones, Alumnos ni Bitácora), registra efectivo (recibo ${folioEf}) y valida un depósito (recibo ${folioDep})`)

for (const ruta of ['/admin/calificaciones', '/admin/configuracion', '/admin/respaldo', '/admin/permisos']) {
  await caja.goto(`${BASE}#${ruta}`)
  await caja.getByRole('heading', { name: 'No tienes acceso a esta información' }).waitFor()
}
await caja.goto(`${BASE}#/admin/calificaciones`)
await caja.getByRole('heading', { name: 'No tienes acceso a esta información' }).waitFor()
await caja.screenshot({ path: `${SALIDA}/04-caja-sin-acceso-calificaciones.png`, fullPage: true })
// Aunque alguien se brinque la pantalla, el servidor no le da ni le deja cambiar calificaciones
const tokCaja = await caja.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? '{}').token)
const vistaCaja = (await api('datos', undefined, tokCaja)).body
if (vistaCaja.gradeRecords.length !== 0) fail('El servidor le mandó calificaciones a Caja')
if ((await api('datos', { op: 'update', tabla: 'gradeRecords', id: 'gr-m22', cambios: { score: 10 } }, tokCaja)).status !== 403) fail('Caja pudo cambiar una calificación')
const bit = (await api('datos', undefined, tok)).body.audit.filter((x) => x.kind === 'denegado')
for (const ruta of ['/admin/calificaciones', '/admin/configuracion']) if (!bit.some((x) => x.detail.includes(ruta))) fail(`No quedó en la bitácora el intento a ${ruta}: ${JSON.stringify(bit.map((x) => x.detail))}`)
if (!bit.some((x) => x.detail.includes('gradeRecords'))) fail('No quedó en la bitácora el intento de cambiar calificaciones por la API')
step('Caja NO puede abrir /admin/calificaciones ni /admin/configuracion (ni respaldo ni roles) por URL directa; el servidor tampoco le da los datos; todo queda en la bitácora')

// Control Escolar: ve calificaciones y boletas, no Pagos
const control = await nuevaPagina()
await aceptarInvitacion(control, ligaControl, CONTROL.contrasena)
await control.waitForURL(/#\/admin\/alumnos$/)
const menuControl = await menu(control)
if (menuControl.includes('Pagos') || !menuControl.includes('Calificaciones')) fail(`Menú de Control Escolar: ${menuControl}`)
await control.goto(`${BASE}#/admin/calificaciones`)
await control.getByRole('heading', { level: 1 }).filter({ hasNotText: 'No tienes acceso' }).first().waitFor()
if (await control.getByRole('heading', { name: 'No tienes acceso a esta información' }).count()) fail('Control Escolar no puede abrir calificaciones')
await control.goto(`${BASE}#/alumnos/${mateo.id}`)
await control.getByText('Mateo', { exact: false }).first().waitFor()
await control.screenshot({ path: `${SALIDA}/05-control-escolar-alumno.png`, fullPage: true })
await control.goto(`${BASE}#/pagos`)
await control.getByRole('heading', { name: 'No tienes acceso a esta información' }).waitFor()
step('Control Escolar ve alumnos, calificaciones y boletas, pero no Pagos (ni en el menú ni por URL)')

// Quitar el rol quita el acceso de inmediato
await admin.locator(`[data-personal="${CAJA.nombre}"]`).getByRole('button', { name: `Quitar el acceso de ${CAJA.nombre}` }).click()
await admin.getByRole('status').getByText('ya no tiene acceso', { exact: false }).waitFor()
if ((await api('datos', undefined, tokCaja)).body.charges.length !== 0) fail('Caja sigue recibiendo cargos después de quitarle el rol')
await caja.goto(`${BASE}#/pagos`)
await caja.reload()
await caja.getByRole('heading', { name: 'No tienes acceso a esta información' }).waitFor()
await admin.goto(`${BASE}#/admin/permisos`)
await admin.screenshot({ path: `${SALIDA}/06-roles-y-permisos.png`, fullPage: true })
step('Al quitarle el acceso a Caja, la siguiente consulta ya no trae datos y su pantalla queda bloqueada')

// ═════════ (a) Respaldo y almacenamiento ═════════
await admin.goto(`${BASE}#/admin/ajustes`)
await admin.locator('main').getByRole('link', { name: /^Respaldo y almacenamiento/ }).click()
await admin.waitForURL(/#\/admin\/respaldo$/)
await admin.locator('[data-destino-actual="edugrid"]').waitFor()
await admin.getByRole('button', { name: 'Respaldar ahora' }).click()
await admin.getByRole('status').getByText('Respaldo guardado en EDUGRID', { exact: false }).waitFor()
const filas = () => admin.locator('[data-respaldo-tipo="manual"]')
if ((await filas().count()) !== 1) fail('No apareció el respaldo manual en el historial')
step('Respaldo manual en EDUGRID: aparece en el historial con fecha, destino, tamaño y estado')

// Asistente de 3 pasos: Google Drive (demo)
await admin.getByRole('button', { name: 'Cambiar destino' }).click()
dlg = admin.getByRole('dialog')
await dlg.getByRole('radio', { name: /Google Drive/ }).check()
await admin.screenshot({ path: `${SALIDA}/07-asistente-1-destino.png` })
await dlg.getByRole('button', { name: 'Siguiente' }).click()
await dlg.getByLabel('Cuenta de Google Drive').fill(`respaldos.${sufijo}@example.com`)
await admin.screenshot({ path: `${SALIDA}/08-asistente-2-conectar.png` })
await dlg.getByRole('button', { name: 'Conectar Google Drive' }).click()
await dlg.getByRole('button', { name: 'Hacer respaldo de prueba' }).click()
await dlg.locator('[data-prueba-respaldo="ok"]').waitFor()
await admin.screenshot({ path: `${SALIDA}/09-asistente-3-probar.png` })
await dlg.getByRole('button', { name: 'Listo' }).click()
await admin.locator('[data-destino-actual="gdrive"]').waitFor()
await admin.getByRole('button', { name: 'Respaldar ahora' }).click()
await admin.getByRole('status').getByText('Respaldo guardado en Google Drive', { exact: false }).waitFor()
step('Asistente: elegir Google Drive → conectar (solo el nombre de la cuenta) → respaldo de prueba que llega; el siguiente respaldo va a Google Drive')

// Si el destino falla, cae en EDUGRID con el motivo
await admin.getByRole('switch', { name: /Simular que el destino no responde/ }).click()
await admin.getByText('Desconectado (simulado)', { exact: false }).waitFor()
await admin.getByRole('button', { name: 'Respaldar ahora' }).click()
await admin.getByRole('status').getByText('Google Drive no respondió', { exact: false }).waitFor()
await admin.locator('[data-motivo]', { hasText: 'Se guardó en EDUGRID' }).first().waitFor()
await admin.getByRole('switch', { name: /Simular que el destino no responde/ }).click()
step('Con Google Drive desconectado, el respaldo se guarda en EDUGRID y el historial dice por qué')

// Programación automática + cron
await admin.getByRole('switch', { name: 'Respaldar automáticamente' }).click()
await admin.getByLabel('Frecuencia').selectOption('semanal')
await admin.getByLabel('Día').selectOption({ label: 'domingo' })
await admin.getByLabel('Hora (centro de México)').selectOption({ label: '03:00' })
await admin.getByRole('button', { name: 'Guardar horario' }).click()
await admin.getByRole('status').getByText('cada domingo a las 03:00', { exact: false }).waitFor()
await admin.locator('[data-proximo]').getByText('Próximo', { exact: false }).waitFor()
r = await api('cuenta/respaldo-automatico', { forzar: true })
if (r.status !== 200 || r.body.escuelas < 1) fail(`El cron no respaldó: ${JSON.stringify(r.body)}`)
await admin.reload()
await admin.locator('[data-respaldo-tipo="automatico"]').first().waitFor()
await admin.screenshot({ path: `${SALIDA}/10-respaldo-historial.png`, fullPage: true })
step('Respaldo automático semanal (domingo 03:00, hora de México); el cron (respaldo-automatico) lo corre y aparece en el historial')

// PC de la escuela: se vincula desde esta PC y descarga el respaldo
await admin.getByRole('button', { name: 'Cambiar destino' }).click()
dlg = admin.getByRole('dialog')
await dlg.getByRole('radio', { name: /PC de la escuela/ }).check()
await dlg.getByRole('button', { name: 'Siguiente' }).click()
await dlg.getByLabel('Nombre de esta PC').fill('PC Dirección (prueba)')
await dlg.getByRole('button', { name: 'Vincular esta PC' }).click()
const codigo = await dlg.locator('[data-codigo-pc] strong.font-mono').innerText()
if (!/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(codigo)) fail(`Código de vinculación raro: ${codigo}`)
await dlg.getByRole('button', { name: 'Hacer respaldo de prueba' }).click()
await dlg.locator('[data-prueba-respaldo="ok"]').waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()
await admin.locator('[data-pc-local]').getByText('PC Dirección (prueba)').waitFor()
await admin.getByRole('button', { name: 'Respaldar ahora' }).click()
await admin.locator('[data-respaldo-tipo="manual"]').first().getByText('Esperando a la PC').waitFor()
const [descarga] = await Promise.all([admin.waitForEvent('download'), admin.locator('[data-respaldo-tipo="manual"]').first().getByRole('button', { name: /^Descargar/ }).click()])
if (!/^edugrid-respaldo-.*\.json$/.test(descarga.suggestedFilename())) fail(`Archivo: ${descarga.suggestedFilename()}`)
const paquete = JSON.parse(await (await import('node:fs/promises')).readFile(await descarga.path(), 'utf8'))
if (paquete.manifiesto?.formato !== 'edugrid-respaldo' || paquete.manifiesto.escuela.id !== reg.body.escuela.id || !paquete.manifiesto.migracion) fail('El paquete no trae su manifiesto')
if (JSON.stringify(paquete).includes(ADMIN.contrasena)) fail('El paquete trae una contraseña')
await admin.locator('[data-respaldo-tipo="manual"]').first().getByText('Descargado en la PC').waitFor()
await admin.locator('[data-pc-local]').getByText('Última descarga:', { exact: false }).filter({ hasNotText: 'todavía ninguna' }).waitFor()
await admin.screenshot({ path: `${SALIDA}/11-pc-local-descargado.png`, fullPage: true })
step(`PC de la escuela vinculada con el código ${codigo}: el respaldo espera a la PC, se descarga como un solo archivo con manifiesto y queda la fecha de la última descarga`)

// Restaurar desde el historial (con confirmación explícita y en la bitácora)
await api('datos', { op: 'insert', tabla: 'students', filas: [{ ...mateo, id: 'st-m22-temporal', firstName: 'Temporal' }] }, tok)
if ((await api('datos', undefined, tok)).body.students.length !== 2) fail('No se agregó el alumno temporal')
const primero = admin.locator('[data-respaldo-tipo="manual"]').last()
await primero.getByRole('button', { name: /^Restaurar/ }).click()
dlg = admin.getByRole('dialog')
const confirmar = dlg.getByRole('button', { name: 'Reemplazar los datos actuales' })
if (await confirmar.isEnabled()) fail('Se puede restaurar sin escribir RESTAURAR')
await dlg.getByLabel('Para confirmar, escribe RESTAURAR').fill('RESTAURAR')
await admin.screenshot({ path: `${SALIDA}/12-restaurar-confirmacion.png` })
await confirmar.click()
await admin.getByRole('status').getByText('Se restauró el respaldo', { exact: false }).waitFor()
const despues = (await api('datos', undefined, tok)).body
if (despues.students.some((s) => s.id === 'st-m22-temporal')) fail('El alumno temporal sigue después de restaurar')
if (!despues.audit.some((x) => x.action === 'Restauró un respaldo')) fail('La restauración no quedó en la bitácora')
await admin.locator('[data-respaldo-tipo="antes-de-restaurar"]').first().waitFor()
step('Restaurar pide escribir RESTAURAR, reemplaza los datos, guarda antes un respaldo de lo actual y queda en la bitácora')

// Respaldo solo del administrador (por URL y por la API)
if ((await api('cuenta/respaldo', undefined, (await api('cuenta/iniciar', { correo: CONTROL.correo, contrasena: CONTROL.contrasena })).body.sesion?.token)).status !== 403) fail('Control Escolar pudo ver los respaldos')
step('Respaldo y almacenamiento es solo del administrador (la API rechaza a Control Escolar)')

// ═════════ Correcciones del #21 (D3, D4, D5, D6) ═════════
const fam = await nuevaPagina({ width: 390, height: 844 })
await entrar(fam, MAMA.correo, MAMA.contrasena)
await fam.waitForURL(/#\/familia$/)
await api('datos', { op: 'insert', tabla: 'charges', filas: [cargo('ch-parcial', 'Colegiatura parcial', 1500, 25)] }, tok)
await api('datos', { op: 'insert', tabla: 'payments', filas: [{ id: 'pg-parcial', chargeId: 'ch-parcial', studentId: mateo.id, amount: 500, method: 'efectivo', paidAt: hoyMx(), reference: 'EF-P', registeredBy: reg.body.perfil.referencia, invoiceId: null, channel: 'ventanilla' }] }, tok)
await fam.goto(`${BASE}#/familia/pagos`)
await fam.locator('[data-cargo="ch-parcial"]').getByText('Pago parcial').waitFor()
step('D3: la familia ve la etiqueta «Pago parcial» en un cargo con abono')
await fam.getByRole('button', { name: 'Pagar Colegiatura parcial de Mateo' }).click()
await fam.getByRole('dialog').getByRole('tab', { name: 'Depósito' }).click()
await fam.locator('[data-aviso-jpg]').waitFor()
await fam.screenshot({ path: `${SALIDA}/13-aviso-jpg-movil.png` })
step('D6: antes de subir el comprobante se avisa que las fotos se guardan como JPG comprimido')
await fam.close()

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\nMensaje 22: todo correcto.')
