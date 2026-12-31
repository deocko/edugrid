/**
 * Mensaje 99 — IA del campus, etapas 0 y 1, con Postgres en memoria (PGlite), la API real y un proveedor simulado:
 *   (a) sin llave no existe: nadie la ve, nada falla y el resto de la app sigue igual;
 *   (b) con proveedor sigue apagada; solo la administración la enciende y queda en la bitácora;
 *   (c) propone un borrador que ninguna otra persona recibe, ni por /api/datos; solo la aprobación crea la tarea;
 *   (d) al proveedor solo viajan tipo, tema, nivel y texto; con datos del alumnado no se manda nada;
 *   (e) si falla o tarda, mensaje claro y nada se crea;
 *   (f) al llegar al tope se apaga sola, avisa y varias peticiones juntas no lo rebasan;
 *   (g) otra escuela no ve ni cambia nada, tampoco por RLS directo en la base.
 * Corre con: npm run prueba:api (al final). Nunca llama a internet. Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { ErrorProveedorIA, proveedorIADe, proveedorSimulado, type ProveedorIA } from '../api/_lib/iaProveedor'
import { enEscuela } from '../api/_lib/servicio'
import type { Database } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import { datosPersonales, EJEMPLO_IA, type BorradorIA, type EstadoIA, type PeticionIA, type RegistroIA } from '../src/lib/ia'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_SIMULAR_PRUEBA: 'si' }
let ahora = new Date('2026-12-07T16:00:00Z')
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => ahora }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
const avisos: string[] = []
console.warn = (...a: unknown[]) => void avisos.push(a.join(' '))
let pasos = 0
const ok = (m: string) => log(`  ✓ ${++pasos}. ${m}`)

type Resp<T> = { status: number; body: T & { error?: string; ia?: string } }
const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, token?: string, query = ''): Promise<Resp<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Resp<T>['body'] }
}
const datos = async (token?: string, cuerpo?: unknown): Promise<Resp<Database>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Resp<Database>['body'] }
}

log('Mensaje 99: IA del campus para la persona docente, en la API')

// ── Dos escuelas; en cada una, una docente con su curso. En la A, además, alumna, familia y personal con rol.
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
const crearEscuela = async (letra: string) => {
  const dir = await cuenta<SesionPublica>('registro', { producto: 'ambos', escuela: { nombre: `Colegio IA ${letra} (prueba)`, niveles: ['primaria'], correoContacto: `c@ia-${letra}.example.com` }, admin: { nombre: `Dirección ${letra}`, correo: `dir@ia-${letra}.example.com`, contrasena: 'Campus-2026' }, aceptaTerminos: true })
  assert.equal(dir.status, 201, JSON.stringify(dir.body))
  const r = await datos(dir.body.token, { op: 'lote', operaciones: [
    { op: 'insert', tabla: 'teachers', filas: [{ id: 't-ana', firstName: 'Ana', lastName: `Prueba ${letra}`, email: `ana@ia-${letra}.example.com`, phone: '', specialty: '', active: true }, { id: 't-luis', firstName: 'Luis', lastName: 'Prueba', email: `luis@ia-${letra}.example.com`, phone: '', specialty: '', active: true }] },
    { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }, { id: 'as-2', groupId: grupo, subjectId: 's-primaria-2', teacherId: 't-luis' }] },
    { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba', relation: 'Madre', email: `marta@ia-${letra}.example.com`, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
    { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Regina', lastName: 'Montes Lara', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'MAT-0042', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${letra}` }] },
    { op: 'insert', tabla: 'courses', filas: [{ id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: '2026-12-07T16:00:00Z' }] },
  ] })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const invitar = async (tipo: string, referencia: string, q: string) => {
    const inv = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas: [{ tipo, referencia, correo: `${q}@ia-${letra}.example.com`, nombre: q }] }, dir.body.token)
    const liga = inv.body.resultados[0]?.liga
    assert.ok(liga, JSON.stringify(inv.body))
    const ac = await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Campus-2026', aceptaTerminos: true })
    assert.equal(ac.status, 200, JSON.stringify(ac.body))
    return ac.body
  }
  return { dir: dir.body, ana: await invitar('docente', 't-ana', 'ana'), luis: await invitar('docente', 't-luis', 'luis'), regina: await invitar('alumno', 'al-1', 'regina'), marta: await invitar('familia', 'tu-1', 'marta') }
}
const A = await crearEscuela('a')
const B = await crearEscuela('b')
const estado = async (token?: string) => {
  const r = await cuenta<EstadoIA>('ia-estado', undefined, token)
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body
}
const pedido = (extra: Partial<PeticionIA> = {}) => ({ cursoId: 'cur-1', tipo: 'tarea', tema: 'Los sustantivos', nivel: '1° de primaria', texto: 'Con ejemplos del mercado', ...extra })
const generar = (token: string, extra: Partial<PeticionIA> & { cursoId?: string } = {}) => cuenta<{ borrador: BorradorIA; activa: boolean }>('ia-generar', { ...pedido(extra), ...(extra.cursoId ? { cursoId: extra.cursoId } : {}) }, token)
const bitacora = async (token: string) => (await datos(token)).body.audit
const tareas = async (token: string) => (await datos(token)).body.homework.length

// ── (a) Sin llave
assert.equal(proveedorIADe({}), null)
assert.equal(proveedorIADe({ EDUGRID_IA_LLAVE: '  ' }), null)
const denegadosAntes = (await bitacora(A.dir.token)).filter((x) => x.kind === 'denegado').length
for (const t of [undefined, A.dir.token, A.ana.token, A.regina.token, A.marta.token]) assert.deepEqual(await estado(t), { disponible: false, activa: false })
assert.equal((await cuenta('ia-config', { activa: true }, A.dir.token)).status, 404, 'sin proveedor no se puede encender')
assert.equal((await generar(A.ana.token)).status, 404)
assert.equal((await bitacora(A.dir.token)).filter((x) => x.kind === 'denegado').length, denegadosAntes, 'consultar el estado no deja «acceso denegado»')
ok('(a) sin llave: «no disponible» para todos los perfiles, sin errores; no se puede encender')

// ── (b) Con proveedor: apagada hasta que la administración la encienda
const enviados: PeticionIA[] = []
const simulado = proveedorSimulado()
let responder: ProveedorIA['generar'] = simulado.generar
entorno.ia = { ...simulado, generar: (p, s) => (enviados.push(p), responder(p, s)) }
assert.deepEqual(await estado(), { disponible: true, activa: false }, 'la demo solo sabe que la función existe')
const e0 = await estado(A.dir.token)
assert.equal(e0.activa, false)
assert.deepEqual(e0.admin, { mes: '2026-12', gasto: 0, tope: 200, apagadaPorTope: false, peticiones: 0 })
assert.deepEqual(await estado(A.ana.token), { disponible: true, activa: false })
for (const t of [A.regina.token, A.marta.token]) assert.deepEqual(await estado(t), { disponible: false, activa: false })
const apagada = await generar(A.ana.token)
assert.equal(apagada.status, 403)
assert.equal(apagada.body.ia, 'apagada')
for (const s of [A.ana, A.regina, A.marta]) assert.equal((await cuenta('ia-config', { activa: true }, s.token)).status, 403)
assert.equal((await cuenta('ia-config', { activa: true })).status, 401)
assert.equal((await cuenta<EstadoIA>('ia-config', { activa: true }, A.dir.token)).body.activa, true)
assert.ok((await bitacora(A.dir.token)).some((x) => x.action === 'Cambió la IA del campus' && x.detail === 'Encendió la IA del campus' && x.actorName === 'Dirección a'))
for (const tope of [0, -5, 1e9, 'x']) assert.equal((await cuenta('ia-config', { tope }, A.dir.token)).status, 400)
assert.equal(enviados.length, 0)
ok('(b) apagada por omisión; solo la administración la enciende o cambia el tope, y queda en la bitácora')

// ── (c) Propuesta → edición → aprobación
const antes = await tareas(A.regina.token)
const g = await generar(A.ana.token)
assert.equal(g.status, 201, JSON.stringify(g.body))
const b1 = g.body.borrador
assert.equal(b1.estado, 'propuesta')
assert.equal(b1.generadoPor, 'Ana Prueba a')
for (const s of [A.dir, A.ana, A.luis, A.regina, A.marta]) assert.ok(!JSON.stringify((await datos(s.token)).body).includes('borrador simulado'), 'la propuesta no viaja por /api/datos a nadie')
assert.equal(await tareas(A.regina.token), antes)
for (const s of [A.regina, A.marta, A.dir]) assert.equal((await cuenta('ia-borradores', undefined, s.token, '?curso=cur-1')).status, 403)
assert.deepEqual((await cuenta<{ borradores: BorradorIA[] }>('ia-borradores', undefined, A.luis.token, '?curso=cur-1')).body.borradores, [])
assert.equal((await cuenta('ia-aprobar', { id: b1.id, titulo: 'x', contenido: 'x', fecha: '2026-12-11', formatos: ['foto'] }, A.luis.token)).status, 404, 'otra docente no la aprueba')
assert.equal((await generar(A.luis.token)).status, 403, 'Luis no da ese curso')
for (const accion of ['ia-generar', 'ia-guardar', 'ia-aprobar', 'ia-descartar']) assert.equal((await cuenta(accion, { ...pedido(), id: b1.id }, A.regina.token)).status, 403)
assert.notEqual((await datos(A.ana.token, { op: 'insert', tabla: 'ia_borradores', filas: [{ id: 'x' }] })).status, 200)
const ed = await cuenta<{ borrador: BorradorIA }>('ia-guardar', { id: b1.id, titulo: 'Sustantivos del mercado', contenido: 'Escribe cinco sustantivos.' }, A.ana.token)
assert.equal(ed.body.borrador.estado, 'propuesta')
assert.equal(ed.body.borrador.editadoPor, 'Ana Prueba a')
const aprobar = { id: b1.id, titulo: 'Sustantivos del mercado', contenido: 'Escribe cinco sustantivos que veas.', fecha: '2026-12-11', formatos: ['foto'] }
for (const mal of [{ fecha: '' }, { fecha: '2026-12-01' }, { formatos: [] }, { titulo: ' ' }]) assert.equal((await cuenta('ia-aprobar', { ...aprobar, ...mal }, A.ana.token)).status, 400)
assert.equal(await tareas(A.regina.token), antes)
const dobles = await Promise.all([cuenta<{ destino: string }>('ia-aprobar', aprobar, A.ana.token), cuenta('ia-aprobar', aprobar, A.ana.token)])
assert.deepEqual(dobles.map((r) => r.status).sort(), [201, 409], 'aprobar dos veces crea una sola tarea')
const vista = (await datos(A.regina.token)).body.homework.filter((h) => h.courseId === 'cur-1')
assert.equal(vista.length, 1)
assert.equal(vista[0]!.description, 'Escribe cinco sustantivos que veas.')
assert.deepEqual([vista[0]!.dueDate, vista[0]!.formats, vista[0]!.teacherId], ['2026-12-11', ['foto'], 't-ana'])
ok('(c) la propuesta solo la recibe su docente; la alumna ve la tarea hasta que se aprueba, con lo editado y una sola vez')

const rub = (await generar(A.ana.token, { tipo: 'rubrica', tema: 'Exposición oral' })).body.borrador
assert.equal((await datos(A.regina.token)).body.courseMaterials.length, 0)
assert.equal((await cuenta('ia-aprobar', { id: rub.id, titulo: rub.titulo, contenido: rub.contenido }, A.ana.token)).status, 201)
assert.equal((await datos(A.regina.token)).body.courseMaterials[0]?.title, rub.titulo)
const retro = (await generar(A.ana.token, { tipo: 'retroalimentacion', tema: 'Ortografía por mejorar' })).body.borrador
assert.equal((await cuenta('ia-guardar', { id: retro.id, titulo: 'x', contenido: 'x'.repeat(1001) }, A.ana.token)).status, 400, 'cabe en el comentario de una entrega')
assert.equal((await cuenta<{ destino: null }>('ia-aprobar', { id: retro.id, titulo: retro.titulo, contenido: retro.contenido }, A.ana.token)).body.destino, null)
assert.ok(!JSON.stringify((await datos(A.regina.token)).body).includes('Ortografía por mejorar'), 'la retroalimentación aprobada no se publica')
const mios = (await cuenta<{ borradores: BorradorIA[] }>('ia-borradores', undefined, A.ana.token, '?curso=cur-1')).body.borradores
assert.deepEqual(mios.map((x) => [x.tipo, x.estado]), [['retroalimentacion', 'aprobada']])
const des = (await generar(A.ana.token)).body.borrador
assert.equal((await cuenta('ia-descartar', { id: des.id }, A.ana.token)).status, 200)
assert.equal((await cuenta('ia-aprobar', { ...aprobar, id: des.id }, A.ana.token)).status, 409)
const reg = (await cuenta<{ registro: RegistroIA[] }>('ia-registro', undefined, A.dir.token)).body.registro
assert.deepEqual(reg.map((r) => r.estado).sort(), ['aprobada', 'aprobada', 'aprobada', 'descartada'])
const r1 = reg.find((r) => r.id === b1.id)!
assert.deepEqual([r1.generadoPor, r1.editadoPor, r1.aprobadoPor], Array(3).fill('Ana Prueba a'))
assert.ok(!JSON.stringify(reg).includes('mercado'), 'el registro no trae el contenido')
assert.equal((await cuenta('ia-registro', undefined, A.ana.token)).status, 403)
ok('(c) rúbrica a materiales, retroalimentación guardada sin publicar, descarte; la administración ve quién generó, editó y aprobó')

// ── (d) Nada del alumnado sale al proveedor
assert.deepEqual(enviados[0], { tipo: 'tarea', tema: 'Los sustantivos', nivel: '1° de primaria', texto: 'Con ejemplos del mercado' }, 'viajan exactamente cuatro campos')
const n = enviados.length
const conDatos: Partial<PeticionIA>[] = [
  { texto: 'Regina no entregó la tarea' },
  { texto: 'para regina, que va atrasada' },
  { tema: 'Avance de Montes Lara' },
  { texto: 'Alumna Lara? No: REGINA MONTES' },
  { texto: 'Su matrícula es mat-0042' },
  { texto: 'Escribe a marta@ia-a.example.com' },
  { texto: 'Llama al 55 1234 5678' },
  { nivel: 'Primaria de Regina' },
  { texto: 'CURP MOLR190501MDFNRGA1' },
]
for (const c of conDatos) {
  const r = await generar(A.ana.token, c)
  assert.equal(r.status, 400, JSON.stringify(c))
  assert.equal(r.body.ia, 'datos-personales')
}
assert.equal(enviados.length, n, 'no se llamó al proveedor')
const alguien = (firstName: string, lastName: string, groupId = 'g') => ({ firstName, lastName, groupId, curp: '', enrollmentId: '' })
const libre = (t: string, ...a: ReturnType<typeof alguien>[]) => assert.equal(datosPersonales(t, a, 'g'), null, t)
libre('La vida de Benito Juárez', alguien('Benito', 'Pérez Ruiz'))
libre('Poemas de Sor Juana Inés de la Cruz', alguien('Juana', 'López Mora'))
libre('La luz del sol y las plantas', alguien('Luz', 'Pérez'), alguien('Sol', 'Díaz'))
libre('Regina Coeli y otras obras', alguien('Regina', 'Montes', 'otro grupo'))
libre('Sumas hasta 1000000 y fracciones 3/4, 5/8 y 7/16', alguien('Ana', 'Ruiz'))
assert.ok(datosPersonales('Luz necesita repasar', [alguien('Luz', 'Pérez')], 'g'))
assert.ok(datosPersonales('Benito Juárez necesita repasar', [alguien('Benito', 'Juárez Luna', 'otro grupo')], 'g'), 'nombre con apellido, de toda la escuela')
assert.ok(datosPersonales('José Ángel de la Peña', [alguien('José Ángel', 'De la Peña Ruiz', 'otro')], 'g'))
for (const largo of [{ tema: 'x'.repeat(201) }, { texto: 'x '.repeat(1000) }, { tema: ' ' }, { tipo: 'tutor' as never }]) assert.equal((await generar(A.ana.token, largo)).status, 400)
ok('(d) al proveedor solo llegan tipo, tema, nivel y texto; nombres, matrícula, CURP, correo o teléfono se detienen antes')

// ── (e) Falla y tardanza
const gastoDe = async (token: string) => (await estado(token)).admin!.gasto
const g0 = await gastoDe(A.dir.token)
const falla = await generar(A.ana.token, { tema: 'FALLA' })
assert.equal(falla.status, 502)
assert.match(falla.body.error!, /continúa a mano/)
assert.equal(await gastoDe(A.dir.token), g0, 'una petición rechazada no cuesta')
entorno.iaEsperaMs = 30
let cortada = false
responder = (_p, s) => new Promise((_, no) => s.addEventListener('abort', () => ((cortada = true), no(new ErrorProveedorIA('cortada', 'desconocido')))))
assert.equal((await generar(A.ana.token)).status, 502)
assert.ok(cortada, 'se corta la llamada')
const conservado = (await gastoDe(A.dir.token)) - g0
assert.ok(conservado > 2 && conservado < 3, `si no se sabe el costo se cuenta el máximo (${conservado})`)
responder = async () => ({ titulo: 'x', contenido: '   ', tokensEntrada: 10, tokensSalida: 10 })
assert.equal((await generar(A.ana.token)).status, 502, 'una respuesta vacía no es un borrador')
responder = simulado.generar
entorno.iaEsperaMs = undefined
assert.ok(!avisos.join(' ').includes('mercado'), 'el registro del servidor no guarda lo que escribió la persona docente')
assert.equal((await cuenta<{ borradores: BorradorIA[] }>('ia-borradores', undefined, A.ana.token, '?curso=cur-1')).body.borradores.filter((x) => x.estado === 'propuesta').length, 0)
ok('(e) si el proveedor falla, tarda o responde vacío: mensaje claro, no se crea nada y la llamada se corta')

// ── (f) Tope. Cada borrador simulado cuesta $0.408; se aparta un máximo de $2.64.
assert.equal((await cuenta('ia-config', { activa: true, tope: 20 }, B.dir.token)).status, 200)
let enVuelo = 0
let maximo = 0
responder = async (p, s) => {
  maximo = Math.max(maximo, ++enVuelo)
  await new Promise((r) => setTimeout(r, 40))
  enVuelo--
  return simulado.generar(p, s)
}
const juntas = await Promise.all(Array.from({ length: 12 }, () => generar(B.ana.token)))
assert.ok(maximo <= 7, `caben 7 máximos en $20, hubo ${maximo} a la vez`)
assert.ok(juntas.every((r) => r.status === 201 || r.status === 429), juntas.map((r) => r.status).join())
assert.equal((await estado(B.dir.token)).activa, true, 'lo apartado por peticiones en curso no apaga la IA')
responder = async (p, s) => ({ ...(await simulado.generar(p, s)), tokensSalida: 6000 })
let ultima = await generar(B.ana.token)
while (ultima.status === 201 && ultima.body.activa) ultima = await generar(B.ana.token)
assert.equal(ultima.status, 201, 'la petición que llega al tope sí entrega su borrador')
const eB = await estado(B.dir.token)
assert.equal(eB.activa, false)
assert.equal(eB.admin!.apagadaPorTope, true)
assert.ok(eB.admin!.gasto <= 20 && eB.admin!.gasto > 17, `gasto ${eB.admin!.gasto}`)
assert.equal((await generar(B.ana.token)).body.ia, 'apagada')
assert.equal((await bitacora(B.dir.token)).filter((x) => x.action === 'La IA del campus se apagó sola').length, 1)
assert.equal((await cuenta('ia-aprobar', { id: ultima.body.borrador.id, titulo: 'Última', contenido: 'Se aprueba aunque esté apagada', fecha: '2026-12-11', formatos: ['texto'] }, B.ana.token)).status, 201, 'lo ya generado no se pierde')
assert.equal((await cuenta('ia-config', { activa: true }, B.dir.token)).status, 409, 'sin margen no se vuelve a encender')
assert.equal((await cuenta<EstadoIA>('ia-config', { activa: true, tope: 40 }, B.dir.token)).body.activa, true)
assert.equal((await estado(B.dir.token)).admin!.apagadaPorTope, false)
ahora = new Date('2027-01-01T05:59:00Z')
// La sesión de diciembre ya venció: entra de nuevo.
const enero = (await cuenta<{ sesion: SesionPublica }>('iniciar', { correo: 'dir@ia-b.example.com', contrasena: 'Campus-2026' })).body.sesion.token
assert.equal((await estado(enero)).admin!.mes, '2026-12', 'el mes es el de la Ciudad de México')
ahora = new Date('2027-01-01T06:01:00Z')
assert.deepEqual([(await estado(enero)).admin!.mes, (await estado(enero)).admin!.gasto], ['2027-01', 0])
ahora = new Date('2026-12-07T16:00:00Z')
responder = simulado.generar
ok(`(f) con tope de $20 se apagó sola en $${eB.admin!.gasto}, avisó en la bitácora una vez y las simultáneas no lo rebasaron`)

// ── (g) Aislamiento
const pendB = (await generar(B.ana.token)).body.borrador
assert.equal((await cuenta('ia-aprobar', { ...aprobar, id: pendB.id }, A.ana.token)).status, 404)
assert.equal((await cuenta('ia-descartar', { id: pendB.id }, A.ana.token)).status, 404)
assert.ok(!(await cuenta<{ registro: RegistroIA[] }>('ia-registro', undefined, A.dir.token)).body.registro.some((r) => r.id === pendB.id))
assert.ok((await estado(A.dir.token)).admin!.gasto < 10, 'cada escuela lleva su propio gasto')
for (const tabla of ['ia_escuela', 'ia_uso', 'ia_borradores']) {
  const [propias, ajenas] = await enEscuela(ejecutor, A.dir.escuela.id, [{ text: `select 1 from "${tabla}"` }, { text: `select 1 from "${tabla}" where school_id = $1`, params: [B.dir.escuela.id] }])
  assert.ok(propias!.length > 0)
  assert.equal(ajenas!.length, 0, `${tabla}: RLS`)
  const todas = await ejecutor.consulta(`select count(distinct school_id)::int as n from "${tabla}"`)
  assert.equal(todas[0]!.n, 2, 'sí hay datos de las dos escuelas en la base')
  const [seg] = await ejecutor.consulta(`select relrowsecurity as a, relforcerowsecurity as f from pg_class where relname = '${tabla}'`)
  assert.deepEqual([seg!.a, seg!.f], [true, true])
}
await assert.rejects(enEscuela(ejecutor, A.dir.escuela.id, [{ text: `insert into "ia_escuela" (school_id, activa) values ($1, true) on conflict (school_id) do update set activa = true`, params: [B.dir.escuela.id] }]))
ok('(g) otra escuela no ve ni cambia uso, borradores ni interruptor, ni preguntando directo a la base (RLS)')

// ── El conector del proveedor, contra un servidor local que se hace pasar por él (la llave de prueba no es real).
let respuesta: { estado: number; cuerpo: unknown } = { estado: 200, cuerpo: {} }
let recibido: { ruta: string; cuerpo: Record<string, unknown> } | null = null
const falso = createServer(async (req, res) => {
  const t: Buffer[] = []
  for await (const x of req) t.push(x as Buffer)
  recibido = { ruta: req.url ?? '', cuerpo: JSON.parse(Buffer.concat(t).toString()) as Record<string, unknown> }
  res.writeHead(respuesta.estado, { 'content-type': 'application/json' }).end(JSON.stringify(respuesta.cuerpo))
})
await new Promise<void>((r) => falso.listen(0, '127.0.0.1', r))
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(falso.address() as AddressInfo).port}`
const real = proveedorIADe({ EDUGRID_IA_LLAVE: 'llave-de-prueba', EDUGRID_IA_COSTO_SALIDA: '30' })!
assert.deepEqual([real.modelo, real.costoEntrada, real.costoSalida], ['claude-opus-5-6', 4, 30])
const mensaje = (stop_reason: string, text: string) => ({ id: 'm', type: 'message', role: 'assistant', model: real.modelo, content: [{ type: 'text', text }], stop_reason, usage: { input_tokens: 500, output_tokens: 700 } })
const pedir = () => real.generar({ tipo: 'tarea', tema: 'Los sustantivos', nivel: '1°', texto: '' }, new AbortController().signal)
respuesta = { estado: 200, cuerpo: mensaje('end_turn', JSON.stringify({ titulo: 'T', contenido: 'C' })) }
assert.deepEqual(await pedir(), { titulo: 'T', contenido: 'C', tokensEntrada: 500, tokensSalida: 700 })
const visto = recibido as { ruta: string; cuerpo: Record<string, unknown> } | null
assert.equal(visto!.ruta, '/v1/messages')
assert.deepEqual(Object.keys(visto!.cuerpo).sort(), ['max_tokens', 'messages', 'model', 'output_config', 'system'], 'sin identificadores de la escuela ni de la persona')
for (const [r, gasto] of [
  [{ estado: 200, cuerpo: mensaje('refusal', '') }, { entrada: 500, salida: 700 }],
  [{ estado: 200, cuerpo: mensaje('max_tokens', '{"titulo":') }, { entrada: 500, salida: 700 }],
  [{ estado: 529, cuerpo: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } }, { entrada: 0, salida: 0 }],
] as const) {
  respuesta = r
  await assert.rejects(pedir(), (e) => e instanceof ErrorProveedorIA && JSON.stringify(e.gasto) === JSON.stringify(gasto))
}
falso.close()
await assert.rejects(pedir(), (e) => e instanceof ErrorProveedorIA && e.gasto === 'desconocido')
ok('el conector manda solo lo necesario y trata rechazo, corte, saturación y falta de red como fallas claras')

// ── La demo no llama a nadie y su ejemplo va marcado; el código no trae llaves.
const m = enviados.length
assert.equal((await cuenta('ia-generar', pedido())).status, 401)
assert.equal(enviados.length, m)
for (const e of Object.values(EJEMPLO_IA)) assert.ok(e.titulo.includes('DEMO') && e.contenido.includes('DEMO'))
for (const f of ['api/_lib/ia.ts', 'api/_lib/iaProveedor.ts', 'docs/IA-CAMPUS.md', 'servidor/index.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /sk-[a-z]+-|sk-[A-Za-z0-9]{16}/)
ok('la demo no llama al proveedor, sus ejemplos dicen DEMO y el código no trae llaves')
log('Mensaje 99: todo bien')
process.exit(0)
