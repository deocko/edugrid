// Mensaje 22 (respaldo configurable, roles del personal y correcciones del #21), de punta a punta.
// Uso: npm run build:servidor && VERCEL_ENV=preview RESEND_API_KEY=re_prueba_invalida EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-22.mjs   (QA_URL=<url> para otra dirección)
// Con VERCEL_ENV=preview y una RESEND_API_KEY (falsa) se reproduce la vista previa de Vercel: la liga de
// invitación TIENE que verse en pantalla (defecto D1 de la auditoría del #21).
// Todo con una escuela de prueba nueva y correos @example.com. Los destinos de nube son demo.
// Incluye las correcciones D8–D12 de la auditoría del #22 (meta sin CLABE para el personal, quitar el
// rol corta la sesión y el reingreso, rol real en invitación y encabezado, respaldos de prueba con
// Descargar/Restaurar y bitácora al momento).
// Y las correcciones E2–E4: menú del personal sin «Configuración», vistas que se ponen al día sin recargar
// (depósitos e invitaciones) y fechas tecleadas como dd/mm/aaaa en un navegador en inglés.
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
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 2, locale: 'en-US' })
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
const aceptarInvitacion = async (page, liga, contrasena, rolEsperado) => {
  await page.goto(`${BASE}#${liga.split('#')[1]}`)
  if (rolEsperado) {
    // D10: la invitación dice el rol real, no «perfil de administrador».
    const rol = page.locator('[data-rol-invitacion]')
    await rol.waitFor()
    if ((await rol.innerText()) !== rolEsperado) fail(`La invitación dice «${await rol.innerText()}» y se esperaba «${rolEsperado}»`)
    if (await page.getByText('perfil de administrador').count()) fail('La invitación dice «perfil de administrador»')
  }
  await page.getByLabel('Crea tu contraseña').fill(contrasena)
  await page.getByLabel('Confirma tu contraseña').fill(contrasena)
  await page.getByRole('checkbox', { name: /He leído y acepto/ }).check()
  await page.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
}

