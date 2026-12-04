/**
 * Mensaje 40 — contratación con lectura obligatoria, licencia por correo y suspensión por falta de pago.
 * Corre en `npm run prueba:api` con Postgres en memoria (PGlite), Conekta simulado y un buzón en memoria:
 *   1. Precios: fórmula de Diego, IVA desglosado, anual = 9 × mensual, Piloto Fundador.
 *   2. Lectura: sin scroll hasta abajo (o demasiado rápido) no hay lectura terminada; sin las 3, no hay orden.
 *   3. Pago: suscripción, licencia EDU-AAAA-NNNN y evidencia (versión + hash + scroll + IP), sin duplicar.
 *   4. Correo con los 2 PDF; si falla, el pago sigue y el pendiente queda registrado y se reenvía.
 *   5. La evidencia no se puede editar ni borrar.
 *   6. Suspendida: alumno nuevo y cobro a familias → 402; ver y exportar siguen; renovar reactiva.
 *   7. Renovación sin cambio de versión no pide lecturas; con versión nueva, sí.
 *   8. Avisos de vencimiento (una sola vez por etapa) y cancelación.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import type { AdaptadorCorreo, Mensaje } from '../api/_lib/correo'
import { sha256 } from '../api/_lib/suscripcion'
import { cotizar, estadoEn, finDePeriodo, precioMensual } from '../src/lib/planes'
import { DOCUMENTOS, TERMINOS_VERSION, textoCanonico } from '../src/lib/legal'
import type { Database } from '../src/data/types'
import type { PanelSuscripcion, ResultadoContratacion } from '../src/data/suscripcionTipos'
import type { SesionPublica } from '../src/data/cuentaTipos'

let pasos = 0
const ok = (m: string) => console.log(`✓ M40-${++pasos}. ${m}`)
console.log('Mensaje 40: contratación, licencia y suspensión')

// ───────────── 1. Precios ─────────────
assert.deepEqual(precioMensual(1), { precio: 9, tramo: 'por-alumno' })
assert.deepEqual(precioMensual(60), { precio: 540, tramo: 'por-alumno' })
assert.deepEqual(precioMensual(110), { precio: 990, tramo: 'esencial' })
assert.deepEqual(precioMensual(150), { precio: 990, tramo: 'esencial' })
assert.deepEqual(precioMensual(200), { precio: 1340, tramo: 'esencial' })
assert.deepEqual(precioMensual(400), { precio: 1990, tramo: 'profesional' })
assert.deepEqual(precioMensual(1000), { precio: 4490, tramo: 'institucional' })
for (let n = 1; n <= 1500; n++) {
  const esperado = Math.min(9 * n, 990 + 7 * Math.max(0, n - 150), 1990 + 6 * Math.max(0, n - 400), 3990 + 5 * Math.max(0, n - 900))
  assert.equal(precioMensual(n).precio, esperado, `precio de ${n} alumnos`)
}
const m = cotizar(120, 'mensual')
assert.deepEqual([m.subtotal, m.iva, m.total], [990, 158.4, 1148.4])
const a = cotizar(120, 'anual')
assert.deepEqual([a.subtotal, a.iva, a.total, a.meses], [8910, 1425.6, 10335.6, 12])
assert.equal(cotizar(120, 'anual', { fundadora: true }).subtotal, 4455)
assert.equal(finDePeriodo(new Date('2026-01-31T12:00:00Z'), 1).toISOString(), '2026-02-28T12:00:00.000Z')
assert.equal(estadoEn({ finAt: '2026-12-10T00:00:00Z' }, new Date('2026-12-12T00:00:00Z')), 'en_gracia')
assert.equal(estadoEn({ finAt: '2026-12-10T00:00:00Z' }, new Date('2026-12-15T00:00:01Z')), 'suspendida')
assert.equal(estadoEn({ finAt: '2026-12-10T00:00:00Z', canceladaAt: '2026-12-01T00:00:00Z' }, new Date('2026-12-05T00:00:00Z')), 'cancelada')
assert.equal(estadoEn({ finAt: '2026-12-10T00:00:00Z', canceladaAt: '2026-12-01T00:00:00Z' }, new Date('2026-12-10T00:00:01Z')), 'suspendida')
ok('precios: mínimo entre por alumno y tramos (1 a 1,500 alumnos), IVA 16 % desglosado, anual = 9 × mensual, fundadora 50 %; estados por fecha')

// ───────────── Entorno ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ejecutor = ejecutorPglite(new PGlite())
let reloj = Date.parse('2026-12-04T16:00:00Z')
const variables: Record<string, string | undefined> = {
  EDUGRID_SIMULAR_PRUEBA: 'si',
  CONEKTA_PRIVATE_KEY: 'key_test_PRIVm40inventada',
  VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm40inventada',
  EDUGRID_LECTURA_MIN_MS: '2000',
}
const buzon: Mensaje[] = []
let correoFalla = true
const correo: AdaptadorCorreo = {
  nombre: 'Buzón de prueba',
  demo: false,
  enviar: async (ms) => {
    if (correoFalla) return ms.map((x) => ({ para: x.para, enviado: false, motivo: 'Dominio sin verificar (simulado).' }))
    buzon.push(...ms)
    return ms.map((x) => ({ para: x.para, enviado: true }))
  },
}
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(reloj), correo, conekta: conektaSimulado() }
const BASE = 'https://edugrid.test/api'
const avisos: string[] = []
const [log, warn] = [console.log, console.warn]
console.warn = (...x: unknown[]) => void avisos.push(x.join(' '))
console.log = (...x: unknown[]) => (String(x[0]).startsWith('[edugrid-') ? undefined : log(...x))

const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, token?: string, query = '') => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7', 'user-agent': 'prueba-m40' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const datos = async (token: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${token}` }
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}

const reg = await cuenta<SesionPublica>('registro', {
  escuela: { nombre: 'Colegio Contrato DEMO', niveles: ['primaria'], correoContacto: 'contacto@contrato.example.com' },
  admin: { nombre: 'Dirección Contrato', correo: 'dir@contrato.example.com', contrasena: 'Contrato-2026' },
  aceptaTerminos: true,
})
assert.equal(reg.status, 201, reg.body.error)
const token = reg.body.token
assert.equal(reg.body.suscripcion, null)

// Panel sin suscripción: alumnos 0, documentos vigentes con hash del texto canónico.
let p = await cuenta<PanelSuscripcion>('suscripcion', undefined, token)
assert.equal(p.status, 200, p.body.error)
assert.equal(p.body.alumnos, 0)
assert.equal(p.body.aceptacionVigente, null)
assert.equal(p.body.cobro.disponible, true)
assert.equal(p.body.cobro.modo, 'pruebas')
for (const d of p.body.documentos) assert.equal(d.hash, sha256(textoCanonico(DOCUMENTOS[d.id], TERMINOS_VERSION)))
assert.ok(p.body.documentos.every((d) => d.version === '2026-12-04-borrador'))
ok('panel: documentos vigentes 2026-12-04-borrador con huella SHA-256 del texto; Conekta de EDUGRID en modo de pruebas')

// ───────────── 2. Lectura con scroll ─────────────
const lecturas: Record<string, string> = {}
for (const d of ['terminos', 'aviso-privacidad', 'tratamiento-datos']) {
  const r = await cuenta<{ lecturaId: string }>('suscripcion-lectura', { accion: 'abrir', documento: d }, token)
  assert.equal(r.status, 200, r.body.error)
  lecturas[d] = r.body.lecturaId
}
// Sin llegar al final (más de 24 px antes), no se termina.
let r = await cuenta('suscripcion-lectura', { accion: 'terminar', lecturaId: lecturas.terminos, metricas: { scrollTop: 900, clientHeight: 300, scrollHeight: 1300 } }, token)
assert.equal(r.status, 409)
assert.equal(r.body.motivo, 'falta-scroll')
// Al final pero demasiado rápido.
r = await cuenta('suscripcion-lectura', { accion: 'terminar', lecturaId: lecturas.terminos, metricas: { scrollTop: 980, clientHeight: 300, scrollHeight: 1300 } }, token)
assert.equal(r.status, 409)
assert.equal(r.body.motivo, 'muy-rapido')
// Sin lecturas terminadas no hay orden (aunque la app diga que marcó las casillas).
r = await cuenta('suscripcion-orden', { plan: 'mensual', alumnosEstimados: 120, lecturas }, token)
assert.equal(r.status, 409)
r = await cuenta('suscripcion-orden', { plan: 'mensual', alumnosEstimados: 120 }, token)
assert.equal(r.status, 400)
reloj += 2500
for (const d of ['terminos', 'aviso-privacidad']) {
  r = await cuenta('suscripcion-lectura', { accion: 'terminar', lecturaId: lecturas[d], metricas: { scrollTop: 1000, clientHeight: 300, scrollHeight: 1300 } }, token)
  assert.equal(r.status, 200, r.body.error)
}
r = await cuenta('suscripcion-orden', { plan: 'mensual', alumnosEstimados: 120, lecturas }, token)
assert.equal(r.status, 409, 'falta el tercer documento')
assert.equal(r.body.documento, 'tratamiento-datos')
r = await cuenta('suscripcion-lectura', { accion: 'terminar', lecturaId: lecturas['tratamiento-datos'], metricas: { scrollTop: 977, clientHeight: 300, scrollHeight: 1300 } }, token)
assert.equal(r.status, 200, 'dentro de la tolerancia de 24 px')
ok('lectura: sin scroll hasta abajo (tolerancia 24 px) o leída en segundos no se termina; sin las 3 lecturas el servidor no crea la orden')

// ───────────── 3. Pago ─────────────
r = await cuenta('suscripcion-orden', { plan: 'mensual', lecturas }, token)
assert.equal(r.status, 400, 'sin alumnos registrados se pide el número estimado')
const orden = await cuenta<{ contratacionId: string; ordenId: string; urlPago: string; cotizacion: { total: number } }>('suscripcion-orden', { plan: 'mensual', alumnosEstimados: 120, lecturas }, token)
assert.equal(orden.status, 201, orden.body.error)
assert.match(orden.body.urlPago, /^https:\/\/pay\.conekta\.com\//)
assert.equal(orden.body.cotizacion.total, 1148.4)
const pagado = await cuenta<ResultadoContratacion>('suscripcion-confirmar', { contratacionId: orden.body.contratacionId }, token)
assert.equal(pagado.status, 200, pagado.body.error)
assert.equal(pagado.body.estado, 'pagado')
assert.equal(pagado.body.folio, 'EDU-2026-0001')
assert.equal(pagado.body.suscripcion?.total, 1148.4)
assert.equal(pagado.body.suscripcion?.iva, 158.4)
// Confirmar dos veces no duplica nada.
const otra = await cuenta<ResultadoContratacion>('suscripcion-confirmar', { contratacionId: orden.body.contratacionId }, token)
assert.equal(otra.body.folio, 'EDU-2026-0001')
const filas = await ejecutor.consulta(`select (select count(*)::int from suscripciones) as s, (select count(*)::int from licencias) as l, (select count(*)::int from aceptaciones_documentos) as a`)
assert.deepEqual(filas[0], { s: 1, l: 1, a: 3 })
const acept = await ejecutor.consulta(`select documento, version, hash, scroll_confirmado, ip, nombre, correo, lectura from aceptaciones_documentos order by documento`)
for (const f of acept) {
  assert.equal(f.version, TERMINOS_VERSION)
  assert.equal(f.hash, sha256(textoCanonico(DOCUMENTOS[f.documento as 'terminos'], TERMINOS_VERSION)))
  assert.equal(f.scroll_confirmado, true)
  assert.equal(f.ip, '203.0.113.7')
  assert.equal(f.correo, 'dir@contrato.example.com')
  assert.ok((f.lectura as { finalAt?: string }).finalAt)
}
ok('pago de prueba: suscripción (1,148.40 = 990 + IVA 158.40), licencia EDU-2026-0001 y 3 aceptaciones con versión, hash, scroll e IP; confirmar dos veces no duplica')

// ───────────── 4. Correo ─────────────
assert.equal(pagado.body.correo?.enviado, false)
assert.ok(avisos.some((x) => x.includes('Correo pendiente (licencia)')), 'el pendiente queda en el log')
p = await cuenta<PanelSuscripcion>('suscripcion', undefined, token)
assert.equal(p.body.pendientes.length, 1)
assert.equal(p.body.pendientes[0]!.folio, 'EDU-2026-0001')
assert.equal(p.body.suscripcion?.estado, 'activa')
const pdfLic = await cuenta<{ nombre: string; datos: string }>('suscripcion-pdf', undefined, token, '?tipo=licencia&folio=EDU-2026-0001')
assert.equal(pdfLic.status, 200, pdfLic.body.error)
assert.ok(Buffer.from(pdfLic.body.datos, 'base64').subarray(0, 5).toString() === '%PDF-')
const pdfTer = await cuenta<{ nombre: string; datos: string }>('suscripcion-pdf', undefined, token, '?tipo=terminos')
assert.match(pdfTer.body.nombre, /Terminos-y-condiciones-2026-12-04-borrador\.pdf/)
correoFalla = false
r = await cuenta('suscripcion-reenviar', { folio: 'EDU-2026-0001' }, token)
assert.equal(r.body.enviado, true)
const llego = buzon.find((x) => x.asunto === 'Tu licencia de EDUGRID — folio EDU-2026-0001')
assert.ok(llego, 'llega el correo con el asunto pedido')
assert.deepEqual(llego.adjuntos?.map((x) => x.nombre), ['Licencia-EDUGRID-EDU-2026-0001.pdf', 'Terminos-y-condiciones-2026-12-04-borrador.pdf'])
assert.match(llego.texto, /Plan: mensual para 120 alumnos/)
p = await cuenta<PanelSuscripcion>('suscripcion', undefined, token)
assert.equal(p.body.pendientes.length, 0)
ok('correo: si falla, el pago queda firme, el pendiente se ve en el panel y en el log; con el correo funcionando se reenvía con los 2 PDF')

// ───────────── 5. Evidencia inmutable ─────────────
await assert.rejects(ejecutor.consulta(`update aceptaciones_documentos set version = 'otra'`), /no se puede editar ni borrar/)
await assert.rejects(ejecutor.consulta(`delete from aceptaciones_documentos`), /no se puede editar ni borrar/)
ok('la evidencia de aceptación no se puede editar ni borrar (disparador en la base)')

// ───────────── 6. Suspendida ─────────────
r = await cuenta('suscripcion-simular', { accion: 'suspendida' }, token)
assert.equal(r.status, 200, r.body.error)
const ses = await cuenta<SesionPublica>('sesion', undefined, token)
assert.equal(ses.body.suscripcion?.estado, 'suspendida')
assert.equal(ses.body.suscripcion?.bloqueada, true)
const todo = await datos(token)
assert.equal(todo.status, 200, 'ver y exportar sigue funcionando')
const alumno = { id: 'st-m40-nuevo', firstName: 'Nueva', lastName: 'Alumna', status: 'activo', guardianIds: [] }
const alta = await datos(token, { op: 'insert', tabla: 'students', filas: [alumno] })
assert.equal(alta.status, 402)
assert.match(alta.body.error ?? '', /suspendida/)
const cargo = await datos(token, { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-m40', studentId: 'x', amount: 100 }] })
assert.equal(cargo.status, 402)
r = await cuenta('conekta-orden', { cargoId: 'x', metodo: 'tarjeta' }, token)
assert.equal(r.status, 402)
// Cambiar datos que ya existen (no son alumnos nuevos) sí se puede.
const nota = await datos(token, { op: 'meta', cambios: { nota: 'ok' } })
assert.equal(nota.status, 200)
ok('suspendida: alumno nuevo, cargo nuevo y cobro en línea → 402 con mensaje claro; /api/datos (ver y exportar) responde 200')

// Reactivar en un clic: la aceptación sigue vigente, no se piden lecturas.
const renov = await cuenta<{ contratacionId: string; inicioAt: string }>('suscripcion-orden', { plan: 'anual', alumnosEstimados: 120 }, token)
assert.equal(renov.status, 201, renov.body.error)
assert.equal(new Date(renov.body.inicioAt).getTime(), reloj, 'suspendida: el periodo nuevo empieza hoy')
const reac = await cuenta<ResultadoContratacion>('suscripcion-confirmar', { contratacionId: renov.body.contratacionId }, token)
assert.equal(reac.body.folio, 'EDU-2026-0002')
assert.equal(reac.body.suscripcion?.total, 10335.6)
assert.equal((await datos(token, { op: 'insert', tabla: 'students', filas: [alumno] })).status, 200)
assert.equal((await ejecutor.consulta(`select count(*)::int as n from aceptaciones_documentos`))[0]?.n, 3, 'renovar sin cambios no crea aceptaciones nuevas')
ok('reactivar: renovación en un clic sin volver a leer (misma versión), folio EDU-2026-0002 y ya se puede dar de alta un alumno')

// ───────────── 7. Versión nueva → re-aceptación ─────────────
r = await cuenta<PanelSuscripcion>('suscripcion-simular', { accion: 'nueva-version' }, token)
const conNueva = r.body as unknown as PanelSuscripcion
assert.equal(conNueva.aceptacionVigente, null)
assert.ok(conNueva.documentos[0]!.version.startsWith('2026-12-04-borrador+sim'))
r = await cuenta('suscripcion-orden', { plan: 'mensual' }, token)
assert.equal(r.status, 400)
assert.equal(r.body.motivo, 'faltan-lecturas')
ok('versión nueva de los documentos: la renovación exige volver a leer con scroll')

// ───────────── 8. Avisos y cancelación ─────────────
// El cron diario (sin sesión) manda el aviso de la etapa que llegó: 7 días antes.
const ultima = (await ejecutor.consulta(`select id from suscripciones order by fin_at desc limit 1`))[0]!.id
await ejecutor.consulta(`update suscripciones set fin_at = $1 where id = $2`, [new Date(reloj + 7 * 86_400_000 - 60_000), ultima])
const cron = await cuenta<{ escuelas: number; avisos: { tipo: string }[] }>('suscripcion-avisos', {})
assert.equal(cron.status, 200, cron.body.error)
assert.deepEqual(cron.body.avisos.map((x) => x.tipo), ['vence-7'])
assert.ok(buzon.some((x) => x.asunto === 'Tu suscripción de EDUGRID vence en 7 días'))
const cron2 = await cuenta<{ avisos: unknown[] }>('suscripcion-avisos', {})
assert.equal(cron2.body.avisos.length, 0, 'cada aviso sale una sola vez')
// Al abrir el panel también se revisan (por si el cron no corrió): 3 días antes.
r = await cuenta('suscripcion-simular', { accion: 'vence-en-3' }, token)
assert.equal(buzon.filter((x) => x.asunto === 'Tu suscripción de EDUGRID vence en 3 días').length, 1)
r = await cuenta<PanelSuscripcion>('suscripcion-cancelar', {}, token)
assert.equal((r.body as unknown as PanelSuscripcion).suscripcion?.estado, 'cancelada')
assert.equal((await datos(token, { op: 'insert', tabla: 'students', filas: [{ ...alumno, id: 'st-m40-2' }] })).status, 200, 'cancelada: sigue hasta el fin del periodo')
ok('avisos de vencimiento por correo una sola vez por etapa; cancelar deja el servicio hasta el fin del periodo')

;[console.log, console.warn] = [log, warn]
console.log(`Mensaje 40: ${pasos} comprobaciones en verde`)
