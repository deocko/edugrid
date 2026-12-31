/**
 * Mensaje 62: la demo pública (sin sesión) es de solo lectura. El servidor rechaza cualquier escritura del
 * Colegio Demo en /api/datos y en /api/cuenta, avisa a la app con «x-edugrid-demo: solo-lectura», y solo la
 * administración de la plataforma puede volver a cargar la semilla. Con EDUGRID_DEMO_ESCRITURA=si (pruebas
 * locales) se puede escribir, salvo en producción. Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { demoSoloLectura, manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import type { Database } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { codigoActual } from '../api/_lib/plataforma'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const variables: Record<string, string | undefined> = { EDUGRID_ADMINS_PLATAFORMA: 'plataforma@edugrid.test', EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m62-inventada-0123456789' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables }
const BASE = 'https://edugrid.test/api'
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => console.log(`✓ ${++pasos}. ${m}`)

const datos = async (cuerpo?: unknown, token?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, demo: r.headers.get('x-edugrid-demo'), body: (await r.json()) as Database & { error?: string; demo?: string } }
}
const cuenta = async (accion: string, cuerpo?: unknown, token?: string, pase?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  if (pase) headers['x-edugrid-pase'] = pase
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}

// 1. Leer la demo sí, con el aviso de solo lectura.
let r = await datos()
assert.equal(r.status, 200)
assert.equal(r.demo, 'solo-lectura')
const alumno = r.body.students[0]!
ok('GET /api/datos de la demo responde y avisa «x-edugrid-demo: solo-lectura»')

// 2. Ninguna escritura de la demo pasa: cambio suelto, lote y reiniciar.
for (const op of [
  { op: 'update', tabla: 'students', id: alumno.id, cambios: { firstName: 'Vandalismo' } },
  { op: 'lote', operaciones: [{ op: 'insert', tabla: 'audit', filas: [{ id: 'lg-x', at: '2026-12-13T00:00:00Z', actorKey: 'admin:adm1', actorName: 'X', role: 'admin', action: 'x', detail: '', kind: 'cambio' }] }] },
  { op: 'meta', cambios: { school: { ...r.body.meta.school, name: 'Escuela cambiada' } } },
  { op: 'reiniciar' },
]) {
  const w = await datos(op)
  assert.equal(w.status, 403, `${op.op}: ${JSON.stringify(w.body)}`)
  assert.equal(w.body.demo, 'solo-lectura')
  assert.match(w.body.error ?? '', /solo lectura/)
}
r = await datos()
assert.equal(r.body.students.find((s) => s.id === alumno.id)?.firstName, alumno.firstName)
assert.equal(r.body.meta.school.name, semilla.meta.school.name)
assert.ok(!r.body.audit.some((a) => a.id === 'lg-x'))
ok('POST /api/datos sin sesión: 403 en cambio, lote, meta y reiniciar; los datos siguen iguales')

// 3. /api/cuenta: cobro, tareas, roles y respaldo de la demo también se rechazan.
for (const accion of ['cobro-recibo', 'cobro-adjunto', 'tarea-entregar', 'tarea-revisar', 'rol-asignar', 'rol-personal', 'respaldo-ahora', 'respaldo-destino', 'conekta-orden']) {
  const w = await cuenta(accion, { como: { rol: 'admin', persona: 'adm1' } })
  assert.equal(w.status, 403, `${accion}: ${JSON.stringify(w.body)}`)
  assert.equal(w.body.demo, 'solo-lectura', accion)
}
const rec = await cuenta('cobro-recordatorios', { hoy: '2026-11-24' })
assert.equal(rec.status, 200)
assert.deepEqual(rec.body, { creados: 0, enviados: 0 })
ok('/api/cuenta sin sesión: 403 en cobro, tareas, roles, respaldo y Conekta; recordatorios no crean nada')

// 4. Una escuela con cuenta sí escribe (la regla es solo para la demo pública).
const reg = await cuenta('registro', { aceptaTerminos: true, escuela: { nombre: 'Escuela Real 62', niveles: ['primaria'], correoContacto: 'plataforma@edugrid.test' }, admin: { nombre: 'Dirección', correo: 'plataforma@edugrid.test', contrasena: 'Mensaje-62-ok' } })
assert.equal(reg.status, 201, JSON.stringify(reg.body))
const s = reg.body as unknown as SesionPublica
const propia = await datos(undefined, s.token)
assert.equal(propia.demo, null, 'una escuela real no es de solo lectura')
const w = await datos({ op: 'meta', cambios: { school: { ...propia.body.meta.school, phone: '55 1234 5678' } } }, s.token)
assert.equal(w.status, 200, JSON.stringify(w.body))
ok('Con sesión de una escuela, /api/datos escribe como siempre y no lleva el encabezado de la demo')

// 5. Solo la administración de la plataforma restablece la demo.
assert.equal((await cuenta('plataforma-demo-restablecer', {})).status, 401)
const otra = await cuenta('registro', { aceptaTerminos: true, escuela: { nombre: 'Otra Escuela 62', niveles: ['primaria'], correoContacto: 'otra@edugrid.test' }, admin: { nombre: 'Otra', correo: 'otra@edugrid.test', contrasena: 'Mensaje-62-ok' } })
assert.equal((await cuenta('plataforma-demo-restablecer', {}, (otra.body as unknown as SesionPublica).token)).status, 403)
// Mensaje 49: la administración de la plataforma, sin segundo factor, tampoco restablece la demo.
const sinPase = await cuenta('plataforma-demo-restablecer', {}, s.token)
assert.equal(sinPase.status, 403, JSON.stringify(sinPase.body))
assert.equal(sinPase.body.segundoFactor, 'requerido')
const alta = (await cuenta('plataforma-2fa-alta', {}, s.token)).body as { secreto: string }
const activado = await cuenta('plataforma-2fa-activar', { codigo: codigoActual(alta.secreto, new Date()) }, s.token)
assert.equal(activado.status, 200, JSON.stringify(activado.body))
const pase = activado.body.pase as string
const rest = await cuenta('plataforma-demo-restablecer', {}, s.token, pase)
assert.equal(rest.status, 200, JSON.stringify(rest.body))
assert.equal((await datos()).body.students.length, semilla.students.length)
const bitacora = (await cuenta('plataforma-bitacora', undefined, s.token, pase)).body as { entradas: { accion: string }[] }
assert.ok(bitacora.entradas.some((b) => b.accion === 'demo-restablecer'), 'el restablecimiento queda en la bitácora')
ok('plataforma-demo-restablecer: sin sesión 401, otra escuela 403, plataforma sin segundo factor 403, con pase 200 y en la bitácora')

// 6. La variable de pruebas abre la escritura, pero nunca en producción.
assert.equal(demoSoloLectura({}), true)
assert.equal(demoSoloLectura({ EDUGRID_DEMO_ESCRITURA: 'si' }), false)
assert.equal(demoSoloLectura({ EDUGRID_DEMO_ESCRITURA: 'si', VERCEL_ENV: 'preview' }), false)
assert.equal(demoSoloLectura({ EDUGRID_DEMO_ESCRITURA: 'si', VERCEL_ENV: 'production' }), true)
variables.EDUGRID_DEMO_ESCRITURA = 'si'
const abierta = await datos({ op: 'update', tabla: 'students', id: alumno.id, cambios: { firstName: 'Prueba local' } })
assert.equal(abierta.status, 200, JSON.stringify(abierta.body))
variables.VERCEL_ENV = 'production'
assert.equal((await datos({ op: 'update', tabla: 'students', id: alumno.id, cambios: { firstName: 'Prod' } })).status, 403)
ok('EDUGRID_DEMO_ESCRITURA=si abre la demo solo fuera de producción')

console.log(`\nMensaje 62: ${pasos} comprobaciones de la demo de solo lectura pasaron.`)
