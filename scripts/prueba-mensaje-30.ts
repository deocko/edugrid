/**
 * Mensaje 30 — endurecimiento para escalar. Corre en `npm run prueba:api` (y en CI en cada cambio),
 * con Postgres en memoria (PGlite):
 *   B. Guarda de la base: una vista previa nunca usa la base de producción.
 *   C. Copia externa del respaldo, restauración DESDE la copia externa y aviso de fallos.
 *   D. Anti-filtración: con la sesión de la escuela A, nada de la escuela B se puede leer ni cambiar.
 *   E. Índices por escuela (migración 13) y archivo de ciclos cerrados (/api/datos?ciclo=activo).
 *   F. Monitoreo: /api/datos se mide (Server-Timing) y /api/salud trae versión, tiempos, respaldos y alertas.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { elegirBase, endpointDe } from '../api/_lib/base'
import { MIGRACIONES } from '../api/_lib/esquema'
import { FaltaConfiguracion } from '../api/_lib/db'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import { aDepurar, claveDe, comprimir, CopiaCarpeta, CopiaS3, copiaExternaDe, descomprimir, firmarS3, sha256, type CopiaExterna } from '../api/_lib/copiaExterna'
import { leerMonitoreo, olvidarMediciones } from '../api/_lib/monitoreo'
import type { AdaptadorCorreo, Mensaje } from '../api/_lib/correo'
import type { PaqueteRespaldo } from '../api/_lib/respaldo'
import type { SesionPublica } from '../src/data/cuentaTipos'
import type { Database } from '../src/data/types'
import type { RegistroRespaldo } from '../src/lib/respaldo'

let pasos = 0
const ok = (m: string) => console.log(`✓ M30-${++pasos}. ${m}`)
console.log('Mensaje 30: endurecimiento para escalar')

// ───────────── B. Preview y producción separadas (F7) ─────────────
const PROD = 'postgresql://usuario:SECRETO-PROD@ep-prod-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
const PREV = 'postgresql://usuario:SECRETO-PREV@ep-prev-654321-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
assert.deepEqual(endpointDe(PROD), { endpoint: 'ep-prod-123456', base: 'neondb', host: 'ep-prod-123456.us-east-2.aws.neon.tech' })
assert.deepEqual(endpointDe('ep-prod-123456'), { endpoint: 'ep-prod-123456', base: '', host: 'ep-prod-123456' })
assert.deepEqual(endpointDe('ep-prod-123456.us-east-2.aws.neon.tech'), { endpoint: 'ep-prod-123456', base: '', host: 'ep-prod-123456.us-east-2.aws.neon.tech' })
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
// Mensaje 60: sin EDUGRID_BASE_PRODUCCION la vista previa ya no arranca (no puede comprobar); producción sí, «sin-comprobar».
assert.throws(() => elegirBase({ VERCEL_ENV: 'preview', DATABASE_URL: PREV }), FaltaConfiguracion)
assert.equal(elegirBase({ VERCEL_ENV: 'production', DATABASE_URL: PROD }).separacion, 'sin-comprobar')
// Fuera de Vercel (servidor propio) aplica la misma guarda: el entorno es EDUGRID_ENTORNO, por omisión «development».
assert.equal(elegirBase({ DATABASE_URL: PREV }).entorno, 'development')
assert.equal(elegirBase({ DATABASE_URL: PREV }).separacion, 'sin-comprobar')
assert.throws(() => elegirBase({ DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456' }), (e: unknown) => e instanceof FaltaConfiguracion && /EDUGRID_ENTORNO=production/.test(e.message))
assert.equal(elegirBase({ DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456', EDUGRID_ENTORNO: 'production' }).separacion, 'produccion')
// Ni la contraseña ni la cadena completa salen en lo que se registra.
for (const b of [prev, prod]) assert.ok(!JSON.stringify({ ...b, url: undefined }).includes('SECRETO'))
const logs: string[] = []
const [log, warn] = [console.log, console.warn]
console.log = console.warn = (...a: unknown[]) => void logs.push(a.join(' '))
const { registrarBase } = await import('../api/_lib/base')
registrarBase(prev)
registrarBase(elegirBase({ VERCEL_ENV: 'production', DATABASE_URL: PROD }))
;[console.log, console.warn] = [log, warn]
assert.equal(logs.length, 2)
assert.match(logs[0]!, /entorno=preview base=ep-prev-654321\/neondb huella=\w+ separacion=separada/)
assert.match(logs[1]!, /EDUGRID_BASE_PRODUCCION/)
assert.ok(logs.every((l) => !l.includes('SECRETO') && !l.includes('postgresql://')))
// El servidor local de verdad (npm run servidor) con la base de producción: la API responde 503 con el motivo.
{
  const salida = join('node_modules', '.tmp', `edugrid-m30-servidor-${process.pid}.mjs`)
  execFileSync('npx', ['esbuild', 'servidor/index.ts', '--bundle', '--platform=node', '--format=esm', '--packages=external', `--outfile=${salida}`, '--log-level=warning'])
  const puerto = 39_000 + (process.pid % 1000)
  const hijo = spawn(process.execPath, [salida], { env: { ...process.env, PORT: String(puerto), DATABASE_URL: PROD, EDUGRID_BASE_PRODUCCION: 'ep-prod-123456', VERCEL_ENV: '', EDUGRID_ENTORNO: '' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  hijo.stdout.on('data', (d: Buffer) => (log += d.toString()))
  hijo.stderr.on('data', (d: Buffer) => (log += d.toString()))
  try {
    for (let i = 0; i < 100 && !log.includes('EDUGRID en http'); i++) await new Promise((r) => setTimeout(r, 100))
    for (const ruta of ['salud', 'datos']) {
      const r = await fetch(`http://127.0.0.1:${puerto}/api/${ruta}`)
      assert.equal(r.status, 503, `/api/${ruta} del servidor local con la base de producción`)
      assert.match(((await r.json()) as { error: string }).error, /base de PRODUCCIÓN/)
    }
    assert.match(log, /\[edugrid-base\].*PRODUCCIÓN/)
    assert.ok(!log.includes('SECRETO-PROD'))
  } finally {
    hijo.kill()
    rmSync(salida, { force: true })
  }
}
ok('una vista previa (o el servidor local sin EDUGRID_ENTORNO=production) con la base de producción responde 503; el log dice qué base usa cada entorno sin escribir la cadena')

// ───────────── C. Copia externa del respaldo ─────────────

// Firma SigV4: el ejemplo «GET Object» de la documentación de Amazon S3 da exactamente esta firma.
const firma = firmarS3({
  metodo: 'GET',
  url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
  region: 'us-east-1',
  llave: 'AKIAIOSFODNN7EXAMPLE',
  secreto: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  cuerpoHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  fecha: new Date('2013-05-24T00:00:00Z'),
  extra: { range: 'bytes=0-9' },
})
assert.equal(
  firma.authorization,
  'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
)
// El adaptador S3/R2 contra un bucket simulado en memoria: guardar, listar (con páginas), leer y borrar.
const bucket = new Map<string, Uint8Array>()
const pedidas: { metodo: string; url: string; auth: string }[] = []
const s3Falso = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input))
  const metodo = init?.method ?? 'GET'
  pedidas.push({ metodo, url: u.toString(), auth: String((init?.headers as Record<string, string>).authorization) })
  const clave = decodeURIComponent(u.pathname.replace(/^\/edugrid-respaldos\/?/, ''))
  if (metodo === 'PUT') return bucket.set(clave, new Uint8Array(await new Response(init?.body).arrayBuffer())), new Response('')
  if (metodo === 'DELETE') return bucket.delete(clave), new Response(null, { status: 204 })
  if (u.searchParams.get('list-type') === '2') {
    const todas = [...bucket.keys()].filter((k) => k.startsWith(u.searchParams.get('prefix') ?? '')).sort()
    const desde = Number(u.searchParams.get('continuation-token') ?? 0)
    const pagina = todas.slice(desde, desde + 3)
    const mas = desde + 3 < todas.length
    return new Response(`<ListBucketResult>${pagina.map((k) => `<Contents><Key>${k}</Key><Size>${bucket.get(k)!.length}</Size></Contents>`).join('')}<IsTruncated>${mas}</IsTruncated>${mas ? `<NextContinuationToken>${desde + 3}</NextContinuationToken>` : ''}</ListBucketResult>`)
  }
  const b = bucket.get(clave)
  return b ? new Response(new Blob([new Uint8Array(b)])) : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 })
}) as typeof fetch
const r2 = new CopiaS3({ endpoint: 'https://cuenta.r2.cloudflarestorage.com', bucket: 'edugrid-respaldos', region: 'auto', llave: 'LLAVE-DE-PRUEBA', secreto: 'SECRETO-DE-PRUEBA' }, s3Falso)
assert.equal(r2.nombre, 'Cloudflare R2 (edugrid-respaldos)')
for (let i = 0; i < 7; i++) await r2.guardar(`respaldos/x/2026-12-0${i + 1}T08-00-00Z_rsp-${i}.json.gz`, new Uint8Array([i]))
assert.equal((await r2.listar('respaldos/x/')).length, 7)
assert.deepEqual(await r2.leer('respaldos/x/2026-12-03T08-00-00Z_rsp-2.json.gz'), new Uint8Array([2]))
assert.equal(await r2.leer('respaldos/x/no-existe.json.gz'), null)
await r2.borrar('respaldos/x/2026-12-03T08-00-00Z_rsp-2.json.gz')
assert.equal((await r2.listar('respaldos/x/')).length, 6)
assert.ok(pedidas.every((p) => p.auth.startsWith('AWS4-HMAC-SHA256 Credential=LLAVE-DE-PRUEBA/') && !p.auth.includes('SECRETO') && p.url.startsWith('https://cuenta.r2.cloudflarestorage.com/edugrid-respaldos')))
// Qué destino se elige: R2/S3 con las 5 variables; carpeta solo fuera de Vercel; si no, «pendiente» (sin inventar llaves).
assert.equal(copiaExternaDe({}).configurada, false)
assert.match(String(copiaExternaDe({}).motivo), /EDUGRID_S3_/)
assert.equal(copiaExternaDe({ EDUGRID_S3_BUCKET: 'b' }).configurada, false)
assert.equal(copiaExternaDe({ EDUGRID_RESPALDO_DIR: '/tmp/x', VERCEL: '1' }).configurada, false)
assert.equal(copiaExternaDe({ EDUGRID_RESPALDO_DIR: '/tmp/x' }).nombre, 'Carpeta del servidor')
assert.equal(copiaExternaDe({ EDUGRID_S3_ENDPOINT: 'https://a.r2.cloudflarestorage.com', EDUGRID_S3_BUCKET: 'b', EDUGRID_S3_ACCESS_KEY_ID: 'k', EDUGRID_S3_SECRET_ACCESS_KEY: 's' }).configurada, true)
// Retención: al menos 10 paquetes y todo lo de los últimos 30 días.
const dias = (n: number) => claveDe('x', new Date(Date.parse('2026-12-31T08:00:00Z') - n * 86_400_000).toISOString(), `rsp-${n}`)
const hoy = new Date('2026-12-31T09:00:00Z')
assert.deepEqual(aDepurar([0, 1, 2].map(dias), hoy), [])
// 12 paquetes cada 5 días: se borran solo los 2 más viejos (los únicos que no están entre los 10 más nuevos, y tienen más de 30 días).
assert.deepEqual(aDepurar(Array.from({ length: 12 }, (_, i) => dias(i * 5)), hoy), [dias(50), dias(55)])
assert.deepEqual(aDepurar(Array.from({ length: 40 }, (_, i) => dias(i)), hoy), Array.from({ length: 10 }, (_, i) => dias(30 + i)))
ok('copia externa: firma SigV4 igual al ejemplo de Amazon; el adaptador R2/S3 guarda, lista con páginas, lee y borra; sin variables queda «pendiente»; retención 10 paquetes o 30 días')

// Flujo completo con la API y Postgres en memoria.
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const reloj = Date.parse('2026-12-02T08:00:00Z')
const buzon: Mensaje[] = []
const correo: AdaptadorCorreo = { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => (buzon.push(...m), m.map((x) => ({ para: x.para, enviado: true }))) }
const carpeta = mkdtempSync(join(tmpdir(), 'edugrid-m30-'))
const variables: Record<string, string | undefined> = { EDUGRID_CORREO_ALERTAS: 'alertas@edugrid.test' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(reloj), correo, copiaExterna: new CopiaCarpeta(carpeta) }
const BASE = 'https://edugrid.test/api'
const pedir = async (ruta: 'datos' | `cuenta/${string}`, token?: string, cuerpo?: unknown, conEntorno: Entorno = entorno) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const req = new Request(`${BASE}/${ruta}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) })
  const r = ruta === 'datos' ? await manejarDatos(req, conEntorno) : await manejarCuenta(req, conEntorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const silencio = <T,>(fn: () => Promise<T>): Promise<T> => {
  const [l, w, e] = [console.log, console.warn, console.error]
  console.log = console.warn = console.error = () => undefined
  return fn().finally(() => ([console.log, console.warn, console.error] = [l, w, e]))
}

/** Una escuela de prueba con datos marcados con su letra (alumnos, cargos, pagos, mensajes y un comprobante). */
async function escuelaDePrueba(letra: string): Promise<{ token: string; id: string; adjunto: string }> {
  const r = await silencio(() =>
    pedir('cuenta/registro', undefined, {
      escuela: { nombre: `Escuela ${letra} M30 DEMO`, niveles: ['primaria'], correoContacto: `contacto@${letra.toLowerCase()}.m30.demo` },
      admin: { nombre: `Dirección ${letra}`, correo: `dir@${letra.toLowerCase()}.m30.demo`, contrasena: 'Secreta-2026' },
      aceptaTerminos: true,
    }),
  )
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const s = r.body as unknown as SesionPublica
  const filas = (tabla: string, n: number, extra: (i: number) => Record<string, unknown>) => ({ op: 'insert', tabla, filas: Array.from({ length: n }, (_, i) => ({ id: `${letra}-${tabla}-${i}`, ...extra(i) })) })
  const lote = await pedir('datos', s.token, {
    op: 'lote',
    operaciones: [
      filas('students', 5, (i) => ({ firstName: `SECRETO-${letra}-${i}`, lastName: 'DEMO', groupId: '', guardianIds: [], status: 'activo', qrCode: `${letra}${i}` })),
      filas('charges', 5, (i) => ({ studentId: `${letra}-students-${i}`, amount: 1000 + i, dueDate: '2026-12-10', concept: `Colegiatura ${letra}` })),
      filas('payments', 3, (i) => ({ chargeId: `${letra}-charges-${i}`, amount: 1000 + i, at: '2026-12-01T10:00:00' })),
      filas('chatMessages', 2, (i) => ({ threadId: `${letra}-hilo`, text: `Mensaje privado de ${letra} ${i}`, at: '2026-12-01T10:00:00' })),
    ],
  })
  assert.equal(lote.status, 200, JSON.stringify(lote.body))
  const adj = await pedir('cuenta/cobro-adjunto', s.token, { nombre: `ticket-${letra}.png`, tipo: 'image/png', datos: `data:image/png;base64,${Buffer.from(`PNG ${letra}`).toString('base64')}` })
  assert.equal(adj.status, 201, JSON.stringify(adj.body))
  return { token: s.token, id: s.escuela.id, adjunto: String(adj.body.id) }
}

