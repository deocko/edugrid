// Estado de la suscripción de la Escuela a EDUGRID (Mensaje 40). Lo calculan igual el servidor (para
// bloquear en la API) y la app (para el banner y el panel). Nunca se bloquea el acceso a los datos:
// en «suspendida» o «cancelada» solo se bloquean altas de alumnos, cobros en línea y cargos nuevos.
import type { CfdiPublico } from './facturacion'
import type { DocumentoAceptable } from '../data/legal/tipos.js'
import type { PlanPago } from './planes.js'
import type { CotizacionProducto, Producto } from './productos.js'

export type EstadoSuscripcion = 'activa' | 'en_gracia' | 'suspendida' | 'cancelada'

export const DIAS_GRACIA = 5
export const DIAS_RETENCION = 90
export const DIAS_AVISO_ELIMINACION = 30
const DIA = 86_400_000

/** Lo que la sesión trae de la suscripción (sin montos ni datos personales). */
export interface ResumenSuscripcion {
  estado: EstadoSuscripcion
  plan: PlanPago
  alumnos: number
  licenciaFolio: string
  inicioAt: string
  finAt: string
  /** Hasta cuándo dura la gracia (fin + 5 días; si la Escuela canceló, no hay gracia). */
  graciaHastaAt: string
  /** Desde cuándo está (o estará) suspendida. */
  suspensionAt: string
  /** Cuándo se eliminan los datos si no se reactiva (suspensión + 90 días). */
  eliminacionAt: string
  /** La Escuela pidió cancelar: el servicio sigue hasta finAt. */
  canceladaAt: string | null
  /** Días que faltan para finAt (0 si ya pasó). */
  diasRestantes: number
  bloqueada: boolean
}

export function calcularEstado(finAt: Date, canceladaAt: Date | null, ahora: Date): Omit<ResumenSuscripcion, 'plan' | 'alumnos' | 'licenciaFolio' | 'inicioAt'> {
  const fin = finAt.getTime()
  const suspension = canceladaAt ? fin : fin + DIAS_GRACIA * DIA
  const eliminacion = suspension + DIAS_RETENCION * DIA
  const t = ahora.getTime()
  const estado: EstadoSuscripcion = t < fin ? 'activa' : t < suspension ? 'en_gracia' : t < eliminacion ? 'suspendida' : 'cancelada'
  return {
    estado,
    finAt: finAt.toISOString(),
    graciaHastaAt: new Date(suspension).toISOString(),
    suspensionAt: new Date(suspension).toISOString(),
    eliminacionAt: new Date(eliminacion).toISOString(),
    canceladaAt: canceladaAt ? canceladaAt.toISOString() : null,
    diasRestantes: Math.max(0, Math.ceil((fin - t) / DIA)),
    bloqueada: estado === 'suspendida' || estado === 'cancelada',
  }
}

/** Avisos por correo: 7 y 3 días antes, el día del vencimiento, el de la suspensión y 30 días antes de eliminar. */
export type TipoAviso = '7d' | '3d' | 'vence' | 'suspension' | 'eliminacion'
export const AVISOS: TipoAviso[] = ['7d', '3d', 'vence', 'suspension', 'eliminacion']

export function fechaDeAviso(r: Pick<ResumenSuscripcion, 'finAt' | 'suspensionAt' | 'eliminacionAt'>, tipo: TipoAviso): Date {
  const fin = Date.parse(r.finAt)
  switch (tipo) {
    case '7d':
      return new Date(fin - 7 * DIA)
    case '3d':
      return new Date(fin - 3 * DIA)
    case 'vence':
      return new Date(fin)
    case 'suspension':
      return new Date(Date.parse(r.suspensionAt))
    case 'eliminacion':
      return new Date(Date.parse(r.eliminacionAt) - DIAS_AVISO_ELIMINACION * DIA)
  }
}

/** Aviso guardado (clave «<finAt>:<tipo>»: cada periodo tiene sus propios avisos). */
export interface AvisoGuardado {
  tipo: TipoAviso
  at: string
  /** Llegó por correo. Si no, se muestra en el panel. */
  enviado: boolean
  motivo?: string
  /** Se saltó porque ya tocaba uno posterior (por ejemplo, el cron no corrió unos días). */
  omitido?: boolean
}

/** Evidencia de lectura que manda la caja de cada documento (el servidor la vuelve a revisar). */
export interface EvidenciaScroll {
  alFinal: boolean
  scrollTop: number
  clientHeight: number
  scrollHeight: number
  /** Milisegundos desde que la caja se mostró hasta que llegó abajo. */
  msLectura: number
}

export const TOLERANCIA_SCROLL_PX = 24

/** ¿Llegó abajo? (máximo 24 px de tolerancia). Si el texto cabe sin scroll, cuenta como leído. */
export const llegoAbajo = (e: Pick<EvidenciaScroll, 'scrollTop' | 'clientHeight' | 'scrollHeight'>) => e.scrollTop + e.clientHeight >= e.scrollHeight - TOLERANCIA_SCROLL_PX

export interface AceptacionEnviada {
  documento: DocumentoAceptable
  version: string
  hash: string
  scroll: EvidenciaScroll
}

