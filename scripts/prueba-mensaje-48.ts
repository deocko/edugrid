/**
 * Mensaje 48 — campus virtual en tres escenarios, con Postgres en memoria (PGlite) y Conekta SIMULADO
 * (nunca llama a internet; llaves inventadas). Corre dentro de `npm run prueba:api`.
 *   1. Precio: los 15 ejemplos del Mensaje 43 dan lo mismo con derecho «base»; campus $3.50 por alumno al mes.
 *   2. Menú y rutas por escenario en los 4 perfiles (base / ambos / campus).
 *   3. Registro «solo campus»: misma escuela, mismo login, derecho «campus».
 *   4. Añadir y quitar el campus (T5): en prueba, con ciclo pagado (prorrateo con el mismo pago) y al final del ciclo.
 *   5. Renovación y contratación cobran el derecho; Términos con versión nueva.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import type { AdaptadorCorreo, Mensaje } from '../api/_lib/correo'
import { enEscuela } from '../api/_lib/servicio'
import type { Database, Role, Student } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { DOCUMENTOS_ACEPTABLES, hashDocumento } from '../src/data/legal'
import { TERMINOS } from '../src/data/legal/terminos'
import { TERMINOS_VERSION } from '../src/lib/legal'
import { calcularPrecio, cotizar, TARIFAS_VIGENTES, type TablaTarifas } from '../src/lib/planes'
import { cotizarProducto, destinoCalificaciones, tarifaCampusCentavos, TARIFA_CAMPUS_POR_VERSION, prorrateoCampus, RUTA_CAMPUS, rutaPermitida } from '../src/lib/productos'
import { barFor, homeFor, hubFor, navFor } from '../src/layout/nav'
import { RUTA_AULA, rutaCurso } from '../src/lib/campus'
import { tiposPara } from '../src/lib/buscador'
import type { EstadoContratacion, PanelSuscripcion, ResultadoCambioCampus, ResultadoContratacion } from '../src/lib/suscripcion'

const log = console.log
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M48 ${++pasos}. ${m}`)

// ───────────── 1. Precio ─────────────
const EJEMPLOS: [number, number, number, number, number][] = [
  [30, 597, 5970, 298.5, 19.9], [49, 975.1, 9751, 487.55, 19.9], [50, 995, 9950, 497.5, 19.9], [51, 1009, 10090, 504.5, 19.78],
  [100, 1695, 16950, 847.5, 16.95], [150, 2395, 23950, 1197.5, 15.97], [151, 2405, 24050, 1202.5, 15.93], [200, 2895, 28950, 1447.5, 14.48],
  [300, 3895, 38950, 1947.5, 12.98], [301, 3902, 39020, 1951, 12.96], [500, 5295, 52950, 2647.5, 10.59], [501, 5300, 53000, 2650, 10.58],
  [900, 7295, 72950, 3647.5, 8.11], [901, 7298.5, 72985, 3649.25, 8.1], [1000, 7645, 76450, 3822.5, 7.65],
]
for (const [n, mensual, anual, fundador, porAlumno] of EJEMPLOS) {
  const p = calcularPrecio(n)
  assert.deepEqual([p.precioMensual, p.precioAnual, cotizar(n, 'mensual', true).total, p.porAlumno], [mensual, anual, fundador, porAlumno], `${n} alumnos`)
  for (const plan of ['mensual', 'anual'] as const)
    for (const f of [false, true]) {
      const { producto, gestion, campus, campusMensual, ...resto } = cotizarProducto(n, plan, 'base', f)
      assert.deepEqual(resto, cotizar(n, plan, f), `${n} ${plan} base = cotizar`)
      assert.equal(producto, 'base')
      assert.equal(campus + campusMensual, 0)
      assert.equal(gestion, cotizar(n, plan, f).total)
    }
  const a = cotizarProducto(n, 'mensual', 'ambos')
  assert.equal(Math.round(a.total * 100), Math.round(mensual * 100) + n * 350, `${n}: ambos = gestión + n × $3.50`)
  assert.equal(a.campus, (n * 350) / 100)
  const c = cotizarProducto(n, 'mensual', 'campus')
  assert.equal(Math.round(c.total * 100), n * 350, `${n}: solo campus = n × $3.50`)
  assert.equal(Math.round((c.subtotal + c.iva) * 100), n * 350, `${n}: campus con IVA incluido (subtotal + IVA = total)`)
  assert.equal(Math.round(cotizarProducto(n, 'anual', 'campus').total * 100), n * 350 * 12, `${n}: campus anual = 12 meses`)
  assert.equal(Math.round(cotizarProducto(n, 'anual', 'ambos', true).total * 100), Math.round((anual / 2) * 100) + n * 350 * 12, `${n}: Fundador solo descuenta la gestión`)
  assert.equal(cotizarProducto(n, 'mensual', 'campus', true).descuento, 0)
}
ok('los 15 ejemplos del Mensaje 43 dan exactamente lo mismo; con derecho «base» la cotización es idéntica a cotizar()')
ok('campus = $3.50 por alumno al mes con IVA incluido (solo o combinado); anual 12 meses; Fundador y anual 10x solo en la gestión')

const d = (s: string) => new Date(s)
let pr = prorrateoCampus(100, 'mensual', d('2026-12-01T00:00:00Z'), d('2027-01-01T00:00:00Z'), d('2026-12-16T00:00:00Z'))
assert.deepEqual([pr.dias, pr.diasPeriodo, pr.total], [16, 31, 180.65])
assert.equal(Math.round((pr.subtotal + pr.iva) * 100), Math.round(pr.total * 100))
pr = prorrateoCampus(10, 'anual', d('2026-01-01T00:00:00Z'), d('2027-01-01T00:00:00Z'), d('2026-07-02T00:00:00Z'))
assert.deepEqual([pr.dias, pr.diasPeriodo, pr.total], [183, 365, 210.58])
assert.equal(prorrateoCampus(10, 'mensual', d('2026-12-01T00:00:00Z'), d('2027-01-01T00:00:00Z'), d('2027-01-02T00:00:00Z')).total, 0)
ok('prorrateo al ciclo vigente: 100 alumnos con 16 de 31 días = $180.65; 10 alumnos anual a la mitad = $210.58; ciclo terminado = $0')

// ───────────── 2. Menú y rutas ─────────────
const ROLES: Role[] = ['admin', 'docente', 'familia', 'alumno']
const GESTION = ['/admin/alumnos', '/admin/calificaciones', '/docente/asistencia', '/docente/calificaciones', '/pagos', '/facturacion', '/familia/pagos', '/alumno/calificaciones', '/admin/escuela', '/alumnos/st-1', '/admin/bitacora', '/avisos']
for (const role of ROLES) {
  const base = navFor({ role, producto: 'base', conCuenta: true }).map((i) => i.to)
  assert.ok(!base.includes(RUTA_CAMPUS), `${role} base: sin Campus`)
  assert.deepEqual(base, navFor({ role, conCuenta: true }).map((i) => i.to), `${role}: sin derecho = base (menú de hoy sin cambios)`)
  // Mensaje 114: «Mis tarjetas» (tarjetas de prueba) solo existe en la demo pública; lo demás es igual.
  assert.deepEqual(base, navFor({ role }).map((i) => i.to).filter((r) => r !== '/familia/tarjetas'), `${role}: con cuenta, el mismo menú que la demo`)
  assert.ok(!barFor({ role, producto: 'base', conCuenta: true }).some((i) => i.to === RUTA_CAMPUS))
  const ambos = navFor({ role, producto: 'ambos', conCuenta: true }).map((i) => i.to)
  assert.deepEqual(ambos.filter((r) => r !== RUTA_CAMPUS), base, `${role} ambos: base + Campus`)
  assert.ok(ambos.includes(RUTA_CAMPUS), `${role} ambos: con Campus`)
  // Mensaje 47: sin la cuenta de la escuela (demo pública) no hay campus, aunque el derecho lo incluya.
  assert.ok(!navFor({ role, producto: 'ambos' }).some((i) => i.to === RUTA_CAMPUS), `${role} demo: sin Campus`)
  const campus = navFor({ role, producto: 'campus', conCuenta: true }).map((i) => i.to)
  assert.ok(campus.includes(RUTA_CAMPUS), `${role} campus: con Campus`)
  for (const r of campus) assert.ok(rutaPermitida('campus', r), `${role} campus: ${r} no debería estar`)
  assert.equal(homeFor({ role, producto: 'campus' }), RUTA_CAMPUS)
  assert.equal(homeFor({ role, producto: 'ambos' }), homeFor({ role }))
  for (const h of hubFor({ role, producto: 'campus' }).items) assert.ok(rutaPermitida('campus', h.to), `${role} campus: tarjeta ${h.to}`)
  assert.deepEqual(tiposPara({ role, producto: 'campus' }), [], `${role} campus: el buscador no ofrece nada de gestión`)
}
assert.deepEqual(navFor({ role: 'admin', producto: 'campus', conCuenta: true }).map((i) => i.to), [RUTA_CAMPUS, '/admin/usuarios-campus', '/admin/ajustes', '/admin/permisos']) // Mensaje 52: + Usuarios del campus
assert.deepEqual(hubFor({ role: 'admin', producto: 'campus' }).items.map((i) => i.to), ['/perfil', '/ajustes/notificaciones', '/admin/usuarios-campus', '/admin/permisos', '/admin/suscripcion', '/privacidad'])
assert.deepEqual(hubFor({ role: 'docente', producto: 'campus' }).items.map((i) => i.to), ['/perfil', '/ajustes/notificaciones', '/privacidad'])
// La pestaña es el aula del Mensaje 47 y sus cursos siguen el mismo derecho.
assert.equal(RUTA_CAMPUS, RUTA_AULA)
assert.equal(rutaPermitida('base', rutaCurso('c-1')), false)
assert.equal(rutaPermitida('campus', rutaCurso('c-1')), true)
assert.equal(rutaPermitida('ambos', rutaCurso('c-1')), true)
for (const r of GESTION) {
  assert.equal(rutaPermitida('campus', r), false, `solo campus rechaza ${r}`)
  assert.equal(rutaPermitida('base', r), true)
  assert.equal(rutaPermitida('ambos', r), true)
}
assert.equal(rutaPermitida('base', RUTA_CAMPUS), false)
assert.equal(rutaPermitida(undefined, RUTA_CAMPUS), false)
assert.equal(rutaPermitida('ambos', RUTA_CAMPUS), true)
for (const r of ['/perfil', '/notificaciones', '/ajustes/notificaciones', '/admin/permisos', '/admin/suscripcion']) assert.equal(rutaPermitida('campus', r), true, r)
assert.equal(destinoCalificaciones('ambos'), 'control-escolar')
assert.equal(destinoCalificaciones('campus'), 'campus')
ok('menú: base sin Campus; la demo pública nunca ve Campus (Mensaje 47); ambos = base + Campus en los 4 perfiles; solo campus = Campus + Usuarios y roles + Perfil + Notificaciones')
ok('rutas: solo campus rechaza alumnado, calificaciones, asistencia, pagos, CFDI, ciclos, bitácora y avisos; base rechaza el Campus')

// ───────────── 3–5. API ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-06T17:00:00Z')
const buzon: Mensaje[] = []
const correo: AdaptadorCorreo = { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => (buzon.push(...m), m.map((x) => ({ para: x.para, enviado: true }))) }
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables: { EDUGRID_DEMO_ESCRITURA: 'si', CONEKTA_PRIVATE_KEY: 'key_test_PRIVm48inventada0001', VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm48inventada0001', EDUGRID_SIMULAR_PRUEBA: 'si' },
  ahora: () => new Date(reloj),
  correo,
  conekta: conektaSimulado(),
}
const BASE = 'https://edugrid.test/api'
const cuenta = async <T = Record<string, unknown>>(accion: string, cuerpo?: unknown, token?: string) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.48', 'user-agent': 'prueba-m48' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const datos = async (token: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${token}` }
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}
const registrar = async (nombre: string, correoAdmin: string, producto?: unknown) => {
  const r = await cuenta<SesionPublica>('registro', {
    aceptaTerminos: true,
    ...(producto === undefined ? {} : { producto }),
    escuela: { nombre, niveles: ['primaria'], correoContacto: 'contacto@example.com' },
    admin: { nombre: 'Dirección DEMO', correo: correoAdmin, contrasena: 'Campus-2026-ok' },
  })
  if (r.status !== 201) return r
  // Mensaje 54: estas pruebas son de los derechos sin prueba de campus (como las escuelas de antes del Mensaje 54).
  await enEscuela(ejecutor, r.body.escuela.id, [{ text: `update "suscripcion_estado" set campus_prueba_fin = null where school_id = $1`, params: [r.body.escuela.id] }])
  return { status: r.status, body: (await cuenta<SesionPublica>('sesion', undefined, r.body.token)).body }
}
const alumnos = async (tok: string, n: number) => {
  const db0 = (await datos(tok)).body
  const filas: Student[] = Array.from({ length: n }, (_, i) => ({ id: `st-${i + 1}`, firstName: 'Ana', lastName: `Prueba ${i + 1}`, birthDate: '2015-01-01', curp: '', groupId: db0.groups[0]!.id, guardianIds: [], enrollmentId: `M48-${i + 1}`, status: 'activo', createdAt: '2026-11-01', qrCode: `q-m48-${i + 1}` }))
  assert.equal((await datos(tok, { op: 'insert', tabla: 'students', filas })).status, 200)
}
const scroll = { alFinal: true, scrollTop: 1700, clientHeight: 300, scrollHeight: 2000, msLectura: 4000 }
const aceptar = async () => Promise.all(DOCUMENTOS_ACEPTABLES.map(async (documento) => ({ documento, version: TERMINOS_VERSION, hash: await hashDocumento(documento), scroll })))
const contratar = async (tok: string, plan: 'mensual' | 'anual') => {
  const est = (await cuenta<EstadoContratacion>('contratar', undefined, tok)).body
  reloj += 10_000
  const r = await cuenta<{ ordenId: string }>('contratar-orden', { plan, lectura: est.lectura, ...(est.aceptacionVigente ? {} : { aceptaciones: await aceptar() }) }, tok)
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const c = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: (r.body as { ordenId: string }).ordenId }, tok)).body
  assert.equal(c.estado, 'pagado', JSON.stringify(c))
  return { est, pago: c.pago! }
}
const sesion = async (tok: string) => (await cuenta<SesionPublica>('sesion', undefined, tok)).body
const fila = async (escuela: string, sql: string) => (await enEscuela(ejecutor, escuela, [{ text: sql, params: [escuela] }]))[0]!

// 3. Registro
let r = await registrar('Colegio Producto Inválido DEMO', 'dir.invalido@example.com', 'todo')
assert.equal(r.status, 400)
assert.match(r.body.error ?? '', /Elige qué quieres contratar/)
r = await registrar('Colegio Solo Gestión DEMO', 'dir.base@example.com')
assert.equal(r.status, 201, JSON.stringify(r.body))
const base = r.body as unknown as SesionPublica
let tb = base.token
/** Las sesiones vencen: al adelantar el reloj se vuelve a entrar (mismo correo y contraseña). */
const reentrar = async () => {
  const x = await cuenta<{ sesion: SesionPublica }>('iniciar', { correo: 'dir.base@example.com', contrasena: 'Campus-2026-ok', subdominio: base.escuela.subdominio })
  assert.equal(x.status, 200, JSON.stringify(x.body))
  tb = x.body.sesion.token
}
assert.equal(base.escuela.producto, 'base', 'sin elegir: solo gestión, como hasta hoy')
r = await registrar('Colegio Solo Campus DEMO', 'dir.campus@example.com', 'campus')
assert.equal(r.status, 201, JSON.stringify(r.body))
const solo = r.body as unknown as SesionPublica
assert.equal(solo.escuela.producto, 'campus')
assert.equal(solo.perfil?.tipo, 'administrador', 'mismo registro, mismo perfil de administración')
assert.equal(solo.escuela.diasRestantes, 30, 'misma prueba de 30 días')
const [est0] = await fila(solo.escuela.id, `select producto from "suscripcion_estado" where school_id = $1`)
assert.equal(est0!.producto, 'campus')
// Mismo login: entra con correo y contraseña como cualquier escuela.
const ini = await cuenta<{ sesion: SesionPublica }>('iniciar', { correo: 'dir.campus@example.com', contrasena: 'Campus-2026-ok', subdominio: solo.escuela.subdominio })
assert.equal(ini.status, 200, JSON.stringify(ini.body))
assert.equal(ini.body.sesion.escuela.producto, 'campus')
ok('registro «solo campus»: escuela normal (mismo registro, perfil de administración, 30 días de prueba y mismo login) con derecho «campus»; producto inválido → 400')