const A = await escuelaDePrueba('A')
const B = await escuelaDePrueba('B')
const datosDe = async (token: string) => (await pedir('datos', token)).body as unknown as Database
const original = await datosDe(A.token)
assert.equal(original.students.length, 5)

// (ii) Respaldo manual: además del historial, queda una copia fuera de Neon con su manifiesto.
let r = await pedir('cuenta/respaldo-ahora', A.token, {})
assert.equal(r.status, 201, JSON.stringify(r.body))
const reg = r.body as unknown as RegistroRespaldo
assert.equal(reg.externa?.estado, 'ok')
assert.equal(reg.externa?.destino, 'Carpeta del servidor')
const archivo = join(carpeta, reg.externa!.clave!)
assert.ok(reg.externa!.clave!.startsWith(`respaldos/${A.id}/2026-12-02T08-00-00Z_`) && existsSync(archivo))
assert.equal(sha256(readFileSync(archivo)), reg.externa!.sha256)
const fuera = descomprimir<PaqueteRespaldo>(readFileSync(archivo))
assert.equal(fuera.manifiesto.escuela.id, A.id)
assert.equal(fuera.manifiesto.fecha, '2026-12-02T08:00:00.000Z')
assert.ok(fuera.manifiesto.migracion >= 12)
assert.equal(fuera.adjuntos.length, 1)
assert.ok(!JSON.stringify(fuera).includes('SECRETO-B'), 'la copia de A no lleva nada de B')
// El historial también dice dónde quedó la copia externa.
const hist = (await pedir('cuenta/respaldo', A.token)).body as unknown as { historial: RegistroRespaldo[] }
assert.equal(hist.historial[0]?.externa?.clave, reg.externa!.clave)
const lista = (await pedir('cuenta/respaldo-externa', A.token)).body as unknown as { configurada: boolean; copias: { clave: string }[] }
assert.equal(lista.configurada, true)
assert.deepEqual(lista.copias.map((c) => c.clave), [reg.externa!.clave])
ok('cada respaldo se copia fuera de Neon (gzip con manifiesto: escuela, fecha, migración) y el historial guarda su clave y huella')

