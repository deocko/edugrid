/**
 * Alcance de cada perfil en /api/datos (api/_lib/perfiles.ts), con la API real sobre PGlite. Corre en `npm run prueba:api`:
 *   1. consultas: docente, familia y estudiante reciben lo de su perfil en cada tabla, y la dirección todo;
 *   2. cambios: se guarda todo lo que la app guarda con cada perfil;
 *   3. lo que no le toca al perfil se rechaza (403), queda en la bitácora y no cambia nada.
 * La escuela se llena con los datos del Colegio Demo (ficticios).
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { enEscuela, insertarFilas, leerTodo } from '../api/_lib/servicio'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { NOMBRES_TABLAS } from '../api/_lib/tablas'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { Database, Role, Session, TableName } from '../src/data/types'
import { contactsFor, myThreads } from '../src/lib/chat'
import { studentBalance } from '../src/lib/finance'
import { teacherGroupIds, visibleAnnouncements, visibleEvents, visibleGroups, visibleStudents } from '../src/lib/scope'
import { ejecutorPglite } from '../servidor/pglite'

const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
const ok = (m: string) => log(`✓ Perfiles: ${m}`)
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database

const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables: { EDUGRID_SIMULAR_PRUEBA: 'si' }, ahora: () => new Date('2026-12-26T16:00:00Z') }
const pedir = async <T,>(manejar: typeof manejarDatos, ruta: string, token?: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const r = await manejar(new Request(`https://edugrid.test/api/${ruta}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T }
}
const datos = (token: string, op: unknown) => pedir<{ error?: string }>(manejarDatos, 'datos', token, op)
const leer = async (token: string) => (await pedir<Database>(manejarDatos, 'datos', token)).body

// ── La escuela y sus personas.
const alta = await pedir<SesionPublica>(manejarCuenta, 'cuenta/registro', undefined, { producto: 'base', escuela: { nombre: 'Colegio Perfiles (prueba)', niveles: ['primaria'], correoContacto: 'contacto@perfiles.example.com' }, admin: { nombre: 'Dirección', correo: 'dir@perfiles.example.com', contrasena: 'Perfiles-2026' }, aceptaTerminos: true })
assert.equal(alta.status, 201, JSON.stringify(alta.body))
const dir = alta.body
const escuela = dir.escuela.id
for (const t of NOMBRES_TABLAS) {
  if (t === 'staffRoles' || t === 'roleAssignments') continue
  const filas = (semilla[t] ?? []) as { id: string }[]
  await enEscuela(ejecutor, escuela, [{ text: `select 1`, params: [] }, ...(filas.length ? [insertarFilas(escuela, t, filas)] : [])])
}
assert.equal((await datos(dir.token, { op: 'meta', cambios: { bank: { banco: 'Banco DEMO', clabe: '012345678901234567', beneficiario: 'X', referencia: 'M' }, cobro: { metodos: { tarjeta: true, spei: true, oxxo: true, efectivo: true, deposito: true }, alumnosPagan: true }, checkinPlaces: ['Puerta'] } })).status, 200)

const nivelDe = (g: string) => semilla.grades.find((x) => x.id === semilla.groups.find((y) => y.id === g)?.gradeId)?.level
const conSaldo = (id: string) => semilla.charges.find((c) => c.studentId === id && c.amount > semilla.payments.filter((p) => p.chargeId === c.id && !p.cancelledAt).reduce((s, p) => s + p.amount, 0) + 100)
const profe = semilla.assignments.find((a) => semilla.chatThreads.some((t) => t.teacherId === a.teacherId))!.teacherId
const hilo = semilla.chatThreads.find((t) => t.teacherId === profe && teacherGroupIds(semilla, profe).has(semilla.students.find((s) => s.id === t.studentId)!.groupId))!
const mama = hilo.guardianId
const hija = semilla.students.find((s) => s.id === hilo.studentId)!
const estudiante = semilla.students.find((s) => s.status === 'activo' && ['secundaria', 'preparatoria', 'universidad'].includes(nivelDe(s.groupId) ?? '') && conSaldo(s.id))!
const entrar = async (tipo: string, referencia: string) => {
  const inv = await pedir<{ resultados: ResultadoInvitacion[] }>(manejarCuenta, 'cuenta/invitar', dir.token, { personas: [{ tipo, referencia, correo: `${tipo}@perfiles.example.com`, nombre: tipo }] })
  const r = await pedir<SesionPublica>(manejarCuenta, 'cuenta/aceptar', undefined, { token: decodeURIComponent(inv.body.resultados[0]!.liga!.split('/invitacion/')[1]!), contrasena: 'Perfiles-2026', aceptaTerminos: true })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body.token
}
const quien = {
  docente: { id: profe, token: await entrar('docente', profe) },
  familia: { id: mama, token: await entrar('familia', mama) },
  alumno: { id: estudiante.id, token: await entrar('alumno', estudiante.id) },
}
type Perfil = keyof typeof quien
const PERFILES = Object.keys(quien) as Perfil[]
const sesion = (p: Role, id: string) => ({ role: p, personId: id, name: 'Prueba' }) as Session

// ── 1. Consultas.
const completo = await leerTodo(ejecutor, escuela)
const deDireccion = await leer(dir.token)
for (const t of NOMBRES_TABLAS) if (!['courses', 'courseMaterials', 'chatThreads', 'chatMessages', 'notifications'].includes(t)) assert.equal(deDireccion[t].length, completo[t].length, `dirección: ${t} completa`)
// Mensaje 115: el chat es de la docente y la familia, y la campana, de cada persona.
assert.deepEqual([deDireccion.chatThreads.length, deDireccion.chatMessages.length], [0, 0])
assert.ok(deDireccion.notifications.every((n) => n.userKey === `admin:${dir.perfil!.referencia}`))
const NUNCA: Record<Perfil, TableName[]> = {
  docente: ['audit', 'staff', 'staffRoles', 'roleAssignments', 'rooms', 'concepts', 'charges', 'payments', 'paymentReceipts', 'paymentReviews', 'invoices', 'reminders', 'cards'],
  familia: ['audit', 'staffRoles', 'roleAssignments', 'rooms', 'concepts'],
  alumno: ['audit', 'staffRoles', 'roleAssignments', 'rooms', 'concepts', 'studentUpdates', 'chatThreads', 'chatMessages', 'reminders', 'cards'],
}
const ids = (l: { id: string }[]) => l.map((x) => x.id).sort()
for (const p of PERFILES) {
  const { id, token } = quien[p]
  const db = await leer(token)
  const s = sesion(p, id)
  for (const t of NOMBRES_TABLAS) assert.ok(Array.isArray(db[t]), `${p}: ${t} conserva su forma`)
  for (const t of NUNCA[p]) assert.equal(db[t].length, 0, `${p}: ${t}`)
  const propios = new Set(completo.students.filter((x) => (p === 'alumno' ? x.id === id : p === 'familia' ? x.guardianIds.includes(id) : teacherGroupIds(completo, id).has(x.groupId))).map((x) => x.id))
  assert.deepEqual(new Set(db.students.map((x) => x.id)), propios, `${p}: su alumnado`)
  assert.ok(propios.size < completo.students.length)
  for (const t of ['attendance', 'gradeRecords', 'checkins', 'charges', 'payments', 'paymentReceipts', 'paymentReviews', 'invoices', 'studentUpdates', 'reminders'] as const) {
    const esperadas = NUNCA[p].includes(t) ? [] : completo[t].filter((x) => propios.has(x.studentId) && (t !== 'reminders' || (x as { guardianId?: string }).guardianId === id))
    assert.deepEqual(ids(db[t]), ids(esperadas), `${p}: ${t}`)
  }
  assert.ok(db.notifications.every((n) => n.userKey === `${p}:${id}`), `${p}: su campana`)
  // Lo que calculan las pantallas sale igual que con la base completa.
  for (const [que, f] of [['alumnado', visibleStudents], ['grupos', visibleGroups], ['avisos', visibleAnnouncements], ['eventos', visibleEvents], ['conversaciones', myThreads]] as const) assert.deepEqual(ids(f(db, s)), ids(f(completo, s)), `${p}: ${que}`)
  assert.deepEqual(contactsFor(db, s), contactsFor(completo, s), `${p}: con quién puede conversar`)
  if (p !== 'docente') for (const x of propios) assert.deepEqual(studentBalance(db, x), studentBalance(completo, x), `${p}: saldo`)
  // Datos personales de otras personas.
  for (const t of db.teachers) if (!(p === 'docente' && t.id === id)) assert.ok(!t.email && !t.phone && !t.photo, `${p}: contacto de docentes`)
  for (const g of db.guardians) if (!(p === 'familia' && g.id === id)) assert.ok(!g.email && !g.rfc && !g.taxName && (p === 'docente' || !g.phone), `${p}: datos de tutores`)
  for (const x of db.staff) assert.deepEqual(Object.keys(x).sort(), ['id', 'name', 'position'])
  if (p === 'docente') {
    assert.ok(db.students.every((x) => !x.curp && !x.email))
    assert.equal(db.meta.bank, undefined)
    assert.deepEqual(db.meta.checkinPlaces, ['Puerta'])
  } else assert.equal(db.meta.bank?.banco, 'Banco DEMO')
  assert.ok(db.meta.school.name)
}
ok('consultas: cada perfil recibe lo suyo en todas las tablas, y sus listas, saldos y contactos salen igual que con la base completa')

// ── 2. Cambios que hace la app.
const at = '2026-12-26T10:00:00'
const lote = (...operaciones: unknown[]) => ({ op: 'lote', operaciones })
const mas = (tabla: TableName, ...filas: unknown[]) => ({ op: 'insert', tabla, filas })
const edita = (tabla: TableName, id: string, cambios: unknown) => ({ op: 'update', tabla, id, cambios })
const bitacora = (p: Perfil, id: string) => mas('audit', { id, at, actorKey: `${p}:${quien[p].id}`, actorName: 'Prueba', role: p, action: 'Prueba', detail: '', kind: 'cambio' })
const asignada = semilla.assignments.find((a) => a.teacherId === profe)!
const suya = semilla.students.find((s) => s.groupId === asignada.groupId && s.status === 'activo')!
const tutorSuyo = suya.guardianIds[0]!
// Un periodo sin cierre para esa materia y ese grupo.
const periodo = semilla.periods.find((p) => !semilla.closures.some((c) => c.groupId === asignada.groupId && c.subjectId === asignada.subjectId && c.periodId === p.id))!.id
const nota = { id: 'cal-1', studentId: suya.id, groupId: asignada.groupId, subjectId: asignada.subjectId, periodId: periodo, score: 9, updatedAt: at }
const previaNota = semilla.gradeRecords.find((r) => r.studentId === suya.id && r.subjectId === asignada.subjectId && r.periodId === periodo)
if (previaNota) nota.id = previaNota.id
const lista = { id: `as-${asignada.groupId}-${suya.id}-2027-01-11`, groupId: asignada.groupId, studentId: suya.id, date: '2027-01-11', status: 'presente', recordedBy: profe, source: 'docente' }
const tarea = { id: 'ta-p', groupId: asignada.groupId, subjectId: asignada.subjectId, title: 'Tarea', description: '', assignedDate: '2026-12-26', dueDate: '2027-01-12', teacherId: profe, formats: ['texto'] }
const novedad = { id: 'nv-p', studentId: suya.id, teacherId: profe, teacherName: 'Prueba', at, category: 'logro', text: 'Muy bien', photo: null }
const avisoA = (id: string, userKey: string, extra: object) => ({ id, userKey, kind: 'estatus', title: 'x', body: 'x', link: `/familia/hijo/${suya.id}?vista=dia`, at, readAt: null, ...extra })
const chatDe = (p: 'docente' | 'familia', id: string) => ({ id, threadId: hilo.id, fromKey: `${p}:${quien[p].id}`, fromName: 'Prueba', text: 'Hola', at, readAt: null })
const mensaje = { id: 'av-p', kind: 'mensaje', title: 'Mensaje', body: 'x', audience: { type: 'grupo', groupId: asignada.groupId }, authorId: profe, authorName: 'Prueba', authorRole: 'docente', createdAt: at, requiresAck: true }
const cargoDe = (alumno: string) => conSaldo(alumno)!
const hijaConSaldo = semilla.students.find((s) => s.guardianIds.includes(mama) && conSaldo(s.id))
const tarjeta = { id: 'tj-p', guardianId: mama, brand: 'visa', last4: '4242', holder: 'X', expMonth: 12, expYear: 2029, isDefault: true, createdAt: at, demo: true }
const deposito = (p: 'familia' | 'alumno', c: { id: string; studentId: string }) => ({ id: `dep-${p}`, chargeId: c.id, studentId: c.studentId, submittedBy: quien[p].id, submittedRole: p, amount: 50, operationFolio: 'F1', attachment: { id: 'adj-1', name: 'c.png', mime: 'image/png', size: 10, storage: 'db' }, status: 'en-revision', submittedAt: at })
const pagoDemo = (p: 'familia' | 'alumno', c: { id: string; studentId: string }) => ({ id: `pg-${p}`, chargeId: c.id, studentId: c.studentId, amount: 50, method: 'tarjeta', paidAt: '2026-12-26', reference: 'DEMO-TAR-0001', registeredBy: quien[p].id, invoiceId: null, channel: 'en-linea' })
const cargoAlumno = cargoDe(estudiante.id)
const algunAviso = (p: Perfil) => visibleAnnouncements(completo, sesion(p, quien[p].id))[0]!
const acuse = (p: Perfil) => mas('receipts', { id: `rr-${p}`, announcementId: algunAviso(p).id, userKey: `${p}:${quien[p].id}`, userName: 'Prueba', readAt: at })

const permitidos: [string, Perfil, unknown][] = [
  ['pase de lista', 'docente', lote({ op: 'upsert', tabla: 'attendance', filas: [lista] }, bitacora('docente', 'lg-p1'))],
  ['corregir el pase de lista', 'docente', { op: 'upsert', tabla: 'attendance', filas: [{ ...lista, status: 'retardo' }] }],
  ['calificaciones', 'docente', { op: 'upsert', tabla: 'gradeRecords', filas: [nota] }],
  ['corregir calificaciones y cerrar el periodo', 'docente', lote({ op: 'upsert', tabla: 'gradeRecords', filas: [{ ...nota, score: 10 }] }, mas('closures', { id: 'ci-p', groupId: nota.groupId, subjectId: nota.subjectId, periodId: periodo, closedAt: at, closedBy: profe }))],
  ['tarea', 'docente', mas('homework', tarea)],
  ['cerrar entregas', 'docente', edita('homework', tarea.id, { closed: true })],
  ['quitar tarea', 'docente', { op: 'remove', tabla: 'homework', id: tarea.id }],
  ['novedad con su aviso', 'docente', lote(mas('studentUpdates', novedad), mas('notifications', avisoA('nt-p1', `familia:${tutorSuyo}`, { studentId: suya.id })))],
  ['quitar la foto más antigua', 'docente', edita('studentUpdates', novedad.id, { photo: null })],
  ['entrada con QR', 'docente', lote(
    mas('checkins', { id: 'qr-p', studentId: suya.id, date: '2027-01-12', type: 'entrada', at, scannedBy: `docente:${profe}`, scannedByName: 'Prueba', place: 'Puerta' }),
    mas('notifications', avisoA('nt-p2', `familia:${tutorSuyo}`, { kind: 'entrada', studentId: suya.id })),
    mas('attendance', { ...lista, id: `as-${asignada.groupId}-${suya.id}-2027-01-12`, date: '2027-01-12', recordedBy: semilla.groups.find((g) => g.id === asignada.groupId)!.homeroomTeacherId, source: 'qr' }),
  )],
  ['mensaje al grupo', 'docente', lote(mas('announcements', mensaje), mas('notifications', avisoA('nt-p3', `familia:${tutorSuyo}`, { kind: 'aviso', link: '/avisos?aviso=av-p' })))],
  ['chat de la docente', 'docente', lote(mas('chatMessages', chatDe('docente', 'cm-d')), mas('notifications', avisoA('nt-p4', `familia:${mama}`, { kind: 'chat', link: `/familia/chat?c=${hilo.id}`, studentId: hija.id })))],
  ['conversación nueva y su primer mensaje en un lote', 'docente', lote(mas('chatThreads', { id: 'ch-p', teacherId: profe, guardianId: tutorSuyo, studentId: suya.id, createdAt: at }), mas('chatMessages', { ...chatDe('docente', 'cm-n'), threadId: 'ch-p' }))],
  ['chat de la familia', 'familia', lote(mas('chatMessages', chatDe('familia', 'cm-f')), edita('chatMessages', 'cm-d', { readAt: at }), mas('notifications', avisoA('nt-p5', `docente:${profe}`, { kind: 'chat', link: `/docente/chat?c=${hilo.id}`, studentId: hija.id })))],
  ['conversación nueva de la familia', 'familia', mas('chatThreads', { id: 'ch-f', teacherId: contactsFor(completo, sesion('familia', mama))[0]!.teacherId, guardianId: mama, studentId: contactsFor(completo, sesion('familia', mama))[0]!.studentId, createdAt: at })],
  ['marcar visto', 'docente', edita('chatMessages', 'cm-f', { readAt: at })],
  ['leer su campana', 'familia', edita('notifications', 'nt-p4', { readAt: at })],
  ['consentimiento', 'familia', edita('guardians', mama, { consentAt: at })],
  ['sus datos de contacto', 'familia', edita('guardians', mama, { email: 'nueva@perfiles.example.com', phone: '5555555555' })],
  ['su avatar', 'docente', edita('teachers', profe, { profilePhoto: null })],
  ['su avatar', 'alumno', edita('students', estudiante.id, { profilePhoto: null, email: 'a@perfiles.example.com' })],
  ['tarjeta', 'familia', mas('cards', tarjeta)],
  ['tarjeta principal', 'familia', edita('cards', tarjeta.id, { isDefault: false })],
  ['quitar tarjeta', 'familia', lote({ op: 'remove', tabla: 'cards', id: tarjeta.id }, bitacora('familia', 'lg-p2'))],
  ...(hijaConSaldo ? ([['comprobante', 'familia', mas('paymentReviews', deposito('familia', cargoDe(hijaConSaldo.id)))]] as [string, Perfil, unknown][]) : []),
  ['comprobante', 'alumno', mas('paymentReviews', deposito('alumno', cargoAlumno))],
  ...PERFILES.map((p): [string, Perfil, unknown] => ['confirmar lectura', p, acuse(p)]),
]
for (const [que, p, op] of permitidos) {
  const r = await datos(quien[p].token, op)
  assert.equal(r.status, 200, `${p}: ${que}: ${JSON.stringify(r.body)}`)
}
assert.ok(hijaConSaldo, 'la familia de la prueba tiene un cargo con saldo')
ok(`cambios: ${permitidos.length} acciones de la app con docente, familia y estudiante se guardan como siempre`)

// ── 3. Lo que no le toca a cada perfil.
const grupos = teacherGroupIds(completo, profe)
const ajena = semilla.students.find((s) => s.status === 'activo' && !grupos.has(s.groupId) && !s.guardianIds.includes(mama) && s.id !== estudiante.id && conSaldo(s.id))!
const otroHilo = semilla.chatThreads.find((t) => t.teacherId !== profe && t.guardianId !== mama)
const otroMensaje = semilla.chatMessages.find((m) => m.threadId === otroHilo?.id)
const otraNota = semilla.gradeRecords.find((r) => r.studentId === ajena.id)!
const otroPago = semilla.payments.find((x) => x.studentId === ajena.id)!
const cargoAjeno = cargoDe(ajena.id)
const paraTodos = (que: string, op: unknown): [string, Perfil, unknown][] => PERFILES.map((p) => [que, p, op])
const rechazados: [string, Perfil, unknown][] = [
  ...paraTodos('configuración', { op: 'meta', cambios: { school: { name: 'x' } } }),
  ...paraTodos('configuración (quitar)', { op: 'meta', cambios: {}, quitar: ['bank'] }),
  ...paraTodos('ficha de otra persona', edita('students', ajena.id, { firstName: 'x' })),
  ...paraTodos('reemplazar una ficha', mas('students', { ...ajena, firstName: 'x' })),
  ...paraTodos('borrar una ficha', { op: 'remove', tabla: 'students', id: ajena.id }),
  ...paraTodos('personal', mas('staff', { id: 'st-x', name: 'x', position: 'x' })),
  ...paraTodos('cargos', edita('charges', cargoAjeno.id, { amount: 1 })),
  ...paraTodos('cancelar pagos', edita('payments', otroPago.id, { cancelledAt: at })),
  ...paraTodos('grupos', edita('groups', ajena.groupId, { homeroomTeacherId: profe })),
  ...paraTodos('asignaciones', mas('assignments', { id: 'as-x', groupId: ajena.groupId, subjectId: 'x', teacherId: profe })),
  ...paraTodos('bitácora: borrar', { op: 'remove', tabla: 'audit', id: 'lg-p1' }),
  ...paraTodos('bitácora: a nombre de otra persona', mas('audit', { id: 'lg-x', at, actorKey: 'admin:adm1', actorName: 'x', role: 'admin', action: 'x', detail: '', kind: 'cambio' })),
  ...paraTodos('bitácora: reemplazar', mas('audit', { ...semilla.audit[0]!, detail: 'x' })),
  ...paraTodos('acuse de otra persona', mas('receipts', { id: 'rr-x', announcementId: algunAviso('familia').id, userKey: 'familia:otra', userName: 'x', readAt: at })),
  ...paraTodos('aviso institucional', mas('announcements', { ...mensaje, id: 'av-x', kind: 'aviso', audience: { type: 'escuela' } })),
  ...paraTodos('campana ajena', mas('notifications', avisoA('nt-x', `familia:${ajena.guardianIds[0]}`, { studentId: ajena.id }))),
  ...paraTodos('calificación ajena', { op: 'upsert', tabla: 'gradeRecords', filas: [{ ...otraNota, score: 10 }] }),
  ...paraTodos('asistencia ajena', { op: 'upsert', tabla: 'attendance', filas: [{ ...lista, id: 'as-x', studentId: ajena.id, groupId: ajena.groupId }] }),
  ...paraTodos('lote con una parte que no le toca', lote(edita('notifications', 'nt-p1', { title: 'x' }), { op: 'meta', cambios: {} })),
  ['otros datos de su ficha', 'alumno', edita('students', estudiante.id, { groupId: ajena.groupId })],
  ['otros datos de su ficha', 'familia', edita('guardians', mama, { rfc: 'x' })],
  ['quitar otros datos de su ficha', 'docente', { op: 'update', tabla: 'teachers', id: profe, cambios: {}, quitar: ['active'] }],
  ['calificar con el periodo cerrado', 'docente', { op: 'upsert', tabla: 'gradeRecords', filas: [{ ...nota, score: 6 }] }],
  ['reabrir un periodo', 'docente', { op: 'remove', tabla: 'closures', id: 'ci-p' }],
  ['usar el registro de otra persona', 'docente', { op: 'upsert', tabla: 'gradeRecords', filas: [{ ...nota, id: otraNota.id }] }],
  ['tarea en otro grupo', 'docente', mas('homework', { ...tarea, id: 'ta-x', groupId: ajena.groupId })],
  ['mensaje a otro grupo', 'docente', mas('announcements', { ...mensaje, id: 'av-y', audience: { type: 'grupo', groupId: ajena.groupId } })],
  ['novedad de otro grupo', 'docente', mas('studentUpdates', { ...novedad, id: 'nv-x', studentId: ajena.id })],
  ['tarjeta a nombre de otra familia', 'familia', mas('cards', { ...tarjeta, id: 'tj-x', guardianId: ajena.guardianIds[0] })],
  ['tarjeta con el número completo', 'familia', mas('cards', { ...tarjeta, id: 'tj-y', number: '4242424242424242' })],
  ['comprobante de un cargo ajeno', 'familia', mas('paymentReviews', { ...deposito('familia', cargoAjeno), id: 'dep-x' })],
  ['comprobante ya aprobado', 'familia', mas('paymentReviews', { ...deposito('familia', cargoDe(hijaConSaldo.id)), id: 'dep-y', status: 'aprobado' })],
  // Mensaje 114: ningún perfil fijo registra pagos, tampoco de su propio cargo.
  ['pago de demostración', 'familia', mas('payments', pagoDemo('familia', cargoDe(hijaConSaldo.id)))],
  ['pago de demostración', 'alumno', mas('payments', pagoDemo('alumno', cargoAlumno))],
  ['pago de un cargo ajeno', 'familia', mas('payments', { ...pagoDemo('familia', cargoAjeno), id: 'pg-x' })],
  ['pago mayor al saldo', 'familia', mas('payments', { ...pagoDemo('familia', cargoDe(hijaConSaldo.id)), id: 'pg-y', amount: 9_999_999 })],
  ['pago sin marca de demostración', 'familia', mas('payments', { ...pagoDemo('familia', cargoDe(hijaConSaldo.id)), id: 'pg-z', reference: 'CAJA-1' })],
  ['mensaje a nombre de la docente', 'familia', mas('chatMessages', { ...chatDe('docente', 'cm-x') })],
  ['editar un mensaje', 'familia', edita('chatMessages', 'cm-d', { text: 'x' })],
  ...(otroHilo ? ([['escribir en otra conversación', 'familia', mas('chatMessages', { ...chatDe('familia', 'cm-y'), threadId: otroHilo.id })]] as [string, Perfil, unknown][]) : []),
  ...(otroMensaje ? ([['marcar visto en otra conversación', 'docente', edita('chatMessages', otroMensaje.id, { readAt: at })]] as [string, Perfil, unknown][]) : []),
]
const sinBitacora = async () => {
  const { audit, ...resto } = await leerTodo(ejecutor, escuela)
  return { resto, denegados: audit.filter((a) => a.kind === 'denegado').length, normales: audit.filter((a) => a.kind !== 'denegado') }
}
const antes = await sinBitacora()
for (const [que, p, op] of rechazados) assert.equal((await datos(quien[p].token, op)).status, 403, `${p}: ${que}`)
const despues = await sinBitacora()
assert.deepEqual(despues.resto, antes.resto, 'nada cambió')
assert.deepEqual(despues.normales, antes.normales, 'la bitácora anterior sigue igual')
assert.equal(despues.denegados - antes.denegados, rechazados.length, 'cada intento queda en la bitácora')
// Con la cuenta de Conekta conectada, el pago en línea lo registra el servidor.
await enEscuela(ejecutor, escuela, [{ text: `update "escuelas" set data = data || '{"conekta":{"estado":"conectada"}}'::jsonb where school_id = $1`, params: [escuela] }])
assert.equal((await datos(quien.familia.token, mas('payments', { ...pagoDemo('familia', cargoDe(hijaConSaldo.id)), id: 'pg-w' }))).status, 403)
// La dirección sigue sin cambios.
assert.equal((await datos(dir.token, edita('students', ajena.id, { firstName: 'Nombre' }))).status, 200)
ok(`${rechazados.length + 1} cambios fuera del perfil → 403, en la bitácora y sin cambiar datos; la dirección, como siempre`)
await pg.close()
