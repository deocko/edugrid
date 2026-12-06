// Precios de la suscripción a EDUGRID: modelo escalonado PROPORCIONAL (Opción A, decisión de Diego,
// 5 dic 2026; Mensaje 43 v3). Sustituye la fórmula de mínimos del Mensaje 40 (y su anual de 9
// mensualidades). Lo usan /contratar, el registro y Configuración → Suscripción (para mostrar) y el
// servidor (para cobrar): el monto de la orden siempre se recalcula en el servidor con esta misma
// función, nunca se toma del navegador.
//
// TODOS LOS MONTOS YA INCLUYEN IVA. Nunca se suma 16 % encima: el desglose sale del total
// (subtotal = total / 1.16; IVA = total − subtotal).
//
// Mecanismo escalonado (marginal): el precio mensual es la suma de los alumnos de cada tramo por la
// tarifa de ese tramo. Cada tramo cuesta ~70 % del anterior, así que cada alumno nuevo cuesta menos y
// el costo promedio por alumno nunca sube al crecer la escuela. Al cruzar de tramo, un alumno más sube
// el total solo la tarifa del tramo nuevo: no hay saltos.

export const IVA = 0.16
export type PlanPago = 'mensual' | 'anual'

/** Tramos marginales: alumnos [desde, hasta] y tarifa por alumno al mes en CENTAVOS, con IVA. */
export const TRAMOS: { desde: number; hasta: number; tarifaCentavos: number }[] = [
  { desde: 1, hasta: 50, tarifaCentavos: 1990 },
  { desde: 51, hasta: 150, tarifaCentavos: 1400 },
  { desde: 151, hasta: 300, tarifaCentavos: 1000 },
  { desde: 301, hasta: 500, tarifaCentavos: 700 },
  { desde: 501, hasta: 900, tarifaCentavos: 500 },
  { desde: 901, hasta: Number.POSITIVE_INFINITY, tarifaCentavos: 350 },
]

/** Bandas de referencia para la venta. NO son precios fijos: el precio siempre sale del escalonado. */
export type Banda = 'esencial' | 'profesional' | 'institucional'
export const BANDAS: { id: Banda; nombre: string; desde: number; hasta: number; recomendada?: true }[] = [
  { id: 'esencial', nombre: 'Esencial', desde: 1, hasta: 50 },
  { id: 'profesional', nombre: 'Profesional', desde: 51, hasta: 300, recomendada: true },
  { id: 'institucional', nombre: 'Institucional', desde: 301, hasta: Number.POSITIVE_INFINITY },
]
export const bandaDe = (alumnos: number): Banda => BANDAS.find((b) => alumnos <= b.hasta)!.id

/** Anual anticipado: 12 meses de servicio por 10 mensualidades (2 meses de descuento). */
export const MESES_COBRADOS_ANUAL = 10
/** Piloto Fundador: 50 % el primer año (solo escuelas que EDUGRID marca como fundadoras). */
export const DESCUENTO_FUNDADOR = 0.5
/** Meses que el precio de una escuela fundadora queda congelado desde su activación. */
export const MESES_CONGELADO_FUNDADOR = 24
/** Hasta cuántos alumnos se anuncia el precio por alumno ($19.90): solo el primer tramo. */
export const ALUMNOS_PRECIO_POR_ALUMNO = 50
export const LIMITE_ALUMNOS = 100_000

const alumnosValidos = (alumnos: number) => Math.max(1, Math.min(LIMITE_ALUMNOS, Math.floor(alumnos) || 1))
const pesos = (centavos: number) => centavos / 100
const r2 = (n: number) => Math.round(n * 100) / 100

/** Precio mensual en centavos (con IVA) para N alumnos: suma marginal por tramo. Exacto, sin redondeos. */
export function centavosMensuales(alumnos: number): number {
  const n = alumnosValidos(alumnos)
  let total = 0
  for (const t of TRAMOS) {
    if (n < t.desde) break
    total += (Math.min(n, t.hasta) - t.desde + 1) * t.tarifaCentavos
  }
  return total
}

