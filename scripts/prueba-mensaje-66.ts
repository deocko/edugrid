/**
 * Mensaje 66 — copia externa de los respaldos fuera de Neon (Cloudflare R2 / S3). Corre en
 * `npm run prueba:api` con Postgres en memoria (PGlite) y un bucket S3 SIMULADO (fetch falso que
 * habla el protocolo S3 y comprueba la firma SigV4 de cada petición):
 *   A. Cifrado AES-256-GCM de cada paquete (clave EDUGRID_S3_CLAVE_CIFRADO).
 *   B. Retención: copias diarias y semanales, configurable.
 *   C. Subida correcta: el respaldo automático deja una copia cifrada y VERIFICADA (leída de vuelta).
 *   D. Fallo de red y copia alterada: el respaldo sigue en EDUGRID, alerta crítica y entrada en la bitácora.
 *   E. Más de 48 horas sin copia buena: alerta crítica y bitácora; /api/salud dice la antigüedad.
 *   F. Variables ausentes: nada se rompe, aviso visible en /api/salud y en la bitácora.
 *   G. Restauración desde la copia externa con la base sin historial + la herramienta de línea de comandos.
 *   H. Limpieza por retención en el bucket a lo largo de 40 días de respaldos automáticos.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import {
  aDepurar,
  claveDe,
  cifrarCopia,
  CopiaCifrada,
  copiaExternaDe,
  CopiaS3,
  descifrarCopia,
  estaCifrado,
  fechaDeClave,
  retencionDe,
  type CopiaExterna,
} from '../api/_lib/copiaExterna'
import { leerMonitoreo } from '../api/_lib/monitoreo'
import { abrirCopia } from './copia-externa'
import type { AdaptadorCorreo, Mensaje } from '../api/_lib/correo'
import type { SesionPublica } from '../src/data/cuentaTipos'
import type { Database } from '../src/data/types'
import type { RegistroRespaldo } from '../src/lib/respaldo'

let pasos = 0
const ok = (m: string) => console.log(`✓ M66-${++pasos}. ${m}`)
console.log('Mensaje 66: copia externa de respaldos (R2/S3)')
const silencio = <T,>(fn: () => Promise<T>): Promise<T> => {
  const [l, w, e] = [console.log, console.warn, console.error]
  console.log = console.warn = console.error = () => undefined
  return fn().finally(() => ([console.log, console.warn, console.error] = [l, w, e]))
}

const CLAVE_CIFRADO = 'clave-de-cifrado-de-prueba-con-mas-de-32-caracteres'
const LLAVE = 'LLAVE-DE-PRUEBA-M66'
const SECRETO = 'SECRETO-S3-DE-PRUEBA-M66'
const BUCKET = 'edugrid-respaldos-m66'

// ───────────── A. Cifrado ─────────────
{
  const clave = 'respaldos/esc-a/2026-12-14T08-00-00Z_rsp-1.json.gz'
  const claro = new TextEncoder().encode('{"paquete":"SECRETO"}')
  const cifrado = cifrarCopia(claro, CLAVE_CIFRADO, clave)
  assert.ok(estaCifrado(cifrado) && !Buffer.from(cifrado).includes(Buffer.from('SECRETO')))
  assert.deepEqual(descifrarCopia(cifrado, CLAVE_CIFRADO, clave), claro)
  // Otra clave, otro lugar (archivo movido a otra escuela) o un byte cambiado: no se descifra.
  assert.throws(() => descifrarCopia(cifrado, `${CLAVE_CIFRADO}-otra`, clave), /no se pudo descifrar/)
  assert.throws(() => descifrarCopia(cifrado, CLAVE_CIFRADO, clave.replace('esc-a', 'esc-b')), /no se pudo descifrar/)
  const alterado = new Uint8Array(cifrado)
  alterado[alterado.length - 1]! ^= 1
  assert.throws(() => descifrarCopia(alterado, CLAVE_CIFRADO, clave), /no se pudo descifrar/)
  // Qué destino sale de las variables.
  const s3 = { EDUGRID_S3_ENDPOINT: 'https://cuenta.r2.cloudflarestorage.com', EDUGRID_S3_BUCKET: BUCKET, EDUGRID_S3_ACCESS_KEY_ID: LLAVE, EDUGRID_S3_SECRET_ACCESS_KEY: SECRETO }
  assert.equal(copiaExternaDe(s3).cifrada, undefined)
  const conClave = copiaExternaDe({ ...s3, EDUGRID_S3_CLAVE_CIFRADO: CLAVE_CIFRADO })
  assert.equal(conClave.cifrada, true)
  assert.equal(conClave.nombre, `Cloudflare R2 (${BUCKET}) · cifrada`)
  const corta = copiaExternaDe({ ...s3, EDUGRID_S3_CLAVE_CIFRADO: 'corta' })
  assert.equal(corta.configurada, false)
  assert.match(String(corta.motivo), /al menos 32 caracteres/)
  ok('cifrado AES-256-GCM: sin la clave, en otra carpeta o alterada no se lee; una clave corta deja la copia «pendiente» con su motivo')
}

// ───────────── B. Retención ─────────────
{
  const ahora = new Date('2026-12-31T09:00:00Z') // jueves
  const de = (n: number, hora = 8) => claveDe('x', new Date(Date.parse(`2026-12-31T0${hora}:00:00Z`) - n * 86_400_000).toISOString(), `rsp-${n}-${hora}`)
  // Pocas copias: no se borra nada.
  assert.deepEqual(aDepurar([0, 1, 2].map((n) => de(n)), ahora), [])
  // 60 días seguidos, una por día, más un respaldo manual a las 03:00 de hoy y de hace 3 días.
  const todas = [...Array.from({ length: 60 }, (_, n) => de(n)), de(0, 3), de(3, 3)]
  const quedan = todas.filter((c) => !aDepurar(todas, ahora).includes(c)).sort()
  const dias = new Set(quedan.map((c) => fechaDeClave(c)!.toISOString().slice(0, 10)))
  // 7 diarias (31 al 25 de dic) + la de hoy a las 03:00 (menos de 24 h) + 4 semanales: la más nueva de las
  // semanas del lunes 28, 21, 14 y 7 de dic. Las dos primeras (31 y 27) ya son diarias; suman el 20 y el 13 (domingos).
  assert.deepEqual([...dias].sort(), ['2026-12-13', '2026-12-20', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'])
  assert.equal(quedan.length, 10)
  assert.ok(quedan.includes(de(0, 3)) && !quedan.includes(de(3, 3)), 'de un día viejo queda solo la más nueva')
  // Configurable por variables (valores inválidos → los de omisión).
  assert.deepEqual(retencionDe({}), { diarias: 7, semanales: 4 })
  assert.deepEqual(retencionDe({ EDUGRID_S3_RETENCION_DIARIAS: '3', EDUGRID_S3_RETENCION_SEMANALES: '1' }), { diarias: 3, semanales: 1 })
  assert.deepEqual(retencionDe({ EDUGRID_S3_RETENCION_DIARIAS: 'x', EDUGRID_S3_RETENCION_SEMANALES: '0' }), { diarias: 7, semanales: 4 })
  const corta = todas.filter((c) => !aDepurar(todas, ahora, { diarias: 3, semanales: 1 }).includes(c))
  assert.equal(corta.length, 4) // 31, 30, 29 + 03:00 de hoy (la semana actual ya está en las diarias)
  ok('retención: la más nueva de cada uno de los últimos 7 días, una por semana de las últimas 4 y todo lo de 24 h; configurable con EDUGRID_S3_RETENCION_*')
}

// ───────────── Bucket S3 simulado ─────────────
const bucket = new Map<string, Uint8Array>()
const red = { caida: false, alterar: false, peticiones: 0 }
const s3Falso = (async (input: RequestInfo | URL, init?: RequestInit) => {
  red.peticiones++
  const u = new URL(String(input))
  const metodo = init?.method ?? 'GET'
  const auth = String((init?.headers as Record<string, string>).authorization)
  // Cada petición va firmada con la llave (nunca con el secreto a la vista).
  assert.ok(auth.startsWith(`AWS4-HMAC-SHA256 Credential=${LLAVE}/`) && !auth.includes(SECRETO))
  if (red.caida) throw new TypeError('fetch failed (ECONNRESET)')
  const clave = decodeURIComponent(u.pathname.replace(new RegExp(`^/${BUCKET}/?`), ''))
  if (metodo === 'PUT') {
    const cuerpo = new Uint8Array(await new Response(init?.body).arrayBuffer())
    if (red.alterar && clave.endsWith('.json.gz')) cuerpo[cuerpo.length - 1]! ^= 1
    bucket.set(clave, cuerpo)
    return new Response('')
  }
  if (metodo === 'DELETE') return bucket.delete(clave), new Response(null, { status: 204 })
  if (u.searchParams.get('list-type') === '2') {
    const todas = [...bucket.keys()].filter((k) => k.startsWith(u.searchParams.get('prefix') ?? '')).sort()
    return new Response(`<ListBucketResult>${todas.map((k) => `<Contents><Key>${k}</Key><Size>${bucket.get(k)!.length}</Size></Contents>`).join('')}<IsTruncated>false</IsTruncated></ListBucketResult>`)
  }
  const b = bucket.get(clave)
  return b ? new Response(new Blob([new Uint8Array(b)])) : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 })
}) as typeof fetch
const r2: CopiaExterna = new CopiaCifrada(new CopiaS3({ endpoint: 'https://cuenta.r2.cloudflarestorage.com', bucket: BUCKET, region: 'auto', llave: LLAVE, secreto: SECRETO }, s3Falso), CLAVE_CIFRADO)

// ───────────── API con Postgres en memoria ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-14T08:00:00Z')
const buzon: Mensaje[] = []
const correo: AdaptadorCorreo = { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => (buzon.push(...m), m.map((x) => ({ para: x.para, enviado: true }))) }
const variables: Record<string, string | undefined> = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_CORREO_ALERTAS: 'alertas@edugrid.test', EDUGRID_TOKEN_SALUD: 'token-de-salud-de-prueba-m66' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(reloj), correo, copiaExterna: r2 }
const BASE = 'https://edugrid.test/api'
const pedir = async (ruta: 'datos' | `cuenta/${string}`, token?: string, cuerpo?: unknown, conEntorno: Entorno = entorno) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const req = new Request(`${BASE}/${ruta}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) })
  const r = ruta === 'datos' ? await manejarDatos(req, conEntorno) : await manejarCuenta(req, conEntorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
type Salud = {
  ok: boolean
  copiaExterna: { destino: string; configurada: boolean; proteccion: string | null; aviso?: string; retencion: unknown; ultima: { at: string; horas: number } | null; masAtrasada: { horas: number } | null }
  monitoreo: { respaldos: { ultimo: string | null; horasDesdeUltimo: number | null } }
  alertasCriticas: number
  alertas: { nivel: string; escuela?: string; texto: string; tipo?: string }[]
}
const salud = async (conEntorno: Entorno = entorno, token = false) =>
  (await (await manejarSalud(new Request(`${BASE}/salud`, token ? { headers: { authorization: 'Bearer token-de-salud-de-prueba-m66' } } : {}), conEntorno)).json()) as Salud
/** Corre el cron de respaldos con todas las escuelas «tocándoles» ya. */
const cron = async (conEntorno: Entorno = entorno) => {
  await pg.query(`update "respaldo_config" set proximo = $1`, [new Date(reloj - 3_600_000)])
  const r = await silencio(() => pedir('cuenta/respaldo-automatico', undefined, {}, conEntorno))
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body as { resultados: { escuela: string; estado: string; externa?: RegistroRespaldo['externa'] }[]; alertas: { texto: string; tipo?: string }[]; aviso: string; bitacora: number }
}
const bitacora = async (accion: string) => (await pg.query<{ school_id: string | null; detalle: string; admin: string }>(`select school_id, detalle, admin from "bitacora_plataforma" where accion = $1 order by at`, [accion])).rows

