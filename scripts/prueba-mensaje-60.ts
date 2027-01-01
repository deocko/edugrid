/**
 * Mensaje 60 — separar la base de pruebas de la de producción (F7). Corre en `npm run prueba:api`.
 *   A. La guarda: una vista previa con la base de producción, o SIN EDUGRID_BASE_PRODUCCION, se detiene.
 *      Producción sigue igual (con o sin la variable); sin ella solo hay alerta crítica en /api/salud.
 *   B. Bloqueada no escribe nada: ni una sola consulta llega a la base (datos, cuenta, registro, salud).
 *   C. /api/salud dice el entorno, la huella y la separación, también si está bloqueada; el host (sin usuario ni
 *      contraseña) solo con el token de monitoreo.
 *   D. El servidor real (`npm run servidor`) con EDUGRID_ENTORNO=preview y la base de producción: 503 con código.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { BASE_PRODUCCION_EN_VISTA_PREVIA, BASE_SIN_COMPROBAR, baseParaSalud, elegirBase } from '../api/_lib/base'
import { FaltaConfiguracion, type Ejecutor } from '../api/_lib/db'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import { ejecutorPglite } from '../servidor/pglite'
import type { Database } from '../src/data/types'

let pasos = 0
const ok = (m: string) => console.log(`✓ M60-${++pasos}. ${m}`)
console.log('Mensaje 60: base de pruebas separada de producción')

const PROD = 'postgresql://usuario:SECRETO-PROD@ep-prod-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
const PREV = 'postgresql://usuario:SECRETO-PREV@ep-prev-654321-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
const MARCA = 'ep-prod-123456'
const sinSecretos = (t: string) => !t.includes('SECRETO') && !t.includes('postgresql://')

// ───────────── A. La guarda ─────────────
const codigoDe = (v: Record<string, string | undefined>) => {
  try {
    elegirBase(v)
    return 'conecta'
  } catch (e) {
    assert.ok(e instanceof FaltaConfiguracion)
    return e.codigo ?? 'sin-codigo'
  }
}
// Vista previa: con la base de producción o sin poder comprobarlo, se detiene. Con su propia base, conecta.
assert.equal(codigoDe({ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA }), BASE_PRODUCCION_EN_VISTA_PREVIA)
assert.equal(codigoDe({ VERCEL_ENV: 'preview', DATABASE_URL: PROD }), BASE_SIN_COMPROBAR)
assert.equal(codigoDe({ VERCEL_ENV: 'preview', DATABASE_URL: PREV }), BASE_SIN_COMPROBAR)
assert.equal(codigoDe({ VERCEL_ENV: 'preview', DATABASE_URL: PREV, EDUGRID_BASE_PRODUCCION: MARCA }), 'conecta')
// «Development» de Vercel y un servidor propio declarado como vista previa: igual que la vista previa.
assert.equal(codigoDe({ VERCEL_ENV: 'development', DATABASE_URL: PREV }), BASE_SIN_COMPROBAR)
assert.equal(codigoDe({ EDUGRID_ENTORNO: 'preview', DATABASE_URL: PREV }), BASE_SIN_COMPROBAR)
assert.equal(codigoDe({ EDUGRID_ENTORNO: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA }), BASE_PRODUCCION_EN_VISTA_PREVIA)
// Un valor que no puede ser un endpoint cuenta como si faltara: si no, producción pasaría como «separada».
for (const marca of ['production', 'neondb', 'ep-prod-123456/neondb', 'sí', ' '])
  assert.equal(codigoDe({ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: marca }), BASE_SIN_COMPROBAR, marca)
// Con el «-pooler», el host o la cadena completa se reconoce la misma base.
for (const marca of ['ep-prod-123456-pooler', 'EP-PROD-123456', 'ep-prod-123456-pooler.us-east-2.aws.neon.tech', PROD])
  assert.equal(codigoDe({ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: marca }), BASE_PRODUCCION_EN_VISTA_PREVIA)
// Producción: conecta siempre, como antes (con o sin la variable, coincida o no).
for (const extra of [{ EDUGRID_BASE_PRODUCCION: MARCA }, {}, { EDUGRID_BASE_PRODUCCION: 'ep-otra-000000' }])
  assert.equal(codigoDe({ VERCEL_ENV: 'production', DATABASE_URL: PROD, ...extra }), 'conecta')
assert.equal(codigoDe({ EDUGRID_ENTORNO: 'production', DATABASE_URL: PROD }), 'conecta')
// Servidor local de desarrollo (sin Vercel): sin la variable sigue funcionando para no estorbar las pruebas.
assert.equal(codigoDe({ DATABASE_URL: PREV }), 'conecta')
// El mensaje de error es claro y nunca trae la cadena ni la contraseña.
for (const v of [{ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA }, { VERCEL_ENV: 'preview', DATABASE_URL: PROD }]) {
  const e = (() => {
    try {
      elegirBase(v)
    } catch (x) {
      return x as Error
    }
  })()!
  assert.match(e.message, /se detuvo para no tocar datos reales/)
  assert.match(e.message, /Vercel/)
  assert.ok(sinSecretos(e.message))
}
ok('la vista previa con la base de producción, o sin EDUGRID_BASE_PRODUCCION, se detiene; producción conecta igual que antes')

// ───────────── B. Bloqueada no escribe nada ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const real = ejecutorPglite(pg)
let consultas = 0
const contado: Ejecutor = {
  consulta: (t, p) => (consultas++, real.consulta(t, p)),
  transaccion: (c) => (consultas++, real.transaccion(c)),
}
const TOKEN = 'token-de-salud-de-prueba-m60'
const CON_TOKEN = { headers: { authorization: `Bearer ${TOKEN}` } }
/** Igual que api/_entorno.ts: la guarda corre ANTES de tocar la base; aquí la «base» es PGlite contada. */
const entornoCon = (variables: Record<string, string | undefined>): Entorno => ({
  ejecutor: () => (elegirBase(variables), contado),
  semilla: () => JSON.parse(JSON.stringify(semilla)) as Database,
  variables: { EDUGRID_SIMULAR_PRUEBA: 'si', EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_TOKEN_SALUD: TOKEN, ...variables },
  ahora: () => new Date('2026-12-13T04:00:00Z'),
})
const URL_API = 'https://edugrid.test/api'
const pedir = async (e: Entorno) => {
  const json = { 'content-type': 'application/json', origin: 'https://edugrid.test' }
  const respuestas = [
    await manejarDatos(new Request(`${URL_API}/datos`), e),
    await manejarDatos(new Request(`${URL_API}/datos`, { method: 'POST', headers: json, body: JSON.stringify({ op: 'reiniciar' }) }), e),
    await manejarCuenta(new Request(`${URL_API}/cuenta/registro`, { method: 'POST', headers: json, body: JSON.stringify({ escuela: { nombre: 'Escuela Preview M60' }, admin: { correo: 'm60@prueba.test', clave: 'Clave-de-prueba-60' } }) }), e),
    await manejarCuenta(new Request(`${URL_API}/cuenta/sesion`), e),
    await manejarSalud(new Request(`${URL_API}/salud`), e),
  ]
  return Promise.all(respuestas.map(async (r) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> & { base?: Record<string, unknown> } })))
}
const bloqueada = await pedir(entornoCon({ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA }))
for (const r of bloqueada) {
  assert.equal(r.status, 503)
  assert.equal(r.body.codigo, BASE_PRODUCCION_EN_VISTA_PREVIA)
  assert.match(String(r.body.error), /apunta a la base de PRODUCCIÓN/)
  assert.ok(sinSecretos(JSON.stringify(r.body)))
}
const sinComprobar = await pedir(entornoCon({ VERCEL_ENV: 'preview', DATABASE_URL: PREV }))
for (const r of sinComprobar) assert.equal(r.body.codigo, BASE_SIN_COMPROBAR)
assert.equal(consultas, 0, 'una vista previa detenida no debe mandar ni una consulta a la base')
ok('detenida, toda la API (datos, restablecer datos, registro de escuela, sesión y salud) responde 503 con código y no manda ni una consulta a la base')

