import type { DocumentoAceptacion, DocumentoId } from '../lib/legal'
import type { Cotizacion, EstadoSuscripcion, Periodicidad } from '../lib/planes'

/** Suscripción de la escuela en la sesión (Mensaje 40): la ven todos los perfiles para el aviso de suspensión. */
export interface SuscripcionSesion {
  estado: EstadoSuscripcion
  plan: Periodicidad
  folio: string
  inicioAt: string
  finAt: string
  canceladaAt: string | null
  suspensionAt: string
  eliminacionAt: string
  /** true en «suspendida»: no se registran alumnos nuevos, no se cobra a familias ni se generan cargos. */
  bloqueada: boolean
}

export interface DocumentoVigente {
  id: DocumentoId
  titulo: string
  version: string
  /** SHA-256 del texto canónico (src/lib/legal.ts → textoCanonico). */
  hash: string
}

export interface AceptacionGuardada {
  id: string
  documento: DocumentoAceptacion
  titulo: string
  version: string
  hash: string
  aceptadaAt: string
  nombre: string
  correo: string
  scrollConfirmado: boolean
  ip: string | null
}

export interface PeriodoPagado {
  id: string
  folio: string
  plan: Periodicidad
  alumnos: number
  inicioAt: string
  finAt: string
  subtotal: number
  iva: number
  total: number
  metodo: string
  pagadaAt: string
  canceladaAt: string | null
  orden: string
}

export interface AvisoSuscripcion {
  id: string
  tipo: string
  para: string | null
  enviado: boolean
  motivo: string | null
  at: string
  folio?: string
}

export interface PanelSuscripcion {
  suscripcion: SuscripcionSesion | null
  historial: PeriodoPagado[]
  /** Última aceptación de cada documento. */
  aceptaciones: AceptacionGuardada[]
  /** Versión y huella vigentes de cada documento. */
  documentos: DocumentoVigente[]
  /** Los 3 documentos ya están aceptados en la versión vigente: se renueva sin volver a leer. */
  aceptacionVigente: { at: string; version: string } | null
  /** Alumnos activos registrados (0: se pide el número estimado). */
  alumnos: number
  fundadora: boolean
  /** ¿Se puede pagar? (cuenta Conekta de EDUGRID configurada; en pruebas o con cobro real autorizado). */
  cobro: { disponible: boolean; modo: 'pruebas' | 'real' | 'desconocido'; motivo?: string }
  /** Correos que no salieron (licencia, vencimientos…), para reenviarlos. */
  pendientes: AvisoSuscripcion[]
  /** Solo desarrollo y vista previa: simular vencimientos y una versión nueva de los documentos. */
  puedeSimular: boolean
}

export interface ResultadoContratacion {
  estado: 'pagado' | 'pendiente' | 'rechazado'
  folio?: string
  suscripcion?: PeriodoPagado
  correo?: { enviado: boolean; para: string; motivo?: string }
  cotizacion?: Cotizacion
}