// (iii) Se borran datos y (iv) se restaura DESDE LA COPIA EXTERNA: el paquete del historial se depura antes,
// así la única fuente posible es la copia de fuera.
assert.equal((await pedir('datos', A.token, { op: 'lote', operaciones: original.students.map((x) => ({ op: 'remove', tabla: 'students', id: x.id })) })).status, 200)
assert.equal((await pedir('datos', A.token, { op: 'remove', tabla: 'charges', id: 'A-charges-0' })).status, 200)
assert.equal((await datosDe(A.token)).students.length, 0)
await pg.query(`update "respaldos" set paquete = null where school_id = $1`, [A.id])
r = await pedir('cuenta/respaldo-restaurar', A.token, { id: reg.id, confirmacion: 'RESTAURAR' })
assert.equal(r.status, 410, 'el historial ya no tiene el paquete')
r = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave: reg.externa!.clave, confirmacion: 'no' })
assert.equal(r.status, 400)
r = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave: reg.externa!.clave, sha256: 'otra', confirmacion: 'RESTAURAR' })
assert.equal(r.status, 409)
r = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave: reg.externa!.clave, sha256: reg.externa!.sha256, confirmacion: 'RESTAURAR' })
assert.equal(r.status, 200, JSON.stringify(r.body))
// (v) Los datos volvieron íntegros: todas las tablas iguales; la bitácora conserva lo de antes y suma la restauración.
const restaurado = await datosDe(A.token)
for (const t of Object.keys(original) as (keyof Database)[]) if (t !== 'audit') assert.deepEqual(restaurado[t], original[t], `tabla ${t}`)
assert.deepEqual(restaurado.audit.slice(0, original.audit.length), original.audit)
assert.ok(restaurado.audit.some((x) => x.action === 'Restauró desde la copia externa'))
const adjA = await pg.query<{ n: number }>(`select count(*)::int as n from "adjuntos" where school_id = $1`, [A.id])
assert.equal(adjA.rows[0]?.n, 1)
ok('restauración probada: se borran datos, se depura el paquete del historial y se restaura desde la copia externa; los datos vuelven íntegros')

