// Solicitud de prueba gratuita de 30 días desde el sitio público (Mensaje 61). La validación vive aquí para que
// el formulario y el servidor revisen exactamente lo mismo; el servidor siempre vuelve a validar.

import { esProducto, type Producto } from './productos.js'
import { alumnosDelCotizador } from './cotizador.js'

export const NIVELES_SOLICITUD = ['inicial', 'preescolar', 'primaria', 'secundaria', 'media-superior', 'superior', 'varios'] as const
export type NivelSolicitud = (typeof NIVELES_SOLICITUD)[number]
export const esNivelSolicitud = (v: unknown): v is NivelSolicitud => typeof v === 'string' && (NIVELES_SOLICITUD as readonly string[]).includes(v)

/** Estados de una solicitud. En esta fase solo se crea «nueva»; los demás quedan listos para el seguimiento. */
export type EstadoSolicitud = 'nueva' | 'contactada' | 'cerrada'

export interface DatosSolicitud {
  escuela: string
  nivel: NivelSolicitud
  alumnos: number
  nombre: string
  correo: string
  telefono: string
  mensaje: string
  /** Escenario que tenía elegido en el cotizador (solo de referencia para ventas). */
  escenario: Producto
  /** Marcó la casilla de consentimiento después de ver el aviso de privacidad. */
  consentimiento: true
}

export interface SolicitudGuardada extends DatosSolicitud {
  id: string
  estado: EstadoSolicitud
  /** Fecha y hora de recepción (ISO, la pone el servidor). */
  creada: string
}

export const LIMITES = { escuela: 120, nombre: 100, correo: 160, mensaje: 1000 } as const

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
/** Teléfono de México: 10 dígitos, con o sin +52, espacios, guiones o paréntesis. */
export const telefonoValido = (t: string) => {
  const d = t.replace(/[\s()+-]/g, '')
  return /^\d+$/.test(d) && (d.length === 10 || (d.length === 12 && d.startsWith('52')))
}

export type CampoSolicitud = 'escuela' | 'nivel' | 'alumnos' | 'nombre' | 'correo' | 'telefono' | 'mensaje' | 'consentimiento'

// Los caracteres de control no se guardan (Postgres rechaza el nulo dentro de jsonb); el mensaje conserva sus renglones.
// eslint-disable-next-line no-control-regex -- justo eso se quita
const sinControl = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, ' ') : '')
const texto = (v: unknown) => sinControl(v).replace(/\s+/g, ' ').trim()

/** Revisa la solicitud. Devuelve los datos limpios o el primer campo con problema. */
export function validarSolicitud(c: Record<string, unknown>): { ok: true; datos: DatosSolicitud } | { ok: false; campo: CampoSolicitud } {
  const escuela = texto(c.escuela)
  const nombre = texto(c.nombre)
  const correo = texto(c.correo).toLowerCase()
  const telefono = texto(c.telefono)
  const mensaje = sinControl(c.mensaje).trim()
  const alumnos = alumnosDelCotizador(typeof c.alumnos === 'number' || typeof c.alumnos === 'string' ? c.alumnos : '')
  if (escuela.length < 2 || escuela.length > LIMITES.escuela) return { ok: false, campo: 'escuela' }
  if (!esNivelSolicitud(c.nivel)) return { ok: false, campo: 'nivel' }
  if (alumnos === null) return { ok: false, campo: 'alumnos' }
  if (nombre.length < 2 || nombre.length > LIMITES.nombre) return { ok: false, campo: 'nombre' }
  if (!CORREO.test(correo) || correo.length > LIMITES.correo) return { ok: false, campo: 'correo' }
  if (!telefonoValido(telefono)) return { ok: false, campo: 'telefono' }
  if (mensaje.length > LIMITES.mensaje) return { ok: false, campo: 'mensaje' }
  if (c.consentimiento !== true) return { ok: false, campo: 'consentimiento' }
  return { ok: true, datos: { escuela, nivel: c.nivel, alumnos, nombre, correo, telefono, mensaje, escenario: esProducto(c.escenario) ? c.escenario : 'base', consentimiento: true } }
}