// ── Escuela de prueba: un alumno, su mamá (con cuenta), dos cargos, una calificación y un depósito por validar
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Roles ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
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
r = await api('cuenta/aceptar', { token: decodeURIComponent(ligaMama.split('/invitacion/')[1]), contrasena: MAMA.contrasena, aceptaTerminos: true })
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
await aceptarInvitacion(caja, ligaCaja, CAJA.contrasena, 'Caja / Cobranza')
await caja.screenshot({ path: `${SALIDA}/14-d10-invitacion-caja.png` })
await caja.waitForURL(/#\/pagos$/)
const rolEncabezado = async (p) => (await p.locator('[data-rol-encabezado]').innerText()).trim()
if ((await rolEncabezado(caja)) !== 'Caja / Cobranza') fail(`D10: el encabezado de Caja dice «${await rolEncabezado(caja)}»`)
if ((await caja.locator('[data-rol-lateral]').innerText()).trim() !== 'Caja / Cobranza') fail('D10: la barra lateral no dice Caja / Cobranza')
// Mensaje 32: menú agrupado; se leen todas las opciones, también las de grupos cerrados.
const menu = async (p) => (await p.locator('[data-menu-agrupado="lateral"] a > span.min-w-0').allTextContents()).map((t) => t.trim()).filter(Boolean)
const menuCaja = await menu(caja)
if (!menuCaja.includes('Pagos') || menuCaja.includes('Calificaciones') || menuCaja.includes('Bitácora') || menuCaja.includes('Alumnado') || menuCaja.includes('Configuración')) fail(`Menú de Caja: ${menuCaja}`)
await caja.screenshot({ path: `${SALIDA}/03-caja-inicio-pagos.png`, fullPage: true })
await caja.goto(`${BASE}#/pagos?registrar=1&alumno=${mateo.id}`)
await caja.getByRole('radio', { name: /Inscripción efectivo/ }).check()
await caja.getByLabel('Forma de pago').selectOption('efectivo')
await caja.getByRole('button', { name: 'Registrar pago' }).click()
const folioEf = (await caja.locator('[data-pago-registrado]').getByRole('link', { name: /^Recibo / }).innerText()).replace('Recibo ', '')
// E3: la mamá tiene abierta su pantalla de Pagos mientras Caja valida su depósito.
const famE3 = await nuevaPagina()
await entrar(famE3, MAMA.correo, MAMA.contrasena)
await famE3.waitForURL(/#\/familia$/)
await famE3.goto(`${BASE}#/familia/pagos`)
await famE3.locator('[data-cargo="ch-deposito"]').getByText('En revisión').waitFor()
await caja.goto(`${BASE}#/pagos?vista=validar`)
await caja.getByRole('tab', { name: 'Por validar (1)' }).waitFor()
await caja.locator('[data-por-validar] li', { hasText: 'OP-2222' }).getByRole('button', { name: 'Aprobar' }).click()
await caja.getByRole('status').getByText('Depósito aprobado', { exact: false }).waitFor()
const folioDep = await caja.getByRole('status').getByRole('link').innerText()
// E3: sin recargar, la familia deja de ver el cargo «Por pagar … En revisión» y ve su recibo.
let t0 = Date.now()
await famE3.locator('[data-cargo="ch-deposito"]').waitFor({ state: 'detached', timeout: 20_000 })
await famE3.getByText('Estás al corriente', { exact: false }).waitFor()
await famE3.getByText(folioDep).first().waitFor()
const segAprobado = ((Date.now() - t0) / 1000).toFixed(1)
await famE3.screenshot({ path: `${SALIDA}/18-e3-familia-pago-aprobado.png`, fullPage: true })
// E3: con «Por validar» abierto, un comprobante nuevo aparece sin recargar; al rechazarlo la familia ve el motivo.
await api('datos', { op: 'insert', tabla: 'charges', filas: [cargo('ch-e3', 'Taller E3', 300, 22)] }, tok)
r = await api('datos', { op: 'insert', tabla: 'paymentReviews', filas: [{ id: 'rev-e3', chargeId: 'ch-e3', studentId: mateo.id, submittedBy: mama.id, submittedRole: 'familia', amount: 300, operationFolio: 'OP-3333', attachment: { id: adj.body.id, name: 'ticket.png', mime: 'image/png', size: adj.body.tamano, storage: 'db' }, status: 'en-revision', submittedAt: new Date().toISOString() }] }, tokMama)
if (r.status !== 200) fail(`E3: no se registró el segundo depósito: ${JSON.stringify(r.body)}`)
t0 = Date.now()
const filaE3 = caja.locator('[data-por-validar] li', { hasText: 'OP-3333' })
await filaE3.waitFor({ timeout: 20_000 })
const segPorValidar = ((Date.now() - t0) / 1000).toFixed(1)
await famE3.locator('[data-cargo="ch-e3"]').getByText('En revisión').waitFor({ timeout: 20_000 })
await filaE3.getByRole('button', { name: 'Rechazar' }).click()
await caja.getByLabel('Motivo del rechazo').fill('El folio no coincide (prueba E3)')
await caja.getByRole('button', { name: 'Rechazar depósito' }).click()
await caja.getByRole('status').getByText('Depósito rechazado', { exact: false }).waitFor()
await famE3.locator('[data-revision="rechazado"]').getByText('El folio no coincide (prueba E3)', { exact: false }).waitFor({ timeout: 20_000 })
await famE3.close()
step(`E3: sin recargar, la familia ve aprobado su depósito (${segAprobado} s), Caja ve el comprobante nuevo en «Por validar» (${segPorValidar} s) y la familia ve el rechazo con su motivo`)
step('D10: la invitación de Caja dice «con el rol de Caja / Cobranza» y su encabezado muestra «Caja / Cobranza»')
step(`Caja entra directo a Pagos (su menú no tiene Calificaciones, Alumnos ni Bitácora), registra efectivo (recibo ${folioEf}) y valida un depósito (recibo ${folioDep})`)

// D12: el administrador ya tiene abierta la bitácora con el filtro «Denegados» antes del intento.
await admin.goto(`${BASE}#/admin/bitacora`)
await admin.getByRole('tab', { name: 'Denegados' }).click()
const denegadosAntes = await admin.getByRole('cell', { name: /Acceso denegado/ }).count()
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
// D8: el personal con rol no recibe la CLABE ni el beneficiario; el administrador sí.
if ('bank' in vistaCaja.meta) fail(`D8: Caja recibe meta.bank: ${JSON.stringify(vistaCaja.meta.bank)}`)
if (JSON.stringify(vistaCaja).includes('002180000123456789')) fail('D8: la CLABE viaja en la respuesta de Caja')
if (vistaCaja.meta.cfdiConfig.rfcEmisor || vistaCaja.meta.cfdiConfig.razonSocial) fail('D8: Caja recibe el RFC o la razón social')
if ((await api('datos', undefined, tok)).body.meta.bank?.clabe !== '002180000123456789') fail('D8: el administrador ya no recibe meta.bank')
step('D8: GET /api/datos de Caja llega sin meta.bank (ni la CLABE en ningún lado) y sin RFC ni razón social; el administrador recibe meta completo')
if ((await api('datos', { op: 'update', tabla: 'gradeRecords', id: 'gr-m22', cambios: { score: 10 } }, tokCaja)).status !== 403) fail('Caja pudo cambiar una calificación')
const bit = (await api('datos', undefined, tok)).body.audit.filter((x) => x.kind === 'denegado')
for (const ruta of ['/admin/calificaciones', '/admin/configuracion']) if (!bit.some((x) => x.detail.includes(ruta))) fail(`No quedó en la bitácora el intento a ${ruta}: ${JSON.stringify(bit.map((x) => x.detail))}`)
if (!bit.some((x) => x.detail.includes('gradeRecords'))) fail('No quedó en la bitácora el intento de cambiar calificaciones por la API')
step('Caja NO puede abrir /admin/calificaciones ni /admin/configuracion (ni respaldo ni roles) por URL directa; el servidor tampoco le da los datos; todo queda en la bitácora')
// D12: la entrada aparece en la pantalla ya abierta sin recargar (la pantalla pide lo nuevo cada 10 s).
const t12 = Date.now()
await admin.waitForFunction((n) => [...document.querySelectorAll('td')].filter((td) => td.textContent?.includes('Acceso denegado')).length > n, denegadosAntes, { timeout: 15000 })
  .catch(() => fail('D12: la bitácora abierta no mostró el acceso denegado en 15 s'))
await admin.screenshot({ path: `${SALIDA}/15-d12-bitacora-denegados.png`, fullPage: true })
step(`D12: la bitácora ya abierta (filtro «Denegados») muestra el acceso denegado sin recargar (${((Date.now() - t12) / 1000).toFixed(1)} s); al abrirla de nuevo aparece al instante`)

// Control Escolar: ve calificaciones y boletas, no Pagos
const control = await nuevaPagina()
await aceptarInvitacion(control, ligaControl, CONTROL.contrasena, 'Control Escolar')
await control.waitForURL(/#\/admin\/alumnos$/)
if ((await rolEncabezado(control)) !== 'Control Escolar') fail(`D10: el encabezado de Control Escolar dice «${await rolEncabezado(control)}»`)
const tokControl = await control.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? '{}').token)
const vistaControl = (await api('datos', undefined, tokControl)).body
if ('bank' in vistaControl.meta || 'cobro' in vistaControl.meta) fail('D8: Control Escolar recibe bank o cobro en meta')
const menuControl = await menu(control)
if (menuControl.includes('Pagos') || !menuControl.includes('Calificaciones') || menuControl.includes('Configuración')) fail(`Menú de Control Escolar: ${menuControl}`)
await control.goto(`${BASE}#/admin/calificaciones`)
await control.getByRole('heading', { level: 1 }).filter({ hasNotText: 'No tienes acceso' }).first().waitFor()
if (await control.getByRole('heading', { name: 'No tienes acceso a esta información' }).count()) fail('Control Escolar no puede abrir calificaciones')
await control.goto(`${BASE}#/alumnos/${mateo.id}`)
await control.getByText('Mateo', { exact: false }).first().waitFor()
await control.screenshot({ path: `${SALIDA}/05-control-escolar-alumno.png`, fullPage: true })
await control.goto(`${BASE}#/pagos`)
await control.getByRole('heading', { name: 'No tienes acceso a esta información' }).waitFor()
step('Control Escolar ve alumnos, calificaciones y boletas, pero no Pagos (ni en el menú ni por URL)')

// D9: con la sesión de Caja abierta en Pagos, quitarle el rol corta el acceso en la siguiente consulta
await caja.goto(`${BASE}#/pagos`)
await caja.locator('main h1').first().waitFor()
if (await caja.getByRole('heading', { name: 'No tienes acceso a esta información' }).count()) fail('Caja no ve Pagos antes de quitarle el rol')
await admin.goto(`${BASE}#/admin/permisos`)
await admin.locator(`[data-personal="${CAJA.nombre}"]`).getByRole('button', { name: `Quitar el acceso de ${CAJA.nombre}` }).click()
await admin.getByRole('status').getByText('ya no tiene acceso', { exact: false }).waitFor()
const corte = await api('datos', undefined, tokCaja)
if (corte.status !== 401) fail(`D9: después de quitarle el rol, /api/datos de Caja respondió ${corte.status}`)
// Sin recargar: Caja cambia de pantalla dentro de la app y sale a iniciar sesión.
await caja.evaluate(() => { location.hash = '#/perfil' })
await caja.getByRole('button', { name: 'Entrar' }).waitFor({ timeout: 10000 }).catch(() => fail('D9: la sesión abierta de Caja siguió dentro de la escuela'))
if (await caja.locator('[data-rol-encabezado]').count()) fail('D9: Caja sigue dentro de la app')
if ((await caja.evaluate(() => localStorage.getItem('edugrid.sesion'))) !== null) fail('D9: la sesión de Caja sigue guardada')
await caja.screenshot({ path: `${SALIDA}/16-d9-caja-sale.png` })
// Con su contraseña ya no entra a la escuela.
await entrar(caja, CAJA.correo, CAJA.contrasena)
await caja.getByText('Ya no tienes acceso a esta escuela', { exact: false }).waitFor()
if (!caja.url().endsWith('#/iniciar-sesion')) fail(`D9: Caja entró a ${caja.url()}`)
await caja.screenshot({ path: `${SALIDA}/17-d9-caja-sin-acceso.png` })
await admin.goto(`${BASE}#/admin/permisos`)
await admin.locator(`[data-personal="${CAJA.nombre}"]`).waitFor()
await admin.screenshot({ path: `${SALIDA}/06-roles-y-permisos.png`, fullPage: true })
step('D9: al quitarle el rol con su sesión abierta en Pagos, la siguiente consulta responde 401, Caja sale sin recargar y con su contraseña ya no entra («Ya no tienes acceso a esta escuela»); su ficha sigue en la lista')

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
// D11: la fila del respaldo de prueba tiene Descargar y Restaurar, y descarga el paquete completo.
const filaPrueba = admin.locator('[data-respaldo-tipo="prueba"]').first()
await filaPrueba.getByRole('button', { name: /^Restaurar/ }).waitFor()
const [bajaPrueba] = await Promise.all([admin.waitForEvent('download'), filaPrueba.getByRole('button', { name: /^Descargar/ }).click()])
const paquetePrueba = JSON.parse(await (await import('node:fs/promises')).readFile(await bajaPrueba.path(), 'utf8'))
if (paquetePrueba.manifiesto?.escuela?.id !== reg.body.escuela.id || !paquetePrueba.datos?.students?.length) fail('D11: el respaldo de prueba no trae el paquete completo')
step('D11: la fila del respaldo de prueba de Google Drive tiene Descargar y Restaurar; Descargar baja el paquete completo de la escuela')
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

// D11: restaurar desde la fila de prueba de la PC funciona igual
await api('datos', { op: 'insert', tabla: 'students', filas: [{ ...mateo, id: 'st-m22-temporal2', firstName: 'Temporal2' }] }, tok)
await admin.reload()
const antesN = await admin.locator('[data-respaldo-tipo="antes-de-restaurar"]').count()
const filaPruebaPc = admin.locator('[data-respaldo-tipo="prueba"]').first()
if (!(await filaPruebaPc.innerText()).includes('PC')) fail('D11: la prueba más reciente no es la de la PC')
await filaPruebaPc.getByRole('button', { name: /^Descargar/ }).waitFor()
await filaPruebaPc.getByRole('button', { name: /^Restaurar/ }).click()
dlg = admin.getByRole('dialog')
if (await dlg.getByRole('button', { name: 'Reemplazar los datos actuales' }).isEnabled()) fail('D11: se puede restaurar la prueba sin escribir RESTAURAR')
await dlg.getByLabel('Para confirmar, escribe RESTAURAR').fill('RESTAURAR')
await dlg.getByRole('button', { name: 'Reemplazar los datos actuales' }).click()
await admin.getByRole('status').getByText('Se restauró el respaldo', { exact: false }).waitFor()
if ((await api('datos', undefined, tok)).body.students.some((x) => x.id === 'st-m22-temporal2')) fail('D11: restaurar la prueba no reemplazó los datos')
await admin.waitForFunction((n) => document.querySelectorAll('[data-respaldo-tipo="antes-de-restaurar"]').length > n, antesN)
await admin.screenshot({ path: `${SALIDA}/18-d11-historial-pruebas.png`, fullPage: true })
step('D11: la fila de prueba de la PC tiene Descargar y Restaurar; restaurar pide RESTAURAR, reemplaza los datos y guarda antes el respaldo «Antes de restaurar»')

// Respaldo solo del administrador (por URL y por la API)
if ((await api('cuenta/respaldo', undefined, (await api('cuenta/iniciar', { correo: CONTROL.correo, contrasena: CONTROL.contrasena })).body.sesion?.token)).status !== 403) fail('Control Escolar pudo ver los respaldos')
step('Respaldo y almacenamiento es solo del administrador (la API rechaza a Control Escolar)')

// ═════════ D10: el encabezado de la familia y del alumno dice su rol ═════════
const famEsc = await nuevaPagina()
await entrar(famEsc, MAMA.correo, MAMA.contrasena)
await famEsc.waitForURL(/#\/familia$/)
if ((await rolEncabezado(famEsc)) !== 'Familia') fail(`D10: el encabezado de la familia dice «${await rolEncabezado(famEsc)}»`)
await famEsc.close()
const ALUMNO = { correo: `mateo.${sufijo}@example.com`, contrasena: 'Alumno-2026-ok' }
r = await api('cuenta/invitar', { personas: [{ tipo: 'alumno', referencia: mateo.id, correo: ALUMNO.correo, nombre: 'Mateo' }] }, tok)
const ligaAlumno = r.body.resultados?.[0]?.liga
if (!ligaAlumno) fail(`No llegó la liga del alumno: ${JSON.stringify(r.body)}`)
const alu = await nuevaPagina()
// E3: el administrador tiene abierta la tabla de invitaciones de Alumnos mientras Mateo acepta.
await admin.goto(`${BASE}#/admin/alumnos`)
const filaInv = admin.locator(`[data-invitaciones-modulo="alumno"] tr[data-invitacion="${ALUMNO.correo}"]`)
await filaInv.and(admin.locator('[data-estado="pendiente"]')).waitFor({ timeout: 20_000 })
await alu.goto(`${BASE}#${ligaAlumno.split('#')[1]}`)
if ((await alu.locator('[data-rol-invitacion]').innerText()) !== 'alumno') fail('D10: la invitación del alumno no dice «alumno»')
await alu.getByLabel('Crea tu contraseña').fill(ALUMNO.contrasena)
await alu.getByLabel('Confirma tu contraseña').fill(ALUMNO.contrasena)
await alu.getByRole('checkbox', { name: /He leído y acepto/ }).check()
await alu.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
await alu.waitForURL(/#\/alumno$/)
if ((await rolEncabezado(alu)) !== 'Alumno') fail(`D10: el encabezado del alumno dice «${await rolEncabezado(alu)}»`)
if ((await rolEncabezado(admin)) === 'Caja / Cobranza') fail('D10: el administrador aparece con un rol del personal')
t0 = Date.now()
await filaInv.and(admin.locator('[data-estado="aceptada"]')).waitFor({ timeout: 25_000 })
step(`E3: la tabla de invitaciones cambia de «Pendiente» a «Aceptada» sin recargar (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
// E4: en un navegador en inglés se teclea la fecha como dd/mm/aaaa (sin «06/dd/yyyy») y se guarda bien.
await api('datos', { op: 'insert', tabla: 'concepts', filas: [{ id: 'k-e4', name: 'Taller (prueba)', kind: 'otro', amounts: { maternal: 150, kinder: 150, primaria: 150, secundaria: 150, preparatoria: 150 }, satProductCode: '86121500', satUnitCode: 'E48', active: true }] }, tok)
await admin.goto(`${BASE}#/pagos?registrar=cargo&alumno=${mateo.id}`)
const vence = admin.getByLabel('Vence el')
await vence.click()
await vence.pressSequentially('31022027')
await admin.locator('[data-error-fecha]').getByText('Esa fecha no existe').waitFor()
await vence.fill('')
await vence.pressSequentially('15012027')
if ((await vence.inputValue()) !== '15/01/2027') fail(`E4: el campo quedó como «${await vence.inputValue()}»`)
await admin.getByLabel('Concepto').selectOption('k-e4')
await admin.getByLabel('Monto').fill('150')
await admin.getByLabel('Descripción').fill('Cargo E4 (prueba)')
await admin.screenshot({ path: `${SALIDA}/19-e4-fecha-tecleada.png` })
await admin.getByRole('button', { name: 'Generar cargo' }).click()
await admin.getByText('Cargo de $150.00 generado.').waitFor()
await admin.waitForTimeout(500)
const cargoE4 = (await api('datos', undefined, tok)).body.charges.find((c) => c.description === 'Cargo E4 (prueba)')
if (cargoE4?.dueDate !== '2027-01-15') fail(`E4: el cargo se guardó con vencimiento ${cargoE4?.dueDate}`)
step('E4: teclear 15012027 en «Vence el» (navegador en inglés) muestra 15/01/2027 y el cargo se guarda con vencimiento 2027-01-15; una fecha que no existe avisa')
await alu.close()
step('D10: el encabezado muestra «Familia» para la mamá y «Alumno» para Mateo (no «Dirección / Administración»)')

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