// Solo campus: contratar cobra solo n × $3.50.
await alumnos(solo.token, 4)
const sc = await contratar(solo.token, 'anual')
assert.equal(sc.est.producto, 'campus')
assert.deepEqual([sc.pago.producto, sc.pago.total, sc.pago.campus, sc.pago.descuento], ['campus', 4 * 3.5 * 12, 168, 0])
assert.equal((await sesion(solo.token)).escuela.producto, 'campus')
ok('contratar «solo campus» anual con 4 alumnos: $168.00 (12 × 4 × $3.50), IVA incluido; el derecho sigue «campus»')

// 4a. En prueba: añadir y quitar el campus cambia el derecho al momento (no hay ciclo pagado).
let c = (await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'agregar' }, tb)).body
assert.deepEqual([c.estado, c.efectivo, c.contratado], ['aplicado', 'ambos', 'ambos'])
assert.equal((await sesion(tb)).escuela.producto, 'ambos')
assert.equal((await cuenta('suscripcion-campus', { accion: 'agregar' }, tb)).status, 409, 'añadir dos veces')
c = (await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'quitar' }, tb)).body
assert.deepEqual([c.estado, c.efectivo, c.contratado], ['aplicado', 'base', 'base'])
assert.equal((await cuenta('suscripcion-campus', { accion: 'quitar' }, tb)).status, 409, 'quitar sin tenerlo')
assert.equal((await cuenta('suscripcion-campus', { accion: 'otra' }, tb)).status, 400)
assert.equal((await cuenta('suscripcion-campus', { accion: 'agregar' }, solo.token)).status, 409, 'solo campus no usa este botón')
ok('en la prueba gratis añadir/quitar el campus cambia el derecho al momento (base ↔ ambos); repetidos e inválidos se rechazan')

