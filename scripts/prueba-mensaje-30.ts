/**
 * Mensaje 30 — endurecimiento para escalar. Corre en `npm run prueba:api` (y en CI en cada cambio):
 *   B. Guarda de la base: una vista previa nunca usa la base de producción.
 */
import assert from 'node:assert/strict'
import { elegirBase, endpointDe } from '../api/_lib/base'
import { FaltaConfiguracion } from '../api/_lib/db'

let pasos = 0
const ok = (m: string) => console.log(`✓ M30-${++pasos}. ${m}`)
console.log('Mensaje 30: endurecimiento para escalar')

// ───────────── B. Preview y producción separadas (F7) ─────────────
const PROD = 'postgresql://usuario:SECRETO-PROD@ep-prod-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
const PREV = 'postgresql://usuario:SECRETO-PREV@ep-prev-654321-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
assert.deepEqual(endpointDe(PROD), { endpoint: 'ep-prod-123456', base: 'neondb' })
assert.deepEqual(endpointDe('ep-prod-123456'), { endpoint: 'ep-prod-123456', base: '' })
assert.deepEqual(endpointDe('ep-prod-123456.us-east-2.aws.neon.tech'), { endpoint: 'ep-prod-123456', base: '' })
// La vista previa con la base de producción se niega a conectarse (con el id, el host o la cadena).
for (const marca of ['ep-prod-123456', 'ep-prod-123456.us-east-2.aws.neon.tech', PROD.replace('-pooler', '')])
  assert.throws(() => elegirBase({ VERCEL_ENV: 'preview', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: marca }), (e: unknown) => e instanceof FaltaConfiguracion && /PRODUCCIÓN/.test(e.message))
assert.throws(() => elegirBase({ VERCEL_ENV: 'development', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456' }), FaltaConfiguracion)
const prev = elegirBase({ VERCEL_ENV: 'preview', DATABASE_URL: PREV, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456' })
const prod = elegirBase({ VERCEL_ENV: 'production', DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456' })
assert.equal(prev.separacion, 'separada')
assert.equal(prod.separacion, 'produccion')
assert.notEqual(prev.huella, prod.huella)
assert.equal(elegirBase({ VERCEL_ENV: 'production', DATABASE_URL: PREV, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456' }).separacion, 'produccion-no-coincide')
assert.equal(elegirBase({ VERCEL_ENV: 'preview', DATABASE_URL: PREV }).separacion, 'sin-comprobar')
assert.equal(elegirBase({ DATABASE_URL: PREV }).separacion, 'local')
// Ni la contraseña ni la cadena completa salen en lo que se registra.
for (const b of [prev, prod]) assert.ok(!JSON.stringify({ ...b, url: undefined }).includes('SECRETO'))
const logs: string[] = []
const [log, warn] = [console.log, console.warn]
console.log = console.warn = (...a: unknown[]) => void logs.push(a.join(' '))
const { registrarBase } = await import('../api/_lib/base')
registrarBase(prev)
registrarBase(elegirBase({ VERCEL_ENV: 'preview', DATABASE_URL: PREV }))
;[console.log, console.warn] = [log, warn]
assert.equal(logs.length, 2)
assert.match(logs[0]!, /entorno=preview base=ep-prev-654321\/neondb huella=\w+ separacion=separada/)
assert.match(logs[1]!, /EDUGRID_BASE_PRODUCCION/)
assert.ok(logs.every((l) => !l.includes('SECRETO') && !l.includes('postgresql://')))
ok('una vista previa con la base de producción no arranca; el log dice qué base usa cada entorno sin escribir la cadena')

console.log(`Mensaje 30: ${pasos} comprobaciones correctas.`)
