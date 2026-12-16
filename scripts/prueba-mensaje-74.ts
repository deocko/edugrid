/**
 * Mensaje 74 — panel de activación. Estados simulados, sin internet ni llaves reales; Postgres en memoria (PGlite).
 * Corre dentro de `npm run prueba:api`.
 *   1. El estado de HOY (15 de diciembre): correo listo (Resend verificado), respaldos al día, R2 sin activar, push sin
 *      llaves y base sin separar → 2 de 5, cada pendiente con su paso exacto, dónde y su guía.
 *   2. Cada servicio en cada estado (listo / pendiente / verificar / error) con el paso que corresponde.
 *   3. Ninguna salida lleva valores de llaves, secretos, contraseñas de la base ni datos personales.
 *   4. API: /plataforma → Activación solo con administración de la plataforma y segundo factor; queda en la bitácora.
 *   5. Alertas en la bitácora: una entrada por cambio de estado (no en cada consulta), también desde /api/salud y el cron.
 *   6. /api/salud trae el resumen «activacion» sin secretos.
 *   7. Las guías que enlaza el panel existen y tienen la sección (ancla) que se cita.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import webpush from 'web-push'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarSalud, type Entorno } from '../api/_lib/http'
import { calcularActivacion, CORREO_VERIFICADO, faltantesS3, VARIABLES_S3, type EntradaActivacion } from '../api/_lib/activacion'
import { copiaExternaDe } from '../api/_lib/copiaExterna'
import { baseParaSalud } from '../api/_lib/base'
import { codigoActual } from '../api/_lib/plataforma'
import type { FilaMonitoreo } from '../api/_lib/monitoreo'
import type { Database } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import type { AltaSegundoFactor, EntradaBitacora, EstadoActivacion, PanelActivacion, PaseSegundoFactor, ServicioActivacion } from '../src/lib/plataforma'

const log = console.log
console.warn = () => undefined
console.error = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M74 ${++pasos}. ${m}`)

// ───────────── Valores inventados que NUNCA deben aparecer en ninguna salida ─────────────
const par = webpush.generateVAPIDKeys()
const SECRETOS = {
  RESEND_API_KEY: 're_inventada_m74_NO_ES_REAL_123456',
  CRON_SECRET: 'cron-secreto-inventado-m74-abcdefghijklmnop',
  DATABASE_URL: 'postgresql://neondb_owner:ContrasenaInventadaM74@ep-prod-m74-111111-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
  EDUGRID_S3_ACCESS_KEY_ID: 'AKIDINVENTADAM74XYZ',
  EDUGRID_S3_SECRET_ACCESS_KEY: 'secreto-s3-inventado-m74-0123456789abcdef',
  EDUGRID_S3_CLAVE_CIFRADO: 'clave-cifrado-inventada-m74-0123456789-abcdefghij',
}
const TODAS_S3 = {
  EDUGRID_S3_ENDPOINT: 'https://cuenta-m74.r2.cloudflarestorage.com',
  EDUGRID_S3_BUCKET: 'edugrid-respaldos',
  EDUGRID_S3_ACCESS_KEY_ID: SECRETOS.EDUGRID_S3_ACCESS_KEY_ID,
  EDUGRID_S3_SECRET_ACCESS_KEY: SECRETOS.EDUGRID_S3_SECRET_ACCESS_KEY,
  EDUGRID_S3_CLAVE_CIFRADO: SECRETOS.EDUGRID_S3_CLAVE_CIFRADO,
}
const VAPID = { VITE_VAPID_PUBLIC_KEY: par.publicKey, VAPID_PRIVATE_KEY: par.privateKey, VAPID_SUBJECT: 'mailto:contacto@edugrid.mx' }
const sinSecretos = (x: unknown, donde: string) => {
  const j = JSON.stringify(x)
  for (const s of [...Object.values(SECRETOS), par.privateKey, par.publicKey, 'ContrasenaInventadaM74', 'cuenta-m74', 'neondb_owner'])
    assert.ok(!j.includes(s), `${donde}: apareció un valor secreto (${s.slice(0, 6)}…)`)
}

// ───────────── 1. El estado de hoy ─────────────
const AHORA = new Date('2026-12-15T18:00:00Z')
const horasAntes = (h: number) => new Date(AHORA.getTime() - h * 3_600_000).toISOString()
const respaldoOk = (escuela: string, h = 10, extra: Partial<NonNullable<FilaMonitoreo['respaldo']>> = {}): FilaMonitoreo => ({ escuela, respaldo: { at: horasAntes(h), estado: 'guardado', ...extra } as FilaMonitoreo['respaldo'], datos: null })
const PROD = { VERCEL_ENV: 'production', RESEND_API_KEY: SECRETOS.RESEND_API_KEY, CRON_SECRET: SECRETOS.CRON_SECRET, DATABASE_URL: SECRETOS.DATABASE_URL }
const entrada = (v: Record<string, string>, o: Partial<EntradaActivacion> = {}): EntradaActivacion => ({
  variables: v,
  ahora: AHORA,
  copia: copiaExternaDe(v),
  monitoreo: [respaldoOk('colegio-a'), respaldoOk('colegio-b', 20)],
  atrasados: [],
  fallosCorreo24h: 0,
  base: baseParaSalud(v),
  ...o,
})
const de = (p: PanelActivacion, s: ServicioActivacion) => p.servicios.find((x) => x.servicio === s)!

const hoy = calcularActivacion(entrada(PROD))
assert.deepEqual(hoy.servicios.map((s) => s.servicio), ['correo', 'respaldos', 'copia-externa', 'push', 'base-pruebas'])
assert.deepEqual(hoy.servicios.map((s) => s.estado), ['listo', 'listo', 'pendiente', 'pendiente', 'pendiente'])
assert.deepEqual([hoy.listos, hoy.total, hoy.entorno], [2, 5, 'production'])
// Correo: referencia de verificación, no un paso pendiente.
const c = de(hoy, 'correo')
assert.equal(c.paso, null)
assert.ok(c.detalles.some((d) => d.includes('edugrid.mx verificado en Resend el 2026-12-15')), JSON.stringify(c))
assert.ok(c.detalles.some((d) => d.includes(CORREO_VERIFICADO.remitente)))
// R2: el paso exacto es terminar «Activate R2» y crear el bucket privado.
const r2 = de(hoy, 'copia-externa')
assert.match(r2.paso!, /Activate R2/)
assert.match(r2.paso!, /1 USD/)
assert.match(r2.paso!, /PRIVADO «edugrid-respaldos»/)
assert.equal(r2.donde, 'Cloudflare → R2 Object Storage → Activate R2')
assert.ok(r2.detalles[0]!.includes(VARIABLES_S3.join(', ')))
assert.deepEqual(r2.guia, { archivo: 'docs/RESPALDOS-R2.md', seccion: 'pantalla-por-pantalla' })
// Push: las 3 llaves y el redeploy.
const p = de(hoy, 'push')
assert.match(p.paso!, /npx web-push generate-vapid-keys/)
for (const k of ['VITE_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'Redeploy']) assert.ok(p.paso!.includes(k), k)
assert.deepEqual(p.guia, { archivo: 'docs/PUSH-VAPID.md', seccion: 'pantalla-por-pantalla' })
// Base: rama de Neon «Schema only» y las variables de Vercel.
const b = de(hoy, 'base-pruebas')
assert.match(b.paso!, /Schema only/)
assert.match(b.paso!, /EDUGRID_BASE_PRODUCCION/)
assert.equal(b.donde, 'Neon → proyecto edugrid → Branches → Create branch')
assert.deepEqual(b.guia, { archivo: 'docs/SEPARAR-BASE-PRUEBAS.md', seccion: 'pantalla-por-pantalla' })
sinSecretos(hoy, 'estado de hoy')
ok('estado de hoy: correo y respaldos listos; R2 (Activate R2 + bucket privado), push (3 llaves + Redeploy) y base (rama Schema only) pendientes = 2 de 5')

// ───────────── 2. Cada servicio en cada estado ─────────────
const estado = (s: ServicioActivacion, v: Record<string, string>, o: Partial<EntradaActivacion> = {}) => {
  const panel = calcularActivacion(entrada(v, o))
  sinSecretos(panel, `${s} ${JSON.stringify(Object.keys(v))}`)
  const f = de(panel, s)
  if (f.estado === 'listo') assert.deepEqual([f.paso, f.donde], [null, null], `${s}: listo no debe pedir pasos`)
  else assert.ok(f.paso && f.paso.length > 20, `${s} ${f.estado}: falta el paso exacto`)
  return f
}
const espera = (s: ServicioActivacion, e: EstadoActivacion, v: Record<string, string>, o: Partial<EntradaActivacion> = {}, paso?: RegExp) => {
  const f = estado(s, v, o)
  assert.equal(f.estado, e, `${s}: ${JSON.stringify(f)}`)
  if (paso) assert.match(f.paso ?? '', paso)
  return f
}
const { RESEND_API_KEY: _r, ...sinResend } = PROD
void _r
// Correo
espera('correo', 'error', sinResend, {}, /RESEND_API_KEY/)
espera('correo', 'pendiente', { ...sinResend, VERCEL_ENV: 'preview' }, {}, /RESEND_API_KEY/)
espera('correo', 'error', { ...PROD, EDUGRID_CORREO_REMITENTE: 'no es correo' }, {}, /EDUGRID_CORREO_REMITENTE/)
espera('correo', 'verificar', { ...PROD, EDUGRID_CORREO_REMITENTE: 'EDUGRID <hola@otro-dominio.mx>' }, {}, /otro-dominio\.mx/)
espera('correo', 'listo', { ...PROD, EDUGRID_CORREO_REMITENTE: 'EDUGRID <no-responder@edugrid.mx>' })
espera('correo', 'error', PROD, { fallosCorreo24h: 3 }, /RESEND_/)
// Respaldos
const { CRON_SECRET: _c, ...sinCron } = PROD
void _c
espera('respaldos', 'error', sinCron, {}, /CRON_SECRET/)
espera('respaldos', 'listo', { ...sinCron, VERCEL_ENV: 'preview' })
espera('respaldos', 'error', PROD, { monitoreo: [respaldoOk('colegio-a', 5, { estado: 'fallo', motivo: 'tiempo agotado' })] }, /Registro de errores/)
const atr = espera('respaldos', 'error', PROD, { atrasados: [{ escuela: 'colegio-b', proximo: horasAntes(30) }] }, /Cron Jobs/)
assert.ok(atr.detalles.some((d) => d.startsWith('colegio-b: tocaba')))
espera('respaldos', 'verificar', PROD, { monitoreo: [respaldoOk('colegio-a', 5, { estado: 'en-edugrid', motivo: 'Drive rechazó' })] }, /destino/)
espera('respaldos', 'verificar', PROD, { monitoreo: [] }, /08:00 UTC/)
// Copia externa
const parcial = espera('copia-externa', 'pendiente', { ...PROD, EDUGRID_S3_ENDPOINT: TODAS_S3.EDUGRID_S3_ENDPOINT, EDUGRID_S3_BUCKET: 'edugrid-respaldos' }, {}, /EDUGRID_S3_ACCESS_KEY_ID, EDUGRID_S3_SECRET_ACCESS_KEY, EDUGRID_S3_CLAVE_CIFRADO/)
assert.ok(parcial.detalles[0]!.includes('EDUGRID_S3_ENDPOINT, EDUGRID_S3_BUCKET'))
assert.deepEqual(faltantesS3({ ...TODAS_S3, EDUGRID_S3_BUCKET: ' ' }), ['EDUGRID_S3_BUCKET'])
espera('copia-externa', 'error', { ...PROD, ...TODAS_S3, EDUGRID_S3_CLAVE_CIFRADO: 'corta' }, {}, /openssl rand -base64 48/)
espera('copia-externa', 'verificar', { ...PROD, ...TODAS_S3 }, {}, /Respaldar ahora/)
const listaR2 = espera('copia-externa', 'listo', { ...PROD, ...TODAS_S3 }, { monitoreo: [respaldoOk('colegio-a', 6, { externaOkAt: horasAntes(6), externa: { estado: 'ok' } as never })] })
assert.ok(listaR2.detalles.some((d) => /AES-256-GCM/.test(d)))
espera('copia-externa', 'error', { ...PROD, ...TODAS_S3 }, { monitoreo: [respaldoOk('colegio-a', 6, { externaOkAt: horasAntes(30), externa: { estado: 'fallo', motivo: 'AccessDenied' } as never })] }, /token/)
espera('copia-externa', 'error', { ...PROD, ...TODAS_S3 }, { monitoreo: [respaldoOk('colegio-a', 2, { externaOkAt: horasAntes(60) })] })
const { EDUGRID_S3_CLAVE_CIFRADO: _k, ...s3SinClave } = TODAS_S3
void _k
espera('copia-externa', 'verificar', { ...PROD, ...s3SinClave }, { monitoreo: [respaldoOk('colegio-a', 6, { externaOkAt: horasAntes(6) })] }, /EDUGRID_S3_CLAVE_CIFRADO/)
// Push
espera('push', 'pendiente', { ...PROD, VITE_VAPID_PUBLIC_KEY: par.publicKey }, {}, /VAPID_PRIVATE_KEY, VAPID_SUBJECT/)
espera('push', 'error', { ...PROD, ...VAPID, VAPID_SUBJECT: 'contacto@edugrid.mx' }, {}, /mailto:/)
espera('push', 'error', { ...PROD, ...VAPID, VAPID_PRIVATE_KEY: webpush.generateVAPIDKeys().privateKey }, {}, /pareja/)
espera('push', 'listo', { ...PROD, ...VAPID })
// Base de pruebas
const PROD_EP = 'ep-prod-m74-111111'
espera('base-pruebas', 'verificar', { ...PROD, EDUGRID_BASE_PRODUCCION: PROD_EP }, {}, /separada/)
espera('base-pruebas', 'error', { ...PROD, EDUGRID_BASE_PRODUCCION: 'ep-otra-999999' }, {}, /ep-…/)
espera('base-pruebas', 'listo', { ...PROD, VERCEL_ENV: 'preview', DATABASE_URL: 'postgresql://u:ContrasenaInventadaM74@ep-pruebas-m74-222222.us-east-2.aws.neon.tech/neondb', EDUGRID_BASE_PRODUCCION: PROD_EP })
espera('base-pruebas', 'error', PROD, { base: null }, /DATABASE_URL/)
espera('base-pruebas', 'error', PROD, { base: { entorno: 'preview', separacion: 'bloqueada' } }, /rama de pruebas/)
// Todo listo
const todo = calcularActivacion(entrada({ ...PROD, ...TODAS_S3, ...VAPID, VERCEL_ENV: 'preview', DATABASE_URL: 'postgresql://u:x@ep-pruebas-m74-222222.us-east-2.aws.neon.tech/neondb', EDUGRID_BASE_PRODUCCION: PROD_EP }, { monitoreo: [respaldoOk('colegio-a', 3, { externaOkAt: horasAntes(3) })] }))
assert.deepEqual([todo.listos, todo.total], [5, 5], JSON.stringify(todo.servicios.filter((s) => s.estado !== 'listo')))
ok('cada servicio en cada estado (listo / pendiente / verificar / error) con su paso exacto; listo nunca pide pasos; 5 de 5 cuando todo está activo')
ok('ninguna salida trae llaves de Resend, R2, VAPID, CRON_SECRET, contraseña o usuario de la base ni el endpoint de R2')

// ───────────── 4–6. API, bitácora y /api/salud ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const ADMIN_PLAT = 'soporte.m74@example.com'
// Entorno de servidor real: sin VERCEL_ENV (local), con la base de producción ficticia (PGlite atiende las consultas).
const BASE_VARS = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_ADMINS_PLATAFORMA: ADMIN_PLAT, EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m74-inventada-0123456789', RESEND_API_KEY: SECRETOS.RESEND_API_KEY, DATABASE_URL: SECRETOS.DATABASE_URL, CRON_SECRET: SECRETOS.CRON_SECRET }
const ent = (variables: Record<string, string> = {}): Entorno => ({ ejecutor: () => ejecutor, semilla: () => semilla, variables: { ...BASE_VARS, ...variables } })
type Cuerpo = Record<string, unknown> & { error?: string }
const pedir = async (fn: (req: Request, e: Entorno) => Promise<Response>, ruta: string, o: { cuerpo?: unknown; token?: string; pase?: string; e?: Entorno } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  const r = await fn(new Request(`https://edugrid.test/api/${ruta}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) }), o.e ?? ent())
  return { status: r.status, body: (await r.json()) as Cuerpo }
}
const cuenta = (accion: string, cuerpo?: unknown, token?: string, pase?: string, e?: Entorno) => pedir(manejarCuenta, `cuenta/${accion}`, { cuerpo, token, pase, e })
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta('registro', { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Activa-2026-ok' } })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body as unknown as SesionPublica
}
const esc = await registrar('Colegio Activación M74 DEMO', 'dir@m74.example.com')
const plat = await registrar('Oficina EDUGRID M74 DEMO', ADMIN_PLAT)

// Solo administración de la plataforma, y solo con segundo factor.
assert.equal((await cuenta('plataforma-activacion', undefined, esc.token)).status, 403)
let r = await cuenta('plataforma-activacion', undefined, plat.token)
assert.equal(r.status, 403)
assert.equal(r.body.segundoFactor, 'requerido')
const alta = (await cuenta('plataforma-2fa-alta', {}, plat.token)).body as unknown as AltaSegundoFactor
const pase = ((await cuenta('plataforma-2fa-activar', { codigo: codigoActual(alta.secreto, new Date()) }, plat.token)).body as unknown as PaseSegundoFactor).pase
assert.ok(pase)
assert.equal((await cuenta('plataforma-activacion', undefined, esc.token, pase)).status, 403, 'el pase de otra sesión no sirve')

r = await cuenta('plataforma-activacion', undefined, plat.token, pase)
assert.equal(r.status, 200, JSON.stringify(r.body))
const panel = r.body as unknown as PanelActivacion
assert.equal(panel.total, 5)
assert.deepEqual(panel.servicios.map((s) => [s.servicio, s.estado]), [['correo', 'listo'], ['respaldos', 'verificar'], ['copia-externa', 'pendiente'], ['push', 'pendiente'], ['base-pruebas', 'pendiente']])
sinSecretos(panel, 'respuesta del panel')
ok('API plataforma-activacion: 403 a una escuela, 403 sin segundo factor o con pase ajeno; 200 con los 5 servicios y su paso, sin secretos')

const bitacora = async () => ((await cuenta('plataforma-bitacora', undefined, plat.token, pase)).body as unknown as { entradas: EntradaBitacora[] }).entradas
let bit = await bitacora()
const cambios = () => bit.filter((x) => x.admin === 'sistema:activacion')
// /api/salud ya corrió antes (al registrar no), así que las 5 entradas pueden venir del panel o de salud: exactamente una por servicio.
assert.deepEqual(cambios().map((x) => x.detalle!.match(/^\[([a-z-]+)\]/)![1]).sort(), ['base-pruebas', 'copia-externa', 'correo', 'push', 'respaldos'])
assert.deepEqual(cambios().map((x) => x.accion).sort(), ['activacion-listo', 'activacion-pendiente', 'activacion-pendiente', 'activacion-pendiente', 'activacion-verificar'])
const ver = bit.find((x) => x.accion === 'activacion-ver')!
assert.match(ver.detalle!, /1 de 5 listos \(faltan: respaldos, copia-externa, push, base-pruebas\)/)
assert.equal(ver.admin, ADMIN_PLAT, 'la consulta queda con la cuenta del administrador')
sinSecretos(bit, 'bitácora')
assert.ok(!JSON.stringify(cambios()).includes('m74.example.com'), 'las alertas no llevan correos')

// Volver a consultar no repite alertas; /api/salud tampoco.
await cuenta('plataforma-activacion', undefined, plat.token, pase)
const salud = await pedir(manejarSalud, 'salud')
assert.equal(salud.status, 200)
bit = await bitacora()
assert.equal(cambios().length, 5, 'sin cambios no hay alertas nuevas')
assert.equal(bit.filter((x) => x.accion === 'activacion-ver').length, 2)
ok('bitácora: una alerta «activacion-<estado>» por servicio, autor sistema:activacion, sin secretos ni correos; consultar de nuevo no la repite; la consulta del admin queda como activacion-ver')

// /api/salud: el resumen, sin secretos.
const act = salud.body.activacion as { listos: number; total: number; servicios: Record<string, string> }
assert.deepEqual(act, { listos: 1, total: 5, servicios: { correo: 'listo', respaldos: 'verificar', 'copia-externa': 'pendiente', push: 'pendiente', 'base-pruebas': 'pendiente' } })
sinSecretos(salud.body, '/api/salud')
ok('/api/salud trae «activacion» (listos, total y estado por servicio) sin ningún secreto')

// Se activa el push: /api/salud lo detecta y deja UNA alerta nueva, solo para push.
const conPush = ent(VAPID)
const s2 = await pedir(manejarSalud, 'salud', { e: conPush })
assert.equal((s2.body.activacion as { servicios: Record<string, string> }).servicios.push, 'listo')
await pedir(manejarSalud, 'salud', { e: conPush })
bit = await bitacora()
const nuevas = cambios().slice(0, cambios().length - 5)
assert.equal(nuevas.length, 1, JSON.stringify(nuevas))
assert.equal(nuevas[0]!.accion, 'activacion-listo')
assert.match(nuevas[0]!.detalle!, /^\[push\] listo:/)
// Se cae el correo (sin llave en producción): alerta de error desde el cron diario.
const sinCorreo = ent({ ...VAPID, RESEND_API_KEY: '', VERCEL_ENV: 'production' })
const cron = await pedir(manejarCuenta, 'cuenta/respaldo-automatico', { cuerpo: {}, token: SECRETOS.CRON_SECRET, e: sinCorreo })
assert.equal(cron.status, 200, JSON.stringify(cron.body))
bit = await bitacora()
const deCorreo = cambios().filter((x) => /^\[correo\]/.test(x.detalle!))
assert.deepEqual(deCorreo.map((x) => x.accion), ['activacion-error', 'activacion-listo'])
assert.match(deCorreo[0]!.detalle!, /RESEND_API_KEY/)
sinSecretos(bit, 'bitácora después de los cambios')
ok('cambios de estado: push activado (desde /api/salud) y correo caído en producción (desde el cron) dejan una sola alerta cada uno, con el paso que falta')

// ───────────── 7. Las guías y sus secciones existen ─────────────
const ancla = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-')
for (const s of hoy.servicios) {
  const md = readFileSync(s.guia.archivo, 'utf8')
  const anclas = [...md.matchAll(/^#{1,4} (.+)$/gm)].map((m) => ancla(m[1]!))
  assert.ok(anclas.includes(s.guia.seccion), `${s.guia.archivo} no tiene la sección #${s.guia.seccion} (tiene: ${anclas.join(', ')})`)
}
const r2md = readFileSync('docs/RESPALDOS-R2.md', 'utf8')
for (const k of [...VARIABLES_S3, 'Activate R2', 'edugrid-respaldos', 'Object Read & Write']) assert.ok(r2md.includes(k), `RESPALDOS-R2.md no menciona ${k}`)
const correoMd = readFileSync('docs/CORREO-RESEND.md', 'utf8')
assert.ok(correoMd.includes('15 de diciembre de 2026') && correoMd.includes('no-responder@edugrid.mx'), 'la guía de Resend debe quedar como referencia de la verificación')
ok('las guías que enlaza el panel existen con su sección; R2 cubre Activate R2, el bucket privado, el permiso mínimo y las variables; Resend queda como referencia verificada')