// 4b. Con ciclo pagado de solo gestión: añadir el campus cobra el prorrateo con el MISMO pago de Conekta.
await alumnos(tb, 10)
const m1 = await contratar(tb, 'mensual')
assert.equal(m1.pago.producto, 'base')
assert.equal(m1.pago.total, 199, '10 alumnos × $19.90 (sin campus)')
assert.equal(m1.pago.campus, 0)
let panel = (await cuenta<PanelSuscripcion>('suscripcion', undefined, tb)).body
assert.deepEqual([panel.producto, panel.productoContratado], ['base', 'base'])
reloj += 15 * 86_400_000 // a la mitad del ciclo
await reentrar()
panel = (await cuenta<PanelSuscripcion>('suscripcion', undefined, tb)).body
const esperado = prorrateoCampus(10, 'mensual', new Date(m1.pago.inicioAt), new Date(m1.pago.finAt), new Date(reloj))
assert.deepEqual(panel.prorrateoCampus, esperado, JSON.stringify(panel).slice(0, 400))
assert.ok(esperado.total > 0 && esperado.total < 35, `prorrateo ${esperado.total}`)
c = (await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'agregar' }, tb)).body
assert.equal(c.estado, 'pago', JSON.stringify(c))
assert.match(c.urlPago!, /^https:\/\/pay\.conekta\.com\//)
assert.deepEqual(c.prorrateo, esperado)
assert.equal((await sesion(tb)).escuela.producto, 'base', 'hasta que se paga, sigue solo gestión')
reloj += 60_000
const pc = (await cuenta<ResultadoContratacion>('contratar-confirmar', { ordenId: c.ordenId }, tb)).body
assert.equal(pc.estado, 'pagado', JSON.stringify(pc))
assert.deepEqual([pc.pago!.concepto, pc.pago!.producto, pc.pago!.total, pc.pago!.campus], ['campus', 'ambos', esperado.total, esperado.total])
assert.equal(pc.pago!.finAt, m1.pago.finAt, 'el campus prorrateado termina con el ciclo vigente')
assert.match(buzon.at(-1)!.texto, /Producto: campus virtual añadido a tu plan/)
assert.equal((await sesion(tb)).escuela.producto, 'ambos')
assert.equal((await sesion(tb)).escuela.suscripcion?.estado, 'activa', 'la suscripción de gestión sigue igual')
panel = (await cuenta<PanelSuscripcion>('suscripcion', undefined, tb)).body
assert.deepEqual([panel.producto, panel.productoContratado, panel.prorrateoCampus], ['ambos', 'ambos', null])
ok(`añadir el campus con ciclo pagado: orden de Conekta por el prorrateo (${esperado.dias} de ${esperado.diasPeriodo} días = $${esperado.total}), licencia propia y derecho «ambos» al confirmar`)

// 5. La renovación cobra gestión + campus.
const ren = await contratar(tb, 'mensual')
assert.equal(ren.est.producto, 'ambos')
assert.deepEqual([ren.pago.producto, ren.pago.total, ren.pago.campus], ['ambos', 199 + 35, 35])
assert.equal(ren.pago.inicioAt, m1.pago.finAt)
ok('renovación con derecho «ambos»: $199.00 de gestión + $35.00 de campus = $234.00, IVA incluido, guardado en el periodo')

// 4c. Quitar el campus: sigue hasta el fin del ciclo pagado (no a la mitad) y la siguiente renovación ya no lo cobra.
c = (await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'quitar' }, tb)).body
assert.deepEqual([c.estado, c.efectivo, c.contratado], ['programado', 'ambos', 'base'])
assert.equal(c.campusBajaAt, ren.pago.finAt, 'se quita al fin del último ciclo ya pagado con campus (incluye la renovación adelantada)')
assert.equal((await sesion(tb)).escuela.producto, 'ambos', 'a la mitad del ciclo el campus sigue')
// Arrepentirse antes del fin del ciclo: vuelve sin cobrar nada.
c = (await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'agregar' }, tb)).body
assert.deepEqual([c.estado, c.contratado, c.campusBajaAt], ['aplicado', 'ambos', null])
c = (await cuenta<ResultadoCambioCampus>('suscripcion-campus', { accion: 'quitar' }, tb)).body
assert.equal(c.estado, 'programado')
const otra = await contratar(tb, 'mensual')
assert.deepEqual([otra.pago.producto, otra.pago.total, otra.pago.campus], ['base', 199, 0], 'la renovación después de quitarlo ya no cobra el campus')
reloj = Date.parse(m1.pago.finAt) + 60_000
await reentrar()
assert.equal((await sesion(tb)).escuela.producto, 'ambos', 'el periodo ya pagado con campus sigue con campus')
reloj = Date.parse(ren.pago.finAt) + 60_000
await reentrar()
assert.equal((await sesion(tb)).escuela.producto, 'base', 'al terminar el último ciclo pagado con campus vuelve a solo gestión')
ok('quitar el campus: sigue hasta el fin del ciclo pagado, se puede conservar sin costo antes de ese día y la renovación siguiente cobra solo gestión')

