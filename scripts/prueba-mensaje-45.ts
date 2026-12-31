/**
 * Mensaje 45 con Postgres en memoria (PGlite): precio Fundador congelado 24 meses con tablas de tarifas
 * versionadas, y regla canónica del desglose de IVA. Simula un CAMBIO DE TARIFAS con una tabla FICTICIA
 * (solo existe en esta prueba; no es un precio de EDUGRID) y comprueba:
 *   - la Fundadora sigue pagando con la tabla de su activación (con −50 % el primer año y sin él del mes 13
 *     al 24), y desde el mes 24 paga con la vigente;
 *   - una escuela no Fundadora que ya pagaba y una escuela nueva pagan con la tabla nueva;
 *   - cada pago guarda la versión de tarifas con que se cotizó (migración 17).
 * Conekta SIMULADO (nunca llama a internet); llaves inventadas. Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import type { AdaptadorCorreo } from '../api/_lib/correo'
import { enEscuela } from '../api/_lib/servicio'
import { MIGRACIONES } from '../api/_lib/esquema'
import type { Database, Student } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { DOCUMENTOS_ACEPTABLES, hashDocumento } from '../src/data/legal'
import { TERMINOS_VERSION } from '../src/lib/legal'
import { cotizar, desglosarIva, MESES_CONGELADO_FUNDADOR, sumarMeses, tablaTarifas, TARIFAS, TARIFAS_VIGENTES, tarifasParaEscuela, type CatalogoTarifas, type TablaTarifas, type Tramo } from '../src/lib/planes'
import type { EstadoContratacion, PanelSuscripcion, ResultadoContratacion } from '../src/lib/suscripcion'

const log = console.log
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M45-${++pasos}. ${m}`)

// ── M3: regla canónica del IVA. IVA = redondeo(total × 16/116); subtotal = total − IVA.
const ivaCanonico = (total: number) => Math.round((Math.round(total * 100) * 16) / 116) / 100
// Casos borde: el 16/116 exacto queda lo más cerca posible de medio centavo (x.483 y x.517 centavos).
assert.deepEqual(desglosarIva(0.47), { subtotal: 0.41, iva: 0.06, total: 0.47 }) // 6.4827… centavos → 6
assert.deepEqual(desglosarIva(0.11), { subtotal: 0.09, iva: 0.02, total: 0.11 }) // 1.5172… centavos → 2
assert.deepEqual(desglosarIva(9.95), { subtotal: 8.58, iva: 1.37, total: 9.95 }) // Fundador mensual de 1 alumno
assert.deepEqual(desglosarIva(39.8), { subtotal: 34.31, iva: 5.49, total: 39.8 })
assert.deepEqual(desglosarIva(116), { subtotal: 100, iva: 16, total: 116 })
assert.deepEqual(desglosarIva(28950), { subtotal: 24956.9, iva: 3993.1, total: 28950 })
// Todos los totales posibles hasta $100,000.00 (10 millones de centavos): IVA canónico y subtotal + IVA = total.
for (let c = 1; c <= 10_000_000; c++) {
  const t = c / 100
  const d = desglosarIva(t)
  if (d.iva !== ivaCanonico(t) || Math.round(d.subtotal * 100) + Math.round(d.iva * 100) !== c || d.total !== t) assert.fail(`desglose de $${t}: ${JSON.stringify(d)}`)
}
// Y en cada cotización real (1 a 100,000 alumnos, mensual y anual, con y sin Fundador) el total no cambia.
for (let n = 1; n <= 100_000; n++)
  for (const plan of ['mensual', 'anual'] as const)
    for (const f of [false, true]) {
      const c = cotizar(n, plan, f)
      if (c.iva !== ivaCanonico(c.total) || Math.round(c.subtotal * 100) + Math.round(c.iva * 100) !== Math.round(c.total * 100)) assert.fail(`${n} ${plan} ${f}: ${JSON.stringify(c)}`)
    }
ok('IVA canónico = redondeo(total × 16/116) en 10 millones de totales y 400,000 cotizaciones; subtotal + IVA = total; casos borde $0.47, $0.11, $9.95')

// ── M2 puro: qué tabla le toca a cada escuela.
// Tabla FICTICIA, solo para simular un cambio de tarifas en esta prueba (no es un precio de EDUGRID).
const tramosFicticios: Tramo[] = TARIFAS_VIGENTES.tramos.map((t) => ({ ...t, tarifaCentavos: t.tarifaCentavos + 100 }))
const FICTICIA: TablaTarifas = { version: '2099-01-01-prueba', tramos: tramosFicticios }
const CAMBIADO: CatalogoTarifas = { vigente: FICTICIA, porVersion: { ...TARIFAS.porVersion, [FICTICIA.version]: FICTICIA } }
const act = new Date('2026-12-07T17:00:00Z')
const v = TARIFAS_VIGENTES.version
assert.equal(MESES_CONGELADO_FUNDADOR, 24)
assert.equal(tarifasParaEscuela({ fundadora: true, activacion: act, versionActivacion: v, ahora: new Date('2027-06-01T00:00:00Z') }, CAMBIADO).version, v)
assert.equal(tarifasParaEscuela({ fundadora: true, activacion: act, versionActivacion: v, ahora: new Date(sumarMeses(act, MESES_CONGELADO_FUNDADOR).getTime() - 1) }, CAMBIADO).version, v, 'último instante de los 24 meses: congelada')
assert.equal(tarifasParaEscuela({ fundadora: true, activacion: act, versionActivacion: v, ahora: sumarMeses(act, MESES_CONGELADO_FUNDADOR) }, CAMBIADO).version, FICTICIA.version, 'a los 24 meses: vigente')
assert.equal(tarifasParaEscuela({ fundadora: false, activacion: act, versionActivacion: v, ahora: new Date('2027-01-01T00:00:00Z') }, CAMBIADO).version, FICTICIA.version, 'sin Fundador: vigente')
assert.equal(tarifasParaEscuela({ fundadora: true, activacion: null, versionActivacion: null, ahora: act }, CAMBIADO).version, FICTICIA.version, 'Fundadora sin activar: la vigente al activarse')
assert.equal(tablaTarifas('no-existe', CAMBIADO).version, FICTICIA.version)
assert.equal(tablaTarifas(null).version, v)
assert.equal(cotizar(2, 'mensual', false, FICTICIA).total, 41.8)
assert.equal(cotizar(2, 'mensual').total, 39.8)
ok('tarifasParaEscuela: Fundadora congelada hasta el último instante de los 24 meses; después, sin Fundador o sin activar, la vigente')

// ── M2 con la API: cambio de tarifas simulado.
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-07T17:00:00Z')
const correo: AdaptadorCorreo = { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => m.map((x) => ({ para: x.para, enviado: true })) }
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables: { EDUGRID_DEMO_ESCRITURA: 'si', CONEKTA_PRIVATE_KEY: 'key_test_PRIVm45inventada0001', VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm45inventada0001', EDUGRID_SIMULAR_PRUEBA: 'si' },
  ahora: () => new Date(reloj),
  correo,
  conekta: conektaSimulado(),
}
const BASE = 'https://edugrid.test/api'
let ip = 10
const cuenta = async <T = Record<string, unknown>>(accion: string, cuerpo?: unknown, token?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': `203.0.113.${ip}`, 'user-agent': 'prueba-m45' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const escuelaNueva = async (clave: string, fundadora: boolean) => {
  ip++
  const r = await cuenta<SesionPublica>('registro', {
    aceptaTerminos: true,
    escuela: { nombre: `Colegio Tarifas ${clave} DEMO`, niveles: ['primaria'], correoContacto: `contacto.${clave}@example.com` },
    admin: { nombre: `Dirección ${clave}`, correo: `dir.${clave}@example.com`, contrasena: 'Tarifas-2026-ok' },
  })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const s = r.body as unknown as SesionPublica
  const hdr = { 'content-type': 'application/json', authorization: `Bearer ${s.token}` }
  const db0 = (await (await manejarDatos(new Request(`${BASE}/datos`, { headers: hdr }), entorno)).json()) as Database
  const alumno = (id: string): Student => ({ id, firstName: 'Ana', lastName: 'Prueba', birthDate: '2015-01-01', curp: '', groupId: db0.groups[0]?.id ?? '', guardianIds: [], enrollmentId: id, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${clave}-${id}` })
  const ins = await manejarDatos(new Request(`${BASE}/datos`, { method: 'POST', headers: hdr, body: JSON.stringify({ op: 'insert', tabla: 'students', filas: [alumno('st-1'), alumno('st-2')] }) }), entorno)
  assert.equal(ins.status, 200)
  // Solo EDUGRID marca a una escuela como Fundadora (directo en la base, como la plataforma).
  if (fundadora) await pg.query(`insert into "suscripcion_estado" (school_id, fundadora) values ($1, true) on conflict (school_id) do update set fundadora = true`, [s.escuela.id])
  return { tok: s.token, escuela: s.escuela.id, correo: `dir.${clave}@example.com` }
}
type Escuela = Awaited<ReturnType<typeof escuelaNueva>>
/** Al adelantar el reloj meses, la sesión vence: se vuelve a entrar. */
const entrar = async (e: Escuela) => {
  const r = await cuenta<SesionPublica>('iniciar', { correo: e.correo, contrasena: 'Tarifas-2026-ok' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  e.tok = (r.body as unknown as { sesion: SesionPublica }).sesion.token
  return e
}
const aceptaciones = async () =>
  Promise.all(DOCUMENTOS_ACEPTABLES.map(async (d) => ({ documento: d, version: TERMINOS_VERSION, hash: await hashDocumento(d), scroll: { alFinal: true, scrollTop: 1700, clientHeight: 300, scrollHeight: 2000, msLectura: 4000 } })))
const pagar = async (e: Escuela, plan: 'mensual' | 'anual' = 'mensual') => {
  await entrar(e)
  const est = (await cuenta<EstadoContratacion>('contratar', undefined, e.tok)).body
  reloj += 10_000
  const r = await cuenta<{ ordenId: string; cotizacion: { total: number; versionTarifas: string } }>('contratar-orden', { plan, lectura: est.lectura, ...(est.aceptacionVigente ? {} : { aceptaciones: await aceptaciones() }) }, e.tok)
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const conf = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: r.body.ordenId }, e.tok)).body
  assert.equal(conf.estado, 'pagado', JSON.stringify(conf))
  const pago = conf.pago
  assert.ok(pago, 'la confirmación devuelve el pago')
  assert.equal(pago.total, r.body.cotizacion.total, 'lo cobrado es lo cotizado al abrir la orden')
  return { est, pago }
}
const versionGuardada = async (escuela: string, folio: string) =>
  String((await enEscuela(ejecutor, escuela, [{ text: `select version_tarifas from "suscripciones" where school_id = $1 and licencia_folio = $2`, params: [escuela, folio] }]))[0]?.[0]?.version_tarifas)