const r = await silencio(() =>
  pedir('cuenta/registro', undefined, {
    escuela: { nombre: 'Escuela M66 DEMO', niveles: ['primaria'], correoContacto: 'contacto@m66.demo' },
    admin: { nombre: 'Dirección M66', correo: 'dir@m66.demo', contrasena: 'Secreta-2026' },
    aceptaTerminos: true,
  }),
)
assert.equal(r.status, 201, JSON.stringify(r.body))
const A = r.body as unknown as SesionPublica
const escuela = A.escuela.id
const alumnos = Array.from({ length: 4 }, (_, i) => ({ id: `m66-al-${i}`, firstName: `SECRETO-M66-${i}`, lastName: 'DEMO', groupId: '', guardianIds: [], status: 'activo', qrCode: `M66${i}` }))
assert.equal((await pedir('datos', A.token, { op: 'insert', tabla: 'students', filas: alumnos })).status, 200)
assert.equal((await pedir('cuenta/respaldo-programacion', A.token, { activo: true, frecuencia: 'diario', hora: 2, dia: 0 })).status, 200)

// ───────────── C. Subida correcta ─────────────
{
  const c = await cron()
  const mio = c.resultados.find((x) => x.escuela === escuela)!
  assert.equal(mio.estado, 'ok')
  assert.equal(mio.externa?.estado, 'ok')
  assert.equal(mio.externa?.verificada, true)
  assert.equal(mio.externa?.cifrada, true)
  const clave = mio.externa!.clave!
  assert.ok(clave.startsWith(`respaldos/${escuela}/2026-12-14T08-00-00Z_`))
  // En el bucket: cifrado (no es gzip ni deja ver datos) y con su .sha256 de junto.
  const guardado = bucket.get(clave)!
  assert.ok(estaCifrado(guardado))
  assert.throws(() => gunzipSync(guardado))
  assert.ok(!Buffer.from(guardado).includes(Buffer.from('SECRETO-M66')))
  assert.equal(new TextDecoder().decode(bucket.get(`${clave}.sha256`)), mio.externa!.sha256)
  // Verificable: la herramienta de restauración la baja, la descifra y comprueba la huella.
  const { paquete } = await abrirCopia(r2, clave)
  assert.equal(paquete.manifiesto.escuela.id, escuela)
  assert.equal(paquete.datos.students.filter((s) => s.id.startsWith('m66-al-')).length, 4)
  // /api/salud: último respaldo y última copia externa con su antigüedad; sin llaves, bucket ni rutas.
  reloj += 5 * 3_600_000
  const s = await salud()
  assert.equal(s.copiaExterna.configurada, true)
  assert.equal(s.copiaExterna.destino, 'Cloudflare R2 · cifrada')
  assert.match(String(s.copiaExterna.proteccion), /AES-256-GCM/)
  assert.deepEqual(s.copiaExterna.ultima, { at: '2026-12-14T08:00:00.000Z', horas: 5 })
  assert.deepEqual(s.copiaExterna.retencion, { diarias: 7, semanales: 4 })
  assert.equal(s.monitoreo.respaldos.horasDesdeUltimo, 5)
  const texto = JSON.stringify(s)
  for (const x of [BUCKET, LLAVE, SECRETO, CLAVE_CIFRADO, 'respaldos/', escuela, 'r2.cloudflarestorage.com']) assert.ok(!texto.includes(x), `salud pública muestra ${x}`)
  assert.equal(s.alertas.filter((a) => a.tipo === 'copia-externa').length, 0)
  ok('subida correcta: cada respaldo automático deja en R2 una copia cifrada, con su .sha256 y verificada (leída de vuelta); /api/salud dice cuándo fue y hace cuántas horas, sin llaves, bucket ni rutas')
}

