// Precios de la suscripción a EDUGRID: modelo escalonado PROPORCIONAL (Opción A, decisión de Diego,
// 5 dic 2026; Mensaje 43 v3). Sustituye la fórmula de mínimos del Mensaje 40 (y su anual de 9
// mensualidades). Lo usan /contratar, el registro y Configuración → Suscripción (para mostrar) y el
// servidor (para cobrar): el monto de la orden siempre se recalcula en el servidor con esta misma
// función, nunca se toma del navegador.
//
// TODOS LOS MONTOS YA INCLUYEN IVA. Nunca se suma 16 % encima: el desglose sale del total con la regla
// canónica de desglosarIva (IVA = redondeo(total × 16/116); subtotal = total − IVA).
//
// Mecanismo escalonado (marginal): el precio mensual es la suma de los alumnos de cada tramo por la
// tarifa de ese tramo. Cada tramo cuesta ~70 % del anterior, así que cada alumno nuevo cuesta menos y
// el costo promedio por alumno nunca sube al crecer la escuela. Al cruzar de tramo, un alumno más sube
// el total solo la tarifa del tramo nuevo: no hay saltos.

export const IVA = 0.16
/** IVA en puntos porcentuales enteros: el desglose se hace en centavos enteros, sin flotantes. */
const PUNTOS_IVA = 16
export type PlanPago = 'mensual' | 'anual'

/** Tramo marginal: alumnos [desde, hasta] y tarifa por alumno al mes en CENTAVOS, con IVA. */
export interface Tramo {
  desde: number
  hasta: number
  tarifaCentavos: number
}

/** Una tabla de tarifas con su versión (Mensaje 45: la versión se guarda en cada pago de la suscripción). */
export interface TablaTarifas {
  version: string
  tramos: readonly Tramo[]
}

/** Catálogo de tablas: la vigente y todas las anteriores, por versión. */
export interface CatalogoTarifas {
  vigente: TablaTarifas
  porVersion: Readonly<Record<string, TablaTarifas>>
}

/** Tabla vigente: escalonado proporcional del Mensaje 43 v3, aprobado por Diego el 5 dic 2026. */
export const TRAMOS: readonly Tramo[] = [
  { desde: 1, hasta: 50, tarifaCentavos: 1990 },
  { desde: 51, hasta: 150, tarifaCentavos: 1400 },
  { desde: 151, hasta: 300, tarifaCentavos: 1000 },
  { desde: 301, hasta: 500, tarifaCentavos: 700 },
  { desde: 501, hasta: 900, tarifaCentavos: 500 },
  { desde: 901, hasta: Number.POSITIVE_INFINITY, tarifaCentavos: 350 },
]

/**
 * Versionado de tarifas (Mensaje 45, congelamiento Fundador de 24 meses). Cada pago de la suscripción guarda
 * la versión con que se cotizó (columna suscripciones.version_tarifas, migración 17). Si algún día cambian las
 * tarifas: se agrega una tabla NUEVA con otra versión, se vuelve la vigente y las anteriores se quedan aquí
 * para siempre (una escuela Fundadora dentro de sus 24 meses sigue cotizando con la de su activación). Nunca
 * se edita ni se borra una tabla ya publicada.
 */
export const TARIFAS_VIGENTES: TablaTarifas = { version: '2026-12-05', tramos: TRAMOS }
export const TARIFAS: CatalogoTarifas = {
  vigente: TARIFAS_VIGENTES,
  porVersion: { [TARIFAS_VIGENTES.version]: TARIFAS_VIGENTES },
}

/** Tabla de una versión guardada; si la versión no está en el catálogo (no debería pasar), la vigente. */
export const tablaTarifas = (version: string | null | undefined, catalogo: CatalogoTarifas = TARIFAS): TablaTarifas =>
  (version ? catalogo.porVersion[version] : undefined) ?? catalogo.vigente

/** Tramo que le toca al alumno número n (el último tramo es abierto, así que siempre hay uno). */
function tramoDe(n: number, tramos: readonly Tramo[]): Tramo {
  const t = tramos.find((x) => n <= x.hasta) ?? tramos.at(-1)
  if (!t) throw new Error('La tabla de tarifas no tiene tramos.')
  return t
}

/** Bandas de referencia para la venta. NO son precios fijos: el precio siempre sale del escalonado. */
export type Banda = 'esencial' | 'profesional' | 'institucional'
export const BANDAS: { id: Banda; nombre: string; desde: number; hasta: number; recomendada?: true }[] = [
  { id: 'esencial', nombre: 'Esencial', desde: 1, hasta: 50 },
  { id: 'profesional', nombre: 'Profesional', desde: 51, hasta: 300, recomendada: true },
  { id: 'institucional', nombre: 'Institucional', desde: 301, hasta: Number.POSITIVE_INFINITY },
]
/** Banda de referencia para N alumnos; la última es abierta (más de 300 = Institucional). */
export const bandaDe = (alumnos: number): Banda => BANDAS.find((b) => alumnos <= b.hasta)?.id ?? 'institucional'

