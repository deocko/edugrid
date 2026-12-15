/**
 * Mensaje 67 — CFDI 4.0 de la suscripción con Facturama. Corre en `npm run prueba:api` con Postgres en
 * memoria (PGlite), Conekta simulado y una API de Facturama SIMULADA (fetch falso: nunca llama a internet).
 *   1. Datos fiscales: validación de formato (RFC, razón social sin régimen societario, CP, régimen, uso).
 *   2. Configuración: sin llaves, sandbox, producción sin autorización, producción en una vista previa.
 *   3. CFDI: montos del pago cobrado (subtotal + IVA desglosado = total), receptor y concepto.
 *   4. Sin llaves: el pago se confirma igual, el comprobante queda «no-configurado» y nadie llama al PAC.
 *   5. Timbrado correcto en sandbox: UUID, XML con timbre y PDF; descarga de la escuela y del panel.
 *   6. Datos fiscales inválidos (rechazados por el PAC): error limpio en bitácora y reintento desde el panel.
 *   7. PAC caído y respuesta sin UUID: nada se presenta como válido; reintento; un timbrado nunca se vuelve a timbrar.
 *   8. Cancelación con motivo SAT desde el panel y registro en bitácora.
 *   9. Producción: sin autorización no se timbra; un pago de prueba no se factura.
 *  10. Aislamiento: una escuela no ve ni descarga comprobantes de otra; /api/salud sin llaves.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import { conektaSimulado } from '../api/_lib/conekta'
import { enContexto } from '../api/_lib/servicio'
import { codigoActual } from '../api/_lib/plataforma'
import { cuerpoCfdi, estadoFacturacion, ErrorPac, CLAVE_PRODUCTO } from '../api/_lib/facturacion'
import { validarDatosFiscales, type CfdiPublico, type PanelFacturacion } from '../src/lib/facturacion'
import type { Database, Student } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'
import { DOCUMENTOS_ACEPTABLES, hashDocumento } from '../src/data/legal'
import { TERMINOS_VERSION } from '../src/lib/legal'
import { cotizar } from '../src/lib/planes'
import type { EstadoContratacion, PagoSuscripcion, ResultadoContratacion } from '../src/lib/suscripcion'
import type { AltaSegundoFactor, PaseSegundoFactor } from '../src/lib/plataforma'

let pasos = 0
const ok = (m: string) => console.log(`✓ M67-${++pasos}. ${m}`)
console.log('Mensaje 67: CFDI 4.0 de la suscripción con Facturama')
console.warn = () => undefined
const errLog = console.error

// ───────────── 1. Datos fiscales ─────────────
const BUENOS = { rfc: 'ure180429tm6', razonSocial: 'Universidad Robotica Española', codigoPostal: '86991', regimen: '601', usoCfdi: 'g03' }
{
  const v = validarDatosFiscales(BUENOS)
  assert.deepEqual(v.datos, { rfc: 'URE180429TM6', razonSocial: 'UNIVERSIDAD ROBOTICA ESPAÑOLA', codigoPostal: '86991', regimen: '601', usoCfdi: 'G03' })
  const casos: [Record<string, string>, string, RegExp][] = [
    [{ rfc: 'XAXX010101000' }, 'rfc', /público en general/],
    [{ rfc: 'URE18042' }, 'rfc', /formato/],
    [{ rfc: 'URE181329TM6' }, 'rfc', /formato/], // mes 13
    [{ razonSocial: 'Colegio Montesol, S.A. de C.V.' }, 'razonSocial', /régimen societario/],
    [{ razonSocial: 'Colegio Montesol SC' }, 'razonSocial', /régimen societario/],
    [{ razonSocial: '' }, 'razonSocial', /Constancia/],
    [{ codigoPostal: '8699' }, 'codigoPostal', /5 dígitos/],
    [{ regimen: '605' }, 'regimen', /Elige/],
    [{ regimen: '612' }, 'regimen', /persona física y el RFC es de persona moral/],
    [{ usoCfdi: 'D10' }, 'usoCfdi', /uso del CFDI/],
  ]
  for (const [cambio, campo, re] of casos) {
    const r = validarDatosFiscales({ ...BUENOS, ...cambio })
    assert.equal(r.datos, null, JSON.stringify(cambio))
    assert.match(String(r.errores[campo as keyof typeof r.errores]), re, JSON.stringify(cambio))
  }
  // Persona física con régimen de persona física y RESICO (626, ambas): válidos.
  assert.ok(validarDatosFiscales({ ...BUENOS, rfc: 'GOMA800101AB1', regimen: '612' }).datos)
  assert.ok(validarDatosFiscales({ ...BUENOS, rfc: 'GOMA800101AB1', regimen: '626' }).datos)
  ok('datos fiscales: RFC moral/física, nunca el genérico, razón social sin «S.A. de C.V.», CP de 5 dígitos, régimen acorde a la persona y uso G03/S01')
}

// ───────────── 2. Configuración ─────────────
const LLAVES = { EDUGRID_FACTURAMA_USUARIO: 'usuario-sandbox-m67', EDUGRID_FACTURAMA_CONTRASENA: 'CONTRASENA-SECRETA-M67', EDUGRID_CFDI_LUGAR_EXPEDICION: '64000' }
{
  const sin = estadoFacturacion({})
  assert.deepEqual([sin.configurada, sin.lista, sin.modo], [false, false, 'sandbox'])
  assert.equal(sin.aviso, 'Falta configurar EDUGRID_FACTURAMA_USUARIO, EDUGRID_FACTURAMA_CONTRASENA, EDUGRID_CFDI_LUGAR_EXPEDICION.')
  assert.match(String(estadoFacturacion({ ...LLAVES, EDUGRID_CFDI_LUGAR_EXPEDICION: '' }).aviso), /^Falta configurar EDUGRID_CFDI_LUGAR_EXPEDICION\.$/)
  const sb = estadoFacturacion(LLAVES)
  assert.deepEqual([sb.configurada, sb.lista, sb.modo], [true, true, 'sandbox'])
  const prodSin = estadoFacturacion({ ...LLAVES, EDUGRID_FACTURAMA_MODO: 'produccion', VERCEL_ENV: 'production' })
  assert.deepEqual([prodSin.configurada, prodSin.lista, prodSin.modo], [true, false, 'produccion'])
  assert.match(String(prodSin.aviso), /EDUGRID_FACTURACION_REAL_AUTORIZADO=si/)
  const prodPreview = estadoFacturacion({ ...LLAVES, EDUGRID_FACTURAMA_MODO: 'produccion', EDUGRID_FACTURACION_REAL_AUTORIZADO: 'si', VERCEL_ENV: 'preview' })
  assert.equal(prodPreview.lista, false)
  assert.match(String(prodPreview.aviso), /vistas previas nunca timbran en producción/)
  assert.equal(estadoFacturacion({ ...LLAVES, EDUGRID_FACTURAMA_MODO: 'produccion', EDUGRID_FACTURACION_REAL_AUTORIZADO: 'si', VERCEL_ENV: 'production' }).lista, true)
  for (const e of [sin, sb, prodSin, prodPreview]) {
    const { config: _c, ...publico } = e
    void _c
    assert.ok(!JSON.stringify(publico).includes('SECRETA') && !JSON.stringify(publico).includes('usuario-sandbox'))
  }
  ok('configuración: sin llaves «no configurada» con la variable que falta; sandbox por omisión; producción solo con autorización expresa y nunca en una vista previa')
}

// ───────────── 3. El CFDI ─────────────
{
  const c = cotizar(200, 'anual')
  const pago = { id: 'sus-x', licenciaFolio: 'EDU-2026-0009', plan: 'anual', alumnos: 200, inicioAt: '2026-12-14T17:00:00.000Z', finAt: '2027-12-14T17:00:00.000Z', subtotal: c.subtotal, iva: c.iva, total: c.total, producto: 'base', concepto: 'periodo', modo: 'real' } as unknown as PagoSuscripcion
  const cfdi = cuerpoCfdi(pago, validarDatosFiscales(BUENOS).datos!, { lugarExpedicion: '64000', serie: 'EDU', formaPago: '04' })
  const it = cfdi.Items[0]!
  assert.deepEqual([it.UnitPrice, it.Subtotal, it.Taxes[0]!.Base, it.Taxes[0]!.Total, it.Total], [24956.9, 24956.9, 24956.9, 3993.1, 28950])
  assert.equal(it.Taxes[0]!.Rate, 0.16)
  assert.equal(Math.round((it.Subtotal + it.Taxes[0]!.Total) * 100), Math.round(it.Total * 100))
  assert.deepEqual([it.ProductCode, it.UnitCode, it.TaxObject, it.IdentificationNumber], [CLAVE_PRODUCTO, 'E48', '02', 'EDU-2026-0009'])
  assert.match(it.Description, /^Suscripción EDUGRID anual: gestión escolar, 200 alumnos, del 14\/12\/2026 al 14\/12\/2027\. Licencia EDU-2026-0009\.$/)
  assert.deepEqual(cfdi.Receiver, { Rfc: 'URE180429TM6', Name: 'UNIVERSIDAD ROBOTICA ESPAÑOLA', CfdiUse: 'G03', FiscalRegime: '601', TaxZipCode: '86991' })
  assert.deepEqual([cfdi.CfdiType, cfdi.PaymentMethod, cfdi.PaymentForm, cfdi.Currency, cfdi.Exportation, cfdi.ExpeditionPlace, cfdi.Serie], ['I', 'PUE', '04', 'MXN', '01', '64000', 'EDU'])
  assert.throws(() => cuerpoCfdi({ ...pago, iva: c.iva + 0.01 }, validarDatosFiscales(BUENOS).datos!, { lugarExpedicion: '64000', serie: '', formaPago: '04' }), (e: unknown) => e instanceof ErrorPac && e.codigo === 'MONTOS')
  ok('CFDI: el concepto lleva el monto COBRADO con IVA desglosado de la escalera (anual 200 alumnos: 24,956.90 + 3,993.10 = 28,950.00), clave 81112106/E48, PUE; si no cuadra, no se timbra')
}

// ───────────── Facturama simulado ─────────────
type Llamada = { metodo: string; url: string; auth: string; cuerpo: Record<string, unknown> | null }
const fact = { modo: 'ok' as 'ok' | 'caido' | 'datos' | 'sinuuid' | '503', llamadas: [] as Llamada[], cfdis: new Map<string, { uuid: string; estado: string }>() }
const tfdXml = (uuid: string) =>
  `<?xml version="1.0" encoding="utf-8"?><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0"><cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="${uuid}" /></cfdi:Complemento></cfdi:Comprobante>`
const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } })
const facturama = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input))
  const metodo = init?.method ?? 'GET'
  const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null
  fact.llamadas.push({ metodo, url: u.toString(), auth: String((init?.headers as Record<string, string>).authorization), cuerpo })
  if (fact.modo === 'caido') throw new TypeError('fetch failed (ECONNREFUSED)')
  if (fact.modo === '503') return json(503, { Message: 'Service Unavailable' })
  if (metodo === 'POST' && u.pathname === '/3/cfdis') {
    if (fact.modo === 'datos')
      return json(400, { Message: 'La solicitud no es válida.', ModelState: { 'cfdiToCreate.Receiver.Rfc': [`El RFC del receptor ${String((cuerpo!.Receiver as { Rfc: string }).Rfc)} no se encuentra en la lista de RFC inscritos no cancelados del SAT.`] } })
    const id = `fct-${randomUUID().slice(0, 8)}`
    if (fact.modo === 'sinuuid') return json(201, { Id: id, Status: 'active' })
    const uuid = randomUUID().toUpperCase()
    fact.cfdis.set(id, { uuid, estado: 'active' })
    return json(201, { Id: id, Serie: 'EDU', Folio: String(fact.cfdis.size), Status: 'active', Complement: { TaxStamp: { Uuid: uuid } } })
  }
  const descarga = /^\/cfdi\/(xml|pdf)\/issued\/([\w-]+)$/.exec(u.pathname)
  if (metodo === 'GET' && descarga) {
    const c = fact.cfdis.get(descarga[2]!)
    if (!c) return json(404, { Message: 'No encontrado' })
    const contenido = descarga[1] === 'xml' ? tfdXml(c.uuid) : `%PDF-1.4 CFDI ${c.uuid} (simulado)`
    return json(200, { ContentEncoding: 'base64', ContentType: descarga[1], Content: Buffer.from(contenido).toString('base64') })
  }
  const cancela = /^\/cfdi\/([\w-]+)$/.exec(u.pathname)
  if (metodo === 'DELETE' && cancela) {
    const c = fact.cfdis.get(cancela[1]!)
    if (!c) return json(404, { Message: 'No encontrado' })
    c.estado = 'canceled'
    return json(200, { Status: 'canceled', Message: 'Cancelado', Uuid: c.uuid, AcuseXmlBase64: Buffer.from('<Acuse/>').toString('base64') })
  }
  return json(404, { Message: 'Ruta desconocida' })
}) as typeof fetch

// ───────────── API ─────────────
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-12-14T17:00:00Z')
const ADMIN = 'soporte.m67@example.com'
const variables: Record<string, string | undefined> = {
  CONEKTA_PRIVATE_KEY: 'key_test_PRIVm67inventada0001',
  VITE_CONEKTA_PUBLIC_KEY: 'key_test_PUBm67inventada0001',
  EDUGRID_SIMULAR_PRUEBA: 'si',
  EDUGRID_ADMINS_PLATAFORMA: ADMIN,
  EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m67-inventada-0123456789',
}
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => semilla,
  variables,
  ahora: () => new Date(reloj),
  correo: { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => m.map((x) => ({ para: x.para, enviado: true })) },
  conekta: conektaSimulado(),
  facturama,
}
const BASE = 'https://edugrid.test/api'
type R<T> = { status: number; body: T & { error?: string; campos?: Record<string, string> } }
const cuenta = async <T = Record<string, unknown>>(accion: string, o: { cuerpo?: unknown; token?: string; pase?: string } = {}): Promise<R<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'prueba-m67' }
  if (o.token) headers.authorization = `Bearer ${o.token}`
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as R<T>['body'] }
}
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta<SesionPublica>('registro', { cuerpo: { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: 'contacto@example.com' }, admin: { nombre: 'Dirección DEMO', correo, contrasena: 'Factura-2026-ok' } } })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}
const scroll = { alFinal: true, scrollTop: 1700, clientHeight: 300, scrollHeight: 2000, msLectura: 4000 }
const aceptar = async () => Promise.all(DOCUMENTOS_ACEPTABLES.map(async (documento) => ({ documento, version: TERMINOS_VERSION, hash: await hashDocumento(documento), scroll })))
/** Contrata (o renueva) el plan mensual con Conekta simulado y devuelve la confirmación. */
const pagar = async (token: string): Promise<ResultadoContratacion> => {
  const est = (await cuenta<EstadoContratacion>('contratar', { token })).body
  reloj += 10_000
  const orden = await cuenta<{ ordenId: string }>('contratar-orden', { cuerpo: { plan: 'mensual', lectura: est.lectura, aceptaciones: await aceptar() }, token })
  assert.equal(orden.status, 201, JSON.stringify(orden.body))
  const conf = await cuenta<ResultadoContratacion>('contratar-confirmar', { cuerpo: { ordenId: orden.body.ordenId }, token })
  assert.equal(conf.status, 200, JSON.stringify(conf.body))
  assert.equal(conf.body.estado, 'pagado')
  return conf.body
}
const bitacora = async (accion: string) => (await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select * from "bitacora_plataforma" where accion = $1 order by at`, params: [accion] }]))[0]!
const salud = async () => (await (await manejarSalud(new Request(`${BASE}/salud`), entorno)).json()) as { facturacion: Record<string, unknown> }

const plat = await registrar('Oficina EDUGRID DEMO', ADMIN)
const colegio = await registrar('Colegio Factura DEMO', 'direccion.factura@example.com')
const otro = await registrar('Colegio Ajeno DEMO', 'direccion.ajeno@example.com')
const tok = colegio.token
const db0 = (await (await manejarDatos(new Request(`${BASE}/datos`, { headers: { authorization: `Bearer ${tok}` } }), entorno)).json()) as Database
const alumnos: Student[] = Array.from({ length: 3 }, (_, i) => ({ id: `st-m67-${i}`, firstName: 'Ana', lastName: `Prueba ${i}`, birthDate: '2015-01-01', curp: '', groupId: db0.groups[0]!.id, guardianIds: [], enrollmentId: `M67-${i}`, status: 'activo', createdAt: '2026-11-01', qrCode: `q-m67-${i}` }))
await manejarDatos(new Request(`${BASE}/datos`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: JSON.stringify({ op: 'insert', tabla: 'students', filas: alumnos }) }), entorno)

// Segundo factor de la administración de la plataforma (para el panel).
const alta = (await cuenta<AltaSegundoFactor>('plataforma-2fa-alta', { token: plat.token, cuerpo: {} })).body
const pase = (await cuenta<PaseSegundoFactor>('plataforma-2fa-activar', { token: plat.token, cuerpo: { codigo: codigoActual(alta.secreto, new Date(reloj)) } })).body.pase
const panel = <T = Record<string, unknown>>(accion: string, cuerpo?: unknown) => cuenta<T>(accion, { token: plat.token, pase, cuerpo })
const facturasPanel = async () => (await panel<{ comprobantes: CfdiPublico[] }>('plataforma-facturas')).body.comprobantes
const panelEscuela = async (token = tok) => (await cuenta<PanelFacturacion>('facturacion', { token })).body

// ───────────── 4. Sin llaves ─────────────
{
  const conf = await pagar(tok)
  assert.equal(conf.factura?.estado, 'no-configurado')
  assert.equal(conf.factura?.valido, false)
  assert.equal(fact.llamadas.length, 0, 'sin llaves nadie llama a Facturama')
  const p = await panelEscuela()
  assert.deepEqual([p.estado.configurada, p.estado.lista], [false, false])
  assert.match(String(p.estado.aviso), /EDUGRID_FACTURAMA_USUARIO/)
  const d = await cuenta(`facturacion-descargar?id=${conf.factura!.id}&formato=xml`, { token: tok })
  assert.equal(d.status, 409, 'sin timbre no hay factura que descargar')
  const s = await salud()
  assert.deepEqual([s.facturacion.configurada, s.facturacion.modo, s.facturacion.lista], [false, 'sandbox', false])
  ok('sin llaves: el pago se confirma igual, el comprobante queda «no-configurado», nadie llama al PAC, no hay descarga y /api/salud dice qué variable falta')
}

// ───────────── 5. Timbrado correcto (sandbox) ─────────────
Object.assign(variables, LLAVES)
{
  // Datos fiscales con formato inválido: 400 con el motivo por campo; no se guarda nada.
  const mal = await cuenta('facturacion-datos', { token: tok, cuerpo: { ...BUENOS, rfc: 'XAXX010101000', codigoPostal: '123' } })
  assert.equal(mal.status, 400)
  assert.ok(mal.body.campos?.rfc && mal.body.campos?.codigoPostal)
  assert.equal((await panelEscuela()).datos, null)
  // Pago sin datos fiscales todavía: «sin-datos» (no se llama al PAC).
  const conf = await pagar(tok)
  assert.equal(conf.factura?.estado, 'sin-datos')
  assert.equal(fact.llamadas.length, 0)
  // La escuela captura sus datos y pide su factura.
  const guardado = await cuenta<PanelFacturacion>('facturacion-datos', { token: tok, cuerpo: BUENOS })
  assert.equal(guardado.status, 200, JSON.stringify(guardado.body))
  assert.equal(guardado.body.datos?.rfc, 'URE180429TM6')
  const sol = await cuenta<CfdiPublico>('facturacion-solicitar', { token: tok, cuerpo: { pagoId: conf.pago!.id } })
  assert.equal(sol.status, 200, JSON.stringify(sol.body))
  assert.equal(sol.body.estado, 'timbrado')
  assert.equal(sol.body.valido, true)
  assert.equal(sol.body.modo, 'sandbox')
  assert.match(String(sol.body.uuid), /^[0-9A-F-]{36}$/)
  // Lo que se mandó a Facturama: sandbox, Basic, receptor y montos del pago.
  const post = fact.llamadas.find((l) => l.metodo === 'POST')!
  assert.equal(post.url, 'https://apisandbox.facturama.mx/3/cfdis')
  assert.equal(post.auth, `Basic ${Buffer.from('usuario-sandbox-m67:CONTRASENA-SECRETA-M67').toString('base64')}`)
  assert.deepEqual((post.cuerpo!.Receiver as Record<string, string>).Rfc, 'URE180429TM6')
  const item = (post.cuerpo!.Items as Record<string, unknown>[])[0]!
  assert.deepEqual([item.Subtotal, (item.Taxes as { Total: number }[])[0]!.Total, item.Total], [conf.pago!.subtotal, conf.pago!.iva, conf.pago!.total])
  // Descarga de la escuela: XML con el Timbre Fiscal Digital de ESE UUID y PDF.
  const xml = await cuenta<{ nombre: string; base64: string }>(`facturacion-descargar?id=${sol.body.id}&formato=xml`, { token: tok })
  assert.equal(xml.status, 200)
  const textoXml = Buffer.from(xml.body.base64, 'base64').toString()
  assert.ok(textoXml.includes('tfd:TimbreFiscalDigital') && textoXml.includes(`UUID="${sol.body.uuid}"`))
  assert.match(xml.body.nombre, /-SANDBOX\.xml$/)
  const pdf = await cuenta<{ base64: string }>(`facturacion-descargar?id=${sol.body.id}&formato=pdf`, { token: tok })
  assert.equal(Buffer.from(pdf.body.base64, 'base64').subarray(0, 5).toString(), '%PDF-')
  // Descarga desde el panel de la plataforma (queda en la bitácora).
  const desdePanel = await panel<{ base64: string }>(`plataforma-factura-descargar?escuela=${colegio.escuela.id}&id=${sol.body.id}&formato=xml`)
  assert.equal(desdePanel.status, 200)
  assert.equal((await bitacora('cfdi-descargar')).length, 1)
  // Bitácora del timbrado: UUID y licencia, sin RFC ni razón social.
  const bt = await bitacora('cfdi-timbrado')
  assert.equal(bt.length, 1)
  assert.ok(String(bt[0]!.detalle).includes(String(sol.body.uuid).slice(0, 8)) && !String(bt[0]!.detalle).includes('URE180429TM6') && !/ROBOTICA/.test(String(bt[0]!.detalle)))
  // Pedirla otra vez no vuelve a timbrar.
  const antes = fact.llamadas.filter((l) => l.metodo === 'POST').length
  assert.equal((await cuenta('facturacion-solicitar', { token: tok, cuerpo: { pagoId: conf.pago!.id } })).status, 409)
  assert.equal(fact.llamadas.filter((l) => l.metodo === 'POST').length, antes)
  // Los siguientes pagos se timbran solos al confirmarse.
  const auto = await pagar(tok)
  assert.equal(auto.factura?.estado, 'timbrado')
  ok('sandbox: datos inválidos no se guardan; sin datos queda «sin-datos»; con datos se timbra (UUID), XML con timbre y PDF se descargan (escuela y panel) y el siguiente pago se timbra solo')
}

// ───────────── 6. Datos rechazados por el PAC ─────────────
{
  fact.modo = 'datos'
  errLog.call(console, '  (las líneas [edugrid-facturacion] que siguen son errores del PAC simulados a propósito)')
  const conf = await pagar(tok)
  assert.equal(conf.factura?.estado, 'error')
  assert.equal(conf.factura?.valido, false)
  assert.equal(conf.factura?.error?.tipo, 'datos/HTTP_400')
  assert.ok(!String(conf.factura?.error?.texto).includes('URE180429TM6'), 'el error no guarda el RFC')
  assert.match(String(conf.factura?.error?.texto), /\[rfc\]/)
  const be = await bitacora('cfdi-error')
  assert.equal(be.length, 1)
  assert.ok(!String(be[0]!.detalle).includes('URE180429TM6'))
  assert.equal((await cuenta(`facturacion-descargar?id=${conf.factura!.id}&formato=pdf`, { token: tok })).status, 409)
  // La escuela no reintenta un error (lo hace EDUGRID desde el panel).
  assert.equal((await cuenta('facturacion-solicitar', { token: tok, cuerpo: { pagoId: conf.pago!.id } })).status, 409)
  // Reintento manual desde el panel, ya con el PAC aceptando.
  fact.modo = 'ok'
  const re = await panel<CfdiPublico>('plataforma-factura-reintentar', { escuela: colegio.escuela.id, id: conf.factura!.id })
  assert.equal(re.status, 200, JSON.stringify(re.body))
  assert.equal(re.body.estado, 'timbrado')
  assert.equal(re.body.intentos, 2)
  assert.equal((await bitacora('cfdi-reintento')).length, 1)
  ok('datos fiscales rechazados por el PAC: «error» con el motivo limpio (sin RFC) en el comprobante y la bitácora, sin descarga; reintento manual desde el panel lo timbra')
}

// ───────────── 7. PAC caído y respuesta sin UUID ─────────────
{
  fact.modo = 'caido'
  const conf = await pagar(tok)
  assert.equal(conf.estado, 'pagado', 'el pago se confirma aunque el PAC esté caído')
  assert.equal(conf.factura?.estado, 'error')
  assert.equal(conf.factura?.error?.tipo, 'caido/SIN_CONEXION')
  fact.modo = '503'
  let re = await panel<CfdiPublico>('plataforma-factura-reintentar', { escuela: colegio.escuela.id, id: conf.factura!.id })
  assert.equal(re.body.estado, 'error')
  assert.equal(re.body.error?.tipo, 'caido/HTTP_503')
  fact.modo = 'sinuuid'
  re = await panel<CfdiPublico>('plataforma-factura-reintentar', { escuela: colegio.escuela.id, id: conf.factura!.id })
  assert.equal(re.body.estado, 'error')
  assert.equal(re.body.error?.tipo, 'rechazo/SIN_TIMBRE')
  assert.equal(re.body.valido, false)
  assert.equal(re.body.uuid, null)
  fact.modo = 'ok'
  re = await panel<CfdiPublico>('plataforma-factura-reintentar', { escuela: colegio.escuela.id, id: conf.factura!.id })
  assert.equal(re.body.estado, 'timbrado')
  // Un timbrado nunca se vuelve a timbrar.
  const otraVez = await panel('plataforma-factura-reintentar', { escuela: colegio.escuela.id, id: conf.factura!.id })
  assert.equal(otraVez.status, 409)
  // En la base: ningún comprobante «válido» sin UUID (la tabla lo impide además con un check).
  const [filas] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select estado, uuid from "cfdi_suscripcion"` }])
  assert.ok(filas!.every((f) => !['timbrado', 'cancelado', 'cancelacion-en-proceso'].includes(String(f.estado)) || f.uuid))
  await assert.rejects(
    enContexto(ejecutor, { 'edugrid.escuela': colegio.escuela.id }, [{ text: `update "cfdi_suscripcion" set uuid = null where school_id = $1 and estado = 'timbrado'`, params: [colegio.escuela.id] }]),
    /check/,
  )
  ok('PAC caído, 503 o respuesta sin UUID: el pago sigue, el comprobante queda «error» (nunca válido ni descargable); el reintento lo timbra una sola vez')
}