// ───────────── D. Fallo de red y copia alterada ─────────────
{
  reloj = Date.parse('2026-12-15T08:00:00Z')
  red.caida = true
  buzon.length = 0
  let c = await cron()
  red.caida = false
  let mio = c.resultados.find((x) => x.escuela === escuela)!
  assert.equal(mio.estado, 'ok', 'el respaldo en EDUGRID se guarda igual')
  assert.equal(mio.externa?.estado, 'fallo')
  assert.match(String(mio.externa?.motivo), /no respondió/)
  assert.ok(c.alertas.some((a) => a.tipo === 'copia-externa' && /falló/.test(a.texto)))
  assert.equal(c.aviso, 'correo')
  assert.ok(buzon.some((m) => m.texto.includes('La copia fuera de Neon falló')))
  let b = await bitacora('copia-externa-fallo')
  assert.equal(b.length, 1)
  assert.equal(b[0]!.school_id, escuela)
  assert.equal(b[0]!.admin, 'sistema:respaldos')
  // El historial de la escuela tiene el respaldo de hoy, disponible, aunque la copia externa falló.
  const hist = ((await pedir('cuenta/respaldo', A.token)).body as unknown as { historial: RegistroRespaldo[] }).historial
  assert.equal(hist[0]?.at, '2026-12-15T08:00:00.000Z')
  assert.equal(hist[0]?.externa?.estado, 'fallo')
  // El almacenamiento dice «ok» pero guarda otra cosa: la verificación lo detecta.
  reloj += 3_600_000
  red.alterar = true
  c = await cron()
  red.alterar = false
  mio = c.resultados.find((x) => x.escuela === escuela)!
  assert.equal(mio.externa?.estado, 'fallo')
  assert.match(String(mio.externa?.motivo), /no se pudo descifrar|no coincide/)
  b = await bitacora('copia-externa-fallo')
  assert.equal(b.length, 2)
  // La última copia buena sigue siendo la del 14 (el monitoreo no la pierde con los fallos).
  const mon = (await leerMonitoreo(ejecutor)).find((m) => m.escuela === escuela)!
  assert.equal(mon.respaldo?.externaOkAt, '2026-12-14T08:00:00.000Z')
  assert.equal(mon.respaldo?.externa?.estado, 'fallo')
  ok('fallo de red o copia alterada: el respaldo queda en EDUGRID, la copia externa «fallo» con motivo, alerta crítica por correo y entrada en la bitácora de la plataforma')
}

