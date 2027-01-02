/**
 * Mensaje 126 — giro de la institución en tres niveles, con Postgres en memoria (PGlite) y la API real:
 *   (a) catálogo: 20 categorías, lo que pidió la propuesta, claves únicas y buscador;
 *   (b) palabras: cada conjunto sobre TODOS los textos de la app, en español y concordando; las del Mensaje 125 no cambian;
 *   (c) registro con los tres niveles y modalidades; lo que no está en el catálogo se rechaza;
 *   (d) cambiarlo: solo la dirección, con bitácora, sin tocar otro dato, y solo en su escuela;
 *   (e) una escuela existente queda exactamente igual.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { olvidarUsos } from '../api/_lib/limites'
import type { Mensaje } from '../api/_lib/correo'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import { datosEscuelaNueva } from '../src/data/escuelaNueva'
import type { Database } from '../src/data/types'
import { buscarGiro, cambiosDeGiro, CATALOGO, categoria, nombreGiro, TEXTOS_CATALOGO, validarGiro } from '../src/lib/catalogoGiros'
import { conGrados, esDeSiempre, giroDe, giroPermite, GIROS, leerGiro, palabrasDelGiro, REGLAS, type Giro } from '../src/lib/giro'
import { muestraDeGiro } from '../src/lib/giroDemo'
import { LEVELS } from '../src/lib/scope'
import { creaVocabulario } from '../src/lib/vocabulario'

let pasos = 0
const log = console.log
const ok = (m: string) => log(`  ✓ ${++pasos}. ${m}`)
log('Mensaje 126: giro de la institución en tres niveles')
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const textos = JSON.parse(readFileSync('src/lib/ingles/diccionario.json', 'utf8')) as Record<string, string>

// ───────────── (a) Catálogo ─────────────
assert.equal(CATALOGO.length, 20)
assert.deepEqual(CATALOGO.map((c) => c.id), GIROS, 'las fichas van en el orden de las reglas')
for (const c of CATALOGO) {
  const claves = [...c.subgiros, ...c.especialidades].map(([id]) => id)
  assert.equal(new Set(claves).size, claves.length, `${c.id}: una clave repetida`)
  assert.ok(c.subgiros.length >= 5 && c.especialidades.length >= 4 && c.descripcion)
  for (const [id] of c.subgiros) assert.ok(validarGiro({ tipo: c.id, subtipo: id, nombre: 'Mi giro' }), `${c.id}.${id}`)
  for (const [id] of c.especialidades) assert.ok(validarGiro({ tipo: c.id, especialidades: [`${c.id}.${id}`] })?.especialidades, `${c.id}.${id}`)
}
for (const t of TEXTOS_CATALOGO) assert.ok(t in textos, `«${t}» tiene inglés`)
const PEDIDOS: Record<string, string[]> = {
  escolar: ['Maternal', 'Preescolar', 'Primaria', 'Secundaria', 'Bachillerato', 'Universidad', 'Posgrados', 'Educación técnica'],
  idiomas: ['Inglés', 'Francés', 'Alemán', 'Italiano', 'Portugués', 'Chino mandarín', 'Lengua de señas'],
  deporte: ['Fútbol', 'Básquetbol', 'Voleibol', 'Natación', 'Artes marciales', 'Gimnasia', 'Atletismo', 'Tenis', 'Fútbol americano'],
  otros: ['Otro giro'],
}
for (const [t, nombres] of Object.entries(PEDIDOS)) for (const n of nombres) assert.ok(categoria(t as Giro['tipo']).subgiros.some(([, x]) => x === n), `falta «${n}»`)
assert.deepEqual(buscarGiro('NATACION'), [{ tipo: 'deporte', subtipo: 'natacion' }], 'sin acentos ni mayúsculas')
assert.ok(buscarGiro('piano').some((h) => h.subtipo === 'piano'))
assert.deepEqual(buscarGiro('zzz'), [])
assert.equal(nombreGiro({ tipo: 'otros', subtipo: 'personalizado', nombre: 'Escuela de magia' }), 'Otros centros de enseñanza · Escuela de magia')
ok(`catálogo: 20 categorías, ${CATALOGO.reduce((n, c) => n + c.subgiros.length, 0)} subgiros y ${CATALOGO.reduce((n, c) => n + c.especialidades.length, 0)} especialidades, con inglés; el buscador no distingue acentos`)

// ───────────── (b) Palabras ─────────────
const di = (g: Giro, t: string) => creaVocabulario(g)?.es(t) ?? t
const v2 = (tipo: Giro['tipo'], subtipo?: string): Giro => ({ tipo, subtipo, v: 2 })
const CUATRO = ['Alumnado', 'Docentes', 'Grupos', 'Materias']
for (const [g, esperado] of [
  [v2('escolar'), ['Alumnado', 'Docentes', 'Grupos', 'Materias']],
  [v2('escolar', 'universidad'), ['Estudiantes', 'Catedráticos', 'Grupos', 'Materias']],
  [v2('guarderia'), ['Niños', 'Educadoras', 'Salas', 'Actividades']],
  [v2('deporte'), ['Deportistas', 'Entrenadores', 'Equipos', 'Disciplinas']],
  [v2('deporte', 'futbol'), ['Jugadores', 'Entrenadores', 'Equipos', 'Disciplinas']],
  [v2('deporte', 'natacion'), ['Nadadores', 'Instructores', 'Equipos', 'Disciplinas']],
  [v2('idiomas'), ['Estudiantes', 'Profesores', 'Niveles', 'Cursos']],
  [v2('musica'), ['Alumnos', 'Maestros', 'Grupos', 'Instrumentos']],
  [v2('talleres'), ['Participantes', 'Instructores', 'Talleres', 'Actividades']],
  [{ tipo: 'otros', palabras: 'musica' }, ['Alumnos', 'Maestros', 'Grupos', 'Instrumentos']],
  // Guardados en el Mensaje 125: las palabras que ya tenían.
  [{ tipo: 'deporte' }, ['Jugadores', 'Entrenadores', 'Equipos', 'Disciplinas']],
  [{ tipo: 'idiomas', subtipo: 'ingles' }, ['Estudiantes', 'Maestros', 'Niveles', 'Materias']],
  [{ tipo: 'talleres' }, ['Estudiantes', 'Instructores', 'Talleres', 'Materias']],
] as [Giro, string[]][]) assert.deepEqual(CUATRO.map((t) => di(g, t)), esperado, JSON.stringify(g))
for (const [g, de, a] of [
  [v2('guarderia'), 'Todos los grupos ya tienen docente', 'Todas las salas ya tienen educadora'], [v2('guarderia'), 'Grupo A creado', 'Sala A creada'], [v2('guarderia'), 'Inscribir alumna o alumno', 'Inscribir niña o niño'],
  [v2('musica'), 'Nueva materia', 'Nuevo instrumento'], [v2('musica'), 'Agregar la materia', 'Agregar el instrumento'], [v2('musica'), 'Nombre de la materia', 'Nombre del instrumento'],
  [v2('idiomas'), 'Cada docente crea los cursos de sus materias.', 'Cada profesor crea los cursos de sus materias.'],
  [v2('musica'), 'La gestión escolar, en un solo lugar.', 'La gestión escolar, en un solo lugar.'],
] as [Giro, string, string][]) assert.equal(di(g, de), a)
assert.equal(creaVocabulario(v2('guarderia'))!.en('Students', 'Alumnado'), 'Children')
const MAL = /(?<!\p{L})(?:(?:el|un|los|unos|del|al|este|ese|nuevo|otro|todos(?: los| sus| tus)?) (?:salas?|etapas?|disciplinas?|actividad(?:es)?|educadoras)|(?:la|las|una|esta|esa|nueva|otra|todas(?: las| sus| tus)?) (?:cursos?|instrumentos?|temas?|talleres|taller|equipos?|ambientes?|semestres?))(?!\p{L})/iu
const unos = new Map<string, Giro>()
for (const g of [...CATALOGO.flatMap((c) => [v2(c.id), ...c.subgiros.map(([id]) => v2(c.id, id))])]) if (creaVocabulario(g)) unos.set(palabrasDelGiro(g), g)
let revisados = 0
for (const [cuales, g] of unos) {
  const v = creaVocabulario(g)!
  const queda = cuales === 'musica' ? /(?<![\p{L}@./«])(alumnado|docentes?)(?![\p{L}@./])/iu : /(?<![\p{L}@./«])(alumn[oa]s?|alumnado|docentes?)(?![\p{L}@./])/iu
  for (const [es, en] of Object.entries(textos)) {
    const s = v.es(es)
    revisados++
    assert.ok(!/[\uE000\uE001]/.test(s + v.en(en, es)), `marca sin cerrar en «${es}»`)
    assert.ok(!queda.test(s), `${cuales}: «${es}» quedó «${s}»`)
    assert.deepEqual([...s.matchAll(/\{\d+\}/g)].map(String).sort(), [...es.matchAll(/\{\d+\}/g)].map(String).sort(), `«${es}» perdió un dato`)
    assert.ok(MAL.test(es) || !MAL.test(s), `${cuales}: concordancia en «${s}»`)
  }
}
ok(`palabras: ${unos.size} conjuntos sobre ${Object.keys(textos).length} textos (${revisados} revisiones), sin «alumnado» ni «docente», con sus datos y concordando; los giros guardados en el Mensaje 125 conservan las suyas`)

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
let n = 0
const registro = (giro?: unknown) => pedir('cuenta/registro', { cuerpo: { escuela: { nombre: `Institución ${++n}`, niveles: ['primaria'], correoContacto: 'c@example.com', ...(giro === undefined ? {} : { giro }) }, admin: { nombre: 'Dirección', correo: `dir-${n}@example.com`, contrasena: CLAVE }, aceptaTerminos: true } })
const leer = async (token: string) => {
  const r = await pedir('datos', { token })
  assert.equal(r.status, 200)
  return r.body as unknown as Database
}

// ───────────── (c) Registro ─────────────
const completo: Giro = { tipo: 'deporte', subtipo: 'natacion', v: 2, complementarios: ['idiomas.ingles', 'musica'], especialidades: ['deporte.alto-rendimiento', 'idiomas.conversacion'], propias: ['Waterpolo'], servicios: ['transporte', 'comedor'], modalidades: ['presencial', 'hibrida'] }
const alta = await registro(completo)
assert.equal(alta.status, 201, JSON.stringify(alta.body))
const A = (alta.body as unknown as SesionPublica).token
assert.deepEqual((await leer(A)).meta.giro, completo, 'los tres niveles y las modalidades se guardan completos')
for (const mal of [
  { tipo: 'nada' }, { ...completo, subtipo: 'ajedrez' }, { ...completo, complementarios: ['musica.futbol'] }, { ...completo, especialidades: ['deporte.nada'] }, { tipo: 'otros', subtipo: 'personalizado' }, { tipo: 'otros', subtipo: 'personalizado', nombre: ' x ' }, {}, [],
]) assert.equal((await registro(mal)).status, 400, JSON.stringify(mal))
assert.deepEqual(leerGiro({ tipo: 'musica', complementarios: ['musica', 'deporte', 'deporte.futbol', 'deporte.futbol', 7, 'x.y.z'], modalidades: ['flexible', 'otra', 'presencial'], servicios: 'todos', propias: ['  a  b ', '', 5], nombre: 'no aplica', palabras: 'deporte' }), { tipo: 'musica', complementarios: ['deporte.futbol'], propias: ['a b'], modalidades: ['presencial', 'flexible'] }, 'el principal no se repite, lo desconocido se ignora y la modalidad va aparte')
const nueva = (giro?: Giro) => ({ ...datosEscuelaNueva({ id: 'e', nombre: 'E', niveles: [...LEVELS], giro, correoContacto: 'c@example.com', admin: { id: 'a', nombre: 'A', correo: 'a@example.com' }, hoy: new Date('2027-01-02T12:00:00Z') }) })
for (const t of GIROS) {
  const d = nueva(v2(t))
  for (const x of d.grades) assert.ok(d.groups.some((y) => y.gradeId === x.id) && d.subjects.some((s) => s.level === x.level), `${t}: «${x.name}» tiene grupo y materias`)
  if (conGrados(v2(t))) assert.deepEqual({ ...d, meta: 0 }, { ...nueva(), meta: 0 }, `${t} arranca con los grados de siempre`)
  else assert.ok(!/primaria|secundaria|kínder|semestre/i.test(d.grades.map((x) => x.name).join()), `${t}: sin grados escolares`)
  for (const s of d.subjects) assert.ok(s.name in textos, `«${s.name}» tiene inglés`)
  const m = muestraDeGiro(semilla, v2(t))
  assert.equal(m.students, semilla.students, `${t}: la demo conserva a las mismas personas`)
  assert.equal(m.progress.length > (semilla.progress ?? []).length, REGLAS[t].progreso, `${t}: avances de muestra solo si lleva Progreso`)
  for (const r of ['admin', 'docente', 'familia', 'alumno']) assert.equal(giroPermite(t, `/${r}/progreso`), REGLAS[t].progreso)
}
ok('registro: se guardan principal, complementarios, especialidades, servicios y modalidades; lo que no existe en el catálogo se rechaza; los 20 giros arrancan con grupos y materias')

// ───────────── (d) y (e) ─────────────
const vieja = ((await registro()).body as unknown as SesionPublica).token
const antes = await leer(vieja)
assert.equal(antes.meta.giro, undefined)
assert.ok(esDeSiempre(giroDe(antes.meta)) && creaVocabulario(giroDe(antes.meta)) === null, 'una escuela existente no pasa por ningún cambio de palabras')
assert.deepEqual({ ...nueva({ tipo: 'escolar', v: 2 }), audit: 0 }, { ...nueva(), audit: 0 }, 'elegir Educación escolar es lo de siempre')
assert.deepEqual(muestraDeGiro(semilla, { tipo: 'escolar' }).grades, semilla.grades)
const lote = (giro: unknown, detail = '') => ({ op: 'lote', operaciones: [{ op: 'meta', cambios: { giro } }, { op: 'insert', tabla: 'audit', filas: [{ id: `au-${++n}`, at: '2027-01-02T10:00:00', actorKey: 'x', actorName: 'x', role: 'admin', action: 'Cambió el giro de la escuela', detail, kind: 'cambio' }] }] })
const detalle = cambiosDeGiro(giroDe(antes.meta), completo)
assert.equal(detalle, 'Principal: Educación escolar → Academias deportivas · Natación. Complementarios: ninguno → Inglés, Música. Especialidades: ninguno → Alto rendimiento, Conversación, Waterpolo. Servicios: ninguno → Transporte, Comedor. Modalidades: ninguno → Presencial, Híbrida')
assert.equal((await pedir('datos', { token: vieja, cuerpo: lote({ tipo: 'deporte', subtipo: 'nada' }) })).status, 400)
assert.deepEqual(await leer(vieja), antes, 'un giro que no existe no guarda nada')
assert.equal((await pedir('datos', { token: vieja, cuerpo: lote(completo, detalle) })).status, 200)
const despues = await leer(vieja)
assert.deepEqual(despues.meta.giro, completo)
assert.ok(despues.audit.some((a) => a.detail === detalle && a.actorName === 'Dirección'), 'queda en la bitácora a nombre de quien entró')
const sinGiro = (d: Database) => ({ ...d, audit: 0, meta: { ...d.meta, giro: undefined } })
assert.deepEqual(sinGiro(despues), sinGiro(antes), 'no toca ningún otro dato')
assert.equal((await pedir('datos', { token: vieja, cuerpo: lote({ tipo: 'escolar' }) })).status, 200)
assert.deepEqual(sinGiro(await leer(vieja)), sinGiro(antes), 'ida y vuelta: todo sigue ahí')
assert.deepEqual((await leer(A)).meta.giro, completo, 'la otra escuela no se entera')
await pedir('datos', { token: A, cuerpo: { op: 'insert', tabla: 'teachers', filas: [{ id: 'do-1', firstName: 'Docente', lastName: 'Prueba', email: 'do-1@example.com', phone: '', specialty: '', active: true }] } })
const inv = await pedir('cuenta/invitar', { token: A, cuerpo: { personas: [{ tipo: 'docente', referencia: 'do-1', correo: 'do-1@example.com', nombre: 'X' }] } })
assert.equal((inv.body.resultados as ResultadoInvitacion[])[0]!.estado, 'enviada')
assert.match(buzon.at(-1)!.texto, /el perfil de instructor/i, 'el correo usa las palabras del giro')
const D = ((await pedir('cuenta/aceptar', { cuerpo: { token: decodeURIComponent(/#\/invitacion\/([^\s"<]+)/.exec(buzon.at(-1)!.texto)![1]!), contrasena: CLAVE, aceptaTerminos: true } })).body as unknown as SesionPublica).token
assert.equal((await pedir('datos', { token: D, cuerpo: { op: 'meta', cambios: { giro: { tipo: 'musica' } } } })).status, 403, 'quien enseña no cambia el giro')
assert.deepEqual((await leer(D)).meta.giro, completo, 'pero ve la app con él')
ok('cambiarlo: solo la dirección, con antes y después en la bitácora, sin tocar otro dato y solo en su escuela; una escuela existente queda igual')
log(`✓ Mensaje 126: ${pasos} bloques`)
process.exit(0)