// ───────────── C. /api/salud: entorno y host, sin secretos ─────────────
const [, , , , saludBloqueada] = bloqueada
assert.equal(saludBloqueada!.body.ok, false)
const { huella } = saludBloqueada!.body.base!
assert.match(String(huella), /^[0-9a-f]{10}$/)
const publica = { entorno: 'preview', huella, separacion: 'bloqueada', codigo: BASE_PRODUCCION_EN_VISTA_PREVIA, motivo: saludBloqueada!.body.error }
assert.deepEqual(saludBloqueada!.body.base, publica)
assert.ok(!JSON.stringify(saludBloqueada!.body).includes('ep-prod-123456'), 'sin token no se muestra el host')
const bloqueadaConToken = (await (await manejarSalud(new Request(`${URL_API}/salud`, CON_TOKEN), entornoCon({ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA }))).json()) as { base: unknown }
assert.deepEqual(bloqueadaConToken.base, { ...publica, host: 'ep-prod-123456.us-east-2.aws.neon.tech', nombre: 'neondb' })
assert.equal(consultas, 0)
// Producción con su base: conecta (aquí PGlite), salud 200 con entorno y host, sin alerta de la base.
type Salud = { ok: boolean; base: Record<string, unknown>; alertas: { nivel: string; texto: string }[]; version: { entorno: string } }
const salud = async (v: Record<string, string | undefined>, init: RequestInit = CON_TOKEN) => (await (await manejarSalud(new Request(`${URL_API}/salud`, init), entornoCon(v))).json()) as Salud
const prod = await salud({ VERCEL_ENV: 'production', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA })
assert.equal(prod.ok, true)
assert.equal(prod.version.entorno, 'production')
assert.deepEqual({ ...prod.base, huella: undefined }, { entorno: 'production', host: 'ep-prod-123456.us-east-2.aws.neon.tech', nombre: 'neondb', huella: undefined, separacion: 'produccion' })
assert.ok(!prod.alertas.some((a) => /EDUGRID_BASE_PRODUCCION/.test(a.texto)))
const prodPublica = await salud({ VERCEL_ENV: 'production', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: MARCA }, {})
assert.deepEqual(prodPublica.base, { entorno: 'production', huella: prod.base.huella, separacion: 'produccion' })
assert.ok(!/ep-prod|neon\.tech/.test(JSON.stringify(prodPublica)), 'la salud pública de producción no muestra el host')
const prev = await salud({ VERCEL_ENV: 'preview', DATABASE_URL: PREV, EDUGRID_BASE_PRODUCCION: MARCA })
assert.equal(prev.ok, true)
assert.equal(prev.base.entorno, 'preview')
assert.equal(prev.base.host, 'ep-prev-654321.us-east-2.aws.neon.tech')
assert.equal(prev.base.separacion, 'separada')
assert.notEqual(prev.base.huella, prod.base.huella)
// Producción SIN la variable: sigue funcionando (ok: true) pero con alerta crítica, que pone en rojo el monitor.
const prodSinMarca = await salud({ VERCEL_ENV: 'production', DATABASE_URL: PROD })
assert.equal(prodSinMarca.ok, true)
assert.equal(prodSinMarca.base.separacion, 'sin-comprobar')
assert.ok(prodSinMarca.alertas.some((a) => a.nivel === 'critica' && /Falta EDUGRID_BASE_PRODUCCION/.test(a.texto)))
const prodOtra = await salud({ VERCEL_ENV: 'production', DATABASE_URL: PREV, EDUGRID_BASE_PRODUCCION: MARCA })
assert.ok(prodOtra.alertas.some((a) => a.nivel === 'critica' && /distinta/.test(a.texto)))
for (const s of [prod, prev, prodSinMarca, prodOtra]) assert.ok(sinSecretos(JSON.stringify(s)))
// Sin DATABASE_URL (Postgres en memoria) no hay base que mostrar.
assert.equal(baseParaSalud({}), null)
ok('/api/salud trae entorno, huella y separación (el host solo con el token); bloqueada dice por qué; producción sin la variable = alerta crítica')