// ───────────── E. Más de 48 horas sin éxito ─────────────
{
  reloj = Date.parse('2026-12-16T09:00:00Z') // 49 h después de la última copia buena
  red.caida = true
  const c = await cron()
  red.caida = false
  assert.ok(c.alertas.some((a) => /lleva 49 horas sin éxito/.test(a.texto)))
  const b = await bitacora('copia-externa-vencida')
  assert.equal(b.length, 1)
  assert.match(b[0]!.detalle, /49 horas sin éxito/)
  const s = await salud(entorno, true)
  assert.equal(s.copiaExterna.ultima?.horas, 49)
  assert.ok(s.alertas.some((a) => a.nivel === 'critica' && a.escuela === escuela && /horas sin éxito/.test(a.texto)))
  assert.ok(s.alertasCriticas >= 2)
  // Al volver la red, la siguiente copia buena quita la alerta de antigüedad.
  reloj += 3_600_000
  const otra = await cron()
  assert.equal(otra.resultados.find((x) => x.escuela === escuela)?.externa?.estado, 'ok')
  const s2 = await salud()
  assert.equal(s2.copiaExterna.ultima?.horas, 0)
  assert.equal(s2.alertas.filter((a) => a.tipo === 'copia-externa').length, 0)
  ok('más de 48 horas sin copia externa buena: alerta crítica en el cron, en /api/salud y en la bitácora; se quita sola con la siguiente copia buena')
}

