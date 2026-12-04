/**
 * Mensaje 40 con Postgres en memoria (PGlite): contratación con aceptación de los 3 documentos (evidencia de
 * scroll revisada en el servidor, hash y versión), pago con la cuenta Conekta de EDUGRID (SIMULADA, nunca
 * llama a internet), suscripción + licencia EDU-AAAA-NNNN, correo con 2 PDF (y su falla sin revertir el pago),
 * evidencia inmutable, suspensión (402 al crear alumnos, cargos y cobros a familias; leer sigue), avisos,
 * cancelación y renovación con y sin cambio de versión. Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import type { AdaptadorCorreo, Mensaje } from '../api/_lib/correo'
import { enEscuela } from '../api/_lib/servicio'
import type { Database, Student } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { DOCUMENTOS_ACEPTABLES, hashDocumento } from '../src/data/legal'
import { TERMINOS_VERSION } from '../src/lib/legal'
import { cotizar, precioMensual } from '../src/lib/planes'
import type { EstadoContratacion, PanelSuscripcion, ResultadoContratacion } from '../src/lib/suscripcion'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-04T17:00:00Z')
const buzon: Mensaje[] = []
let correoFalla = false
const correo: AdaptadorCorreo = {
  nombre: 'Buzón de prueba',
  demo: false,
  enviar: async (m) => {
    if (correoFalla) return m.map((x) => ({ para: x.para, enviado: false, motivo: 'El servicio de correo respondió con error 403.' }))
    buzon.push(...m)
    return m.map((x) => ({ para: x.para, enviado: true }))
  },
}
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables: { CONEKTA_PRIVATE_KEY: 'key_test_PRIVm40inventada0001', VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm40inventada0001', EDUGRID_SIMULAR_PRUEBA: 'si' },
  ahora: () => new Date(reloj),
  correo,
  conekta: conektaSimulado(),
}
const BASE = 'https://edugrid.test/api'
const log = console.log
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ ${++pasos}. ${m}`)

const cuenta = async <T = Record<string, unknown>>(accion: string, cuerpo?: unknown, token?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7', 'user-agent': 'prueba-m40' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const datos = async (token: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${token}` }
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}

// ── Precios: la fórmula de Diego (+IVA), anual = 9 × mensual
assert.equal(precioMensual(40).precio, 360)
assert.equal(precioMensual(60).precio, 540)
assert.equal(precioMensual(150).precio, 990)
assert.equal(precioMensual(200).precio, 1340) // 990 + 7·50 (< 9·200 = 1800 y < 1990)
assert.equal(precioMensual(400).precio, 1990)
assert.equal(precioMensual(1000).precio, 4490) // 3990 + 5·100
const c = cotizar(200, 'anual')
assert.deepEqual([c.subtotal, c.iva, c.total], [12060, 1929.6, 13989.6])
assert.equal(cotizar(200, 'anual', true).subtotal, 6030)
ok('precios: min(9N, 990+7…, 1990+6…, 3990+5…) + IVA 16 %; anual = 9 mensualidades; fundador −50 %')

// ── Escuela de prueba con 2 alumnos
let r = await cuenta<SesionPublica>('registro', {
  aceptaTerminos: true,
  escuela: { nombre: 'Colegio Contrato DEMO', niveles: ['primaria'], correoContacto: 'contacto@example.com' },
  admin: { nombre: 'Dirección Contrato', correo: 'dir.contrato@example.com', contrasena: 'Contrato-2026-ok' },
})
assert.equal(r.status, 201, JSON.stringify(r.body))
const tok = (r.body as unknown as SesionPublica).token
const escuela = (r.body as unknown as SesionPublica).escuela.id
const db0 = (await datos(tok)).body
const alumno = (id: string): Student => ({ id, firstName: 'Ana', lastName: 'Prueba', birthDate: '2015-01-01', curp: '', groupId: db0.groups[0]!.id, guardianIds: [], enrollmentId: id, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${id}` })
assert.equal((await datos(tok, { op: 'insert', tabla: 'students', filas: [alumno('st-1'), alumno('st-2')] })).status, 200)

// ── GET contratar
const est = (await cuenta<EstadoContratacion>('contratar', undefined, tok)).body
assert.equal(est.alumnosRegistrados, 2)
assert.equal(est.version, TERMINOS_VERSION)
assert.equal(est.aceptacionVigente, null)
assert.equal(est.cobro.disponible, true)
assert.equal(est.cobro.modo, 'pruebas')
assert.equal(est.documentos.length, 3)
for (const d of est.documentos) assert.equal(d.hash, await hashDocumento(d.id))
ok('GET contratar: alumnos registrados, versión, hash de los 3 documentos, cobro en modo de prueba')

// Una docente (u otro perfil) no contrata.
const alto = 2000
const scroll = (extra: Partial<Record<string, unknown>> = {}) => ({ alFinal: true, scrollTop: alto - 300, clientHeight: 300, scrollHeight: alto, msLectura: 4000, ...extra })
const aceptaciones = async (o: { scroll?: Partial<Record<string, unknown>>; sin?: string; hash?: string; version?: string } = {}) =>
  Promise.all(
    DOCUMENTOS_ACEPTABLES.filter((d) => d !== o.sin).map(async (d) => ({ documento: d, version: o.version ?? TERMINOS_VERSION, hash: o.hash ?? (await hashDocumento(d)), scroll: scroll(o.scroll) })),
  )

// ── Validaciones del servidor (antes de crear ninguna orden)
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: est.lectura }, tok)
assert.equal(r.status, 400, 'sin aceptar no se paga')
reloj += 10_000
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptaciones({ sin: 'acuerdo-tratamiento' }) }, tok)
assert.equal(r.status, 400, 'sin las 3 casillas no se paga')
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptaciones({ scroll: { scrollTop: 100 } }) }, tok)
assert.equal(r.status, 400, 'la evidencia de scroll que no llega abajo se rechaza')
assert.match(r.body.error ?? '', /hasta el final/)
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptaciones({ scroll: { alFinal: false } }) }, tok)
assert.equal(r.status, 400)
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptaciones({ hash: 'a'.repeat(64) }) }, tok)
assert.equal(r.status, 409, 'el hash tiene que ser el del texto vigente')
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptaciones({ version: '2026-12-01-borrador' }) }, tok)
assert.equal(r.status, 409, 'una versión vieja se rechaza')
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: `${est.lectura.split('.')[0]}.falsificado`, aceptaciones: await aceptaciones() }, tok)
assert.equal(r.status, 400, 'el token de lectura lo firma el servidor')
const fresco = (await cuenta<EstadoContratacion>('contratar', undefined, tok)).body.lectura
r = await cuenta('contratar-orden', { plan: 'mensual', lectura: fresco, aceptaciones: await aceptaciones() }, tok)
assert.equal(r.status, 400, 'aceptar en menos del tiempo mínimo de lectura se rechaza')
const [[sinFilas]] = await enEscuela(ejecutor, escuela, [{ text: `select count(*)::int as n from "aceptaciones_contrato" where school_id = $1`, params: [escuela] }])
assert.equal(sinFilas!.n, 0, 'ningún intento inválido deja evidencia a medias')
ok('el servidor rechaza: sin aceptar, sin las 3, sin llegar abajo, hash o versión distintos, token falsificado y lectura instantánea')

// ── Orden válida → pago → suscripción + licencia + aceptaciones
r = await cuenta<{ ordenId: string; urlPago: string }>('contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptaciones() }, tok)
assert.equal(r.status, 201, JSON.stringify(r.body))
const orden1 = (r.body as { ordenId: string }).ordenId
assert.match((r.body as { urlPago: string }).urlPago, /^https:\/\/pay\.conekta\.com\//)
const conf = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: orden1 }, tok)).body
assert.equal(conf.estado, 'pagado', JSON.stringify(conf))
assert.match(conf.pago!.licenciaFolio, /^EDU-2026-0001$/)
assert.equal(conf.pago!.total, cotizar(2, 'mensual').total)
assert.equal(conf.pago!.iva, cotizar(2, 'mensual').iva)
assert.equal(conf.pago!.modo, 'pruebas')
assert.equal(conf.pago!.finAt, '2027-01-04T17:00:10.000Z')
assert.equal(conf.correo!.enviado, true)
const [[filaSus], acs] = await enEscuela(ejecutor, escuela, [
  { text: `select count(*)::int as n from "suscripciones" where school_id = $1`, params: [escuela] },
  { text: `select * from "aceptaciones_contrato" where school_id = $1 order by documento`, params: [escuela] },
])
assert.equal(filaSus!.n, 1)
assert.equal(acs!.length, 3)
for (const a of acs!) {
  assert.equal(a.version, TERMINOS_VERSION)
  assert.equal(a.hash, await hashDocumento(a.documento as 'terminos'))
  assert.equal(a.scroll_confirmado, true)
  assert.equal(a.ip, '203.0.113.7')
  assert.equal(a.correo, 'dir.contrato@example.com')
  assert.equal(a.nombre, 'Dirección Contrato')
}
ok('pago de prueba: suscripción, licencia EDU-2026-0001 y 3 aceptaciones con versión, hash, scroll confirmado, IP, nombre y correo')

// Confirmar otra vez (la pantalla y un reintento) no duplica nada.
const otra = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: orden1 }, tok)).body
assert.equal(otra.pago!.licenciaFolio, 'EDU-2026-0001')
assert.equal(Number((await enEscuela(ejecutor, escuela, [{ text: `select count(*)::int as n from "suscripciones" where school_id = $1`, params: [escuela] }]))[0]![0]!.n), 1)
ok('confirmar dos veces la misma orden no crea otra licencia')

// Correo: asunto, cuerpo y 2 PDF.
const m = buzon.at(-1)!
assert.equal(m.para, 'dir.contrato@example.com')
assert.equal(m.asunto, 'Tu licencia de EDUGRID — folio EDU-2026-0001')
assert.match(m.texto, /Plan: mensual, hasta 2 alumnos/)
assert.match(m.texto, /vigente hasta el/)
assert.match(m.texto, /Monto pagado: \$20\.88/)
assert.deepEqual(m.adjuntos?.map((a) => a.nombre), ['licencia-EDU-2026-0001.pdf', `terminos-edugrid-${TERMINOS_VERSION}.pdf`])
for (const a of m.adjuntos!) assert.equal(Buffer.from(a.base64, 'base64').subarray(0, 5).toString(), '%PDF-')
ok('correo «Tu licencia de EDUGRID — folio EDU-2026-0001» con plan, periodo, monto y los 2 PDF')

// ── La evidencia nunca se edita ni se borra.
await assert.rejects(enEscuela(ejecutor, escuela, [{ text: `update "aceptaciones_contrato" set version = 'x' where school_id = $1`, params: [escuela] }]), /evidencia/)
await assert.rejects(enEscuela(ejecutor, escuela, [{ text: `delete from "aceptaciones_contrato" where school_id = $1`, params: [escuela] }]), /evidencia/)
await assert.rejects(pg.query(`delete from "aceptaciones_contrato"`), /evidencia/)
ok('el registro de aceptación no se puede editar ni borrar (ni siquiera el dueño de la base)')

// ── Renovación sin cambio de versión: un clic, sin re-lectura; empieza donde termina el periodo vigente.
const est2 = (await cuenta<EstadoContratacion>('contratar', undefined, tok)).body
assert.ok(est2.aceptacionVigente, 'con la versión ya aceptada no se pide re-lectura')
r = await cuenta<{ ordenId: string }>('contratar-orden', { plan: 'anual', lectura: est2.lectura }, tok)
assert.equal(r.status, 201, JSON.stringify(r.body))
const ren = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: (r.body as { ordenId: string }).ordenId }, tok)).body
assert.equal(ren.pago!.licenciaFolio, 'EDU-2026-0002')
assert.equal(ren.pago!.inicioAt, conf.pago!.finAt)
assert.equal(ren.pago!.finAt, '2028-01-04T17:00:10.000Z')
assert.equal(ren.pago!.total, cotizar(2, 'anual').total)
ok('renovación sin cambio de versión: sin re-lectura, folio EDU-2026-0002, empieza al terminar el periodo vigente')

// ── Correo que falla (dominio sin verificar): el pago NO se revierte y queda pendiente para reenviar.
correoFalla = true
r = await cuenta<{ ordenId: string }>('contratar-orden', { plan: 'mensual', lectura: est2.lectura }, tok)
const falla = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: (r.body as { ordenId: string }).ordenId }, tok)).body
assert.equal(falla.estado, 'pagado')
assert.equal(falla.correo!.enviado, false)
assert.equal(falla.pago!.licenciaFolio, 'EDU-2026-0003')
let panel = (await cuenta<PanelSuscripcion>('suscripcion', undefined, tok)).body
assert.equal(panel.pagos.find((p) => p.licenciaFolio === 'EDU-2026-0003')!.correoEstado, 'pendiente')
correoFalla = false
r = await cuenta('suscripcion-reenviar', { pagoId: falla.pago!.id }, tok)
assert.equal((r.body as { enviado: boolean }).enviado, true)
panel = (await cuenta<PanelSuscripcion>('suscripcion', undefined, tok)).body
assert.equal(panel.pagos.find((p) => p.licenciaFolio === 'EDU-2026-0003')!.correoEstado, 'enviado')
ok('si el correo falla el pago y la licencia quedan; el pendiente se ve en el panel y se reenvía después')

// ── Cambio de versión: la aceptación guardada es de otra versión → se exige re-lectura.
const otraEscuela = await cuenta<SesionPublica>('registro', {
  aceptaTerminos: true,
  escuela: { nombre: 'Colegio Versión DEMO', niveles: ['primaria'], correoContacto: 'v@example.com' },
  admin: { nombre: 'Dirección Versión', correo: 'dir.version@example.com', contrasena: 'Version-2026-ok' },
})
const tokV = (otraEscuela.body as unknown as SesionPublica).token
const escV = (otraEscuela.body as unknown as SesionPublica).escuela.id
await enEscuela(ejecutor, escV, DOCUMENTOS_ACEPTABLES.map((d, i) => ({
  text: `insert into "aceptaciones_contrato" (school_id, id, usuario_id, nombre, correo, documento, version, hash, scroll_confirmado, scroll) values ($1, $2, 'u', 'X', 'x@example.com', $3, '2026-12-01-borrador', $4, true, '{}')`,
  params: [escV, `acp-00000000000${i}`, d, 'b'.repeat(64)],
})))
const estV = (await cuenta<EstadoContratacion>('contratar', undefined, tokV)).body
assert.equal(estV.aceptacionVigente, null)
assert.equal(estV.versionAnterior, '2026-12-01-borrador')
r = await cuenta('contratar-orden', { plan: 'mensual', alumnosEstimados: 30, lectura: estV.lectura }, tokV)
assert.equal(r.status, 400, 'con otra versión aceptada hay que volver a leer')
ok('con la versión cambiada se exige re-aceptación con scroll')

// ── Suspensión: 402 al crear alumnos, cargos y cobros a familias; leer y exportar siguen.
r = await cuenta('suscripcion-simular', { accion: 'suspender' }, tok)
assert.equal(r.status, 200, JSON.stringify(r.body))
// La renovación anticipada también se recorre: se simula moviendo la de fin más lejano.
const ses = (await cuenta<SesionPublica>('sesion', undefined, tok)).body
assert.equal(ses.escuela.suscripcion?.estado, 'suspendida')
assert.equal(ses.escuela.pruebaVencida, false, 'con suscripción ya no cuenta la prueba gratis')
let d = await datos(tok, { op: 'insert', tabla: 'students', filas: [alumno('st-nuevo')] })
assert.equal(d.status, 402)
assert.match(d.body.error ?? '', /suspendida/)
d = await datos(tok, { op: 'lote', operaciones: [{ op: 'upsert', tabla: 'students', filas: [alumno('st-otro')] }] })
assert.equal(d.status, 402, 'importar (upsert) alumnos nuevos también se bloquea')
d = await datos(tok, { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-x', studentId: 'st-1', conceptId: 'k', description: 'Cargo', amount: 10, dueDate: '2026-12-10', createdAt: '2026-12-01' }] })
assert.equal(d.status, 402, 'no se generan cargos nuevos')
d = await datos(tok, { op: 'upsert', tabla: 'students', filas: [{ ...alumno('st-1'), firstName: 'Ana María' }] })
assert.equal(d.status, 200, 'corregir un alumno que ya existe sí se puede')
const lectura = await datos(tok)
assert.equal(lectura.status, 200)
assert.equal(lectura.body.students.length, 2, 'la exportación (/api/datos) sigue funcionando')
r = await cuenta('conekta-orden', { metodo: 'tarjeta', cargoId: 'x' }, tok)
assert.equal(r.status, 402, 'el cobro en línea a familias se bloquea')
ok('suspendida: 402 al crear alumnos y cargos y al cobrar en línea; editar existentes, leer y exportar siguen')

// Avisos: la suspensión se anota (y sale por correo).
const antes = buzon.length
panel = (await cuenta<PanelSuscripcion>('suscripcion', undefined, tok)).body
assert.equal(panel.suscripcion?.estado, 'suspendida')
assert.equal(buzon.length, antes + 1)
assert.equal(buzon.at(-1)!.asunto, 'Tu suscripción a EDUGRID está suspendida')
await cuenta('suscripcion', undefined, tok)
assert.equal(buzon.length, antes + 1, 'el mismo aviso no se repite')
ok('aviso de suspensión por correo, una sola vez')

// Reactivar en un clic: pagar quita la suspensión.
const est3 = (await cuenta<EstadoContratacion>('contratar', undefined, tok)).body
r = await cuenta<{ ordenId: string }>('contratar-orden', { plan: 'mensual', lectura: est3.lectura }, tok)
const reac = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: (r.body as { ordenId: string }).ordenId }, tok)).body
assert.equal(reac.suscripcion?.estado, 'activa')
assert.equal((await datos(tok, { op: 'insert', tabla: 'students', filas: [alumno('st-nuevo')] })).status, 200)
ok('reactivar en un clic: al pagar vuelve a «activa» y se pueden registrar alumnos')

// ── Cancelación: sigue hasta el fin del periodo y luego se suspende (sin gracia).
r = await cuenta('suscripcion-cancelar', {}, tok)
assert.equal(r.status, 200)
assert.equal((r.body as { estado: string }).estado, 'activa')
const fin = Date.parse((r.body as { finAt: string }).finAt)
reloj = fin + 60_000
// Pasó más de un mes: la sesión venció (14 días); se vuelve a entrar (con la suscripción suspendida sí se entra).
const login = await cuenta<{ sesion: SesionPublica }>('iniciar', { correo: 'dir.contrato@example.com', contrasena: 'Contrato-2026-ok' })
assert.equal(login.status, 200, JSON.stringify(login.body))
const tok2 = (login.body as { sesion: SesionPublica }).sesion.token
assert.equal((await cuenta<SesionPublica>('sesion', undefined, tok2)).body.escuela.suscripcion?.estado, 'suspendida')
assert.equal((await datos(tok2)).status, 200)
ok('cancelar: el servicio sigue hasta el fin del periodo pagado y luego pasa a suspendida')

// Solo la administradora: sin sesión, 401.
assert.equal((await cuenta('contratar')).status, 401)
log(`\nMensaje 40: ${pasos} comprobaciones en verde.`)
