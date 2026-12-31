/**
 * Prueba de las notificaciones push (Mensaje 28) con Postgres en memoria (PGlite) y un servicio push
 * simulado: suscribir, cancelar, RLS por persona, el push como espejo de la notificación guardada
 * (nunca crea filas), una sola vez por notificación, suscripciones muertas (410/404) y push apagado.
 * Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarPush, manejarSalud, type Entorno } from '../api/_lib/http'
import { MIGRACIONES } from '../api/_lib/esquema'
import { enContexto, leerTodo } from '../api/_lib/servicio'
import type { EnviadorPush } from '../api/_lib/push'
import type { AppNotification, Database, Guardian } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
const enviados: { endpoint: string; payload: Record<string, unknown> }[] = []
const simulado: EnviadorPush = {
  nombre: 'simulado',
  hostsExtra: [/^push\.example\.com$/],
  enviar: async (s, payload) => {
    const estado = s.endpoint.endsWith('/muerta') ? 410 : s.endpoint.endsWith('/perdida') ? 404 : 201
    if (estado === 201) enviados.push({ endpoint: s.endpoint, payload: JSON.parse(payload) as Record<string, unknown> })
    return estado
  },
}
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables: { EDUGRID_DEMO_ESCRITURA: 'si' }, push: simulado }
/** Mismo servidor sin llaves VAPID: el push queda apagado. */
const sinLlaves: Entorno = { ...entorno, push: undefined }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ ${++pasos}. ${m}`)

const pedir = async (fn: (req: Request, e: Entorno) => Promise<Response>, ruta: string, cuerpo?: unknown, token?: string, e = entorno) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fn(new Request(`${BASE}/${ruta}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), e)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const cuenta = (accion: string, cuerpo?: unknown, token?: string) => pedir(manejarCuenta, `cuenta/${accion}`, cuerpo, token)
const push = (accion: string, cuerpo: unknown, token?: string, e = entorno) => pedir(manejarPush, `push/${accion}`, cuerpo, token, e)
const datos = async (token: string, cuerpo?: unknown) => (await pedir(manejarDatos, 'datos', cuerpo, token)).body as unknown as Database & { ok?: boolean; error?: string }

const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta('registro', { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Push-2026-ok' } })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body as unknown as SesionPublica
}
const llaves = { p256dh: `B${'x'.repeat(86)}`, auth: 'abcdefghijklmnopqrstuv' }
const sub = (n: string) => ({ endpoint: `https://push.example.com/dispositivo/${n}`, keys: llaves, dispositivo: `Chrome en Android ${n}` })
const userKeyDe = (s: SesionPublica) => `${{ administrador: 'admin', docente: 'docente', familia: 'familia', alumno: 'alumno' }[s.perfil!.tipo]}:${s.perfil!.referencia}`

// Escuela A: dirección y una familia (mamá) con cuenta real.
const a = await registrar('Colegio Push DEMO', 'dir@push.example.com')
const mama: Guardian = { id: 'gu-push', firstName: 'Rosa', lastName: 'Prueba', relation: 'Madre', email: 'rosa@push.example.com', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }
await datos(a.token, { op: 'insert', tabla: 'guardians', filas: [mama] })
let r = await cuenta('invitar', { personas: [{ tipo: 'familia', referencia: mama.id, correo: mama.email, nombre: 'Rosa Prueba' }] }, a.token)
const liga = (r.body.resultados as ResultadoInvitacion[])[0]!.liga!
r = await cuenta('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Familia-2026', aceptaTerminos: true })
assert.equal(r.status, 200, JSON.stringify(r.body))
const familia = r.body as unknown as SesionPublica
assert.equal(userKeyDe(familia), 'familia:gu-push')
const ukAdmin = userKeyDe(a)

