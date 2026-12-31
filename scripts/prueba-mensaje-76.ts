/**
 * Mensaje 76 — respaldo automático: estado según la programación de cada escuela.
 *
 * Reproduce lo que pasó en producción del 13 al 18 de diciembre de 2026: escuelas con respaldo SEMANAL
 * (domingo 02:00) cuyo último respaldo fue el domingo 13 a las 08:15 UTC. El viernes 18 el cron responde
 * «escuelas: 0» (no le toca a nadie) y /api/salud no tiene alertas, pero el panel decía «revisar» porque
 * contaba más de 26 horas desde el último respaldo como si todo fuera diario.
 *
 * Después simula los tres estados que pide el mensaje, con la API y Postgres en memoria (nada de producción):
 *   1. respaldo exitoso → /api/salud «al-dia», panel «listo», bitácora «respaldo-automatico-al-dia»
 *   2. respaldo fallido → «fallo», alerta crítica, panel «revisar», bitácora «respaldo-automatico-fallo»
 *   3. respaldo vencido (el cron no corrió) → «vencido», alerta crítica, panel «revisar», y la bitácora la
 *      escribe /api/salud aunque el cron no corra.
 * En todos: sin datos personales, sin la escuela, sin motivos técnicos y sin secretos en la bitácora ni en /api/salud.
 *
 * M76_ESCENARIOS=<carpeta> guarda el resumen del panel de cada estado (para scripts/e2e-mensaje-76.mjs).
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarSalud, type Entorno } from '../api/_lib/http'
import { copiaExternaDe } from '../api/_lib/copiaExterna'
import { estadoActivacion } from '../api/_lib/activacion'
import { leerMonitoreo, programacionRespaldos, respaldosAtrasados, resumenRespaldos, type FilaMonitoreo } from '../api/_lib/monitoreo'
import { enContexto } from '../api/_lib/servicio'
import type { ResumenActivacion } from '../src/lib/activacion'
import type { SesionPublica } from '../src/data/cuentaTipos'
import type { Database } from '../src/data/types'

const log = console.log
console.warn = () => undefined
console.error = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M76 ${++pasos}. ${m}`)
const escenarios = process.env.M76_ESCENARIOS
if (escenarios) mkdirSync(escenarios, { recursive: true })
const guardar = (nombre: string, r: ResumenActivacion) => escenarios && writeFileSync(join(escenarios, `${nombre}.json`), JSON.stringify({ ...r, anotadas: 0 }, null, 2))

// ───────────── 1. Función pura: el caso real de producción ─────────────
const H = (iso: string) => new Date(iso)
const viernes = H('2026-12-18T22:31:00Z')
const filaReal = (escuela: string): FilaMonitoreo => ({ escuela, respaldo: { at: '2026-12-13T08:15:57.956Z', estado: 'en-edugrid' as never }, datos: null })
const filasReales = ['esc-1', 'esc-2', 'esc-3'].map(filaReal)
const semanal = { programadas: 3, proximo: '2026-12-20T08:00:00.000Z' }
let r = resumenRespaldos(filasReales, [], semanal, viernes)
assert.equal(r.estado, 'al-dia')
assert.equal(r.horasDesdeUltimo, 134)
assert.match(r.texto, /hace 5 días.*El próximo toca el 20 dic 2026, 2:00/)
const PROD = { VERCEL_ENV: 'production', CRON_SECRET: 'cron-secreto-inventado-m76-0123456789' }
const panelReal = estadoActivacion({ variables: PROD, copia: copiaExternaDe({}), filas: filasReales, atrasados: [], programacion: semanal, ahora: viernes })
const piezaReal = panelReal.piezas.find((p) => p.id === 'respaldos')!
assert.equal(piezaReal.estado, 'listo', 'antes del Mensaje 76 esto salía «revisar» por las 134 horas')
assert.ok(piezaReal.datos.some((d) => d.etiqueta === 'Próximo respaldo programado' && /20 dic 2026/.test(d.valor)))
assert.ok(piezaReal.datos.some((d) => d.etiqueta === 'Escuelas con respaldo automático encendido' && d.valor === '3'))
guardar('al-dia-semanal', panelReal)
// Las mismas filas, pero con una escuela pasada de su horario (el domingo 20 sin correr): eso sí es vencido.
r = resumenRespaldos(filasReales, [{ escuela: 'esc-2', proximo: '2026-12-20T08:00:00.000Z' }], semanal, H('2026-12-21T10:30:00Z'))
assert.equal(r.estado, 'vencido')
assert.match(r.texto, /^Vencido: 1 escuela no se respaldó en su horario; el más atrasado tocaba el 20 dic 2026, 2:00.*\(hora del centro\)\.$/)
assert.equal(resumenRespaldos([], [], { programadas: 0, proximo: null }, viernes).estado, 'sin-programar')
assert.equal(resumenRespaldos([], [], semanal, viernes).estado, 'sin-registro')
assert.equal(resumenRespaldos([{ ...filaReal('esc-1'), respaldo: { at: '2026-12-13T08:15:57.956Z', estado: 'fallo', motivo: 'timeout' } }], [], semanal, viernes).estado, 'fallo')
ok('el caso real (semanal, último hace 134 h, nadie atrasado) es «al día» con el próximo horario; vencido, fallo, sin programar y sin registro se distinguen')

// ───────────── 2. Flujo completo con la API y Postgres en memoria ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-12T22:00:00Z') // sábado 12, 16:00 hora del centro
const CRON = 'cron-secreto-inventado-m76-0123456789'
const variables: Record<string, string | undefined> = { EDUGRID_DEMO_ESCRITURA: 'si', CRON_SECRET: CRON }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(reloj), copiaExterna: copiaExternaDe({}) }
const pedir = async (ruta: string, o: { token?: string; cuerpo?: unknown; e?: Entorno } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  const req = new Request(`https://edugrid.test/api/${ruta}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) })
  const res = ruta === 'salud' ? await manejarSalud(req, o.e ?? entorno) : await manejarCuenta(req, o.e ?? entorno)
  return { status: res.status, body: (await res.json()) as Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any
}
const salud = async () => {
  const s = await pedir('salud')
  assert.equal(s.status, 200, JSON.stringify(s.body))
  return s.body
}
const cron = async (e?: Entorno) => {
  const c = await pedir('cuenta/respaldo-automatico', { token: CRON, cuerpo: {}, e })
  assert.equal(c.status, 200, JSON.stringify(c.body))
  return c.body
}
const panel = async () =>
  estadoActivacion({ variables: { ...variables, VERCEL_ENV: 'production' }, copia: copiaExternaDe({}), filas: await leerMonitoreo(ejecutor), atrasados: await respaldosAtrasados(ejecutor, new Date(reloj)), programacion: await programacionRespaldos(ejecutor), ahora: new Date(reloj) })
const piezaPanel = async () => (await panel()).piezas.find((p) => p.id === 'respaldos')!
const bitacora = async () => {
  const [f] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select accion, admin, school_id, detalle from "bitacora_plataforma" where accion like 'respaldo-automatico-%' order by at, id` }])
  return (f ?? []) as { accion: string; admin: string; school_id: string | null; detalle: string }[]
}

const reg = await pedir('cuenta/registro', {
  cuerpo: { aceptaTerminos: true, escuela: { nombre: 'Colegio Respaldo M76 DEMO', niveles: ['primaria'], correoContacto: 'contacto@m76.example.com' }, admin: { nombre: 'Dirección M76', correo: 'dir@m76.example.com', contrasena: 'Respaldo-2026-ok' } },
})
assert.equal(reg.status, 201, JSON.stringify(reg.body))
const A = reg.body as unknown as SesionPublica
const PROHIBIDOS = [CRON, A.escuela.id, 'm76.example.com', 'Dirección M76', 'SECRETO']
const sinPrivados = (x: unknown, que: string) => {
  const j = JSON.stringify(x)
  for (const p of PROHIBIDOS) assert.ok(!j.includes(p), `${que}: salió «${p}»`)
}

// Sin programación: no hay nada que esperar (ni alerta).
let s = await salud()
assert.equal(s.monitoreo.respaldos.estado, 'sin-programar')
assert.equal(s.alertasCriticas, 0)
// El cron sin el secreto: 401 (así se ve un CRON_SECRET distinto).
assert.equal((await pedir('cuenta/respaldo-automatico', { token: 'otro-valor', cuerpo: {} })).status, 401)
// La escuela enciende el respaldo semanal, domingo 02:00 hora del centro (= 08:00 UTC).
assert.equal((await pedir('cuenta/respaldo-programacion', { token: A.token, cuerpo: { activo: true, frecuencia: 'semanal', hora: 2, dia: 0 } })).status, 200)
s = await salud()
assert.deepEqual([s.monitoreo.respaldos.estado, s.monitoreo.respaldos.programadas, s.monitoreo.respaldos.proximo], ['sin-registro', 1, '2026-12-13T08:00:00.000Z'])
assert.equal((await piezaPanel()).estado, 'en-espera')
ok('sin programación: «sin-programar» sin alertas; al encender el semanal: «sin-registro» con el próximo domingo 08:00 UTC; el cron con otro secreto da 401')

// ── Estado 1: respaldo exitoso ──
reloj = Date.parse('2026-12-13T08:15:57Z')
let c = await cron()
assert.equal(c.escuelas, 1)
assert.equal(c.respaldo.estado, 'al-dia')
s = await salud()
assert.equal(s.monitoreo.respaldos.estado, 'al-dia')
assert.equal(s.monitoreo.respaldos.proximo, '2026-12-20T08:00:00.000Z')
assert.equal(s.alertasCriticas, 0)
// Cinco días después (la hora de la corrida fallida de «Salud de producción»): igual que producción.
reloj = Date.parse('2026-12-18T22:31:00Z')
c = await cron()
assert.equal(c.escuelas, 0, 'no le toca a nadie: lo mismo que respondió producción')
s = await salud()
assert.deepEqual([s.monitoreo.respaldos.estado, s.monitoreo.respaldos.horasDesdeUltimo, s.monitoreo.respaldos.atrasados, s.alertasCriticas], ['al-dia', 134, 0, 0])
let p = await piezaPanel()
assert.equal(p.estado, 'listo', p.resumen)
assert.equal(s.activacion.estados.respaldos, 'listo')
guardar('exitoso', await panel())
ok('respaldo exitoso: cron 1 escuela; 134 h después el cron responde 0 escuelas (como producción) y salud/panel dicen «al día» / «listo» sin alertas')

// ── Estado 2: respaldo fallido ──
reloj = Date.parse('2026-12-20T08:10:00Z')
const rota: Entorno = { ...entorno, ejecutor: () => ({ ...ejecutor, transaccion: (qs) => (qs.some((q) => /from "adjuntos"/.test(q.text)) ? Promise.reject(new Error('timeout de la base al leer dir@m76.example.com')) : ejecutor.transaccion(qs)) }) }
c = await cron(rota)
assert.deepEqual((c.resultados as { estado: string }[]).map((x) => x.estado), ['fallo'])
assert.equal(c.respaldo.estado, 'fallo')
assert.equal(c.respaldo.anotado, true)
s = await salud()
assert.equal(s.monitoreo.respaldos.estado, 'fallo')
assert.match(s.monitoreo.respaldos.texto, /^Falló el último respaldo automático de 1 escuela\./)
assert.ok(s.alertasCriticas >= 1)
p = await piezaPanel()
assert.equal(p.estado, 'revisar')
assert.match(p.resumen, /Falló/)
assert.match(p.falta!, /EDUGRID_TOKEN_SALUD/)
guardar('fallido', await panel())
sinPrivados(s, '/api/salud sin token')
ok('respaldo fallido: salud «fallo» con alerta crítica, panel «revisar» con el paso, sin escuela ni datos personales en salud sin token')

// El siguiente cron lo reintenta (la hora no avanzó) y vuelve a «al día».
reloj = Date.parse('2026-12-20T09:10:00Z')
c = await cron()
assert.equal(c.escuelas, 1)
assert.equal((await salud()).monitoreo.respaldos.estado, 'al-dia')
ok('tras el fallo, la siguiente corrida lo reintenta y vuelve a «al día»')

// ── Estado 3: respaldo vencido (el cron deja de correr) ──
// Tocaba el domingo 27 a las 08:00 UTC; nadie llama al cron. El lunes 28 a las 11:00 UTC ya son 27 h.
reloj = Date.parse('2026-12-28T11:00:00Z')
s = await salud()
assert.equal(s.monitoreo.respaldos.estado, 'vencido')
assert.match(s.monitoreo.respaldos.texto, /^Vencido: 1 escuela no se respaldó en su horario; el más atrasado tocaba el 27 dic 2026, 2:00/)
assert.ok(s.alertasCriticas >= 1)
assert.equal(s.monitoreo.respaldos.atrasados, 1)
p = await piezaPanel()
assert.equal(p.estado, 'revisar')
assert.match(p.resumen, /^Vencido/)
assert.match(p.falta!, /401 = CRON_SECRET distinto/)
assert.ok(p.datos.some((d) => d.etiqueta === 'Respaldo pendiente desde' && /27 dic 2026/.test(d.valor)))
guardar('vencido', await panel())
sinPrivados(s, '/api/salud sin token')
ok('respaldo vencido: sin cron, /api/salud dice «vencido» con alerta crítica y el panel «revisar» con el paso')

// ── Bitácora: cada cambio, una vez, sin datos personales ni secretos ──
const b = await bitacora()
assert.deepEqual(
  b.map((x) => x.accion),
  ['respaldo-automatico-sin-registro', 'respaldo-automatico-al-dia', 'respaldo-automatico-fallo', 'respaldo-automatico-al-dia', 'respaldo-automatico-vencido'],
)
assert.ok(b.every((x) => x.admin === 'sistema:respaldos' && x.school_id === null))
assert.match(b.at(-1)!.detalle, /^\[Vencido\] Vencido: 1 escuela/)
assert.match(b[2]!.detalle, /^\[Falló\] Falló el último respaldo automático de 1 escuela/)
sinPrivados(b, 'bitácora')
assert.ok(b.every((x) => !/timeout/.test(x.detalle)), 'la bitácora no lleva el motivo técnico')
// Consultar otra vez sin cambios no escribe nada.
await salud()
assert.equal((await bitacora()).length, b.length)
ok('bitácora: sin registro → al día → falló → al día → vencido (este último lo anotó /api/salud sin cron); sin repetir, sin escuela, motivo, correos ni secretos')

log(`Mensaje 76: ${pasos} grupos de comprobaciones OK`)
