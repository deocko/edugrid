/**
 * Mensaje 69 — notificaciones push listas para activar. Postgres en memoria (PGlite); corre dentro de `npm run prueba:api`.
 *   1. Diagnóstico de las llaves VAPID (sin valores): apagado, incompleto, inválido (forma, pareja, contacto) y activo.
 *   2. /api/salud: «push» y «pushDiagnostico» con la variable que falta; aviso solo si está a medias; ninguna llave en la respuesta.
 *   3. Envío REAL con web-push a un servicio push local (https con certificado propio): firma VAPID (JWT ES256) válida
 *      y el mensaje se descifra con las llaves del «navegador» (RFC 8291, aes128gcm), igual que en un teléfono.
 *   4. Suscripción por perfil (administración, docente, familia, estudiante): registro, estado, renovación y baja.
 *   5. Regla de renovación del navegador (vencida, cambio de llaves, permiso retirado, celular compartido).
 *   6. Envío de prueba desde el panel de la plataforma: entregado, suscripción vencida (borrada), error, sin
 *      dispositivos, sin cuenta, por perfil, push apagado; bitácora sin correo.
 *   7. Sin llaves: la app funciona igual (datos, notificaciones) y el diagnóstico se ve.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import { Agent, createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import webpush from 'web-push'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarPush, manejarSalud, type Entorno } from '../api/_lib/http'
import { diagnosticoPush, pushDe, textoPush, type EnviadorPush } from '../api/_lib/push'
import { codigoActual } from '../api/_lib/plataforma'
import { enContexto } from '../api/_lib/servicio'
import { decidirRenovacion, RENOVAR_ANTES_MS, type EstadoRenovacion } from '../src/lib/pushRenovacion'
import type { AppNotification, Database } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { AltaSegundoFactor, DiagnosticoPush, EntradaBitacora, PaseSegundoFactor, ResultadoPrueba } from '../src/lib/plataforma'

const log = console.log
console.warn = () => undefined
// El registro de errores escribe una línea por cada 4xx/5xx esperado de esta prueba: aquí no hace falta verlas.
console.error = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M69 ${++pasos}. ${m}`)

// Llaves VAPID generadas en cada corrida (nunca hay llaves en el código).
const par = webpush.generateVAPIDKeys()
const otroPar = webpush.generateVAPIDKeys()
const LLAVES = { VITE_VAPID_PUBLIC_KEY: par.publicKey, VAPID_PRIVATE_KEY: par.privateKey, VAPID_SUBJECT: 'mailto:contacto@edugrid.mx' }
const sinValores = (x: unknown) => {
  const j = JSON.stringify(x)
  for (const k of [par.publicKey, par.privateKey, otroPar.privateKey, par.publicKey.slice(0, 20), par.privateKey.slice(0, 12)]) assert.ok(!j.includes(k), 'una llave quedó en la respuesta')
}

// ───────────── 1. Diagnóstico de las llaves ─────────────
const d0 = diagnosticoPush({})
assert.deepEqual([d0.configurado, d0.estado, d0.faltan], [false, 'apagado', ['VITE_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']])
assert.equal(textoPush(d0), 'apagado (faltan VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT)')
assert.ok(d0.pasos.some((p) => /Redeploy/.test(p)))
const d1 = diagnosticoPush({ VITE_VAPID_PUBLIC_KEY: par.publicKey })
assert.deepEqual([d1.estado, d1.faltan], ['incompleto', ['VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']])
const d2 = diagnosticoPush({ VAPID_PRIVATE_KEY: par.privateKey, VAPID_SUBJECT: 'mailto:contacto@edugrid.mx', VAPID_PUBLIC_KEY: par.publicKey })
assert.deepEqual([d2.estado, d2.faltan], ['incompleto', ['VITE_VAPID_PUBLIC_KEY']], 'sin VITE_ la app no muestra el interruptor')
const d3 = diagnosticoPush(LLAVES)
assert.deepEqual([d3.configurado, d3.estado, d3.faltan, d3.invalidas, d3.pasos], [true, 'activo', [], [], []])
assert.equal(textoPush(d3), 'activo')
const invalida = (v: Record<string, string>, variable: string, motivo: RegExp) => {
  const d = diagnosticoPush({ ...LLAVES, ...v })
  assert.equal(d.estado, 'invalido', JSON.stringify(d))
  assert.equal(d.configurado, false)
  assert.ok(d.invalidas.some((i) => i.variable === variable && motivo.test(i.motivo)), JSON.stringify(d.invalidas))
  assert.equal(pushDe({ ...LLAVES, ...v }), null, 'con una llave inválida el push queda apagado (no truena al mandar)')
  sinValores(d)
  return d
}
invalida({ VAPID_PRIVATE_KEY: otroPar.privateKey }, 'VAPID_PRIVATE_KEY', /pareja/)
invalida({ VITE_VAPID_PUBLIC_KEY: par.publicKey.slice(0, 40) }, 'VITE_VAPID_PUBLIC_KEY', /65 bytes/)
invalida({ VAPID_PRIVATE_KEY: `${par.privateKey}xyz` }, 'VAPID_PRIVATE_KEY', /32 bytes/)
invalida({ VAPID_SUBJECT: 'contacto@edugrid.mx' }, 'VAPID_SUBJECT', /mailto:/)
invalida({ VAPID_PUBLIC_KEY: otroPar.publicKey }, 'VAPID_PUBLIC_KEY', /distinta/)
assert.equal(textoPush(diagnosticoPush({ ...LLAVES, VAPID_SUBJECT: 'x' })), 'apagado (revisa VAPID_SUBJECT)')
assert.ok(diagnosticoPush({ ...LLAVES, VAPID_SUBJECT: 'https://edugrid.mx/contacto' }).configurado)
assert.ok(diagnosticoPush({ VITE_VAPID_PUBLIC_KEY: ` ${par.publicKey}\n`, VAPID_PRIVATE_KEY: `${par.privateKey} `, VAPID_SUBJECT: ' mailto:contacto@edugrid.mx' }).configurado, 'espacios al pegar no importan')
assert.ok(pushDe(LLAVES))
sinValores([d0, d1, d2, d3])
ok('diagnóstico VAPID: apagado / incompleto (dice qué falta) / inválido (forma, pareja, contacto, pública distinta) / activo; nunca muestra valores')

// ───────────── 2. /api/salud ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const ADMIN_PLAT = 'soporte.m69@example.com'
const BASE_VARS = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_ADMINS_PLATAFORMA: ADMIN_PLAT, EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m69-inventada-0123456789' }
const enviados: { endpoint: string; payload: Record<string, unknown> }[] = []
const simulado: EnviadorPush = {
  nombre: 'simulado',
  hostsExtra: [/^push\.example\.com$/],
  enviar: async (s, payload) => {
    const estado = s.endpoint.endsWith('/muerta') ? 410 : s.endpoint.endsWith('/perdida') ? 404 : s.endpoint.endsWith('/falla') ? 500 : 201
    if (estado === 201) enviados.push({ endpoint: s.endpoint, payload: JSON.parse(payload) as Record<string, unknown> })
    return estado
  },
}
const ent = (variables: Record<string, string>, push?: EnviadorPush): Entorno => ({ ejecutor: () => ejecutor, semilla: () => semilla, variables: { ...BASE_VARS, ...variables }, ...(push ? { push } : {}) })
const conPush = ent({}, simulado)
const sinLlaves = ent({})
const aMedias = ent({ VITE_VAPID_PUBLIC_KEY: par.publicKey })
const conLlaves = ent(LLAVES)
const BASE = 'https://edugrid.test/api'
type Cuerpo = Record<string, unknown> & { error?: string }
const pedir = async (fn: (req: Request, e: Entorno) => Promise<Response>, ruta: string, o: { cuerpo?: unknown; token?: string; pase?: string; e?: Entorno } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  const r = await fn(new Request(`${BASE}/${ruta}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) }), o.e ?? conPush)
  return { status: r.status, body: (await r.json()) as Cuerpo }
}
const salud = async (e: Entorno) => (await pedir(manejarSalud, 'salud', { e })).body as Cuerpo & { push: string; pushDiagnostico: DiagnosticoPush & { servicio: string | null }; alertas: { texto: string; nivel: string }[] }

let s = await salud(sinLlaves)
assert.equal(s.ok, true)
assert.equal(s.push, 'apagado (faltan VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT)')
assert.deepEqual([s.pushDiagnostico.configurado, s.pushDiagnostico.estado, s.pushDiagnostico.faltan, s.pushDiagnostico.servicio], [false, 'apagado', ['VITE_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'], null])
assert.ok(!s.alertas.some((a) => /push/i.test(a.texto)), 'sin ninguna llave no es una alerta: es el estado antes de activarlo')
s = await salud(aMedias)
assert.deepEqual([s.pushDiagnostico.estado, s.pushDiagnostico.faltan], ['incompleto', ['VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']])
assert.ok(s.alertas.some((a) => a.nivel === 'aviso' && /Notificaciones push: apagado \(faltan VAPID_PRIVATE_KEY, VAPID_SUBJECT\)/.test(a.texto)), JSON.stringify(s.alertas))
sinValores(s)
s = await salud(ent({ ...LLAVES, VAPID_PRIVATE_KEY: otroPar.privateKey }))
assert.equal(s.pushDiagnostico.estado, 'invalido')
assert.ok(s.alertas.some((a) => /revisa VAPID_PRIVATE_KEY/.test(a.texto)))
sinValores(s)
s = await salud(conLlaves)
assert.deepEqual([s.push, s.pushDiagnostico.estado, s.pushDiagnostico.servicio], ['activo', 'activo', 'web-push'])
sinValores(s)
ok('/api/salud: «push» dice qué variable falta, «pushDiagnostico» trae faltantes/inválidas/pasos; aviso solo si está a medias; sin llaves en la respuesta')

// ───────────── 3. Envío real con web-push a un servicio push local ─────────────
const dir = mkdtempSync(join(tmpdir(), 'edugrid-m69-'))
execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem'), '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' })
const cert = readFileSync(join(dir, 'c.pem'))
const recibidos: { url: string; headers: Record<string, string | string[] | undefined>; cuerpo: Buffer }[] = []
const servicio = createServer({ key: readFileSync(join(dir, 'k.pem')), cert }, (req, res) => {
  const partes: Buffer[] = []
  req.on('data', (c: Buffer) => partes.push(c))
  req.on('end', () => {
    recibidos.push({ url: req.url ?? '', headers: req.headers, cuerpo: Buffer.concat(partes) })
    res.writeHead(req.url?.endsWith('/vencida') ? 410 : 201).end()
  })
})
await new Promise<void>((r) => servicio.listen(0, '127.0.0.1', r))
const puerto = (servicio.address() as { port: number }).port
// El «navegador»: su par P-256 y su secreto de autenticación (lo que guarda push_subscriptions).
const navegador = createECDH('prime256v1')
navegador.generateKeys()
const authNav = randomBytes(16)
const subLocal = (ruta: string) => ({ endpoint: `https://127.0.0.1:${puerto}/push/${ruta}`, p256dh: navegador.getPublicKey().toString('base64url'), auth: authNav.toString('base64url') })
const real = pushDe(LLAVES, { agente: new Agent({ ca: cert }) })!
const mensaje = { title: 'Prueba de notificaciones de EDUGRID', body: 'Hola desde la prueba', link: '/ajustes/notificaciones', tag: 'edugrid-prueba-1' }
assert.equal(await real.enviar(subLocal('ok'), JSON.stringify(mensaje)), 201)
assert.equal(await real.enviar(subLocal('vencida'), JSON.stringify(mensaje)), 410)
servicio.close()
const llego = recibidos.find((x) => x.url === '/push/ok')!
// Firma VAPID: «vapid t=<JWT>, k=<llave pública>» con ES256, para el origen del servicio push y el contacto.
const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(String(llego.headers.authorization)) ?? []
assert.equal(k, par.publicKey)
const [h64, c64, f64] = jwt!.split('.')
const pub = Buffer.from(par.publicKey, 'base64url')
const jwk = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' })
assert.ok(verify('sha256', Buffer.from(`${h64}.${c64}`), { key: jwk, dsaEncoding: 'ieee-p1363' }, Buffer.from(f64!, 'base64url')), 'la firma VAPID no verifica con la llave pública')
const claims = JSON.parse(Buffer.from(c64!, 'base64url').toString()) as { aud: string; sub: string; exp: number }
assert.deepEqual([claims.aud, claims.sub], [`https://127.0.0.1:${puerto}`, 'mailto:contacto@edugrid.mx'])
assert.ok(claims.exp * 1000 > Date.now())
assert.deepEqual([llego.headers['content-encoding'], llego.headers.ttl, llego.headers.urgency], ['aes128gcm', '86400', 'high'])
// Descifrado como lo hace el navegador (RFC 8291 + RFC 8188).
const c = llego.cuerpo
const sal = c.subarray(0, 16)
const idlen = c[20]!
const delServidor = c.subarray(21, 21 + idlen)
const secreto = navegador.computeSecret(delServidor)
const ikm = Buffer.from(hkdfSync('sha256', secreto, authNav, Buffer.concat([Buffer.from('WebPush: info\0'), navegador.getPublicKey(), delServidor]), 32))
const cek = Buffer.from(hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
const nonce = Buffer.from(hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: nonce\0'), 12))
const cifrado = c.subarray(21 + idlen)
const dec = createDecipheriv('aes-128-gcm', cek, nonce)
dec.setAuthTag(cifrado.subarray(-16))
const plano = Buffer.concat([dec.update(cifrado.subarray(0, -16)), dec.final()])
const fin = plano.lastIndexOf(2)
assert.deepEqual(JSON.parse(plano.subarray(0, fin).toString()), mensaje)
ok('web-push REAL con llaves generadas: servicio push local recibe 201 con firma VAPID ES256 válida y el teléfono descifra título, cuerpo y liga (aes128gcm); 410 se reporta tal cual')

// ───────────── 4. Suscripción por perfil ─────────────
const cuenta = (accion: string, cuerpo?: unknown, token?: string, pase?: string, e = conPush) => pedir(manejarCuenta, `cuenta/${accion}`, { cuerpo, token, pase, e })
const push = (accion: string, cuerpo: unknown, token?: string, e = conPush) => pedir(manejarPush, `push/${accion}`, { cuerpo, token, e })
const datos = async (token: string, cuerpo?: unknown, e = conPush) => pedir(manejarDatos, 'datos', { cuerpo, token, e })
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta('registro', { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Push-2026-ok' } })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body as unknown as SesionPublica
}
const esc = await registrar('Colegio Push M69 DEMO', 'dir@m69.example.com')
const plat = await registrar('Oficina EDUGRID M69 DEMO', ADMIN_PLAT)
await datos(esc.token, {
  op: 'lote',
  operaciones: [
    { op: 'insert', tabla: 'teachers', filas: [{ id: 't-m69', firstName: 'Lía', lastName: 'Prueba', email: 'docente@m69.example.com', phone: '', specialty: 'Español', active: true }] },
    { op: 'insert', tabla: 'guardians', filas: [{ id: 'gu-m69', firstName: 'Rosa', lastName: 'Prueba', relation: 'Madre', email: 'familia@m69.example.com', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
    { op: 'insert', tabla: 'students', filas: [{ id: 'al-m69', firstName: 'Iker', lastName: 'Prueba', birthDate: '2012-01-01', curp: 'PENDIENTE', groupId: '', guardianIds: ['gu-m69'], enrollmentId: 'M69-1', status: 'activo', createdAt: '', qrCode: 'q-m69' }] },
  ],
})
const invitar = async (tipo: string, referencia: string, correo: string, contrasena: string) => {
  const r = await cuenta('invitar', { personas: [{ tipo, referencia, correo, nombre: `${tipo} M69` }] }, esc.token)
  const liga = (r.body.resultados as ResultadoInvitacion[])[0]!.liga!
  const a = await cuenta('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena, aceptaTerminos: true })
  assert.equal(a.status, 200, JSON.stringify(a.body))
  return a.body as unknown as SesionPublica
}
const perfiles = {
  admin: esc,
  docente: await invitar('docente', 't-m69', 'docente@m69.example.com', 'Docente-2026-ok'),
  familia: await invitar('familia', 'gu-m69', 'familia@m69.example.com', 'Familia-2026-ok'),
  alumno: await invitar('alumno', 'al-m69', 'alumno@m69.example.com', 'Alumno-2026-ok'),
}
const llavesNav = { p256dh: `B${'x'.repeat(86)}`, auth: 'abcdefghijklmnopqrstuv' }
const sub = (n: string, extra: Record<string, unknown> = {}) => ({ endpoint: `https://push.example.com/m69/${n}`, keys: llavesNav, dispositivo: `Chrome en Android (${n})`, ...extra })
for (const [rol, p] of Object.entries(perfiles)) {
  let r = await push('estado', { endpoint: sub(`${rol}-1`).endpoint }, p.token)
  assert.deepEqual([r.status, r.body.suscrito, r.body.dispositivos, r.body.apagado, r.body.deOtraPersona], [200, false, 0, false, false], `${rol}: ${JSON.stringify(r.body)}`)
  r = await push('suscribir', sub(`${rol}-1`), p.token)
  assert.equal(r.status, 200, `${rol}: ${JSON.stringify(r.body)}`)
  r = await push('estado', { endpoint: sub(`${rol}-1`).endpoint }, p.token)
  assert.deepEqual([r.body.suscrito, r.body.dispositivos], [true, 1], rol)
  // Renovación: el navegador entrega otra suscripción; la app la registra con «anterior» y la vieja desaparece.
  r = await push('suscribir', sub(`${rol}-2`, { anterior: sub(`${rol}-1`).endpoint }), p.token)
  assert.equal(r.status, 200)
  r = await push('estado', { endpoint: sub(`${rol}-1`).endpoint }, p.token)
  assert.deepEqual([r.body.suscrito, r.body.dispositivos], [false, 1], `${rol}: la anterior se borró`)
  r = await push('estado', { endpoint: sub(`${rol}-2`).endpoint }, p.token)
  assert.equal(r.body.suscrito, true)
}
// Una notificación de la escuela (aviso a la familia, chat del docente a la dirección) llega al dispositivo renovado.
const nota = (id: string, userKey: string, kind: AppNotification['kind'] = 'aviso'): AppNotification => ({ id, userKey, kind, title: `Aviso ${id}`, body: 'Cuerpo DEMO', link: '/avisos', at: '2026-12-15T08:00:00', readAt: null })
const nFam = nota('nt-m69-fam', 'familia:gu-m69')
const nAlu = nota('nt-m69-alu', 'alumno:al-m69')
await datos(esc.token, { op: 'insert', tabla: 'notifications', filas: [nFam, nAlu] })
enviados.length = 0
let r = await push('enviar', { notificaciones: [nFam, nAlu] }, esc.token)
assert.deepEqual([r.body.enviados, r.body.fallidos], [2, 0])
assert.deepEqual(enviados.map((x) => x.endpoint).sort(), [sub('alumno-2').endpoint, sub('familia-2').endpoint])
const nDoc = nota('nt-m69-chat', `admin:${perfiles.admin.perfil!.referencia}`, 'chat')
// La fila la deja la escuela: el chat con la dirección no existe en la app, aquí solo se prueba a quién llega el push.
await datos(esc.token, { op: 'insert', tabla: 'notifications', filas: [nDoc] })
enviados.length = 0
r = await push('enviar', { notificaciones: [nDoc] }, perfiles.docente.token)
assert.deepEqual([r.body.enviados, enviados[0]?.endpoint], [1, sub('admin-2').endpoint])
// «anterior» de OTRA persona no se toca.
r = await push('suscribir', sub('familia-3', { anterior: sub('docente-2').endpoint }), perfiles.familia.token)
assert.equal((await push('estado', { endpoint: sub('docente-2').endpoint }, perfiles.docente.token)).body.suscrito, true, '«anterior» ajeno no se borra')
// Celular compartido: la docente suscribe el dispositivo que tenía la familia → la familia ve «deOtraPersona».
r = await push('suscribir', sub('familia-3'), perfiles.docente.token)
r = await push('estado', { endpoint: sub('familia-3').endpoint }, perfiles.familia.token)
assert.deepEqual([r.body.suscrito, r.body.deOtraPersona], [false, true])
// Baja por perfil.
for (const [rol, p] of Object.entries(perfiles)) {
  r = await push('cancelar', { endpoint: sub(`${rol}-2`).endpoint }, p.token)
  assert.equal(r.body.borradas, 1, rol)
}
assert.equal((await push('cancelar', { endpoint: sub('familia-3').endpoint }, perfiles.docente.token)).body.borradas, 1)
for (const [rol, p] of Object.entries(perfiles)) assert.equal((await push('estado', { endpoint: 'x' }, p.token)).body.dispositivos, 0, rol)
ok('administración, docente, familia y estudiante: estado → suscribir → renovar (con «anterior») → recibir push → baja; «anterior» ajeno no se borra; celular compartido marca «deOtraPersona»')

// ───────────── 5. Regla de renovación del navegador ─────────────
const e0: EstadoRenovacion = { activoAqui: 'https://push.example.com/a', permiso: 'granted', endpointActual: 'https://push.example.com/a', llaveCoincide: true, restanteMs: null, servidor: { suscrito: true, deOtraPersona: false } }
const casos: [Partial<EstadoRenovacion>, string, string][] = [
  [{}, 'nada', 'todo bien'],
  [{ activoAqui: null }, 'nada', 'nunca lo activó aquí: no se pide permiso ni se suscribe'],
  [{ permiso: 'denied' }, 'olvidar', 'quitó el permiso en el navegador'],
  [{ permiso: 'default' }, 'olvidar', 'el permiso se restableció'],
  [{ endpointActual: null }, 'renovar', 'el navegador perdió la suscripción'],
  [{ llaveCoincide: false }, 'renovar', 'cambiaron las llaves VAPID'],
  [{ restanteMs: RENOVAR_ANTES_MS - 1 }, 'renovar', 'vence en menos de 3 días'],
  [{ restanteMs: RENOVAR_ANTES_MS * 2 }, 'nada', 'vence en 6 días'],
  [{ endpointActual: 'https://push.example.com/b' }, 'registrar', 'el service worker ya la renovó (pushsubscriptionchange)'],
  [{ servidor: { suscrito: false, deOtraPersona: false } }, 'renovar', 'el servidor la borró por 404/410'],
  [{ servidor: { suscrito: false, deOtraPersona: true } }, 'olvidar', 'el dispositivo ahora es de otra persona'],
  [{ servidor: null }, 'nada', 'sin red: se reintenta después'],
]
for (const [cambio, esperado, por] of casos) assert.equal(decidirRenovacion({ ...e0, ...cambio }), esperado, por)
const sw = readFileSync('public/sw.js', 'utf8')
assert.ok(sw.includes("addEventListener('pushsubscriptionchange'") && sw.includes("tipo: 'edugrid-push-renovar'"), 'el service worker renueva y avisa a la app')
ok(`renovación: ${casos.length} casos (vencida, perdida, cambio de llaves, permiso retirado, borrada por 410, celular compartido, sin red) y el service worker atiende «pushsubscriptionchange»`)

// ───────────── 6. Envío de prueba desde el panel de la plataforma ─────────────
const prueba = (cuerpo: unknown, pase?: string, e = conPush) => cuenta('plataforma-push-prueba', cuerpo, plat.token, pase, e)
assert.equal((await prueba({ escuela: esc.escuela.id, correo: 'familia@m69.example.com' })).status, 403, 'sin segundo factor no')
assert.equal((await cuenta('plataforma-push-prueba', { escuela: esc.escuela.id, correo: 'familia@m69.example.com' }, esc.token)).status, 403, 'una escuela no')
assert.equal((await cuenta('plataforma-push', undefined, esc.token)).status, 403)
const alta = (await cuenta('plataforma-2fa-alta', {}, plat.token)).body as unknown as AltaSegundoFactor
const pase = ((await cuenta('plataforma-2fa-activar', { codigo: codigoActual(alta.secreto, new Date()) }, plat.token)).body as unknown as PaseSegundoFactor).pase
assert.ok(pase)
// La familia tiene 3 dispositivos: uno bueno, uno vencido (410) y uno cuyo servicio falla (500); su perfil de alumno, ninguno.
for (const d of ['celular', 'muerta', 'falla']) assert.equal((await push('suscribir', sub(d), perfiles.familia.token)).status, 200)
enviados.length = 0
r = await prueba({ escuela: esc.escuela.id, correo: ' Familia@M69.example.com ' }, pase)
assert.equal(r.status, 200, JSON.stringify(r.body))
const res = r.body as unknown as ResultadoPrueba
assert.deepEqual([res.apagado, res.perfiles, res.entregados, res.vencidas, res.fallidos], [false, 1, 1, 1, 1])
assert.deepEqual(res.dispositivos.map((d) => [d.resultado, d.codigo, d.perfil, d.servicio]).sort(), [['entregado', 201, 'familia', 'push.example.com'], ['error', 500, 'familia', 'push.example.com'], ['vencida', 410, 'familia', 'push.example.com']])
assert.ok(res.dispositivos.every((d) => d.dispositivo.startsWith('Chrome en Android')))
assert.equal(enviados.length, 1)
assert.deepEqual([enviados[0]!.payload.title, enviados[0]!.payload.link], ['Prueba de notificaciones de EDUGRID', '/ajustes/notificaciones'])
assert.ok(!JSON.stringify(res).includes('push.example.com/m69'), 'no se devuelve el endpoint completo')
r = await push('estado', { endpoint: sub('muerta').endpoint }, perfiles.familia.token)
assert.deepEqual([r.body.suscrito, r.body.dispositivos], [false, 2], 'la vencida se borró; la que falló (500) se conserva')
// La prueba NO crea notificaciones en la app.
const antes = ((await datos(perfiles.familia.token)).body as unknown as Database).notifications.length
// Por perfil: el alumno (otra cuenta) sin dispositivos; la familia filtrada a «docente» no existe.
r = await prueba({ escuela: esc.escuela.id, correo: 'alumno@m69.example.com' }, pase)
assert.deepEqual([r.status, (r.body as unknown as ResultadoPrueba).dispositivos.length, (r.body as unknown as ResultadoPrueba).perfiles], [200, 0, 1])
r = await prueba({ escuela: esc.escuela.id, correo: 'familia@m69.example.com', perfil: 'docente' }, pase)
assert.equal(r.status, 404)
r = await prueba({ escuela: esc.escuela.id, correo: 'familia@m69.example.com', perfil: 'familia' }, pase)
assert.deepEqual([r.status, (r.body as unknown as ResultadoPrueba).entregados], [200, 1])
r = await prueba({ escuela: esc.escuela.id, correo: 'nadie@m69.example.com' }, pase)
assert.equal(r.status, 404)
assert.equal((await prueba({ escuela: esc.escuela.id, correo: 'no-es-correo' }, pase)).status, 400)
assert.equal((await prueba({ escuela: 'no-existe', correo: 'familia@m69.example.com' }, pase)).status, 404)
assert.equal(((await datos(perfiles.familia.token)).body as unknown as Database).notifications.length, antes, 'la prueba no crea notificaciones')
// Push apagado: la prueba responde «apagado» y dice qué falta.
r = await prueba({ escuela: esc.escuela.id, correo: 'familia@m69.example.com' }, pase, sinLlaves)
assert.deepEqual([r.status, (r.body as unknown as ResultadoPrueba).apagado], [200, true])
// Diagnóstico en el panel.
r = await cuenta('plataforma-push', undefined, plat.token, pase, sinLlaves)
assert.deepEqual([r.body.estado, r.body.faltan], ['apagado', ['VITE_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']])
r = await cuenta('plataforma-push', undefined, plat.token, pase, conLlaves)
assert.deepEqual([r.body.estado, r.body.servicio], ['activo', 'web-push'])
sinValores(r.body)
// Bitácora: cada prueba queda con la escuela y los totales, nunca con el correo.
const bit = ((await cuenta('plataforma-bitacora', undefined, plat.token, pase)).body as unknown as { entradas: EntradaBitacora[] }).entradas.filter((x) => x.accion === 'push-prueba')
assert.equal(bit.length, 6, JSON.stringify(bit.map((b) => b.detalle)))
assert.ok(bit.every((b) => b.escuela === esc.escuela.id || b.escuela === null || b.escuela === 'no-existe'))
const detalles = bit.map((b) => b.detalle).join(' | ')
for (const x of ['m69.example.com', 'familia@', 'alumno@', 'nadie@', 'Rosa', 'push.example.com']) assert.ok(!detalles.toLowerCase().includes(x.toLowerCase()), `la bitácora trae «${x}»: ${detalles}`)
assert.match(detalles, /3 dispositivos, 1 entregados, 1 vencidas \(borradas\), 1 con error/)
assert.match(detalles, /no hay ninguna cuenta con ese correo/)
assert.match(detalles, /push está apagado \(faltan VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT\)/)
assert.match(detalles, /no tiene ningún dispositivo/)
const [filasBit] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select admin, detalle from "bitacora_plataforma" where accion = 'push-prueba'` }])
assert.ok((filasBit ?? []).every((f) => String(f.admin).startsWith('adm-') && !String(f.detalle).includes('@')), 'el administrador queda como huella')
ok('panel de la plataforma (con segundo factor): prueba a familia → 1 entregado, 1 vencida borrada, 1 error; por perfil, sin dispositivos, sin cuenta, apagado; 6 entradas en bitácora sin correo, nombre ni endpoint')

// ───────────── 7. Sin llaves: la app funciona igual ─────────────
r = await datos(perfiles.familia.token, undefined, sinLlaves)
assert.equal(r.status, 200)
const nSin = nota('nt-m69-sin', 'familia:gu-m69')
assert.equal((await datos(esc.token, { op: 'insert', tabla: 'notifications', filas: [nSin] }, sinLlaves)).status, 200)
r = await push('enviar', { notificaciones: [nSin] }, esc.token, sinLlaves)
assert.deepEqual([r.status, r.body.apagado, r.body.enviados], [200, true, 0])
r = await push('suscribir', sub('nuevo'), perfiles.docente.token, sinLlaves)
assert.deepEqual([r.status, r.body.apagado], [503, true])
r = await push('estado', { endpoint: sub('celular').endpoint }, perfiles.familia.token, sinLlaves)
assert.deepEqual([r.status, r.body.apagado, r.body.suscrito], [200, true, true])
assert.ok(((await datos(perfiles.familia.token, undefined, sinLlaves)).body as unknown as Database).notifications.some((n) => n.id === nSin.id), 'la notificación sigue en la campana')
ok('sin llaves VAPID: datos y notificaciones en la app funcionan igual; enviar no manda (apagado), suscribir responde 503 y estado lo dice')

log(`\nPush listo para activar (Mensaje 69): ${pasos} comprobaciones en verde.`)
