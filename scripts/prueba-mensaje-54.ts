/**
 * Mensaje 54 — campus virtual en prueba de 30 días al dar de alta una escuela, con Postgres en memoria (PGlite), la API
 * real y Conekta SIMULADO (nunca llama a internet; llaves inventadas). Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-54.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-54.mjs && node node_modules/.tmp/prueba-mensaje-54.mjs
 * Los tres momentos, con dos escuelas:
 *   A «gestión + campus» que no paga nada durante la prueba, y B «solo gestión» que paga la gestión durante la prueba.
 *   1. EN PRUEBA: el alta deja el campus en prueba 30 días (sin pago ni datos de pago); funciona completo en las dos
 *      (curso, materiales, tarea, entrega y calificación); la dirección ve los días y los avisos de 7 días y 1 día.
 *   2. VENCIDA: solo lectura real, verificada por API directa (403 + bitácora + mensaje claro) en /api/datos y en
 *      /api/cuenta (materiales, entregas, revisión y borrado), para dirección, docente y alumna. Todo se consulta.
 *      La gestión contratada de B sigue intacta. A (sin nada pagado) entra solo al campus en lectura y a la suscripción.
 *   3. REACTIVADA: A contrata gestión + campus; B añade el campus (prorrateado). El campus vuelve al instante con
 *      todo lo creado intacto.
 *   4. Precio del campus: $3.50 por alumno al mes con IVA; anual 12 meses, sin 10x ni 50 % Fundador.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import { enEscuela, insertarFilas } from '../api/_lib/servicio'
import type { Course, CourseMaterial, Database, Homework, HomeworkSubmission } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { EstadoContratacion, PanelSuscripcion, ResultadoCambioCampus, ResultadoContratacion } from '../src/lib/suscripcion'
import { DOCUMENTOS_ACEPTABLES, hashDocumento } from '../src/data/legal'
import { TERMINOS_VERSION } from '../src/lib/legal'
import { cotizar } from '../src/lib/planes'
import { cotizarProducto, rutaPermitida, RUTA_CAMPUS } from '../src/lib/productos'
import { avisoDe, estadoCampusPrueba, MENSAJE_CAMPUS_VENCIDO } from '../src/lib/campusPrueba'

const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M54 ${++pasos}. ${m}`)
const DIA = 86_400_000

log('Mensaje 54: campus virtual en prueba de 30 días')

// ───────────── 0. Reglas puras ─────────────
const alta = new Date('2026-12-13T16:00:00Z')
const fin = new Date(alta.getTime() + 30 * DIA)
assert.equal(estadoCampusPrueba(null, false, alta), null, 'escuela de antes del Mensaje 54: sin prueba de campus')
assert.deepEqual(estadoCampusPrueba(fin, false, alta), { estado: 'prueba', pruebaFinAt: fin.toISOString(), diasRestantes: 30, soloLectura: false, aviso: null })
assert.equal(estadoCampusPrueba(fin, false, new Date(fin.getTime() - 8 * DIA))?.aviso, null)
assert.equal(estadoCampusPrueba(fin, false, new Date(fin.getTime() - 7 * DIA))?.aviso, '7d')
assert.equal(estadoCampusPrueba(fin, false, new Date(fin.getTime() - 2 * DIA))?.aviso, '7d')
assert.equal(estadoCampusPrueba(fin, false, new Date(fin.getTime() - DIA))?.aviso, '1d')
assert.deepEqual(estadoCampusPrueba(fin, false, fin), { estado: 'vencida', pruebaFinAt: fin.toISOString(), diasRestantes: 0, soloLectura: true, aviso: 'vencida' })
assert.deepEqual(estadoCampusPrueba(fin, true, new Date(fin.getTime() + DIA)), { estado: 'contratado', pruebaFinAt: fin.toISOString(), diasRestantes: null, soloLectura: false, aviso: null })
assert.equal(avisoDe('contratado', 1), null)
ok('reglas: prueba 30 días naturales; avisos desde 7 días, el último día y al vencer; vencida = solo lectura; pagado = contratado')

// Precio del campus al contratar (no cambia la gestión).
for (const n of [1, 30, 100, 501]) {
  assert.equal(Math.round(cotizarProducto(n, 'mensual', 'campus').total * 100), n * 350, `${n}: $3.50 por alumno al mes`)
  assert.equal(Math.round(cotizarProducto(n, 'anual', 'campus').total * 100), n * 350 * 12, `${n}: anual = 12 meses`)
  assert.equal(Math.round(cotizarProducto(n, 'anual', 'campus', true).total * 100), n * 350 * 12, `${n}: sin 50 % Fundador`)
  assert.equal(Math.round(cotizarProducto(n, 'anual', 'ambos').total * 100), Math.round(cotizar(n, 'anual').total * 100) + n * 350 * 12, `${n}: ambos = gestión intacta + 12 meses de campus`)
  const c = cotizarProducto(n, 'mensual', 'campus')
  assert.equal(Math.round((c.subtotal + c.iva) * 100), n * 350, `${n}: IVA incluido`)
}
ok('precio al contratar: campus $3.50 por alumno al mes con IVA incluido; anual 12 meses, sin 10x ni 50 % Fundador; la gestión no cambia')

// ───────────── API ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = alta.getTime()
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables: { CONEKTA_PRIVATE_KEY: 'key_test_PRIVm54inventada0001', VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm54inventada0001', EDUGRID_SIMULAR_PRUEBA: 'si' },
  ahora: () => new Date(reloj),
  conekta: conektaSimulado(),
}
const BASE = 'https://edugrid.test/api'
type Resp<T> = { status: number; body: T & { error?: string; campus?: string } }
const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, token?: string, query = ''): Promise<Resp<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.54', 'user-agent': 'prueba-m54' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string; campus?: string } }
}
const datos = async (token: string, cuerpo?: unknown): Promise<Resp<Database>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${token}` }
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string; campus?: string } }
}
const CLAVE = 'Campus-2026-ok'
const registrar = async (nombre: string, correo: string, producto: 'ambos' | 'base') => {
  const r = await cuenta<SesionPublica>('registro', { producto, escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: CLAVE }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}
/** Las sesiones duran 14 días: al adelantar el reloj se vuelve a entrar con correo y contraseña. */
const entrar = async (correo: string, s: SesionPublica) => {
  const r = await cuenta<{ sesion: SesionPublica }>('iniciar', { correo, contrasena: CLAVE, subdominio: s.escuela.subdominio })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body.sesion
}
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
async function sembrar(s: SesionPublica) {
  const e = s.escuela.id
  await enEscuela(ejecutor, e, [
    insertarFilas(e, 'teachers', [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba', email: `ana.${e}@example.com`, phone: '', specialty: 'Español', active: true }]),
    insertarFilas(e, 'assignments', [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }]),
    insertarFilas(e, 'guardians', [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba', relation: 'Madre', email: '', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }]),
    insertarFilas(e, 'students', [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${e}` }]),
  ])
}
const invitar = async (admin: SesionPublica, tipo: string, referencia: string, correo: string) => {
  const inv = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas: [{ tipo, referencia, correo, nombre: correo.split('@')[0] }] }, admin.token)
  const liga = inv.body.resultados?.[0]?.liga
  assert.ok(liga, JSON.stringify(inv.body))
  const ac = await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: CLAVE, aceptaTerminos: true })
  assert.equal(ac.status, 200, JSON.stringify(ac.body))
  return { correo, sesion: ac.body }
}
const scroll = { alFinal: true, scrollTop: 1700, clientHeight: 300, scrollHeight: 2000, msLectura: 4000 }
const aceptar = async () => Promise.all(DOCUMENTOS_ACEPTABLES.map(async (documento) => ({ documento, version: TERMINOS_VERSION, hash: await hashDocumento(documento), scroll })))
const contratar = async (tok: string, plan: 'mensual' | 'anual') => {
  const est = await cuenta<EstadoContratacion>('contratar', undefined, tok)
  assert.equal(est.status, 200, JSON.stringify(est.body))
  reloj += 10_000
  const r = await cuenta<{ ordenId: string }>('contratar-orden', { plan, lectura: est.body.lectura, ...(est.body.aceptacionVigente ? {} : { aceptaciones: await aceptar() }) }, tok)
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const c = await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: r.body.ordenId }, tok)
  assert.equal(c.body.estado, 'pagado', JSON.stringify(c.body))
  return { est: est.body, pago: c.body.pago! }
}
const denegados = async (escuela: string) =>
  (await enEscuela(ejecutor, escuela, [{ text: `select data from "audit" where school_id = $1 and data->>'kind' = 'denegado'`, params: [escuela] }]))[0]!.map((f) => (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as { detail: string; actorKey: string })

// ── 1. EN PRUEBA
let A = await registrar('Colegio Ambos M54 (prueba)', 'dir@m54-ambos.example.com', 'ambos')
let B = await registrar('Colegio Base M54 (prueba)', 'dir@m54-base.example.com', 'base')
for (const s of [A, B]) {
  assert.equal(s.escuela.campus?.estado, 'prueba')
  assert.equal(s.escuela.campus?.diasRestantes, 30)
  assert.equal(s.escuela.campus?.soloLectura, false)
  assert.equal(s.escuela.campus?.pruebaFinAt, new Date(reloj + 30 * DIA).toISOString(), '30 días naturales desde el alta')
  assert.equal(s.escuela.producto, 'ambos', 'el campus se ve en prueba aunque se haya elegido solo gestión')
  assert.equal(rutaPermitida(s.escuela.producto, RUTA_CAMPUS), true)
  assert.equal(s.escuela.suscripcion ?? null, null, 'sin cobro ni datos de pago')
  const [pagos] = await enEscuela(ejecutor, s.escuela.id, [{ text: `select count(*)::int as n from "suscripciones" where school_id = $1`, params: [s.escuela.id] }])
  assert.equal(pagos![0]!.n, 0)
}
const [estB] = await enEscuela(ejecutor, B.escuela.id, [{ text: `select producto from "suscripcion_estado" where school_id = $1`, params: [B.escuela.id] }])
assert.equal(estB![0]!.producto, 'base', 'el derecho contratado de B sigue en solo gestión: el campus es prueba')
ok('alta: las dos escuelas nacen con el campus en prueba 30 días naturales, sin cobro ni datos de pago; B (solo gestión) también lo ve')

interface Aula { admin: SesionPublica; ana: SesionPublica; regina: SesionPublica; anaCorreo: string; reginaCorreo: string; curso: Course; tarea: Homework; materialArchivo: CourseMaterial; entrega: HomeworkSubmission }
async function armarAula(s: SesionPublica, sufijo: string): Promise<Aula> {
  await sembrar(s)
  const ana = await invitar(s, 'docente', 't-ana', `ana@m54-${sufijo}.example.com`)
  const regina = await invitar(s, 'alumno', 'al-1', `regina@m54-${sufijo}.example.com`)
  const curso: Course = { id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: new Date(reloj).toISOString() }
  assert.equal((await datos(ana.sesion.token, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 200)
  const video: CourseMaterial = { id: 'mat-v', courseId: curso.id, title: 'Video', kind: 'video', url: 'https://www.youtube.com/watch?v=DEMO0000000', createdAt: new Date(reloj).toISOString(), createdBy: 't-ana' }
  assert.equal((await datos(ana.sesion.token, { op: 'insert', tabla: 'courseMaterials', filas: [video] })).status, 200)
  const pdf = Buffer.from('%PDF-1.4\n% Material de prueba EDUGRID\n%%EOF\n')
  const ini = await cuenta<{ id: string }>('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'lectura.pdf' }, ana.sesion.token)
  assert.equal(ini.status, 201, JSON.stringify(ini.body))
  assert.equal((await cuenta('campus-material-parte', { id: ini.body.id, indice: 0, datos: pdf.toString('base64') }, ana.sesion.token)).status, 200)
  const mat = await cuenta<CourseMaterial>('campus-material-terminar', { cursoId: curso.id, titulo: 'Lectura', adjuntoId: ini.body.id }, ana.sesion.token)
  assert.equal(mat.status, 201, JSON.stringify(mat.body))
  const tarea: Homework = { id: 'ta-c1', groupId: grupo, subjectId: materia, title: 'Escribe 5 sustantivos', description: 'En texto.', assignedDate: '2026-12-13', dueDate: '2027-02-26', teacherId: 't-ana', formats: ['texto'], courseId: curso.id }
  assert.equal((await datos(ana.sesion.token, { op: 'insert', tabla: 'homework', filas: [tarea] })).status, 200)
  const ent = await cuenta<HomeworkSubmission>('tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'texto', texto: 'casa, perro, libro, mesa, sol' }, regina.sesion.token)
  assert.equal(ent.status, 201, JSON.stringify(ent.body))
  const rev = await cuenta<HomeworkSubmission>('tarea-revisar', { entregaId: ent.body.id, comentario: 'Muy bien', calificacion: 9 }, ana.sesion.token)
  assert.equal(rev.status, 200, JSON.stringify(rev.body))
  return { admin: s, ana: ana.sesion, regina: regina.sesion, anaCorreo: ana.correo, reginaCorreo: regina.correo, curso, tarea, materialArchivo: mat.body, entrega: ent.body }
}
const aulaA = await armarAula(A, 'ambos')
const aulaB = await armarAula(B, 'base')
ok('en prueba el campus funciona completo en las dos: la docente crea curso, video, PDF y tarea; la alumna entrega; la docente califica 9')

// B paga la gestión durante la prueba (sin campus): la prueba del campus sigue corriendo.
reloj += 2 * DIA
B = await entrar('dir@m54-base.example.com', B)
const pagoB = await contratar(B.token, 'mensual')
assert.equal(pagoB.pago.producto, 'base')
assert.equal(pagoB.pago.campus, 0, 'pagar la gestión no cobra el campus en prueba')
B = await entrar('dir@m54-base.example.com', B)
assert.equal(B.escuela.suscripcion?.estado, 'activa')
assert.deepEqual([B.escuela.campus?.estado, B.escuela.campus?.diasRestantes, B.escuela.producto], ['prueba', 28, 'ambos'])
ok('B contrata solo la gestión durante la prueba: se cobra solo la gestión y el campus sigue en prueba (28 días)')

// Avisos a la dirección: 7 días, 1 día y al vencer (en la plataforma; sin correos).
reloj = alta.getTime() + 23 * DIA
A = await entrar('dir@m54-ambos.example.com', A)
assert.deepEqual([A.escuela.campus?.diasRestantes, A.escuela.campus?.aviso], [7, '7d'])
reloj = alta.getTime() + 29.5 * DIA
A = await entrar('dir@m54-ambos.example.com', A)
assert.deepEqual([A.escuela.campus?.diasRestantes, A.escuela.campus?.aviso], [1, '1d'])
ok('avisos de la dirección en la sesión: faltando 7 días («7d») y el último día («1d»)')

// ── 2. VENCIDA
reloj = alta.getTime() + 30 * DIA + 3_600_000
B = await entrar('dir@m54-base.example.com', B)
assert.deepEqual([B.escuela.campus?.estado, B.escuela.campus?.soloLectura, B.escuela.campus?.aviso, B.escuela.pruebaVencida, B.escuela.producto], ['vencida', true, 'vencida', false, 'ambos'])
const anaB = await entrar(aulaB.anaCorreo, aulaB.ana)
const reginaB = await entrar(aulaB.reginaCorreo, aulaB.regina)
// Se consulta todo lo creado (dirección, docente y alumna).
for (const [quien, s] of [['dirección', B], ['docente', anaB], ['alumna', reginaB]] as const) {
  const db = await datos(s.token)
  assert.equal(db.status, 200, `${quien}: ${JSON.stringify(db.body).slice(0, 200)}`)
  assert.deepEqual(db.body.courses.map((c) => c.id), ['cur-1'], quien)
  assert.equal(db.body.courseMaterials.length, 2, quien)
  assert.deepEqual(db.body.homework.filter((h) => h.courseId).map((h) => h.id), ['ta-c1'], quien)
  assert.equal(db.body.homeworkSubmissions.find((e) => e.id === aulaB.entrega.id)?.score, 9, quien)
}
assert.equal((await cuenta('campus-material-archivo', undefined, reginaB.token, `?id=${encodeURIComponent(aulaB.materialArchivo.id)}`)).status, 200, 'el PDF del curso se sigue abriendo')
const antesB = (await denegados(B.escuela.id)).length
const rechazosDatos: [string, SesionPublica, unknown][] = [
  ['crear curso (dirección)', B, { op: 'insert', tabla: 'courses', filas: [{ ...aulaB.curso, id: 'cur-2' }] }],
  ['cambiar curso (docente)', anaB, { op: 'update', tabla: 'courses', id: 'cur-1', cambios: { name: 'Otro nombre' } }],
  ['borrar curso (dirección)', B, { op: 'remove', tabla: 'courses', id: 'cur-1' }],
  ['agregar material (docente)', anaB, { op: 'insert', tabla: 'courseMaterials', filas: [{ id: 'mat-x', courseId: 'cur-1', title: 'Otro', kind: 'texto', text: 'Hola', createdAt: '2027-01-12', createdBy: 't-ana' }] }],
  ['cambiar material (docente)', anaB, { op: 'update', tabla: 'courseMaterials', id: 'mat-v', cambios: { title: 'Otro' } }],
  ['quitar material (dirección)', B, { op: 'remove', tabla: 'courseMaterials', id: 'mat-v' }],
  ['dejar tarea en el curso (docente)', anaB, { op: 'insert', tabla: 'homework', filas: [{ ...aulaB.tarea, id: 'ta-c2' }] }],
  ['cambiar tarea del curso (docente)', anaB, { op: 'update', tabla: 'homework', id: 'ta-c1', cambios: { title: 'Otro' } }],
  ['reescribir tarea del curso sin courseId (docente)', anaB, { op: 'upsert', tabla: 'homework', filas: [{ ...aulaB.tarea, courseId: undefined, title: 'Sin curso' }] }],
  ['borrar tarea del curso (dirección)', B, { op: 'remove', tabla: 'homework', id: 'ta-c1' }],
  ['lote mixto gestión + campus (dirección)', B, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'announcements', filas: [{ id: 'av-1', title: 'Aviso' }] }, { op: 'insert', tabla: 'courses', filas: [{ ...aulaB.curso, id: 'cur-3' }] }] }],
]
for (const [que, s, op] of rechazosDatos) {
  const r = await datos(s.token, op)
  assert.equal(r.status, 403, `${que}: ${JSON.stringify(r.body)}`)
  assert.equal(r.body.error, MENSAJE_CAMPUS_VENCIDO, que)
  assert.equal(r.body.campus, 'solo-lectura', que)
}
const rechazosCuenta: [string, string, SesionPublica, unknown][] = [
  ['subir material en archivo (docente)', 'campus-material-iniciar', anaB, { cursoId: 'cur-1', tipo: 'application/pdf', tamano: 30, nombre: 'otra.pdf' }],
  ['terminar material en archivo (docente)', 'campus-material-terminar', anaB, { cursoId: 'cur-1', titulo: 'Otra', adjuntoId: 'adj-x' }],
  ['borrar material en archivo (dirección)', 'campus-material-borrar', B, { materialId: aulaB.materialArchivo.id }],
  ['entregar la tarea del curso (alumna)', 'tarea-entregar', reginaB, { tareaId: 'ta-c1', alumnoId: 'al-1', formato: 'texto', texto: 'otra vez' }],
  ['subir archivo de entrega (alumna)', 'tarea-archivo-iniciar', reginaB, { tareaId: 'ta-c1', alumnoId: 'al-1', formato: 'foto', tipo: 'image/png', tamano: 100, nombre: 'x.png' }],
  ['calificar la entrega (docente)', 'tarea-revisar', anaB, { entregaId: aulaB.entrega.id, comentario: 'Cambio', calificacion: 10 }],
  ['borrar la entrega (dirección)', 'tarea-entrega-borrar', B, { entregaId: aulaB.entrega.id, motivo: 'prueba' }],
]
for (const [que, accion, s, cuerpo] of rechazosCuenta) {
  const r = await cuenta(accion, cuerpo, s.token)
  assert.equal(r.status, 403, `${que}: ${JSON.stringify(r.body)}`)
  assert.equal(r.body.error, MENSAJE_CAMPUS_VENCIDO, que)
}
const nuevosB = (await denegados(B.escuela.id)).slice(antesB)
assert.equal(nuevosB.length, rechazosDatos.length + rechazosCuenta.length, 'cada intento quedó en la bitácora')
assert.ok(nuevosB.every((d) => /prueba del campus vencida \(solo lectura\)/.test(d.detail)), JSON.stringify(nuevosB))
assert.ok(nuevosB.some((d) => d.actorKey === 'docente:t-ana') && nuevosB.some((d) => d.actorKey === 'alumno:al-1'))
const dbB = (await datos(B.token)).body
assert.deepEqual([dbB.courses.length, dbB.courseMaterials.length, dbB.homework.filter((h) => h.courseId).length, dbB.homeworkSubmissions.find((e) => e.id === aulaB.entrega.id)?.score], [1, 2, 1, 9], 'nada cambió')
ok(`vencida (B): solo lectura real por API directa: ${rechazosDatos.length} cambios por /api/datos y ${rechazosCuenta.length} por /api/cuenta → 403 con mensaje claro y bitácora; todo se consulta (dirección, docente y alumna)`)

// La gestión contratada de B sigue intacta.
assert.equal((await datos(B.token, { op: 'insert', tabla: 'students', filas: [{ id: 'al-2', firstName: 'Luis', lastName: 'Prueba', birthDate: '2019-02-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-2', status: 'activo', createdAt: '2027-01-12T12:00:00Z', qrCode: 'qr-m54-2' }] })).status, 200)
assert.equal((await datos(B.token, { op: 'insert', tabla: 'announcements', filas: [{ id: 'av-g', title: 'Aviso de gestión' }] })).status, 200)
assert.equal((await datos(B.token, { op: 'meta', cambios: { bank: { banco: 'Banco DEMO', clabe: '000000000000000000', beneficiario: 'Prueba', referencia: 'Matrícula' } } })).status, 200)
const tareaGestion: Homework = { id: 'ta-g1', groupId: grupo, subjectId: materia, title: 'Tarea de gestión', description: 'Sin curso', assignedDate: '2027-01-12', dueDate: '2027-02-20', teacherId: 't-ana', formats: ['texto'] }
assert.equal((await datos(anaB.token, { op: 'insert', tabla: 'homework', filas: [tareaGestion] })).status, 200)
assert.equal((await datos(anaB.token, { op: 'update', tabla: 'homework', id: 'ta-g1', cambios: { title: 'Tarea de gestión (editada)' } })).status, 200)
assert.equal((await cuenta('tarea-entregar', { tareaId: 'ta-g1', alumnoId: 'al-1', formato: 'texto', texto: 'respuesta' }, reginaB.token)).status, 201)
assert.equal((await cuenta('invitar', { personas: [{ tipo: 'familia', referencia: 'tu-1', correo: 'marta@m54-base.example.com', nombre: 'Marta' }] }, B.token)).status, 200)
ok('vencida (B): la gestión contratada sigue intacta (alumnado, avisos, configuración, tareas y entregas sin curso, invitaciones)')

// A (no pagó nada): la prueba de la gestión también terminó: entra solo al campus en lectura y a la suscripción.
A = await entrar('dir@m54-ambos.example.com', A)
assert.deepEqual([A.escuela.pruebaVencida, A.escuela.campus?.estado, A.escuela.campus?.soloLectura, A.escuela.producto], [true, 'vencida', true, 'campus'])
const dbA = await datos(A.token)
assert.equal(dbA.status, 200)
assert.deepEqual([dbA.body.courses.length, dbA.body.courseMaterials.length, dbA.body.homeworkSubmissions.find((e) => e.id === aulaA.entrega.id)?.score], [1, 2, 9])
assert.deepEqual([dbA.body.payments.length, dbA.body.attendance.length], [0, 0], 'la gestión no contratada queda cerrada')
const anaA = await entrar(aulaA.anaCorreo, aulaA.ana)
const reginaA = await entrar(aulaA.reginaCorreo, aulaA.regina)
assert.equal((await datos(reginaA.token)).body.courses.length, 1, 'la alumna consulta su curso')
const antesA = (await denegados(A.escuela.id)).length
for (const [s, op] of [
  [A, { op: 'insert', tabla: 'students', filas: [{ id: 'al-9', firstName: 'X' }] }],
  [A, { op: 'meta', cambios: { school: { name: 'Otro nombre' } } }],
  [anaA, { op: 'insert', tabla: 'courses', filas: [{ ...aulaA.curso, id: 'cur-2' }] }],
  [A, { op: 'insert', tabla: 'groups', filas: [{ id: 'gr-x', name: 'X', gradeId: 'g-primaria-1', cycleId: 'c2026' }] }],
] as const) {
  const r = await datos(s.token, op)
  assert.equal(r.status, 403, JSON.stringify(r.body))
  assert.equal(r.body.campus, 'solo-lectura')
}
assert.equal((await cuenta('tarea-entregar', { tareaId: 'ta-c1', alumnoId: 'al-1', formato: 'texto', texto: 'otra' }, reginaA.token)).status, 403)
assert.equal((await datos(A.token, { op: 'insert', tabla: 'audit', filas: [{ id: 'lg-app-a', at: new Date(reloj).toISOString(), actorKey: 'admin:x', actorName: 'Dirección', role: 'admin', action: 'Inició sesión', detail: 'correo', kind: 'acceso' }] })).status, 200, 'la anotación de entrada de la app sí pasa')
assert.equal((await denegados(A.escuela.id)).length - antesA, 5)
assert.equal((await cuenta('invitar', { personas: [{ tipo: 'familia', referencia: 'tu-1', correo: 'marta@m54-ambos.example.com', nombre: 'Marta' }] }, A.token)).status, 402)
// Excepción única: la suscripción y el pago funcionan.
const panelA = await cuenta<PanelSuscripcion>('suscripcion', undefined, A.token)
assert.equal(panelA.status, 200)
const estA = await cuenta<EstadoContratacion>('contratar', undefined, A.token)
assert.equal(estA.status, 200)
assert.equal(estA.body.producto, 'ambos')
assert.equal(Math.round(estA.body.cotizaciones.anual.campus * 100), 1 * 350 * 12, 'anual: 12 meses de campus, sin 10x')
ok('vencida (A, sin nada pagado): entra al campus en solo lectura (dirección, docente y alumna consultan; 403 + bitácora al escribir) y la suscripción y el pago siguen funcionando')

// ── 3. REACTIVADA
const pagoA = await contratar(A.token, 'mensual')
assert.deepEqual([pagoA.pago.producto, pagoA.pago.campus], ['ambos', 3.5])
A = (await cuenta<SesionPublica>('sesion', undefined, A.token)).body
assert.deepEqual([A.escuela.pruebaVencida, A.escuela.campus?.estado, A.escuela.campus?.soloLectura, A.escuela.producto], [false, 'contratado', false, 'ambos'])
const dbA2 = (await datos(A.token)).body
assert.deepEqual([dbA2.courses.map((c) => c.id), dbA2.courseMaterials.length, dbA2.homeworkSubmissions.find((e) => e.id === aulaA.entrega.id)?.score], [['cur-1'], 2, 9], 'todo lo creado, intacto')
assert.equal((await datos(anaA.token, { op: 'insert', tabla: 'courses', filas: [{ ...aulaA.curso, id: 'cur-2', name: 'Español 1° A (2)' }] })).status, 200)
assert.equal((await cuenta('tarea-entregar', { tareaId: 'ta-c1', alumnoId: 'al-1', formato: 'texto', texto: 'versión 2' }, reginaA.token)).status, 201)
assert.equal((await datos(A.token, { op: 'insert', tabla: 'students', filas: [{ id: 'al-3', firstName: 'Sofía', lastName: 'Prueba', birthDate: '2019-03-01', curp: '', groupId: grupo, guardianIds: [], enrollmentId: 'M-3', status: 'activo', createdAt: '2027-01-12T12:00:00Z', qrCode: 'qr-m54-3' }] })).status, 200)
ok('reactivada (A): al confirmarse el pago de gestión + campus, el campus y la gestión vuelven al instante con todo intacto')

const agregar = await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'agregar' }, B.token)
assert.equal(agregar.status, 200, JSON.stringify(agregar.body))
assert.equal(agregar.body.estado, 'pago')
assert.ok(agregar.body.prorrateo && agregar.body.prorrateo.total > 0)
B = (await cuenta<SesionPublica>('sesion', undefined, B.token)).body
assert.equal(B.escuela.campus?.estado, 'vencida', 'hasta confirmarse el pago, sigue en solo lectura')
const confB = await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: agregar.body.ordenId }, B.token)
assert.equal(confB.body.estado, 'pagado', JSON.stringify(confB.body))
B = (await cuenta<SesionPublica>('sesion', undefined, B.token)).body
assert.deepEqual([B.escuela.campus?.estado, B.escuela.campus?.soloLectura, B.escuela.producto], ['contratado', false, 'ambos'])
assert.equal((await datos(anaB.token, { op: 'update', tabla: 'courses', id: 'cur-1', cambios: { name: 'Español 1° A (reactivado)' } })).status, 200)
assert.equal((await cuenta<HomeworkSubmission>('tarea-revisar', { entregaId: aulaB.entrega.id, comentario: 'Excelente', calificacion: 10 }, anaB.token)).status, 200)
const dbB2 = (await datos(B.token)).body
assert.deepEqual([dbB2.courses[0]?.name, dbB2.courseMaterials.length, dbB2.homeworkSubmissions.find((e) => e.id === aulaB.entrega.id)?.score, dbB2.students.length], ['Español 1° A (reactivado)', 2, 10, 2])
ok('reactivada (B): añadir el campus cobra el proporcional del ciclo; al confirmarse el pago vuelve al instante con todo intacto')

// Simular (solo desarrollo y vista previa): «vencer-campus» vence solo la del campus; la gestión no se toca.
const C = await registrar('Colegio Simulado M54 (prueba)', 'dir@m54-sim.example.com', 'ambos')
const sim = await cuenta<SesionPublica>('prueba', { accion: 'vencer-campus' }, C.token)
assert.deepEqual([sim.body.escuela.campus?.estado, sim.body.escuela.pruebaVencida, sim.body.escuela.diasRestantes], ['vencida', false, 30])
const rei = await cuenta<SesionPublica>('prueba', { accion: 'reiniciar' }, C.token)
assert.deepEqual([rei.body.escuela.campus?.estado, rei.body.escuela.campus?.diasRestantes], ['prueba', 30])
ok('simulación de la vista previa: «terminar la prueba del campus» vence solo el campus; «reiniciar» regresa las dos pruebas a 30 días')

log(`\nMensaje 54: ${pasos} comprobaciones en verde.`)
await pg.close()
