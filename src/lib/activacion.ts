/**
 * Mensaje 74 — panel de activación de la operación (/plataforma → «Activación»), compartido por la API y la app.
 *
 * Cinco piezas que dependen de pasos manuales fuera del código (Resend, Cloudflare R2, VAPID, el cron de
 * respaldos y la base de pruebas en Neon/Vercel). Para cada una: estado en vivo, el paso exacto que falta y
 * la guía del repositorio. Nunca lleva valores de variables, llaves, cadenas de conexión, buckets ni correos.
 */

export type IdActivacion = 'correo' | 'copia-externa' | 'push' | 'respaldos' | 'base-pruebas'

/**
 * listo      Funciona y no hay nada que hacer.
 * pendiente  Falta el paso manual (todavía no se ha empezado).
 * en-espera  Ya está configurado; falta que el sistema lo compruebe (primera copia, primer respaldo).
 * revisar    Está a medias o algo falló: hay que corregir una variable o revisar un error.
 */
export type EstadoActivacion = 'listo' | 'pendiente' | 'en-espera' | 'revisar'

export const NOMBRE_ESTADO_ACTIVACION: Record<EstadoActivacion, string> = {
  listo: 'Listo',
  pendiente: 'Pendiente',
  'en-espera': 'En espera',
  revisar: 'Revisar',
}

export const ORDEN_ACTIVACION: IdActivacion[] = ['correo', 'copia-externa', 'push', 'respaldos', 'base-pruebas']

/** Guía de cada pieza en el repositorio (rama main). */
export const GUIA_ACTIVACION: Record<IdActivacion, string> = {
  correo: 'docs/activacion/CORREO-RESEND.md',
  'copia-externa': 'docs/activacion/R2.md',
  push: 'docs/activacion/VAPID.md',
  respaldos: 'docs/activacion/RESPALDOS-CRON.md',
  'base-pruebas': 'docs/activacion/BASE-PRUEBAS.md',
}
export const REPO_GUIAS = 'https://github.com/deocko/edugrid/blob/main/'

export interface DatoActivacion {
  etiqueta: string
  valor: string
}

export interface PiezaActivacion {
  id: IdActivacion
  nombre: string
  estado: EstadoActivacion
  /** Qué se ve hoy, en una frase. */
  resumen: string
  /** El paso manual exacto que falta (pantallas y nombres de variables); null si está listo. */
  falta: string | null
  /** Ruta de la guía en el repositorio y su liga. */
  guia: string
  guiaUrl: string
  /** Datos de diagnóstico sin secretos (nombres de variables, fechas, conteos). */
  datos: DatoActivacion[]
}

export interface ResumenActivacion {
  entorno: string
  revisadoAt: string
  listos: number
  total: number
  piezas: PiezaActivacion[]
}

/** Lo que /api/salud muestra del panel (público): solo el estado de cada pieza. */
export interface ActivacionSalud {
  listos: number
  total: number
  estados: Record<IdActivacion, EstadoActivacion>
}
