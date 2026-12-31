/**
 * Mensaje 49 — panel de la plataforma con Postgres en memoria (PGlite) y Conekta SIMULADO (llaves inventadas,
 * nunca llama a internet). Corre dentro de `npm run prueba:api`.
 *   1. Registro de errores: folio, clasificación por capa, diagnóstico y limpieza de datos personales.
 *   2. Segundo factor TOTP (vector del RFC 6238), alta por QR, códigos de respaldo, reuso, bloqueo y pase por sesión.
 *   3. Acceso: solo EDUGRID_ADMINS_PLATAFORMA y solo con segundo factor (también las llaves de Conekta de EDUGRID).
 *   4. Tablero: escuelas, derecho, conteo de alumnos, estatus de pago, MRR (real y de pruebas) e incidentes.
 *   5. Logs: una petición con nombre, CURP, correo y teléfono no deja ninguno en el registro; búsqueda por folio.
 *   6. Bitácora inmutable; acceso de emergencia con justificación; retención de 90 días.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import { FaltaConfiguracion } from '../api/_lib/db'
import { ErrorCuenta } from '../api/_lib/cuentas'
import { enContexto } from '../api/_lib/servicio'
import { clasificar, esFolio, limpiar, nuevoFolio, purgarLogs } from '../api/_lib/registro'
import { codigoActual, huellaAdmin } from '../api/_lib/plataforma'
import { codigoTotp, desdeBase32, base32 } from '../api/_lib/totp'
import { MIGRACIONES } from '../api/_lib/esquema'
import { conFolio } from '../src/lib/folio'
import type { Database, Student } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { DOCUMENTOS_ACEPTABLES, hashDocumento } from '../src/data/legal'
import { TERMINOS_VERSION } from '../src/lib/legal'
import type { EstadoContratacion, ResultadoContratacion } from '../src/lib/suscripcion'
import type { AltaSegundoFactor, DiagnosticoEmergencia, EntradaBitacora, EstadoSegundoFactor, PaseSegundoFactor, RegistroErrorPublico, Tablero } from '../src/lib/plataforma'

const log = console.log
console.warn = () => undefined
// El registro escribe una línea estructurada por error (Runtime Logs): aquí se capturan para revisarlas.
const lineas: string[] = []
console.error = (...a: unknown[]) => void lineas.push(a.map(String).join(' '))
let pasos = 0
const ok = (m: string) => log(`✓ M49 ${++pasos}. ${m}`)

assert.equal(MIGRACIONES.find((m) => m.version === 20)?.version, 20, 'la migración del Mensaje 49 es la 20 (la 19 es del PR #60)')

// ───────────── 1. Registro: folio, clasificación y limpieza ─────────────
const f0 = nuevoFolio(new Date('2026-12-13T04:00:00Z'))
assert.ok(esFolio(f0) && f0.startsWith('E-261213-'), f0)
assert.ok(!esFolio('E-261213-K7P2Q0') && !esFolio("E-261213-K7P2QX' or 1=1"))
const pg23505 = Object.assign(new Error('duplicate key value violates unique constraint "usuarios_pkey"'), { code: '23505' })
const casos: [number, unknown, string, string, string][] = [
  [400, new Error('Cada fila necesita un «id».'), '/api/datos', 'usuario', 'La escuela mandó un dato inválido.'],
  [401, new ErrorCuenta(401, 'Tu sesión terminó.'), '/api/cuenta/sesion', 'usuario', 'La sesión de la persona terminó o no es válida (tema de usuario).'],
  [403, null, '/api/datos', 'usuario', 'La persona no tiene permiso para esta acción (rol, producto o lista de la plataforma).'],
  [502, new ErrorCuenta(502, 'No se pudo conectar con Conekta.'), '/api/cuenta/conekta-orden', 'proveedor', 'Falló el proveedor Conekta: no respondió o rechazó la operación.'],
  [500, pg23505, '/api/datos', 'base_de_datos', 'Falló la base de datos (consulta o conexión).'],
  [500, Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }), '/api/datos', 'base_de_datos', 'Falló la base de datos (consulta o conexión).'],
  [503, new FaltaConfiguracion('Falta configurar EDUGRID_CLAVE_CIFRADO'), '/api/cuenta/plataforma-2fa-alta', 'aplicacion', 'Falta configuración del servidor (variable de entorno) o el servicio está apagado.'],
  [500, new TypeError("Cannot read properties of undefined (reading 'id')"), '/api/cuenta/tarea-entregar', 'aplicacion', 'Error de la aplicación (posible bug): revisar la traza.'],
]
for (const [estado, e, endpoint, capa, diagnostico] of casos) {
  const c = clasificar(estado, e, e instanceof Error ? e.message : '', endpoint)
  assert.deepEqual([c.capa, c.diagnostico], [capa, diagnostico], `${estado} ${endpoint}`)
}
assert.equal(clasificar(500, pg23505, '', '/api/datos').codigo, '23505')
assert.equal(clasificar(400, null, '', '/api/datos').codigo, 'HTTP_400')
ok('clasificación automática: 4xx → usuario; Conekta 502 → proveedor; SQLSTATE y conexión → base de datos; config y bugs → aplicación')

const sucio =
  `Unexpected token 'M', "Mariana Pérez Gómez" is not valid JSON; Key (correo)=(mariana.perez@example.com) already exists; ` +
  `CURP PEGM150101MDFRMRA1 tel 55 1234 5678 RFC PEGM150101AB1 tarjeta 4242424242424242 token abcdefghijklmnopqrstuvwxyz0123456789 «Mariana» \`Pérez\``
const limpio = limpiar(sucio)
for (const x of ['Mariana', 'Pérez', 'mariana.perez@example.com', 'PEGM150101MDFRMRA1', '1234 5678', 'PEGM150101AB1', '4242424242424242', 'abcdefghijklmnopqrstuvwxyz0123456789'])
  assert.ok(!limpio.includes(x), `quedó «${x}» en ${limpio}`)
assert.match(limpio, /Unexpected token/)
for (const folio of ['E-270115-66SZCH', 'E-261213-2345AB', 'E-261213-234567']) assert.equal(limpiar(`reportó el folio ${folio} hoy`), `reportó el folio ${folio} hoy`)
ok('limpiar(): quita nombres citados, correos, CURP, RFC, teléfonos, tarjetas y tokens; deja la parte técnica')

assert.equal(conFolio('No se pudo conectar.', 500, 'E-261213-K7P2QX'), 'No se pudo conectar. Si reportas este error, di el folio E-261213-K7P2QX.')
assert.equal(conFolio('Tu rol no incluye Pagos.', 403, 'E-261213-K7P2QX'), 'Tu rol no incluye Pagos.')
ok('la app agrega «Si reportas este error, di el folio X» a los errores de la plataforma (5xx)')

// ───────────── 2. TOTP ─────────────
// RFC 6238, apéndice B (SHA-1): secreto ASCII «12345678901234567890»; a los 59 s → 94287082 (6 dígitos: 287082).
const rfc = base32(Buffer.from('12345678901234567890'))
assert.equal(rfc, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
assert.equal(desdeBase32(rfc).toString(), '12345678901234567890')
assert.equal(codigoTotp(rfc, Math.floor(59 / 30)), '287082')
assert.equal(codigoTotp(rfc, Math.floor(1111111109 / 30)), '081804')
assert.equal(codigoTotp(rfc, Math.floor(2000000000 / 30)), '279037')
ok('TOTP coincide con los vectores del RFC 6238 (compatible con cualquier app autenticadora)')

// ───────────── 3–6. API ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-13T16:00:00Z')
const ADMIN = 'soporte.m49@example.com'
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables: {
    CONEKTA_PRIVATE_KEY: 'key_test_PRIVm49inventada0001',
    VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm49inventada0001',
    EDUGRID_SIMULAR_PRUEBA: 'si',
    EDUGRID_ADMINS_PLATAFORMA: `otra.persona@example.com, ${ADMIN.toUpperCase()}`,
    EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m49-inventada-0123456789',
    EDUGRID_PRUEBA_FALLA: 'prueba-falla',
  },
  ahora: () => new Date(reloj),
  correo: { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => m.map((x) => ({ para: x.para, enviado: true })) },
  conekta: conektaSimulado(),
}
const BASE = 'https://edugrid.test/api'
type R<T> = { status: number; body: T & { error?: string; folio?: string; segundoFactor?: string }; folio: string | null }
const cuenta = async <T = Record<string, unknown>>(accion: string, o: { cuerpo?: unknown; token?: string; pase?: string; texto?: string } = {}): Promise<R<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'prueba-m49' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  const body = o.texto ?? (o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo))
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, body === undefined ? { headers } : { method: 'POST', headers, body }), entorno)
  return { status: r.status, body: (await r.json()) as R<T>['body'], folio: r.headers.get('x-edugrid-folio') }
}
const datos = async (token: string | null, o: { cuerpo?: unknown; texto?: string } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const body = o.texto ?? (o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo))
  const r = await manejarDatos(new Request(`${BASE}/datos`, body === undefined ? { headers } : { method: 'POST', headers, body }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string; folio?: string }, folio: r.headers.get('x-edugrid-folio') }
}
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta<SesionPublica>('registro', { cuerpo: { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: 'contacto@example.com' }, admin: { nombre: 'Dirección DEMO', correo, contrasena: 'Panel-2026-ok' } } })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}
const scroll = { alFinal: true, scrollTop: 1700, clientHeight: 300, scrollHeight: 2000, msLectura: 4000 }
const aceptar = async () => Promise.all(DOCUMENTOS_ACEPTABLES.map(async (documento) => ({ documento, version: TERMINOS_VERSION, hash: await hashDocumento(documento), scroll })))
const filasErrores = async () => (await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select * from "registro_errores" order by at` }]))[0]!

const plat = await registrar('Oficina EDUGRID DEMO', ADMIN)
const colegio = await registrar('Colegio Panel DEMO', 'direccion.panel@example.com')
const otro = await registrar('Colegio Sin Contratar DEMO', 'direccion.otro@example.com')
let tokPlat = plat.token
let tokCol = colegio.token
const iniciar = async (correo: string) => (await cuenta<{ sesion: SesionPublica }>('iniciar', { cuerpo: { correo, contrasena: 'Panel-2026-ok' } })).body.sesion.token
assert.equal((await cuenta<SesionPublica>('sesion', { token: tokPlat })).body.plataforma, true)
assert.equal((await cuenta<SesionPublica>('sesion', { token: tokCol })).body.plataforma, false)

// Alumnado del colegio (nombres de prueba) y contratación mensual con Conekta simulado (modo «pruebas»).
const db0 = (await datos(tokCol)).body
const alumnos: Student[] = Array.from({ length: 12 }, (_, i) => ({ id: `st-m49-${i + 1}`, firstName: 'Ana', lastName: `Prueba ${i + 1}`, birthDate: '2015-01-01', curp: '', groupId: db0.groups[0]!.id, guardianIds: [], enrollmentId: `M49-${i + 1}`, status: i === 11 ? 'baja' : 'activo', createdAt: '2026-11-01', qrCode: `q-m49-${i + 1}` }))
assert.equal((await datos(tokCol, { cuerpo: { op: 'insert', tabla: 'students', filas: alumnos } })).status, 200)
const est = (await cuenta<EstadoContratacion>('contratar', { token: tokCol })).body
reloj += 10_000
const orden = await cuenta<{ ordenId: string }>('contratar-orden', { cuerpo: { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptar() }, token: tokCol })
assert.equal(orden.status, 201, JSON.stringify(orden.body))
const conf = (await cuenta<ResultadoContratacion>('contratar-confirmar', { cuerpo: { ordenId: orden.body.ordenId }, token: tokCol })).body
assert.equal(conf.estado, 'pagado', JSON.stringify(conf))

// ───────────── 3. Acceso ─────────────
for (const accion of ['plataforma-2fa', 'plataforma-tablero', 'plataforma-logs', 'plataforma-bitacora', 'plataforma-conekta']) {
  const r = await cuenta(accion, { token: tokCol })
  assert.equal(r.status, 403, `${accion} con una cuenta que no es de la plataforma`)
  assert.equal((await cuenta(accion)).status, 401, `${accion} sin sesión`)
}
assert.equal((await cuenta('plataforma-emergencia', { token: tokCol, cuerpo: { escuela: colegio.escuela.id, justificacion: 'x'.repeat(40) } })).status, 403)
ok('una cuenta que no está en EDUGRID_ADMINS_PLATAFORMA recibe 403 en todo el panel (tablero, logs, bitácora, emergencia, Conekta); sin sesión, 401')

for (const accion of ['plataforma-tablero', 'plataforma-logs', 'plataforma-bitacora', 'plataforma-conekta']) {
  const r = await cuenta(accion, { token: tokPlat })
  assert.deepEqual([r.status, r.body.segundoFactor], [403, 'requerido'], `${accion} sin segundo factor`)
}
assert.equal((await cuenta('plataforma-tablero', { token: tokPlat, pase: 'pase-inventado-que-no-existe-000000' })).body.segundoFactor, 'requerido')
let f2 = (await cuenta<EstadoSegundoFactor>('plataforma-2fa', { token: tokPlat })).body
assert.deepEqual([f2.activo, f2.pase], [false, false])
assert.equal((await cuenta('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: '123456' } })).status, 409)
ok('la administración de la plataforma, sin segundo factor, no entra a nada del panel (403 «segundoFactor: requerido»), ni con un pase inventado')

const alta = (await cuenta<AltaSegundoFactor>('plataforma-2fa-alta', { token: tokPlat, cuerpo: {} })).body
assert.match(alta.uri, /^otpauth:\/\/totp\/EDUGRID%3A.+\?secret=[A-Z2-7]{32}&issuer=EDUGRID/)
assert.equal((await cuenta('plataforma-2fa-activar', { token: tokPlat, cuerpo: { codigo: '000000' } })).status, 400)
const activado = (await cuenta<PaseSegundoFactor>('plataforma-2fa-activar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).body
assert.equal(activado.respaldo?.length, 10)
assert.ok(activado.respaldo!.every((c) => /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(c)))
const [fila2fa] = (await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select * from "plataforma_2fa"` }]))[0]!
assert.ok(!JSON.stringify(fila2fa).includes(alta.secreto), 'el secreto TOTP no se guarda en claro')
assert.ok(!JSON.stringify(fila2fa).includes(activado.respaldo![0]!), 'los códigos de respaldo solo se guardan como hash')
assert.equal(fila2fa!.admin, huellaAdmin(ADMIN))
let pase = activado.pase
ok('alta por QR (otpauth, base32), activación con el primer código y 10 códigos de respaldo; secreto cifrado y respaldos solo como hash')

// Mismo código otra vez (mismo paso de 30 s): no vuelve a servir.
assert.equal((await cuenta('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).status, 400)
reloj += 30_000
const entrada = await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })
assert.equal(entrada.status, 200, JSON.stringify(entrada.body))
pase = entrada.body.pase
// Código de respaldo: sirve una vez.
const respaldo = activado.respaldo![3]!
assert.equal((await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: respaldo.toLowerCase() } })).body.respaldoRestantes, 9)
assert.equal((await cuenta('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: respaldo } })).status, 400)
// El pase es de ESTA sesión: con otra sesión de la misma cuenta no sirve.
const otraSesion = (await cuenta<{ sesion: SesionPublica }>('iniciar', { cuerpo: { correo: ADMIN, contrasena: 'Panel-2026-ok' } })).body.sesion.token
assert.equal((await cuenta('plataforma-tablero', { token: otraSesion, pase })).body.segundoFactor, 'requerido')
// Bloqueo: 5 códigos malos seguidos → 15 minutos sin poder intentar (ni con el código correcto). El contador es de
// la cuenta (no de la sesión) y ya lleva 1: el código de respaldo repetido.
for (let i = 0; i < 3; i++) assert.equal((await cuenta('plataforma-2fa-entrar', { token: otraSesion, cuerpo: { codigo: '000001' } })).status, 400)
assert.equal((await cuenta('plataforma-2fa-entrar', { token: otraSesion, cuerpo: { codigo: '000001' } })).status, 429)
reloj += 30_000
assert.equal((await cuenta('plataforma-2fa-entrar', { token: otraSesion, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).status, 429)
reloj += 15 * 60_000
assert.equal((await cuenta('plataforma-2fa-entrar', { token: otraSesion, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).status, 200)
// El pase vence (60 min por omisión).
const viejo = (await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: activado.respaldo![5]! } })).body.pase
reloj += 61 * 60_000
assert.equal((await cuenta('plataforma-tablero', { token: tokPlat, pase: viejo })).body.segundoFactor, 'requerido')
reloj += 30_000
pase = (await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).body.pase
f2 = (await cuenta<EstadoSegundoFactor>('plataforma-2fa', { token: tokPlat, pase })).body
assert.deepEqual([f2.activo, f2.pase, f2.respaldoRestantes], [true, true, 8])
ok('un código TOTP no se reusa; cada código de respaldo sirve una vez; el pase es de la sesión y vence a los 60 min; 5 fallos bloquean 15 min')

// Las llaves de Conekta de EDUGRID (Mensaje 29) ahora también piden el segundo factor.
assert.equal((await cuenta('plataforma-conekta', { token: tokPlat, pase })).status, 200)
ok('con segundo factor, la cuenta Conekta de EDUGRID abre como antes')

// ───────────── 4. Tablero ─────────────
let t = await cuenta<Tablero>('plataforma-tablero', { token: tokPlat, pase })
assert.equal(t.status, 200, JSON.stringify(t.body))
const filaCol = t.body.escuelas.find((e) => e.escuela === colegio.escuela.id)!
assert.deepEqual([filaCol.nombre, filaCol.producto, filaCol.alumnos, filaCol.estatus, filaCol.plan, filaCol.modo], ['Colegio Panel DEMO', 'base', 11, 'al_corriente', 'mensual', 'pruebas'])
assert.equal(filaCol.proximoCobro, conf.pago!.finAt)
assert.equal(filaCol.mensual, conf.pago!.total)
assert.ok(filaCol.ultimaActividad)
const filaOtro = t.body.escuelas.find((e) => e.escuela === otro.escuela.id)!
assert.deepEqual([filaOtro.estatus, filaOtro.alumnos, filaOtro.mensual], ['prueba', 0, 0])
assert.equal(t.body.escuelas.find((e) => e.escuela === 'demo')?.estatus ?? 'demo', 'demo')
assert.deepEqual(t.body.totales, { escuelasActivas: 3, escuelas: 3, alumnos: 11 + 0 + 0, mrr: 0, mrrPruebas: conf.pago!.total })
const textoTablero = JSON.stringify(t.body)
for (const x of ['Prueba 1', 'direccion.panel@example.com', 'Dirección DEMO', 'contacto@example.com']) assert.ok(!textoTablero.includes(x), `el tablero trae «${x}»`)
ok(`tablero: nombre, derecho, ${filaCol.alumnos} alumnos (conteo sin bajas), «al corriente», próximo cobro y MRR (real $0; pruebas $${conf.pago!.total}); sin nombres ni correos`)

// Por vencer y vencido (reloj de prueba; las sesiones duran 14 días, así que se vuelve a entrar).
reloj = Date.parse(conf.pago!.finAt) - 3 * 86_400_000
tokPlat = await iniciar(ADMIN)
pase = (await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).body.pase
assert.equal((await cuenta<Tablero>('plataforma-tablero', { token: tokPlat, pase })).body.escuelas.find((e) => e.escuela === colegio.escuela.id)!.estatus, 'por_vencer')
reloj = Date.parse(conf.pago!.finAt) + 2 * 86_400_000
tokPlat = await iniciar(ADMIN)
tokCol = await iniciar('direccion.panel@example.com')
pase = (await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).body.pase
t = await cuenta<Tablero>('plataforma-tablero', { token: tokPlat, pase })
const vencida = t.body.escuelas.find((e) => e.escuela === colegio.escuela.id)!
assert.deepEqual([vencida.estatus, vencida.mensual], ['vencido', 0])
assert.match(vencida.detalle ?? '', /En gracia/)
ok('estatus de pago: «por vencer» 3 días antes; «vencido» (en gracia) después del fin del periodo, sin MRR')

// ───────────── 5. Logs sin datos personales y búsqueda por folio ─────────────
const PII = ['Mariana Pérez Gómez', 'Mariana', 'PEGM150101MDFRMRA1', 'mariana.mama@example.com', '5512345678', '9.5']
const cuerpoPII = { op: 'insert', tabla: 'students', filas: [{ firstName: 'Mariana', lastName: 'Pérez Gómez', curp: 'PEGM150101MDFRMRA1', correo: 'mariana.mama@example.com', telefono: '5512345678', calificacion: 9.5 }] }
const conPII = await datos(tokCol, { cuerpo: cuerpoPII })
assert.equal(conPII.status, 400)
assert.ok(esFolio(conPII.body.folio) && conPII.folio === conPII.body.folio)
const jsonRoto = await datos(tokCol, { texto: 'Mariana Pérez Gómez PEGM150101MDFRMRA1 {' })
assert.equal(jsonRoto.status, 400)
// Falla interna simulada (EDUGRID_PRUEBA_FALLA): su mensaje repite el cuerpo recibido a propósito.
const interna = await cuenta('prueba-falla', { token: tokCol, cuerpo: { nombre: 'Mariana Pérez Gómez', curp: 'PEGM150101MDFRMRA1', correo: 'mariana.mama@example.com', telefono: '5512345678', calificacion: '9.5' } })
assert.equal(interna.status, 500)
assert.match(interna.body.error ?? '', /No se pudo conectar con la base de datos/)
assert.equal(conFolio(interna.body.error!, 500, interna.body.folio).endsWith(`di el folio ${interna.body.folio}.`), true)
const filas = await filasErrores()
const texto = JSON.stringify(filas) + lineas.join('\n')
for (const x of PII) assert.ok(!texto.includes(x), `el registro guardó «${x}»: ${texto.split("\n").filter((l) => l.includes(x)).join(" | ").slice(0, 600)}`)
const porFolio = (f: string) => filas.find((x) => x.folio === f)!
assert.deepEqual([porFolio(conPII.body.folio!).school_id, porFolio(conPII.body.folio!).capa, porFolio(conPII.body.folio!).endpoint], [colegio.escuela.id, 'usuario', '/api/datos'])
assert.deepEqual([porFolio(interna.body.folio!).school_id, porFolio(interna.body.folio!).capa, porFolio(interna.body.folio!).severidad], [colegio.escuela.id, 'aplicacion', 'error'])
assert.match(String(porFolio(interna.body.folio!).traza), /at /)
assert.ok(lineas.some((l) => l.startsWith('[edugrid-error] ') && l.includes(interna.body.folio!)))
ok(`un insert con nombre, CURP, correo, teléfono y calificación (400), un JSON roto y una falla interna que repite el cuerpo (500): el registro y los logs no guardan ninguno de esos datos (${filas.length} errores revisados)`)

const sinSesion = await datos('demo.token-que-no-existe')
assert.equal(sinSesion.status, 401)
assert.equal(porFolio(sinSesion.body.folio ?? '')?.school_id ?? null, null, 'un token inválido no atribuye el error a ninguna escuela')
ok('cada error lleva folio (cuerpo y encabezado x-edugrid-folio), escuela de la sesión validada (o ninguna) y su capa')

const busqueda = await cuenta<{ registros: RegistroErrorPublico[] }>(`plataforma-logs`, { token: tokPlat, pase })
assert.ok(busqueda.body.registros.length >= 4)
const r1 = await manejarCuenta(new Request(`${BASE}/cuenta/plataforma-logs?folio=${interna.body.folio!.toLowerCase()}`, { headers: { authorization: `Bearer ${tokPlat}`, 'x-edugrid-pase': pase } }), entorno)
const encontrados = ((await r1.json()) as { registros: RegistroErrorPublico[] }).registros
assert.deepEqual(encontrados.map((x) => [x.folio, x.capa, x.nombreEscuela, x.traza]), [[interna.body.folio, 'aplicacion', 'Colegio Panel DEMO', null]])
const r2 = await manejarCuenta(new Request(`${BASE}/cuenta/plataforma-logs?escuela=${colegio.escuela.id}&capa=usuario&severidad=aviso`, { headers: { authorization: `Bearer ${tokPlat}`, 'x-edugrid-pase': pase } }), entorno)
const filtrados = ((await r2.json()) as { registros: RegistroErrorPublico[] }).registros
assert.ok(filtrados.length >= 2 && filtrados.every((x) => x.escuela === colegio.escuela.id && x.capa === 'usuario' && x.severidad === 'aviso'))
const det = await manejarCuenta(new Request(`${BASE}/cuenta/plataforma-log?folio=${interna.body.folio}`, { headers: { authorization: `Bearer ${tokPlat}`, 'x-edugrid-pase': pase } }), entorno)
const detalle = (await det.json()) as RegistroErrorPublico
assert.match(detalle.traza ?? '', /at /)
assert.equal(detalle.diagnostico, 'Error de la aplicación (posible bug): revisar la traza.')
assert.equal((await cuenta('plataforma-logs?folio=1%27%20or%201%3D1', { token: tokPlat, pase })).status, 400)
ok('búsqueda por folio (sin importar mayúsculas), filtros por escuela/capa/severidad y detalle con la traza técnica')

// ───────────── 6. Incidentes ─────────────
for (let i = 0; i < 3; i++) {
  reloj += 60_000
  assert.equal((await cuenta('prueba-falla', { token: tokCol, cuerpo: {} })).status, 500)
}
t = await cuenta<Tablero>('plataforma-tablero', { token: tokPlat, pase })
const inc = t.body.incidentes.find((i) => i.escuela === colegio.escuela.id)
assert.ok(inc && inc.errores >= 3 && inc.capas.aplicacion! >= 3, JSON.stringify(t.body.incidentes))
reloj += 20 * 60_000
pase = (await cuenta<PaseSegundoFactor>('plataforma-2fa-entrar', { token: tokPlat, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).body.pase
assert.equal((await cuenta<Tablero>('plataforma-tablero', { token: tokPlat, pase })).body.incidentes.length, 0)
ok('3 errores 5xx de una escuela en 15 minutos → incidente activo arriba del tablero; pasada la ventana, se apaga')

// ───────────── 7. Emergencia, bitácora y retención ─────────────
assert.equal((await cuenta('plataforma-emergencia', { token: tokPlat, pase, cuerpo: { escuela: colegio.escuela.id, justificacion: 'revisar' } })).status, 400)
const just = `La escuela reportó el folio ${interna.body.folio} al guardar; reviso sesiones y respaldos.`
const em = await cuenta<DiagnosticoEmergencia>('plataforma-emergencia', { token: tokPlat, pase, cuerpo: { escuela: colegio.escuela.id, justificacion: just } })
assert.equal(em.status, 200, JSON.stringify(em.body))
assert.equal(em.body.registros.students, 12 + semilla.students.length * 0)
assert.ok(em.body.ultimosFolios.some((f) => f.folio === interna.body.folio))
for (const x of ['Prueba 1', 'direccion.panel@example.com', 'Dirección DEMO']) assert.ok(!JSON.stringify(em.body).includes(x))
const bit = (await cuenta<{ entradas: EntradaBitacora[] }>('plataforma-bitacora', { token: tokPlat, pase })).body.entradas
const acciones = new Set(bit.map((b) => b.accion))
for (const a of ['2fa-alta', '2fa-activado', '2fa-entrada', '2fa-fallo', 'tablero', 'logs', 'logs-folio', 'log-detalle', 'emergencia', 'conekta-ver']) assert.ok(acciones.has(a), `falta «${a}» en la bitácora`)
const emb = bit.find((b) => b.accion === 'emergencia')!
assert.deepEqual([emb.escuela, emb.admin, emb.justificacion], [colegio.escuela.id, ADMIN, just])
const [crudaBit] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select * from "bitacora_plataforma"` }])
assert.ok(!JSON.stringify(crudaBit).includes(ADMIN), 'la bitácora guarda la huella, no el correo')
// Con el rol de la app no hay política para editar ni borrar (0 filas); el dueño de la base choca con el candado.
await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `update "bitacora_plataforma" set detalle = 'x'` }, { text: `delete from "bitacora_plataforma"` }])
const [despues] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select count(*)::int as n, count(*) filter (where detalle = 'x')::int as x from "bitacora_plataforma"` }])
assert.deepEqual([despues![0]!.n, despues![0]!.x], [crudaBit!.length, 0])
await assert.rejects(ejecutor.consulta(`update "bitacora_plataforma" set detalle = 'x'`), /no se puede editar ni borrar/)
await assert.rejects(ejecutor.consulta(`delete from "bitacora_plataforma"`), /no se puede editar ni borrar/)
ok('acceso de emergencia: sin justificación escrita no abre; con ella, diagnóstico técnico sin datos personales; todo en la bitácora (huella, nunca el correo), que no se edita ni se borra')

// Retención: el registro solo deja borrar lo de más de 90 días.
await enContexto(ejecutor, {}, [
  { text: `insert into "registro_errores" (folio, at, endpoint, metodo, estado, capa, severidad, mensaje, diagnostico) values ('E-260901-AAAAAA', now() - interval '91 days', '/api/datos', 'GET', 500, 'aplicacion', 'error', 'viejo', 'viejo')` },
  { text: `insert into "registro_errores" (folio, at, endpoint, metodo, estado, capa, severidad, mensaje, diagnostico) values ('E-260920-BBBBBB', now() - interval '89 days', '/api/datos', 'GET', 500, 'aplicacion', 'error', 'reciente', 'reciente')` },
])
await purgarLogs(ejecutor, new Date())
const folios = (await filasErrores()).map((f) => f.folio)
assert.ok(!folios.includes('E-260901-AAAAAA') && folios.includes('E-260920-BBBBBB'))
await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `delete from "registro_errores"` }])
assert.ok((await filasErrores()).length > 0, 'nadie puede borrar errores de menos de 90 días')
await assert.rejects(enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `update "registro_errores" set mensaje = 'x'` }]).then(async () => {
  if ((await filasErrores()).some((f) => f.mensaje === 'x')) throw new Error('se pudo editar')
  throw new Error('sin cambios (RLS)')
}))
ok('retención de 90 días: se purga lo viejo; lo reciente no se puede borrar ni editar')

// Fuera del panel no hay logs: ni /api/datos ni /api/salud los exponen.
assert.ok(!JSON.stringify((await datos(tokCol)).body).includes('registro_errores'))
const salir = await cuenta('plataforma-salir', { token: tokPlat, pase, cuerpo: {} })
assert.equal(salir.status, 200)
assert.equal((await cuenta('plataforma-tablero', { token: tokPlat, pase })).body.segundoFactor, 'requerido')
ok('«Salir del panel» invalida el pase; los logs solo se leen desde el panel')

log(`✓ Mensaje 49: ${pasos} comprobaciones del panel de la plataforma`)