// Una escuela no puede restaurar (ni leer) la copia de otra, aunque conozca su clave.
r = await pedir('cuenta/respaldo-restaurar-externa', B.token, { clave: reg.externa!.clave, confirmacion: 'RESTAURAR' })
assert.equal(r.status, 404)
r = await pedir('cuenta/respaldo-restaurar-externa', B.token, { clave: `respaldos/${B.id}/../${A.id}/${reg.externa!.clave!.split('/').pop()}`, confirmacion: 'RESTAURAR' })
assert.equal(r.status, 404)
assert.equal(((await datosDe(B.token)).students[0] as { firstName: string }).firstName, 'SECRETO-B-0')
ok('la escuela B no puede restaurar ni leer la copia externa de A (ni con «..» en la clave)')

// M1: la huella es OBLIGATORIA. Una copia alterada, o una sin huella de referencia, no se restaura.
{
  const clave = reg.externa!.clave!
  const ruta = join(carpeta, clave)
  const bueno = readFileSync(ruta)
  assert.ok(existsSync(`${ruta}.sha256`), 'la huella también se guarda fuera, junto a la copia')
  // Alterada (mismo formato, otro contenido): no coincide con la huella → 409, sin pedirle la huella a quien restaura.
  const alterado = descomprimir<PaqueteRespaldo>(bueno)
  ;(alterado.datos.students[0] as { firstName: string }).firstName = 'ALTERADO'
  writeFileSync(ruta, comprimir(alterado))
  r = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave, confirmacion: 'RESTAURAR' })
  assert.equal(r.status, 409, JSON.stringify(r.body))
  writeFileSync(ruta, bueno)
  // Si se perdió el historial (la base), la huella de junto a la copia sigue sirviendo…
  const historialA = (await pg.query(`select id, data from "respaldos" where school_id = $1`, [A.id])).rows
  await pg.query(`update "respaldos" set data = data - 'externa' where school_id = $1`, [A.id])
  r = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave, confirmacion: 'RESTAURAR' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  // …y sin ninguna huella de referencia, no se restaura.
  rmSync(`${ruta}.sha256`)
  r = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave, confirmacion: 'RESTAURAR' })
  assert.equal(r.status, 409)
  assert.match(String(r.body.error), /huella de referencia/)
  writeFileSync(`${ruta}.sha256`, reg.externa!.sha256!)
  for (const f of historialA) await pg.query(`update "respaldos" set data = $3::jsonb where school_id = $1 and id = $2`, [A.id, f.id, JSON.stringify(f.data)])
  ok('M1: la huella sha-256 es obligatoria (historial o archivo .sha256 de junto); una copia alterada o sin huella no se restaura')
}