/** Tarifa (con IVA) que paga el alumno número N: lo que sube el total al pasar de N−1 a N alumnos. */
export const tarifaDelAlumno = (n: number): number => pesos(TRAMOS.find((t) => alumnosValidos(n) <= t.hasta)!.tarifaCentavos)

export interface Precio {
  alumnos: number
  /** Precio mensual con IVA incluido. */
  precioMensual: number
  /** 10 × mensual, por 12 meses de servicio. */
  precioAnual: number
  /** Costo promedio por alumno al mes (precio mensual / alumnos), con IVA. */
  porAlumno: number
  /** Lo que costaría un alumno más (tarifa del tramo siguiente). */
  siguienteAlumno: number
  banda: Banda
}

export function calcularPrecio(alumnos: number): Precio {
  const n = alumnosValidos(alumnos)
  const c = centavosMensuales(n)
  return {
    alumnos: n,
    precioMensual: pesos(c),
    precioAnual: pesos(c * MESES_COBRADOS_ANUAL),
    porAlumno: r2(c / n / 100),
    siguienteAlumno: tarifaDelAlumno(n + 1),
    banda: bandaDe(n),
  }
}

/** Compatibilidad con el Mensaje 40: precio mensual (con IVA) y la banda de referencia. */
export function precioMensual(alumnos: number): { precio: number; tramo: Banda } {
  const p = calcularPrecio(alumnos)
  return { precio: p.precioMensual, tramo: p.banda }
}

/** Desglose de un total que YA incluye IVA. */
export function desglosarIva(total: number): { subtotal: number; iva: number; total: number } {
  const subtotal = r2(total / (IVA + 1))
  return { subtotal, iva: r2(total - subtotal), total }
}

export interface Cotizacion {
  plan: PlanPago
  alumnos: number
  /** Banda de referencia (Esencial, Profesional o Institucional); no cambia el precio. */
  tramo: Banda
  /** Precio mensual de lista, con IVA incluido. */
  mensual: number
  /** Costo promedio por alumno al mes, con IVA. */
  porAlumno: number
  /** Meses de servicio del periodo. */
  meses: number
  /** Precio del periodo antes del descuento Fundador, con IVA (anual = 10 × mensual). */
  bruto: number
  /** Descuento Piloto Fundador, con IVA. */
  descuento: number
  /** Total sin IVA (total / 1.16). */
  subtotal: number
  /** IVA contenido en el total (total − subtotal). */
  iva: number
  /** Lo que se cobra, con IVA incluido. */
  total: number
  fundadora: boolean
}

export function cotizar(alumnos: number, plan: PlanPago, fundadora = false): Cotizacion {
  const n = alumnosValidos(alumnos)
  const mensualC = centavosMensuales(n)
  const brutoC = plan === 'anual' ? mensualC * MESES_COBRADOS_ANUAL : mensualC
  const totalC = fundadora ? Math.round(brutoC * (1 - DESCUENTO_FUNDADOR)) : brutoC
  const total = pesos(totalC)
  const { subtotal, iva } = desglosarIva(total)
  return {
    plan,
    alumnos: n,
    tramo: bandaDe(n),
    mensual: pesos(mensualC),
    porAlumno: r2(mensualC / n / 100),
    meses: plan === 'anual' ? 12 : 1,
    bruto: pesos(brutoC),
    descuento: pesos(brutoC - totalC),
    subtotal,
    iva,
    total,
    fundadora,
  }
}

/** Cómo cambió el precio entre el conteo contratado y el conteo real de hoy (Configuración → Suscripción). */
export function crecimiento(antes: number, ahora: number): { alumnosNuevos: number; porAlumnoAntes: number; porAlumnoAhora: number; bajo: boolean } {
  const a = calcularPrecio(antes)
  const b = calcularPrecio(ahora)
  return { alumnosNuevos: b.alumnos - a.alumnos, porAlumnoAntes: a.porAlumno, porAlumnoAhora: b.porAlumno, bajo: b.porAlumno < a.porAlumno }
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