/** Anual anticipado: 12 meses de servicio por 10 mensualidades (2 meses de descuento). */
export const MESES_COBRADOS_ANUAL = 10
/** Piloto Fundador: 50 % el primer año (solo escuelas que EDUGRID marca como fundadoras). */
export const DESCUENTO_FUNDADOR = 0.5
/** Meses que el precio de una escuela fundadora queda congelado desde su activación. */
export const MESES_CONGELADO_FUNDADOR = 24
export const LIMITE_ALUMNOS = 100_000

const alumnosValidos = (alumnos: number) => Math.max(1, Math.min(LIMITE_ALUMNOS, Math.floor(alumnos) || 1))
const pesos = (centavos: number) => centavos / 100
const r2 = (n: number) => Math.round(n * 100) / 100

/** Precio mensual en centavos (con IVA) para N alumnos: suma marginal por tramo. Exacto, sin redondeos. */
export function centavosMensuales(alumnos: number, tramos: readonly Tramo[] = TRAMOS): number {
  const n = alumnosValidos(alumnos)
  let total = 0
  for (const t of tramos) {
    if (n < t.desde) break
    total += (Math.min(n, t.hasta) - t.desde + 1) * t.tarifaCentavos
  }
  return total
}

/** Tarifa (con IVA) que paga el alumno número N: lo que sube el total al pasar de N−1 a N alumnos. */
const tarifaDelAlumno = (n: number, tramos: readonly Tramo[] = TRAMOS): number => pesos(tramoDe(alumnosValidos(n), tramos).tarifaCentavos)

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

export function calcularPrecio(alumnos: number, tarifas: TablaTarifas = TARIFAS_VIGENTES): Precio {
  const n = alumnosValidos(alumnos)
  const c = centavosMensuales(n, tarifas.tramos)
  return {
    alumnos: n,
    precioMensual: pesos(c),
    precioAnual: pesos(c * MESES_COBRADOS_ANUAL),
    porAlumno: r2(c / n / 100),
    siguienteAlumno: tarifaDelAlumno(n + 1, tarifas.tramos),
    banda: bandaDe(n),
  }
}

/** Compatibilidad con el Mensaje 40: precio mensual (con IVA) y la banda de referencia. */
export function precioMensual(alumnos: number): { precio: number; tramo: Banda } {
  const p = calcularPrecio(alumnos)
  return { precio: p.precioMensual, tramo: p.banda }
}

/**
 * Desglose de un total que YA incluye IVA. Regla canónica (Mensaje 45), en centavos enteros:
 *   IVA      = redondeo(total × 16 / 116)   (al centavo más cercano)
 *   subtotal = total − IVA
 * Así subtotal más IVA da siempre el total, el total que se cobra no cambia y el IVA mostrado es exactamente el
 * 16/116 del total redondeado al centavo. Con montos en centavos enteros, total × 16/116 nunca cae justo en
 * medio centavo (16·c ≡ 58 mod 116 no tiene solución), así que el redondeo nunca es ambiguo.
 */
export function desglosarIva(total: number): { subtotal: number; iva: number; total: number } {
  const totalC = Math.round(total * 100)
  const ivaC = Math.round((totalC * PUNTOS_IVA) / (100 + PUNTOS_IVA))
  return { subtotal: pesos(totalC - ivaC), iva: pesos(ivaC), total: pesos(totalC) }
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
  /** Total sin IVA (total − IVA). */
  subtotal: number
  /** IVA contenido en el total: redondeo(total × 16/116). */
  iva: number
  /** Lo que se cobra, con IVA incluido. */
  total: number
  fundadora: boolean
  /** Versión de la tabla de tarifas con que se cotizó (se guarda en el pago). */
  versionTarifas: string
}

export function cotizar(alumnos: number, plan: PlanPago, fundadora = false, tarifas: TablaTarifas = TARIFAS_VIGENTES): Cotizacion {
  const n = alumnosValidos(alumnos)
  const mensualC = centavosMensuales(n, tarifas.tramos)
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
    versionTarifas: tarifas.version,
  }
}

/**
 * Qué tabla de tarifas le toca a una escuela hoy (Mensaje 45). Escuela Fundadora dentro de los 24 meses
 * desde su activación (primer pago): la versión guardada en ese pago (precio congelado). Fuera de ese plazo,
 * sin activación o sin Fundador: la vigente.
 */
export function tarifasParaEscuela(
  o: { fundadora: boolean; activacion: Date | null; versionActivacion: string | null; ahora: Date },
  catalogo: CatalogoTarifas = TARIFAS,
): TablaTarifas {
  if (!o.fundadora || !o.activacion || !o.versionActivacion) return catalogo.vigente
  if (o.ahora.getTime() >= sumarMeses(o.activacion, MESES_CONGELADO_FUNDADOR).getTime()) return catalogo.vigente
  return tablaTarifas(o.versionActivacion, catalogo)
}

/** Cómo cambió el precio entre el conteo contratado y el conteo real de hoy (Configuración → Suscripción). */
export function crecimiento(antes: number, ahora: number, tarifas: TablaTarifas = TARIFAS_VIGENTES): { alumnosNuevos: number; porAlumnoAntes: number; porAlumnoAhora: number; bajo: boolean } {
  const a = calcularPrecio(antes, tarifas)
  const b = calcularPrecio(ahora, tarifas)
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