// ───────────── 8. Cancelación ─────────────
{
  const lista = await facturasPanel()
  const timbrado = lista.find((c) => c.estado === 'timbrado' && c.escuela?.id === colegio.escuela.id)!
  assert.equal((await panel('plataforma-factura-cancelar', { escuela: colegio.escuela.id, id: timbrado.id, motivo: '05' })).status, 400)
  assert.equal((await panel('plataforma-factura-cancelar', { escuela: colegio.escuela.id, id: timbrado.id, motivo: '01' })).status, 400, 'el 01 pide el UUID que lo sustituye')
  // La escuela no puede cancelar (no hay ruta; las del panel piden la cuenta de la plataforma).
  assert.equal((await cuenta('plataforma-factura-cancelar', { token: tok, cuerpo: { escuela: colegio.escuela.id, id: timbrado.id, motivo: '02' } })).status, 403)
  const can = await panel<CfdiPublico>('plataforma-factura-cancelar', { escuela: colegio.escuela.id, id: timbrado.id, motivo: '02' })
  assert.equal(can.status, 200, JSON.stringify(can.body))
  assert.equal(can.body.estado, 'cancelado')
  assert.equal(can.body.valido, false)
  assert.equal(can.body.cancelacion?.motivo, '02')
  const del = fact.llamadas.find((l) => l.metodo === 'DELETE')!
  assert.match(del.url, /\/cfdi\/fct-[\w-]+\?type=issued&motive=02$/, 'sin uuidReplacement fuera del motivo 01')
  const bc = await bitacora('cfdi-cancelar')
  assert.equal(bc.length, 1)
  assert.match(String(bc[0]!.detalle), /motivo 02 \(Comprobante emitido con errores sin relación\) · cancelado$/)
  // El XML del cancelado se sigue descargando (es el documento que existió); la escuela lo ve «Cancelado».
  assert.equal((await cuenta(`facturacion-descargar?id=${timbrado.id}&formato=xml`, { token: tok })).status, 200)
  assert.equal((await panelEscuela()).comprobantes.find((c) => c.id === timbrado.id)?.estado, 'cancelado')
  ok('cancelación desde el panel con motivo SAT (01 exige el UUID que sustituye; uuidReplacement solo con 01): «cancelado», no válido, en la bitácora; la escuela no puede cancelar')
}

