/**
 * Mensaje 74 — panel de activación de la operación. Postgres en memoria (PGlite); corre dentro de `npm run prueba:api`.
 *   1. Estados simulados de cada pieza (correo, copia externa, push, respaldos, base de pruebas): listo, pendiente,
 *      en espera y revisar, con el paso exacto que falta y la liga a su guía (que existe en docs/activacion/).
 *   2. El estado real de hoy (16 dic 2026): correo listo; R2, push, cron y base de pruebas pendientes → 1 de 5.
 *   3. Ningún valor de variable en la respuesta: llaves, secretos, cadena de conexión, endpoint de Neon, bucket ni correos.
 *   4. /api/salud trae «activacion» (solo estados).
 *   5. GET /api/cuenta/plataforma-activacion: solo administración de la plataforma con segundo factor.
 *   6. Bitácora: solo cambios de estado (la segunda consulta no escribe), sin datos personales ni secretos; el cron también anota.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import webpush from 'web-push'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarSalud, type Entorno } from '../api/_lib/http'
import { activacionParaSalud, detalleBitacora, estadoActivacion, type EntradaActivacion } from '../api/_lib/activacion'
import { copiaExternaDe, type CopiaExterna } from '../api/_lib/copiaExterna'
import type { FilaMonitoreo } from '../api/_lib/monitoreo'
import { codigoActual } from '../api/_lib/plataforma'
import { enContexto } from '../api/_lib/servicio'
import { GUIA_ACTIVACION, ORDEN_ACTIVACION, type ActivacionSalud, type EstadoActivacion, type IdActivacion, type ResumenActivacion } from '../src/lib/activacion'
import type { Database } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import type { AltaSegundoFactor, EntradaBitacora, PaseSegundoFactor } from '../src/lib/plataforma'

const log = console.log
console.warn = () => undefined
console.error = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M74 ${++pasos}. ${m}`)

// ───────────── Valores inventados para la prueba (nunca deben salir en ninguna respuesta) ─────────────
const vapid = webpush.generateVAPIDKeys()
const S = {
  RESEND_API_KEY: 're_llave_inventada_M74_9f8e7d6c5b4a',
  EDUGRID_S3_ENDPOINT: 'https://cuentainventadam74.r2.cloudflarestorage.com',
  EDUGRID_S3_BUCKET: 'bucket-privado-m74',
  EDUGRID_S3_ACCESS_KEY_ID: 'AKIDINVENTADAM74XYZ',
  EDUGRID_S3_SECRET_ACCESS_KEY: 'secreto-s3-inventado-m74-abcdefghijklmnop',
  EDUGRID_S3_CLAVE_CIFRADO: 'clave-de-cifrado-inventada-m74-0123456789abcdef',
  VITE_VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: 'mailto:soporte.m74@example.com',
  CRON_SECRET: 'cron-secreto-inventado-m74-0123456789',
  DATABASE_URL: 'postgresql://usuario_m74:ContrasenaM74@ep-produccion-m74-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
  EDUGRID_BASE_PRODUCCION: 'ep-produccion-m74-123456',
}
const PROHIBIDOS = [S.RESEND_API_KEY, S.EDUGRID_S3_ENDPOINT, 'cuentainventadam74', S.EDUGRID_S3_BUCKET, S.EDUGRID_S3_ACCESS_KEY_ID, S.EDUGRID_S3_SECRET_ACCESS_KEY, S.EDUGRID_S3_CLAVE_CIFRADO, vapid.publicKey, vapid.privateKey, vapid.publicKey.slice(0, 16), vapid.privateKey.slice(0, 12), 'soporte.m74', S.CRON_SECRET, 'ContrasenaM74', 'usuario_m74', 'ep-produccion-m74', 'postgresql://']
const sinSecretos = (x: unknown, que: string) => {
  const j = JSON.stringify(x)
  for (const p of PROHIBIDOS) assert.ok(!j.includes(p), `${que}: salió «${p.slice(0, 12)}…»`)
}

const AHORA = new Date('2026-12-16T21:00:00Z')
const horasAntes = (h: number) => new Date(AHORA.getTime() - h * 3_600_000).toISOString()
const fila = (escuela: string, r: Partial<NonNullable<FilaMonitoreo['respaldo']>> | null): FilaMonitoreo => ({ escuela, respaldo: r ? { at: horasAntes(3), estado: 'automatico' as never, ...r } : null, datos: null })
const estados = (r: ResumenActivacion) => Object.fromEntries(r.piezas.map((p) => [p.id, p.estado])) as Record<IdActivacion, EstadoActivacion>
const piezaDe = (r: ResumenActivacion, id: IdActivacion) => r.piezas.find((p) => p.id === id)!
const calcular = (variables: Record<string, string>, o: Partial<EntradaActivacion> = {}) =>
  estadoActivacion({ variables, copia: o.copia ?? copiaExternaDe(variables), filas: o.filas ?? [], atrasados: o.atrasados ?? [], programacion: o.programacion ?? { programadas: 1, proximo: new Date(AHORA.getTime() + 11 * 3_600_000).toISOString() }, ahora: AHORA, ...(o.pushInyectado ? { pushInyectado: true } : {}) })

// ───────────── 1. El estado real de hoy ─────────────
const HOY = { VERCEL_ENV: 'production', RESEND_API_KEY: S.RESEND_API_KEY, EDUGRID_CORREO_REMITENTE: 'EDUGRID <no-responder@edugrid.mx>', DATABASE_URL: S.DATABASE_URL }
let r = calcular(HOY, { filas: [fila('esc-a', { at: horasAntes(240) })] })
assert.deepEqual(estados(r), { correo: 'listo', 'copia-externa': 'pendiente', push: 'pendiente', respaldos: 'pendiente', 'base-pruebas': 'pendiente' })
assert.deepEqual([r.listos, r.total, r.entorno], [1, 5, 'production'])
assert.deepEqual(r.piezas.map((p) => p.id), ORDEN_ACTIVACION)
assert.equal(piezaDe(r, 'correo').falta, null)
assert.match(piezaDe(r, 'correo').resumen, /edugrid\.mx.*verificado en Resend el 15 de diciembre/)
assert.match(piezaDe(r, 'copia-externa').falta!, /Activate R2.*alerta de facturación de 1 dólar solo avisa.*edugrid-respaldos.*Object Read & Write.*EDUGRID_S3_CLAVE_CIFRADO.*Redeploy/)
assert.match(piezaDe(r, 'push').falta!, /npx web-push generate-vapid-keys.*VITE_VAPID_PUBLIC_KEY.*VAPID_PRIVATE_KEY.*VAPID_SUBJECT.*Redeploy/)
assert.match(piezaDe(r, 'respaldos').falta!, /openssl rand -hex 32.*CRON_SECRET.*EDUGRID_CRON_SECRET con el MISMO valor/)
assert.match(piezaDe(r, 'base-pruebas').falta!, /«-pooler».*Schema only.*solo en Preview.*EDUGRID_BASE_PRODUCCION.*Production, Preview y Development/)
for (const p of r.piezas) {
  assert.equal(p.guia, GUIA_ACTIVACION[p.id])
  assert.ok(existsSync(p.guia), `falta la guía ${p.guia}`)
  assert.equal(p.guiaUrl, `https://github.com/deocko/edugrid/blob/main/${p.guia}`)
  if (p.estado !== 'listo') assert.ok(p.falta && p.falta.split(' → ').length >= 2, `${p.id}: el paso que falta debe venir por pantallas`)
}
sinSecretos(r, 'estado de hoy')
// Para las capturas (scripts/e2e-mensaje-74.mjs): M74_ESCENARIOS=<carpeta> guarda los escenarios calculados aquí.
const escenarios = (process.env.M74_ESCENARIOS ?? '').trim()
const guardarEscenario = (nombre: string, x: ResumenActivacion) => {
  if (!escenarios) return
  mkdirSync(escenarios, { recursive: true })
  writeFileSync(`${escenarios}/${nombre}.json`, JSON.stringify({ ...x, anotadas: 0 }))
}
guardarEscenario('hoy', r)
ok('estado de hoy: correo listo; R2, push, cron y base de pruebas pendientes (1 de 5), cada uno con su paso por pantallas y su guía existente')

// ───────────── 2. Todo listo ─────────────
const TODO = { ...HOY, ...S, EDUGRID_S3_REGION: 'auto' }
const copiaLista = copiaExternaDe(TODO)
assert.ok(copiaLista.configurada && copiaLista.cifrada)
r = calcular(TODO, { filas: [fila('esc-a', { at: horasAntes(5), externaOkAt: horasAntes(5), externa: { estado: 'ok' } as never }), fila('esc-b', { at: horasAntes(6), externaOkAt: horasAntes(6) })] })
assert.deepEqual(estados(r), { correo: 'listo', 'copia-externa': 'listo', push: 'listo', respaldos: 'listo', 'base-pruebas': 'listo' })
assert.equal(r.listos, 5)
assert.ok(r.piezas.every((p) => p.falta === null))
assert.match(piezaDe(r, 'copia-externa').resumen, /hace 5 h/)
assert.ok(piezaDe(r, 'copia-externa').datos.some((d) => /AES-256-GCM/.test(d.valor)))
sinSecretos(r, 'todo listo')
guardarEscenario('todo-listo', r)
ok('todo configurado y funcionando: 5 de 5 listos, sin pasos pendientes ni valores en la respuesta')

// ───────────── 3. Estados intermedios simulados ─────────────
// Correo
assert.equal(piezaDe(calcular({ VERCEL_ENV: 'production' }), 'correo').estado, 'pendiente')
const correoMal = piezaDe(calcular({ RESEND_API_KEY: S.RESEND_API_KEY, EDUGRID_CORREO_REMITENTE: 'no es correo' }), 'correo')
assert.deepEqual([correoMal.estado, /EDUGRID_CORREO_REMITENTE/.test(correoMal.falta!)], ['revisar', true])
// Copia externa: a medias, clave corta, configurada sin copias (en espera), fallo, vencida, sin cifrado
let c = piezaDe(calcular({ EDUGRID_S3_ENDPOINT: S.EDUGRID_S3_ENDPOINT, EDUGRID_S3_BUCKET: S.EDUGRID_S3_BUCKET }), 'copia-externa')
assert.equal(c.estado, 'revisar')
assert.match(c.falta!, /agrega EDUGRID_S3_ACCESS_KEY_ID, EDUGRID_S3_SECRET_ACCESS_KEY, EDUGRID_S3_CLAVE_CIFRADO/)
sinSecretos(c, 'copia a medias')
c = piezaDe(calcular({ ...TODO, EDUGRID_S3_CLAVE_CIFRADO: 'corta' }), 'copia-externa')
assert.ok(c.estado === 'revisar' && /32 caracteres/.test(c.resumen))
c = piezaDe(calcular(TODO), 'copia-externa')
assert.ok(c.estado === 'en-espera' && /Run workflow/.test(c.falta!))
c = piezaDe(calcular(TODO, { filas: [fila('esc-a', { externaOkAt: horasAntes(30), externa: { estado: 'fallo', motivo: 'Access Denied' } as never })] }), 'copia-externa')
assert.ok(c.estado === 'revisar' && /falló/.test(c.resumen))
c = piezaDe(calcular(TODO, { filas: [fila('esc-a', { externaOkAt: horasAntes(60) }), fila('esc-b', { externaOkAt: horasAntes(2) })] }), 'copia-externa')
assert.ok(c.estado === 'revisar' && /60 horas sin copia buena/.test(c.resumen))
const sinCifrar = { ...TODO } as Record<string, string>
delete sinCifrar.EDUGRID_S3_CLAVE_CIFRADO
c = piezaDe(calcular(sinCifrar, { filas: [fila('esc-a', { externaOkAt: horasAntes(2) })] }), 'copia-externa')
assert.ok(c.estado === 'revisar' && /no van cifradas/.test(c.resumen))
// Push: a medias, pareja inválida, inyectado (pruebas)
let p = piezaDe(calcular({ VITE_VAPID_PUBLIC_KEY: vapid.publicKey }), 'push')
assert.ok(p.estado === 'revisar' && /faltan VAPID_PRIVATE_KEY, VAPID_SUBJECT/.test(p.resumen))
p = piezaDe(calcular({ ...TODO, VAPID_PRIVATE_KEY: webpush.generateVAPIDKeys().privateKey }), 'push')
assert.ok(p.estado === 'revisar' && /VAPID_PRIVATE_KEY/.test(p.resumen))
assert.ok(p.datos.some((d) => d.etiqueta === 'VAPID_PRIVATE_KEY' && /pareja/.test(d.valor)))
sinSecretos(p, 'push inválido')
assert.equal(piezaDe(calcular({}, { pushInyectado: true }), 'push').estado, 'listo')
// Respaldos: sin respaldos (en espera), atrasados, fallidos, viejo, y fuera de producción sin CRON_SECRET
let b = piezaDe(calcular({ ...HOY, CRON_SECRET: S.CRON_SECRET }), 'respaldos')
assert.equal(b.estado, 'en-espera')
b = piezaDe(calcular({ ...HOY, CRON_SECRET: S.CRON_SECRET }, { filas: [fila('esc-a', {})], atrasados: [{ escuela: 'esc-b', proximo: horasAntes(30) }] }), 'respaldos')
assert.ok(b.estado === 'revisar' && /Vencido: 1 escuela no se respaldó en su horario/.test(b.resumen), b.resumen)
b = piezaDe(calcular({ ...HOY, CRON_SECRET: S.CRON_SECRET }, { filas: [fila('esc-a', { estado: 'fallo', motivo: 'x' })] }), 'respaldos')
assert.ok(b.estado === 'revisar' && /Falló el último respaldo automático de 1 escuela/.test(b.resumen), b.resumen)
// Mensaje 76: un respaldo viejo NO es falla si ninguna escuela se pasó de su horario (respaldo semanal).
b = piezaDe(calcular({ ...HOY, CRON_SECRET: S.CRON_SECRET }, { filas: [fila('esc-a', { at: horasAntes(50) })] }), 'respaldos')
assert.ok(b.estado === 'listo' && /hace 2 días.*El próximo toca/.test(b.resumen), b.resumen)
assert.equal(piezaDe(calcular({ VERCEL_ENV: 'preview' }, { filas: [fila('esc-a', {})] }), 'respaldos').estado, 'listo', 'fuera de producción el cron no exige CRON_SECRET')
// Base de pruebas: producción que no coincide, vista previa separada, sin DATABASE_URL
let d = piezaDe(calcular({ ...HOY, EDUGRID_BASE_PRODUCCION: 'ep-otra-base-999' }), 'base-pruebas')
assert.ok(d.estado === 'revisar' && /distinta/.test(d.resumen))
d = piezaDe(calcular({ VERCEL_ENV: 'preview', DATABASE_URL: 'postgresql://u:p@ep-pruebas-m74-1-pooler.us-east-2.aws.neon.tech/neondb', EDUGRID_BASE_PRODUCCION: S.EDUGRID_BASE_PRODUCCION }), 'base-pruebas')
assert.equal(d.estado, 'listo')
// Mensaje 60: vista previa detenida por la guarda (con la base de producción o sin poder comprobarlo).
for (const marca of [S.EDUGRID_BASE_PRODUCCION, '']) {
  d = piezaDe(calcular({ VERCEL_ENV: 'preview', DATABASE_URL: S.DATABASE_URL, EDUGRID_BASE_PRODUCCION: marca }), 'base-pruebas')
  assert.ok(d.estado === 'revisar' && /se detuvo para no tocar datos reales/.test(d.resumen) && d.falta, JSON.stringify(d))
  assert.ok(!JSON.stringify(d).includes('ep-produccion-m74'), 'el panel nunca muestra el host')
}
d = piezaDe(calcular({}), 'base-pruebas')
assert.ok(d.estado === 'pendiente' && /no tiene una DATABASE_URL/.test(d.resumen))
guardarEscenario(
  'a-medias',
  calcular({ ...TODO, VAPID_SUBJECT: '', VAPID_PRIVATE_KEY: '', CRON_SECRET: S.CRON_SECRET, EDUGRID_BASE_PRODUCCION: '' }, { filas: [fila('esc-a', { at: horasAntes(4) })] }),
)
const salud = activacionParaSalud(calcular(HOY))
assert.deepEqual(Object.keys(salud).sort(), ['estados', 'listos', 'total'])
ok('estados simulados: correo (pendiente/revisar), copia externa (a medias, clave corta, en espera, fallo, 48 h, sin cifrar), push (a medias, pareja inválida), respaldos (en espera, atrasados, fallo, viejo pero dentro de su horario), base (no coincide, separada, sin base)')

// ───────────── 4. /api/salud y el panel (con segundo factor) ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const ADMIN_PLAT = 'soporte.m74@example.com'
const BASE_VARS = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_ADMINS_PLATAFORMA: ADMIN_PLAT, EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m74-inventada-0123456789' }
const sinCopia: CopiaExterna = copiaExternaDe({})
const ent = (variables: Record<string, string>): Entorno => ({ ejecutor: () => ejecutor, semilla: () => semilla, variables: { ...BASE_VARS, ...variables }, copiaExterna: sinCopia })
type Cuerpo = Record<string, unknown> & { error?: string }
const pedir = async (fn: (req: Request, e: Entorno) => Promise<Response>, ruta: string, e: Entorno, o: { cuerpo?: unknown; token?: string; pase?: string } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  const res = await fn(new Request(`https://edugrid.test/api/${ruta}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) }), e)
  return { status: res.status, body: (await res.json()) as Cuerpo }
}
const sinPush = ent({ RESEND_API_KEY: S.RESEND_API_KEY })
const conPush = ent({ RESEND_API_KEY: S.RESEND_API_KEY, VITE_VAPID_PUBLIC_KEY: S.VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: S.VAPID_PRIVATE_KEY, VAPID_SUBJECT: S.VAPID_SUBJECT })
const s = (await pedir(manejarSalud, 'salud', sinPush)).body as Cuerpo & { activacion: ActivacionSalud }
assert.equal(s.ok, true)
assert.deepEqual(s.activacion, { listos: 1, total: 5, estados: { correo: 'listo', 'copia-externa': 'pendiente', push: 'pendiente', respaldos: 'en-espera', 'base-pruebas': 'pendiente' } }, JSON.stringify(s.activacion))
sinSecretos(s, '/api/salud')
ok('/api/salud: «activacion» con listos/total y el estado de cada pieza, nada más')

const cuenta = (accion: string, e: Entorno, cuerpo?: unknown, token?: string, pase?: string) => pedir(manejarCuenta, `cuenta/${accion}`, e, { cuerpo, token, pase })
const registrar = async (nombre: string, correo: string) => {
  const x = await cuenta('registro', sinPush, { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Activa-2026-ok' } })
  assert.equal(x.status, 201, JSON.stringify(x.body))
  return x.body as unknown as SesionPublica
}
const esc = await registrar('Colegio Activación M74 DEMO', 'dir@m74.example.com')
const plat = await registrar('Oficina EDUGRID M74 DEMO', ADMIN_PLAT)
assert.equal((await cuenta('plataforma-activacion', sinPush)).status, 401)
assert.equal((await cuenta('plataforma-activacion', sinPush, undefined, esc.token)).status, 403, 'una escuela no ve el panel')
const sinPase = await cuenta('plataforma-activacion', sinPush, undefined, plat.token)
assert.deepEqual([sinPase.status, sinPase.body.segundoFactor], [403, 'requerido'])
const alta = (await cuenta('plataforma-2fa-alta', sinPush, {}, plat.token)).body as unknown as AltaSegundoFactor
const pase = ((await cuenta('plataforma-2fa-activar', sinPush, { codigo: codigoActual(alta.secreto, new Date()) }, plat.token)).body as unknown as PaseSegundoFactor).pase
assert.ok(pase)
let panel = await cuenta('plataforma-activacion', sinPush, undefined, plat.token, pase)
assert.equal(panel.status, 200, JSON.stringify(panel.body))
let resumen = panel.body as unknown as ResumenActivacion & { anotadas: number }
assert.deepEqual([resumen.listos, resumen.total, resumen.anotadas], [1, 5, 4], 'la primera vez anota solo las 4 que no están listas')
assert.equal(piezaDe(resumen, 'push').estado, 'pendiente')
sinSecretos(resumen, 'panel')
ok('panel: 401 sin sesión, 403 para una escuela y sin segundo factor; con pase, 200 con las 5 piezas y sin valores')

// ───────────── 5. Bitácora: solo cambios ─────────────
panel = await cuenta('plataforma-activacion', sinPush, undefined, plat.token, pase)
assert.equal((panel.body as unknown as { anotadas: number }).anotadas, 0, 'sin cambios no se escribe nada')
panel = await cuenta('plataforma-activacion', conPush, undefined, plat.token, pase)
resumen = panel.body as unknown as ResumenActivacion & { anotadas: number }
assert.deepEqual([piezaDe(resumen, 'push').estado, resumen.anotadas], ['listo', 1], 'push pasó a listo: una entrada')
// El cron también revisa: vuelve a «pendiente» (quitaron las llaves) y lo anota.
const cron = await cuenta('respaldo-automatico', sinPush, {})
assert.equal(cron.status, 200, JSON.stringify(cron.body))
assert.equal((cron.body as { activacionAnotadas: number }).activacionAnotadas, 1)
assert.equal((cron.body as { activacion: ActivacionSalud }).activacion.estados.push, 'pendiente')
assert.equal(((await cuenta('respaldo-automatico', sinPush, {})).body as { activacionAnotadas: number }).activacionAnotadas, 0)
const bit = ((await cuenta('plataforma-bitacora', sinPush, undefined, plat.token, pase)).body as unknown as { entradas: EntradaBitacora[] }).entradas.filter((x) => x.accion.startsWith('activacion-'))
assert.deepEqual(bit.map((x) => x.accion).sort(), ['activacion-base-pruebas', 'activacion-copia-externa', 'activacion-push', 'activacion-push', 'activacion-push', 'activacion-respaldos'])
const push = bit.filter((x) => x.accion === 'activacion-push').map((x) => x.detalle!.split(' ')[0])
assert.deepEqual(push, ['[Pendiente]', '[Listo]', '[Pendiente]'], 'más nueva primero')
for (const x of bit) {
  assert.equal(x.admin, 'sistema:activacion')
  assert.equal(x.escuela, null)
  assert.ok(!/@|\[correo\]|\[token\]/.test(x.detalle ?? ''), x.detalle ?? '')
}
const [filas] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select detalle from "bitacora_plataforma" where accion like 'activacion-%'` }])
sinSecretos(filas, 'bitácora')
assert.equal(detalleBitacora(piezaDe(calcular(HOY), 'push')).split(' ')[0], '[Pendiente]')
ok('bitácora: la primera vez las 4 no listas, después solo cambios (push → Listo → Pendiente, también desde el cron); sin correos, escuelas ni secretos')

log(`Mensaje 74: ${pasos} grupos de comprobaciones OK`)
