/**
 * Mensaje 113 — chat de ayuda, sin navegador: (a) las respuestas y sus cifras salen de las tarifas vigentes, sin promesas
 * ni datos inventados; (b) los contactos se validan, se guardan, solo los lee el panel de la plataforma con segundo
 * factor y tienen tope. Postgres en memoria (PGlite) y la API real. Corre con: npm run prueba:chat-datos
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, type Entorno } from '../api/_lib/http'
import { enContexto } from '../api/_lib/servicio'
import { TOPES } from '../api/_lib/limites'
import { codigoActual } from '../api/_lib/plataforma'
import { alumnosEn, dinero, FRECUENTES, responder, respuestaDe, temaDe, type Tema } from '../src/lib/ayuda'
import { ayudaDe } from '../src/lib/idiomaAyuda'
import { textosDe } from '../src/lib/idioma'
import { calcularPrecio, TRAMOS } from '../src/lib/planes'
import { cotizarProducto, TARIFA_CAMPUS_CENTAVOS } from '../src/lib/productos'
import { revisarContacto, type ContactoAyuda } from '../src/lib/contactoAyuda'
import type { Database, Role } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'

let n = 0
const paso = (m: string) => console.log(`✓ M113 ${++n}. ${m}`)
const es = textosDe('es')

// ───────────── (a) Respuestas ─────────────
const casos: [string, Tema | null][] = [
  ['¿Cuánto cuesta EDUGRID?', 'precios'], ['cuanto cuesta registrar mi escuela', 'precios'], ['PRECIOS', 'precios'], ['¿Hay prueba gratis?', 'prueba'],
  ['¿Cuánto dura la prueba?', 'prueba'], ['¿Qué incluye el campus virtual?', 'campus'], ['precio del campus', 'campus'], ['¿Cómo registro mi escuela?', 'registro'],
  ['¿Cómo empiezo?', 'registro'], ['piloto fundador', 'fundador'], ['¿Y si pago anual?', 'anual'], ['¿Puedo importar mi Excel?', 'excel'], ['¿Sirve para preparatoria?', 'niveles'],
  ['¿Qué es EDUGRID?', 'que-es'], ['Hola', 'saludo'], ['gracias', 'gracias'], ['How much is it?', 'precios'], ['Is there a free trial?', 'prueba'],
  // Lo que el sitio no afirma, el chat tampoco lo contesta.
  ['¿Mis datos están 100% seguros?', null], ['¿Los certificados tienen validez oficial?', null], ['¿Usa inteligencia artificial?', null], ['¿Está incorporado a la SEP?', null], ['¿Me dan su WhatsApp?', null], ['¿Tienen transporte?', null],
]
for (const [p, t] of casos) assert.equal(temaDe(p, null), t, p)
for (const rol of ['familia', 'alumno', 'docente', 'admin'] as Role[]) assert.equal(temaDe('¿Dónde veo las calificaciones y la tarea?', rol), 'escuela', rol)
assert.deepEqual(['somos 300', '1,200 alumnos', '45', 'tengo 80 estudiantes, ¿cuánto pago?', 'son 30 días', '6691234567', '0', 'for 90 students'].map(alumnosEn), [300, 1200, 45, 80, null, null, null, 90])
paso(`${casos.length} preguntas llegan a su respuesta; lo que el sitio no afirma se queda sin contestar`)

for (const idioma of ['es', 'en'] as const) {
  const t = textosDe(idioma)
  const precios = respuestaDe('precios', t, idioma, null)
  assert.equal(precios.lista?.length, TRAMOS.length)
  TRAMOS.forEach((x, i) => assert.ok(precios.lista![i]!.endsWith(dinero(x.tarifaCentavos / 100)), precios.lista![i]))
  const p = calcularPrecio(300)
  const c = responder(idioma === 'es' ? 'somos 300 alumnos' : 'we have 300 students', t, idioma, null)
  for (const monto of [p.precioMensual, p.precioAnual, cotizarProducto(300, 'mensual', 'ambos').total]) assert.ok(c.texto.includes(dinero(monto)), `${c.texto} sin ${monto}`)
  assert.ok(respuestaDe('campus', t, idioma, null).texto.includes(dinero(TARIFA_CAMPUS_CENTAVOS / 100)))
}
assert.deepEqual(respuestaDe('precios', es, 'es', null).lista!.map((x) => x.split(': ')[1]), ['$19.90', '$14.00', '$10.00', '$7.00', '$5.00', '$3.50'])
assert.match(respuestaDe('fundador', es, 'es', null).texto, /50\s% de descuento el primer año.*24 meses/)
assert.match(respuestaDe('anual', es, 'es', null).texto, /12 meses.*10 mensualidades/)
assert.match(respuestaDe('prueba', es, 'es', null).texto, /30 días de prueba gratis, sin tarjeta/)
assert.equal(es.layout.eslogan, 'La gestión escolar, en un solo lugar.')
paso('precios, anual, campus, Fundador y prueba con las cifras con que cobra el servidor, en español e inglés')

const PROHIBIDO = /24\s*[/x×]\s*7|100\s?%|segur|secur|\bsafe|validez|oficial|official|garantiz|guarant|®|™|inteligencia artificial|artificial intelligence|whats\s?app|@|\b\d{10}\b|de inmediato|minutos|minutes|horas|hours/i
const TEMAS: Tema[] = [...FRECUENTES, 'fundador', 'anual', 'excel', 'niveles', 'que-es', 'escuela', 'saludo', 'gracias']
for (const idioma of ['es', 'en'] as const) {
  const todo = JSON.stringify([ayudaDe(idioma), ...TEMAS.flatMap((x) => [null, 'admin', 'docente', 'familia', 'alumno'].map((r) => respuestaDe(x, textosDe(idioma), idioma, r as Role | null)))], (_k, v: unknown) => (typeof v === 'function' ? String(v) : v))
  assert.ok(!PROHIBIDO.test(todo), `el chat (${idioma}) dice «${PROHIBIDO.exec(todo)?.[0]}»`)
}
for (const x of TEMAS) for (const e of respuestaDe(x, es, 'es', 'familia').enlaces ?? []) assert.ok(!['/registro-escuela', '/demo'].includes(e.a), 'con sesión no se ofrece el registro')
paso('sin promesas, sin ®, sin IA y sin correo, teléfono ni WhatsApp inventados')

// ───────────── (b) Contactos ─────────────
const bueno = { nombre: 'Persona de prueba', escuela: 'Colegio de prueba', correo: 'persona@example.com', telefono: '', mensaje: '¿Tienen transporte?' }
const falta = (c: object) => revisarContacto({ ...bueno, ...c }).falta
assert.deepEqual(
  [falta({}), falta({ nombre: ' ' }), falta({ escuela: '' }), falta({ correo: '' }), falta({ correo: 'x@y' }), falta({ correo: '', telefono: '669 123 4567' }), falta({ telefono: '123' }), falta({ telefono: '669-llámame-1234567' }), falta({ mensaje: 'x'.repeat(501) }), falta({ nombre: 7 })],
  [null, 'nombre', 'escuela', 'medio', 'correo', null, 'telefono', 'telefono', 'mensaje', 'nombre'],
)
assert.equal(revisarContacto({ ...bueno, nombre: ' Ana\u0000\n  Luz ' }).datos.nombre, 'Ana Luz')

const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let ahora = Date.parse('2026-12-31T16:00:00Z')
const ADMIN = 'plataforma.m113@example.com'
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database,
  variables: { EDUGRID_ADMINS_PLATAFORMA: ADMIN, EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m113-inventada-012345678' },
  ahora: () => new Date(ahora),
}
console.warn = console.error = () => undefined
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-') ? undefined : log(...a))
const pedir = async <T = Record<string, unknown>>(accion: string, o: { cuerpo?: unknown; token?: string; pase?: string; ip?: string; headers?: Record<string, string> } = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 Firefox/140.0', 'sec-fetch-site': 'same-origin', 'x-forwarded-for': o.ip ?? '10.1.1.1', ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.pase ? { 'x-edugrid-pase': o.pase } : {}), ...o.headers }
  const r = await manejarCuenta(new Request(`https://edugrid.test/api/cuenta/${accion}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const total = async () => Number((await pg.query<{ n: number }>('select count(*)::int as n from "contactos_ayuda"')).rows[0]!.n)

assert.equal((await pedir('contacto-ayuda', { cuerpo: bueno })).status, 201)
assert.equal(await total(), 1)
const malo = await pedir('contacto-ayuda', { cuerpo: { ...bueno, correo: '', telefono: '' } })
assert.deepEqual([malo.status, malo.body.error?.startsWith('Escribe tu correo o tu teléfono')], [400, true])
assert.equal((await pedir('contacto-ayuda', { cuerpo: bueno, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
assert.equal((await pedir('contacto-ayuda', { cuerpo: { ...bueno, sitio: 'http://spam.example' } })).status, 201)
assert.equal(await total(), 1, 'otros sitios y el campo trampa no guardan nada')
paso('guarda el contacto válido; rechaza el incompleto y el de otro sitio; el campo trampa no guarda nada')

for (let i = 1; i < TOPES.contactoIp.tope; i++) assert.equal((await pedir('contacto-ayuda', { cuerpo: bueno })).status, 201)
assert.equal((await pedir('contacto-ayuda', { cuerpo: bueno })).status, 429)
assert.equal((await pedir('contacto-ayuda', { cuerpo: { ...bueno, nombre: 'Otra persona' }, ip: '10.1.1.2' })).status, 201)
paso(`tope de ${TOPES.contactoIp.tope} contactos por hora desde una misma red, sin afectar a las demás`)

const como = (contexto: Record<string, string>, text: string) => enContexto(ejecutor, contexto, [{ text }]).then((r) => r[0] ?? [], () => 'negado' as const)
assert.deepEqual(await como({}, 'select * from "contactos_ayuda"'), [])
assert.deepEqual(await como({ 'edugrid.contactos': 'si' }, 'select * from "contactos_ayuda"'), [], 'quien deja sus datos no lee los demás')
assert.deepEqual(await como({ 'edugrid.contactos': 'si' }, 'delete from "contactos_ayuda" returning id'), [])
assert.equal(await como({}, `insert into "contactos_ayuda" (id, nombre, escuela, correo) values ('x', 'x', 'x', 'x@example.com')`), 'negado')

const alta = async (correo: string) =>
  (await pedir<SesionPublica>('registro', { cuerpo: { aceptaTerminos: true, escuela: { nombre: `Colegio ${correo[0]} (prueba)`, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: 'Dirección (prueba)', correo, contrasena: 'Ayuda-2026-ok' } } })).body.token
const token = await alta(ADMIN)
const otra = await alta('direccion.m113@example.com')
assert.equal((await pedir('plataforma-contactos')).status, 401)
assert.equal((await pedir('plataforma-contactos', { token: otra })).status, 403)
assert.equal((await pedir('plataforma-contactos', { token })).status, 403, 'sin segundo factor no se ven')
const { secreto } = (await pedir<{ secreto: string }>('plataforma-2fa-alta', { cuerpo: {}, token })).body
const { pase } = (await pedir<{ pase: string }>('plataforma-2fa-activar', { cuerpo: { codigo: codigoActual(secreto, new Date(ahora)) }, token })).body
const ver = async () => (await pedir<{ contactos: ContactoAyuda[]; pendientes: number }>('plataforma-contactos', { token, pase })).body
ahora += 1000
let lista = await ver()
assert.equal(lista.pendientes, TOPES.contactoIp.tope + 1)
const uno = lista.contactos.find((c) => c.nombre === 'Otra persona')!
assert.deepEqual([uno.escuela, uno.correo, uno.mensaje, uno.atendido], [bueno.escuela, bueno.correo, bueno.mensaje, null])
assert.equal((await pedir('plataforma-contacto', { token: otra, cuerpo: { id: uno.id, accion: 'borrar' } })).status, 403)
assert.equal((await pedir('plataforma-contacto', { token, pase, cuerpo: { id: uno.id, accion: 'otra' } })).status, 400)
assert.equal((await pedir('plataforma-contacto', { token, pase, cuerpo: { id: uno.id, accion: 'atendido' } })).status, 200)
lista = await ver()
assert.equal(lista.pendientes, TOPES.contactoIp.tope)
assert.equal(lista.contactos.at(-1)!.id, uno.id, 'los atendidos van al final')
assert.equal((await pedir('plataforma-contacto', { token, pase, cuerpo: { id: uno.id, accion: 'borrar' } })).status, 200)
assert.equal((await pedir('plataforma-contacto', { token, pase, cuerpo: { id: uno.id, accion: 'borrar' } })).status, 404)
assert.equal(await total(), TOPES.contactoIp.tope)
const bitacora = JSON.stringify((await pg.query(`select accion, detalle from "bitacora_plataforma"`)).rows)
assert.ok(bitacora.includes('contacto-borrar') && !bitacora.includes('Otra persona') && !bitacora.includes('persona@example.com'))
paso('solo el panel de la plataforma, con segundo factor, los lee, los marca y los borra; la bitácora no lleva los datos')
