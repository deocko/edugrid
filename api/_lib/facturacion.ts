/**
 * Mensaje 67 — CFDI 4.0 de la suscripción a EDUGRID, timbrado con Facturama (API Web, un solo emisor:
 * EDUGRID). Facturama no es el PAC: timbra a través de un PAC autorizado por el SAT.
 *
 * Variables (solo en el hosting; las llaves marcadas Sensitive, nunca en el código):
 *   EDUGRID_FACTURAMA_USUARIO, EDUGRID_FACTURAMA_CONTRASENA   credenciales de la API (Basic).
 *   EDUGRID_FACTURAMA_MODO              «sandbox» (por omisión) o «produccion».
 *   EDUGRID_CFDI_LUGAR_EXPEDICION       código postal del domicilio fiscal de EDUGRID (LugarExpedicion).
 *   EDUGRID_FACTURACION_REAL_AUTORIZADO «si» para timbrar en producción (autorización expresa del dueño).
 *   EDUGRID_CFDI_SERIE (opcional)       serie registrada en Facturama; sin ella Facturama asigna la suya.
 *   EDUGRID_CFDI_FORMA_PAGO (opcional)  c_FormaPago del cobro con tarjeta: «04» crédito (por omisión) o «28» débito.
 *
 * Reglas que no se rompen:
 *   - Sin llaves no se llama a nadie: el comprobante queda «no-configurado».
 *   - En producción solo se timbra con EDUGRID_FACTURACION_REAL_AUTORIZADO=si, solo en el despliegue de
 *     producción (nunca en una vista previa) y solo pagos reales (un pago de prueba de Conekta no se factura).
 *   - Un comprobante es válido únicamente si el PAC devolvió UUID y el XML trae el TimbreFiscalDigital.
 *     Nada sin timbre se descarga ni se muestra como factura.
 *   - Un comprobante timbrado nunca se vuelve a timbrar (el reintento solo aplica a «error» y «sin-datos»).
 *   - Los errores del PAC se guardan y van a la bitácora LIMPIOS (sin RFC, correos ni llaves).
 */
import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { ErrorCuenta } from './cuentas.js'
import { enContexto, enEscuela } from './servicio.js'
import { anotarBitacora } from './plataforma.js'
import { limpiar } from './registro.js'
import {
  MOTIVOS_CANCELACION_SAT,
  validarDatosFiscales,
  type CfdiPublico,
  type DatosFiscales,
  type EstadoCfdi,
  type EstadoFacturacionPublico,
  type PanelFacturacion,
} from '../../src/lib/facturacion.js'
import type { PagoSuscripcion } from '../../src/lib/suscripcion.js'

type Variables = Record<string, string | undefined>

// ───────────────────────── Configuración ─────────────────────────

export const URL_FACTURAMA = { sandbox: 'https://apisandbox.facturama.mx', produccion: 'https://api.facturama.mx' } as const

export interface ConfigFacturama {
  usuario: string
  contrasena: string
  modo: 'sandbox' | 'produccion'
  lugarExpedicion: string
  serie: string
  formaPago: '04' | '28'
}

/** Estado de la facturación (para /api/salud y las pantallas): nunca lleva valores de las variables. */
export function estadoFacturacion(v: Variables): EstadoFacturacionPublico & { config: ConfigFacturama | null } {
  const usuario = (v.EDUGRID_FACTURAMA_USUARIO ?? '').trim()
  const contrasena = (v.EDUGRID_FACTURAMA_CONTRASENA ?? '').trim()
  const lugar = (v.EDUGRID_CFDI_LUGAR_EXPEDICION ?? '').trim()
  const modo: ConfigFacturama['modo'] = (v.EDUGRID_FACTURAMA_MODO ?? '').trim().toLowerCase() === 'produccion' ? 'produccion' : 'sandbox'
  const faltan = [
    !usuario && 'EDUGRID_FACTURAMA_USUARIO',
    !contrasena && 'EDUGRID_FACTURAMA_CONTRASENA',
    !/^\d{5}$/.test(lugar) && 'EDUGRID_CFDI_LUGAR_EXPEDICION',
  ].filter((x): x is string => Boolean(x))
  const base = { proveedor: 'Facturama' as const, modo }
  if (faltan.length) return { ...base, configurada: false, lista: false, aviso: `Falta configurar ${faltan.join(', ')}.`, config: null }
  const config: ConfigFacturama = {
    usuario,
    contrasena,
    modo,
    lugarExpedicion: lugar,
    serie: (v.EDUGRID_CFDI_SERIE ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 25),
    formaPago: (v.EDUGRID_CFDI_FORMA_PAGO ?? '').trim() === '28' ? '28' : '04',
  }
  if (modo === 'produccion') {
    if ((v.EDUGRID_FACTURACION_REAL_AUTORIZADO ?? '').trim().toLowerCase() !== 'si')
      return { ...base, configurada: true, lista: false, aviso: 'Modo producción sin autorización expresa: falta EDUGRID_FACTURACION_REAL_AUTORIZADO=si. No se timbra.', config }
    if (v.VERCEL_ENV && v.VERCEL_ENV !== 'production')
      return { ...base, configurada: true, lista: false, aviso: 'Las vistas previas nunca timbran en producción: usa EDUGRID_FACTURAMA_MODO=sandbox en Preview.', config }
  }
  return { ...base, configurada: true, lista: true, aviso: modo === 'sandbox' ? 'Modo sandbox: los comprobantes son de prueba, sin validez fiscal.' : null, config }
}

