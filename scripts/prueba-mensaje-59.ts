/**
 * Mensaje 59 — el servidor impone el producto contratado en todas las rutas (espejo del Mensaje 51), con Postgres en
 * memoria (PGlite) y la API real, llamada directo (sin pasar por la interfaz). Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-59.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-59.mjs && node node_modules/.tmp/prueba-mensaje-59.mjs
 * Tres escuelas con LOS MISMOS datos (gestión y campus, como una escuela que pasó de «ambos» a otro producto):
 *   1. Lectura /api/datos: «base» no recibe cursos, materiales ni tareas/entregas de curso; «campus» no recibe gestión
 *      (Mensaje 51); «ambos» recibe exactamente lo de antes.
 *   2. Escritura /api/datos con «base»: todo cambio del campus (cursos, materiales, tareas de curso, meta del campus,
 *      lote mixto), de la dirección o de la docente → 403 y bitácora. Lo de gestión, como siempre.
 *   3. /api/cuenta con «base»: materiales del campus → 403 y bitácora; entregas de tareas de curso → 404 (no existen).
 *   4. /api/cuenta con «campus»: cobro, comprobantes, recibos, recordatorios, Conekta y respaldos → 403 y bitácora.
 *   5. «ambos»: todas esas rutas funcionan igual que antes. La demo pública sin sesión, igual.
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
import { filtrarCampus, sinCampus, soloProductoBase, TABLAS_CAMPUS_PRODUCTO } from '../api/_lib/campus'
import type { Course, CourseMaterial, Database, Homework, TableName } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_SIMULAR_PRUEBA: 'si' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date('2026-12-13T16:00:00Z') }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M59 ${++pasos}. ${m}`)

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
const limpio = (db: Database) => JSON.parse(JSON.stringify(db)) as Database
type Denegado = { id: string; detail: string; action: string }
const denegados = async (escuela: string): Promise<Denegado[]> =>
  (await enEscuela(ejecutor, escuela, [{ text: `select data from "audit" where school_id = $1 and data->>'kind' = 'denegado'`, params: [escuela] }]))[0]!.map(
    (f) => (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as Denegado,
  )
/** Los denegados nuevos desde `antes` (el reloj de la prueba es fijo: se comparan por id, no por fecha). */
const nuevosDesde = async (escuela: string, antes: Denegado[]) => {
  const vistos = new Set(antes.map((d) => d.id))
  return (await denegados(escuela)).filter((d) => !vistos.has(d.id))
}

log('Mensaje 59: el producto contratado se impone en el servidor (base, campus y ambos)')

type Producto = 'base' | 'campus' | 'ambos'
const registrar = async (nombre: string, correo: string, producto: Producto) => {
  const r = await cuenta<SesionPublica>('registro', { producto, escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Producto-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  // Mensaje 54: estas pruebas son de los derechos sin prueba de campus (como las escuelas de antes del Mensaje 54).
  await enEscuela(ejecutor, r.body.escuela.id, [{ text: `update "suscripcion_estado" set campus_prueba_fin = null where school_id = $1`, params: [r.body.escuela.id] }])
  const s = (await cuenta<SesionPublica>('sesion', undefined, r.body.token)).body
  assert.equal(s.escuela.producto, producto)
  return s
}
const invitar = async (admin: SesionPublica, tipo: string, referencia: string, correo: string) => {
  const inv = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas: [{ tipo, referencia, correo, nombre: correo.split('@')[0] }] }, admin.token)
  const liga = inv.body.resultados?.[0]?.liga
  assert.ok(liga, JSON.stringify(inv.body))
  const ac = await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Producto-2026', aceptaTerminos: true })
  assert.equal(ac.status, 200, JSON.stringify(ac.body))
  return ac.body
}