// 1. Migración 10 y /api/salud
r = await pedir(manejarSalud, 'salud')
// La 10 (push) sigue en la lista; desde el Mensaje 29 la última es la 11 (Conekta), y la base queda al día.
assert.ok(MIGRACIONES.some((m) => m.version === 10))
const ultima = MIGRACIONES.at(-1)!.version
assert.equal(r.body.migracion, ultima)
assert.equal(r.body.migracionEsperada, ultima)
assert.equal(r.body.push, 'activo')
assert.match(String((await pedir(manejarSalud, 'salud', undefined, undefined, sinLlaves)).body.push), /^apagado/)
ok(`Migración 10 aplicada (${ultima}/${ultima}); /api/salud dice si el push está activo o apagado (sin mostrar llaves)`)

// 2. Sin sesión, todo se rechaza
for (const acc of ['suscribir', 'cancelar', 'estado', 'enviar']) {
  r = await push(acc, { ...sub('x'), notificaciones: [{ id: 'nt-x' }] })
  assert.equal(r.status, 401, `${acc} sin sesión respondió ${r.status}`)
}
r = await push('enviar', { notificaciones: [{ id: 'nt-x' }] }, 'token-falso')
assert.equal(r.status, 401)
r = await pedir(manejarPush, 'push/enviar', undefined, familia.token)
assert.equal(r.status, 405)
ok('Sin sesión (o con token falso) suscribir, cancelar, estado y enviar responden 401; GET responde 405')

// 3. Solo endpoints https de servicios push
for (const endpoint of ['http://push.example.com/x', 'https://169.254.169.254/latest', 'https://evil.example.org/x', 'https://push.example.com:8443/x', 'no es url']) {
  r = await push('suscribir', { ...sub('x'), endpoint }, familia.token)
  assert.equal(r.status, 400, `${endpoint} → ${r.status}`)
}
r = await push('suscribir', { ...sub('x'), keys: { p256dh: 'corta', auth: '' } }, familia.token)
assert.equal(r.status, 400)
ok('Suscribir rechaza endpoints que no son de un servicio push (http, IPs, otros hosts, puertos) y llaves vacías')

// 4. La familia suscribe su celular y su tablet; la dirección, su computadora
for (const d of ['celular', 'tablet']) {
  r = await push('suscribir', sub(d), familia.token)
  assert.equal(r.status, 200, JSON.stringify(r.body))
}
r = await push('suscribir', sub('celular'), familia.token)
assert.equal(r.status, 200, 'Suscribir dos veces el mismo dispositivo actualiza, no duplica')
r = await push('suscribir', sub('compu-direccion'), a.token)
assert.equal(r.status, 200)
r = await push('estado', { endpoint: sub('celular').endpoint }, familia.token)
assert.deepEqual([r.body.suscrito, r.body.dispositivos, r.body.apagado], [true, 2, false])
ok('La familia guarda 2 dispositivos (repetir uno lo actualiza); el estado lo confirma')

// 5. RLS por persona: cada quien solo ve las suyas
r = await push('estado', { endpoint: sub('celular').endpoint }, a.token)
assert.deepEqual([r.body.suscrito, r.body.dispositivos], [false, 1])
const contar = async (escuela: string, usuario: string) =>
  Number((await enContexto(ejecutor, { 'edugrid.escuela': escuela, 'edugrid.usuario': usuario }, [{ text: 'select count(*)::int as n from "push_subscriptions"' }]))[0]?.[0]?.n)
const [comoFamilia, comoNadie, comoOtraEscuela] = [await contar(a.escuela.id, 'familia:gu-push'), await contar(a.escuela.id, 'familia:otra'), await contar('otra-escuela', 'familia:gu-push')]
// Con el rol edugrid_app (RLS) la base solo deja ver las de esa persona; sin el rol, cada consulta ya filtra.
const fila = await ejecutor.consulta(`select count(*)::int as n from "push_subscriptions" where school_id = $1`, [a.escuela.id])
assert.equal(fila[0]?.n, 3)
if (comoFamilia !== 3) {
  assert.deepEqual([comoFamilia, comoNadie, comoOtraEscuela], [2, 0, 0])
  ok('RLS: con la escuela y la persona fijadas, Postgres solo deja ver SUS suscripciones (2), ninguna de otra persona o escuela')
} else ok('RLS: este Postgres no usa el rol edugrid_app; cada consulta filtra por escuela y persona (la dirección no ve las de la familia)')

