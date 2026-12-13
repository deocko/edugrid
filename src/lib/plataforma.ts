/**
 * Mensaje 49 — tipos del panel de la plataforma EDUGRID (/plataforma), compartidos por la API y la app.
 * Todo es metadato o técnico: ninguna lista de personas, ningún nombre, correo ni CURP.
 */
import type { Producto } from './productos'

export type CapaError = 'usuario' | 'aplicacion' | 'base_de_datos' | 'proveedor'
export type SeveridadError = 'aviso' | 'error' | 'critico'

export const NOMBRE_CAPA: Record<CapaError, string> = {
  usuario: 'Usuario',
  aplicacion: 'Aplicación',
  base_de_datos: 'Base de datos',
  proveedor: 'Proveedor',
}
export const NOMBRE_SEVERIDAD: Record<SeveridadError, string> = { aviso: 'Aviso', error: 'Error', critico: 'Crítico' }

/** Segundo factor del administrador de la plataforma. */
export interface EstadoSegundoFactor {
  /** ¿Ya dio de alta su app autenticadora? */
  activo: boolean
  /** Códigos de respaldo que le quedan. */
  respaldoRestantes: number
  /** Si ya trae un pase vigente (entró con su código en esta sesión). */
  pase: boolean
  bloqueadoHasta: string | null
}

export interface AltaSegundoFactor {
  /** otpauth://… para el QR. */
  uri: string
  /** El mismo secreto en base32, para teclearlo si no se puede escanear. */
  secreto: string
}

export interface PaseSegundoFactor {
  pase: string
  expiraAt: string
  /** Solo al activar: los códigos de respaldo, que se muestran UNA vez. */
  respaldo?: string[]
  respaldoRestantes: number
}

/** Estatus de pago de la escuela frente a EDUGRID. */
export type EstatusPago = 'al_corriente' | 'por_vencer' | 'vencido' | 'prueba' | 'prueba_vencida' | 'demo'

export const NOMBRE_ESTATUS: Record<EstatusPago, string> = {
  al_corriente: 'Al corriente',
  por_vencer: 'Por vencer',
  vencido: 'Vencido',
  prueba: 'En prueba gratis',
  prueba_vencida: 'Prueba terminada',
  demo: 'Demo',
}

export interface FilaTablero {
  escuela: string
  nombre: string
  subdominio: string | null
  producto: Producto
  alumnos: number
  estatus: EstatusPago
  /** Detalle del estatus: «en gracia», «suspendida», «no renueva»… */
  detalle: string | null
  plan: 'mensual' | 'anual' | null
  /** Próximo cobro (fin del periodo pagado) o, en prueba, cuándo termina. */
  proximoCobro: string | null
  ultimaActividad: string | null
  /** Cobro mensual equivalente de esta escuela (periodos vigentes, en pesos con IVA). */
  mensual: number
  modo: 'real' | 'pruebas' | null
  /** Errores de la escuela en las últimas 24 horas (todas las capas). */
  errores24h: number
}

export interface Incidente {
  escuela: string | null
  nombre: string | null
  errores: number
  desde: string
  hasta: string
  ultimoFolio: string
  capas: Partial<Record<CapaError, number>>
}

export interface Tablero {
  generadoAt: string
  totales: {
    escuelasActivas: number
    escuelas: number
    alumnos: number
    /** MRR de pagos reales (modo «real»). */
    mrr: number
    /** MRR de pagos en modo de pruebas (Conekta de prueba o simulado): mientras el cobro real no esté autorizado. */
    mrrPruebas: number
  }
  incidentes: Incidente[]
  ventanaIncidentesMin: number
  umbralIncidentes: number
  escuelas: FilaTablero[]
}

export interface RegistroErrorPublico {
  folio: string
  at: string
  escuela: string | null
  nombreEscuela: string | null
  endpoint: string
  metodo: string
  estado: number
  codigo: string | null
  capa: CapaError
  severidad: SeveridadError
  mensaje: string
  diagnostico: string
  traza: string | null
  ms: number | null
}

export interface FiltrosLogs {
  escuela?: string
  desde?: string
  hasta?: string
  severidad?: SeveridadError | ''
  capa?: CapaError | ''
  folio?: string
}

export interface EntradaBitacora {
  id: string
  at: string
  /** Correo del administrador si sigue en EDUGRID_ADMINS_PLATAFORMA; si no, su huella. */
  admin: string
  accion: string
  escuela: string | null
  detalle: string | null
  justificacion: string | null
}

/** Diagnóstico técnico de emergencia de una escuela (exige justificación escrita; queda en la bitácora). */
export interface DiagnosticoEmergencia {
  escuela: string
  nombre: string
  abiertoAt: string
  registros: Record<string, number>
  producto: Producto
  sesionesActivas: number
  conekta: string
  respaldo: { destino: string | null; ultimo: string | null; estado: string | null }
  datos: { at: string; ms: number; bytes: number } | null
  ultimosFolios: { folio: string; at: string; estado: number; capa: CapaError; diagnostico: string }[]
}

/** Lo mínimo que debe tener la justificación de un acceso de emergencia. */
export const JUSTIFICACION_MINIMA = 30