// M2: si falla la depuración de copias viejas, la copia que sí se guardó sigue «ok» con su clave y huella.
{
  const base = new CopiaCarpeta(carpeta)
  const sinListar: CopiaExterna = { nombre: base.nombre, configurada: true, guardar: (c, b) => base.guardar(c, b), leer: (c) => base.leer(c), borrar: (c) => base.borrar(c), listar: () => Promise.reject(new Error('listar falló')) }
  r = await silencio(() => pedir('cuenta/respaldo-ahora', A.token, {}, { ...entorno, copiaExterna: sinListar }))
  const reg2 = r.body as unknown as RegistroRespaldo
  assert.equal(reg2.externa?.estado, 'ok', JSON.stringify(reg2.externa))
  assert.ok(reg2.externa?.clave && reg2.externa.sha256 && existsSync(join(carpeta, reg2.externa.clave)))
  const enHistorial = ((await pedir('cuenta/respaldo', A.token)).body as unknown as { historial: RegistroRespaldo[] }).historial.find((x) => x.id === reg2.id)
  assert.equal(enHistorial?.externa?.estado, 'ok')
  ok('M2: un fallo al depurar copias viejas no marca como fallida la copia que sí se guardó (conserva clave y huella)')
}

// Sin destino externo: el respaldo funciona y queda «pendiente de configurar».
r = await pedir('cuenta/respaldo-ahora', B.token, {}, { ...entorno, copiaExterna: copiaExternaDe({}) })
assert.equal((r.body as unknown as RegistroRespaldo).externa?.estado, 'pendiente')
ok('sin R2/S3 configurado el respaldo se guarda igual y su copia externa queda «pendiente de configurar»')

// (c) Aviso de fallo: el respaldo automático cuya copia externa falla queda registrado y se avisa por correo.
const caida: CopiaExterna = { ...new CopiaCarpeta(carpeta), nombre: 'R2 caído', configurada: true, guardar: () => Promise.reject(new Error('R2 respondió 503.')), listar: async () => [], leer: async () => null, borrar: async () => undefined }
for (const e of [A, B]) assert.equal((await pedir('cuenta/respaldo-programacion', e.token, { activo: true, frecuencia: 'diario', hora: 2, dia: 0 })).status, 200)
await pg.query(`update "respaldo_config" set proximo = $1`, [new Date(reloj - 3_600_000)])
r = await silencio(() => pedir('cuenta/respaldo-automatico', undefined, {}, { ...entorno, copiaExterna: caida }))
assert.equal(r.status, 200, JSON.stringify(r.body))
assert.equal(r.body.escuelas, 2)
assert.equal(r.body.aviso, 'correo')
assert.equal((r.body.alertas as unknown[]).length, 2)
const correoAlerta = buzon.find((m) => m.para === 'alertas@edugrid.test')
assert.ok(correoAlerta && /2 alertas de respaldo/.test(correoAlerta.asunto) && correoAlerta.texto.includes('R2 respondió 503'))
let mon = await leerMonitoreo(ejecutor)
assert.equal(mon.length, 2)
assert.ok(mon.every((m) => m.respaldo?.externa?.estado === 'fallo' && m.respaldo.at === '2026-12-02T08:00:00.000Z'))
// Un respaldo que ni siquiera se genera (la base de la escuela falla) también queda con su motivo.
buzon.length = 0
await pg.query(`update "respaldo_config" set proximo = $1`, [new Date(reloj - 3_600_000)])
const rota: Entorno = { ...entorno, ejecutor: () => ({ ...ejecutor, transaccion: (qs) => (qs.some((q) => /from "adjuntos"/.test(q.text)) ? Promise.reject(new Error('timeout de la base')) : ejecutor.transaccion(qs)) }) }
r = await silencio(() => pedir('cuenta/respaldo-automatico', undefined, {}, rota))
assert.deepEqual((r.body.resultados as { estado: string }[]).map((x) => x.estado), ['fallo', 'fallo'])
assert.ok(buzon[0]?.texto.includes('timeout de la base'))
mon = await leerMonitoreo(ejecutor)
assert.ok(mon.every((m) => m.respaldo?.estado === 'fallo' && m.respaldo.motivo === 'timeout de la base'))
// Y uno que no corre en su horario (por ejemplo, el cron no alcanzó): «atrasado» con aviso.
buzon.length = 0
await pg.query(`update "respaldo_config" set proximo = $1 where school_id = $2`, [new Date(reloj - 30 * 3_600_000), B.id])
await pg.query(`update "respaldo_config" set proximo = $1 where school_id = $2`, [new Date(reloj + 3_600_000), A.id])
r = await silencio(() => pedir('cuenta/respaldo-automatico', undefined, {}, { ...entorno, variables: { ...variables, EDUGRID_PRESUPUESTO_CRON_MS: '-1' } }))
assert.deepEqual(r.body.pendientes, [B.id])
assert.ok(buzon[0]?.texto.includes(`[${B.id}] El respaldo automático no corrió en su horario`))
// Sin correo de alertas, el aviso queda en el log (y en /api/salud), nunca en silencio.
const errores: string[] = []
const err = console.error
console.error = (...a: unknown[]) => void errores.push(a.join(' '))
r = await pedir('cuenta/respaldo-automatico', undefined, {}, { ...entorno, variables: { EDUGRID_PRESUPUESTO_CRON_MS: '-1' } })
console.error = err
assert.equal(r.body.aviso, 'log')
assert.ok(errores.some((l) => l.startsWith('[edugrid-alerta]') && l.includes(B.id)))
ok('un respaldo automático que falla (copia externa o el respaldo mismo) o que no corre en su horario queda registrado con su motivo y se avisa por correo (o en el log)')

