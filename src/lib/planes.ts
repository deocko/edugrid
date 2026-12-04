/**
 * Planes y precios de la suscripción de EDUGRID (Mensaje 40; decisión de Diego, 25 nov 2026).
 * Lo usan la pantalla /contratar (para mostrar el precio) y el servidor (que es quien cobra: el monto
 * nunca sale de lo que mande el navegador). Todos los precios son en pesos mexicanos, + IVA.
 *
 *   Hasta 60 alumnos: $9 por alumno al mes.
 *   Esencial (hasta 150): $990 al mes · Profesional (hasta 400): $1,990 · Institucional (hasta 900): $3,990.
 *   Arriba del tramo: $7 / $6 / $5 por alumno extra. Siempre se cobra lo menor.
 *   precioMensual(N) = min(9N, 990 + 7·max(0,N−150), 1990 + 6·max(0,N−400), 3990 + 5·max(0,N−900))
 *   Anual anticipado = 9 × mensual por 12 meses (fórmula de Diego; ver la nota del PR sobre «1 mes gratis»).
 *   Piloto Fundador: 50 % el primer año y precio congelado 24 meses (solo escuelas marcadas como fundadoras).
 */
export const IVA = 0.16
export type Periodicidad = 'mensual' | 'anual'
export type Tramo = 'por-alumno' | 'esencial' | 'profesional' | 'institucional'

export const TRAMOS: { id: Tramo; hasta: number | null; base: number; desde: number; extra: number }[] = [
  { id: 'por-alumno', hasta: 60, base: 0, desde: 0, extra: 9 },
  { id: 'esencial', hasta: 150, base: 990, desde: 150, extra: 7 },
  { id: 'profesional', hasta: 400, base: 1990, desde: 400, extra: 6 },
  { id: 'institucional', hasta: 900, base: 3990, desde: 900, extra: 5 },
]

const redondear = (n: number) => Math.round(n * 100) / 100

/** Precio mensual antes de IVA y el tramo que lo da (el más barato; si empatan, el tramo con nombre). */
export function precioMensual(alumnos: number): { precio: number; tramo: Tramo } {
  const n = Math.max(1, Math.ceil(alumnos))
  let mejor = { precio: Number.POSITIVE_INFINITY, tramo: 'por-alumno' as Tramo }
  for (const t of TRAMOS) {
    const precio = t.base + t.extra * Math.max(0, n - t.desde)
    if (precio <= mejor.precio) mejor = { precio, tramo: t.id }
  }
  return { precio: redondear(mejor.precio), tramo: mejor.tramo }
}

export interface Cotizacion {
  alumnos: number
  periodicidad: Periodicidad
  tramo: Tramo
  /** Precio mensual de lista (sin IVA). */
  mensual: number
  /** Meses que cubre el pago (1 o 12). */
  meses: number
  /** Descuento del Piloto Fundador (50 % el primer año), si aplica. */
  descuentoFundador: number
  subtotal: number
  iva: number
  total: number
}

/** Lo que se cobra hoy: mensual = 1 mes; anual = 9 × mensual por 12 meses. Todo con IVA desglosado. */
export function cotizar(alumnos: number, periodicidad: Periodicidad, o: { fundadora?: boolean } = {}): Cotizacion {
  const { precio, tramo } = precioMensual(alumnos)
  const bruto = periodicidad === 'anual' ? precio * 9 : precio
  const descuentoFundador = o.fundadora ? redondear(bruto * 0.5) : 0
  const subtotal = redondear(bruto - descuentoFundador)
  const iva = redondear(subtotal * IVA)
  return { alumnos: Math.max(1, Math.ceil(alumnos)), periodicidad, tramo, mensual: precio, meses: periodicidad === 'anual' ? 12 : 1, descuentoFundador, subtotal, iva, total: redondear(subtotal + iva) }
}

/** Fin del periodo: mismo día del mes siguiente (o del año siguiente). Si el mes no tiene ese día, el último. */
export function finDePeriodo(inicio: Date, meses: number): Date {
  const d = new Date(inicio.getTime())
  const dia = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + meses)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ultimo))
  return d
}

/** Días de gracia tras el vencimiento, retención de datos tras la suspensión y aviso previo a eliminar. */
export const DIAS_GRACIA = 5
export const DIAS_RETENCION = 90
export const DIAS_AVISO_ELIMINACION = 30
/** Avisos antes del corte: 7 y 3 días antes, el día del vencimiento y el día de la suspensión. */
export const AVISOS_ANTES = [7, 3] as const

export type EstadoSuscripcion = 'sin-suscripcion' | 'activa' | 'en_gracia' | 'suspendida' | 'cancelada'

const DIA = 86_400_000

/**
 * Estado a una fecha. «cancelada»: la Escuela canceló; el servicio sigue hasta el fin del periodo
 * pagado y luego pasa a «suspendida» (sin días de gracia). «en_gracia»: 5 días tras el vencimiento.
 */
export function estadoEn(s: { finAt: string; canceladaAt?: string | null } | null, ahora: Date): EstadoSuscripcion {
  if (!s) return 'sin-suscripcion'
  const fin = new Date(s.finAt).getTime()
  const t = ahora.getTime()
  if (s.canceladaAt) return t < fin ? 'cancelada' : 'suspendida'
  if (t < fin) return 'activa'
  if (t < fin + DIAS_GRACIA * DIA) return 'en_gracia'
  return 'suspendida'
}

/** Con la suscripción suspendida se bloquea registrar alumnos, cobrar a familias y generar cargos. Ver y exportar, nunca. */
export const bloqueaOperacion = (e: EstadoSuscripcion) => e === 'suspendida'

export const suspensionAt = (s: { finAt: string; canceladaAt?: string | null }): Date =>
  new Date(new Date(s.finAt).getTime() + (s.canceladaAt ? 0 : DIAS_GRACIA * DIA))

export const eliminacionAt = (s: { finAt: string; canceladaAt?: string | null }): Date => new Date(suspensionAt(s).getTime() + DIAS_RETENCION * DIA)