export const estadoPublico = (v: Variables): EstadoFacturacionPublico => {
  const { config: _c, ...resto } = estadoFacturacion(v)
  void _c
  return resto
}

// ───────────────────────── Cliente de Facturama ─────────────────────────

/** Tipo de falla del PAC: «datos» (el SAT o Facturama rechazan algo del comprobante), «credenciales», «caido». */
export class ErrorPac extends Error {
  constructor(
    readonly tipo: 'datos' | 'credenciales' | 'caido' | 'rechazo',
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje)
  }
}

export interface Timbrado {
  id: string
  uuid: string
  serie: string | null
  folio: string | null
}

export interface ClienteFacturama {
  timbrar(cfdi: CuerpoCfdi): Promise<Timbrado>
  /** Archivo en base64. */
  descargar(id: string, formato: 'xml' | 'pdf'): Promise<string>
  cancelar(id: string, motivo: string, uuidSustitucion?: string): Promise<{ estado: 'cancelado' | 'en-proceso' | 'rechazado'; mensaje: string; acuse: string | null }>
}

const objeto = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Mensaje legible de un error de Facturama: «Message» y los de «ModelState» (por campo). */
function mensajeFacturama(cuerpo: unknown): string {
  const o = objeto(cuerpo)
  const partes = [typeof o.Message === 'string' ? o.Message : '']
  for (const v of Object.values(objeto(o.ModelState))) if (Array.isArray(v)) partes.push(...v.map(String))
  return partes.filter(Boolean).join(' ').trim() || 'Facturama no dio detalle del error.'
}