/** Registro de aceptación como lo ve la Escuela (evidencia; nunca se edita ni se borra). */
export interface AceptacionGuardada {
  id: string
  documento: DocumentoAceptable
  version: string
  hash: string
  aceptadaAt: string
  nombre: string
  correo: string
  scrollConfirmado: boolean
  ip: string | null
}

/** Pago de la suscripción con su licencia (una fila por periodo pagado). */
export interface PagoSuscripcion {
  id: string
  ordenId: string
  plan: PlanPago
  alumnos: number
  tramo: string
  inicioAt: string
  finAt: string
  subtotal: number
  descuento: number
  iva: number
  total: number
  metodo: 'tarjeta'
  modo: 'pruebas' | 'real'
  licenciaFolio: string
  nombre: string
  correo: string
  versionTerminos: string
  /** Versión de la tabla de tarifas con que se cotizó este periodo (Mensaje 45). */
  versionTarifas: string
  pagadoAt: string
  correoEstado: 'enviado' | 'pendiente'
  correoMotivo: string | null
  /** Mensaje 48: derecho del periodo pagado (base, campus o ambos). */
  producto: Producto
  /** «campus» = pago del campus añadido a mitad del ciclo (prorrateado); «periodo» = activación o renovación. */
  concepto: 'periodo' | 'campus'
  /** Parte del total que fue de campus, con IVA. */
  campus: number
}

/** GET /api/cuenta/contratar */
export interface EstadoContratacion {
  escuela: { id: string; nombre: string }
  administradora: { nombre: string; correo: string }
  alumnosRegistrados: number
  fundadora: boolean
  /** Tabla de tarifas con que se cotiza a esta escuela hoy (la congelada de una Fundadora, o la vigente). */
  versionTarifas: string
  version: string
  documentos: { id: DocumentoAceptable; version: string; hash: string }[]
  /** Aceptación guardada de la versión vigente (los 3 documentos); null si hay que leer y aceptar. */
  aceptacionVigente: { aceptadaAt: string; version: string; nombre: string } | null
  /** Última versión aceptada, si es otra (para explicar por qué se pide de nuevo). */
  versionAnterior: string | null
  suscripcion: ResumenSuscripcion | null
  /** Token firmado por el servidor al abrir la pantalla (mide el tiempo real de lectura). */
  lectura: string
  /** Modo de la cuenta Conekta de EDUGRID con que se cobrará. */
  cobro: { disponible: boolean; modo: 'pruebas' | 'real' | 'desconocido'; motivo?: string }
  /** Mensaje 48: derecho contratado (lo que se cobra al contratar o renovar). */
  producto: Producto
  cotizaciones?: Record<PlanPago, CotizacionProducto>
}

/** POST /api/cuenta/contratar-confirmar */
export interface ResultadoContratacion {
  estado: 'pagado' | 'pendiente' | 'rechazado'
  pago?: PagoSuscripcion
  aceptaciones?: AceptacionGuardada[]
  correo?: { enviado: boolean; motivo?: string }
  /** Mensaje 67: comprobante (CFDI) del pago; null si ni siquiera se pudo registrar. */
  factura?: CfdiPublico | null
  suscripcion?: ResumenSuscripcion
}

/** GET /api/cuenta/suscripcion (Configuración → Suscripción) */
export interface PanelSuscripcion {
  escuela: { id: string; nombre: string }
  suscripcion: ResumenSuscripcion | null
  pagos: PagoSuscripcion[]
  aceptaciones: AceptacionGuardada[]
  /** Avisos que no llegaron por correo (se muestran en el panel). */
  avisos: (AvisoGuardado & { clave: string })[]
  /** Versión vigente de los documentos y si la Escuela ya la aceptó (renovar en un clic). */
  version: string
  aceptoVersionVigente: boolean
  puedeSimular: boolean
  /** Alumnas y alumnos inscritos HOY (Mensaje 43): el precio se recalcula con este número. */
  alumnosRegistrados: number
  /** Piloto Fundador vigente (50 % el primer año). */
  fundadora: boolean
  /** Tabla de tarifas con que se cotiza a esta escuela hoy (la congelada de una Fundadora, o la vigente). */
  versionTarifas: string
  /** Mensaje 48: derecho que se usa hoy (lo que se muestra). */
  producto: Producto
  /** Derecho contratado: lo que cobra la siguiente renovación. */
  productoContratado: Producto
  /** Si la Escuela quitó el campus: hasta cuándo se sigue viendo (fin del ciclo pagado). */
  campusBajaAt: string | null
  /** Lo que costaría añadir el campus hoy (solo con un ciclo pagado de solo gestión vigente). */
  prorrateoCampus: ProrrateoCampus | null
}

export interface ProrrateoCampus {
  total: number
  subtotal: number
  iva: number
  /** Días que faltan del ciclo y días del ciclo. */
  dias: number
  diasPeriodo: number
}

/** POST /api/cuenta/suscripcion-campus (Mensaje 48, T5). */
export interface ResultadoCambioCampus {
  /** aplicado: ya cambió · programado: se quita al fin del ciclo · al-renovar: se cobra al renovar · pago: abrir Conekta. */
  estado: 'aplicado' | 'programado' | 'al-renovar' | 'pago'
  efectivo: Producto
  contratado: Producto
  campusBajaAt: string | null
  ordenId?: string
  urlPago?: string
  prorrateo?: ProrrateoCampus
  modo?: string
}
