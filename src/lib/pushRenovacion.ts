// Mensaje 69: regla de renovación de la suscripción push de un dispositivo. Sin efectos ni API del navegador,
// para probarla sola (scripts/prueba-mensaje-69.ts). La usa sincronizarPush en src/lib/push.ts.

/** Qué hacer con la suscripción de este dispositivo al abrir la app (o cuando el navegador la cambia). */
export type DecisionRenovacion =
  /** Nada que hacer: sigue igual (o la persona nunca lo activó aquí). */
  | 'nada'
  /** El navegador ya tiene una suscripción nueva (la renovó solo): avisarle al servidor y borrar la anterior. */
  | 'registrar'
  /** La suscripción venció, el servidor la dio por muerta o cambiaron las llaves: pedir una nueva al navegador. */
  | 'renovar'
  /** Ya no corresponde (quitaron el permiso o el dispositivo quedó con otra persona): olvidarlo aquí. */
  | 'olvidar'

export interface EstadoRenovacion {
  /** Endpoint con el que esta persona activó el push en este dispositivo (null: no lo activó o lo apagó). */
  activoAqui: string | null
  permiso: NotificationPermission
  /** Suscripción que tiene hoy el navegador. */
  endpointActual: string | null
  /** ¿La suscripción del navegador es de la llave VAPID actual? (false: cambiaron las llaves). */
  llaveCoincide: boolean
  /** Milisegundos que le quedan a la suscripción, si el navegador lo dice. */
  restanteMs: number | null
  /** Lo que sabe el servidor de esta suscripción (null: sin red). */
  servidor: { suscrito: boolean; deOtraPersona: boolean } | null
}

/** Una suscripción que vence en menos de esto se renueva antes de que deje de llegar. */
export const RENOVAR_ANTES_MS = 3 * 24 * 60 * 60 * 1000

/** Regla de la renovación (sin efectos: se prueba sola en scripts/prueba-mensaje-69.ts). */
export function decidirRenovacion(e: EstadoRenovacion): DecisionRenovacion {
  if (!e.activoAqui) return 'nada'
  if (e.permiso !== 'granted') return 'olvidar'
  if (!e.endpointActual || !e.llaveCoincide) return 'renovar'
  if (e.restanteMs !== null && e.restanteMs < RENOVAR_ANTES_MS) return 'renovar'
  if (e.endpointActual !== e.activoAqui) return 'registrar'
  if (!e.servidor) return 'nada'
  if (e.servidor.deOtraPersona) return 'olvidar'
  return e.servidor.suscrito ? 'nada' : 'renovar'
}