// ───────────── D. Anti-filtración entre escuelas (RLS) ─────────────
// Corre en cada cambio (prueba:api en CI): si algún día una consulta o una política deja pasar datos
// de otra escuela, esta prueba falla antes del despliegue.
{
  const respB = ((await pedir('cuenta/respaldo', B.token)).body as unknown as { historial: RegistroRespaldo[] }).historial[0]!
  const marcaB = /SECRETO-B|B-students|B-charges|B-payments|B-chatMessages|Mensaje privado de B|ticket-B/
  // 1. /api/datos con la sesión de A: ni una fila de B.
  const deA = JSON.stringify(await datosDe(A.token))
  assert.ok(!marcaB.test(deA) && !deA.includes(B.id), '/api/datos de A trae datos de B')
  // 2. API directa con ids de B: alumnos, cargos, pagos y mensajes.
  for (const [tabla, id] of [['students', 'B-students-0'], ['charges', 'B-charges-0'], ['payments', 'B-payments-0'], ['chatMessages', 'B-chatMessages-0']] as const) {
    const u = await pedir('datos', A.token, { op: 'update', tabla, id, cambios: { intruso: 'A' } })
    assert.equal(u.status, 404, `A pudo cambiar ${tabla} de B`)
    assert.equal((await pedir('datos', A.token, { op: 'remove', tabla, id })).status, 200)
  }
  // Un «upsert» con el id de B crea la fila en A (su escuela), nunca toca la de B.
  assert.equal((await pedir('datos', A.token, { op: 'upsert', tabla: 'students', filas: [{ id: 'B-students-1', firstName: 'Intruso de A' }] })).status, 200)
  const deB = await datosDe(B.token)
  assert.equal(deB.students.length, 5)
  assert.equal(deB.charges.length, 5)
  assert.equal(deB.payments.length, 3)
  assert.equal(deB.chatMessages.length, 2)
  assert.ok(deB.students.every((x) => x.firstName.startsWith('SECRETO-B') && !('intruso' in x)))
  // 3. Comprobantes y respaldos de B por su id: 404.
  assert.equal((await pedir(`cuenta/cobro-adjunto?id=${encodeURIComponent(B.adjunto)}` as `cuenta/${string}`, A.token)).status, 404)
  assert.equal((await pedir(`cuenta/respaldo-descargar?id=${encodeURIComponent(respB.id)}` as `cuenta/${string}`, A.token)).status, 404)
  assert.equal((await pedir('cuenta/respaldo-restaurar', A.token, { id: respB.id, confirmacion: 'RESTAURAR' })).status, 404)
  // 4. Sin sesión válida: 401 (la app vuelve a pedir correo y contraseña).
  assert.equal((await pedir('datos', 'token-inventado')).status, 401)
  assert.equal((await pedir('cuenta/respaldo', 'token-inventado')).status, 401)
  // 5. Directo en Postgres con el rol de la app, en TODAS las tablas con school_id (las futuras también):
  //    sin escuela fijada no se ve nada, y con la escuela A no aparece ni una fila de B.
  const tablas = (await pg.query<{ t: string; forzado: boolean }>(
    `select c.relname as t, c.relforcerowsecurity and c.relrowsecurity as forzado from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.relname and k.column_name = 'school_id')
     order by 1`,
  )).rows
  assert.ok(tablas.length >= 45)
  assert.deepEqual(tablas.filter((x) => !x.forzado).map((x) => x.t), [], 'tablas con school_id sin RLS forzado')
  const contarComo = async (escuela: string | null, tabla: string, soloB: boolean) => {
    const previas = escuela ? [{ text: `select set_config('edugrid.escuela', $1, true)`, params: [escuela] }] : []
    const r = await ejecutor.transaccion([...previas, { text: 'set local role edugrid_app' }, { text: `select count(*)::int as n from "${tabla}"${soloB ? ' where school_id = $1' : ''}`, params: soloB ? [B.id] : [] }])
    return Number(r.at(-1)?.[0]?.n)
  }
  const conDatosB: string[] = []
  for (const { t } of tablas) {
    assert.equal(await contarComo(null, t, false), 0, `sin escuela se ven filas de ${t}`)
    assert.equal(await contarComo(A.id, t, true), 0, `A ve filas de B en ${t}`)
    if ((await contarComo(B.id, t, true)) > 0) conDatosB.push(t)
  }
  // La prueba tiene sentido: B sí tiene filas en las tablas calientes (y RLS se las oculta a A).
  for (const t of ['escuelas', 'students', 'charges', 'payments', 'chat_messages', 'adjuntos', 'respaldos', 'usuarios', 'sesiones']) assert.ok(conDatosB.includes(t), `B no tiene filas en ${t}`)
  // Escribir en B con la escuela A fijada: Postgres lo rechaza.
  await assert.rejects(
    ejecutor.transaccion([{ text: `select set_config('edugrid.escuela', $1, true)`, params: [A.id] }, { text: 'set local role edugrid_app' }, { text: `insert into "students" (school_id, id, data) values ($1, 'x', '{}'::jsonb)`, params: [B.id] }]),
    /row-level security/,
  )
  ok(`anti-filtración: con la sesión de A, nada de B por /api/datos, por id (alumnos, cargos, pagos, mensajes, comprobantes, respaldos) ni en ${tablas.length} tablas directo en Postgres; sin escuela, nada`)
}

