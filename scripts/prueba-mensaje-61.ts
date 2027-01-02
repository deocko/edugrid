/**
 * Mensaje 61 — cotizador público y solicitud de prueba gratuita, con Postgres en memoria (PGlite) y la API real.
 * Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-61.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-61.mjs && node node_modules/.tmp/prueba-mensaje-61.mjs
 *   1. Cifras del cotizador para 50, 100, 250, 500 y 1,000 alumnos en los tres escenarios, contra la escalera escrita
 *      a mano en el mensaje (no contra el código): mensual, anual y por alumno, más el Piloto Fundador.
 *   2. El cotizador usa la misma función que cobra (cotizarProducto): misma cifra en todos los casos de 1 a 1,200.
 *   3. Solicitud: se guarda con fecha y estado «nueva»; campos inválidos y sin consentimiento → 400 con el campo;
 *      campo trampa → «ok» sin guardar; más de 3 por correo en 24 h o de 10 por IP en una hora → 429; otro sitio → 403.
 *   4. Lista: sin sesión 401, otra escuela 403, plataforma sin segundo factor 403 y con él 200; queda en la bitácora sin datos.
 *   5. RLS: con el rol de la app y sin «edugrid.plataforma» la tabla no deja leer nada.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, type Entorno } from '../api/_lib/http'
import { MIGRACIONES, puedeUsarRol, ROL_APP } from '../api/_lib/esquema'
import { TOPES } from '../api/_lib/limites'
import { codigoActual } from '../api/_lib/plataforma'
import { cotizacionPublica } from '../src/lib/cotizador'
import { cotizadorEn, cotizadorEs } from '../src/lib/idiomaCotizador'
import { cotizarProducto } from '../src/lib/productos'
import type { Database } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import type { SolicitudGuardada } from '../src/lib/solicitudPrueba'

const log = console.log
let pasos = 0
const ok = (m: string) => log(`✓ M61 ${++pasos}. ${m}`)
log('Mensaje 61: cotizador público y solicitud de prueba')

// ── 1. Cifras contra la escalera del mensaje, calculada aquí a mano (centavos) ──
const TRAMOS: [number, number, number][] = [
  [1, 50, 1990],
  [51, 150, 1400],
  [151, 300, 1000],
  [301, 500, 700],
  [501, 900, 500],
  [901, Infinity, 350],
]
const gestionMensualC = (n: number) => TRAMOS.reduce((s, [a, b, c]) => s + (n >= a ? (Math.min(n, b) - a + 1) * c : 0), 0)
const esperado = (n: number, e: 'base' | 'ambos' | 'campus') => {
  const g = e === 'campus' ? 0 : gestionMensualC(n)
  const c = e === 'base' ? 0 : n * 350
  return {
    mensual: (g + c) / 100,
    anual: (g * 10 + c * 12) / 100,
    porAlumno: Math.round((g + c) / n) / 100,
    fundadorMensual: e === 'campus' ? null : (g / 2 + c) / 100,
    fundadorAnual: e === 'campus' ? null : ((g * 10) / 2 + c * 12) / 100,
  }
}
const TABLA: Record<number, Record<'base' | 'ambos' | 'campus', [number, number, number]>> = {
  // [mensual, anual, por alumno] escritos a mano desde la escalera del mensaje, IVA incluido.
  50: { base: [995, 9950, 19.9], ambos: [1170, 12050, 23.4], campus: [175, 2100, 3.5] },
  100: { base: [1695, 16950, 16.95], ambos: [2045, 21150, 20.45], campus: [350, 4200, 3.5] },
  250: { base: [3395, 33950, 13.58], ambos: [4270, 44450, 17.08], campus: [875, 10500, 3.5] },
  500: { base: [5295, 52950, 10.59], ambos: [7045, 73950, 14.09], campus: [1750, 21000, 3.5] },
  1000: { base: [7645, 76450, 7.65], ambos: [11145, 118450, 11.15], campus: [3500, 42000, 3.5] },
}
const filas: string[] = []
for (const [nTexto, porEscenario] of Object.entries(TABLA)) {
  const n = Number(nTexto)
  for (const e of ['base', 'ambos', 'campus'] as const) {
    const q = cotizacionPublica(n, e)
    const x = esperado(n, e)
    const [m, a, p] = porEscenario[e]
    assert.deepEqual([x.mensual, x.anual, x.porAlumno], [m, a, p], `tabla a mano ${n} ${e}`)
    assert.deepEqual([q.lista.mensual, q.lista.anual, q.lista.porAlumno], [m, a, p], `cotizador ${n} ${e}`)
    assert.equal(q.fundador?.mensual ?? null, x.fundadorMensual, `fundador mensual ${n} ${e}`)
    assert.equal(q.fundador?.anual ?? null, x.fundadorAnual, `fundador anual ${n} ${e}`)
    filas.push(`  ${String(n).padStart(5)} ${e.padEnd(6)} mensual ${m.toFixed(2).padStart(9)} · anual ${a.toFixed(2).padStart(10)} · por alumno ${p.toFixed(2).padStart(5)} · Fundador ${q.fundador ? `${q.fundador.mensual.toFixed(2)} / ${q.fundador.anual.toFixed(2)}` : 'no aplica'}`)
  }
}
log(filas.join('\n'))
ok('50, 100, 250, 500 y 1,000 alumnos en los tres escenarios coinciden con la escalera del mensaje (y el Fundador solo en gestión)')

// ── 2. Misma cifra que el cobro ──
for (let n = 1; n <= 1200; n++)
  for (const e of ['base', 'ambos', 'campus'] as const) {
    const q = cotizacionPublica(n, e)
    assert.equal(q.lista.mensual, cotizarProducto(n, 'mensual', e).total)
    assert.equal(q.lista.anual, cotizarProducto(n, 'anual', e).total)
    const x = esperado(n, e)
    assert.equal(q.lista.mensual, x.mensual, `${n} ${e}`)
    assert.equal(q.lista.anual, x.anual, `${n} ${e}`)
  }
ok('de 1 a 1,200 alumnos el cotizador da lo mismo que cotizarProducto (lo que cobra el servidor) y que la escalera')

// ── Textos: cifras de la escalera y nada que no se pueda prometer ──
for (const [a, b, c] of TRAMOS) for (const t of [cotizadorEs, cotizadorEn]) assert.ok(t.escaleraTexto.includes(`$${(c / 100).toFixed(2)}`) && t.escaleraTexto.includes(String(b === Infinity ? a : b)), `${t.escaleraTexto}: falta ${a}`)
assert.match(cotizadorEs.escaleraTexto, /los primeros 50 a \$19\.90, del 51 al 150 a \$14\.00, del 151 al 300 a \$10\.00, del 301 al 500 a \$7\.00, del 501 al 900 a \$5\.00 y del 901 en adelante a \$3\.50, al mes e IVA incluido\. El campus virtual cuesta \$3\.50 por alumno/)
assert.match(cotizadorEs.anualAmbos, /10 mensualidades por 12 meses\. Campus: 12 meses/)
assert.match(cotizadorEs.fundadorTexto, /^50\s% de descuento el primer año en la gestión escolar/)
const PROHIBIDO = /24\s*[/x×]\s*7|100\s?%|segur[oa]|seguridad|secur|\bsafe|validez|oficial|official|garantiz|guarant|factura|invoice|®|™|whats\s?app|@|\b\d{10}\b|pronto|\bsoon\b|de inmediato|horario|minutos|horas|hours|Diego/i
for (const t of [cotizadorEs, cotizadorEn]) {
  const todo = JSON.stringify(t, (_k, v: unknown) => (typeof v === 'function' ? String(v) : v))
  assert.ok(!PROHIBIDO.test(todo), `el cotizador dice «${PROHIBIDO.exec(todo)?.[0]}»`)
}
ok('textos en español e inglés: cifras de la escalera vigente, sin promesas, sin ® y sin datos de contacto inventados')

// ── 3 a 5. API con PGlite ──
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const ADMIN = 'plataforma.m61@example.com'
const variables: Record<string, string | undefined> = { EDUGRID_SIMULAR_PRUEBA: 'si', EDUGRID_ADMINS_PLATAFORMA: ADMIN, EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m61-inventada-0123456789' }
let ahora = Date.parse('2026-12-31T16:00:00Z')
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(ahora) }
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
type Resp<T> = { status: number; body: T & { error?: string; campo?: string } }
const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, o: { token?: string; pase?: string; ip?: string; sitio?: string } = {}): Promise<Resp<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 Firefox/140.0', 'sec-fetch-site': o.sitio ?? 'same-origin', 'x-forwarded-for': o.ip ?? '10.61.0.1' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  const r = await manejarCuenta(new Request(`https://edugrid.test/api/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string; campo?: string } }
}
const total = async () => Number((await pg.query<{ n: number }>('select count(*)::int as n from "solicitudes_prueba"')).rows[0]!.n)

const base = { escuela: 'Colegio Prueba Mensaje 61', nivel: 'primaria', alumnos: 250, nombre: 'Laura Prueba', correo: 'laura.m61@example.com', telefono: '55 1234 5678', mensaje: 'Queremos probar calificaciones.', escenario: 'ambos', consentimiento: true }
const r1 = await cuenta<{ ok: boolean }>('solicitud-prueba', base)
assert.equal(r1.status, 201, JSON.stringify(r1.body))
assert.deepEqual([r1.body.ok, await total()], [true, 1])
// El cotizador es la migración 27: la 21 quedó sin usar y las anteriores conservan su número.
assert.deepEqual(MIGRACIONES.map((m) => m.version), [...Array.from({ length: 20 }, (_, i) => i + 1), 22, 23, 24, 25, 26, 27, 28])
for (const [campo, cambio] of [
  ['escuela', { escuela: ' ' }],
  ['nivel', { nivel: 'kinder' }],
  ['alumnos', { alumnos: 0 }],
  ['alumnos', { alumnos: 12.5 }],
  ['nombre', { nombre: '' }],
  ['correo', { correo: 'sin-arroba' }],
  ['telefono', { telefono: '123' }],
  ['mensaje', { mensaje: 'x'.repeat(1001) }],
  ['consentimiento', { consentimiento: false }],
  ['consentimiento', { consentimiento: 'si' }],
] as const) {
  const r = await cuenta('solicitud-prueba', { ...base, correo: `otro.${campo}@example.com`, ...cambio })
  assert.equal(r.status, 400, `${campo}: ${JSON.stringify(r.body)}`)
  assert.equal(r.body.campo, campo)
}
const trampa = await cuenta('solicitud-prueba', { ...base, correo: 'robot@example.com', sitio: 'https://spam.example.com' })
assert.equal(trampa.status, 201)
assert.deepEqual(trampa.body, r1.body, 'la trampa responde igual que una solicitud buena')
assert.equal((await cuenta('solicitud-prueba', { ...base, correo: 'x@example.com' }, { sitio: 'cross-site' })).status, 403)
assert.equal(await total(), 1)
assert.equal((await cuenta('solicitud-prueba', { ...base, nombre: 'Laura\u0000Prueba', mensaje: 'Uno\u0000\ndos' })).status, 201)
assert.equal((await cuenta('solicitud-prueba', { ...base, correo: 'LAURA.m61@example.com ' })).status, 201)
const repetida = await cuenta<{ repetida: boolean }>('solicitud-prueba', base)
assert.equal(repetida.status, 429)
assert.equal(repetida.body.repetida, true)
// Tope por IP: ya van 4 de 10 (las inválidas, la trampa y otro sitio no cuentan). Otra red sigue pudiendo.
for (let i = 4; i < TOPES.solicitudIp.tope; i++) assert.equal((await cuenta('solicitud-prueba', { ...base, correo: `ip${i}@example.com` })).status, 201)
assert.equal((await cuenta('solicitud-prueba', { ...base, correo: 'ip-extra@example.com' })).status, 429)
assert.equal((await cuenta('solicitud-prueba', { ...base, correo: 'otra-red@example.com' }, { ip: '10.61.0.2' })).status, 201)
const GUARDADAS = 3 + (TOPES.solicitudIp.tope - 4) + 1
assert.equal(await total(), GUARDADAS)
ok('solicitud guardada con estado «nueva»; inválidas y sin consentimiento → 400 con el campo; trampa no guarda; 4.ª del mismo correo en 24 h y 11.ª de la misma red en una hora → 429; otro sitio → 403')

const sinSesion = await cuenta('plataforma-solicitudes')
assert.equal(sinSesion.status, 401)
const registrar = async (correo: string) => {
  const r = await cuenta<SesionPublica>('registro', { escuela: { nombre: `Escuela ${correo}`, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: 'Dirección Prueba', correo, contrasena: 'Prueba-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body.token
}
const token = await registrar('direccion.m61@example.com')
const ajena = await cuenta('plataforma-solicitudes', undefined, { token })
assert.equal(ajena.status, 403)
const plataforma = await registrar(ADMIN)
const sinFactor = await cuenta<{ segundoFactor: string }>('plataforma-solicitudes', undefined, { token: plataforma })
assert.deepEqual([sinFactor.status, sinFactor.body.segundoFactor], [403, 'requerido'], 'sin segundo factor no se ven')
assert.ok(!JSON.stringify([ajena.body, sinFactor.body]).includes('laura'), 'la respuesta 403 no trae datos')
const { secreto } = (await cuenta<{ secreto: string }>('plataforma-2fa-alta', {}, { token: plataforma })).body
const { pase } = (await cuenta<{ pase: string }>('plataforma-2fa-activar', { codigo: codigoActual(secreto, new Date(ahora)) }, { token: plataforma })).body
assert.equal((await cuenta('plataforma-solicitudes', undefined, { token, pase })).status, 403, 'el pase de otra persona no sirve')
ahora += 1000
const lista = await cuenta<{ solicitudes: SolicitudGuardada[]; nuevas: number }>('plataforma-solicitudes', undefined, { token: plataforma, pase })
assert.equal(lista.status, 200, JSON.stringify(lista.body))
assert.deepEqual([lista.body.solicitudes.length, lista.body.nuevas], [GUARDADAS, GUARDADAS])
const suyas = lista.body.solicitudes.filter((x) => x.correo === base.correo)
assert.equal(suyas.length, 3)
for (const s of suyas) assert.deepEqual([s.estado, s.creada, s.escuela, s.alumnos, s.escenario, s.consentimiento], ['nueva', '2026-12-31T16:00:00.000Z', base.escuela, 250, 'ambos', true])
assert.ok(suyas.some((s) => s.nombre === 'Laura Prueba' && s.mensaje === 'Uno \ndos'), 'los caracteres de control no se guardan')
assert.ok(!lista.body.solicitudes.some((x) => x.correo === 'robot@example.com'))
const bitacora = JSON.stringify((await pg.query('select accion, detalle from "bitacora_plataforma"')).rows)
assert.ok(bitacora.includes('"solicitudes"') && !/laura|Colegio Prueba/i.test(bitacora), 'la consulta queda en la bitácora, sin datos')
// Los contactos del chat de ayuda (Mensaje 113) siguen aparte y con el mismo pase.
assert.equal((await cuenta('plataforma-contactos', undefined, { token: plataforma, pase })).status, 200)
ok('lista: sin sesión 401, otra escuela 403, plataforma sin segundo factor 403 y con él 200; la consulta queda en la bitácora sin datos')

if (await puedeUsarRol(ejecutor)) {
  const [, sinPermiso] = await ejecutor.transaccion([{ text: `set local role ${ROL_APP}` }, { text: 'select count(*)::int as n from "solicitudes_prueba"' }])
  assert.equal(Number(sinPermiso?.[0]?.n), 0)
  const [, , conPermiso] = await ejecutor.transaccion([{ text: `select set_config('edugrid.plataforma', 'si', true)` }, { text: `set local role ${ROL_APP}` }, { text: 'select count(*)::int as n from "solicitudes_prueba"' }])
  assert.equal(Number(conPermiso?.[0]?.n), GUARDADAS)
  await assert.rejects(ejecutor.transaccion([{ text: `set local role ${ROL_APP}` }, { text: `insert into "solicitudes_prueba" (id, data, estado) values ('sol-x', '{}'::jsonb, 'contactada')` }]))
  ok('RLS: con el rol de la app y sin permiso de plataforma no se lee ninguna solicitud ni se inserta otra que no sea «nueva»')
} else log('  (PGlite sin rol de la app: se omite la revisión directa de RLS)')

log(`Mensaje 61: ${pasos} pasos sin errores.`)
