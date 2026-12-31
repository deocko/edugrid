/**
 * Mensaje 114 — el pago de demostración solo existe en la demo pública. Con la API real sobre PGlite:
 *   1. en una escuela real, ni la familia ni el alumnado registran pagos por /api/datos, solos o en un lote;
 *   2. sin Conekta, el servidor tampoco crea ni confirma órdenes; el depósito con comprobante y el pago manual siguen;
 *   3. en producción, las llaves de prueba de Conekta no aplican pagos ni se ofrecen a la familia; las reales, sí;
 *   4. la demo pública sigue siendo de solo lectura en el servidor.
 * Personas, llaves y cuentas inventadas; nada sale a internet. Corre en `npm run prueba:api`.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { conektaSimulado } from '../api/_lib/conekta'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { Database } from '../src/data/types'
import { metodosDisponibles } from '../src/lib/cobro'
import { studentBalance } from '../src/lib/finance'
import { ejecutorPglite } from '../servidor/pglite'

const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid') ? undefined : log(...a))
const ok = (m: string) => log(`✓ Mensaje 114: ${m}`)
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_CLAVE_CIFRADO: 'clave-inventada-para-pruebas-del-114' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database, variables, conekta: conektaSimulado(), ahora: () => new Date('2026-12-31T16:00:00Z') }
const pedir = async <T = Record<string, unknown>,>(ruta: string, cuerpo?: unknown, token?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const r = await (ruta === 'datos' ? manejarDatos : manejarCuenta)(new Request(`https://edugrid.test/api/${ruta}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T }
}
const leer = async (token: string) => (await pedir<Database>('datos', undefined, token)).body

const alta = await pedir<SesionPublica>('cuenta/registro', { aceptaTerminos: true, producto: 'base', escuela: { nombre: 'Colegio Pagos (prueba)', niveles: ['secundaria'], correoContacto: 'c@m114.example.com' }, admin: { nombre: 'Dirección', correo: 'dir@m114.example.com', contrasena: 'Pagos-2026-ok' } })
assert.equal(alta.status, 201, JSON.stringify(alta.body))
const dir = alta.body.token
const grupo = (await leer(dir)).groups[0]!.id
const cargo = (id: string) => ({ id, studentId: 'al-1', conceptId: 'k', description: `Colegiatura ${id}`, amount: 1000, dueDate: '2027-01-10', createdAt: '2026-12-01' })
assert.equal((await pedir('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [{ id: 'gu-1', firstName: 'Lucía', lastName: 'Prueba', relation: 'Madre', email: 'lucia@m114.example.com', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
  { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Leo', lastName: 'Prueba', birthDate: '2013-01-01', curp: '', groupId: grupo, guardianIds: ['gu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-12-01', qrCode: 'q-114' }] },
  { op: 'insert', tabla: 'charges', filas: ['a', 'b', 'c'].map((x) => cargo(`ch-${x}`)) },
  { op: 'meta', cambios: { bank: { banco: 'Banco DEMO', clabe: '002180000123456789', beneficiario: 'Colegio', referencia: '' }, cobro: { metodos: { tarjeta: true, spei: true, oxxo: true, efectivo: true, deposito: true }, alumnosPagan: true } } },
] }, dir)).status, 200)
const entrar = async (tipo: string, referencia: string) => {
  const inv = await pedir<{ resultados: ResultadoInvitacion[] }>('cuenta/invitar', { personas: [{ tipo, referencia, correo: `${tipo}@m114.example.com`, nombre: tipo }] }, dir)
  const r = await pedir<SesionPublica>('cuenta/aceptar', { token: decodeURIComponent(inv.body.resultados[0]!.liga!.split('/invitacion/')[1]!), contrasena: 'Pagos-2026-ok', aceptaTerminos: true })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body.token
}
const quien = { familia: { id: 'gu-1', token: await entrar('familia', 'gu-1') }, alumno: { id: 'al-1', token: await entrar('alumno', 'al-1') } }

// 1. /api/datos
const pago = (id: string, extra: object = {}) => ({ id, chargeId: 'ch-a', studentId: 'al-1', amount: 1000, method: 'tarjeta', paidAt: '2026-12-31', reference: 'DEMO-TAR-0001', registeredBy: 'gu-1', invoiceId: null, channel: 'en-linea', ...extra })
let intentos = 0
for (const [perfil, q] of Object.entries(quien)) {
  const mio = (x: object = {}) => pago(`pg-${intentos}`, { registeredBy: q.id, ...x })
  for (const filas of [[mio()], [mio({ method: 'spei', reference: 'DEMO-SPEI-20261231-ABCDE' })], [mio({ method: 'oxxo', reference: 'DEMO-OXXO-20261231-ABCDE' })], [mio({ method: 'efectivo', channel: 'ventanilla', reference: 'CAJA-1' })], [mio({ amount: 1 })]])
    for (const op of ['insert', 'upsert'])
      for (const cuerpo of [{ op, tabla: 'payments', filas }, { op: 'lote', operaciones: [{ op, tabla: 'payments', filas }, { op: 'insert', tabla: 'audit', filas: [{ id: `lg-${intentos}`, at: '2026-12-31T16:00:00Z', actorKey: `${perfil}:${q.id}`, actorName: 'x', role: perfil, action: 'Pagó en línea', detail: 'x', kind: 'accion' }] }] }]) {
        intentos++
        assert.equal((await pedir('datos', cuerpo, q.token)).status, 403, `${perfil} ${JSON.stringify(cuerpo)}`)
      }
}
// Tampoco dejan pagado su cargo por otro camino: bajar el cargo o aprobar su propio depósito.
for (const cuerpo of [{ op: 'update', tabla: 'charges', id: 'ch-a', cambios: { amount: 0 } }, { op: 'remove', tabla: 'charges', id: 'ch-a' }, { op: 'insert', tabla: 'paymentReceipts', filas: [{ id: 'rcb-x', chargeId: 'ch-a', studentId: 'al-1' }] }])
  assert.equal((await pedir('datos', cuerpo, quien.familia.token)).status, 403)
let db = await leer(dir)
assert.equal(db.payments.length, 0)
assert.equal(studentBalance(db, 'al-1').balance, 3000)
ok(`${intentos} intentos de registrar un pago con familia y estudiante → 403, y el saldo sigue igual`)

// 2. Sin Conekta
for (const metodo of ['tarjeta', 'spei', 'oxxo']) assert.equal((await pedir('cuenta/conekta-orden', { cargoId: 'ch-a', metodo }, quien.familia.token)).status, 409, metodo)
assert.ok((await pedir('cuenta/conekta-confirmar', { ordenId: 'ord_inventada1' }, quien.familia.token)).status >= 400)
const deposito = { id: 'dep-1', chargeId: 'ch-a', studentId: 'al-1', submittedBy: 'gu-1', submittedRole: 'familia', amount: 1000, operationFolio: 'F1', attachment: { id: 'adj-1', name: 'c.png', mime: 'image/png', size: 10, storage: 'db' }, status: 'en-revision', submittedAt: '2026-12-31T16:00:00Z' }
assert.equal((await pedir('datos', { op: 'insert', tabla: 'paymentReviews', filas: [{ ...deposito, status: 'aprobado' }] }, quien.familia.token)).status, 403)
assert.equal((await pedir('datos', { op: 'insert', tabla: 'paymentReviews', filas: [deposito] }, quien.familia.token)).status, 200)
assert.equal((await pedir('datos', { op: 'update', tabla: 'paymentReviews', id: 'dep-1', cambios: { status: 'aprobado' } }, quien.familia.token)).status, 403)
assert.equal(studentBalance(await leer(dir), 'al-1').balance, 3000, 'un depósito en revisión no baja el saldo')
assert.equal((await pedir('datos', { op: 'insert', tabla: 'payments', filas: [pago('pg-caja', { method: 'efectivo', channel: 'ventanilla', reference: 'CAJA-1', registeredBy: 'admin' })] }, dir)).status, 200)
assert.equal((await pedir('cuenta/cobro-recibo', { pagoId: 'pg-caja' }, dir)).status, 200)
assert.equal(studentBalance(await leer(quien.familia.token), 'al-1').balance, 2000)
ok('sin Conekta no hay órdenes; el depósito queda en revisión y el pago que registra la dirección baja el saldo, con su recibo')

// 3. Llaves de prueba y reales
const ofrece = async () => metodosDisponibles((await leer(quien.familia.token)).meta, false)
const llaves = (modo: string) => pedir('cuenta/conekta-guardar', { llavePublica: `key_${modo}_PUBm114inventada`, llavePrivada: `key_${modo}_PRIVm114inventada` }, dir)
const orden = (cargoId: string) => pedir<{ id: string }>('cuenta/conekta-orden', { cargoId, metodo: 'oxxo' }, quien.familia.token)
const confirmar = (ordenId: string) => pedir('cuenta/conekta-confirmar', { ordenId }, quien.familia.token)
assert.equal((await llaves('test')).status, 200)
assert.ok((await ofrece()).includes('oxxo'), 'fuera de producción, las llaves de prueba sirven para probar')
const previa = await orden('ch-b')
assert.equal(previa.status, 201)
variables.VERCEL_ENV = 'production'
assert.deepEqual(await ofrece(), ['deposito', 'efectivo'])
assert.equal((await orden('ch-b')).status, 409)
assert.equal((await confirmar(previa.body.id)).status, 409)
const aviso = { type: 'order.paid', data: { object: { object: 'order', id: previa.body.id } } }
assert.equal((await pedir<{ aplicado: boolean }>(`cuenta/conekta-aviso?escuela=${alta.body.escuela.id}`, aviso)).body.aplicado, false)
assert.equal((await leer(dir)).payments.length, 1, 'una orden de prueba no se aplica')
assert.equal((await llaves('live')).status, 200)
// La orden de prueba anterior tampoco pasa con las llaves reales: Conekta la marca como de prueba.
assert.equal((await confirmar(previa.body.id)).status, 409)
assert.ok((await ofrece()).includes('oxxo'))
const real = await orden('ch-b')
assert.equal(real.status, 201, JSON.stringify(real.body))
assert.equal((await confirmar(real.body.id)).status, 200)
db = await leer(dir)
assert.equal(db.payments.length, 2)
assert.equal(studentBalance(db, 'al-1').balance, 1000)
delete variables.VERCEL_ENV
ok('en producción, una cuenta Conekta de prueba no se ofrece ni aplica pagos; con llaves reales, el pago confirmado se aplica')

// 4. Demo pública
const demo = (await pedir<Database>('datos')).body
assert.deepEqual(metodosDisponibles(demo.meta, true).slice(0, 1), ['tarjeta'])
assert.equal((await pedir('datos', { op: 'insert', tabla: 'payments', filas: [pago('pg-demo')] })).status, 403)
ok('la demo pública conserva sus formas de pago en el navegador y en el servidor sigue de solo lectura')
await pg.close()