// ───────────── D. El servidor real ─────────────
{
  const salida = join('node_modules', '.tmp', `edugrid-m60-servidor-${process.pid}.mjs`)
  execFileSync('npx', ['esbuild', 'servidor/index.ts', '--bundle', '--platform=node', '--format=esm', '--packages=external', `--outfile=${salida}`, '--log-level=warning'])
  for (const [n, extra, codigo] of [
    [0, { EDUGRID_BASE_PRODUCCION: MARCA }, BASE_PRODUCCION_EN_VISTA_PREVIA],
    [1, {}, BASE_SIN_COMPROBAR],
  ] as const) {
    const puerto = 41_000 + (process.pid % 1000) + n
    const hijo = spawn(process.execPath, [salida], { env: { ...process.env, PORT: String(puerto), DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: '', VERCEL_ENV: '', EDUGRID_ENTORNO: 'preview', EDUGRID_TOKEN_SALUD: TOKEN, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    hijo.stdout.on('data', (d: Buffer) => (log += d.toString()))
    hijo.stderr.on('data', (d: Buffer) => (log += d.toString()))
    try {
      for (let i = 0; i < 100 && !log.includes('EDUGRID en http'); i++) await new Promise((r) => setTimeout(r, 100))
      for (const [ruta, init] of [['salud', CON_TOKEN], ['datos', {}], ['cuenta/registro', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }]] as const) {
        const r = await fetch(`http://127.0.0.1:${puerto}/api/${ruta}`, init)
        const cuerpo = (await r.json()) as { codigo?: string; base?: { entorno: string; host: string } }
        assert.equal(r.status, 503, `/api/${ruta}`)
        assert.equal(cuerpo.codigo, codigo)
        if (ruta === 'salud') assert.deepEqual([cuerpo.base?.entorno, cuerpo.base?.host], ['preview', 'ep-prod-123456.us-east-2.aws.neon.tech'])
      }
      assert.ok(sinSecretos(log))
    } finally {
      hijo.kill()
    }
  }
  rmSync(salida, { force: true })
}
ok('el servidor propio declarado como vista previa con la base de producción responde 503 con código en salud, datos y registro')

await pg.close()
console.log(`Mensaje 60: ${pasos} comprobaciones correctas.`)
