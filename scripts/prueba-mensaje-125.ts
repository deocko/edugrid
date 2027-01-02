/**
 * Mensaje 125 — giro de la escuela y progreso por niveles, con Postgres en memoria (PGlite) y la API real:
 *   (a) vocabulario: cada giro, español e inglés, sobre TODOS los textos de la app; lo que escribió la escuela no cambia;
 *   (b) registro con giro, sin giro (Escolar, igual que antes) y con giro inválido;
 *   (c) Marca: cambiar el giro queda guardado y en la bitácora, y no toca ningún otro dato;
 *   (d) progreso: quien enseña registra, la escuela valida y solo entonces lo ven la familia y el alumnado; por escuela;
 *   (e) correos y avisos con las palabras del giro.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { palabrasDe } from '../api/_lib/giro'
import { olvidarUsos } from '../api/_lib/limites'
import { mensajeConLiga, type Mensaje } from '../api/_lib/correo'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { Avance, Database } from '../src/data/types'
import { datosEscuelaNueva } from '../src/data/escuelaNueva'
import { puedeIr } from '../src/lib/destinos'
import { giroDe, leerGiro, type Giro } from '../src/lib/giro'
import { muestraDeGiro } from '../src/lib/giroDemo'
import { leerTiempo, marcasDeAlumno, nivelDe } from '../src/lib/progreso'
import { LEVELS } from '../src/lib/scope'
import { creaVocabulario } from '../src/lib/vocabulario'

let pasos = 0
const log = console.log
const ok = (m: string) => log(`  ✓ ${++pasos}. ${m}`)
log('Mensaje 125: giro de la escuela y progreso')
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database

// ───────────── (a) Vocabulario ─────────────
// Los del Mensaje 125, guardados como entonces (sin «v»): el catálogo completo lo revisa prueba-mensaje-126.
const giros: Giro[] = [{ tipo: 'deporte' }, ...['futbol', 'basquetbol', 'americano', 'natacion'].map((subtipo): Giro => ({ tipo: 'deporte', subtipo })), { tipo: 'idiomas' }, { tipo: 'idiomas', subtipo: 'ingles' }, { tipo: 'talleres' }, { tipo: 'talleres', subtipo: 'taller' }]
assert.equal(creaVocabulario({ tipo: 'escolar' }), null, 'una escuela escolar no lleva vocabulario: sus textos no pasan por ningún cambio')
const futbol = creaVocabulario({ tipo: 'deporte', subtipo: 'futbol' })!
const nado = creaVocabulario({ tipo: 'deporte', subtipo: 'natacion' })!
const ingles = creaVocabulario({ tipo: 'idiomas', subtipo: 'ingles' })!
const taller = creaVocabulario({ tipo: 'talleres', subtipo: 'taller' })!
const casos: [ReturnType<typeof creaVocabulario>, string, string][] = [
  [futbol, 'Mis grupos', 'Mis equipos'], [futbol, 'Inscribir alumna o alumno', 'Inscribir jugadora o jugador'], [futbol, 'Alumnado', 'Jugadores'], [futbol, 'Docentes', 'Entrenadores'], [futbol, 'Grado', 'Categoría'],
  [nado, 'Alumna o alumno', 'Nadadora o nadador'], [nado, 'Docentes', 'Instructores'],
  [ingles, 'Mis grupos', 'Mis niveles'], [ingles, 'Docentes', 'Maestros'], [ingles, 'Inscribir alumna o alumno', 'Inscribir estudiante'], [ingles, 'Nivel actual', 'Nivel actual'],
  [taller, 'Mis grupos', 'Mis talleres'], [taller, 'Docentes', 'Instructores'],
  ...[futbol, nado, ingles, taller].map((v): [typeof v, string, string] => [v, 'La gestión escolar, en un solo lugar.', 'La gestión escolar, en un solo lugar.']),
  [futbol, 'Escribe a docente@escuela.mx', 'Escribe a docente@escuela.mx'],
]
for (const [v, de, a] of casos) assert.equal(v!.es(de), a)
assert.equal(futbol.en('My groups', 'Mis grupos'), 'My teams')
const propio = creaVocabulario({ tipo: 'deporte' }, ['Grupo Alfa', 'Junta con el grupo de alumnos'])!
assert.equal(propio.es('Grupo Alfa'), 'Grupo Alfa', 'un nombre que puso la escuela se queda igual')
assert.equal(propio.es('Junta con el grupo de alumnos'), 'Junta con el grupo de alumnos', 'un aviso ya escrito no cambia')
const textos = JSON.parse(readFileSync('src/lib/ingles/diccionario.json', 'utf8')) as Record<string, string>
const QUEDAN = /(?<![\p{L}@./«])(alumn[oa]s?|alumnado|docentes?)(?![\p{L}@./])/iu
let revisados = 0
for (const g of giros) {
  const v = creaVocabulario(g)!
  for (const [es, en] of Object.entries(textos)) {
    const s = v.es(es)
    revisados++
    assert.ok(!/[\uE000\uE001]/.test(s + v.en(en, es)), `marca sin cerrar en «${es}»`)
    assert.ok(!QUEDAN.test(s), `${g.tipo} ${g.subtipo ?? ''}: «${es}» quedó «${s}»`)
    assert.deepEqual([...s.matchAll(/\{\d+\}/g)].map(String).sort(), [...es.matchAll(/\{\d+\}/g)].map(String).sort(), `«${es}» perdió un dato`)
    assert.ok(!/(?<!\p{L})(la equipo|la taller|los (categoría|disciplina)s|el (categoría|etapa|disciplina)|una? (jugadores|equipos))(?!\p{L})/iu.test(s), `concordancia en «${s}»`)
  }
}
ok(`vocabulario: ${giros.length} giros y especialidades sobre ${Object.keys(textos).length} textos (${revisados} revisiones): ninguno conserva «alumno» ni «docente», pierde datos ni rompe la concordancia; lema, correos y lo que escribió la escuela no cambian`)

// ───────────── La API ─────────────
const ejecutor = ejecutorPglite(new PGlite())
const buzon: Mensaje[] = []
const entorno: Entorno = {
  ejecutor: () => ejecutor, semilla: () => semilla, variables: {}, ahora: () => new Date('2027-01-02T16:00:00Z'), recuperarMinimoMs: 0,
  correo: { nombre: 'Buzón', demo: false, enviar: async (m) => m.map((x) => (buzon.push(x), { para: x.para, enviado: true })) },
}
console.log = console.warn = console.error = () => undefined
const pedir = async (ruta: string, p: { cuerpo?: unknown; token?: string } = {}) => {
  olvidarUsos()
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(p.token ? { authorization: `Bearer ${p.token}` } : {}) }
  const r = await (ruta === 'datos' ? manejarDatos : manejarCuenta)(new Request(`https://edugrid.test/api/${ruta}`, p.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(p.cuerpo) }), entorno)
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') as Record<string, unknown> }
}
const CLAVE = 'Campus-2027-ok'
const registro = (nombre: string, giro?: unknown) => pedir('cuenta/registro', { cuerpo: { escuela: { nombre, niveles: ['primaria', 'secundaria'], correoContacto: 'c@example.com', ...(giro === undefined ? {} : { giro }) }, admin: { nombre: 'Dirección', correo: `${nombre.toLowerCase().replace(/\W+/g, '-')}@example.com`, contrasena: CLAVE }, aceptaTerminos: true } })
const leer = async (token: string) => {
  const r = await pedir('datos', { token })
  assert.equal(r.status, 200)
  return r.body as unknown as Database
}
const guardar = (token: string, cuerpo: unknown) => pedir('datos', { token, cuerpo })
const mas = (tabla: string, ...filas: unknown[]) => ({ op: 'insert', tabla, filas })

// ───────────── (b) Registro ─────────────
const sin = await registro('Colegio de siempre')
assert.equal(sin.status, 201)
const escolar = await leer((sin.body as unknown as SesionPublica).token)
assert.equal(escolar.meta.giro, undefined)
assert.equal(giroDe(escolar.meta).tipo, 'escolar')
assert.deepEqual(escolar.grades.filter((g) => g.level === 'primaria').map((g) => g.name), ['1° de primaria', '2° de primaria', '3° de primaria', '4° de primaria', '5° de primaria', '6° de primaria'])
const con = (giro?: Giro) => {
  const d = datosEscuelaNueva({ id: 'e', nombre: 'E', niveles: [...LEVELS], giro, correoContacto: 'c@example.com', admin: { id: 'a', nombre: 'A', correo: 'a@example.com' }, hoy: new Date('2027-01-02T12:00:00Z') })
  return { ...d, audit: [] }
}
assert.deepEqual(con({ tipo: 'escolar' }), con(), 'elegir «Escolar» es exactamente lo de siempre')
for (const giro of [{ tipo: 'otro' }, { tipo: 'deporte', subtipo: 'ingles' }, 'deporte']) assert.equal((await registro(`Mala ${JSON.stringify(giro).length}`, giro)).status, 400)
for (const g of giros) {
  const d = con(g)
  assert.deepEqual(d.meta.giro, g)
  assert.ok(!/primaria|secundaria|kínder|semestre/i.test(d.grades.map((x) => x.name).join()), `${g.tipo}: sin grados escolares`)
  assert.equal(new Set(d.groups.map((x) => x.id)).size, d.groups.length)
  for (const x of d.grades) assert.ok(d.groups.some((y) => y.gradeId === x.id) && d.subjects.some((s) => s.level === x.level), `${g.tipo}: «${x.name}» tiene grupo y materias`)
  for (const n of [...d.grades, ...d.subjects].map((x) => x.name)) assert.ok(/^Sub-\d+$/.test(n) || n in textos, `«${n}» tiene inglés`)
}
ok('registro: se guarda el giro con su especialidad y arranca con sus categorías, grupos y materias; sin giro o con «Escolar», todo queda como siempre; uno inválido se rechaza')

// ───────────── (c) Marca ─────────────
const alta = await registro('Club Norte', { tipo: 'deporte', subtipo: 'futbol' })
assert.equal(alta.status, 201)
const A = alta.body as unknown as SesionPublica
let db = await leer(A.token)
assert.deepEqual(db.meta.giro, { tipo: 'deporte', subtipo: 'futbol' })
const t0 = (sin.body as unknown as SesionPublica).token
const antes = await leer(t0)
const bitacora = { id: 'au-giro', at: '2027-01-02T10:00:00', actorKey: 'x', actorName: 'x', role: 'admin', action: 'Cambió el giro de la escuela', detail: 'Escolar → Idiomas · Inglés', kind: 'cambio' }
const cambio = await guardar(t0, { op: 'lote', operaciones: [{ op: 'meta', cambios: { giro: { tipo: 'idiomas', subtipo: 'ingles' } } }, mas('audit', bitacora)] })
assert.equal(cambio.status, 200, JSON.stringify(cambio.body))
const despues = await leer(t0)
assert.deepEqual(despues.meta.giro, { tipo: 'idiomas', subtipo: 'ingles' })
assert.ok(despues.audit.some((a) => a.action === bitacora.action && a.detail === bitacora.detail && a.actorName === 'Dirección'))
assert.deepEqual({ ...despues, meta: { ...despues.meta, giro: undefined }, audit: [] }, { ...antes, meta: { ...antes.meta, giro: undefined }, audit: [] })
ok('Marca: cambiar el giro se guarda, queda en la bitácora a nombre de quien entró y no cambia ningún otro dato')

// ───────────── (d) Progreso ─────────────
const [g1, g2] = [db.groups[0]!, db.groups[1]!]
const docente = (n: string) => ({ id: `do-${n}`, firstName: `Docente${n}`, lastName: 'Prueba', email: `do-${n}@example.com`, phone: '5551112222', specialty: '', active: true })
const tutor = (n: string) => ({ id: `tu-${n}`, firstName: `Tutor${n}`, lastName: 'Prueba', relation: 'Madre', email: `tu-${n}@example.com`, phone: '5550001111', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null })
const alumno = (n: string, g: string) => ({ id: `al-${n}`, firstName: `Persona${n}`, lastName: 'Prueba', birthDate: '2016-05-01', curp: '', groupId: g, guardianIds: [`tu-${n}`], enrollmentId: `M-${n}`, status: 'activo', createdAt: '2027-01-02T10:00:00', qrCode: `QR-${n}`, email: `al-${n}@example.com` })
const materia = db.subjects.find((s) => s.level === 'primaria')!.id
assert.equal((await guardar(A.token, { op: 'lote', operaciones: [mas('teachers', docente('1'), docente('2')), mas('guardians', tutor('1'), tutor('2')), mas('students', alumno('1', g1.id), alumno('2', g2.id)), mas('assignments', { id: 'as-1', groupId: g1.id, subjectId: materia, teacherId: 'do-1' }, { id: 'as-2', groupId: g2.id, subjectId: materia, teacherId: 'do-2' })] })).status, 200)
const entrar = async (tipo: string, referencia: string) => {
  buzon.length = 0
  const r = await pedir('cuenta/invitar', { token: A.token, cuerpo: { personas: [{ tipo, referencia, correo: `${referencia}@example.com`, nombre: 'X' }] } })
  assert.equal((r.body.resultados as ResultadoInvitacion[])[0]!.estado, 'enviada')
  const liga = decodeURIComponent(/#\/invitacion\/([^\s"<]+)/.exec(buzon[0]!.texto)![1]!)
  const s = await pedir('cuenta/aceptar', { cuerpo: { token: liga, contrasena: CLAVE, aceptaTerminos: true } })
  assert.equal(s.status, 200)
  return { token: (s.body as unknown as SesionPublica).token, correo: buzon[0]! }
}
const D = await entrar('docente', 'do-1')
assert.match(D.correo.texto, /el perfil de entrenador/i)
const F = await entrar('familia', 'tu-1')
const E = await entrar('alumno', 'al-1')
assert.doesNotMatch(E.correo.texto, QUEDAN)
const avance = (o: Partial<Avance> = {}): Avance => ({ id: 'av-1', studentId: 'al-1', groupId: g1.id, kind: 'nivel', name: 'Sub-10', next: 'Sub-12', note: 'Muy bien', date: '2027-01-02', at: '2027-01-02T10:00:00', recordedBy: 'docente:do-1', recordedByName: 'Otra persona', status: 'pendiente', ...o })
for (const [que, x] of Object.entries({
  'publicarlo sin la escuela': avance({ status: 'validado' }),
  'a nombre de otra persona': avance({ recordedBy: 'docente:do-2' }),
  'a quien no es de su grupo': avance({ studentId: 'al-2', groupId: g2.id }),
  'con un campo extra': { ...avance(), reviewedBy: 'admin:x' },
})) assert.equal((await guardar(D.token, mas('progress', x))).status, 403, `docente no puede ${que}`)
for (const p of [F, E]) assert.equal((await guardar(p.token, mas('progress', avance({ recordedBy: p === F ? 'familia:tu-1' : 'alumno:al-1' })))).status, 403, 'familia y estudiante no registran')
assert.equal((await guardar(D.token, mas('progress', avance()))).status, 200)
assert.equal((await leer(D.token)).progress[0]!.recordedByName, 'Docente1 Prueba', 'firma quien entró, no lo que mandó la app')
for (const p of [F, E]) assert.deepEqual((await leer(p.token)).progress, [], 'sin validar, no lo ven')
for (const cuerpo of [{ op: 'update', tabla: 'progress', id: 'av-1', cambios: { status: 'validado' } }, { op: 'upsert', tabla: 'progress', filas: [avance({ status: 'validado' })] }, { op: 'remove', tabla: 'progress', ids: ['av-1'] }]) assert.notEqual((await guardar(D.token, cuerpo)).status, 200, `docente no puede ${cuerpo.op}`)
const clave = `admin:${A.perfil!.referencia}`
const firmado = (await leer(A.token)).progress[0]!
assert.equal((await guardar(A.token, { op: 'upsert', tabla: 'progress', filas: [{ ...firmado, status: 'validado', reviewedBy: clave, reviewedByName: 'Otra', reviewedAt: '2027-01-02T11:00:00' }] })).status, 200)
for (const p of [F, E]) {
  const [a] = (await leer(p.token)).progress
  assert.deepEqual([a!.name, a!.recordedByName, a!.reviewedByName, a!.recordedBy, a!.reviewedBy], ['Sub-10', 'Docente1 Prueba', 'Dirección', '', ''])
}
assert.equal((await guardar(A.token, mas('progress', avance({ id: 'av-2', studentId: 'al-2', groupId: g2.id, recordedBy: clave, status: 'validado' }), avance({ id: 'av-3', name: 'Sub-12', recordedBy: clave, status: 'rechazado', reason: 'Falta una prueba' })))).status, 200)
assert.deepEqual((await leer(F.token)).progress.map((a) => a.id), ['av-1'], 'ni lo de otras personas ni lo no validado')
assert.deepEqual((await leer(D.token)).progress.map((a) => a.id).sort(), ['av-1', 'av-3'])
assert.deepEqual((await leer(t0)).progress, [], 'otra escuela no ve nada')
db = await leer(A.token)
const yo = db.students.find((s) => s.id === 'al-1')!
assert.deepEqual([nivelDe(db, yo).actual, nivelDe(db, yo).siguiente], ['Sub-10', 'Sub-12'], 'nivel actual y siguiente')
ok('progreso: quien enseña solo registra por validar y solo de sus grupos, con su nombre real; la escuela valida; la familia y quien avanzó lo ven hasta entonces; nadie ve lo de otras personas ni otras escuelas')

assert.deepEqual(['35.20', '1:05.2', '01:05,20', '65.20', '1:75.00', 'hola', '0', ''].map(leerTiempo), ['00:35.20', '01:05.20', '01:05.20', '01:05.20', null, null, null, null])
for (const g of giros) {
  const m = muestraDeGiro(semilla, g)
  assert.ok(m.progress.some((a) => a.status === 'pendiente') && m.progress.some((a) => a.status === 'validado'))
  assert.equal(new Set(m.grades.map((x) => `${x.level}${x.name}`)).size, m.grades.length, `${g.tipo}: la demo no repite nombres`)
  for (const s of m.students.filter((x) => x.status === 'activo').slice(0, 20)) assert.ok(nivelDe(m, s).actual, `${g.tipo}: ${s.id} tiene nivel`)
  if (g.subtipo === 'natacion') assert.ok(marcasDeAlumno(m, m.students[0]!.id).every((x) => x.mejor.value! <= x.ultima.value!))
}
for (const [role, ruta] of [['admin', '/admin/progreso'], ['docente', '/docente/progreso'], ['familia', '/familia/progreso'], ['alumno', '/alumno/progreso']] as const) {
  assert.equal(puedeIr({ role }, ruta), false, 'en una escuela escolar no se ofrece')
  for (const giro of ['deporte', 'idiomas', 'talleres'] as const) assert.equal(puedeIr({ role, giro }, ruta), true)
}
assert.equal(leerGiro({ tipo: 'deporte', subtipo: '' })?.subtipo, undefined)

// ───────────── (e) Correos ─────────────
const correo = (giro: unknown) => mensajeConLiga({ para: 'a@example.com', asunto: 'Recibo · Alumno Feliz', saludo: 'Hola:', parrafos: ['Alumno: Ana', 'Habla con tu docente'], boton: 'Ver', liga: 'https://x.test/#/docente/alumnos', pie: 'El grupo', enGiro: palabrasDe({ giro }, ['Alumno Feliz']) })
assert.equal(correo({ tipo: 'deporte' }).asunto, 'Recibo · Alumno Feliz')
assert.match(correo({ tipo: 'deporte' }).texto, /Jugador: Ana\nHabla con tu entrenador\n/)
assert.match(correo({ tipo: 'deporte' }).texto, /#\/docente\/alumnos/)
assert.match(correo(undefined).texto, /Alumno: Ana\nHabla con tu docente\n/)
ok('correos, demo y pantallas: las palabras del giro en asunto y cuerpo, sin tocar nombres ni ligas; «Progreso» se ofrece solo fuera de lo escolar')
log(`✓ Mensaje 125: ${pasos} bloques`)
process.exit(0)
