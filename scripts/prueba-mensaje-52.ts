/**
 * Mensaje 52 — «Usuarios del campus»: una escuela con solo el campus da de alta a su gente sin el módulo de gestión,
 * con Postgres en memoria (PGlite) y la API real. Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-52.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-52.mjs && node node_modules/.tmp/prueba-mensaje-52.mjs
 *   1. Solo campus: la dirección crea grupo (el servidor le pone el ciclo activo), materia, docente con lo que imparte,
 *      alumna y familia, con las mismas operaciones que manda la pantalla, y las invita (sin duplicar).
 *   2. El aula funciona con esa gente: la docente crea curso y tarea; la alumna entrega; la docente califica; la
 *      familia solo consulta.
 *   3. Reglas: el ciclo de un grupo no se cambia desde la app; los ciclos siguen fuera de la lista permitida; sin
 *      ciclo activo el servidor crea «Ciclo del campus»; el GET ya no manda checkinPlaces; las rutas de gestión
 *      siguen cerradas y «Usuarios del campus» solo existe con solo campus.
 *   4. Validaciones compartidas (src/lib/usuariosCampus.ts).
 *   5. «base» y «ambos» no cambian.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { enEscuela, leerTodo } from '../api/_lib/servicio'
import { CICLO_CAMPUS, filtrarCampus, TABLAS_CAMPUS_PRODUCTO } from '../api/_lib/campus'
import { RUTA_USUARIOS_CAMPUS, RUTAS_SOLO_CAMPUS, rutaPermitida } from '../src/lib/productos'
import { puedeAbrir } from '../src/lib/roles'
import { navFor, hubFor } from '../src/layout/nav'
import {
  cambiosAsignaciones,
  editaSeccion,
  errorAlumno,
  errorDocente,
  errorFamilia,
  errorGrupo,
  errorMateria,
  invitacionAlumno,
  invitacionesFamilia,
} from '../src/lib/usuariosCampus'
import type { Course, Database, Group, Guardian, Homework, HomeworkSubmission, Student, Subject, Teacher, TeachingAssignment } from '../src/data/types'
import type { PersonaInvitada, ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_SIMULAR_PRUEBA: 'si' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date('2026-12-07T17:00:00Z') }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M52 ${++pasos}. ${m}`)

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
const guardar = async (token: string, cuerpo: unknown, esperado = 200) => {
  const r = await datos(token, cuerpo)
  assert.equal(r.status, esperado, `${JSON.stringify(cuerpo).slice(0, 120)} → ${JSON.stringify(r.body)}`)
  return r
}
const invitar = async (admin: SesionPublica, personas: PersonaInvitada[]) => {
  const r = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas }, admin.token)
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body.resultados
}
const aceptar = async (liga: string | undefined) => {
  assert.ok(liga, 'liga de invitación (modo demo)')
  const ac = await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Campus-2026', aceptaTerminos: true })
  assert.equal(ac.status, 200, JSON.stringify(ac.body))
  return ac.body
}
const entrarComo = async (correo: string, tipo: 'familia' | 'alumno') => {
  const r = await cuenta<{ sesion: SesionPublica }>('iniciar', { correo, contrasena: 'Campus-2026' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const perfil = r.body.sesion.perfiles.find((p) => p.tipo === tipo)
  assert.ok(perfil, `la cuenta de ${correo} tiene perfil ${tipo}`)
  const c = await cuenta<SesionPublica>('perfil', { perfilId: perfil.id }, r.body.sesion.token)
  assert.equal(c.status, 200, JSON.stringify(c.body))
  return c.body
}
const sinMetricas = (db: Database) => JSON.parse(JSON.stringify(db)) as Database

log('Mensaje 52: Usuarios del campus (escuelas con solo el campus)')

const registrar = async (nombre: string, correo: string, producto: 'campus' | 'ambos' | 'base') => {
  const r = await cuenta<SesionPublica>('registro', { producto, escuela: { nombre, niveles: ['kinder', 'primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Campus-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  // Mensaje 54: estas pruebas son de los derechos sin prueba de campus (como las escuelas de antes del Mensaje 54).
  await enEscuela(ejecutor, r.body.escuela.id, [{ text: `update "suscripcion_estado" set campus_prueba_fin = null where school_id = $1`, params: [r.body.escuela.id] }])
  const s = (await cuenta<SesionPublica>('sesion', undefined, r.body.token)).body
  assert.equal(s.escuela.producto, producto)
  return s
}
const C = await registrar('Colegio Solo Campus M52 (prueba)', 'dir@m52-campus.example.com', 'campus')
const A = await registrar('Colegio Ambos M52 (prueba)', 'dir@m52-ambos.example.com', 'ambos')
const B = await registrar('Colegio Base M52 (prueba)', 'dir@m52-base.example.com', 'base')
const antesA = sinMetricas((await datos(A.token)).body)
const antesB = sinMetricas((await datos(B.token)).body)

// ── 1. Alta de la gente con solo el campus (las mismas operaciones que manda la pantalla).
const inicial = (await datos(C.token)).body
const cicloActivo = (await leerTodo(ejecutor, C.escuela.id)).cycles.find((c) => c.active)!.id
assert.equal(inicial.cycles.length, 0, 'los ciclos siguen sin viajar a solo campus')
assert.equal(inicial.meta.cicloCampus, cicloActivo, 'el GET anuncia el ciclo de los grupos nuevos')
assert.equal(inicial.meta.checkinPlaces, undefined, 'checkinPlaces ya no viaja con solo campus')
assert.ok(!TABLAS_CAMPUS_PRODUCTO.includes('cycles') && !TABLAS_CAMPUS_PRODUCTO.includes('periods'), 'la lista permitida no cambió')
const grado = inicial.grades.find((g) => g.level === 'primaria' && g.order === 2)!
const grupo: Group = { id: 'gr-m52', gradeId: grado.id, cycleId: 'lo-que-mande-la-app', name: 'B', homeroomTeacherId: '', room: '' }
assert.equal(errorGrupo(inicial, grupo), null)
await guardar(C.token, { op: 'insert', tabla: 'groups', filas: [grupo] })
let base = await leerTodo(ejecutor, C.escuela.id)
assert.equal(base.groups.find((g) => g.id === grupo.id)?.cycleId, cicloActivo, 'el servidor pone el ciclo activo, no el de la app')
await guardar(C.token, { op: 'update', tabla: 'groups', id: grupo.id, cambios: { name: 'B' } })
const materia: Subject = { id: 's-m52', name: 'Robótica', level: 'primaria', color: 'turquesa' }
assert.equal(errorMateria(inicial, materia), null)
await guardar(C.token, { op: 'insert', tabla: 'subjects', filas: [materia] })
const docente: Teacher = { id: 't-m52', firstName: 'Lucía', lastName: 'Prueba', email: 'lucia@m52-campus.example.com', phone: '5512345678', specialty: '', subjectIds: [materia.id], active: true }
const asignacion: TeachingAssignment = { id: 'a-m52', groupId: grupo.id, subjectId: materia.id, teacherId: docente.id }
await guardar(C.token, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'teachers', filas: [docente] }, { op: 'insert', tabla: 'assignments', filas: [asignacion] }] })
const alumna: Student = { id: 'al-m52', firstName: 'Sofía', lastName: 'Prueba', birthDate: '', curp: 'PENDIENTE', groupId: grupo.id, guardianIds: [], enrollmentId: 'MAT-0001', status: 'activo', createdAt: '2026-12-07T17:00:00Z', qrCode: 'qr-m52' }
await guardar(C.token, { op: 'insert', tabla: 'students', filas: [alumna] })
const familia: Guardian = { id: 'tu-m52', firstName: 'Elena', lastName: 'Prueba', relation: 'Madre', email: 'elena@m52-campus.example.com', phone: '5587654321', rfc: 'XAXX010101000', taxName: 'PUBLICO EN GENERAL', taxZip: '', taxRegime: '616', consentAt: '2026-12-07T17:00:00Z' }
await guardar(C.token, { op: 'lote', operaciones: [{ op: 'insert', tabla: 'guardians', filas: [familia] }, { op: 'update', tabla: 'students', id: alumna.id, cambios: { guardianIds: [familia.id] } }] })
base = await leerTodo(ejecutor, C.escuela.id)
ok('solo campus: la dirección crea grupo (ciclo activo puesto por el servidor), materia, docente con materia y grupo, alumna y familia vinculada')

// Invitaciones: las mismas que arma la pantalla.
const [invDocente] = await invitar(C, [{ tipo: 'docente', referencia: docente.id, correo: docente.email, nombre: 'Lucía Prueba' }])
const lucia = await aceptar(invDocente!.liga)
const porFamilia = invitacionesFamilia(base, familia, [alumna.id])
assert.deepEqual(porFamilia.map((p) => `${p.tipo}:${p.correo}`), ['familia:elena@m52-campus.example.com', 'alumno:elena@m52-campus.example.com'], 'familia y, desde primaria, su hija al mismo correo')
const resFamilia = await invitar(C, porFamilia)
assert.ok(resFamilia.every((r) => r.estado !== 'error'), JSON.stringify(resFamilia))
await aceptar(resFamilia.find((r) => r.liga)?.liga)
const elena = await entrarComo(familia.email, 'familia')
const sofia = await entrarComo(familia.email, 'alumno')
const otraVez = await invitar(C, [{ tipo: 'docente', referencia: docente.id, correo: docente.email, nombre: 'Lucía Prueba' }, ...invitacionAlumno(base, base.students.find((s) => s.id === alumna.id)!)])
assert.ok(otraVez.every((r) => r.estado === 'ya-tiene-perfil'), `sin invitaciones duplicadas: ${JSON.stringify(otraVez.map((r) => r.estado))}`)
ok('invitaciones: la docente acepta la suya; familia y alumna llegan en una sola invitación al correo de la familia; volver a invitar no duplica (ya tiene perfil)')

// ── 2. El aula funciona con esa gente.
const vistaDocente = (await datos(lucia.token)).body
const g = vistaDocente.groups.find((x) => x.id === grupo.id)!
const curso: Course = { id: 'cur-m52', name: 'Robótica 2° B', groupId: g.id, subjectId: materia.id, teacherId: docente.id, cycleId: g.cycleId, createdAt: '2026-12-07T17:05:00Z' }
await guardar(lucia.token, { op: 'insert', tabla: 'courses', filas: [curso] })
const tarea: Homework = { id: 'ta-m52', groupId: g.id, subjectId: materia.id, title: 'Arma un circuito', description: 'Describe tu circuito.', assignedDate: '2026-12-07', dueDate: '2026-12-11', teacherId: docente.id, formats: ['texto'], courseId: curso.id }
await guardar(lucia.token, { op: 'insert', tabla: 'homework', filas: [tarea] })
const ent = await cuenta<HomeworkSubmission>('tarea-entregar', { tareaId: tarea.id, alumnoId: alumna.id, formato: 'texto', texto: 'Pila, foco y cables.' }, sofia.token)
assert.equal(ent.status, 201, JSON.stringify(ent.body))
const rev = await cuenta<HomeworkSubmission>('tarea-revisar', { entregaId: ent.body.id, comentario: 'Excelente', calificacion: 10 }, lucia.token)
assert.equal(rev.status, 200, JSON.stringify(rev.body))
assert.equal((await cuenta('tarea-entregar', { tareaId: tarea.id, alumnoId: alumna.id, formato: 'texto', texto: 'por mi hija' }, elena.token)).status, 403, 'la familia solo consulta')
assert.equal((await datos(elena.token, { op: 'insert', tabla: 'courses', filas: [{ ...curso, id: 'cur-x' }] })).status, 403, 'la familia no crea cursos')
const vistaFamilia = (await datos(elena.token)).body
assert.deepEqual(vistaFamilia.courses.map((c) => c.id), [curso.id])
assert.equal(vistaFamilia.homeworkSubmissions.find((e) => e.id === ent.body.id)?.score, 10, 'la familia ve la calificación')
assert.equal(curso.cycleId, cicloActivo)
ok('aula: la docente crea curso (ciclo del grupo) y tarea; la alumna entrega; la docente califica 10; la familia ve curso y calificación y no puede entregar ni crear')

// ── 3. Reglas del servidor y de las rutas.
const denegados = async () => (await enEscuela(ejecutor, C.escuela.id, [{ text: `select count(*)::int as n from "audit" where school_id = $1 and data->>'kind' = 'denegado'`, params: [C.escuela.id] }]))[0]![0]!.n as number
const d0 = await denegados()
for (const op of [
  { op: 'update', tabla: 'groups', id: grupo.id, cambios: { cycleId: 'otro' } },
  { op: 'update', tabla: 'groups', id: grupo.id, cambios: {}, quitar: ['cycleId'] },
  { op: 'insert', tabla: 'cycles', filas: [{ id: 'c-x', name: 'x', startDate: '2026-08-01', endDate: '2027-07-01', active: true }] },
  { op: 'insert', tabla: 'periods', filas: [{ id: 'p-x', cycleId: cicloActivo, name: 'x', startDate: '2026-08-01', endDate: '2026-12-01' }] },
  { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-x', studentId: alumna.id, conceptId: 'x', amount: 1, dueDate: '2026-12-10', status: 'pendiente' }] },
  { op: 'meta', cambios: { checkinPlaces: ['Puerta'] } },
])
  await guardar(C.token, op, 403)
assert.equal(await denegados(), d0 + 6, 'cada intento en la bitácora')
assert.equal((await leerTodo(ejecutor, C.escuela.id)).groups.find((x) => x.id === grupo.id)?.cycleId, cicloActivo)

// Escuela solo campus sin ciclo activo: el servidor crea «Ciclo del campus» en el mismo lote.
const C2 = await registrar('Colegio Sin Ciclo M52 (prueba)', 'dir@m52-sinciclo.example.com', 'campus')
await enEscuela(ejecutor, C2.escuela.id, [{ text: `delete from "cycles" where school_id = $1`, params: [C2.escuela.id] }])
assert.equal((await datos(C2.token)).body.meta.cicloCampus, CICLO_CAMPUS)
await guardar(C2.token, { op: 'insert', tabla: 'groups', filas: [{ ...grupo, id: 'gr-sin', cycleId: '' }] })
const sinCiclo = await leerTodo(ejecutor, C2.escuela.id)
assert.equal(sinCiclo.groups.find((x) => x.id === 'gr-sin')?.cycleId, CICLO_CAMPUS)
assert.deepEqual(sinCiclo.cycles.map((c) => [c.id, c.active]), [[CICLO_CAMPUS, true]])
await guardar(C2.token, { op: 'insert', tabla: 'groups', filas: [{ ...grupo, id: 'gr-sin-2', cycleId: '' }] })
assert.equal((await leerTodo(ejecutor, C2.escuela.id)).cycles.length, 1, 'no crea otro ciclo')

// Rutas: gestión cerrada para solo campus; «Usuarios del campus» solo existe ahí.
for (const r of ['/admin/alumnos', '/admin/docentes', '/admin/familias', '/admin/escuela', '/pagos', '/alumnos/al-1']) assert.equal(rutaPermitida('campus', r), false, r)
assert.ok(RUTAS_SOLO_CAMPUS.includes(RUTA_USUARIOS_CAMPUS))
assert.equal(rutaPermitida('campus', RUTA_USUARIOS_CAMPUS), true)
assert.equal(rutaPermitida('base', RUTA_USUARIOS_CAMPUS), false)
assert.equal(rutaPermitida('ambos', RUTA_USUARIOS_CAMPUS), false)
for (const r of ['/admin/alumnos', '/admin/docentes', '/admin/familias']) assert.equal(rutaPermitida('ambos', r) && rutaPermitida('base', r), true)
const quien = (producto: 'campus' | 'ambos' | 'base', permisos?: Record<string, 'total' | 'lectura'>) => ({ role: 'admin' as const, conCuenta: true, producto, ...(permisos ? { permisos } : {}) })
assert.ok(navFor(quien('campus')).some((i) => i.to === RUTA_USUARIOS_CAMPUS), 'menú de la dirección con solo campus')
assert.ok(hubFor(quien('campus')).items.some((i) => i.to === RUTA_USUARIOS_CAMPUS), 'tarjeta en Configuración')
for (const p of ['base', 'ambos'] as const) {
  assert.ok(!navFor(quien(p)).some((i) => i.to === RUTA_USUARIOS_CAMPUS), `${p}: sin «Usuarios del campus» en el menú`)
  assert.ok(!hubFor(quien(p)).items.some((i) => i.to === RUTA_USUARIOS_CAMPUS), `${p}: ni en Configuración`)
}
assert.ok(!navFor(quien('campus')).some((i) => ['/admin/alumnos', '/admin/docentes', '/admin/familias'].includes(i.to)))
assert.equal(puedeAbrir({ tareas: 'total' }, RUTA_USUARIOS_CAMPUS), true, 'personal con «Tareas»')
assert.equal(puedeAbrir({ pagos: 'total' }, RUTA_USUARIOS_CAMPUS), false, 'personal sin «Tareas»')
assert.equal(editaSeccion({ tareas: 'total' }, 'alumnado'), false, 'con solo «Tareas» consulta; guardar alumnado pide «Alumnado»')
assert.equal(editaSeccion({ tareas: 'total', alumnos: 'total' }, 'familias'), true)
assert.equal(editaSeccion(null, 'grupos'), true, 'la dirección sin rol edita todo')
ok('reglas: el ciclo de un grupo no se cambia, ciclos/periodos/cargos/lugares QR → 403 + bitácora; sin ciclo activo el servidor crea uno (una sola vez); rutas de gestión cerradas; «Usuarios del campus» solo con solo campus (menú, Configuración, «Tareas»)')

// ── 4. Validaciones compartidas con la pantalla.
const v = await leerTodo(ejecutor, C.escuela.id)
assert.match(errorAlumno(v, { firstName: 'Ana', lastName: 'Prueba', groupId: '' }) ?? '', /grupo/, 'alumna sin grupo no se guarda')
assert.match(errorDocente(v, { firstName: 'Ana', lastName: 'Prueba', email: '' }) ?? '', /correo/, 'docente sin correo')
assert.match(errorDocente(v, { firstName: 'Ana', lastName: 'Prueba', email: docente.email.toUpperCase() }) ?? '', /otra persona docente/, 'correo repetido')
assert.match(errorFamilia(v, { firstName: 'Ana', lastName: 'Prueba', phone: '5512345678', email: '', consent: true }, [alumna.id], []) ?? '', /correo/, 'familia sin correo')
assert.match(errorFamilia(v, { firstName: 'Ana', lastName: 'Prueba', phone: '55', email: 'a@b.mx', consent: true }, [alumna.id], []) ?? '', /teléfono/)
assert.match(errorFamilia(v, { ...familia, consent: true }, [], [alumna.id], familia.id) ?? '', /al menos una/)
assert.match(errorGrupo(v, { name: 'b', gradeId: grado.id }) ?? '', /ya tiene un grupo/, 'grupo repetido')
assert.match(errorMateria(v, { name: 'robótica', level: 'primaria' }) ?? '', /ya tiene una materia/)
const kinder = v.groups.find((x) => levelOf(v, x.gradeId) === 'kinder')!
assert.deepEqual(invitacionAlumno(v, { ...alumna, groupId: kinder.id, guardianIds: [familia.id] }), [], 'preescolar sin cuenta de estudiante')
assert.equal(invitacionAlumno(v, { ...alumna, guardianIds: [] }).length, 0, 'sin familia con correo no hay a dónde invitar')
const otro = cambiosAsignaciones(v, 't-otro', [{ subjectId: materia.id, groupId: grupo.id }], () => 'a-n')
assert.equal(otro.inserts.length, 0, 'un grupo tiene una sola persona docente por materia')
ok('validaciones: alumnado sin grupo, docente y familia sin correo, correos y grupos repetidos, preescolar sin cuenta, una docente por materia y grupo')

// ── 5. base y ambos no cambian.
for (const [s, antes] of [[A, antesA], [B, antesB]] as const) {
  const ahora = sinMetricas((await datos(s.token)).body)
  assert.deepEqual(ahora, antes, `${s.escuela.producto}: misma respuesta que antes`)
  assert.equal(ahora.meta.cicloCampus, undefined)
  assert.ok(ahora.meta.checkinPlaces?.length, `${s.escuela.producto}: conserva sus lugares de entrada`)
  assert.ok(ahora.cycles.length > 0)
  await guardar(s.token, { op: 'insert', tabla: 'groups', filas: [{ ...grupo, id: 'gr-mio', cycleId: 'ciclo-propio' }] })
  assert.equal((await leerTodo(ejecutor, s.escuela.id)).groups.find((x) => x.id === 'gr-mio')?.cycleId, 'ciclo-propio', `${s.escuela.producto}: el ciclo del grupo es el que manda la app, como antes`)
  await guardar(s.token, { op: 'update', tabla: 'groups', id: 'gr-mio', cambios: { cycleId: 'otro' } })
  await guardar(s.token, { op: 'insert', tabla: 'cycles', filas: [{ id: 'c-x', name: 'x', startDate: '2027-08-01', endDate: '2028-07-01', active: false }] })
  assert.deepEqual(sinMetricas((await datos(s.token)).body), sinMetricas(filtrarCampus(await leerTodo(ejecutor, s.escuela.id), s)))
}
ok('«base» y «ambos»: mismo GET que antes (con ciclos y lugares de entrada, sin cicloCampus); grupos y ciclos se guardan como siempre')

await pg.close()
log(`\nMensaje 52: ${pasos} comprobaciones en verde.`)

function levelOf(db: Database, gradeId: string) {
  return db.grades.find((x) => x.id === gradeId)?.level
}