export class Facturama implements ClienteFacturama {
  private readonly base: string
  private readonly auth: string
  constructor(
    cfg: Pick<ConfigFacturama, 'usuario' | 'contrasena' | 'modo'>,
    private readonly pedir: typeof fetch = fetch,
    private readonly msLimite = 15_000,
  ) {
    this.base = URL_FACTURAMA[cfg.modo]
    this.auth = `Basic ${Buffer.from(`${cfg.usuario}:${cfg.contrasena}`).toString('base64')}`
  }
  private async enviar(metodo: string, ruta: string, cuerpo?: unknown): Promise<unknown> {
    let r: Response
    try {
      r = await this.pedir(`${this.base}${ruta}`, {
        method: metodo,
        headers: { authorization: this.auth, accept: 'application/json', ...(cuerpo ? { 'content-type': 'application/json' } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(this.msLimite),
      })
    } catch (e) {
      const tiempo = e instanceof Error && /timeout|abort/i.test(`${e.name} ${e.message}`)
      throw new ErrorPac('caido', tiempo ? 'TIEMPO_AGOTADO' : 'SIN_CONEXION', tiempo ? 'Facturama no respondió a tiempo.' : 'No se pudo conectar con Facturama.')
    }
    const texto = await r.text().catch(() => '')
    let json: unknown = null
    try {
      json = texto ? JSON.parse(texto) : null
    } catch {
      json = null
    }
    if (r.ok) return json
    if (r.status === 401 || r.status === 403) throw new ErrorPac('credenciales', `HTTP_${r.status}`, 'Facturama rechazó las credenciales (usuario o contraseña de la API).')
    if (r.status >= 500 || r.status === 429) throw new ErrorPac('caido', `HTTP_${r.status}`, `Facturama respondió ${r.status}: servicio no disponible por ahora.`)
    if (r.status === 400 || r.status === 422) throw new ErrorPac('datos', `HTTP_${r.status}`, mensajeFacturama(json))
    throw new ErrorPac('rechazo', `HTTP_${r.status}`, mensajeFacturama(json))
  }
  async timbrar(cfdi: CuerpoCfdi): Promise<Timbrado> {
    const r = objeto(await this.enviar('POST', '/3/cfdis', cfdi))
    const uuid = String(objeto(objeto(r.Complement).TaxStamp).Uuid ?? '')
    const id = String(r.Id ?? '')
    if (!id || !/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i.test(uuid))
      throw new ErrorPac('rechazo', 'SIN_TIMBRE', 'Facturama respondió sin UUID del timbre fiscal: el comprobante NO es válido.')
    return { id, uuid: uuid.toUpperCase(), serie: r.Serie ? String(r.Serie) : null, folio: r.Folio ? String(r.Folio) : null }
  }
  async descargar(id: string, formato: 'xml' | 'pdf'): Promise<string> {
    const r = objeto(await this.enviar('GET', `/cfdi/${formato}/issued/${encodeURIComponent(id)}`))
    const contenido = typeof r.Content === 'string' ? r.Content : ''
    if (!contenido) throw new ErrorPac('rechazo', 'SIN_ARCHIVO', `Facturama no devolvió el ${formato.toUpperCase()} del comprobante.`)
    return contenido
  }
  async cancelar(id: string, motivo: string, uuidSustitucion?: string) {
    // uuidReplacement SOLO con el motivo 01: Facturama advierte que mandarlo en otro caso bloquea la cancelación.
    const q = new URLSearchParams({ type: 'issued', motive: motivo, ...(motivo === '01' && uuidSustitucion ? { uuidReplacement: uuidSustitucion } : {}) })
    const r = objeto(await this.enviar('DELETE', `/cfdi/${encodeURIComponent(id)}?${q}`))
    const status = String(r.Status ?? '').toLowerCase()
    return {
      estado: status === 'canceled' ? ('cancelado' as const) : status === 'pending' ? ('en-proceso' as const) : ('rechazado' as const),
      mensaje: typeof r.Message === 'string' ? r.Message : '',
      acuse: typeof r.AcuseXmlBase64 === 'string' && r.AcuseXmlBase64 ? r.AcuseXmlBase64 : null,
    }
  }
}

// ───────────────────────── El comprobante ─────────────────────────

/** c_ClaveProdServ 81112106 «Proveedores de servicios de aplicación» (software como servicio); c_ClaveUnidad E48 «Unidad de servicio». */
export const CLAVE_PRODUCTO = '81112106'
export const CLAVE_UNIDAD = 'E48'

export interface CuerpoCfdi {
  Serie?: string
  CfdiType: 'I'
  NameId: '1'
  ExpeditionPlace: string
  PaymentForm: string
  PaymentMethod: 'PUE'
  Currency: 'MXN'
  Exportation: '01'
  Receiver: { Rfc: string; Name: string; CfdiUse: string; FiscalRegime: string; TaxZipCode: string }
  Items: {
    ProductCode: string
    IdentificationNumber: string
    Description: string
    Unit: string
    UnitCode: string
    UnitPrice: number
    Quantity: number
    Subtotal: number
    TaxObject: '02'
    Taxes: { Total: number; Name: 'IVA'; Base: number; Rate: number; IsRetention: false }[]
    Total: number
  }[]
}

const NOMBRE_PRODUCTO = { base: 'gestión escolar', campus: 'campus virtual', ambos: 'gestión escolar y campus virtual' } as const
const fechaCorta = (iso: string) => new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date(iso))
const centavos = (n: number) => Math.round(n * 100)

/**
 * Arma el CFDI 4.0 de un pago de la suscripción. Los montos son los que se COBRARON (guardados en el pago,
 * con la tabla de tarifas de su versión): subtotal = total − IVA y IVA = redondeo(total × 16/116), la regla
 * canónica del Mensaje 45. No se recalcula ningún precio aquí. Si no cuadran, no se timbra.
 */
export function cuerpoCfdi(pago: PagoSuscripcion, datos: DatosFiscales, cfg: Pick<ConfigFacturama, 'lugarExpedicion' | 'serie' | 'formaPago'>): CuerpoCfdi {
  if (centavos(pago.subtotal) + centavos(pago.iva) !== centavos(pago.total) || pago.total <= 0)
    throw new ErrorPac('datos', 'MONTOS', 'El subtotal más el IVA del pago no da su total: no se timbra.')
  const producto = NOMBRE_PRODUCTO[pago.producto] ?? NOMBRE_PRODUCTO.base
  const descripcion =
    pago.concepto === 'campus'
      ? `Suscripción EDUGRID: campus virtual (proporcional), ${pago.alumnos} alumnos, del ${fechaCorta(pago.inicioAt)} al ${fechaCorta(pago.finAt)}. Licencia ${pago.licenciaFolio}.`
      : `Suscripción EDUGRID ${pago.plan === 'anual' ? 'anual' : 'mensual'}: ${producto}, ${pago.alumnos} alumnos, del ${fechaCorta(pago.inicioAt)} al ${fechaCorta(pago.finAt)}. Licencia ${pago.licenciaFolio}.`
  return {
    ...(cfg.serie ? { Serie: cfg.serie } : {}),
    CfdiType: 'I',
    NameId: '1',
    ExpeditionPlace: cfg.lugarExpedicion,
    PaymentForm: cfg.formaPago,
    PaymentMethod: 'PUE',
    Currency: 'MXN',
    Exportation: '01',
    Receiver: { Rfc: datos.rfc, Name: datos.razonSocial, CfdiUse: datos.usoCfdi, FiscalRegime: datos.regimen, TaxZipCode: datos.codigoPostal },
    Items: [
      {
        ProductCode: CLAVE_PRODUCTO,
        IdentificationNumber: pago.licenciaFolio,
        Description: descripcion,
        Unit: 'Unidad de servicio',
        UnitCode: CLAVE_UNIDAD,
        UnitPrice: pago.subtotal,
        Quantity: 1,
        Subtotal: pago.subtotal,
        TaxObject: '02',
        Taxes: [{ Total: pago.iva, Name: 'IVA', Base: pago.subtotal, Rate: 0.16, IsRetention: false }],
        Total: pago.total,
      },
    ],
  }
}

/** El XML trae el Timbre Fiscal Digital con ese UUID: la única prueba de que el comprobante es válido. */
export function xmlTimbrado(xmlBase64: string, uuid: string): boolean {
  const xml = Buffer.from(xmlBase64, 'base64').toString('utf8')
  return /<tfd:TimbreFiscalDigital\b/.test(xml) && new RegExp(`UUID="${uuid}"`, 'i').test(xml)
}

// ───────────────────────── Datos guardados ─────────────────────────

export interface ContextoFacturacion {
  variables: Variables
  ahora: Date
  /** Solo pruebas: fetch simulado de Facturama. */
  pedir?: typeof fetch
  /** Quién actúa (para la bitácora): huella del administrador de la plataforma o «sistema:facturacion». */
  actor?: string
}

function clienteDe(ctx: ContextoFacturacion): { estado: ReturnType<typeof estadoFacturacion>; cliente: ClienteFacturama | null } {
  const estado = estadoFacturacion(ctx.variables)
  return { estado, cliente: estado.lista && estado.config ? new Facturama(estado.config, ctx.pedir) : null }
}

const nuevoId = () => `cfdi-${randomBytes(6).toString('hex')}`
const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

function aPublico(f: Record<string, unknown>): CfdiPublico {
  const estado = String(f.estado) as EstadoCfdi
  const cancelacion = f.cancelacion ? (typeof f.cancelacion === 'string' ? JSON.parse(f.cancelacion) : f.cancelacion) : null
  const timbrado = (estado === 'timbrado' || estado === 'cancelacion-en-proceso' || estado === 'cancelado') && Boolean(f.uuid)
  return {
    id: String(f.id),
    pagoId: String(f.pago_id),
    licenciaFolio: String(f.licencia_folio),
    estado,
    valido: (estado === 'timbrado' || estado === 'cancelacion-en-proceso') && Boolean(f.uuid),
    modo: f.modo === 'produccion' ? 'produccion' : f.modo === 'sandbox' ? 'sandbox' : null,
    uuid: f.uuid ? String(f.uuid) : null,
    serie: f.serie ? String(f.serie) : null,
    folio: f.folio ? String(f.folio) : null,
    total: Number(f.total),
    timbradoAt: iso(f.timbrado_at),
    intentos: Number(f.intentos ?? 0),
    error: f.error_tipo ? { tipo: String(f.error_tipo), texto: String(f.error_texto ?? '') } : null,
    cancelacion: cancelacion as CfdiPublico['cancelacion'],
    descargable: timbrado,
  }
}

export async function leerDatosFiscales(db: Ejecutor, escuela: string): Promise<DatosFiscales | null> {
  const [f] = await enEscuela(db, escuela, [{ text: `select * from "datos_fiscales" where school_id = $1`, params: [escuela] }])
  const d = f?.[0]
  return d ? { rfc: String(d.rfc), razonSocial: String(d.razon_social), codigoPostal: String(d.codigo_postal), regimen: String(d.regimen), usoCfdi: String(d.uso_cfdi) } : null
}

/** Guarda los datos fiscales de la escuela (solo su administración; el servidor valida el formato). */
export async function guardarDatosFiscales(db: Ejecutor, escuela: string, cuerpo: unknown, ahora: Date): Promise<DatosFiscales> {
  const { datos, errores } = validarDatosFiscales(cuerpo)
  if (!datos) throw new ErrorCuenta(400, Object.values(errores)[0] ?? 'Revisa los datos fiscales.', { campos: errores })
  await enEscuela(db, escuela, [
    {
      text: `insert into "datos_fiscales" (school_id, rfc, razon_social, codigo_postal, regimen, uso_cfdi, actualizado) values ($1, $2, $3, $4, $5, $6, $7)
on conflict (school_id) do update set rfc = excluded.rfc, razon_social = excluded.razon_social, codigo_postal = excluded.codigo_postal,
  regimen = excluded.regimen, uso_cfdi = excluded.uso_cfdi, actualizado = excluded.actualizado`,
      params: [escuela, datos.rfc, datos.razonSocial, datos.codigoPostal, datos.regimen, datos.usoCfdi, ahora],
    },
  ])
  return datos
}

export async function comprobantesDeEscuela(db: Ejecutor, escuela: string): Promise<CfdiPublico[]> {
  const [f] = await enEscuela(db, escuela, [{ text: `select * from "cfdi_suscripcion" where school_id = $1 order by created_at desc`, params: [escuela] }])
  return (f ?? []).map(aPublico)
}

export async function panelFacturacion(db: Ejecutor, escuela: string, v: Variables): Promise<PanelFacturacion> {
  return { estado: estadoPublico(v), datos: await leerDatosFiscales(db, escuela), comprobantes: await comprobantesDeEscuela(db, escuela) }
}

/** UUID abreviado para la bitácora (que limpia todo texto largo como si fuera un token); el completo está en el comprobante. */
const uuidCorto = (u: unknown) => `${String(u).slice(0, 8)}…${String(u).slice(-4)}`

/** Bitácora de la plataforma. `detalle` lo arma este módulo (UUID, licencia, motivo) y cualquier texto del PAC ya va limpio. */
async function bitacora(db: Ejecutor, ctx: ContextoFacturacion, accion: string, escuela: string, detalle: string): Promise<void> {
  await anotarBitacora(db, ctx.actor ?? 'sistema:facturacion', accion, ctx.ahora, { escuela, detalle }).catch((e: unknown) =>
    console.error('[edugrid-facturacion] no se anotó en la bitácora:', accion, e instanceof Error ? e.message : e),
  )
}

async function filaPorPago(db: Ejecutor, escuela: string, pagoId: string): Promise<Record<string, unknown> | undefined> {
  const [f] = await enEscuela(db, escuela, [{ text: `select * from "cfdi_suscripcion" where school_id = $1 and pago_id = $2`, params: [escuela, pagoId] }])
  return f?.[0]
}

/** Estados desde los que se puede (volver a) intentar timbrar. Un comprobante timbrado o cancelado jamás. */
const REINTENTABLES: EstadoCfdi[] = ['error', 'sin-datos', 'no-configurado']

/**
 * Timbra el CFDI de un pago de la suscripción. Idempotente: si el pago ya tiene comprobante timbrado
 * (o en curso, o cancelado) lo devuelve tal cual, sin llamar al PAC. Nunca lanza por una falla del PAC:
 * la deja en el comprobante («error», con su texto limpio) y en la bitácora, para reintentar desde el panel.
 */
export async function facturarPago(db: Ejecutor, escuela: string, pago: PagoSuscripcion, ctx: ContextoFacturacion, origen: 'pago' | 'reintento' | 'solicitud' = 'pago'): Promise<CfdiPublico> {
  const previa = await filaPorPago(db, escuela, pago.id)
  if (previa && !REINTENTABLES.includes(String(previa.estado) as EstadoCfdi)) return aPublico(previa)
  const id = previa ? String(previa.id) : nuevoId()
  if (!previa)
    await enEscuela(db, escuela, [
      {
        text: `insert into "cfdi_suscripcion" (school_id, id, pago_id, licencia_folio, total, estado, created_at, actualizado) values ($1, $2, $3, $4, $5, 'sin-datos', $6, $6)
on conflict (school_id, pago_id) do nothing`,
        params: [escuela, id, pago.id, pago.licenciaFolio, pago.total, ctx.ahora],
      },
    ])
  const guardar = async (estado: EstadoCfdi, extra: Record<string, unknown> = {}) => {
    const cols = Object.keys(extra)
    const [f] = await enEscuela(db, escuela, [
      {
        text: `update "cfdi_suscripcion" set estado = $3, actualizado = $4${cols.map((c, i) => `, ${c} = $${i + 5}`).join('')} where school_id = $1 and pago_id = $2 returning *`,
        params: [escuela, pago.id, estado, ctx.ahora, ...cols.map((c) => extra[c])],
      },
    ])
    return aPublico(f![0]!)
  }
  const { estado, cliente } = clienteDe(ctx)
  if (!cliente) return guardar('no-configurado', { modo: estado.configurada ? estado.modo : null, error_tipo: null, error_texto: estado.aviso })
  // Producción: solo pagos reales. Un pago hecho con las llaves de prueba de Conekta nunca se timbra de verdad.
  if (estado.modo === 'produccion' && pago.modo !== 'real') return guardar('no-aplica', { modo: 'produccion', error_tipo: null, error_texto: 'Pago de prueba: no se timbra en producción.' })
  const datos = await leerDatosFiscales(db, escuela)
  if (!datos) return guardar('sin-datos', { modo: estado.modo, error_tipo: null, error_texto: null })
  // Se «aparta» el comprobante (timbrando) antes de llamar al PAC: dos llamadas a la vez no timbran dos veces.
  const [apartado] = await enEscuela(db, escuela, [
    {
      text: `update "cfdi_suscripcion" set estado = 'timbrando', intentos = intentos + 1, modo = $3, actualizado = $4
where school_id = $1 and pago_id = $2 and estado = any($5::text[]) returning *`,
      params: [escuela, pago.id, estado.modo, ctx.ahora, REINTENTABLES],
    },
  ])
  if (!apartado?.length) return aPublico((await filaPorPago(db, escuela, pago.id))!)
  try {
    const cuerpo = cuerpoCfdi(pago, datos, estado.config!)
    const t = await cliente.timbrar(cuerpo)
    // Timbrado: desde aquí el UUID existe en el SAT. Se guarda de inmediato; los archivos se piden después.
    let r = await guardar('timbrado', { facturama_id: t.id, uuid: t.uuid, serie: t.serie, folio: t.folio, timbrado_at: ctx.ahora, error_tipo: null, error_texto: null })
    try {
      const xml = await cliente.descargar(t.id, 'xml')
      if (!xmlTimbrado(xml, t.uuid)) throw new ErrorPac('rechazo', 'XML_SIN_TIMBRE', 'El XML descargado no trae el Timbre Fiscal Digital con ese UUID.')
      const pdf = await cliente.descargar(t.id, 'pdf')
      r = await guardar('timbrado', { xml, pdf })
    } catch (e) {
      // El comprobante SÍ está timbrado: solo faltan los archivos, que se vuelven a pedir al descargar.
      console.warn('[edugrid-facturacion] timbrado sin archivos todavía', escuela, e instanceof Error ? e.message : e)
    }
    await bitacora(db, ctx, 'cfdi-timbrado', escuela, `UUID ${uuidCorto(t.uuid)} · licencia ${pago.licenciaFolio} · ${estado.modo}${origen !== 'pago' ? ` · ${origen}` : ''}`)
    return r
  } catch (e) {
    const err = e instanceof ErrorPac ? e : new ErrorPac('rechazo', 'INTERNO', e instanceof Error ? e.message : 'Error desconocido al timbrar.')
    const texto = limpiar(err.message, 400)
    console.error(`[edugrid-facturacion] ${escuela} ${err.tipo}/${err.codigo}: ${texto}`)
    await bitacora(db, ctx, 'cfdi-error', escuela, `${err.tipo}/${err.codigo}: ${texto} · licencia ${pago.licenciaFolio}`)
    return guardar('error', { error_tipo: `${err.tipo}/${err.codigo}`, error_texto: texto })
  }
}

async function filaPorId(db: Ejecutor, escuela: string, id: unknown): Promise<Record<string, unknown>> {
  const cfdi = typeof id === 'string' ? id : ''
  if (!/^cfdi-[0-9a-f]{12}$/.test(cfdi)) throw new ErrorCuenta(404, 'No se encontró ese comprobante.')
  const [f] = await enEscuela(db, escuela, [{ text: `select * from "cfdi_suscripcion" where school_id = $1 and id = $2`, params: [escuela, cfdi] }])
  if (!f?.[0]) throw new ErrorCuenta(404, 'No se encontró ese comprobante.')
  return f[0]
}

/** XML o PDF de un comprobante TIMBRADO (o cancelado). Si aún no se guardó, se pide a Facturama. */
export async function descargarCfdi(db: Ejecutor, escuela: string, id: unknown, formato: unknown, ctx: ContextoFacturacion): Promise<{ nombre: string; tipo: string; base64: string }> {
  const fmt = formato === 'pdf' ? 'pdf' : formato === 'xml' ? 'xml' : null
  if (!fmt) throw new ErrorCuenta(400, 'Formato inválido: xml o pdf.')
  const f = await filaPorId(db, escuela, id)
  const c = aPublico(f)
  // Nada sin timbre se descarga: un comprobante sin UUID no es factura.
  if (!c.descargable || !c.uuid) throw new ErrorCuenta(409, 'Ese comprobante no está timbrado: no hay factura que descargar.')
  let base64 = f[fmt] ? String(f[fmt]) : ''
  if (!base64) {
    const { cliente } = clienteDe(ctx)
    if (!cliente || !f.facturama_id) throw new ErrorCuenta(503, 'El archivo todavía no está disponible. Intenta más tarde.')
    try {
      base64 = await cliente.descargar(String(f.facturama_id), fmt)
    } catch (e) {
      throw new ErrorCuenta(502, e instanceof ErrorPac ? `No se pudo obtener el archivo de Facturama (${e.tipo}).` : 'No se pudo obtener el archivo.')
    }
    if (fmt === 'xml' && !xmlTimbrado(base64, c.uuid)) throw new ErrorCuenta(502, 'El XML de Facturama no trae el timbre: no se entrega.')
    await enEscuela(db, escuela, [{ text: `update "cfdi_suscripcion" set ${fmt} = $3 where school_id = $1 and id = $2`, params: [escuela, c.id, base64] }])
  }
  const nombre = `EDUGRID-${c.serie ?? 'CFDI'}-${c.folio ?? c.uuid.slice(0, 8)}${c.modo === 'sandbox' ? '-SANDBOX' : ''}.${fmt}`
  return { nombre, tipo: fmt === 'pdf' ? 'application/pdf' : 'application/xml', base64 }
}

/** La escuela pide su factura después de capturar sus datos fiscales (solo si quedó «sin-datos»). */
export async function solicitarFactura(db: Ejecutor, escuela: string, pago: PagoSuscripcion | null, ctx: ContextoFacturacion): Promise<CfdiPublico> {
  if (!pago) throw new ErrorCuenta(404, 'No se encontró ese pago.')
  const f = await filaPorPago(db, escuela, pago.id)
  if (f && String(f.estado) !== 'sin-datos') throw new ErrorCuenta(409, 'Ese pago ya tiene su comprobante en proceso. Si hubo un error, EDUGRID lo reintenta desde su panel.')
  return facturarPago(db, escuela, pago, ctx, 'solicitud')
}

// ───────────────────────── Panel de la plataforma ─────────────────────────

export async function comprobantesPlataforma(db: Ejecutor): Promise<CfdiPublico[]> {
  const [filas, escuelas] = await enContexto(db, { 'edugrid.plataforma': 'si' }, [
    { text: `select school_id, id, pago_id, licencia_folio, estado, modo, uuid, serie, folio, total, timbrado_at, intentos, error_tipo, error_texto, cancelacion, created_at from "cfdi_suscripcion" order by created_at desc limit 500` },
    { text: `select school_id, nombre from "escuelas"` },
  ])
  const nombres = new Map((escuelas ?? []).map((e) => [String(e.school_id), String(e.nombre ?? e.school_id)]))
  return (filas ?? []).map((f) => ({ ...aPublico(f), escuela: { id: String(f.school_id), nombre: nombres.get(String(f.school_id)) ?? String(f.school_id) } }))
}

/** Reintento manual desde el panel (solo «error», «sin-datos» o «no-configurado»). */
export async function reintentarFactura(db: Ejecutor, escuela: string, id: unknown, pago: (pagoId: string) => Promise<PagoSuscripcion | null>, ctx: ContextoFacturacion): Promise<CfdiPublico> {
  const f = await filaPorId(db, escuela, id)
  if (!REINTENTABLES.includes(String(f.estado) as EstadoCfdi)) throw new ErrorCuenta(409, 'Ese comprobante ya está timbrado (o cancelado): no se vuelve a timbrar.')
  const p = await pago(String(f.pago_id))
  if (!p) throw new ErrorCuenta(404, 'No se encontró el pago de ese comprobante.')
  await bitacora(db, ctx, 'cfdi-reintento', escuela, `Reintento manual · licencia ${p.licenciaFolio} · intento ${Number(f.intentos ?? 0) + 1}`)
  return facturarPago(db, escuela, p, ctx, 'reintento')
}

const UUID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i

/** Cancelación con motivo del SAT (panel de la plataforma). El 01 exige el UUID del comprobante que lo sustituye. */
export async function cancelarFactura(db: Ejecutor, escuela: string, cuerpo: Record<string, unknown>, ctx: ContextoFacturacion): Promise<CfdiPublico> {
  const f = await filaPorId(db, escuela, cuerpo.id)
  const motivo = typeof cuerpo.motivo === 'string' ? cuerpo.motivo : ''
  if (!MOTIVOS_CANCELACION_SAT[motivo]) throw new ErrorCuenta(400, 'Elige el motivo de cancelación del SAT (01, 02, 03 o 04).')
  const sustituye = typeof cuerpo.uuidSustitucion === 'string' ? cuerpo.uuidSustitucion.trim().toUpperCase() : ''
  if (motivo === '01' && !UUID_RE.test(sustituye)) throw new ErrorCuenta(400, 'El motivo 01 pide el UUID del comprobante que sustituye a este.')
  const estado = String(f.estado)
  if (estado === 'cancelado') return aPublico(f)
  if (estado !== 'timbrado' && estado !== 'cancelacion-en-proceso') throw new ErrorCuenta(409, 'Solo se cancela un comprobante timbrado.')
  const { cliente } = clienteDe(ctx)
  if (!cliente || !f.facturama_id) throw new ErrorCuenta(503, 'La facturación no está lista en este servidor: no se puede cancelar ahora.')
  let r: Awaited<ReturnType<ClienteFacturama['cancelar']>>
  try {
    r = await cliente.cancelar(String(f.facturama_id), motivo, motivo === '01' ? sustituye : undefined)
  } catch (e) {
    const err = e instanceof ErrorPac ? e : new ErrorPac('rechazo', 'INTERNO', 'Error desconocido al cancelar.')
    const texto = limpiar(err.message, 400)
    await bitacora(db, ctx, 'cfdi-cancelar-error', escuela, `UUID ${uuidCorto(f.uuid)} · motivo ${motivo} · ${err.tipo}/${err.codigo}: ${texto}`)
    throw new ErrorCuenta(502, `Facturama no canceló el comprobante (${err.tipo}): ${texto}`)
  }
  const nuevo: EstadoCfdi = r.estado === 'cancelado' ? 'cancelado' : r.estado === 'en-proceso' ? 'cancelacion-en-proceso' : 'timbrado'
  const cancelacion = { motivo, estado: r.estado, at: ctx.ahora.toISOString(), ...(motivo === '01' ? { uuidSustitucion: sustituye } : {}), mensaje: limpiar(r.mensaje, 200) }
  const [fila] = await enEscuela(db, escuela, [
    {
      text: `update "cfdi_suscripcion" set estado = $3, cancelacion = $4::jsonb, acuse = coalesce($5, acuse), actualizado = $6 where school_id = $1 and id = $2 returning *`,
      params: [escuela, String(f.id), nuevo, JSON.stringify(cancelacion), r.acuse, ctx.ahora],
    },
  ])
  await bitacora(db, ctx, 'cfdi-cancelar', escuela, `UUID ${uuidCorto(f.uuid)} · motivo ${motivo} (${MOTIVOS_CANCELACION_SAT[motivo]}) · ${r.estado}`)
  if (r.estado === 'rechazado') throw new ErrorCuenta(409, `El SAT o Facturama rechazaron la cancelación: ${limpiar(r.mensaje, 200) || 'sin detalle'}.`)
  return aPublico(fila![0]!)
}
