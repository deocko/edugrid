// Precios de la suscripción a EDUGRID (decisión de Diego, 25 nov 2026; Mensaje 40). Todo + IVA.
// Lo usan la pantalla /contratar (para mostrar) y el servidor (para cobrar): el monto de la orden
// siempre se recalcula en el servidor con esta misma función, nunca se toma del navegador.

export const IVA = 0.16
export type PlanPago = 'mensual' | 'anual'
export type Tramo = 'por-alumno' | 'esencial' | 'profesional' | 'institucional'

/** Tramos: precio base, alumnos que incluye y precio por alumno adicional. */
export const TRAMOS: { id: Tramo; nombre: string; base: number; incluye: number; extra: number }[] = [
  { id: 'por-alumno', nombre: 'Por alumno', base: 0, incluye: 0, extra: 9 },
  { id: 'esencial', nombre: 'Esencial', base: 990, incluye: 150, extra: 7 },
  { id: 'profesional', nombre: 'Profesional', base: 1990, incluye: 400, extra: 6 },
  { id: 'institucional', nombre: 'Institucional', base: 3990, incluye: 900, extra: 5 },
]

/** Meses que cuesta el plan anual (12 meses de servicio por 9 de precio: un mes gratis o más). */
export const MESES_COBRADOS_ANUAL = 9
/** Piloto Fundador: 50 % el primer año (solo escuelas marcadas como fundadoras; hoy ninguna). */
export const DESCUENTO_FUNDADOR = 0.5
export const LIMITE_ALUMNOS = 100_000

const r2 = (n: number) => Math.round(n * 100) / 100

const precioDeTramo = (t: (typeof TRAMOS)[number], n: number) => t.base + t.extra * Math.max(0, n - t.incluye)

/**
 * precioMensual(N) = min(9N, 990 + 7·max(0,N−150), 1990 + 6·max(0,N−400), 3990 + 5·max(0,N−900)), sin IVA.
 * Devuelve también el tramo que gana (el más barato; si empatan, el primero).
 */
export function precioMensual(alumnos: number): { precio: number; tramo: Tramo } {
  const n = Math.max(1, Math.floor(alumnos))
  let mejor = { precio: Number.POSITIVE_INFINITY, tramo: 'por-alumno' as Tramo }
  for (const t of TRAMOS) {
    const p = precioDeTramo(t, n)
    if (p < mejor.precio) mejor = { precio: p, tramo: t.id }
  }
  return mejor
}

export interface Cotizacion {
  plan: PlanPago
  alumnos: number
  tramo: Tramo
  /** Precio mensual de lista, sin IVA. */
  mensual: number
  /** Meses de servicio del periodo. */
  meses: number
  /** Antes del descuento, sin IVA. */
  bruto: number
  descuento: number
  subtotal: number
  iva: number
  total: number
  fundadora: boolean
}

export function cotizar(alumnos: number, plan: PlanPago, fundadora = false): Cotizacion {
  const n = Math.max(1, Math.min(LIMITE_ALUMNOS, Math.floor(alumnos)))
  const { precio, tramo } = precioMensual(n)
  const bruto = plan === 'anual' ? precio * MESES_COBRADOS_ANUAL : precio
  const descuento = fundadora ? r2(bruto * DESCUENTO_FUNDADOR) : 0
  const subtotal = r2(bruto - descuento)
  const iva = r2(subtotal * IVA)
  return { plan, alumnos: n, tramo, mensual: precio, meses: plan === 'anual' ? 12 : 1, bruto, descuento, subtotal, iva, total: r2(subtotal + iva), fundadora }
}

export const esPlan = (v: unknown): v is PlanPago => v === 'mensual' || v === 'anual'

/** Suma meses de calendario (31 de enero + 1 mes = último día de febrero). */
export function sumarMeses(d: Date, meses: number): Date {
  const r = new Date(d)
  const dia = r.getUTCDate()
  r.setUTCDate(1)
  r.setUTCMonth(r.getUTCMonth() + meses)
  const ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate()
  r.setUTCDate(Math.min(dia, ultimo))
  return r
}
