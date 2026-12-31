/**
 * Prueba del cobro a las familias (Mensaje 20) con Postgres en memoria (PGlite):
 * folio de recibo único aunque lleguen pagos al mismo tiempo, correo del recibo, permisos,
 * recordatorios automáticos (uno por cargo) y comprobantes de depósito. Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import { emitirRecibo } from '../api/_lib/cobro'
import type { AdaptadorCorreo, Mensaje } from '../api/_lib/correo'
import { MIGRACIONES } from '../api/_lib/esquema'
import type { Charge, Database, Guardian, Payment, PaymentReceipt, Student } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { metodosDisponibles, referenciaOxxo, referenciaUnica, serieDeCiclo } from '../src/lib/cobro'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const reloj = Date.parse('2026-11-25T16:00:00Z')
const buzon: Mensaje[] = []
const correo: AdaptadorCorreo = { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => (buzon.push(...m), m.map((x) => ({ para: x.para, enviado: true }))) }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables: { EDUGRID_DEMO_ESCRITURA: 'si' }, ahora: () => new Date(reloj), correo }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ ${++pasos}. ${m}`)

const cuenta = async (accion: string, cuerpo?: unknown, token?: string, query = '') => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const datos = async (token?: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}

// Funciones puras
assert.equal(serieDeCiclo('Ciclo 2026-2027'), 'R2627')
assert.match(referenciaUnica('DEMO-SPEI', '2026-11-24'), /^DEMO-SPEI-20261124-[A-Z2-9]{5}$/)
assert.match(referenciaOxxo(), /^93\d{12}$/)
assert.deepEqual(metodosDisponibles({}, true), ['tarjeta', 'oxxo', 'efectivo'])
assert.deepEqual(metodosDisponibles({ bank: { banco: 'B', clabe: '002180000123456789', beneficiario: 'X' }, cobro: { metodos: { tarjeta: true, spei: true, oxxo: false, efectivo: true, deposito: true }, alumnosPagan: false } }, true), ['tarjeta', 'spei', 'deposito', 'efectivo'])
// Mensaje 114: en una escuela real, tarjeta, SPEI y OXXO piden su cuenta Conekta; el pago de demostración es solo de la demo.
const bancoReal = { banco: 'B', clabe: '002180000123456789', beneficiario: 'X' }
assert.deepEqual(metodosDisponibles({}, false), ['efectivo'])
assert.deepEqual(metodosDisponibles({ bank: bancoReal }, false), ['deposito', 'efectivo'])
assert.deepEqual(metodosDisponibles({ bank: bancoReal, conekta: { estado: 'error' } as never }, false), ['deposito', 'efectivo'])
assert.deepEqual(metodosDisponibles({ conekta: { estado: 'conectada' } as never }, false), ['tarjeta', 'spei', 'oxxo', 'efectivo'])
ok('sin datos bancarios no se ofrecen SPEI ni depósito; un método apagado no aparece')

// Escuela de prueba con un alumno, su mamá (con correo) y cargos
let r = await cuenta('registro', {
  aceptaTerminos: true,
  escuela: { nombre: 'Colegio Cobro DEMO', niveles: ['primaria', 'preparatoria'], correoContacto: 'contacto@example.com' },
  admin: { nombre: 'Dirección Cobro', correo: 'dir.cobro@example.com', contrasena: 'Cobro-2026-ok' },
})
assert.equal(r.status, 201, JSON.stringify(r.body))
const admin = r.body as unknown as SesionPublica
const tok = admin.token
const db0 = (await datos(tok)).body
const grupo = db0.groups[0]!
const mama: Guardian = { id: 'gu-cobro', firstName: 'Lucía', lastName: 'Prueba', relation: 'Madre', email: 'lucia.cobro@example.com', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }
const alumno: Student = { id: 'st-cobro', firstName: 'Mateo', lastName: 'Prueba', birthDate: '2015-01-01', curp: '', groupId: grupo.id, guardianIds: [mama.id], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-11-01', qrCode: 'q' }
const cargo = (id: string, dueDate: string, amount = 1500): Charge => ({ id, studentId: alumno.id, conceptId: 'k', description: `Colegiatura ${id}`, amount, dueDate, createdAt: '2026-11-01' })
const pago = (id: string, amount = 100): Payment => ({ id, chargeId: 'ch-1', studentId: alumno.id, amount, method: 'efectivo', paidAt: '2026-11-25', reference: `REF-${id}`, registeredBy: admin.perfil!.referencia, invoiceId: null, channel: 'ventanilla' })
r = (await datos(tok, { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [mama] },
  { op: 'insert', tabla: 'students', filas: [alumno] },
  { op: 'insert', tabla: 'charges', filas: [cargo('ch-1', '2026-12-10'), cargo('ch-3dias', '2026-11-28'), cargo('ch-5dias', '2026-11-30'), cargo('ch-pagado', '2026-11-27', 100)] },
  { op: 'insert', tabla: 'payments', filas: [pago('pg-1'), { ...pago('pg-pagado'), chargeId: 'ch-pagado' }] },
] })) as never

// 1. Recibo: folio de la serie del ciclo, correo a la mamá, uno solo por pago
r = await cuenta('cobro-recibo', { pagoId: 'pg-1' }, tok)
assert.equal(r.status, 200, JSON.stringify(r.body))
const rec1 = r.body as unknown as PaymentReceipt
assert.equal(rec1.folio, 'R2627-00001')
assert.equal(rec1.status, 'vigente')
assert.deepEqual(rec1.guardianIds, [mama.id])
assert.equal(rec1.email?.estado, 'enviado')
const mail = buzon.find((m) => m.para === mama.email && m.asunto.includes('R2627-00001'))
assert.ok(mail, 'No llegó el recibo por correo')
assert.ok(mail.texto.includes('/#/pagos/recibo/rcb-pg-1') && mail.texto.includes('no es una factura (CFDI)'))
r = await cuenta('cobro-recibo', { pagoId: 'pg-1' }, tok)
assert.equal((r.body as unknown as PaymentReceipt).folio, 'R2627-00001')
assert.equal(buzon.filter((m) => m.asunto.includes('R2627-00001')).length, 1)
ok('el recibo sale con folio R2627-00001, llega por correo a la mamá (con liga y aviso de que no es CFDI) y pedirlo otra vez no duplica')

// 2. Muchos pagos a la vez: folios consecutivos y sin repetir
const varios = Array.from({ length: 8 }, (_, i) => pago(`pg-par-${i}`, 10))
await datos(tok, { op: 'insert', tabla: 'payments', filas: varios })
const recibos = await Promise.all(varios.map((p) => cuenta('cobro-recibo', { pagoId: p.id }, tok)))
const folios = recibos.map((x) => (x.body as unknown as PaymentReceipt).folio)
assert.equal(new Set(folios).size, 8, folios.join(', '))
assert.deepEqual([...folios].sort(), Array.from({ length: 8 }, (_, i) => `R2627-${String(i + 2).padStart(5, '0')}`))
ok(`8 recibos al mismo tiempo reciben folios distintos y consecutivos (${folios.sort()[0]} … ${folios.sort()[7]})`)

// 3. Permisos: un docente no puede, otra familia tampoco, el alumno solo los suyos
const q = { escuela: admin.escuela.id, demo: false, usuarioId: null }
const ctx = { correo, app: 'https://x.test', ahora: new Date(reloj) }
await assert.rejects(emitirRecibo(ejecutor, { ...q, rol: 'familia', personaId: 'gu-otra' }, 'pg-1', ctx), /no es de tus alumnos/)
await assert.rejects(emitirRecibo(ejecutor, { ...q, rol: 'alumno', personaId: 'st-otro' }, 'pg-1', ctx), /no es de tus alumnos/)
await assert.rejects(emitirRecibo(ejecutor, { ...q, rol: 'docente', personaId: 't1' }, 'pg-1', ctx), /Solo la escuela/)
assert.equal((await emitirRecibo(ejecutor, { ...q, rol: 'familia', personaId: mama.id }, 'pg-1', ctx)).folio, 'R2627-00001')
assert.equal((await cuenta('cobro-recibo', { pagoId: 'no-existe' }, tok)).status, 404)
ok('solo la escuela, la familia del alumno o el propio alumno obtienen el recibo; un docente u otra familia no')

// 4. Recordatorios automáticos: 3 días antes, solo con saldo, uno por cargo
const antes = buzon.length
r = await cuenta('cobro-recordatorios', { hoy: '2030-01-01' }, tok)
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.equal(r.body.hoy, '2026-11-25', 'una escuela real usa la fecha del servidor en México, no la del navegador')
assert.equal(r.body.creados, 1)
let dbR = (await datos(tok)).body
const auto = dbR.reminders.filter((x) => x.auto)
assert.deepEqual(auto.map((x) => x.chargeId), ['ch-3dias'])
assert.equal(auto[0]!.email?.estado, 'enviado')
assert.equal(buzon.length - antes, 1)
assert.ok(buzon.at(-1)!.texto.includes('vence el 28/11/2026'))
r = await cuenta('cobro-recordatorios', {}, tok)
assert.equal(r.body.creados, 0)
await Promise.all([1, 2, 3].map(() => cuenta('cobro-recordatorios', {}, tok)))
dbR = (await datos(tok)).body
assert.equal(dbR.reminders.filter((x) => x.auto).length, 1)
ok('recordatorio automático solo para el cargo que vence en 3 días con saldo (el pagado no), llega por correo y no se repite')

// 5. Comprobantes de depósito: tipo, tamaño y quién lo puede ver
const png = `data:image/png;base64,${Buffer.from('PNG de prueba DEMO').toString('base64')}`
r = await cuenta('cobro-adjunto', { nombre: 'ticket.png', tipo: 'image/png', datos: png }, tok)
assert.equal(r.status, 201, JSON.stringify(r.body))
const adj = r.body as { id: string; tamano: number }
assert.equal(adj.tamano, 18)
assert.equal((await cuenta('cobro-adjunto', { nombre: 'x.exe', tipo: 'application/x-msdownload', datos: 'data:application/x-msdownload;base64,AAAA' }, tok)).status, 400)
const grande = `data:application/pdf;base64,${Buffer.alloc(2 * 1024 * 1024 + 10).toString('base64')}`
r = await cuenta('cobro-adjunto', { nombre: 'g.pdf', tipo: 'application/pdf', datos: grande }, tok)
assert.equal(r.status, 413)
assert.match(String(r.body.error), /más de 2 MB/)
r = await cuenta('cobro-adjunto', undefined, tok, `?id=${adj.id}`)
assert.equal(r.status, 200)
assert.equal(r.body.datos, png)
assert.equal(r.body.almacen, 'db')
const filaAdj = await ejecutor.consulta(`select almacen, clave from "adjuntos" where id = $1`, [adj.id])
assert.equal(filaAdj[0]?.almacen, 'db')
assert.equal(filaAdj[0]?.clave, null)
ok('el comprobante acepta foto o PDF hasta 2 MB (más grande: 413 con mensaje claro) y queda con almacen=db listo para R2/S3')

// 6. Aislamiento: otra escuela no ve recibos ni comprobantes ajenos
r = await cuenta('registro', {
  aceptaTerminos: true,
  escuela: { nombre: 'Otra Escuela DEMO', niveles: ['primaria'], correoContacto: 'otra@example.com' },
  admin: { nombre: 'Dirección Otra', correo: 'dir.otra@example.com', contrasena: 'Otra-2026-ok' },
})
const otra = r.body as unknown as SesionPublica
assert.equal((await cuenta('cobro-adjunto', undefined, otra.token, `?id=${adj.id}`)).status, 404)
assert.equal((await cuenta('cobro-recibo', { pagoId: 'pg-1' }, otra.token)).status, 404)
const dbOtra = (await datos(otra.token)).body
assert.equal(dbOtra.paymentReceipts.length, 0)
ok('otra escuela no ve los recibos ni los comprobantes (RLS por escuela)')

// 7. Colegio Demo (sin sesión): el recibo se emite y el correo queda registrado sin enviarse
const demo = (await datos()).body
const pDemo = demo.payments[0]!
const antesDemo = buzon.length
r = await cuenta('cobro-recibo', { pagoId: pDemo.id })
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.equal((r.body as unknown as PaymentReceipt).email?.estado, 'demo')
assert.equal(buzon.length, antesDemo, 'el Colegio Demo nunca manda correos')
ok(`en el Colegio Demo el recibo ${(r.body as unknown as PaymentReceipt).folio} se emite y el correo queda «demo» (no se envía)`)

// 8. Salud: 6/6 migraciones
const salud = (await (await manejarSalud(new Request(`${BASE}/salud`), entorno)).json()) as { migracion: number; migracionEsperada: number }
// La 6 es la del cobro; los mensajes siguientes agregan más (todas aplicadas).
assert.ok((MIGRACIONES.at(-1)?.version ?? 0) >= 6)
assert.equal(salud.migracion, MIGRACIONES.at(-1)?.version)
assert.equal(salud.migracionEsperada, MIGRACIONES.at(-1)?.version)
ok('/api/salud reporta la migración 6 de 6')

log(`\nCobro (Mensaje 20): ${pasos} pruebas correctas.`)