// 6. El push es espejo de la notificación guardada: mismo título, cuerpo y liga; no crea filas
const nota = (id: string, extra: Partial<AppNotification> = {}): AppNotification => ({
  id, userKey: 'familia:gu-push', kind: 'aviso', title: 'Aviso: Junta de padres', body: 'Dirección · Pide confirmar lectura.', link: '/avisos?aviso=av-1', at: '2026-12-02T08:00:00', readAt: null, ...extra,
})
const n1 = nota('nt-push-1')
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [n1] })
// Mensaje 115: la dirección ya no recibe la campana de otras personas; se cuenta en la base.
const guardadas = async () => (await leerTodo(ejecutor, a.escuela.id)).notifications
const antes = (await guardadas()).length
enviados.length = 0
r = await push('enviar', { notificaciones: [n1] }, a.token)
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.deepEqual([r.body.notificaciones, r.body.enviados, r.body.fallidos], [1, 2, 0])
assert.deepEqual(enviados.map((e) => e.endpoint).sort(), [sub('celular').endpoint, sub('tablet').endpoint])
for (const e of enviados) assert.deepEqual(e.payload, { title: n1.title, body: n1.body, link: n1.link, tag: n1.id })
const despues = await guardadas()
assert.equal(despues.length, antes, 'El push no crea notificaciones')
assert.ok(despues.find((n) => n.id === n1.id)?.pushAt, 'La notificación queda marcada con pushAt')
assert.equal(despues.find((n) => n.id === n1.id)?.title, n1.title)
ok('Un aviso guardado llega a los 2 dispositivos de la familia con el mismo título, cuerpo y liga; no se crea ninguna fila')

// 7. Una sola vez por notificación (sin reintentos que inunden)
enviados.length = 0
r = await push('enviar', { notificaciones: [n1] }, a.token)
assert.deepEqual([r.body.notificaciones, r.body.enviados, enviados.length], [0, 0, 0])
ok('Pedir otra vez la misma notificación no manda nada')

// 8. Lo que manda la app debe coincidir con lo guardado; y solo quien puede crear ese tipo
const n2 = nota('nt-push-2')
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [n2] })
r = await push('enviar', { notificaciones: [{ ...n2, title: 'Otro título' }] }, a.token)
assert.equal(r.body.enviados, 0)
r = await push('enviar', { notificaciones: [{ ...n2, userKey: ukAdmin }] }, a.token)
assert.equal(r.body.enviados, 0)
r = await push('enviar', { notificaciones: [n2] }, familia.token)
assert.equal(r.body.enviados, 0, 'Una familia no manda push de un aviso de la escuela')
r = await push('enviar', { notificaciones: [n2] }, a.token)
assert.equal(r.body.enviados, 2, 'Los intentos rechazados no «gastan» el push de la notificación')
r = await push('enviar', { notificaciones: [nota('nt-no-existe')] }, a.token)
assert.equal(r.body.enviados, 0)
r = await push('enviar', { notificaciones: [] }, a.token)
assert.equal(r.status, 400)
ok('Título o destinatario cambiados, notificaciones que no existen o de un tipo que ese perfil no crea: no se manda nada')

// 9. Chat: la familia escribe a la dirección y le llega a su computadora
const chat = nota('nt-chat-1', { userKey: ukAdmin, kind: 'chat', title: 'Mensaje de Rosa Prueba', body: 'Hola, ¿mañana hay clases?', link: '/docente/chat?c=ct-1' })
// La fila la deja la escuela: el chat con la dirección no existe en la app, aquí solo se prueba a quién llega el push.
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [chat] })
enviados.length = 0
r = await push('enviar', { notificaciones: [chat] }, familia.token)
assert.equal(r.body.enviados, 1)
assert.equal(enviados[0]?.endpoint, sub('compu-direccion').endpoint)
ok('Un mensaje de chat de la familia llega como push solo a la persona que lo recibe')

