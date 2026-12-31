/**
 * Mensaje 51 — filtrado por servidor de /api/datos para escuelas con solo el campus, con Postgres en memoria (PGlite)
 * y la API real. Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-51.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-51.mjs && node node_modules/.tmp/prueba-mensaje-51.mjs
 *   1. Solo campus, GET: las tablas de gestión llegan vacías (misma forma); cursos, materiales, tareas de curso y sus
 *      entregas, y los datos de referencia del aula, sí llegan. La configuración llega sin banco, cobro ni Conekta.
 *   2. Solo campus, el aula funciona: la docente crea curso, material y tarea; la alumna entrega; la docente califica;
 *      la familia solo consulta.
 *   3. Solo campus, POST a una tabla de gestión (también la dirección): 403 y queda en la bitácora.
 *   4. «ambos» y «base» reciben exactamente lo mismo que antes (filtrarCampus + filtrarDatos), y escriben igual.
 *   5. La demo pública sin sesión sigue igual (sinCampus).
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { enEscuela, insertarFilas, leerTodo } from '../api/_lib/servicio'
import { NOMBRES_TABLAS } from '../api/_lib/tablas'
import { soloLoSuyo } from '../api/_lib/roles'
import { filtrarPerfil } from '../api/_lib/perfiles'
import { filtrarCampus, sinCampus, TABLAS_CAMPUS_PRODUCTO } from '../api/_lib/campus'
import type { Course, CourseMaterial, Database, Homework, HomeworkSubmission, TableName } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_SIMULAR_PRUEBA: 'si' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date('2026-12-07T16:00:00Z') }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M51 ${++pasos}. ${m}`)

type Resp<T> = { status: number; body: T & { error?: string } }
const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, token?: string, query = ''): Promise<Resp<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const datos = async (token?: string, cuerpo?: unknown): Promise<Resp<Database>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}
const sinMetricas = (db: Database) => JSON.parse(JSON.stringify(db)) as Database

log('Mensaje 51: /api/datos filtrado por producto (solo campus)')

// ── Tres escuelas de prueba: solo campus, gestión + campus y solo gestión. Mismos datos en las tres.
const registrar = async (nombre: string, correo: string, producto: 'campus' | 'ambos' | 'base') => {
  const r = await cuenta<SesionPublica>('registro', { producto, escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Campus-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  // Mensaje 54: estas pruebas son de los derechos sin prueba de campus (como las escuelas de antes del Mensaje 54).
  await enEscuela(ejecutor, r.body.escuela.id, [{ text: `update "suscripcion_estado" set campus_prueba_fin = null where school_id = $1`, params: [r.body.escuela.id] }])
  const s = (await cuenta<SesionPublica>('sesion', undefined, r.body.token)).body
  assert.equal(s.escuela.producto, producto)
  return s
}
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
/** Gestión: una fila en CADA tabla fuera de la lista permitida, más una tarea y una entrega SIN curso. */
const GESTION = NOMBRES_TABLAS.filter((t) => !TABLAS_CAMPUS_PRODUCTO.includes(t)) as TableName[]
const tareaGestion: Homework = { id: 'ta-gestion', groupId: grupo, subjectId: materia, title: 'Tarea de gestión', description: 'Sin curso', assignedDate: '2026-12-07', dueDate: '2026-12-11', teacherId: 't-ana', formats: ['texto'] }
const entregaGestion = { id: 'en-gestion', homeworkId: tareaGestion.id, studentId: 'al-1', version: 1, kind: 'texto', text: 'gestión', at: '2026-12-07T16:00:00Z', status: 'entregada', late: false }
async function sembrar(s: SesionPublica) {
  const escuela = s.escuela.id
  await enEscuela(ejecutor, escuela, [
    insertarFilas(escuela, 'teachers', [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba', email: `ana.${escuela}@example.com`, phone: '', specialty: 'Español', active: true }]),
    insertarFilas(escuela, 'assignments', [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }]),
    insertarFilas(escuela, 'guardians', [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba', relation: 'Madre', email: '', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }]),
    insertarFilas(escuela, 'students', [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${escuela}` }]),
    ...GESTION.filter((t) => t !== 'cycles' && t !== 'periods').map((t) => insertarFilas(escuela, t, [{ id: `x-${t}`, demo: 'Fila de gestión de prueba' }])),
    insertarFilas(escuela, 'homework', [tareaGestion]),
    insertarFilas(escuela, 'homeworkSubmissions', [entregaGestion]),
  ])
  const r = await datos(s.token, { op: 'meta', cambios: { bank: { banco: 'Banco DEMO', clabe: '000000000000000000', beneficiario: 'Prueba', referencia: 'Matrícula' } } })
  // Con solo el campus ni la dirección puede guardar datos bancarios; para la prueba se ponen directo en la base.
  if (s.escuela.producto === 'campus') {
    assert.equal(r.status, 403)
    await enEscuela(ejecutor, escuela, [{ text: `update "escuelas" set data = data || $2::jsonb where school_id = $1`, params: [escuela, JSON.stringify({ bank: { banco: 'Banco DEMO', clabe: '000000000000000000', beneficiario: 'Prueba', referencia: 'Matrícula' } })] }])
  } else assert.equal(r.status, 200, JSON.stringify(r.body))
}
const invitar = async (admin: SesionPublica, tipo: string, referencia: string, correo: string) => {
  const inv = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas: [{ tipo, referencia, correo, nombre: correo.split('@')[0] }] }, admin.token)
  const liga = inv.body.resultados?.[0]?.liga
  assert.ok(liga, JSON.stringify(inv.body))
  const ac = await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Campus-2026', aceptaTerminos: true })
  assert.equal(ac.status, 200, JSON.stringify(ac.body))
  return ac.body
}

const C = await registrar('Colegio Solo Campus M51 (prueba)', 'dir@m51-campus.example.com', 'campus')
const A = await registrar('Colegio Ambos M51 (prueba)', 'dir@m51-ambos.example.com', 'ambos')
const B = await registrar('Colegio Base M51 (prueba)', 'dir@m51-base.example.com', 'base')
for (const s of [C, A, B]) await sembrar(s)
const ana = await invitar(C, 'docente', 't-ana', 'ana@m51-campus.example.com')
const regina = await invitar(C, 'alumno', 'al-1', 'regina@m51-campus.example.com')
const marta = await invitar(C, 'familia', 'tu-1', 'marta@m51-campus.example.com')
ok(`tres escuelas (campus, ambos, base) con los mismos datos: una fila en cada una de las ${GESTION.length} tablas de gestión, tarea y entrega sin curso`)

// ── 2. El aula funciona con solo el campus (antes del GET, para tener contenido del campus).
const curso: Course = { id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: '2026-12-07T16:00:00Z' }
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 200)
const video: CourseMaterial = { id: 'mat-v', courseId: curso.id, title: 'Video', kind: 'video', url: 'https://www.youtube.com/watch?v=DEMO0000000', createdAt: '2026-12-07T16:01:00Z', createdBy: 't-ana' }
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'courseMaterials', filas: [video] })).status, 200)
const pdf = Buffer.from('%PDF-1.4\n% Material de prueba EDUGRID\n%%EOF\n')
const ini = await cuenta<{ id: string }>('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'lectura.pdf' }, ana.token)
assert.equal(ini.status, 201, JSON.stringify(ini.body))
assert.equal((await cuenta('campus-material-parte', { id: ini.body.id, indice: 0, datos: pdf.toString('base64') }, ana.token)).status, 200)
const fin = await cuenta<CourseMaterial>('campus-material-terminar', { cursoId: curso.id, titulo: 'Lectura', adjuntoId: ini.body.id }, ana.token)
assert.equal(fin.status, 201, JSON.stringify(fin.body))
const tarea: Homework = { id: 'ta-c1', groupId: grupo, subjectId: materia, title: 'Escribe 5 sustantivos', description: 'En texto.', assignedDate: '2026-12-07', dueDate: '2026-12-11', teacherId: 't-ana', formats: ['texto'], courseId: curso.id }
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'homework', filas: [tarea] })).status, 200)
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'audit', filas: [{ id: 'lg-app-1', at: '2026-12-07T16:02:00Z', actorKey: 'docente:t-ana', actorName: 'Ana', role: 'docente', action: 'Dejó tarea en el campus', detail: tarea.title, kind: 'cambio' }] })).status, 200, 'la anotación que hace la app tras cada acción')
const ent = await cuenta<HomeworkSubmission>('tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'texto', texto: 'casa, perro, libro, mesa, sol' }, regina.token)
assert.equal(ent.status, 201, JSON.stringify(ent.body))
const rev = await cuenta<HomeworkSubmission>('tarea-revisar', { entregaId: ent.body.id, comentario: 'Muy bien', calificacion: 9 }, ana.token)
assert.equal(rev.status, 200, JSON.stringify(rev.body))
assert.equal((await cuenta('tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'texto', texto: 'por mi hija' }, marta.token)).status, 403, 'la familia solo consulta')
assert.equal((await cuenta('campus-material-archivo', undefined, marta.token, `?id=${encodeURIComponent(fin.body.id)}`)).status, 200)
ok('solo campus: la docente crea curso, video, PDF y tarea; la alumna entrega; la docente califica 9; la familia consulta y no entrega')

// ── 1. GET con solo el campus
/** Mensaje 115: la dirección no recibe el chat ni la campana de otras personas. */
const DE_CADA_QUIEN: TableName[] = ['notifications', 'chatThreads', 'chatMessages']
const VACIAS: TableName[] = ['gradeRecords', 'closures', 'attendance', 'concepts', 'charges', 'payments', 'reminders', 'paymentReceipts', 'paymentReviews', 'cards', 'invoices', 'announcements', 'receipts', 'events', 'notifications', 'checkins', 'studentUpdates', 'chatThreads', 'chatMessages', 'audit', 'schedule', 'rooms']
const completo = await leerTodo(ejecutor, C.escuela.id)
for (const t of VACIAS) assert.ok((completo[t] as unknown[]).length > 0, `en la base sí hay ${t}`)
for (const [quien, s] of [['dirección', C], ['docente', ana], ['alumna', regina], ['familia', marta]] as const) {
  const db = (await datos(s.token)).body
  for (const t of NOMBRES_TABLAS) assert.ok(Array.isArray(db[t]), `${quien}: ${t} conserva su forma (arreglo)`)
  for (const t of [...VACIAS, ...GESTION]) assert.deepEqual(db[t], [], `${quien}: ${t} llega vacío`)
  assert.deepEqual(db.homework.map((h) => h.id), [tarea.id], `${quien}: solo la tarea del curso`)
  assert.deepEqual(db.homeworkSubmissions.map((e) => e.id), [ent.body.id], `${quien}: solo la entrega de la tarea del curso`)
  assert.equal(db.homeworkSubmissions[0]!.score, 9)
  assert.deepEqual(db.courses.map((c) => c.id), [curso.id])
  assert.equal(db.courseMaterials.length, 2)
  for (const t of ['groups', 'grades', 'subjects', 'teachers', 'assignments', 'students', 'guardians'] as const) assert.ok(db[t].length > 0, `${quien}: ${t} (referencia del aula)`)
  // El personal es de la pantalla «Usuarios y roles» de la dirección: los demás perfiles no lo reciben (perfiles.ts).
  assert.equal(db.staff.length > 0, quien === 'dirección', `${quien}: personal`)
  assert.equal(db.meta.bank, undefined, `${quien}: sin datos bancarios`)
  assert.equal(db.meta.cobro, undefined)
  assert.equal(db.meta.cfdiConfig?.rfcEmisor ?? '', '')
  assert.ok(db.meta.school, `${quien}: nombre de la escuela`)
}
ok(`solo campus GET (dirección, docente, alumna y familia): las ${GESTION.length} tablas de gestión y la tarea/entrega sin curso llegan vacías; cursos, materiales, tarea de curso, su entrega y la referencia del aula sí`)

// ── 3. POST a gestión con solo el campus → 403 + bitácora (incluida la dirección).
const denegados = async () => (await enEscuela(ejecutor, C.escuela.id, [{ text: `select data from "audit" where school_id = $1 and data->>'kind' = 'denegado'`, params: [C.escuela.id] }]))[0]!.map((f) => (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as { detail: string; action: string })
const antes = (await denegados()).length
const rechazos: [string, SesionPublica, unknown][] = [
  ['cargo (dirección)', C, { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-1', studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-10', status: 'pendiente' }] }],
  ['asistencia (dirección)', C, { op: 'insert', tabla: 'attendance', filas: [{ id: 'at-1', studentId: 'al-1', date: '2026-12-07', status: 'presente' }] }],
  ['calificación oficial (dirección)', C, { op: 'insert', tabla: 'gradeRecords', filas: [{ id: 'gr-1', studentId: 'al-1', subjectId: materia, periodId: 'p1', score: 10 }] }],
  ['aviso (dirección)', C, { op: 'insert', tabla: 'announcements', filas: [{ id: 'av-1', title: 'Aviso' }] }],
  ['factura (dirección)', C, { op: 'remove', tabla: 'invoices', id: 'x-invoices' }],
  ['bitácora: cambiar (dirección)', C, { op: 'update', tabla: 'audit', id: 'lg-app-1', cambios: { detail: 'otro' } }],
  ['lote mixto (dirección)', C, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-2' }] }, { op: 'insert', tabla: 'payments', filas: [{ id: 'pg-1' }] }] }],
  ['tarea sin curso (docente)', ana, { op: 'insert', tabla: 'homework', filas: [{ ...tarea, id: 'ta-x', courseId: undefined }] }],
  ['cambiar tarea de gestión (dirección)', C, { op: 'update', tabla: 'homework', id: tareaGestion.id, cambios: { title: 'otro' } }],
  ['sacar tarea de su curso (dirección)', C, { op: 'update', tabla: 'homework', id: tarea.id, cambios: { title: 'x' }, quitar: ['courseId'] }],
  ['cobro en la configuración (dirección)', C, { op: 'meta', cambios: { cobro: { metodos: { tarjeta: true }, alumnosPagan: false } } }],
]
for (const [que, s, op] of rechazos) {
  const r = await datos(s.token, op)
  assert.equal(r.status, 403, `${que}: ${JSON.stringify(r.body)}`)
  assert.match(r.body.error ?? '', /solo el campus/)
}
const nuevos = (await denegados()).slice(antes)
assert.equal(nuevos.length, rechazos.length, 'cada intento queda en la bitácora')
assert.ok(nuevos.every((d) => d.action === 'Acceso denegado' && /solo el campus contratado/.test(d.detail)))
assert.equal(((await leerTodo(ejecutor, C.escuela.id)).courses ?? []).length, 1, 'el lote mixto no guardó nada')
assert.equal((await cuenta('tarea-entregar', { tareaId: tareaGestion.id, alumnoId: 'al-1', formato: 'texto', texto: 'x' }, regina.token)).status, 404, 'una tarea de gestión no existe para solo campus')
assert.equal((await cuenta('tarea-revisar', { entregaId: entregaGestion.id, comentario: 'x' }, C.token)).status, 404)
// Lo que sí es del campus (y de su pantalla «Usuarios y roles») se sigue guardando.
assert.equal((await datos(C.token, { op: 'meta', cambios: { branding: { nombreCorto: 'M51' } } })).status, 200, 'marca de la escuela')
assert.equal((await datos(C.token, { op: 'insert', tabla: 'staffRoles', filas: [{ id: 'rol-1', nombre: 'Coordinación', permisos: { tareas: 'total' } }] })).status, 200)
assert.equal((await datos(ana.token, { op: 'update', tabla: 'teachers', id: 't-ana', cambios: { profilePhoto: null } })).status, 200, 'su avatar en «Mi perfil»')
ok(`solo campus POST: ${rechazos.length} cambios de gestión (cargos, asistencia, calificaciones, avisos, facturas, bitácora, tareas sin curso, cobro) → 403 y cada uno en la bitácora; las entregas de tareas sin curso → 404; marca, roles y avatar sí`)

// ── 4. ambos y base: exactamente lo mismo que antes.
for (const s of [A, B]) {
  const db = sinMetricas((await datos(s.token)).body)
  const esperado = sinMetricas(soloLoSuyo(filtrarCampus(await leerTodo(ejecutor, s.escuela.id), s), s))
  assert.deepEqual(db, esperado, `${s.escuela.producto}: misma respuesta que antes del Mensaje 51`)
  for (const t of VACIAS) if (!DE_CADA_QUIEN.includes(t)) assert.ok((db[t] as unknown[]).length > 0, `${s.escuela.producto}: ${t} llega`)
  assert.ok(db.homework.some((h) => h.id === tareaGestion.id))
  assert.equal(db.meta.bank?.banco, 'Banco DEMO')
  for (const op of [
    { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-1', studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-10', status: 'pendiente' }] },
    { op: 'insert', tabla: 'homework', filas: [{ ...tareaGestion, id: 'ta-2' }] },
    { op: 'update', tabla: 'homework', id: tareaGestion.id, cambios: { title: 'otro' } },
  ])
    assert.equal((await datos(s.token, op)).status, 200, `${s.escuela.producto}: ${JSON.stringify(op).slice(0, 60)}`)
}
const anaA = await invitar(A, 'docente', 't-ana', 'ana@m51-ambos.example.com')
assert.deepEqual(sinMetricas((await datos(anaA.token)).body), sinMetricas(filtrarPerfil(filtrarCampus(await leerTodo(ejecutor, A.escuela.id), anaA), anaA)), 'docente de ambos: lo de su perfil')
ok('«ambos» y «base»: la dirección recibe exactamente lo de antes (todas las tablas, banco), la docente lo de su perfil, y la dirección escribe cargos y tareas sin curso como siempre')

// ── 5. Demo pública sin sesión: sinCampus, como hoy.
const publica = (await datos()).body
assert.equal(publica.courses.length, 0)
assert.ok(publica.charges.length > 0 && publica.attendance.length > 0, 'la demo pública trae su gestión')
assert.deepEqual(sinMetricas(publica), sinMetricas(sinCampus(await leerTodo(ejecutor, 'demo'))))
ok('demo pública sin sesión: igual que antes (gestión completa, nada del campus)')

await pg.close()
log(`\nMensaje 51: ${pasos} comprobaciones en verde.`)
