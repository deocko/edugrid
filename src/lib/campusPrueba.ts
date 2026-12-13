// Mensaje 54 — campus virtual en prueba de 30 días al dar de alta una escuela (decisión del dueño, 12 dic 2026).
//
//   - Toda escuela nueva nace con el campus en prueba 30 días naturales desde el alta, sin costo ni datos de pago,
//     junto con la prueba de la gestión escolar (contrate lo que contrate al registrarse).
//   - Durante la prueba el campus funciona completo; la dirección ve los días que faltan.
//   - Al vencer sin pago, el campus SIGUE visible pero en SOLO LECTURA: se entra y se consulta todo, y el servidor
//     rechaza (403 + bitácora) registrar, modificar o borrar cualquier cosa del campus. La gestión no se toca.
//   - Única excepción: la suscripción y el pago, para contratar el paquete. Al confirmarse el pago el campus se
//     reactiva al instante, con todo lo creado intacto (nunca se borra nada).
//   - Avisos a la dirección dentro de la plataforma: faltando 7 días, 1 día y al vencer. Sin correos en esta fase.
//
// Lo usan igual el servidor (para imponer) y la app (para mostrar).

export const DIAS_PRUEBA_CAMPUS = 30
const DIA = 86_400_000

/**
 * prueba     → dentro de los 30 días, sin campus pagado: funciona completo.
 * vencida    → pasaron los 30 días sin campus pagado: solo lectura.
 * contratado → un periodo pagado vigente (o en gracia) incluye el campus: funciona completo.
 */
export type EstadoCampusPrueba = 'prueba' | 'vencida' | 'contratado'

/** Aviso que toca mostrar a la dirección: al faltar 7 días, 1 día y al vencer. */
export type AvisoCampusPrueba = '7d' | '1d' | 'vencida'

export interface CampusSesion {
  estado: EstadoCampusPrueba
  /** Fin de la prueba del campus (alta + 30 días). */
  pruebaFinAt: string
  /** Días que faltan para el fin de la prueba (0 si ya venció; null si el campus está contratado). */
  diasRestantes: number | null
  /** El servidor rechaza cualquier escritura del campus. */
  soloLectura: boolean
  aviso: AvisoCampusPrueba | null
}

/** Aviso según los días que faltan: desde 7 días, desde el último día, y al vencer. */
export function avisoDe(estado: EstadoCampusPrueba, diasRestantes: number | null): AvisoCampusPrueba | null {
  if (estado === 'vencida') return 'vencida'
  if (estado !== 'prueba' || diasRestantes === null) return null
  if (diasRestantes <= 1) return '1d'
  if (diasRestantes <= 7) return '7d'
  return null
}

/**
 * Estado del campus de una escuela. `pruebaFin` null = escuela dada de alta antes de este mensaje (sin prueba de
 * campus registrada): se devuelve null y todo sigue como antes (el derecho de producto decide).
 */
export function estadoCampusPrueba(pruebaFin: Date | null, campusPagado: boolean, ahora: Date): CampusSesion | null {
  if (!pruebaFin || Number.isNaN(pruebaFin.getTime())) return null
  const pruebaFinAt = pruebaFin.toISOString()
  if (campusPagado) return { estado: 'contratado', pruebaFinAt, diasRestantes: null, soloLectura: false, aviso: null }
  const restante = pruebaFin.getTime() - ahora.getTime()
  const estado: EstadoCampusPrueba = restante > 0 ? 'prueba' : 'vencida'
  const diasRestantes = Math.max(0, Math.ceil(restante / DIA))
  return { estado, pruebaFinAt, diasRestantes, soloLectura: estado === 'vencida', aviso: avisoDe(estado, diasRestantes) }
}

export const finPruebaCampus = (alta: Date) => new Date(alta.getTime() + DIAS_PRUEBA_CAMPUS * DIA)

/** Respuesta del servidor (403) a cualquier escritura del campus con la prueba vencida. */
export const MENSAJE_CAMPUS_VENCIDO =
  'La prueba gratis de 30 días del campus virtual terminó y el campus quedó en solo lectura: puedes consultar todo lo creado, pero no registrar, modificar ni borrar nada. Para reactivarlo, la dirección puede contratarlo en Configuración → Suscripción. El intento quedó en la bitácora.'

/** Lo mínimo de la sesión que hace falta para decidir (sirve igual en el servidor y en la app). */
interface EscuelaConCampus {
  escuela: { pruebaVencida: boolean; campus?: CampusSesion | null }
}

/** ¿El campus está en solo lectura? (prueba vencida sin campus pagado) */
export const campusSoloLectura = (s: EscuelaConCampus | null | undefined) => s?.escuela.campus?.soloLectura === true

/**
 * ¿La escuela queda cerrada por completo? Es la regla de siempre (terminó la prueba de la gestión sin pagar nada),
 * salvo que tenga prueba de campus registrada: entonces se abre el campus (en solo lectura si ya venció) y la
 * suscripción para contratar.
 */
export const bloqueoTotal = (s: EscuelaConCampus | null | undefined) => !!s?.escuela.pruebaVencida && !s.escuela.campus