// Antes del cambio: hay una sola tabla.
const A = await escuelaNueva('fundadora', true)
const B = await escuelaNueva('regular', false)
const a1 = await pagar(A)
const b1 = await pagar(B)
assert.equal(a1.pago.total, 19.9, 'Fundadora: 2 × $19.90 con −50 %')
assert.equal(b1.pago.total, 39.8)
assert.equal(await versionGuardada(A.escuela, a1.pago.licenciaFolio), v)
assert.equal(a1.pago.versionTarifas, v)
assert.equal(b1.pago.versionTarifas, v)
const salud = (await (await manejarSalud(new Request(`${BASE}/salud`), entorno)).json()) as { migracion: number; migracionEsperada: number }
assert.equal(salud.migracion, salud.migracionEsperada)
assert.equal(salud.migracionEsperada, MIGRACIONES.at(-1)?.version)
assert.ok(MIGRACIONES.some((m) => m.version === 17))
ok(`activación con la tabla ${v}: la versión queda guardada en cada pago (migración 17; /api/salud ${salud.migracion}/${salud.migracionEsperada})`)

// Cambian las tarifas (tabla ficticia de prueba).
entorno.tarifas = CAMBIADO
reloj = sumarMeses(new Date(reloj), 1).getTime()
const C = await escuelaNueva('nueva', false)
await entrar(A)
const rA = await cuenta<EstadoContratacion>('contratar', undefined, A.tok)
assert.equal(rA.status, 200, JSON.stringify(rA.body))
const estA = rA.body
assert.equal(estA.versionTarifas, v)
assert.equal(estA.cotizaciones?.mensual.total, 19.9)
const panelA = (await cuenta<PanelSuscripcion>('suscripcion', undefined, A.tok)).body
assert.equal(panelA.versionTarifas, v)
assert.equal(panelA.fundadora, true)
const a2 = await pagar(A)
const b2 = await pagar(B)
const c1 = await pagar(C)
assert.equal(a2.pago.total, 19.9, 'Fundadora: sigue con su tabla congelada')
assert.equal(a2.pago.versionTarifas, v)
assert.equal(b2.pago.total, 41.8, 'no Fundadora: la tabla nueva')
assert.equal(b2.pago.versionTarifas, FICTICIA.version)
assert.equal(c1.pago.total, 41.8, 'escuela nueva: la tabla nueva')
assert.equal(await versionGuardada(C.escuela, c1.pago.licenciaFolio), FICTICIA.version)
ok('tras el cambio de tarifas: la Fundadora paga $19.90 con su tabla congelada; la no Fundadora y la escuela nueva pagan $41.80 con la nueva')

// Mes 13 a 24: sin el −50 %, pero todavía con la tabla congelada.
reloj = sumarMeses(new Date(Date.parse(a1.pago.pagadoAt)), 13).getTime()
const a3 = await pagar(A)
assert.equal(a3.pago.total, 39.8)
assert.equal(a3.pago.descuento, 0)
assert.equal(a3.pago.versionTarifas, v)
ok('mes 13: termina el −50 % del primer año, pero la Fundadora sigue con su tabla congelada ($39.80)')

// Desde el mes 24: la vigente.
reloj = sumarMeses(new Date(Date.parse(a1.pago.pagadoAt)), MESES_CONGELADO_FUNDADOR).getTime() + 1000
const a4 = await pagar(A, 'anual')
assert.equal(a4.pago.total, 418, 'anual = 10 × $41.80 con la tabla vigente')
assert.equal(a4.pago.versionTarifas, FICTICIA.version)
assert.equal((await cuenta<EstadoContratacion>('contratar', undefined, (await entrar(A)).tok)).body.versionTarifas, FICTICIA.version, 'la activación sigue siendo la misma; ya no se congela')
ok('desde los 24 meses la Fundadora paga con la tabla vigente (anual $418.00 = 10 × $41.80)')
await pg.close()