// ───────────── 9. Producción ─────────────
{
  const antes = fact.llamadas.length
  Object.assign(variables, { EDUGRID_FACTURAMA_MODO: 'produccion', VERCEL_ENV: 'production' })
  let conf = await pagar(tok)
  assert.equal(conf.factura?.estado, 'no-configurado')
  assert.match(String(conf.factura?.error?.texto ?? (await panelEscuela()).estado.aviso), /AUTORIZADO/)
  assert.equal(fact.llamadas.length, antes, 'sin autorización expresa no se llama a producción')
  variables.EDUGRID_FACTURACION_REAL_AUTORIZADO = 'si'
  conf = await pagar(tok)
  assert.equal(conf.pago?.modo, 'pruebas')
  assert.equal(conf.factura?.estado, 'no-aplica', 'un pago de prueba nunca se timbra en producción')
  assert.equal(fact.llamadas.length, antes)
  for (const k of ['EDUGRID_FACTURAMA_MODO', 'VERCEL_ENV', 'EDUGRID_FACTURACION_REAL_AUTORIZADO']) delete variables[k]
  ok('producción: sin EDUGRID_FACTURACION_REAL_AUTORIZADO=si no se timbra; con ella, un pago de prueba de Conekta queda «no-aplica»; en ningún caso se llamó a Facturama')
}

