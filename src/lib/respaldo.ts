// Respaldo y almacenamiento (Mensaje 22): tipos y reglas que comparten la pantalla y el servidor.
// El respaldo es una COPIA de la escuela; los datos en vivo siguen en Neon con RLS por escuela.

export type DestinoId = 'edugrid' | 'gdrive' | 'onedrive' | 'dropbox' | 'icloud' | 'pc'

export const DESTINOS: { id: DestinoId; nombre: string; descripcion: string; icono: 'respaldo' | 'nube' | 'pc'; nube: boolean }[] = [
  { id: 'edugrid', nombre: 'EDUGRID', descripcion: 'En el servidor de EDUGRID. No hay que conectar nada.', icono: 'respaldo', nube: false },
  { id: 'gdrive', nombre: 'Google Drive', descripcion: 'En una carpeta «EDUGRID Respaldos» de la cuenta de Google de la escuela.', icono: 'nube', nube: true },
  { id: 'onedrive', nombre: 'OneDrive', descripcion: 'En el OneDrive de Microsoft 365 de la escuela.', icono: 'nube', nube: true },
  { id: 'dropbox', nombre: 'Dropbox', descripcion: 'En una carpeta de la aplicación EDUGRID en Dropbox.', icono: 'nube', nube: true },
  { id: 'icloud', nombre: 'iCloud Drive', descripcion: 'En el iCloud Drive del Apple ID de la escuela.', icono: 'nube', nube: true },
  { id: 'pc', nombre: 'PC de la escuela', descripcion: 'Una computadora de la escuela descarga cada respaldo. Se vincula desde esa misma PC.', icono: 'pc', nube: false },
]

export const nombreDestino = (id: string) => DESTINOS.find((d) => d.id === id)?.nombre ?? id
export const esDestino = (v: unknown): v is DestinoId => typeof v === 'string' && DESTINOS.some((d) => d.id === v)

export interface ProgramaRespaldo {
  activo: boolean
  frecuencia: 'diario' | 'semanal'
  /** Hora de la Ciudad de México (0–23). */
  hora: number
  /** Semanal: 0 domingo … 6 sábado. */
  dia: number
}

/** Configuración de respaldo de una escuela. Nunca guarda contraseñas, llaves ni tokens. */
export interface RespaldoConfig {
  destino: DestinoId
  /** Nombre de la cuenta conectada (correo o nombre); en «PC», el nombre de la computadora. */
  cuenta: string
  conectadoAt: string
  probadoAt?: string
  /** Solo demo: simula que el destino no responde (para ver que se guarda en EDUGRID con el motivo). */
  falla?: boolean
  pc?: { nombre: string; vinculadaAt: string; ultimaDescarga?: string }
  programa: ProgramaRespaldo
}

export type EstadoRespaldo = 'ok' | 'en-edugrid' | 'por-descargar' | 'descargado' | 'fallo'

export const ESTADO_RESPALDO: Record<EstadoRespaldo, { texto: string; tono: 'exito' | 'aviso' | 'peligro' | 'info' }> = {
  ok: { texto: 'Guardado', tono: 'exito' },
  'en-edugrid': { texto: 'Guardado en EDUGRID', tono: 'aviso' },
  'por-descargar': { texto: 'Esperando a la PC', tono: 'info' },
  descargado: { texto: 'Descargado en la PC', tono: 'exito' },
  fallo: { texto: 'Falló', tono: 'peligro' },
}

/** Un respaldo del historial (sin el paquete). */
export interface RegistroRespaldo {
  id: string
  at: string
  tipo: 'manual' | 'automatico' | 'prueba' | 'antes-de-restaurar'
  destino: DestinoId
  cuenta: string
  tamano: number
  estado: EstadoRespaldo
  motivo?: string
  /** El paquete sigue guardado y se puede restaurar o descargar. */
  disponible: boolean
  por: string
  /** Mensaje 30: copia del paquete fuera de Neon (R2/S3). Sin este campo: respaldo anterior al Mensaje 30. */
  externa?: CopiaExternaRegistro
}

/** Estado de la copia externa de un respaldo. «pendiente»: no hay destino configurado todavía. */
export interface CopiaExternaRegistro {
  estado: 'ok' | 'fallo' | 'pendiente'
  destino: string
  clave?: string
  /** sha-256 del archivo guardado fuera (gzip): la restauración comprueba que llegó íntegro. */
  sha256?: string
  motivo?: string
  /** Mensaje 66: se leyó de vuelta y su huella coincide. */
  verificada?: boolean
  /** Mensaje 66: guardada con AES-256-GCM (EDUGRID_S3_CLAVE_CIFRADO). */
  cifrada?: boolean
}

export interface EstadoRespaldos {
  config: RespaldoConfig
  historial: RegistroRespaldo[]
  proximo: string | null
  /** Cuántos respaldos completos se conservan (los anteriores quedan en el historial sin paquete). */
  conservar: number
}

export const PROGRAMA_INICIAL: ProgramaRespaldo = { activo: false, frecuencia: 'diario', hora: 2, dia: 0 }
export const CONFIG_INICIAL: RespaldoConfig = { destino: 'edugrid', cuenta: 'EDUGRID', conectadoAt: '', programa: PROGRAMA_INICIAL }

/** Formato del paquete. Si cambia la forma, sube este número y el restaurador sabrá qué leer. */
export const VERSION_PAQUETE = 1

export interface Manifiesto {
  formato: 'edugrid-respaldo'
  version: number
  escuela: { id: string; nombre: string; subdominio: string }
  fecha: string
  /** Versión del esquema de la base (última migración aplicada). */
  migracion: number
  tablas: Record<string, number>
  adjuntos: number
  /** Lo que no va en el respaldo: cuentas, contraseñas y sesiones (se conservan al restaurar). */
  excluye: string[]
}

/** México no cambia de horario desde 2022: UTC−6 todo el año. */
const DESFASE_MX = 6 * 3_600_000

/** Siguiente ejecución del respaldo automático después de `ahora` (hora de la Ciudad de México). */
export function proximaEjecucion(p: ProgramaRespaldo, ahora: Date): Date | null {
  if (!p.activo) return null
  const local = new Date(ahora.getTime() - DESFASE_MX)
  const c = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), p.hora, 0, 0))
  if (p.frecuencia === 'semanal') {
    let dias = (p.dia - c.getUTCDay() + 7) % 7
    if (dias === 0 && c.getTime() <= local.getTime()) dias = 7
    c.setUTCDate(c.getUTCDate() + dias)
  } else if (c.getTime() <= local.getTime()) c.setUTCDate(c.getUTCDate() + 1)
  return new Date(c.getTime() + DESFASE_MX)
}

export function limpiarPrograma(v: unknown): ProgramaRespaldo {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const hora = Number(o.hora)
  const dia = Number(o.dia)
  return {
    activo: o.activo === true,
    frecuencia: o.frecuencia === 'semanal' ? 'semanal' : 'diario',
    hora: Number.isInteger(hora) && hora >= 0 && hora <= 23 ? hora : 2,
    dia: Number.isInteger(dia) && dia >= 0 && dia <= 6 ? dia : 0,
  }
}

export const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

export const textoPrograma = (p: ProgramaRespaldo) =>
  !p.activo ? 'Apagado' : `${p.frecuencia === 'diario' ? 'Todos los días' : `Cada ${DIAS_SEMANA[p.dia]}`} a las ${String(p.hora).padStart(2, '0')}:00`

export const formatoBytes = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Fecha y hora en la Ciudad de México (el horario del respaldo automático es en esa hora). */
export const fechaHoraMx = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