const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
const GESTION = NOMBRES_TABLAS.filter((t) => !TABLAS_CAMPUS_PRODUCTO.includes(t)) as TableName[]
const curso: Course = { id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: '2026-12-01T16:00:00Z' }
const material: CourseMaterial = { id: 'mat-1', courseId: curso.id, title: 'Video', kind: 'video', url: 'https://www.youtube.com/watch?v=DEMO0000000', createdAt: '2026-12-01T16:01:00Z', createdBy: 't-ana' }
const tareaCurso: Homework = { id: 'ta-curso', groupId: grupo, subjectId: materia, title: 'Tarea del curso', description: 'Campus', assignedDate: '2026-12-01', dueDate: '2026-12-20', teacherId: 't-ana', formats: ['texto'], courseId: curso.id }
const tareaGestion: Homework = { id: 'ta-gestion', groupId: grupo, subjectId: materia, title: 'Tarea de gestión', description: 'Sin curso', assignedDate: '2026-12-01', dueDate: '2026-12-20', teacherId: 't-ana', formats: ['texto'] }
const entrega = (id: string, homeworkId: string) => ({ id, homeworkId, studentId: 'al-1', version: 1, kind: 'texto', text: 'hecho', at: '2026-12-02T16:00:00Z', status: 'entregada', late: false })

