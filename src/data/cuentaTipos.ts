import type { Giro } from '../lib/giro'
import type { Level, Role } from './types'
import type { ResumenSuscripcion } from '../lib/suscripcion'
import type { Producto } from '../lib/productos'
import type { CampusSesion } from '../lib/campusPrueba'

/** Perfiles de una cuenta, como se guardan en la tabla «perfiles». */
export type TipoPerfil = 'administrador' | 'docente' | 'familia' | 'alumno'

export const ROL_DE_PERFIL: Record<TipoPerfil, Role> = { administrador: 'admin', docente: 'docente', familia: 'familia', alumno: 'alumno' }
export const PERFIL_DE_ROL: Record<Role, TipoPerfil> = { admin: 'administrador', docente: 'docente', familia: 'familia', alumno: 'alumno' }
export const NOMBRE_PERFIL: Record<TipoPerfil, string> = { administrador: 'Administración', docente: 'Docente', familia: 'Familia', alumno: 'Estudiante' }

export interface PerfilPublico {
  id: string
  tipo: TipoPerfil
  /** Id de la ficha que representa: personal (staff), docente, tutor o alumno. */
  referencia: string
  /** Nombre de la ficha (por ejemplo, el nombre del alumno). */
  nombre: string
  /** Alumno: su grado y grupo, para distinguir a cada hijo al elegir perfil. */
  detalle?: string
}

/** Lo que la API entrega de una sesión iniciada. Nunca incluye contraseñas ni huellas. */
export interface SesionPublica {
  token: string
  expiraAt: string
  usuario: { id: string; nombre: string; correo: string }
  /** Perfil con el que se está usando la app. */
  perfil: PerfilPublico | null
  perfiles: PerfilPublico[]
  escuela: {
    id: string
    nombre: string
    subdominio: string
    trialEndsAt: string | null
    diasRestantes: number | null
    pruebaVencida: boolean
    /** Mensaje 40: suscripción pagada a EDUGRID (null o ausente: sin contratar todavía, en prueba). */
    suscripcion?: ResumenSuscripcion | null
    /** Mensaje 48: derecho de producto que usa hoy (base = solo gestión, campus = solo campus, ambos). Ausente: base. */
    producto?: Producto
    /**
     * Mensaje 54: prueba de 30 días del campus virtual (estado, fin, días que faltan, solo lectura y aviso para la
     * dirección). null o ausente: escuela de antes de este mensaje, sin prueba de campus registrada.
     */
    campus?: CampusSesion | null
  }
  /** Solo en desarrollo o vista previa: botón para simular el fin de la prueba. */
  puedeSimularPrueba: boolean
  /** Contacto para contratar cuando termina la prueba (correo o liga). */
  contacto: string
  /**
   * Personal con rol (Mensaje 22): nombre y permisos por área. null = administrador de la escuela
   * (o perfiles docente, familia y alumno, que siguen la matriz base).
   */
  rol?: { id: string; nombre: string; permisos: Partial<Record<string, 'ninguno' | 'lectura' | 'total'>> } | null
  /** Mensaje 29: la cuenta administra la plataforma EDUGRID (EDUGRID_ADMINS_PLATAFORMA en el servidor). */
  plataforma?: boolean
}

export interface DatosRegistro {
  escuela: { nombre: string; niveles: Level[]; correoContacto: string; subdominio?: string; /** Mensaje 125: sin él, escolar. */ giro?: Giro }
  admin: { nombre: string; correo: string; contrasena: string }
  /** Mensaje 23: la persona marcó «He leído y acepto los términos…». Sin esto el servidor no registra. */
  aceptaTerminos: boolean
  /** Mensaje 48: qué contrata (base = gestión escolar, campus = solo campus virtual, ambos). Sin él: base. */
  producto?: Producto
  /** Token de reCAPTCHA v3; null en modo demo (sin llave pública). */
  recaptcha?: string | null
}

/** Persona a la que se le manda invitación. */
export interface PersonaInvitada {
  tipo: TipoPerfil
  referencia: string
  correo: string
  nombre: string
}

export interface ResultadoInvitacion extends PersonaInvitada {
  /** «sin-cupo» (Mensaje 115): quedó registrada, pero hoy ya no salen más correos de esa escuela. */
  /** «reutilizada»: ese correo ya tenía invitación pendiente; el perfil se agregó a la misma (no se creó otra). */
  estado: 'enviada' | 'no-enviada' | 'reutilizada' | 'ya-tiene-perfil' | 'error' | 'sin-cupo'
  motivo?: string
  /** Solo en modo demo (sin RESEND_API_KEY y fuera de producción): la liga para probar. */
  liga?: string
}

/** Invitación como la ve el administrador en la lista de cada módulo. */
export interface InvitacionAdmin {
  id: string
  correo: string
  nombre: string
  /** Perfiles que da esta invitación (uno o varios: familia + alumnos con el mismo correo). */
  perfiles: { tipo: TipoPerfil; referencia: string }[]
  estado: 'pendiente' | 'aceptada' | 'expirada'
  creadaAt: string
  expiraAt: string
  aceptadaAt: string | null
}

export interface InvitacionPublica {
  escuela: string
  nombre: string
  correo: string
  tipo: TipoPerfil
  /** ¿Ese correo ya tiene cuenta activa en la escuela? Entonces solo se agrega el perfil. */
  cuentaActiva: boolean
  estado: 'vigente' | 'usada' | 'vencida'
  /** Personal con rol (Caja / Cobranza, Control Escolar…): el nombre del rol. Sin él, el perfil fijo. */
  rol?: string
}

export const CONTRASENA_MINIMA = 8
