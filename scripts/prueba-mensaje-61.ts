/**
 * Mensaje 61 — cotizador público y solicitud de prueba gratuita, con Postgres en memoria (PGlite) y la API real.
 * Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-61.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-61.mjs && node node_modules/.tmp/prueba-mensaje-61.mjs
 *   1. Cifras del cotizador para 50, 100, 250, 500 y 1,000 alumnos en los tres escenarios, contra la escalera escrita
 *      a mano en el mensaje (no contra el código): mensual, anual y por alumno, más el Piloto Fundador.
 *   2. El cotizador usa la misma función que cobra (cotizarProducto): misma cifra en todos los casos de 1 a 1,200.
 *   3. Solicitud: se guarda con fecha y estado «nueva»; campos inválidos y sin consentimiento → 400 con el campo;
 *      campo trampa → «ok» sin guardar; más de 3 por correo en 24 h → 429.
 *   4. Lista: sin sesión 401, con sesión de una escuela cualquiera 403, administración de la plataforma 200.
 *   5. RLS: con el rol de la app y sin «edugrid.plataforma» la tabla no deja leer nada.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, type Entorno } from '../api/_lib/http'
import { puedeUsarRol, ROL_APP } from '../api/_lib/esquema'
import { cotizacionPublica } from '../src/lib/cotizador'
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

// ── 3 a 5. API con PGlite ──
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const ADMIN = 'plataforma.m61@example.com'
const variables: Record<string, string | undefined> = { EDUGRID_SIMULAR_PRUEBA: 'si', EDUGRID_ADMINS_PLATAFORMA: ADMIN }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date('2026-12-13T16:00:00Z') }
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
type Resp<T> = { status: number; body: T & { error?: string; campo?: string } }
const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, token?: string): Promise<Resp<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`https://edugrid.test/api/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string; campo?: string } }
}

const base = { escuela: 'Colegio Prueba Mensaje 61', nivel: 'primaria', alumnos: 250, nombre: 'Laura Prueba', correo: 'laura.m61@example.com', telefono: '55 1234 5678', mensaje: 'Queremos probar calificaciones.', escenario: 'ambos', consentimiento: true }
const r1 = await cuenta<{ ok: boolean; id: string; estado: string }>('solicitud-prueba', base)
assert.equal(r1.status, 201, JSON.stringify(r1.body))
assert.equal(r1.body.estado, 'nueva')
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
const trampa = await cuenta<{ id: string }>('solicitud-prueba', { ...base, correo: 'robot@example.com', sitio: 'https://spam.example.com' })
assert.equal(trampa.status, 201)
assert.equal(trampa.body.id, 'descartada')
assert.equal((await cuenta('solicitud-prueba', base)).status, 201)
assert.equal((await cuenta('solicitud-prueba', { ...base, correo: 'LAURA.m61@example.com ' })).status, 201)
const repetida = await cuenta<{ repetida: boolean }>('solicitud-prueba', base)
assert.equal(repetida.status, 429)
assert.equal(repetida.body.repetida, true)
ok('solicitud guardada con estado «nueva»; inválidas y sin consentimiento → 400 con el campo; trampa no guarda; 4.ª del mismo correo en 24 h → 429')

const sinSesion = await cuenta('plataforma-solicitudes')
assert.equal(sinSesion.status, 401)
const registrar = async (correo: string) => {
  const r = await cuenta<SesionPublica>('registro', { escuela: { nombre: `Escuela ${correo}`, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: 'Dirección Prueba', correo, contrasena: 'Prueba-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body.token
}
const escuela = await registrar('direccion.m61@example.com')
const ajena = await cuenta('plataforma-solicitudes', undefined, escuela)
assert.equal(ajena.status, 403)
assert.ok(!JSON.stringify(ajena.body).includes('laura'), 'la respuesta 403 no trae datos')
const plataforma = await registrar(ADMIN)
const lista = await cuenta<{ solicitudes: SolicitudGuardada[]; nuevas: number }>('plataforma-solicitudes', undefined, plataforma)
assert.equal(lista.status, 200, JSON.stringify(lista.body))
assert.equal(lista.body.solicitudes.length, 3)
assert.equal(lista.body.nuevas, 3)
const s = lista.body.solicitudes.find((x) => x.id === r1.body.id)
assert.ok(s)
assert.equal(s.estado, 'nueva')
assert.equal(s.creada, '2026-12-13T16:00:00.000Z')
assert.equal(s.escuela, base.escuela)
assert.equal(s.alumnos, 250)
assert.equal(s.escenario, 'ambos')
assert.equal(s.consentimiento, true)
assert.ok(!lista.body.solicitudes.some((x) => x.correo === 'robot@example.com'))
ok('lista: sin sesión 401, escuela cualquiera 403 sin datos, administración de la plataforma 200 con fecha y estado')

if (await puedeUsarRol(ejecutor)) {
  const [, sinPermiso] = await ejecutor.transaccion([{ text: `set local role ${ROL_APP}` }, { text: 'select count(*)::int as n from "solicitudes_prueba"' }])
  assert.equal(Number(sinPermiso?.[0]?.n), 0)
  const [, , conPermiso] = await ejecutor.transaccion([{ text: `select set_config('edugrid.plataforma', 'si', true)` }, { text: `set local role ${ROL_APP}` }, { text: 'select count(*)::int as n from "solicitudes_prueba"' }])
  assert.equal(Number(conPermiso?.[0]?.n), 3)
  await assert.rejects(ejecutor.transaccion([{ text: `set local role ${ROL_APP}` }, { text: `insert into "solicitudes_prueba" (id, data, estado) values ('sol-x', '{}'::jsonb, 'contactada')` }]))
  ok('RLS: con el rol de la app y sin permiso de plataforma no se lee ninguna solicitud ni se inserta otra que no sea «nueva»')
} else log('  (PGlite sin rol de la app: se omite la revisión directa de RLS)')

log(`Mensaje 61: ${pasos} pasos sin errores.`)