// Términos: versión nueva con el campus; quien aceptó una versión anterior debe volver a aceptar.
assert.equal(TERMINOS_VERSION, '2026-12-06-borrador')
const texto = JSON.stringify(TERMINOS)
assert.match(texto, /Campus virtual/)
assert.match(texto, /\$3\.50 \(tres pesos 50\/100 M\.N\.\) por alumno al mes, IVA incluido/)
assert.match(texto, /Añadir el campus/)
assert.match(texto, /Quitar el campus/)
assert.doesNotMatch(texto, /2D|3D|mapa/)
const vieja = (await registrar('Colegio Versión Vieja DEMO', 'dir.vieja@example.com')).body as unknown as SesionPublica
await enEscuela(ejecutor, vieja.escuela.id, (await aceptar()).map((a, i) => ({
  text: `insert into "aceptaciones_contrato" (school_id, id, usuario_id, nombre, correo, documento, version, hash, scroll_confirmado, scroll) values ($1, $2, $3, 'Dirección DEMO', 'dir.vieja@example.com', $4, '2026-12-05-borrador', $5, true, '{}'::jsonb)`,
  params: [vieja.escuela.id, `acp-00000000000${i}`, vieja.usuario.id, a.documento, 'a'.repeat(64)],
})))
const ev = (await cuenta<EstadoContratacion>('contratar', undefined, vieja.token)).body
assert.equal(ev.aceptacionVigente, null, 'con la versión anterior se pide leer y aceptar de nuevo')
assert.equal(ev.versionAnterior, '2026-12-05-borrador')
ok('Términos 2026-12-06-borrador: sección «Campus virtual» (qué incluye, $3.50 IVA incluido, añadir y quitar), sin mapa 2D/3D; la versión 2026-12-05 pide re-aceptar')

