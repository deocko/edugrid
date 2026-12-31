/**
 * Mensaje 65 — correo de recuperación de contraseña que sí llega, con Postgres en memoria (PGlite), la API real y
 * Resend SIMULADO: se reemplaza `fetch` por un Resend de mentira que responde como el real (nunca sale a internet;
 * la llave es inventada). Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-65.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-65.mjs && node node_modules/.tmp/prueba-mensaje-65.mjs
 * Casos:
 *   1. Reglas puras: remitente válido o no, estado del correo para /api/salud, limpieza del mensaje del proveedor.
 *   2. Éxito: el correo sale por Resend con el remitente de EDUGRID_CORREO_REMITENTE; la liga funciona UNA vez
 *      (también con dos peticiones al mismo tiempo) y vence a los 30 minutos.
 *   3. Respuesta idéntica exista o no la cuenta (y salga o no el correo), con el mismo tiempo mínimo.
 *   4. Dominio sin verificar, llave inválida, remitente inválido y llave ausente: la pantalla ve lo mismo y el
 *      registro de errores guarda código, mensaje del proveedor y diagnóstico, sin correos, ligas ni llaves.
 *   5. /api/salud reporta el correo (llave presente/ausente, remitente) sin exponer la llave.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarSalud, type Entorno } from '../api/_lib/http'
import { estadoCorreo, leerRemitente, limpiarMensajeProveedor, REMITENTE_POR_OMISION } from '../api/_lib/correo'
import { MINUTOS_RECUPERACION } from '../api/_lib/cuentas'
import type { Database } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'

const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-') ? undefined : log(...a))
console.warn = () => undefined
console.error = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M65 ${++pasos}. ${m}`)

log('Mensaje 65: correo de recuperación de contraseña')

// ───────────── 1. Reglas puras ─────────────
const LLAVE = 're_m65PruebaInventada_0123456789abcdef'
assert.deepEqual(leerRemitente('EDUGRID <no-responder@edugrid.mx>'), { valido: true, dominio: 'edugrid.mx' })
assert.deepEqual(leerRemitente('soporte@Edugrid.MX'), { valido: true, dominio: 'edugrid.mx' })
for (const malo of ['', 'edugrid sin arroba', 'EDUGRID <no-responder@>', 'EDUGRID no-responder@edugrid.mx', 'a@b.mx\r\nBcc: x@y.mx', 'EDUGRID <a@b.mx'])
  assert.equal(leerRemitente(malo).valido, false, `remitente inválido: ${JSON.stringify(malo)}`)
assert.deepEqual(estadoCorreo({}), { proveedor: 'demo', llave: 'ausente', remitente: 'por-omision', dominioRemitente: 'edugrid.mx', listo: false, diagnostico: 'Falta RESEND_API_KEY en Vercel: el correo no se envía (modo demo).' })
assert.equal(estadoCorreo({ RESEND_API_KEY: LLAVE }).listo, true)
assert.equal(estadoCorreo({ RESEND_API_KEY: LLAVE }).remitente, 'por-omision')
assert.equal(estadoCorreo({ RESEND_API_KEY: LLAVE, EDUGRID_CORREO_REMITENTE: 'EDUGRID <hola@edugrid.mx>' }).remitente, 'configurado')
assert.deepEqual(
  (({ llave, remitente, dominioRemitente, listo }) => ({ llave, remitente, dominioRemitente, listo }))(estadoCorreo({ RESEND_API_KEY: LLAVE, EDUGRID_CORREO_REMITENTE: 'sin arroba' })),
  { llave: 'presente', remitente: 'invalido', dominioRemitente: null, listo: false },
)
assert.ok(!JSON.stringify(estadoCorreo({ RESEND_API_KEY: LLAVE })).includes(LLAVE))
const sucio = limpiarMensajeProveedor(`Invalid \`to\` field: ana.perez@example.com, key ${LLAVE} token ${'x'.repeat(40)}`)
assert.ok(!/ana\.perez|re_m65|xxxxxxxx/.test(sucio), sucio)
ok(`reglas: remitente «Nombre <correo@dominio>» sin saltos de línea; por omisión ${REMITENTE_POR_OMISION}; el mensaje del proveedor sale sin correos, llaves ni tokens`)

// ───────────── Resend simulado ─────────────
type Peticion = { url: string; auth: string; cuerpo: { from: string; to: string[]; subject: string; text: string }[] }
const peticiones: Peticion[] = []
let respuestaResend: { status: number; body: unknown } = { status: 200, body: { data: [{ id: 'm65-1' }] } }
globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
  const u = String(url)
  assert.ok(u.startsWith('https://api.resend.com/'), `solo se llama a Resend (llamó a ${u})`)
  const cuerpo = JSON.parse(String(init?.body)) as Peticion['cuerpo'] | Peticion['cuerpo'][number]
  peticiones.push({ url: u, auth: (init?.headers as Record<string, string>).authorization, cuerpo: Array.isArray(cuerpo) ? cuerpo : [cuerpo] })
  return new Response(JSON.stringify(respuestaResend.body), { status: respuestaResend.status, headers: { 'content-type': 'application/json' } })
}) as typeof fetch

// ───────────── API ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-14T16:00:00Z')
const MINIMO = 250
const variables: Record<string, string | undefined> = { RESEND_API_KEY: LLAVE, EDUGRID_CORREO_REMITENTE: 'EDUGRID <no-responder@edugrid.mx>' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(reloj), recuperarMinimoMs: MINIMO }
const BASE = 'https://edugrid.test/api'

const cuenta = async (accion: string, cuerpo?: unknown) => {
  const inicio = Date.now()
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo ?? {}) }), entorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown>, ms: Date.now() - inicio }
}
const salud = async () => (await (await manejarSalud(new Request(`${BASE}/salud`), entorno)).text())
const registros = async () => {
  await pg.query(`select set_config('edugrid.plataforma', 'si', false)`)
  const r = await pg.query<{ folio: string; endpoint: string; estado: number; codigo: string; capa: string; severidad: string; mensaje: string; diagnostico: string; school_id: string | null }>(
    `select folio, endpoint, estado, codigo, capa, severidad, mensaje, diagnostico, school_id from "registro_errores" order by at, folio`,
  )
  await pg.query(`select set_config('edugrid.plataforma', '', false)`)
  return r.rows
}
const tokenDe = (p: Peticion) => decodeURIComponent(p.cuerpo[0]!.text.split('/#/restablecer/')[1]!.split(/\s/)[0]!)

const CORREO = 'direccion@m65.demo'
let r = await cuenta('registro', {
  escuela: { nombre: 'Colegio Mensaje 65 DEMO', niveles: ['primaria'], correoContacto: 'contacto@m65.demo' },
  admin: { nombre: 'Dirección DEMO', correo: CORREO, contrasena: 'Secreta-2026' },
  aceptaTerminos: true,
})
assert.equal(r.status, 201, JSON.stringify(r.body))
const sesionAlta = r.body as unknown as SesionPublica
peticiones.length = 0

// ───────────── 2. Éxito, un solo uso y vigencia ─────────────
r = await cuenta('recuperar', { correo: CORREO })
assert.equal(r.status, 200)
const RESPUESTA = r.body
assert.equal(peticiones.length, 1, 'se llamó una vez a Resend')
const p = peticiones[0]!
assert.equal(p.url, 'https://api.resend.com/emails/batch')
assert.equal(p.auth, `Bearer ${LLAVE}`)
assert.equal(p.cuerpo[0]!.from, 'EDUGRID <no-responder@edugrid.mx>')
assert.deepEqual(p.cuerpo[0]!.to, [CORREO])
assert.match(p.cuerpo[0]!.text, new RegExp(`vence en ${MINUTOS_RECUPERACION} minutos y solo se puede usar una vez`))
assert.ok(!JSON.stringify(r.body).includes('restablecer/'), 'la liga nunca vuelve a la pantalla')
const token = tokenDe(p)
assert.ok(token.startsWith(`${sesionAlta.escuela.id}.`))
// En la base solo vive la huella del token, nunca el token.
await pg.query(`select set_config('edugrid.escuela', $1, false)`, [sesionAlta.escuela.id])
const filasRec = (await pg.query<{ token: string }>(`select token from "recuperaciones"`)).rows
await pg.query(`select set_config('edugrid.escuela', '', false)`)
assert.equal(filasRec.length, 1)
assert.ok(filasRec[0]!.token !== token && !filasRec[0]!.token.includes(token.split('.')[1]!), 'el token no se guarda en claro (solo su huella)')
reloj += (MINUTOS_RECUPERACION - 1) * 60_000 // aún vigente
r = await cuenta('restablecer', { token, contrasena: 'Nueva-Secreta-2026' })
assert.equal(r.status, 200, JSON.stringify(r.body))
r = await cuenta('restablecer', { token, contrasena: 'Otra-Mas-2026' })
assert.equal(r.status, 410, 'reutilizada: 410')
assert.equal(r.body.error, 'La liga para crear una contraseña nueva no es válida o ya venció. Pide otra.')
assert.equal((await cuenta('iniciar', { correo: CORREO, contrasena: 'Nueva-Secreta-2026' })).status, 200)
assert.equal((await cuenta('iniciar', { correo: CORREO, contrasena: 'Otra-Mas-2026' })).status, 401)

// Dos peticiones al mismo tiempo con la misma liga: solo una cambia la contraseña.
peticiones.length = 0
await cuenta('recuperar', { correo: CORREO })
const tokenDoble = tokenDe(peticiones[0]!)
const [a, b] = await Promise.all([cuenta('restablecer', { token: tokenDoble, contrasena: 'Carrera-Uno-2026' }), cuenta('restablecer', { token: tokenDoble, contrasena: 'Carrera-Dos-2026' })])
assert.deepEqual([a.status, b.status].sort(), [200, 410], `una sola gana: ${a.status}/${b.status}`)
const ganadora = a.status === 200 ? 'Carrera-Uno-2026' : 'Carrera-Dos-2026'
assert.equal((await cuenta('iniciar', { correo: CORREO, contrasena: ganadora })).status, 200)

// Vencida: a los 30 minutos ya no sirve.
peticiones.length = 0
await cuenta('recuperar', { correo: CORREO })
const tokenVence = tokenDe(peticiones[0]!)
reloj += MINUTOS_RECUPERACION * 60_000
r = await cuenta('restablecer', { token: tokenVence, contrasena: 'Tarde-2026-ok' })
assert.equal(r.status, 410, 'vencida: 410')
assert.equal((await cuenta('iniciar', { correo: CORREO, contrasena: ganadora })).status, 200, 'la contraseña no cambió')
assert.equal((await registros()).filter((x) => x.endpoint.endsWith('/recuperar')).length, 0, 'con éxito no hay nada en el registro')
ok(`éxito: Resend recibe remitente y llave del entorno; la liga sirve una sola vez (también con dos peticiones a la vez) y vence a los ${MINUTOS_RECUPERACION} minutos`)

// ───────────── 3. Respuesta idéntica exista o no la cuenta ─────────────
peticiones.length = 0
const existe = await cuenta('recuperar', { correo: CORREO })
const noExiste = await cuenta('recuperar', { correo: 'nadie@m65.demo' })
assert.equal(peticiones.length, 1, 'al correo que no existe no se le manda nada')
assert.deepEqual([existe.status, existe.body], [noExiste.status, noExiste.body])
assert.deepEqual(existe.body, RESPUESTA)
assert.ok(existe.ms >= MINIMO - 5 && noExiste.ms >= MINIMO - 5, `tiempo mínimo en las dos (${existe.ms} / ${noExiste.ms} ms)`)
ok(`respuesta idéntica exista o no la cuenta (mismo estado, mismo cuerpo, al menos ${MINIMO} ms en esta prueba; 1.2 s en producción)`)

// ───────────── 4. Fallos diagnosticados ─────────────
const casos: { nombre: string; preparar: () => void; codigo: string; capa: string; estado: number; diagnostico: RegExp; llamaResend: boolean }[] = [
  {
    nombre: 'dominio sin verificar',
    preparar: () => (respuestaResend = { status: 403, body: { statusCode: 403, name: 'validation_error', message: 'The edugrid.mx domain is not verified. Please, add and verify your domain on https://resend.com/domains' } }),
    codigo: 'RESEND_validation_error', capa: 'proveedor', estado: 403, diagnostico: /dominio del remitente no está verificado/, llamaResend: true,
  },
  {
    nombre: 'llave inválida',
    preparar: () => (respuestaResend = { status: 403, body: { statusCode: 403, name: 'validation_error', message: 'API key is invalid' } }),
    codigo: 'RESEND_validation_error', capa: 'proveedor', estado: 403, diagnostico: /RESEND_API_KEY es inválida/, llamaResend: true,
  },
  {
    nombre: 'remitente rechazado por Resend',
    preparar: () => (respuestaResend = { status: 422, body: { statusCode: 422, name: 'invalid_from_address', message: `Invalid \`from\` field. ${CORREO}` } }),
    codigo: 'RESEND_invalid_from_address', capa: 'proveedor', estado: 422, diagnostico: /rechazó el remitente/, llamaResend: true,
  },
  {
    nombre: 'remitente inválido en Vercel',
    preparar: () => ((respuestaResend = { status: 200, body: {} }), (variables.EDUGRID_CORREO_REMITENTE = 'edugrid sin arroba')),
    codigo: 'RESEND_remitente_invalido', capa: 'aplicacion', estado: 503, diagnostico: /EDUGRID_CORREO_REMITENTE no es una dirección válida/, llamaResend: false,
  },
  {
    nombre: 'llave ausente',
    preparar: () => ((variables.EDUGRID_CORREO_REMITENTE = 'EDUGRID <no-responder@edugrid.mx>'), delete variables.RESEND_API_KEY),
    codigo: 'RESEND_llave_ausente', capa: 'aplicacion', estado: 503, diagnostico: /Falta RESEND_API_KEY/, llamaResend: false,
  },
]
for (const c of casos) {
  c.preparar()
  peticiones.length = 0
  const deRecuperar = async () => (await registros()).filter((x) => x.endpoint === '/api/cuenta/recuperar')
  const antes = (await deRecuperar()).map((x) => x.folio)
  const resp = await cuenta('recuperar', { correo: CORREO })
  assert.equal(resp.status, 200, `${c.nombre}: la pantalla no se entera`)
  assert.deepEqual(resp.body.mensaje, RESPUESTA.mensaje, `${c.nombre}: mismo mensaje genérico`)
  assert.ok(!('folio' in resp.body) && !('error' in resp.body), `${c.nombre}: sin detalles en la respuesta`)
  assert.equal(peticiones.length, c.llamaResend ? 1 : 0, `${c.nombre}: ${c.llamaResend ? 'sí' : 'no'} llama a Resend`)
  const nuevos = (await deRecuperar()).filter((x) => !antes.includes(x.folio))
  assert.equal(nuevos.length, 1, `${c.nombre}: un renglón en el registro`)
  const n = nuevos[0]!
  assert.equal(n.endpoint, '/api/cuenta/recuperar')
  assert.equal(n.codigo, c.codigo, c.nombre)
  assert.equal(n.capa, c.capa, c.nombre)
  assert.equal(n.estado, c.estado, c.nombre)
  assert.match(n.diagnostico, c.diagnostico, c.nombre)
  assert.equal(n.school_id, null, `${c.nombre}: sin escuela (no revela a quién se le escribió)`)
  if (c.nombre === 'dominio sin verificar') assert.match(n.mensaje, /edugrid\.mx domain is not verified/)
  assert.match(n.folio, /^E-\d{6}-[2-9A-HJKMNP-Z]{6}$/)
}
const todo = JSON.stringify(await registros())
for (const secreto of [CORREO, LLAVE, 're_', '/#/restablecer/', sesionAlta.escuela.id]) assert.ok(!todo.includes(secreto), `el registro no contiene ${secreto}`)
ok('dominio sin verificar, llave inválida, remitente rechazado o inválido y llave ausente: la pantalla ve lo mismo; el registro guarda código, estado y diagnóstico con folio, sin correo, liga, llave ni escuela')

// ───────────── 5. /api/salud ─────────────
let s = JSON.parse(await salud()) as { correo: ReturnType<typeof estadoCorreo>; alertas: { texto: string }[] }
assert.equal(s.correo.llave, 'ausente')
assert.equal(s.correo.listo, false)
assert.ok(s.alertas.some((x) => x.texto.startsWith('Correo: Falta RESEND_API_KEY')))
variables.RESEND_API_KEY = LLAVE
variables.EDUGRID_CORREO_REMITENTE = 'edugrid sin arroba'
s = JSON.parse(await salud()) as typeof s
assert.deepEqual([s.correo.llave, s.correo.remitente, s.correo.listo], ['presente', 'invalido', false])
variables.EDUGRID_CORREO_REMITENTE = 'EDUGRID <no-responder@edugrid.mx>'
const texto = await salud()
s = JSON.parse(texto) as typeof s
assert.deepEqual([s.correo.proveedor, s.correo.llave, s.correo.remitente, s.correo.dominioRemitente, s.correo.listo], ['Resend', 'presente', 'configurado', 'edugrid.mx', true])
assert.ok(!s.alertas.some((x) => x.texto.startsWith('Correo:')))
assert.ok(!texto.includes(LLAVE) && !texto.includes('re_m65'), '/api/salud nunca muestra la llave')
ok('/api/salud: llave presente/ausente, remitente configurado/por omisión/inválido y su dominio, alerta si no puede enviar; nunca la llave')

log(`Mensaje 65: ${pasos} grupos de pruebas correctos.`)
