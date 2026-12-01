/**
 * Prueba de los roles del personal (Mensaje 22) con Postgres en memoria (PGlite): el servidor
 * filtra cada consulta y rechaza cada cambio fuera del rol (y lo anota en la bitácora), el
 * administrador nunca se quita su propio rol y un rol de una escuela no sirve en otra.
 * Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import type { Database, Guardian, Payment, StaffRole, Student } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import { PLANTILLAS } from '../src/lib/roles'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const reloj = Date.parse('2026-12-01T16:00:00Z')
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables: {}, ahora: () => new Date(reloj) }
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
  const r = await cuenta('registro', { escuela: { nombre, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Roles-2026-ok' } })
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
  r = await cuenta('aceptar', { token: decodeURIComponent(inv.liga!.split('/invitacion/')[1]!), contrasena: 'Personal-2026' })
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
const pago: Payment = { id: 'pg-r', chargeId: 'ch-r', studentId: alumno.id, amount: 1500, method: 'efectivo', paidAt: '2026-12-01', reference: 'EF-1', registeredBy: idCajera, invoiceId: null, channel: 'ventanilla' }
r = await datos(cajera.token, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'payments', filas: [pago] }, { op: 'insert', tabla: 'audit', filas: [{ id: 'lg-caja', at: '2026-12-01T16:00:00Z', actorKey: `admin:${idCajera}`, actorName: 'Carla Caja', role: 'admin', action: 'Registró pago', detail: 'x', kind: 'cambio' }] }] })
assert.equal(r.status, 200, JSON.stringify(r.body))
r = await cuenta('cobro-recibo', { pagoId: pago.id }, cajera.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
ok('Caja recibe solo lo de su área, registra un pago en efectivo y emite su recibo')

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
assert.equal((await datos(control1.token, { op: 'update', tabla: 'gradeRecords', id: 'gr-r', cambios: { score: 10 } })).status, 200)
assert.equal((await datos(control1.token, { op: 'insert', tabla: 'payments', filas: [{ ...pago, id: 'pg-x' }] })).status, 403)
assert.equal((await cuenta('cobro-recibo', { pagoId: pago.id }, control1.token)).status, 403)
ok('Control Escolar ve y captura calificaciones, pero no recibe ni registra pagos')

// 5. Quitar el rol quita el acceso de inmediato (la siguiente consulta ya no trae nada)
r = await cuenta('rol-asignar', { staffId: idCajera, roleId: '' }, a.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
vista = (await datos(cajera.token)).body
assert.equal(vista.charges.length, 0)
assert.equal(vista.students.length, 0)
assert.equal((await datos(cajera.token, { op: 'insert', tabla: 'payments', filas: [{ ...pago, id: 'pg-y' }] })).status, 403)
ok('al quitarle el rol, Caja deja de recibir datos y de poder cambiar nada en la siguiente consulta')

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