// ───────────── E. Índices y archivo de ciclos cerrados ─────────────
{
  const idx = (await pg.query<{ n: number }>(`select count(*)::int as n from pg_indexes where schemaname = 'public' and indexname like '%_escuela_orden'`)).rows[0]?.n
  // Mensaje 53: `muestraCampus` de la semilla no es una tabla (campus de muestra de la demo).
  assert.equal(idx, Object.keys(semilla).filter((k) => k !== 'muestraCampus').length - 1, 'un índice (school_id, orden) por cada tabla de datos')
  const plan = (await pg.query<{ 'QUERY PLAN': string }>(`explain select json_agg(data order by orden) from "attendance" where school_id = 'x'`)).rows.map((x) => x['QUERY PLAN']).join(' ')
  assert.match(plan, /attendance_escuela_(orden|fecha)/)
  const viejo = { id: 'c-old', name: 'Ciclo 2025-2026', startDate: '2025-08-25', endDate: '2026-07-10', active: false }
  const nuevo = { id: 'c-new', name: 'Ciclo 2026-2027', startDate: '2026-08-24', endDate: '2027-07-09', active: true }
  const lote = await pedir('datos', A.token, {
    op: 'lote',
    operaciones: [
      { op: 'upsert', tabla: 'cycles', filas: [viejo, nuevo] },
      { op: 'upsert', tabla: 'periods', filas: [{ id: 'p-old', cycleId: 'c-old', name: 'P1', startDate: '2025-08-25', endDate: '2025-12-19' }, { id: 'p-new', cycleId: 'c-new', name: 'P1', startDate: '2026-08-24', endDate: '2026-12-18' }] },
      { op: 'upsert', tabla: 'attendance', filas: [{ id: 'as-old', date: '2026-03-02', studentId: 'A-students-0' }, { id: 'as-new', date: '2026-11-02', studentId: 'A-students-0' }] },
      { op: 'upsert', tabla: 'gradeRecords', filas: [{ id: 'gr-old', periodId: 'p-old', score: 8 }, { id: 'gr-new', periodId: 'p-new', score: 9 }] },
      { op: 'upsert', tabla: 'closures', filas: [{ id: 'cl-old', periodId: 'p-old' }] },
      { op: 'upsert', tabla: 'homework', filas: [{ id: 'hw-old', dueDate: '2026-05-01' }, { id: 'hw-new', dueDate: '2026-12-01' }] },
    ],
  })
  assert.equal(lote.status, 200, JSON.stringify(lote.body))
  const completa = await datosDe(A.token)
  const r = await manejarDatos(new Request(`${BASE}/datos?ciclo=activo`, { headers: { authorization: `Bearer ${A.token}` } }), entorno)
  const activo = (await r.json()) as Database
  const ids = (d: Database, t: 'attendance' | 'gradeRecords' | 'closures' | 'homework') => (d[t] as { id: string }[]).map((x) => x.id)
  assert.deepEqual(ids(completa, 'attendance'), ['as-old', 'as-new'])
  assert.deepEqual(ids(activo, 'attendance'), ['as-new'])
  assert.deepEqual(ids(activo, 'gradeRecords'), ['gr-new'])
  assert.deepEqual(ids(activo, 'closures'), [])
  assert.deepEqual(ids(activo, 'homework'), ['hw-new'])
  // Lo demás (alumnos, cargos, pagos, ciclos y periodos) llega completo: nada se pierde, solo no se descarga.
  for (const t of ['students', 'charges', 'payments', 'cycles', 'periods'] as const) assert.deepEqual(activo[t], completa[t])
  // Sin ciclo activo, se trae todo.
  assert.equal((await pedir('datos', A.token, { op: 'lote', operaciones: completa.cycles.map((c) => ({ op: 'update', tabla: 'cycles', id: c.id, cambios: { active: false } })) })).status, 200)
  const sinActivo = (await (await manejarDatos(new Request(`${BASE}/datos?ciclo=activo`, { headers: { authorization: `Bearer ${A.token}` } }), entorno)).json()) as Database
  assert.deepEqual(ids(sinActivo, 'attendance'), ['as-old', 'as-new'])
  ok('migración 13: un índice (school_id, orden) por tabla; /api/datos?ciclo=activo omite asistencia, tareas, calificaciones y cierres de ciclos cerrados')
}

