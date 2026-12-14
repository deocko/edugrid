/**
 * Prueba de los roles del personal y del respaldo (Mensaje 22) con Postgres en memoria (PGlite):
 * el servidor filtra cada consulta y rechaza cada cambio fuera del rol (y lo anota en la bitácora),
 * el administrador nunca se quita su propio rol y un rol de una escuela no sirve en otra. Respaldo:
 * destinos demo, paquete de una sola escuela, caída a EDUGRID, restaurar, PC vinculada y cron.
 * Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { MIGRACIONES } from '../api/_lib/esquema'
import type { Database, Guardian, Payment, StaffRole, Student } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import { PLANTILLAS } from '../src/lib/roles'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const reloj = Date.parse('2026-12-01T16:00:00Z')
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables: { EDUGRID_DEMO_ESCRITURA: 'si' }, ahora: () => new Date(reloj) }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ ${++pasos}. ${m}`)

const cuenta = async (accion: string, cuerpo?: unknown, token?: string, query = '') => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const datos = async (token?: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta('registro', { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Roles-2026-ok' } })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body as unknown as SesionPublica
}
/** Invita a una persona del personal, acepta la invitación y devuelve su sesión. */
const altaConRol = async (admin: SesionPublica, nombre: string, correo: string, roleId: string) => {
  let r = await cuenta('rol-personal', { nombre, correo, puesto: 'Personal', roleId }, admin.token)
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const staffId = (r.body.staff as { id: string }).id
  r = await cuenta('invitar', { personas: [{ tipo: 'administrador', referencia: staffId, correo, nombre }] }, admin.token)
  const inv = (r.body.resultados as ResultadoInvitacion[])[0]!
  assert.match(inv.liga ?? '', /#\/invitacion\//, JSON.stringify(inv))
  // D10: la invitación dice el rol real, no «administrador».
  const ver = await cuenta('invitacion', undefined, undefined, `?token=${encodeURIComponent(decodeURIComponent(inv.liga!.split('/invitacion/')[1]!))}`)
  assert.equal(ver.body.rol, roleId === 'admin' ? undefined : (await datos(admin.token)).body.staffRoles.find((x) => x.id === roleId)?.nombre)
  r = await cuenta('aceptar', { token: decodeURIComponent(inv.liga!.split('/invitacion/')[1]!), contrasena: 'Personal-2026', aceptaTerminos: true })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return { sesion: r.body as unknown as SesionPublica, staffId }
}

// Escuela A con un alumno, su mamá, un cargo y calificaciones
const a = await registrar('Colegio Roles DEMO', 'dir@roles.example.com')
const db0 = (await datos(a.token)).body
const mama: Guardian = { id: 'gu-r', firstName: 'Rosa', lastName: 'Prueba', relation: 'Madre', email: 'rosa@example.com', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }
const alumno: Student = { id: 'al-r', firstName: 'Iker', lastName: 'Prueba', birthDate: '2015-01-01', curp: '', groupId: db0.groups[0]!.id, guardianIds: [mama.id], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-11-01', qrCode: 'q' }
const caja: StaffRole = { id: 'rol-caja', nombre: 'Caja', plantilla: 'caja', permisos: PLANTILLAS.caja.permisos, createdAt: '2026-12-01' }
const control: StaffRole = { id: 'rol-control', nombre: 'Control Escolar', plantilla: 'control', permisos: PLANTILLAS.control.permisos, createdAt: '2026-12-01' }
let r = await datos(a.token, { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [mama] },
  { op: 'insert', tabla: 'students', filas: [alumno] },
  { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-r', studentId: alumno.id, conceptId: 'k', description: 'Colegiatura', amount: 1500, dueDate: '2026-12-10', createdAt: '2026-11-01' }] },
  { op: 'insert', tabla: 'gradeRecords', filas: [{ id: 'gr-r', studentId: alumno.id, subjectId: 's', periodId: 'p1', score: 9, teacherId: 't', updatedAt: '2026-11-01' }] },
  { op: 'insert', tabla: 'staffRoles', filas: [caja, control] },
  // D8: datos del administrador que viajan en meta (falsos).
  { op: 'meta', cambios: {
    bank: { banco: 'Banco Prueba', clabe: '002180000123456789', beneficiario: 'Colegio Roles SC', referencia: 'matrícula' },
    cobro: { metodos: { tarjeta: true, spei: true, oxxo: false, efectivo: true, deposito: true }, alumnosPagan: false },
    cfdiConfig: { ...db0.meta.cfdiConfig, rfcEmisor: 'XAXX010101000', razonSocial: 'COLEGIO ROLES SC', regimenFiscal: '603', codigoPostal: '01000' },
  } },
] })
assert.equal(r.status, 200, JSON.stringify(r.body))
ok('el administrador crea los roles Caja y Control Escolar desde las plantillas')

// 1. Sin asignación, el administrador sigue con todo (la escuela que solo tiene al admin no cambia)
const sesA = (await cuenta('sesion', undefined, a.token)).body as unknown as SesionPublica
assert.equal(sesA.rol, null)
assert.equal((await datos(a.token)).body.gradeRecords.length, 1)
ok('sin roles asignados, el administrador ve todo como antes')

// 2. Persona de Caja: entra, solo recibe lo de Pagos y puede registrar un pago
const { sesion: cajera, staffId: idCajera } = await altaConRol(a, 'Carla Caja', 'carla.caja@example.com', caja.id)
assert.equal(cajera.rol?.nombre, 'Caja')
assert.equal(cajera.perfil?.tipo, 'administrador')
let vista = (await datos(cajera.token)).body
assert.equal(vista.charges.length, 1)
assert.equal(vista.students.length, 1, 'los nombres de alumnos llegan para mostrar los cobros')
assert.equal(vista.gradeRecords.length, 0, 'Caja no recibe calificaciones')
assert.equal(vista.audit.length, 0, 'Caja no recibe la bitácora')
// D8: la configuración llega sin datos bancarios; el cobro sí (Caja tiene Pagos); lo fiscal sin RFC ni razón social.
assert.equal('bank' in vista.meta, false, 'Caja no recibe la CLABE ni el beneficiario')
assert.equal(vista.meta.cobro?.metodos.oxxo, false, 'Caja sí recibe la configuración de cobro')
assert.deepEqual([vista.meta.cfdiConfig.rfcEmisor, vista.meta.cfdiConfig.razonSocial, vista.meta.cfdiConfig.regimenFiscal, vista.meta.cfdiConfig.codigoPostal], ['', '', '', '01000'])
assert.equal(vista.meta.school.name, 'Colegio Roles DEMO')
const metaAdmin = (await datos(a.token)).body.meta
assert.equal(metaAdmin.bank?.clabe, '002180000123456789', 'el administrador sigue viendo meta completo')
assert.equal(metaAdmin.cfdiConfig.rfcEmisor, 'XAXX010101000')
assert.equal(metaAdmin.cobro?.metodos.oxxo, false)
const pago: Payment = { id: 'pg-r', chargeId: 'ch-r', studentId: alumno.id, amount: 1500, method: 'efectivo', paidAt: '2026-12-01', reference: 'EF-1', registeredBy: idCajera, invoiceId: null, channel: 'ventanilla' }
r = await datos(cajera.token, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'payments', filas: [pago] }, { op: 'insert', tabla: 'audit', filas: [{ id: 'lg-caja', at: '2026-12-01T16:00:00Z', actorKey: `admin:${idCajera}`, actorName: 'Carla Caja', role: 'admin', action: 'Registró pago', detail: 'x', kind: 'cambio' }] }] })
assert.equal(r.status, 200, JSON.stringify(r.body))
r = await cuenta('cobro-recibo', { pagoId: pago.id }, cajera.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
ok('Caja recibe solo lo de su área (meta sin CLABE ni RFC), registra un pago en efectivo y emite su recibo; el administrador ve meta completo')

// 3. Caja no cambia calificaciones ni configuración: 403 y queda en la bitácora (escrito por el servidor)
r = await datos(cajera.token, { op: 'update', tabla: 'gradeRecords', id: 'gr-r', cambios: { score: 10 } })
assert.equal(r.status, 403)
r = await datos(cajera.token, { op: 'meta', cambios: { school: { ...db0.meta.school, name: 'Hackeado' } } })
assert.equal(r.status, 403)
r = await datos(cajera.token, { op: 'meta', cambios: { bank: { banco: 'X', clabe: '002180000123456789', beneficiario: 'X', referencia: '' } } })
assert.equal(r.status, 403)
r = await cuenta('invitar', { personas: [{ tipo: 'familia', referencia: mama.id, correo: mama.email, nombre: 'Rosa' }] }, cajera.token)
assert.equal(r.status, 403)
r = await cuenta('rol-asignar', { staffId: idCajera, roleId: 'admin' }, cajera.token)
assert.equal(r.status, 403, 'nadie con rol se da más permisos')
const bit = (await datos(a.token)).body.audit.filter((x) => x.kind === 'denegado')
assert.ok(bit.length >= 5, `bitácora: ${bit.length}`)
assert.ok(bit.some((x) => x.detail.includes('gradeRecords') && x.detail.includes('Caja')))
assert.equal((await datos(a.token)).body.gradeRecords[0]?.score, 9)
ok('Caja no puede cambiar calificaciones, configuración, datos bancarios, invitar ni darse roles: 403 y en la bitácora')

// 4. Control Escolar ve calificaciones y alumnos, no Pagos
const { sesion: control1 } = await altaConRol(a, 'Cecilia Control', 'cecilia.control@example.com', control.id)
vista = (await datos(control1.token)).body
assert.equal(vista.gradeRecords.length, 1)
assert.equal(vista.charges.length, 0)
assert.equal(vista.payments.length, 0)
assert.equal('bank' in vista.meta, false)
assert.equal('cobro' in vista.meta, false, 'sin Pagos no llega la configuración de cobro')
assert.equal(vista.meta.cfdiConfig.rfcEmisor, '')
assert.equal((await datos(control1.token, { op: 'update', tabla: 'gradeRecords', id: 'gr-r', cambios: { score: 10 } })).status, 200)
assert.equal((await datos(control1.token, { op: 'insert', tabla: 'payments', filas: [{ ...pago, id: 'pg-x' }] })).status, 403)
assert.equal((await cuenta('cobro-recibo', { pagoId: pago.id }, control1.token)).status, 403)
ok('Control Escolar ve y captura calificaciones, pero no recibe ni registra pagos (ni CLABE ni cobro en meta)')

// 5. Quitar el rol quita el acceso de inmediato (la siguiente consulta ya no trae nada)
r = await cuenta('rol-asignar', { staffId: idCajera, roleId: '' }, a.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
// D9: la sesión abierta deja de valer en la siguiente consulta (401: la app sale) y ya no puede volver a entrar.
assert.equal((await datos(cajera.token)).status, 401)
assert.equal((await datos(cajera.token, { op: 'insert', tabla: 'payments', filas: [{ ...pago, id: 'pg-y' }] })).status, 401)
assert.equal((await cuenta('sesion', undefined, cajera.token)).status, 401)
assert.equal((await cuenta('cobro-recibo', { pagoId: pago.id }, cajera.token)).status, 401)
r = await cuenta('iniciar', { correo: 'carla.caja@example.com', contrasena: 'Personal-2026', aceptaTerminos: true })
assert.equal(r.status, 403, JSON.stringify(r.body))
assert.match(String(r.body.error), /Ya no tienes acceso a esta escuela/)
r = await cuenta('iniciar', { correo: 'carla.caja@example.com', contrasena: 'otra-cosa' })
assert.equal(r.status, 401, 'con contraseña incorrecta no se revela nada')
assert.equal((await datos(a.token)).body.staff.some((x) => x.id === idCajera), true, 'la ficha y la cuenta no se borran')
// Si se le vuelve a dar un rol, entra de nuevo con la misma contraseña.
assert.equal((await cuenta('rol-asignar', { staffId: idCajera, roleId: caja.id }, a.token)).status, 200)
r = await cuenta('iniciar', { correo: 'carla.caja@example.com', contrasena: 'Personal-2026', aceptaTerminos: true })
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.equal((r.body.sesion as SesionPublica).rol?.nombre, 'Caja')
assert.equal((await cuenta('rol-asignar', { staffId: idCajera, roleId: '' }, a.token)).status, 200)
assert.equal((await datos((r.body.sesion as SesionPublica).token)).status, 401)
ok('al quitarle el rol, la sesión abierta de Caja deja de valer en la siguiente consulta (401) y ya no entra con su contraseña; la cuenta no se borra')

// 6. El administrador no se quita su propio rol; los roles solo se asignan por la API de roles
r = await cuenta('rol-asignar', { staffId: a.perfil!.referencia, roleId: caja.id }, a.token)
assert.equal(r.status, 400)
assert.equal((await datos(a.token, { op: 'upsert', tabla: 'roleAssignments', filas: [{ id: a.perfil!.referencia, staffId: a.perfil!.referencia, roleId: '', at: '', by: '' }] })).status, 403)
assert.equal((await datos(a.token, { op: 'remove', tabla: 'staff', id: a.perfil!.referencia })).status, 403)
assert.equal(((await cuenta('sesion', undefined, a.token)).body as unknown as SesionPublica).rol, null)
ok('el administrador no puede quitarse su rol ni borrar su ficha: la escuela nunca se queda sin administrador')

// 7. Un rol de una escuela no da acceso a otra
const b = await registrar('Instituto Otro DEMO', 'dir@otro.example.com')
r = await cuenta('rol-asignar', { staffId: idCajera, roleId: caja.id }, b.token)
assert.equal(r.status, 404, 'la escuela B no ve la ficha ni el rol de A')
r = await cuenta('rol-personal', { nombre: 'Intruso', correo: 'intruso@example.com', puesto: 'x', roleId: caja.id }, b.token)
assert.equal(r.status, 404)
assert.equal((await datos(b.token)).body.staffRoles.length, 0)
ok('los roles son por escuela: la escuela B no puede usar ni ver el rol Caja de A')

log(`\nRoles del personal: ${pasos} comprobaciones correctas.`)

// ───────────── Respaldo y almacenamiento ─────────────
const { proximaEjecucion } = await import('../src/lib/respaldo')
let pasosR = 0
const okR = (m: string) => log(`✓ R${++pasosR}. ${m}`)
// Diario a las 02:00 de México (UTC−6) visto a las 10:00 de México → mañana 08:00 UTC
assert.equal(proximaEjecucion({ activo: true, frecuencia: 'diario', hora: 2, dia: 0 }, new Date('2026-12-01T16:00:00Z'))?.toISOString(), '2026-12-02T08:00:00.000Z')
assert.equal(proximaEjecucion({ activo: true, frecuencia: 'diario', hora: 23, dia: 0 }, new Date('2026-12-01T16:00:00Z'))?.toISOString(), '2026-12-02T05:00:00.000Z')
// Semanal el domingo (2026-12-06) a las 03:00 de México
assert.equal(proximaEjecucion({ activo: true, frecuencia: 'semanal', hora: 3, dia: 0 }, new Date('2026-12-01T16:00:00Z'))?.toISOString(), '2026-12-06T09:00:00.000Z')
assert.equal(proximaEjecucion({ activo: false, frecuencia: 'diario', hora: 3, dia: 0 }, new Date()), null)
okR('la próxima ejecución se calcula en hora de la Ciudad de México (diario y semanal)')

// Caja (ya sin acceso) y Control Escolar no pueden respaldar: solo el administrador
assert.equal((await cuenta('respaldo', undefined, control1.token)).status, 403)
assert.equal((await cuenta('respaldo-ahora', {}, control1.token)).status, 403)
let est = (await cuenta('respaldo', undefined, a.token)).body as unknown as import('../src/lib/respaldo').EstadoRespaldos
assert.equal(est.config.destino, 'edugrid')
assert.equal(est.historial.length, 0)
okR('solo el administrador abre Respaldo y almacenamiento; empieza en EDUGRID y sin historial')

// Asistente: Google Drive (demo) con solo el nombre de la cuenta; nunca contraseñas
assert.equal((await cuenta('respaldo-destino', { destino: 'gdrive', cuenta: 'respaldos@example.com', contrasena: 'x' }, a.token)).status, 400)
r = await cuenta('respaldo-destino', { destino: 'gdrive', cuenta: 'respaldos@example.com' }, a.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
r = await cuenta('respaldo-probar', {}, a.token)
assert.equal(r.body.ok, true, JSON.stringify(r.body))
// D11: el respaldo de prueba es completo: se descarga y se restaura igual que uno manual.
const pruebaDrive = r.body.registro as import('../src/lib/respaldo').RegistroRespaldo
assert.equal(pruebaDrive.disponible, true)
assert.equal(((await cuenta('respaldo', undefined, a.token)).body as unknown as import('../src/lib/respaldo').EstadoRespaldos).historial.find((x) => x.id === pruebaDrive.id)?.disponible, true)
const paquetePrueba = (await cuenta('respaldo-descargar', undefined, a.token, `?id=${pruebaDrive.id}`)).body as { manifiesto: { escuela: { id: string } }; datos: Database }
assert.equal(paquetePrueba.manifiesto.escuela.id, a.escuela.id)
assert.equal(paquetePrueba.datos.students.length, 1)
okR('se conecta Google Drive (demo) guardando solo el nombre de la cuenta; el respaldo de prueba llega y se puede descargar')

// Respaldo manual: paquete con manifiesto y SOLO datos de la escuela A
r = await cuenta('respaldo-ahora', {}, a.token)
assert.equal(r.status, 201, JSON.stringify(r.body))
const resp1 = r.body as unknown as import('../src/lib/respaldo').RegistroRespaldo
assert.equal(resp1.destino, 'gdrive')
assert.equal(resp1.estado, 'ok')
const paquete = (await cuenta('respaldo-descargar', undefined, a.token, `?id=${resp1.id}`)).body as { manifiesto: import('../src/lib/respaldo').Manifiesto; datos: Database }
assert.equal(paquete.manifiesto.formato, 'edugrid-respaldo')
assert.equal(paquete.manifiesto.escuela.id, a.escuela.id)
assert.equal(paquete.manifiesto.migracion, MIGRACIONES.at(-1)!.version)
assert.equal(paquete.datos.students.length, 1)
assert.ok(!JSON.stringify(paquete).includes('Instituto Otro DEMO'), 'el paquete no lleva nada de otra escuela')
assert.ok(!JSON.stringify(paquete).includes('Roles-2026-ok') && !JSON.stringify(paquete).includes('scrypt'), 'ni contraseñas')
assert.equal((await cuenta('respaldo-descargar', undefined, b.token, `?id=${resp1.id}`)).status, 404, 'la escuela B no ve el respaldo de A')
okR('el respaldo manual es un solo archivo con manifiesto (escuela, fecha, formato, migración vigente) y solo datos de su escuela')

// Si el destino falla, se guarda en EDUGRID y el historial dice por qué
await cuenta('respaldo-simular-falla', { falla: true }, a.token)
r = await cuenta('respaldo-ahora', {}, a.token)
const resp2 = r.body as unknown as import('../src/lib/respaldo').RegistroRespaldo
assert.equal(resp2.destino, 'edugrid')
assert.equal(resp2.estado, 'en-edugrid')
assert.match(resp2.motivo ?? '', /Google Drive no respondió/)
okR('si Google Drive no responde, el respaldo cae en EDUGRID y queda el motivo')

// Restaurar: reemplaza los datos actuales (con confirmación) y queda en la bitácora
await datos(a.token, { op: 'insert', tabla: 'students', filas: [{ ...alumno, id: 'al-nuevo', firstName: 'Nuevo' }] })
assert.equal((await datos(a.token)).body.students.length, 2)
assert.equal((await cuenta('respaldo-restaurar', { id: resp1.id }, a.token)).status, 400, 'sin confirmación no restaura')
r = await cuenta('respaldo-restaurar', { id: resp1.id, confirmacion: 'RESTAURAR' }, a.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
const tras = (await datos(a.token)).body
assert.equal(tras.students.length, 1)
assert.ok(tras.audit.some((x) => x.action === 'Restauró un respaldo'))
assert.equal(((await cuenta('sesion', undefined, a.token)).body as unknown as SesionPublica).rol, null, 'quien restaura sigue siendo administrador')
assert.equal((await cuenta('respaldo-restaurar', { id: resp1.id, confirmacion: 'RESTAURAR' }, b.token)).status, 404)
// D11: también se restaura desde el respaldo de prueba.
await datos(a.token, { op: 'insert', tabla: 'students', filas: [{ ...alumno, id: 'al-otro', firstName: 'Otro' }] })
assert.equal((await cuenta('respaldo-restaurar', { id: pruebaDrive.id }, a.token)).status, 400)
r = await cuenta('respaldo-restaurar', { id: pruebaDrive.id, confirmacion: 'RESTAURAR' }, a.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.equal((r.body.antes as { tipo: string }).tipo, 'antes-de-restaurar')
assert.equal((await datos(a.token)).body.students.length, 1)
okR('restaurar (de un respaldo manual o de prueba) pide confirmación, reemplaza los datos, guarda antes un respaldo de lo actual y queda en la bitácora')

// PC de la escuela: código de vinculación; al descargarlo desde esa PC queda la fecha
r = await cuenta('respaldo-destino', { destino: 'pc', pcNombre: 'PC-DIRECCION' }, a.token)
const codigo = String(r.body.codigoPc)
assert.match(codigo, /^[0-9A-F]{4}-[0-9A-F]{4}$/)
assert.ok(!JSON.stringify((await cuenta('respaldo', undefined, a.token)).body).includes(codigo), 'el código no se vuelve a mostrar')
const resp3 = (await cuenta('respaldo-ahora', {}, a.token)).body as unknown as import('../src/lib/respaldo').RegistroRespaldo
assert.equal(resp3.estado, 'por-descargar')
await cuenta('respaldo-descargar', undefined, a.token, `?id=${resp3.id}&pc=${codigo}`)
est = (await cuenta('respaldo', undefined, a.token)).body as unknown as import('../src/lib/respaldo').EstadoRespaldos
assert.equal(est.config.pc?.nombre, 'PC-DIRECCION')
assert.ok(est.config.pc?.ultimaDescarga)
assert.equal(est.historial.find((x) => x.id === resp3.id)?.estado, 'descargado')
okR('la PC de la escuela se vincula con un código y su última descarga queda registrada')

// Automático: el cron respalda a las escuelas cuyo horario llegó (y solo a esas)
await cuenta('respaldo-destino', { destino: 'edugrid' }, a.token)
r = await cuenta('respaldo-programacion', { activo: true, frecuencia: 'diario', hora: 2 }, a.token)
assert.equal((r.body as unknown as import('../src/lib/respaldo').EstadoRespaldos).proximo, '2026-12-02T08:00:00.000Z')
let cron = await cuenta('respaldo-automatico', {})
assert.equal(cron.status, 200)
assert.equal(cron.body.escuelas, 0, 'todavía no toca')
const ahoraReal = entorno.ahora
entorno.ahora = () => new Date('2026-12-02T08:05:00Z')
cron = await cuenta('respaldo-automatico', {})
assert.equal(cron.body.escuelas, 1, JSON.stringify(cron.body))
est = (await cuenta('respaldo', undefined, a.token)).body as unknown as import('../src/lib/respaldo').EstadoRespaldos
assert.equal(est.historial[0]?.tipo, 'automatico')
assert.equal(est.proximo, '2026-12-03T08:00:00.000Z')
entorno.variables = { CRON_SECRET: 'secreto-de-prueba' }
assert.equal((await cuenta('respaldo-automatico', {})).status, 401)
assert.equal((await cuenta('respaldo-automatico', {}, 'secreto-de-prueba')).status, 200)
entorno.variables = { VERCEL_ENV: 'production' }
assert.equal((await cuenta('respaldo-automatico', {})).status, 401, 'en producción sin CRON_SECRET no corre')
entorno.variables = {}
entorno.ahora = ahoraReal
okR('el cron respalda solo cuando llega la hora, agenda el siguiente y exige CRON_SECRET')

log(`Respaldo y almacenamiento: ${pasosR} comprobaciones correctas.`)

// E1: una familia con 2 hijos tiene un perfil de Alumno por cada hijo, con su nombre y grado
r = await cuenta('invitar', { personas: [{ tipo: 'familia', referencia: mama.id, correo: mama.email, nombre: 'Rosa' }, { tipo: 'alumno', referencia: alumno.id, correo: mama.email, nombre: 'Iker' }] }, a.token)
const ligaRosa = (r.body.resultados as ResultadoInvitacion[])[0]!.liga!
r = await cuenta('aceptar', { token: decodeURIComponent(ligaRosa.split('/invitacion/')[1]!), contrasena: 'Familia-2026', aceptaTerminos: true })
assert.equal(r.status, 200, JSON.stringify(r.body))
let rosa = r.body as unknown as SesionPublica
assert.deepEqual(rosa.perfiles.map((x) => x.tipo), ['familia', 'alumno'])
const hermana: Student = { ...alumno, id: 'al-r2', firstName: 'Sofía', enrollmentId: 'M-2', qrCode: 'q2', groupId: db0.groups.at(-1)!.id }
assert.equal((await datos(a.token, { op: 'insert', tabla: 'students', filas: [hermana] })).status, 200)
r = await cuenta('invitar', { personas: [{ tipo: 'alumno', referencia: hermana.id, correo: mama.email, nombre: 'Sofía' }] }, a.token)
assert.equal((r.body.resultados as ResultadoInvitacion[])[0]!.estado, 'ya-tiene-perfil', JSON.stringify(r.body))
rosa = (await cuenta('sesion', undefined, rosa.token)).body as unknown as SesionPublica
const alumnos = rosa.perfiles.filter((x) => x.tipo === 'alumno')
assert.deepEqual(alumnos.map((x) => x.referencia).sort(), [alumno.id, hermana.id].sort())
assert.ok(alumnos.every((x) => x.detalle && x.detalle.length > 0), JSON.stringify(alumnos))
assert.ok(alumnos.some((x) => x.nombre.startsWith('Sofía')))
r = await cuenta('perfil', { perfilId: alumnos.find((x) => x.referencia === hermana.id)!.id }, rosa.token)
assert.equal((r.body as unknown as SesionPublica).perfil?.referencia, hermana.id)
// Un correo que no es de un tutor de ese alumno no recibe el perfil directo (va por invitación normal).
r = await cuenta('invitar', { personas: [{ tipo: 'alumno', referencia: hermana.id, correo: 'cecilia.control@example.com', nombre: 'Sofía' }] }, a.token)
assert.notEqual((r.body.resultados as ResultadoInvitacion[])[0]!.estado, 'ya-tiene-perfil')
log('✓ E1: una familia con 2 hijos tiene un perfil de Alumno por cada hijo (con nombre y grado) y entra como cada uno')