// ───────────── 10. Aislamiento y /api/salud ─────────────
{
  const mio = (await panelEscuela()).comprobantes.find((c) => c.estado === 'timbrado')!
  const ajeno = await cuenta(`facturacion-descargar?id=${mio.id}&formato=xml`, { token: otro.token })
  assert.equal(ajeno.status, 404, 'otra escuela no descarga el comprobante')
  assert.equal((await panelEscuela(otro.token)).comprobantes.length, 0)
  assert.equal((await cuenta('facturacion-solicitar', { token: otro.token, cuerpo: { pagoId: mio.pagoId } })).status, 404)
  const s = await salud()
  assert.deepEqual([s.facturacion.configurada, s.facturacion.modo, s.facturacion.lista, s.facturacion.proveedor], [true, 'sandbox', true, 'Facturama'])
  const texto = JSON.stringify(s)
  for (const x of ['CONTRASENA-SECRETA-M67', 'usuario-sandbox-m67', 'Basic ']) assert.ok(!texto.includes(x), `salud muestra ${x}`)
  // Ninguna llave en la base ni en la bitácora.
  const [todo] = await enContexto(ejecutor, { 'edugrid.plataforma': 'si' }, [{ text: `select string_agg(coalesce(detalle, ''), ' ') as t from "bitacora_plataforma"` }])
  assert.ok(!String(todo![0]!.t).includes('SECRETA') && !String(todo![0]!.t).includes('URE180429TM6'))
  ok('aislamiento: otra escuela no ve, descarga ni pide comprobantes ajenos; /api/salud dice «configurada, sandbox, lista» sin usuario ni contraseña; la bitácora no lleva llaves ni RFC')
}

await pg.close()
console.log(`Mensaje 67: ${pasos} comprobaciones correctas.`)