// 10. Suscripciones muertas (410/404) se borran solas y el envío sigue con las demás
for (const d of ['muerta', 'perdida']) assert.equal((await push('suscribir', sub(d), familia.token)).status, 200)
const n3 = nota('nt-push-3', { kind: 'entrada', title: 'Iker entró a la escuela', body: 'Entrada registrada con QR a las 07:41 en Puerta principal.', link: '/familia/hijo/al-1?vista=dia' })
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [n3] })
enviados.length = 0
r = await push('enviar', { notificaciones: [n3] }, a.token)
assert.deepEqual([r.body.enviados, r.body.fallidos, r.body.borradas], [2, 2, 2])
r = await push('estado', { endpoint: sub('muerta').endpoint }, familia.token)
assert.deepEqual([r.body.suscrito, r.body.dispositivos], [false, 2])
ok('Con 4 dispositivos (2 muertos: 410 y 404) llegan 2 push y las suscripciones muertas se borran solas')

// 11. Celular compartido: si otra persona suscribe ese dispositivo, deja de avisarle a la anterior
r = await push('suscribir', sub('tablet'), a.token)
assert.equal(r.status, 200)
r = await push('estado', { endpoint: sub('tablet').endpoint }, familia.token)
assert.deepEqual([r.body.suscrito, r.body.dispositivos], [false, 1])
r = await push('cancelar', { endpoint: sub('tablet').endpoint }, a.token)
assert.equal(r.body.borradas, 1)
ok('Un dispositivo es de una persona: al suscribirlo otra, la anterior deja de recibir ahí')

// 12. Cancelar: solo la propia; la de otra persona no se toca
r = await push('cancelar', { endpoint: sub('celular').endpoint }, a.token)
assert.equal(r.body.borradas, 0)
r = await push('cancelar', { endpoint: sub('celular').endpoint }, familia.token)
assert.equal(r.body.borradas, 1)
r = await push('estado', { endpoint: sub('celular').endpoint }, familia.token)
assert.deepEqual([r.body.suscrito, r.body.dispositivos], [false, 0])
const n4 = nota('nt-push-4')
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [n4] })
enviados.length = 0
r = await push('enviar', { notificaciones: [n4] }, a.token)
assert.deepEqual([r.body.notificaciones, r.body.enviados, enviados.length], [1, 0, 0])
assert.ok((await datos(familia.token)).notifications.some((n) => n.id === n4.id), 'La notificación en la app sigue ahí')
ok('Cancelar borra solo la suscripción propia; sin dispositivos no llega push, pero la notificación en la app sigue')

// 13. Otra escuela no puede mandar push de notificaciones de la escuela A
const b = await registrar('Colegio Ajeno DEMO', 'dir@ajeno.example.com')
assert.equal((await push('suscribir', sub('celular'), familia.token)).status, 200)
const n5 = nota('nt-push-5')
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [n5] })
r = await push('enviar', { notificaciones: [n5] }, b.token)
assert.equal(r.body.enviados, 0)
ok('Una escuela no puede mandar push de notificaciones de otra')

// 14. Solo notificaciones recién creadas (15 minutos, hora del servidor)
await ejecutor.consulta(`update "notifications" set actualizado = now() - interval '20 minutes' where school_id = $1 and id = $2`, [a.escuela.id, n5.id])
r = await push('enviar', { notificaciones: [n5] }, a.token)
assert.equal(r.body.enviados, 0)
ok('Una notificación de hace más de 15 minutos ya no se manda como push')

// 15. Sin llaves VAPID: apagado sin romper nada
r = await push('suscribir', sub('nuevo'), familia.token, sinLlaves)
assert.equal(r.status, 503)
assert.equal(r.body.apagado, true)
const n6 = nota('nt-push-6')
await datos(a.token, { op: 'insert', tabla: 'notifications', filas: [n6] })
r = await push('enviar', { notificaciones: [n6] }, a.token, sinLlaves)
assert.deepEqual([r.status, r.body.apagado, r.body.enviados], [200, true, 0])
r = await push('cancelar', { endpoint: sub('celular').endpoint }, familia.token, sinLlaves)
assert.equal(r.status, 200)
ok('Sin llaves VAPID: suscribir responde 503 «apagado», enviar no manda nada y cancelar sigue funcionando')

log(`\nPush (Mensaje 28): ${pasos} comprobaciones en verde.`)
