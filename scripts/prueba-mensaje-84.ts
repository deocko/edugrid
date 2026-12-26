/**
 * Mensaje 84: contador de visitas del sitio público. El servidor suma de una en una, no guarda IP ni datos personales,
 * no cuenta robots ni otros sitios y frena los abusos; el navegador cuenta una vez por sesión y falla en silencio.
 * Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarVisitas, type Entorno } from '../api/_lib/http'
import { enContexto, enEscuela } from '../api/_lib/servicio'
import { esRobot, TOPE_POR_MINUTO } from '../api/_lib/visitas'
import { textosDe } from '../src/lib/idioma'
import type { Database } from '../src/data/types'

let pasos = 0
const ok = (m: string) => console.log(`✓ M84 ${++pasos}. ${m}`)
console.error = () => undefined

const db = ejecutorPglite(new PGlite())
let ahora = new Date('2026-12-26T18:00:20Z')
let consultas = 0
const entorno: Entorno = {
  ejecutor: () => {
    consultas++
    return db
  },
  semilla: () => ({}) as Database,
  variables: {},
  ahora: () => ahora,
}
const URL_API = 'https://edugrid.mx/api/visitas'
const CHROME = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
const NAVEGADOR = { 'user-agent': CHROME, origin: 'https://edugrid.mx', 'sec-fetch-site': 'same-origin', 'x-forwarded-for': '203.0.113.77' }
const pedir = async (method: string, headers: Record<string, string> = NAVEGADOR, e = entorno) => {
  const r = await manejarVisitas(new Request(URL_API, { method, headers }), e)
  return { status: r.status, cache: r.headers.get('cache-control'), cookie: r.headers.get('set-cookie'), body: (await r.json()) as { total?: number | null; contada?: boolean; error?: string } }
}

// 1. Suma y lectura.
assert.deepEqual((await pedir('GET')).body, { total: 0 })
assert.deepEqual((await pedir('POST')).body, { total: 1, contada: true })
assert.deepEqual((await pedir('POST')).body, { total: 2, contada: true })
const lectura = await pedir('GET')
assert.deepEqual(lectura.body, { total: 2 })
assert.match(lectura.cache ?? '', /s-maxage=60/)
assert.equal(lectura.cookie, null)
assert.equal((await pedir('POST')).cookie, null)
ok('POST suma de una en una, GET solo lee y ninguno pone cookies')

// 2. Qué queda guardado: una fila con cuatro columnas, sin rastro de quien visita.
const columnas = await db.consulta(`select column_name as c from information_schema.columns where table_name = 'visitas_publicas' order by ordinal_position`)
assert.deepEqual(columnas.map((x) => x.c), ['id', 'total', 'minuto', 'en_minuto'])
const filas = await db.consulta('select * from "visitas_publicas"')
assert.equal(filas.length, 1)
assert.equal(new Date(String(filas[0].minuto)).toISOString(), '2026-12-26T18:00:00.000Z', 'la hora se guarda redondeada al minuto')
assert.ok(!/203\.0\.113|Mozilla|Android/.test(JSON.stringify(filas)))
assert.equal((await db.consulta('select count(*)::int as n from "registro_errores"'))[0].n, 0)
ok('se guarda una sola fila (id, total, minuto, en_minuto): sin IP, navegador ni página')

// 3. Robots y otros sitios: ni suman ni tocan la base.
consultas = 0
const sinOrigen = { 'user-agent': CHROME }
for (const h of [
  { ...NAVEGADOR, 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
  { ...NAVEGADOR, 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/143.0.0.0 Safari/537.36' },
  { ...NAVEGADOR, 'user-agent': 'curl/8.5.0' },
  { ...NAVEGADOR, 'user-agent': '' },
  { ...NAVEGADOR, origin: 'https://otro.example', 'sec-fetch-site': 'cross-site' },
  { ...sinOrigen, origin: 'https://otro.example' },
  sinOrigen,
])
  assert.deepEqual((await pedir('POST', h)).body, { total: null, contada: false })
assert.equal(consultas, 0)
assert.equal((await pedir('GET')).body.total, 3)
assert.equal((await pedir('POST', { ...sinOrigen, origin: 'https://edugrid.mx' })).body.contada, true, 'navegador antiguo, sin sec-fetch-site')
for (const real of [CHROME, CHROME.replace('Android 15', 'Android 15; CUBOT X90'), 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0'])
  assert.equal(esRobot(real), false, real)
ok('los robots y las peticiones de otros sitios no suman ni consultan la base; los navegadores reales sí')

// 4. Tope por minuto.
ahora = new Date('2026-12-26T18:01:00Z')
const antes = (await pedir('GET')).body.total!
const rafaga = await Promise.all(Array.from({ length: TOPE_POR_MINUTO + 15 }, () => pedir('POST')))
assert.equal(rafaga.filter((x) => x.body.contada).length, TOPE_POR_MINUTO)
assert.equal(rafaga.at(-1)!.body.total, antes + TOPE_POR_MINUTO, 'pasado el tope se sigue mostrando el total')
ahora = new Date('2026-12-26T18:02:00Z')
assert.deepEqual((await pedir('POST')).body, { total: antes + TOPE_POR_MINUTO + 1, contada: true })
ok(`una ráfaga suma como máximo ${TOPE_POR_MINUTO} por minuto y al minuto siguiente vuelve a contar`)

// 5. Aislamiento: desde una escuela no se cambia, y nadie agrega ni borra la fila.
const total = (await pedir('GET')).body.total
await enEscuela(db, 'demo', [{ text: 'update "visitas_publicas" set total = 0' }])
await enContexto(db, { 'edugrid.visitas': 'si' }, [{ text: 'delete from "visitas_publicas"' }])
await assert.rejects(enContexto(db, { 'edugrid.visitas': 'si' }, [{ text: `insert into "visitas_publicas" (id) values ('sitio')` }]))
assert.equal((await pedir('GET')).body.total, total)
ok('RLS: una sesión de escuela no cambia el contador y nadie agrega ni borra su fila')

// 6. Falla del servidor: 500 sin detalles; método no admitido: 405.
const roto = await pedir('POST', NAVEGADOR, { ...entorno, ejecutor: () => { throw new Error('connection terminated') } })
assert.equal(roto.status, 500)
assert.ok(!/terminated/.test(roto.body.error ?? ''))
assert.equal((await pedir('DELETE')).status, 405)
ok('si la base falla, responde un error sin detalles')

// 7. Texto en español e inglés.
assert.equal(textosDe('es').inicio.visitas(1234), 'Visitas: 1,234')
assert.equal(textosDe('en').inicio.visitas(1234567), 'Visits: 1,234,567')
ok('«Visitas: 1,234» y «Visits: 1,234,567»')