// ───────────── 13. Tabla de tarifas de cada escuela (Mensaje 45) ─────────────
// Tabla FICTICIA, solo para comprobar que el campus sigue la tabla de la escuela (no es un precio de EDUGRID).
const FICTICIA48: TablaTarifas = { version: '2099-01-01-prueba-48', tramos: TARIFAS_VIGENTES.tramos.map((t) => ({ ...t, tarifaCentavos: t.tarifaCentavos + 100 })) }
const vig = cotizarProducto(100, 'mensual', 'ambos')
assert.equal(vig.versionTarifas, TARIFAS_VIGENTES.version)
assert.equal(tarifaCampusCentavos(TARIFAS_VIGENTES), 350)
const fic = cotizarProducto(100, 'mensual', 'ambos', false, FICTICIA48)
assert.equal(fic.versionTarifas, FICTICIA48.version, 'la cotización guarda la versión de la tabla de la escuela')
assert.equal(fic.gestion, cotizar(100, 'mensual', false, FICTICIA48).total, 'la gestión usa la tabla de la escuela')
assert.equal(fic.campus, 350, 'sin tarifa de campus propia en esa versión, el campus sigue en $3.50')
assert.deepEqual(cotizarProducto(100, 'mensual', 'base', false, FICTICIA48), { ...cotizar(100, 'mensual', false, FICTICIA48), producto: 'base', gestion: cotizar(100, 'mensual', false, FICTICIA48).total, campus: 0, campusMensual: 0 })
;(TARIFA_CAMPUS_POR_VERSION as Record<string, number>)[FICTICIA48.version] = 400
assert.equal(cotizarProducto(100, 'mensual', 'campus', false, FICTICIA48).campus, 400, 'si la tabla trae su tarifa de campus, se usa esa')
assert.equal(prorrateoCampus(100, 'mensual', new Date('2026-12-01T00:00:00Z'), new Date('2027-01-01T00:00:00Z'), new Date('2026-12-16T00:00:00Z'), FICTICIA48).total, 206.45, 'el prorrateo usa la tarifa de campus de esa tabla (16 de 31 días de $400)')
delete (TARIFA_CAMPUS_POR_VERSION as Record<string, number>)[FICTICIA48.version]
ok('el precio sigue la tabla de tarifas de cada escuela: la gestión con sus tramos, la versión queda en la cotización y el campus usa la tarifa de campus de esa versión ($3.50 en la vigente)')

log(`M48: ${pasos} grupos de pruebas OK`)
