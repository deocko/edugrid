/**
 * Mensaje 115 — datos personales por perfil y por ruta DENTRO de una escuela, con Postgres en memoria (PGlite) y la API real:
 *   (a) tope diario de invitaciones por correo: prueba gratis y contratada, aviso claro, bitácora, reenvío y nada perdido;
 *   (b) barrido: docente, familia, estudiante y personal con rol contra cada acción de la API con fichas de otras personas;
 *   (c) recortes: contacto, CURP, datos fiscales y correos de otras personas; campana y chat; invitaciones por área;
 *   (d) nadie firma a nombre de otra persona ni cambia la bitácora;
 *   (e) ligas de un solo uso y con vencimiento, y salir cierra la sesión en el servidor;
 *   (f) archivos: solo con sesión y a quien le tocan;
 *   (g) el panel de plataforma y los registros no traen datos de personas de las escuelas.
 * Corre con: npm run prueba:privacidad. El aislamiento ENTRE escuelas está en prueba:seguridad.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarPush, type Entorno } from '../api/_lib/http'
import { CUPOS_CORREO, olvidarUsos, tomarCupo, TOPES } from '../api/_lib/limites'
import { codigoActual } from '../api/_lib/plataforma'
import type { Mensaje } from '../api/_lib/correo'
import type { InvitacionAdmin, ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { Database } from '../src/data/types'
import { PLANTILLAS } from '../src/lib/roles'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let ahora = new Date('2026-12-31T16:00:00Z')
const PLATAFORMA = 'soporte.m115@example.com'
const variables: Record<string, string | undefined> = { EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-de-32-caracteres-o-mas', EDUGRID_ADMINS_PLATAFORMA: PLATAFORMA }
const buzon: Mensaje[] = []
let falla = false
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables,
  ahora: () => ahora,
  recuperarMinimoMs: 0,
  correo: { nombre: 'Buzón', demo: false, enviar: async (m) => m.map((x) => (falla ? { para: x.para, enviado: false, motivo: 'No salió.' } : (buzon.push(x), { para: x.para, enviado: true }))) },
}
const log = console.log
const registros: string[] = []
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-') ? void registros.push(a.join(' ')) : log(...a))
console.warn = console.error = (...a: unknown[]) => void registros.push(a.map(String).join(' '))
let pasos = 0
const ok = (m: string) => log(`  ✓ ${++pasos}. ${m}`)

type Cuerpo = Record<string, unknown> & { error?: string }
const pedir = async (ruta: string, p: { cuerpo?: unknown; token?: string; query?: string; pase?: string } = {}) => {
  olvidarUsos()
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(p.token ? { authorization: `Bearer ${p.token}` } : {}), ...(p.pase ? { 'x-edugrid-pase': p.pase } : {}) }
  const manejar = ruta === 'datos' ? manejarDatos : ruta.startsWith('push/') ? manejarPush : manejarCuenta
  const r = await manejar(new Request(`https://edugrid.test/api/${ruta}${p.query ?? ''}`, p.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(p.cuerpo) }), entorno)
  const texto = await r.text()
  return { status: r.status, texto, body: JSON.parse(texto || '{}') as Cuerpo }
}
const CLAVE = 'Campus-2026-ok'
const registrar = async (nombre: string, correo: string) => {
  const r = await pedir('cuenta/registro', { cuerpo: { producto: 'ambos', escuela: { nombre, niveles: ['primaria'], correoContacto: 'c@example.com' }, admin: { nombre: 'Dirección', correo, contrasena: CLAVE }, aceptaTerminos: true } })
  assert.equal(r.status, 201, r.texto)
  return r.body as unknown as SesionPublica
}
const leer = async (token: string) => {
  const r = await pedir('datos', { token })
  assert.equal(r.status, 200, r.texto.slice(0, 200))
  return r.body as unknown as Database
}
const guardar = (token: string, cuerpo: unknown) => pedir('datos', { token, cuerpo })
const mas = (tabla: string, ...filas: unknown[]) => ({ op: 'insert', tabla, filas })
const lote = (...operaciones: unknown[]) => ({ op: 'lote', operaciones })
const tutor = (id: string, marca: string, n: number) => ({ id, firstName: marca, lastName: 'Prueba', relation: 'Madre', email: `${id}@${marca.toLowerCase()}.example.com`, phone: `555000${String(n).padStart(4, '0')}`, rfc: `XAMA80010${n}AB1`, taxName: `FISCAL ${marca}`, taxZip: '01000', taxRegime: '605', consentAt: null })

log('Mensaje 115: datos personales por perfil y por ruta')

// ───────────── (a) Tope de invitaciones ─────────────
const T = await registrar('Escuela del tope', 'dir@tope.example.com')
const TOPE = CUPOS_CORREO.invitaciones.prueba
const familias = Array.from({ length: TOPE + 20 }, (_, i) => ({ ...tutor(`tu-${i}`, 'Tope', 0), email: `f${i}@tope.example.com` }))
assert.equal((await guardar(T.token, mas('guardians', ...familias))).status, 200)
const personas = familias.map((f) => ({ tipo: 'familia', referencia: f.id, correo: f.email, nombre: 'Familia' }))
const invitar = async (token: string, p: unknown[]) => (await pedir('cuenta/invitar', { token, cuerpo: { personas: p } })).body.resultados as ResultadoInvitacion[]
const cuantas = (r: ResultadoInvitacion[], e: string) => r.filter((x) => x.estado === e).length
buzon.length = 0
falla = true
assert.equal(cuantas(await invitar(T.token, personas.slice(0, 5)), 'no-enviada'), 5)
falla = false
// Las cinco que no salieron no gastan el tope; al reenviarlas sí cuentan.
const lista = async (token: string) => (await pedir('cuenta/invitaciones', { token })).body.invitaciones as InvitacionAdmin[]
for (const i of await lista(T.token)) assert.equal((await pedir('cuenta/reenviar', { token: T.token, cuerpo: { id: i.id } })).status, 200)
// Dos peticiones a la vez no pasan juntas del tope.
const [r1, r2] = await Promise.all([invitar(T.token, personas.slice(5, 200)), invitar(T.token, personas.slice(200))])
assert.equal(buzon.length, TOPE, 'salen exactamente las del tope')
const sobran = [...r1!, ...r2!].filter((x) => x.estado === 'sin-cupo')
assert.equal(sobran.length, 20)
assert.match(sobran[0]!.motivo!, /ya mandó las 300 invitaciones por correo que puede enviar hoy.*mañana puedes mandarla con «Reenviar»/)
const invs = await lista(T.token)
assert.equal(invs.length, personas.length, 'ninguna se pierde')
const pendiente = invs.find((i) => i.correo === sobran[0]!.correo)!
let r = await pedir('cuenta/reenviar', { token: T.token, cuerpo: { id: pendiente.id } })
assert.equal(r.status, 429)
assert.match(r.body.error!, /300 invitaciones por correo/)
assert.equal(buzon.length, TOPE)
let bit = (await leer(T.token)).audit.filter((a) => a.action === 'Tope de invitaciones por correo')
assert.equal(bit.length, 1, 'un renglón por día')
assert.ok(!/@/.test(bit[0]!.detail))
// La liga que ya se mandó sigue sirviendo aunque el reenvío se rechace.
const enviada = invs.find((i) => i.correo === buzon.at(-1)!.para)!
assert.equal((await pedir('cuenta/reenviar', { token: T.token, cuerpo: { id: enviada.id } })).status, 429)
const ligaDe = (m: Mensaje) => decodeURIComponent(/#\/(?:invitacion|restablecer)\/([^\s"<]+)/.exec(m.texto)![1]!)
assert.equal((await pedir('cuenta/invitacion', { query: `?token=${encodeURIComponent(ligaDe(buzon.at(-1)!))}` })).body.estado, 'vigente')
// Otra escuela no se ve afectada, y al día siguiente se mandan las que faltaron.
assert.equal((await tomarCupo(ejecutor, variables, ahora, 'invitaciones', 'otra-escuela', true, 10)).otorgado, 10)
ahora = new Date(ahora.getTime() + 24 * 3600_000)
assert.equal((await pedir('cuenta/reenviar', { token: T.token, cuerpo: { id: pendiente.id } })).status, 200)
assert.equal(cuantas(await invitar(T.token, sobran.slice(1)), 'enviada'), 19, 'volver a invitar también las manda')
// Una misma invitación, pocas veces al día.
let veces = 1
while ((await pedir('cuenta/reenviar', { token: T.token, cuerpo: { id: pendiente.id } })).status === 200) veces++
assert.equal(veces, TOPES.reenviarInvitacion.tope)
// Contratada: tope amplio.
const contratar = (id: string) =>
  pg.query(
    `insert into "suscripciones" (school_id, id, orden_id, plan, alumnos, tramo, periodo_inicio, periodo_fin, subtotal, iva, total, modo, licencia_folio, usuario_id, nombre, correo, version_terminos)
values ($1, 'sus-1', 'ord-1', 'mensual', 100, 'x', $2, $3, 1, 1, 1, 'pruebas', 'LIC-1', 'u', 'n', 'c', 'v')`,
    [id, new Date(ahora.getTime() - 86_400_000), new Date(ahora.getTime() + 25 * 86_400_000)],
  )
await contratar(T.escuela.id)
const extra = Array.from({ length: 190 }, (_, i) => ({ ...tutor(`tx-${i}`, 'Extra', 0), email: `x${i}@tope.example.com` }))
const extra2 = extra.map((x) => ({ ...x, id: `${x.id}b`, email: `b${x.email}` }))
assert.equal((await guardar(T.token, mas('guardians', ...extra, ...extra2))).status, 200)
for (const g of [extra, extra2]) assert.equal(cuantas(await invitar(T.token, g.map((f) => ({ tipo: 'familia', referencia: f.id, correo: f.email, nombre: 'F' }))), 'enviada'), 190)
const c = await tomarCupo(ejecutor, variables, ahora, 'cobro', 'x', true, CUPOS_CORREO.cobro.prueba + 5)
assert.equal(c.otorgado, CUPOS_CORREO.cobro.prueba)
bit = (await leer(T.token)).audit.filter((a) => a.action === 'Tope de invitaciones por correo')
assert.equal(bit.length, 1)
ok(`invitaciones: la prueba gratis manda ${TOPE} al día (exactas aun con peticiones a la vez), avisa, lo anota en la bitácora y ninguna se pierde; la escuela contratada pasó de ${TOPE} sin aviso (su tope es ${CUPOS_CORREO.invitaciones.contratada})`)

// ───────────── La escuela del barrido ─────────────
const A = await registrar('Escuela del barrido', 'dir@barrido.example.com')
const base = await leer(A.token)
const [gA, gB] = [base.groups[0]!.id, 'gr-otro']
const materia = base.subjects[0]!.id
const at = '2026-12-31T10:00:00'
const persona = (n: string, marca: string, g: string, tutores: string[]) => ({ id: `al-${n}`, firstName: marca, lastName: 'Prueba', birthDate: '2018-05-01', curp: marca === 'AJENO' ? 'AJEN180501HDFXXX01' : 'PROP180501HDFXXX01', groupId: g, guardianIds: tutores, enrollmentId: `MAT-${marca}`, status: 'activo', createdAt: at, qrCode: `QR-${marca}`, email: `al-${n}@${marca.toLowerCase()}.example.com` })
const docente = (n: string, marca: string) => ({ id: `do-${n}`, firstName: marca, lastName: 'Prueba', email: `do-${n}@${marca.toLowerCase()}.example.com`, phone: '5551112222', specialty: '', active: true })
const pagoDe = (n: string) => ({ id: `pg-${n}`, chargeId: `cg-${n}`, studentId: `al-${n}`, amount: 100, method: 'efectivo', paidAt: '2026-12-30', reference: `REF-${n}`, registeredBy: A.perfil!.referencia, invoiceId: `fa-${n}`, channel: 'ventanilla' })
const facturaDe = (n: string, id: string, rfc: string, marca: string) => ({ id, paymentId: `pg-${n}`, studentId: `al-${n}`, serie: 'A', folio: id.length, uuid: id, fecha: at, fechaTimbrado: at, total: 100, receptorRfc: rfc, receptorNombre: `FISCAL ${marca}`, xml: `<x Rfc="${rfc}">${marca}</x>`, status: 'vigente', demo: true })
const YO = tutor('tu-1', 'Propio', 1)
const OTRA = tutor('tu-3', 'Cotutor', 3)
r = await guardar(A.token, lote(
  mas('groups', { ...base.groups[0]!, id: gB, name: 'Z', homeroomTeacherId: 'do-2' }),
  mas('teachers', docente('1', 'PROPIO'), docente('2', 'AJENO')),
  mas('assignments', { id: 'as-1', groupId: gA, subjectId: materia, teacherId: 'do-1' }, { id: 'as-2', groupId: gB, subjectId: materia, teacherId: 'do-2' }),
  mas('guardians', YO, tutor('tu-2', 'AJENO', 2), OTRA),
  mas('students', persona('1', 'PROPIO', gA, ['tu-1', 'tu-3']), persona('2', 'AJENO', gB, ['tu-2'])),
  mas('charges', ...['1', '2'].map((n) => ({ id: `cg-${n}`, studentId: `al-${n}`, conceptId: 'x', description: n === '2' ? 'AJENO' : 'Colegiatura', amount: 100, dueDate: '2027-01-10', createdAt: at }))),
  mas('payments', pagoDe('1'), pagoDe('2')),
  mas('invoices', facturaDe('1', 'fa-1', YO.rfc, 'PROPIO'), facturaDe('1', 'fa-11', OTRA.rfc, 'COTUTOR'), facturaDe('1', 'fa-111', 'XAXX010101000', 'PUBLICO'), facturaDe('2', 'fa-2', 'XAMA800102AB1', 'AJENO')),
  mas('homework', ...['1', '2'].map((n) => ({ id: `ta-${n}`, groupId: n === '1' ? gA : gB, subjectId: materia, title: n === '2' ? 'AJENO' : 'Tarea', description: '', assignedDate: '2026-12-30', dueDate: '2027-01-12', teacherId: `do-${n}`, formats: ['texto', 'foto'] }))),
  mas('courses', ...['1', '2'].map((n) => ({ id: `cu-${n}`, name: n === '2' ? 'AJENO' : 'Curso', groupId: n === '1' ? gA : gB, subjectId: materia, teacherId: `do-${n}`, cycleId: base.cycles[0]!.id, createdAt: at }))),
  mas('studentUpdates', { id: 'nv-2', studentId: 'al-2', teacherId: 'do-2', teacherName: 'AJENO', at, category: 'logro', text: 'AJENO', photo: null }),
  mas('announcements', { id: 'av-2', kind: 'aviso', title: 'AJENO', body: 'AJENO', audience: { type: 'grupo', groupId: gB }, authorId: 'do-2', authorName: 'AJENO', authorRole: 'docente', createdAt: at, requiresAck: false }),
  mas('notifications', { id: 'nt-2', userKey: 'familia:tu-2', kind: 'estatus', title: 'AJENO', body: 'AJENO', link: '/familia', studentId: 'al-2', at, readAt: null }),
  mas('staffRoles', ...(['caja', 'control', 'recepcion'] as const).map((id) => ({ id: `rol-${id}`, nombre: PLANTILLAS[id].nombre, plantilla: id, permisos: PLANTILLAS[id].permisos })), { id: 'rol-consulta', nombre: 'Consulta', plantilla: 'personalizado', permisos: { tareas: 'lectura', docentes: 'lectura' } }),
))
assert.equal(r.status, 200, r.texto)
for (const n of ['1', '2']) assert.equal((await pedir('cuenta/cobro-recibo', { token: A.token, cuerpo: { pagoId: `pg-${n}` } })).status, 200)
const entrar = async (tipo: string, referencia: string, correo: string) => {
  buzon.length = 0
  const x = await invitar(A.token, [{ tipo, referencia, correo, nombre: 'X' }])
  assert.equal(x[0]!.estado, 'enviada', JSON.stringify(x))
  const s = await pedir('cuenta/aceptar', { cuerpo: { token: ligaDe(buzon[0]!), contrasena: CLAVE, aceptaTerminos: true } })
  assert.equal(s.status, 200, s.texto)
  return s.body as unknown as SesionPublica
}
const conRol = async (rol: string) => {
  const p = await pedir('cuenta/rol-personal', { token: A.token, cuerpo: { nombre: `Personal ${rol}`, correo: `${rol}@barrido.example.com`, puesto: 'Personal', roleId: rol === 'admin' ? 'admin' : `rol-${rol}` } })
  assert.equal(p.status, 201, p.texto)
  return entrar('administrador', (p.body.staff as { id: string }).id, `${rol}@barrido.example.com`)
}
const doc = await entrar('docente', 'do-1', 'do-1@propio.example.com')
const fam = await entrar('familia', 'tu-1', 'tu-1@propio.example.com')
const alu = await entrar('alumno', 'al-1', 'al-1@propio.example.com')
const doc2 = await entrar('docente', 'do-2', 'do-2@ajeno.example.com')
const fam2 = await entrar('familia', 'tu-2', 'tu-2@ajeno.example.com')
const alu2 = await entrar('alumno', 'al-2', 'al-2@ajeno.example.com')
const personal = { caja: await conRol('caja'), control: await conRol('control'), recepcion: await conRol('recepcion'), consulta: await conRol('consulta') }

// Chat y archivos de la otra familia.
assert.equal((await guardar(fam2.token, lote(mas('chatThreads', { id: 'ch-2', teacherId: 'do-2', guardianId: 'tu-2', studentId: 'al-2', createdAt: at }), mas('chatMessages', { id: 'cm-2', threadId: 'ch-2', fromKey: 'familia:tu-2', fromName: 'x', text: 'AJENO', at, readAt: null })))).status, 200)
const PNG = `data:image/png;base64,${Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 1, 2, 3, 4]).toString('base64')}`
const adjunto = (await pedir('cuenta/cobro-adjunto', { token: fam2.token, cuerpo: { nombre: 'AJENO.png', tipo: 'image/png', datos: PNG } })).body.id as string
assert.match(adjunto, /-[0-9a-f]{32}$/, 'identificador que no se adivina')
const subida = (await pedir('cuenta/tarea-archivo-iniciar', { token: alu2.token, cuerpo: { tareaId: 'ta-2', alumnoId: 'al-2', formato: 'foto', tipo: 'image/png', tamano: 16, nombre: 'AJENO.png' } })).body.id as string
assert.equal((await pedir('cuenta/tarea-archivo-parte', { token: alu2.token, cuerpo: { id: subida, indice: 0, datos: PNG.split(',')[1] } })).status, 200)
r = await pedir('cuenta/tarea-entregar', { token: alu2.token, cuerpo: { tareaId: 'ta-2', alumnoId: 'al-2', formato: 'foto', adjuntoId: subida } })
assert.equal(r.status, 201, r.texto)
const entrega = r.body.id as string

// ───────────── (b) Barrido por perfil y por ruta ─────────────
const http = readFileSync('api/_lib/http.ts', 'utf8')
const acciones = [...new Set([...http.matchAll(/(?:case|accion ===) '([a-z0-9-]+)'/g)].map((m) => m[1]!))].filter((x) => !['cerrar', 'registro', 'suscribir', 'cancelar', 'estado'].includes(x))
assert.ok(acciones.length > 60)
const CAMPOS = ['id', 'pagoId', 'cargoId', 'staffId', 'perfilId', 'homeworkId', 'tareaId', 'studentId', 'alumnoId', 'cursoId', 'materialId', 'entregaId', 'persona', 'archivoId', 'adjuntoId', 'referencia']
const invitacionAjena = (await lista(A.token)).find((i) => i.correo === 'tu-2@ajeno.example.com')!.id
const AJENOS = ['al-2', 'tu-2', 'do-2', 'pg-2', 'cg-2', 'ta-2', 'cu-2', 'nv-2', 'av-2', 'ch-2', 'rcb-pg-2', adjunto, entrega, subida, invitacionAjena, fam2.perfil!.id]
const tablas = (await pg.query<{ t: string }>(`select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'school_id' order by 1`)).rows.map((f) => f.t).filter((t) => !['registro_errores', 'monitoreo_escuelas', 'audit', 'sesiones'].includes(t))
const foto = async () => Object.fromEntries(await Promise.all(tablas.map(async (t) => [t, (await pg.query(`select to_jsonb(q)::text as f from "${t}" q where school_id = $1 order by 1`, [A.escuela.id])).rows] as const)))
const nada = (texto: string, donde: string) => assert.ok(!/ajen|AJEN180501/i.test(texto), `${donde}: ${/.{0,80}ajen.{0,80}/i.exec(texto)?.[0]}`)
const antes = await foto()
let intentos = 0
for (const [perfil, s] of Object.entries({ docente: doc, familia: fam, alumno: alu })) {
  nada((await pedir('datos', { token: s.token })).texto, `/api/datos ${perfil}`)
  for (const tabla of Object.keys(semilla).filter((t) => t !== 'meta')) {
    for (const id of ['al-2', 'tu-2', 'do-2', 'ta-2', 'cu-2', 'pg-2', 'nt-2', 'cm-2']) {
      for (const cuerpo of [{ op: 'update', tabla, id, cambios: { firstName: 'X' } }, { op: 'remove', tabla, id }, { op: 'upsert', tabla, filas: [{ id, firstName: 'X' }] }]) {
        const x = await guardar(s.token, cuerpo)
        nada(x.texto, `${perfil} ${tabla}`)
        intentos++
      }
    }
  }
  for (const accion of acciones) {
    for (const ajeno of AJENOS) {
      const campos = Object.fromEntries(CAMPOS.map((k) => [k, ajeno]))
      const especial = { tareaId: 'ta-2', alumnoId: 'al-2', formato: 'texto', texto: 'X', cursoId: 'cu-2', titulo: 'X', indice: 0, datos: 'AAAA' }
      for (const cuerpo of [campos, { ...campos, ...especial, personas: [{ tipo: 'alumno', referencia: ajeno, correo: 'intruso@example.com', nombre: 'X' }] }]) nada((await pedir(`cuenta/${accion}`, { token: s.token, cuerpo })).texto, `${accion} (${perfil})`)
      nada((await pedir(`cuenta/${accion}`, { token: s.token, query: `?${new URLSearchParams({ ...campos, parte: '0' })}` })).texto, `${accion} GET (${perfil})`)
      intentos += 3
    }
  }
}
const despues = await foto()
for (const t of tablas) assert.deepEqual(despues[t], antes[t], `cambió ${t}`)
ok(`${intentos} intentos de docente, familia y estudiante sobre fichas ajenas (${acciones.length} acciones y todas las tablas): ningún dato visto ni cambiado`)

// El personal con rol: lo que es solo de la administración, 403.
const SOLO_ADMIN = ['subdominio', 'rol-asignar', 'rol-personal', 'conekta-guardar', 'conekta-probar', 'conekta-borrar', 'respaldo-ahora', 'respaldo-restaurar', 'respaldo-destino', 'respaldo-programacion', 'suscripcion-cancelar', 'suscripcion-reanudar', 'suscripcion-campus', 'contratar-orden', 'contratar-confirmar', 'suscripcion-reenviar', 'tarea-entrega-borrar', 'prueba']
for (const [rol, s] of [...Object.entries(personal), ['docente', doc], ['familia', fam], ['alumno', alu]] as [string, SesionPublica][]) {
  for (const x of SOLO_ADMIN) {
    const y = await pedir(`cuenta/${x}`, { token: s.token, cuerpo: { entregaId: entrega, staffId: A.perfil!.referencia, roleId: '', subdominio: 'x-y-z' } })
    assert.equal(y.status, 403, `${rol} ${x}: ${y.texto}`)
  }
  for (const x of ['respaldo', 'respaldo-descargar', 'conekta', 'plataforma-tablero', 'plataforma-logs']) assert.equal((await pedir(`cuenta/${x}`, { token: s.token })).status, 403, `${rol} ${x}`)
}
ok(`${SOLO_ADMIN.length + 5} acciones de la administración y de la plataforma: 403 para los cuatro roles de personal, docente, familia y estudiante`)

// ───────────── (c) Recortes ─────────────
const dF = await leer(fam.token)
assert.equal(dF.guardians.find((g) => g.id === 'tu-1')!.email, YO.email)
const otra = dF.guardians.find((g) => g.id === 'tu-3')!
assert.deepEqual([otra.firstName, otra.email, otra.phone, otra.rfc, otra.taxName], ['Cotutor', '', '', '', ''])
const reciboF = dF.paymentReceipts[0]!
assert.deepEqual(reciboF.email!.para, [YO.email], 'su correo, no el de la otra persona responsable')
assert.deepEqual(((await pedir('cuenta/cobro-recibo', { token: fam.token, cuerpo: { pagoId: 'pg-1' } })).body.email as { para: string[] }).para, [YO.email])
const facturas = Object.fromEntries(dF.invoices.map((i) => [i.id, i]))
assert.ok(facturas['fa-1']!.xml.includes(YO.rfc) && facturas['fa-111']!.xml, 'su factura y la de público en general, completas')
assert.deepEqual([facturas['fa-11']!.total, facturas['fa-11']!.xml, facturas['fa-11']!.receptorRfc, facturas['fa-11']!.receptorNombre], [100, '', '', ''])
const dA = await pedir('datos', { token: alu.token })
for (const x of [YO, OTRA]) for (const v of [x.email, x.phone, x.rfc, x.taxName]) assert.ok(!dA.texto.includes(v), `estudiante no recibe ${v}`)
const dD = await pedir('datos', { token: doc.token })
for (const v of ['PROP180501HDFXXX01', YO.email, YO.rfc, 'al-1@propio']) assert.ok(!dD.texto.includes(v), `docente no recibe ${v}`)
// Personal: cada rol, solo lo que usa.
const de = async (s: SesionPublica) => ({ texto: (await pedir('datos', { token: s.token })).texto, db: await leer(s.token) })
const [caja, control, recepcion] = [await de(personal.caja), await de(personal.control), await de(personal.recepcion)]
assert.equal(recepcion.db.students.length, 2)
assert.ok(recepcion.db.students.every((s) => s.firstName && s.qrCode && !s.curp && !s.birthDate && !s.email && !s.enrollmentId))
for (const v of [YO.email, YO.phone, YO.rfc, 'do-1@propio', '5551112222', '@barrido.example.com']) assert.ok(!recepcion.texto.replaceAll('recepcion@barrido.example.com', '').includes(v), `recepción no recibe ${v}`)
assert.ok(caja.db.students.every((s) => s.enrollmentId && !s.curp && !s.qrCode && !s.birthDate) && caja.db.guardians.every((g) => g.email && !g.phone && !g.rfc))
assert.ok(control.db.students.every((s) => s.curp && s.birthDate) && control.db.guardians.every((g) => g.phone && g.email && g.rfc) && control.db.teachers.every((t) => t.email))
assert.equal(control.db.staff.find((s) => s.id === personal.control.perfil!.referencia)!.email, 'control@barrido.example.com', 'su propia ficha, completa')
// Campana y chat.
const dir = await leer(A.token)
assert.deepEqual([dir.chatThreads, dir.chatMessages], [[], []])
assert.ok(dir.students.every((s) => s.curp) && dir.guardians.every((g) => g.phone && g.rfc), 'la dirección, completo')
for (const x of [dir, caja.db, control.db, recepcion.db]) assert.ok(!x.notifications.some((n) => !n.userKey.startsWith('admin:')))
assert.equal((await leer(fam2.token)).chatMessages.length, 1, 'el chat sigue con la familia y la docente')
assert.equal((await leer(doc2.token)).chatMessages.length, 1)
// Invitaciones: solo las de su área.
assert.equal((await pedir('cuenta/invitaciones', { token: personal.recepcion.token })).status, 403)
const deControl = await lista(personal.control.token)
assert.ok(deControl.length >= 6 && deControl.every((i) => i.perfiles.every((p) => p.tipo !== 'administrador')))
const deConsulta = await lista(personal.consulta.token)
assert.ok(deConsulta.length === 2 && deConsulta.every((i) => i.perfiles.every((p) => p.tipo === 'docente')))
r = await pedir('cuenta/rol-personal', { token: A.token, cuerpo: { nombre: 'Nueva Administración', correo: 'nueva@barrido.example.com', roleId: 'admin' } })
await invitar(A.token, [{ tipo: 'administrador', referencia: (r.body.staff as { id: string }).id, correo: 'nueva@barrido.example.com', nombre: 'X' }])
const deAdmin = (await lista(A.token)).find((i) => i.correo === 'nueva@barrido.example.com')!.id
assert.equal((await pedir('cuenta/reenviar', { token: personal.control.token, cuerpo: { id: deAdmin } })).status, 403)
assert.equal((await pedir('cuenta/reenviar', { token: A.token, cuerpo: { id: deAdmin } })).status, 200)
ok('recortes: contacto, CURP y datos fiscales solo a quien los usa; cada quien su campana; el chat, de la docente y la familia; invitaciones por área')

// Solo consulta en Tareas: ve la entrega, no la revisa.
assert.equal((await pedir('cuenta/tarea-archivo', { token: personal.consulta.token, query: `?id=${entrega}&parte=0` })).status, 200)
assert.equal((await pedir('cuenta/tarea-revisar', { token: personal.consulta.token, cuerpo: { entregaId: entrega } })).status, 403)
assert.equal((await pedir('cuenta/tarea-revisar', { token: doc2.token, cuerpo: { entregaId: entrega, comentario: 'Bien' } })).status, 200)
assert.equal((await pedir('cuenta/conekta-confirmar', { token: doc.token, cuerpo: { ordenId: 'ord_12345678' } })).status, 403)

// ───────────── (d) Firmas y bitácora ─────────────
const renglon = (id: string, rol: string, ficha: string) => ({ id, at, actorKey: `${rol}:${ficha}`, actorName: 'Dirección General', role: rol, action: 'Prueba', detail: '', kind: 'cambio' })
assert.equal((await guardar(fam2.token, lote(mas('chatMessages', { id: 'cm-3', threadId: 'ch-2', fromKey: 'familia:tu-2', fromName: 'Dirección General', text: 'Hola', at, readAt: null }), mas('audit', renglon('lg-f', 'familia', 'tu-2'))))).status, 200)
assert.equal((await leer(doc2.token)).chatMessages.find((m) => m.id === 'cm-3')!.fromName, fam2.perfil!.nombre)
assert.equal((await guardar(personal.caja.token, mas('audit', renglon('lg-c', 'admin', A.perfil!.referencia)))).status, 200)
const bitacora = (await leer(A.token)).audit
assert.equal(bitacora.find((a) => a.id === 'lg-f')!.actorName, fam2.perfil!.nombre)
assert.equal(bitacora.find((a) => a.id === 'lg-c')!.actorKey, `admin:${personal.caja.perfil!.referencia}`, 'firma quien entró')
// Ni la administración edita la bitácora; repetir un id no reemplaza el renglón.
for (const x of [{ op: 'remove', tabla: 'audit', id: 'lg-f' }, { op: 'update', tabla: 'audit', id: 'lg-f', cambios: { detail: 'x' } }, { op: 'upsert', tabla: 'audit', filas: [renglon('lg-f', 'admin', 'x')] }]) assert.equal((await guardar(A.token, x)).status, 403)
assert.equal((await guardar(A.token, mas('audit', { ...renglon('lg-f', 'admin', 'x'), detail: 'reemplazo' }))).status, 200)
assert.equal((await leer(A.token)).audit.find((a) => a.id === 'lg-f')!.detail, '')
assert.equal((await guardar(A.token, mas('chatMessages', { id: 'cm-9', threadId: 'ch-2', fromKey: 'familia:tu-2', fromName: 'x', text: 'x', at, readAt: null }))).status, 403)
const mia = (cambios: object) => guardar(personal.caja.token, { op: 'update', tabla: 'staff', id: personal.caja.perfil!.referencia, cambios })
assert.deepEqual([(await mia({ phone: '5550001111' })).status, (await mia({ name: 'Otra Persona' })).status], [200, 403])
ok('cada mensaje y renglón de bitácora lleva el nombre de quien entró; la bitácora no se edita ni se borra; el personal cambia su contacto, no su nombre')

// ───────────── (e) Ligas y sesión ─────────────
buzon.length = 0
await pedir('cuenta/recuperar', { cuerpo: { correo: 'tu-1@propio.example.com' } })
await pedir('cuenta/recuperar', { cuerpo: { correo: 'tu-1@propio.example.com' } })
const [vieja, nueva] = buzon.map(ligaDe)
const restablecer = (token: string) => pedir('cuenta/restablecer', { cuerpo: { token, contrasena: 'Otra-Clave-2027' } })
assert.equal((await restablecer(vieja!)).status, 410, 'solo sirve la más reciente')
const dobles = await Promise.all([restablecer(nueva!), restablecer(nueva!)])
assert.deepEqual(dobles.map((x) => x.status).sort(), [200, 410], 'un solo uso, también a la vez')
assert.equal((await pedir('datos', { token: fam.token })).status, 401, 'cambiar la contraseña cierra las demás sesiones')
buzon.length = 0
await pedir('cuenta/recuperar', { cuerpo: { correo: 'tu-1@propio.example.com' } })
ahora = new Date(ahora.getTime() + 31 * 60_000)
assert.equal((await restablecer(ligaDe(buzon[0]!))).status, 410, 'vence')
await guardar(A.token, mas('guardians', tutor('tu-9', 'Nueva', 9)))
buzon.length = 0
await invitar(A.token, [{ tipo: 'familia', referencia: 'tu-9', correo: 'tu-9@nueva.example.com', nombre: 'Nueva' }])
const ligaInv = ligaDe(buzon[0]!)
const aceptar = () => pedir('cuenta/aceptar', { cuerpo: { token: ligaInv, contrasena: CLAVE, aceptaTerminos: true } })
const ver = () => pedir('cuenta/invitacion', { query: `?token=${encodeURIComponent(ligaInv)}` })
const relojAntes = ahora
ahora = new Date(ahora.getTime() + 8 * 86_400_000)
assert.equal((await aceptar()).status, 410, 'la invitación vence a los 7 días')
r = await ver()
assert.deepEqual([r.body.estado, r.body.correo], ['vencida', ''])
ahora = relojAntes
r = await aceptar()
assert.equal(r.status, 200)
const s9 = r.body as unknown as SesionPublica
assert.equal((await aceptar()).status, 410, 'y es de un solo uso')
r = await ver()
assert.ok(r.body.estado === 'usada' && !r.texto.includes('tu-9@'))
assert.equal((await pedir('datos', { token: s9.token })).status, 200)
await pedir('cuenta/cerrar', { token: s9.token, cuerpo: {} })
for (const x of ['datos', 'cuenta/sesion']) assert.equal((await pedir(x, { token: s9.token })).status, 401)
assert.equal((await pedir('push/estado', { token: s9.token, cuerpo: {} })).status, 401)
ok('recuperación e invitación: vencen, un solo uso y sin mostrar el correo después; la contraseña nueva cierra las demás sesiones y «Salir» la cierra en el servidor')

// ───────────── (f) Archivos ─────────────
const fam1 = (await pedir('cuenta/iniciar', { cuerpo: { correo: 'tu-1@propio.example.com', contrasena: 'Otra-Clave-2027' } })).body.sesion as SesionPublica
const archivos: [string, string, SesionPublica[], SesionPublica[]][] = [
  ['cobro-adjunto', adjunto, [fam2, A, personal.caja], [fam1, alu, alu2, doc, doc2, personal.control, personal.recepcion, T]],
  ['tarea-archivo', entrega, [alu2, fam2, doc2, A, personal.control], [fam1, alu, doc, personal.caja, personal.recepcion, T]],
]
for (const [accion, id, si, no] of archivos) {
  for (const s of si) assert.equal((await pedir(`cuenta/${accion}`, { token: s.token, query: `?id=${id}&parte=0` })).status, 200, `${accion} ${s.perfil!.nombre}`)
  for (const s of no) {
    const x = await pedir(`cuenta/${accion}`, { token: s.token, query: `?id=${id}&parte=0` })
    assert.ok([403, 404].includes(x.status) && !/base64|AJENO/.test(x.texto), `${accion} ${s.perfil!.nombre}: ${x.status}`)
  }
  const sin = await pedir(`cuenta/${accion}`, { query: `?id=${id}&parte=0&rol=admin&persona=x` })
  assert.ok(sin.status >= 400 && !/base64|AJENO/.test(sin.texto), `${accion} sin sesión`)
}
ok('archivos: comprobantes y entregas solo con sesión y a quien le tocan; sin sesión, otra familia, otro rol u otra escuela no los abren')

// ───────────── (g) Plataforma y registros ─────────────
const P = await registrar('Oficina', PLATAFORMA)
const alta = (await pedir('cuenta/plataforma-2fa-alta', { token: P.token, cuerpo: {} })).body as { secreto?: string }
const pase = (await pedir('cuenta/plataforma-2fa-activar', { token: P.token, cuerpo: { codigo: codigoActual(alta.secreto!, ahora) } })).body.pase as string
assert.ok(pase)
const PERSONAL = /ajeno|propio|cotutor|PROP180501|XAMA8001|555000\d{4}|@barrido|@tope/i
let vistas = 0
for (const x of acciones.filter((y) => y.startsWith('plataforma-'))) {
  const y = await pedir(`cuenta/${x}`, { token: P.token, pase, query: `?escuela=${A.escuela.id}` })
  assert.ok(!PERSONAL.test(y.texto), `${x}: ${PERSONAL.exec(y.texto)?.[0]}`)
  if (y.status === 200) vistas++
}
assert.ok(vistas >= 4, `consultas del panel que abren: ${vistas}`)
const em = await pedir('cuenta/plataforma-emergencia', { token: P.token, pase, cuerpo: { escuela: A.escuela.id, justificacion: 'La escuela reportó que no puede abrir Pagos; se revisa su estado.' } })
assert.equal(em.status, 200, em.texto)
assert.ok(!PERSONAL.test(em.texto), 'emergencia: solo metadatos')
const enBase = JSON.stringify((await pg.query('select mensaje, traza, diagnostico, endpoint from "registro_errores"')).rows)
assert.ok(enBase.length > 1000)
assert.ok(!PERSONAL.test(enBase) && !PERSONAL.test(registros.join('\n')), `registros: ${PERSONAL.exec(enBase + registros.join('\n'))?.[0]}`)
ok('el panel de plataforma (también en emergencia), el registro de errores y los logs del servidor no traen nombres, correos, teléfonos, CURP ni RFC de las escuelas')
log(`Mensaje 115: ${pasos} comprobaciones correctas.`)
await pg.close()
