/**
 * Mensaje 47 — Campus virtual, Fase 1 (aula virtual), con Postgres en memoria (PGlite) y la API real:
 *   (a) la persona docente crea su curso, agrega un video (enlace), un PDF y una tarea con fecha de entrega;
 *   (b) la alumna lo ve, abre el PDF y entrega la tarea en el formato pedido;
 *   (c) la persona docente califica la entrega y la calificación es la que lee el control escolar;
 *   (d) la familia ve el curso, la tarea y la calificación, pero no entrega ni cambia nada;
 *   (e) otra escuela y la demo pública no ven nada del campus.
 * Corre con: npm run prueba:api (al final), o solo esta:
 *   npx esbuild scripts/prueba-mensaje-47.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-47.mjs && node node_modules/.tmp/prueba-mensaje-47.mjs
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import type { Course, CourseMaterial, Database, Homework, HomeworkSubmission } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import { promedioCampus } from '../src/lib/campus'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_SIMULAR_PRUEBA: 'si' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date('2026-12-07T16:00:00Z') }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
let pasos = 0
const ok = (m: string) => log(`  ✓ ${++pasos}. ${m}`)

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

log('Mensaje 47: campus virtual (aula), de punta a punta en la API')

// Mensaje 59: el campus solo existe para escuelas que lo contrataron («ambos»); con «base» el servidor lo rechaza.
// ── Dos escuelas de prueba, cada una con su dirección.
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta<SesionPublica>('registro', { producto: 'ambos', escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Campus-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}
const A = await registrar('Colegio Campus A (prueba)', 'dir@campus-a.example.com')
const B = await registrar('Colegio Campus B (prueba)', 'dir@campus-b.example.com')
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
const otraMateria = 's-primaria-2'
const lote = (operaciones: unknown[]) => ({ op: 'lote', operaciones })
const r: Resp<Record<string, unknown>> = await datos(A.token, lote([
  { op: 'insert', tabla: 'teachers', filas: [
    { id: 't-ana', firstName: 'Ana', lastName: 'Prueba', email: 'ana@campus-a.example.com', phone: '', specialty: 'Español', active: true },
    { id: 't-luis', firstName: 'Luis', lastName: 'Prueba', email: 'luis@campus-a.example.com', phone: '', specialty: 'Matemáticas', active: true },
  ] },
  { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }, { id: 'as-2', groupId: grupo, subjectId: otraMateria, teacherId: 't-luis' }] },
  { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba', relation: 'Madre', email: 'marta@campus-a.example.com', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
  { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: 'qr-1' }] },
]))
assert.equal(r.status, 200, JSON.stringify(r.body))
const invitar = async (tipo: string, referencia: string, correo: string) => {
  const inv = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas: [{ tipo, referencia, correo, nombre: correo.split('@')[0] }] }, A.token)
  const liga = inv.body.resultados[0]?.liga
  assert.ok(liga, JSON.stringify(inv.body))
  const ac = await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Campus-2026', aceptaTerminos: true })
  assert.equal(ac.status, 200, JSON.stringify(ac.body))
  return ac.body
}
const ana = await invitar('docente', 't-ana', 'ana@campus-a.example.com')
const luis = await invitar('docente', 't-luis', 'luis@campus-a.example.com')
const regina = await invitar('alumno', 'al-1', 'regina@campus-a.example.com')
const marta = await invitar('familia', 'tu-1', 'marta@campus-a.example.com')
ok('dos escuelas de prueba; en la A: dos docentes, una alumna y su mamá con cuenta')

// ── (a) Curso, materiales y tarea
const curso: Course = { id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: '2026-12-07T16:00:00Z' }
assert.equal((await datos(luis.token, { op: 'insert', tabla: 'courses', filas: [{ ...curso, teacherId: 't-luis' }] })).status, 403, 'Luis no da Español en 1° A')
assert.equal((await datos(regina.token, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 403)
assert.equal((await datos(marta.token, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 403)
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 200)
assert.equal((await datos(ana.token, { op: 'update', tabla: 'courses', id: curso.id, cambios: { groupId: 'gr-primaria-2A' } })).status, 403)
ok('(a) la docente crea el curso de su materia y grupo; otra docente, la alumna y la familia no pueden')

const video: CourseMaterial = { id: 'mat-v', courseId: curso.id, title: 'Video: los sustantivos', kind: 'video', url: 'https://www.youtube.com/watch?v=DEMO0000000', createdAt: '2026-12-07T16:01:00Z', createdBy: 't-ana' }
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'courseMaterials', filas: [{ ...video, id: 'mat-x', url: 'http://ejemplo.invalid/video' }] })).status, 403, 'solo https de YouTube, Drive, Meet o Zoom')
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'courseMaterials', filas: [{ ...video, id: 'mat-f', kind: 'archivo', file: { attachmentId: 'adj-x', name: 'x.pdf', mimeType: 'application/pdf', size: 10 } }] })).status, 403, 'un archivo solo por su ruta de subida')
assert.equal((await datos(regina.token, { op: 'insert', tabla: 'courseMaterials', filas: [video] })).status, 403)
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'courseMaterials', filas: [video] })).status, 200)
// PDF chiquito (de prueba), subido en partes como las entregas.
const pdf = Buffer.from('%PDF-1.4\n% Material de prueba EDUGRID\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n')
const ini = await cuenta<{ id: string }>('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'lectura.pdf' }, ana.token)
assert.equal(ini.status, 201, JSON.stringify(ini.body))
assert.equal((await cuenta('campus-material-iniciar', { cursoId: curso.id, tipo: 'application/pdf', tamano: pdf.length, nombre: 'x.pdf' }, luis.token)).status, 403)
assert.equal((await cuenta('campus-material-iniciar', { cursoId: curso.id, tipo: 'video/mp4', tamano: 1000, nombre: 'x.mp4' }, ana.token)).status, 400, 'no se alojan videos')
assert.equal((await cuenta('campus-material-parte', { id: ini.body.id, indice: 0, datos: pdf.toString('base64') }, ana.token)).status, 200)
const fin = await cuenta<CourseMaterial>('campus-material-terminar', { cursoId: curso.id, titulo: 'Lectura en PDF', adjuntoId: ini.body.id }, ana.token)
assert.equal(fin.status, 201, JSON.stringify(fin.body))
assert.equal(fin.body.file?.size, pdf.length)
ok('(a) agrega un video (enlace de YouTube) y un PDF; rechaza http, videos subidos y archivos sin su ruta')

const tarea: Homework = { id: 'ta-c1', groupId: grupo, subjectId: materia, title: 'Escribe 5 sustantivos', description: 'Una foto de tu cuaderno o un archivo.', assignedDate: '2026-12-07', dueDate: '2026-12-11', teacherId: 't-ana', formats: ['foto', 'texto'], courseId: curso.id }
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'homework', filas: [{ ...tarea, id: 'ta-x', subjectId: otraMateria }] })).status, 403)
assert.equal((await datos(ana.token, { op: 'insert', tabla: 'homework', filas: [tarea] })).status, 200)
ok('(a) deja la tarea del curso con fecha de entrega (la misma tabla de «Tareas»; con otra materia se rechaza)')

// ── (b) La alumna
let dbAl = (await datos(regina.token)).body
assert.deepEqual(dbAl.courses.map((c) => c.id), [curso.id])
assert.equal(dbAl.courseMaterials.length, 2)
assert.ok(dbAl.homework.some((h) => h.id === tarea.id))
const archivo = await cuenta<{ datos: string; tipo: string }>('campus-material-archivo', undefined, regina.token, `?id=${encodeURIComponent(fin.body.id)}&parte=0`)
assert.equal(archivo.status, 200)
assert.equal(Buffer.from(archivo.body.datos, 'base64').toString(), pdf.toString())
assert.equal((await cuenta('tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'audio' }, regina.token)).status, 400, 'formato no pedido')
const ent = await cuenta<HomeworkSubmission>('tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'texto', texto: 'casa, perro, libro, mesa, sol' }, regina.token)
assert.equal(ent.status, 201, JSON.stringify(ent.body))
ok('(b) la alumna ve su curso, abre el PDF y entrega la tarea en el formato pedido (con el flujo de «Mis tareas»)')

// ── (c) Calificación → control escolar
assert.equal((await cuenta('tarea-revisar', { entregaId: ent.body.id, calificacion: 8.5 }, luis.token)).status, 403)
assert.equal((await cuenta('tarea-revisar', { entregaId: ent.body.id, calificacion: 11 }, ana.token)).status, 400)
const rev = await cuenta<HomeworkSubmission>('tarea-revisar', { entregaId: ent.body.id, comentario: 'Muy bien', calificacion: 8.5 }, ana.token)
assert.equal(rev.status, 200, JSON.stringify(rev.body))
const dbDir = (await datos(A.token)).body
assert.equal(dbDir.homeworkSubmissions.find((e) => e.id === ent.body.id)?.score, 8.5)
const p2 = dbDir.periods.find((p) => p.startDate <= tarea.dueDate && p.endDate >= tarea.dueDate)!
assert.deepEqual(promedioCampus(dbDir, { studentId: 'al-1', groupId: grupo, subjectId: materia, period: p2 }), { promedio: 8.5, tareas: 1 })
ok(`(c) la docente califica 8.5 (otra docente no puede; 11 no se acepta) y el control escolar lee esa misma calificación en ${p2.name}`)

// ── (d) La familia: solo lectura
const dbFam = (await datos(marta.token)).body
assert.deepEqual(dbFam.courses.map((c) => c.id), [curso.id])
assert.equal(dbFam.homeworkSubmissions.find((e) => e.homeworkId === tarea.id)?.score, 8.5)
assert.equal((await cuenta('tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'texto', texto: 'por mi hija' }, marta.token)).status, 403)
assert.equal((await cuenta('tarea-revisar', { entregaId: ent.body.id, calificacion: 10 }, marta.token)).status, 403)
assert.equal((await datos(marta.token, { op: 'update', tabla: 'courses', id: curso.id, cambios: { name: 'Otro' } })).status, 403)
assert.equal((await cuenta('campus-material-archivo', undefined, marta.token, `?id=${encodeURIComponent(fin.body.id)}`)).status, 200)
ok('(d) la familia ve el curso, la tarea y la calificación; no entrega, no califica ni cambia el curso')

// ── (e) Otra escuela y la demo pública
const dbB = (await datos(B.token)).body
assert.equal(dbB.courses.length, 0)
assert.equal(dbB.courseMaterials.length, 0)
assert.ok(!dbB.homework.some((h) => h.courseId))
assert.equal((await cuenta('campus-material-archivo', undefined, B.token, `?id=${encodeURIComponent(fin.body.id)}`)).status, 404)
assert.equal((await datos(B.token, { op: 'update', tabla: 'courses', id: curso.id, cambios: { name: 'Intruso' } })).status, 404)
const comoApp = async (escuela: string, sql: string) =>
  (await ejecutor.transaccion([{ text: `select set_config('edugrid.escuela', $1, true)`, params: [escuela] }, { text: 'set local role edugrid_app' }, { text: sql }])).at(-1) ?? []
assert.equal((await comoApp(B.escuela.id, 'select count(*)::int as n from "cursos"'))[0]?.n, 0)
assert.equal((await comoApp(B.escuela.id, 'select count(*)::int as n from "materiales_curso"'))[0]?.n, 0)
assert.equal((await comoApp(A.escuela.id, 'select count(*)::int as n from "cursos"'))[0]?.n, 1)
const publica = (await datos()).body
assert.equal(publica.courses.length, 0)
assert.equal((await datos(undefined, { op: 'insert', tabla: 'courses', filas: [curso] })).status, 403)
assert.equal((await cuenta('campus-material-archivo', undefined, undefined, `?id=${encodeURIComponent(fin.body.id)}`)).status, 401)
ok('(e) la escuela B no ve ni toca nada del curso (RLS por escuela directo en Postgres); la demo pública no recibe ni escribe campus')

// ── Un curso con materiales o tareas no se borra; el material en archivo se borra con su archivo.
assert.equal((await datos(ana.token, { op: 'remove', tabla: 'courses', id: curso.id })).status, 403)
assert.equal((await datos(ana.token, { op: 'remove', tabla: 'courseMaterials', id: fin.body.id })).status, 403)
assert.equal((await cuenta('campus-material-borrar', { materialId: fin.body.id }, ana.token)).status, 200)
assert.equal((await comoApp(A.escuela.id, `select count(*)::int as n from "adjuntos" where uso = 'material'`))[0]?.n, 0)
dbAl = (await datos(regina.token)).body
assert.equal(dbAl.courseMaterials.length, 1)
ok('un curso con contenido no se borra; quitar un PDF borra también su archivo')

await pg.close()
log(`\nMensaje 47: ${pasos} comprobaciones en verde.`)