// ───────────── F. Variables ausentes ─────────────
{
  const sinS3: Entorno = { ...entorno, copiaExterna: copiaExternaDe({}) }
  reloj += 3_600_000
  const c = await cron(sinS3)
  const mio = c.resultados.find((x) => x.escuela === escuela)!
  assert.equal(mio.estado, 'ok')
  assert.equal(mio.externa?.estado, 'pendiente')
  const b = await bitacora('copia-externa-pendiente')
  assert.equal(b.length, 1)
  assert.match(b[0]!.detalle, /EDUGRID_S3_/)
  const s = await salud(sinS3)
  assert.equal(s.ok, true)
  assert.equal(s.copiaExterna.configurada, false)
  assert.equal(s.copiaExterna.proteccion, null)
  assert.match(String(s.copiaExterna.aviso), /EDUGRID_S3_/)
  assert.ok(s.alertas.some((a) => a.nivel === 'aviso' && /fuera de Neon/.test(a.texto)))
  // Sin destino, la antigüedad no alerta (no hay a dónde copiar; el aviso de arriba lo dice).
  assert.equal(s.alertas.filter((a) => /horas sin éxito/.test(a.texto)).length, 0)
  // El respaldo manual también funciona sin variables.
  const m = await pedir('cuenta/respaldo-ahora', A.token, {}, sinS3)
  assert.equal(m.status, 201)
  assert.equal((m.body as unknown as RegistroRespaldo).externa?.estado, 'pendiente')
  ok('sin variables EDUGRID_S3_*: los respaldos siguen igual, la copia queda «pendiente», /api/salud muestra el aviso y la bitácora lo registra')
}