/** Mismos datos en las tres: gestión (una fila en cada tabla), campus (curso, material, tarea y entrega de curso) y referencia. */
async function sembrar(s: SesionPublica) {
  const escuela = s.escuela.id
  await enEscuela(ejecutor, escuela, [
    insertarFilas(escuela, 'teachers', [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba', email: `ana.${escuela}@example.com`, phone: '', specialty: 'Español', active: true }]),
    insertarFilas(escuela, 'assignments', [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }]),
    insertarFilas(escuela, 'guardians', [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba', relation: 'Madre', email: '', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }]),
    insertarFilas(escuela, 'students', [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${escuela}` }]),
    ...GESTION.filter((t) => t !== 'cycles' && t !== 'periods' && t !== 'charges').map((t) => insertarFilas(escuela, t, [{ id: `x-${t}`, demo: 'Fila de gestión de prueba' }])),
    // El cargo con su forma completa: los recordatorios automáticos lo leen.
    insertarFilas(escuela, 'charges', [{ id: 'x-charges', studentId: 'al-1', conceptId: 'x-concepts', amount: 100, dueDate: '2026-12-20', status: 'pendiente' }]),
    insertarFilas(escuela, 'courses', [curso]),
    insertarFilas(escuela, 'courseMaterials', [material]),
    insertarFilas(escuela, 'homework', [tareaCurso, tareaGestion]),
    insertarFilas(escuela, 'homeworkSubmissions', [entrega('en-curso', tareaCurso.id), entrega('en-gestion', tareaGestion.id)]),
    { text: `update "escuelas" set data = data || $2::jsonb where school_id = $1`, params: [escuela, JSON.stringify({ bank: { banco: 'Banco DEMO', clabe: '000000000000000000', beneficiario: 'Prueba', referencia: 'Matrícula' } })] },
  ])
}

const C = await registrar('Colegio Solo Campus M59 (prueba)', 'dir@m59-campus.example.com', 'campus')
const A = await registrar('Colegio Ambos M59 (prueba)', 'dir@m59-ambos.example.com', 'ambos')
const B = await registrar('Colegio Base M59 (prueba)', 'dir@m59-base.example.com', 'base')
for (const s of [C, A, B]) await sembrar(s)
const anaB = await invitar(B, 'docente', 't-ana', 'ana@m59-base.example.com')
const reginaB = await invitar(B, 'alumno', 'al-1', 'regina@m59-base.example.com')
const martaB = await invitar(B, 'familia', 'tu-1', 'marta@m59-base.example.com')
const martaC = await invitar(C, 'familia', 'tu-1', 'marta@m59-campus.example.com')
const anaA = await invitar(A, 'docente', 't-ana', 'ana@m59-ambos.example.com')
const reginaA = await invitar(A, 'alumno', 'al-1', 'regina@m59-ambos.example.com')
ok('tres escuelas (base, campus, ambos) con los mismos datos de gestión y de campus; invitaciones funcionan en las tres')

// ── 1. Lectura
const VACIAS_CAMPUS = ['courses', 'courseMaterials'] as const
for (const [quien, s] of [['dirección', B], ['docente', anaB], ['alumna', reginaB], ['familia', martaB]] as const) {
  const db = (await datos(s.token)).body
  for (const t of NOMBRES_TABLAS) assert.ok(Array.isArray(db[t]), `base ${quien}: ${t} conserva su forma (arreglo)`)
  for (const t of VACIAS_CAMPUS) assert.deepEqual(db[t], [], `base ${quien}: ${t} llega vacío`)
  assert.deepEqual(db.homework.map((h) => h.id), [tareaGestion.id], `base ${quien}: solo la tarea de gestión`)
  assert.ok(db.homeworkSubmissions.every((e) => e.homeworkId === tareaGestion.id), `base ${quien}: sin entregas de tareas de curso`)
  assert.equal(db.meta.cicloCampus, undefined)
  const esperado = limpio(soloLoSuyo(soloProductoBase(filtrarPerfil(filtrarCampus(await leerTodo(ejecutor, B.escuela.id), s), s)), s))
  assert.deepEqual(limpio(db), esperado, `base ${quien}: lo de su perfil, menos lo del campus`)
}
const dirB = (await datos(B.token)).body
for (const t of GESTION.filter((t) => !['cycles', 'periods', 'notifications', 'chatThreads', 'chatMessages'].includes(t))) assert.ok((dirB[t] as unknown[]).length > 0, `base: ${t} (gestión) sí llega`)
assert.equal(dirB.meta.bank?.banco, 'Banco DEMO')
const dirC = (await datos(C.token)).body
for (const t of GESTION) assert.deepEqual(dirC[t], [], `campus: ${t} llega vacío (Mensaje 51)`)
assert.deepEqual(dirC.courses.map((c) => c.id), [curso.id])
assert.deepEqual(dirC.homework.map((h) => h.id), [tareaCurso.id])
for (const s of [A, anaA, reginaA]) {
  const db = limpio((await datos(s.token)).body)
  assert.deepEqual(db, limpio(soloLoSuyo(filtrarPerfil(filtrarCampus(await leerTodo(ejecutor, A.escuela.id), s), s), s)), `ambos: todo lo de su perfil (${s.perfil?.tipo})`)
  assert.deepEqual(db.courses.map((c) => c.id), [curso.id])
  assert.equal(db.homework.length, 2)
}
assert.equal((await datos(A.token)).body.meta.bank?.banco, 'Banco DEMO')
ok('lectura /api/datos: base (dirección, docente, alumna, familia) sin cursos, materiales ni tareas/entregas de curso y con toda su gestión; campus sin gestión; ambos, todo lo de cada perfil')

// ── 2. Escritura /api/datos con «base», directo por API
const antesB = await denegados(B.escuela.id)
const rechazosB: [string, SesionPublica, unknown][] = [
  ['crear curso (dirección)', B, { op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-2' }] }],
  ['crear curso con upsert (dirección)', B, { op: 'upsert', tabla: 'courses', filas: [{ ...curso, id: 'cur-3' }] }],
  ['crear curso (docente)', anaB, { op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-4' }] }],
  ['renombrar curso existente (dirección)', B, { op: 'update', tabla: 'courses', id: curso.id, cambios: { name: 'Otro' } }],
  ['borrar curso (dirección)', B, { op: 'remove', tabla: 'courses', id: curso.id }],
  ['agregar material (docente)', anaB, { op: 'insert', tabla: 'courseMaterials', filas: [{ ...material, id: 'mat-2' }] }],
  ['borrar material (dirección)', B, { op: 'remove', tabla: 'courseMaterials', id: material.id }],
  ['tarea en un curso (docente)', anaB, { op: 'insert', tabla: 'homework', filas: [{ ...tareaCurso, id: 'ta-x' }] }],
  ['cambiar tarea de curso (dirección)', B, { op: 'update', tabla: 'homework', id: tareaCurso.id, cambios: { title: 'otro' } }],
  ['borrar tarea de curso (dirección)', B, { op: 'remove', tabla: 'homework', id: tareaCurso.id }],
  ['mover tarea de gestión a un curso (dirección)', B, { op: 'update', tabla: 'homework', id: tareaGestion.id, cambios: { courseId: curso.id } }],
  ['ciclo del campus en la configuración (dirección)', B, { op: 'meta', cambios: { cicloCampus: 'c-campus' } }],
  ['lote mixto: cargo + curso (dirección)', B, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'charges', filas: [{ id: 'ch-lote', studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-20', status: 'pendiente' }] }, { op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-5' }] }] }],
]
for (const [que, s, op] of rechazosB) {
  const r = await datos(s.token, op)
  assert.equal(r.status, 403, `base, ${que}: ${JSON.stringify(r.body)}`)
  assert.match(r.body.error ?? '', /no tiene contratado el campus/)
}
const nuevosB = await nuevosDesde(B.escuela.id, antesB)
assert.equal(nuevosB.length, rechazosB.length, 'cada intento queda en la bitácora')
assert.ok(nuevosB.every((d) => d.action === 'Acceso denegado' && /sin tenerlo contratado/.test(d.detail)), JSON.stringify(nuevosB))
const despuesB = await leerTodo(ejecutor, B.escuela.id)
assert.deepEqual(despuesB.courses.map((c) => c.id), [curso.id], 'ningún curso se creó, cambió ni borró')
assert.equal(despuesB.courses[0]!.name, curso.name)
assert.equal(despuesB.courseMaterials.length, 1)
assert.ok(!despuesB.charges.some((c) => c.id === 'ch-lote'), 'el lote mixto no guardó nada')
assert.equal(despuesB.homework.find((h) => h.id === tareaGestion.id)?.courseId, undefined)
for (const [que, op] of [
  ['cargo', { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-1', studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-20', status: 'pendiente' }] }],
  ['tarea de gestión', { op: 'insert', tabla: 'homework', filas: [{ ...tareaGestion, id: 'ta-g2' }] }],
  ['cambiar tarea de gestión', { op: 'update', tabla: 'homework', id: tareaGestion.id, cambios: { title: 'otro' } }],
  ['banco en la configuración', { op: 'meta', cambios: { bank: { banco: 'Banco DEMO 2', clabe: '000000000000000000', beneficiario: 'Prueba', referencia: 'Matrícula' } } }],
  ['bitácora de la app', { op: 'insert', tabla: 'audit', filas: [{ id: 'lg-app-b', at: '2026-12-13T16:00:00Z', actorKey: 'admin:x', actorName: 'Dir', role: 'admin', action: 'Registró un cargo', detail: '', kind: 'cambio' }] }],
] as const)
  assert.equal((await datos(B.token, op)).status, 200, `base, ${que}`)
// «campus» (Mensaje 51) y «ambos», directo por API.
assert.equal((await datos(C.token, { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-c', studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-20', status: 'pendiente' }] })).status, 403, 'campus: cargo → 403')
assert.equal((await datos(C.token, { op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-c2' }] })).status, 200, 'campus: curso → 200')
for (const op of [
  { op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-a2' }] },
  { op: 'insert', tabla: 'homework', filas: [{ ...tareaCurso, id: 'ta-a2', courseId: 'cur-a2' }] },
  { op: 'update', tabla: 'homework', id: tareaGestion.id, cambios: { title: 'otro' } },
  { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-a', studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-20', status: 'pendiente' }] },
])
  assert.equal((await datos(A.token, op)).status, 200, `ambos: ${JSON.stringify(op).slice(0, 70)}`)
ok(`escritura /api/datos: base → ${rechazosB.length} cambios del campus (dirección y docente, insert/upsert/update/remove, meta y lote mixto) 403 + bitácora, sin guardar nada; su gestión, 200; campus y ambos como antes`)

// ── 3. /api/cuenta con «base»: materiales del campus → 403 + bitácora; entregas de curso → 404.
const antesB2 = await denegados(B.escuela.id)
const pdf = Buffer.from('%PDF-1.4\n% Material de prueba EDUGRID\n%%EOF\n')
const rutasCampusB: [string, () => Promise<Resp<unknown>>][] = [
  ['campus-material-iniciar (dirección)', () => cuenta('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'x.pdf' }, B.token)],
  ['campus-material-iniciar (docente)', () => cuenta('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'x.pdf' }, anaB.token)],
  ['campus-material-parte', () => cuenta('campus-material-parte', { id: 'adj-x', indice: 0, datos: pdf.toString('base64') }, anaB.token)],
  ['campus-material-terminar', () => cuenta('campus-material-terminar', { cursoId: curso.id, titulo: 'x', adjuntoId: 'adj-x' }, anaB.token)],
  ['campus-material-borrar', () => cuenta('campus-material-borrar', { materialId: material.id }, B.token)],
  ['campus-material-archivo (familia)', () => cuenta('campus-material-archivo', undefined, martaB.token, `?id=${material.id}`)],
]
for (const [que, f] of rutasCampusB) {
  const r = await f()
  assert.equal(r.status, 403, `base, ${que}: ${JSON.stringify(r.body)}`)
  assert.match(r.body.error ?? '', /no tiene contratado el campus/)
}
const nuevosB2 = await nuevosDesde(B.escuela.id, antesB2)
assert.equal(nuevosB2.length, rutasCampusB.length)
assert.ok(nuevosB2.every((d) => /sin tener contratado el campus virtual/.test(d.detail)))
assert.equal((await leerTodo(ejecutor, B.escuela.id)).courseMaterials.length, 1, 'el material sigue (no se borró)')
assert.equal((await cuenta('tarea-entregar', { tareaId: tareaCurso.id, alumnoId: 'al-1', formato: 'texto', texto: 'x' }, reginaB.token)).status, 404, 'tarea de curso no existe para base')
assert.equal((await cuenta('tarea-revisar', { entregaId: 'en-curso', comentario: 'x', calificacion: 9 }, anaB.token)).status, 404)
assert.equal((await cuenta('tarea-entrega-borrar', { entregaId: 'en-curso' }, B.token)).status, 404)
assert.equal((await cuenta('tarea-entregar', { tareaId: tareaGestion.id, alumnoId: 'al-1', formato: 'texto', texto: 'mi tarea' }, reginaB.token)).status, 201, 'las tareas de gestión, como siempre')
assert.equal((await cuenta('conekta', undefined, B.token)).status, 200, 'base: Conekta de la escuela, como siempre')
assert.equal((await cuenta('respaldo', undefined, B.token)).status, 200, 'base: respaldos, como siempre')
assert.equal((await cuenta('cobro-recordatorios', { hoy: '2026-12-13' }, B.token)).status, 200, 'base: recordatorios, como siempre')
ok(`/api/cuenta con base: ${rutasCampusB.length} rutas de materiales del campus → 403 + bitácora; entregas de tareas de curso → 404; cobro, Conekta, respaldos y tareas de gestión, 200`)

// ── 4. /api/cuenta con «campus»: rutas de gestión → 403 + bitácora (también la dirección).
const antesC = await denegados(C.escuela.id)
const comprobante = { nombre: 'c.png', tipo: 'image/png', datos: 'data:image/png;base64,iVBORw0KGgo=' }
const rutasGestionC: [string, () => Promise<Resp<unknown>>][] = [
  ['cobro-recibo', () => cuenta('cobro-recibo', { pagoId: 'x-payments' }, C.token)],
  ['cobro-recordatorios', () => cuenta('cobro-recordatorios', { hoy: '2026-12-13' }, C.token)],
  ['cobro-adjunto (subir, familia)', () => cuenta('cobro-adjunto', comprobante, martaC.token)],
  ['cobro-adjunto (ver)', () => cuenta('cobro-adjunto', undefined, C.token, '?id=x')],
  ['conekta', () => cuenta('conekta', undefined, C.token)],
  ['conekta-guardar', () => cuenta('conekta-guardar', { llavePublica: 'key_x', llavePrivada: 'key_y' }, C.token)],
  ['conekta-probar', () => cuenta('conekta-probar', {}, C.token)],
  ['conekta-borrar', () => cuenta('conekta-borrar', {}, C.token)],
  ['conekta-orden (familia)', () => cuenta('conekta-orden', { cargoId: 'x-charges', monto: 100, metodo: 'tarjeta' }, martaC.token)],
  ['conekta-confirmar (familia)', () => cuenta('conekta-confirmar', { ordenId: 'ord_x' }, martaC.token)],
  ['respaldo', () => cuenta('respaldo', undefined, C.token)],
  ['respaldo-ahora', () => cuenta('respaldo-ahora', {}, C.token)],
  ['respaldo-destino', () => cuenta('respaldo-destino', { destino: 'edugrid' }, C.token)],
  ['respaldo-restaurar', () => cuenta('respaldo-restaurar', { id: 'x', confirmacion: 'RESTAURAR' }, C.token)],
  ['respaldo-descargar', () => cuenta('respaldo-descargar', undefined, C.token, '?id=x')],
  ['respaldo-externa', () => cuenta('respaldo-externa', undefined, C.token)],
]
for (const [que, f] of rutasGestionC) {
  const r = await f()
  assert.equal(r.status, 403, `campus, ${que}: ${JSON.stringify(r.body)}`)
  assert.match(r.body.error ?? '', /solo el campus virtual/)
}
const nuevosC = await nuevosDesde(C.escuela.id, antesC)
assert.equal(nuevosC.length, rutasGestionC.length, 'cada intento queda en la bitácora')
assert.ok(nuevosC.every((d) => d.action === 'Acceso denegado' && /con solo el campus contratado/.test(d.detail)))
// Lo que sí es del campus (y de la cuenta) sigue funcionando.
const iniC = await cuenta<{ id: string }>('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'lectura.pdf' }, C.token)
assert.equal(iniC.status, 201, JSON.stringify(iniC.body))
assert.equal((await cuenta('suscripcion', undefined, C.token)).status, 200, 'campus: su suscripción (para pagar)')
ok(`/api/cuenta con campus: ${rutasGestionC.length} rutas de gestión (cobro, comprobantes, recibos, recordatorios, Conekta, respaldos) → 403 + bitácora; materiales del campus y suscripción, sí`)

// ── 5. «ambos»: todo como antes; demo pública sin sesión, igual.
const iniA = await cuenta<{ id: string }>('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'lectura.pdf' }, A.token)
assert.equal(iniA.status, 201, JSON.stringify(iniA.body))
assert.equal((await cuenta('campus-material-parte', { id: iniA.body.id, indice: 0, datos: pdf.toString('base64') }, A.token)).status, 200)
assert.equal((await cuenta('campus-material-terminar', { cursoId: curso.id, titulo: 'Lectura', adjuntoId: iniA.body.id }, A.token)).status, 201)
assert.equal((await cuenta('tarea-entregar', { tareaId: tareaCurso.id, alumnoId: 'al-1', formato: 'texto', texto: 'curso' }, reginaA.token)).status, 201, 'ambos: tarea de curso')
assert.equal((await cuenta('tarea-entregar', { tareaId: tareaGestion.id, alumnoId: 'al-1', formato: 'texto', texto: 'gestión' }, reginaA.token)).status, 201, 'ambos: tarea de gestión')
for (const accion of ['conekta', 'respaldo', 'respaldo-externa']) assert.equal((await cuenta(accion, undefined, A.token)).status, 200, `ambos: ${accion}`)
assert.equal((await cuenta('cobro-recordatorios', { hoy: '2026-12-13' }, A.token)).status, 200)
assert.equal((await denegados(A.escuela.id)).length, 0, 'ambos: ningún acceso denegado')
const publica = (await datos()).body
assert.deepEqual(limpio(publica), limpio(sinCampus(await leerTodo(ejecutor, 'demo'))), 'demo pública: igual que antes')
assert.equal((await datos(undefined, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 403, 'demo pública: sin campus (Mensaje 47)')
ok('ambos: materiales del campus, entregas de curso y de gestión, Conekta, respaldos y recordatorios funcionan, sin denegados; demo pública igual')

await pg.close()
log(`\nMensaje 59: ${pasos} comprobaciones en verde.`)