// ───────────── F. Monitoreo ─────────────
{
  olvidarMediciones()
  const r1 = await manejarDatos(new Request(`${BASE}/datos`, { headers: { authorization: `Bearer ${A.token}` } }), entorno)
  assert.match(String(r1.headers.get('server-timing')), /^datos;dur=\d+;desc="\d+ KB"$/)
  let mA = (await leerMonitoreo(ejecutor)).find((m) => m.escuela === A.id)!
  assert.ok(mA.datos && mA.datos.bytes > 1000 && mA.datos.ms >= 0)
  const primera = mA.datos.at
  // Una medición por escuela cada 5 minutos: la segunda visita no escribe.
  await manejarDatos(new Request(`${BASE}/datos`, { headers: { authorization: `Bearer ${A.token}` } }), entorno)
  mA = (await leerMonitoreo(ejecutor)).find((m) => m.escuela === A.id)!
  assert.equal(mA.datos?.at, primera)
  const salud = async (extra: RequestInit = {}, vars: Record<string, string | undefined> = {}) =>
    (await (await manejarSalud(new Request(`${BASE}/salud`, extra), { ...entorno, variables: { ...variables, VERCEL_GIT_COMMIT_SHA: 'abc123def4567890', VERCEL_ENV: 'preview', EDUGRID_TOKEN_SALUD: 'token-de-salud-de-prueba', ...vars } })).json()) as Record<string, unknown> & {
      monitoreo: { escuelas: number; datos: { medidas: number } | null; respaldos: { conRespaldo: number; fallidos: number; atrasados: number; ultimo: string | null }; porEscuela?: unknown[] }
      alertas: { nivel: string; escuela?: string; texto: string }[]
    }
  const publica = await salud()
  assert.equal(publica.ok, true)
  assert.deepEqual(publica.version, { commit: 'abc123def456', entorno: 'preview' })
  assert.equal(publica.migracion, MIGRACIONES.at(-1)!.version)
  assert.ok(publica.monitoreo.escuelas >= 2 && (publica.monitoreo.datos?.medidas ?? 0) >= 1)
  assert.ok(publica.monitoreo.respaldos.conRespaldo >= 2 && publica.monitoreo.respaldos.ultimo)
  assert.equal(publica.monitoreo.porEscuela, undefined)
  // Sin el token: solo totales, ni ids de escuela ni nombres ni datos personales.
  const textoPublico = JSON.stringify(publica)
  for (const x of [A.id, B.id, 'SECRETO', 'dir@', 'Escuela A']) assert.ok(!textoPublico.includes(x), `salud pública muestra ${x}`)
  // Con el token: el detalle por escuela (último respaldo, su estado y su copia externa; último tiempo de /api/datos).
  await pg.query(`update "respaldo_config" set proximo = $1 where school_id = $2`, [new Date(reloj - 30 * 3_600_000), B.id])
  const conToken = await salud({ headers: { authorization: 'Bearer token-de-salud-de-prueba' } })
  assert.ok((conToken.monitoreo.porEscuela?.length ?? 0) >= 2)
  assert.ok(conToken.alertas.some((a) => a.escuela === B.id && /no corrió en su horario/.test(a.texto)))
  assert.ok(!JSON.stringify(conToken).includes('SECRETO'))
  assert.equal((await salud({ headers: { authorization: 'Bearer otro' } })).monitoreo.porEscuela, undefined)
  // Una base caída: ok=false con la versión, para que el monitor externo lo vea.
  const caidaSalud = (await (await manejarSalud(new Request(`${BASE}/salud`), { ...entorno, ejecutor: () => { throw new FaltaConfiguracion('Falta configurar DATABASE_URL en Vercel.') } })).json()) as { ok: boolean; version: unknown }
  assert.equal(caidaSalud.ok, false)
  assert.ok(caidaSalud.version)
  ok('monitoreo: /api/datos se mide (Server-Timing, 1 escritura cada 5 min) y /api/salud trae versión, base, tiempos, último respaldo, atrasos y alertas; el detalle por escuela solo con token')
}

rmSync(carpeta, { recursive: true, force: true })
await pg.close()
console.log(`Mensaje 30: ${pasos} comprobaciones correctas.`)