// ───────────── G. Restauración desde la copia externa ─────────────
{
  const ultima = [...bucket.keys()].filter((k) => k.startsWith(`respaldos/${escuela}/`) && k.endsWith('.json.gz')).sort().at(-1)!
  // Se borran los alumnos y además TODO el historial de respaldos: la única fuente es R2.
  assert.equal((await pedir('datos', A.token, { op: 'lote', operaciones: alumnos.map((x) => ({ op: 'remove', tabla: 'students', id: x.id })) })).status, 200)
  await pg.query(`delete from "respaldos" where school_id = $1`, [escuela])
  const lista = (await pedir('cuenta/respaldo-externa', A.token)).body as unknown as { copias: { clave: string }[] }
  assert.equal(lista.copias[0]?.clave, ultima)
  const rr = await pedir('cuenta/respaldo-restaurar-externa', A.token, { clave: ultima, confirmacion: 'RESTAURAR' })
  assert.equal(rr.status, 200, JSON.stringify(rr.body))
  const datos = (await pedir('datos', A.token)).body as unknown as Database
  assert.deepEqual(datos.students.filter((s) => s.id.startsWith('m66-al-')).map((s) => s.firstName).sort(), alumnos.map((a) => a.firstName))
  // Sin la clave de cifrado (o con otra) la copia no se puede leer: no se restaura nada a ciegas.
  const otraClave: Entorno = { ...entorno, copiaExterna: new CopiaCifrada(new CopiaS3({ endpoint: 'https://cuenta.r2.cloudflarestorage.com', bucket: BUCKET, region: 'auto', llave: LLAVE, secreto: SECRETO }, s3Falso), `${CLAVE_CIFRADO}-otra`) }
  const mal = await silencio(() => pedir('cuenta/respaldo-restaurar-externa', A.token, { clave: ultima, confirmacion: 'RESTAURAR' }, otraClave))
  assert.ok(mal.status >= 400)
  await assert.rejects(abrirCopia(new CopiaS3({ endpoint: 'https://cuenta.r2.cloudflarestorage.com', bucket: BUCKET, region: 'auto', llave: LLAVE, secreto: SECRETO }, s3Falso), ultima), /huella|incorrect header|invalid/i)
  ok('restauración probada: con la base sin historial, se restaura desde la copia cifrada de R2 (huella del .sha256) y los datos vuelven; con otra clave no se restaura')
}

// ───────────── H. Limpieza por retención ─────────────
{
  // 40 días de respaldos automáticos diarios: el bucket queda con 7 diarias + las semanales.
  const inicio = Date.parse('2026-12-17T08:00:00Z')
  for (let d = 0; d < 40; d++) {
    reloj = inicio + d * 86_400_000
    const c = await cron()
    assert.equal(c.resultados.find((x) => x.escuela === escuela)?.externa?.estado, 'ok')
  }
  const paquetes = [...bucket.keys()].filter((k) => k.startsWith(`respaldos/${escuela}/`) && k.endsWith('.json.gz')).sort()
  const huellas = [...bucket.keys()].filter((k) => k.endsWith('.sha256'))
  assert.deepEqual(huellas.sort(), paquetes.map((k) => `${k}.sha256`), 'cada paquete con su .sha256 y ninguna huella huérfana')
  assert.deepEqual(aDepurar(paquetes, new Date(reloj)), [], 'nada vencido en el bucket')
  const dias = paquetes.map((k) => fechaDeClave(k)!.toISOString().slice(0, 10))
  assert.equal(new Set(dias).size, dias.length, 'una copia por día')
  assert.ok(paquetes.length >= 7 && paquetes.length <= 11, `quedaron ${paquetes.length}`)
  assert.deepEqual(dias.slice(-7), Array.from({ length: 7 }, (_, i) => new Date(reloj - (6 - i) * 86_400_000).toISOString().slice(0, 10)))
  const semanas = new Set(paquetes.map((k) => { const f = fechaDeClave(k)!; return Math.floor((f.getTime() / 86_400_000 + 3) / 7) }))
  assert.ok(semanas.size >= 4, 'al menos 4 semanas distintas')
  ok(`limpieza por retención: tras 40 días de respaldos el bucket conserva ${paquetes.length} copias (las 7 diarias + una por semana), cada una con su .sha256`)
}

console.log(`  (bucket simulado: ${red.peticiones} peticiones S3 firmadas)`)
await pg.close()
console.log(`Mensaje 66: ${pasos} comprobaciones correctas.`)
