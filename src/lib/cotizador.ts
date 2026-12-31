// Cotizador público (Mensaje 61). NO calcula precios propios: todo sale de las funciones que ya cobran
// (src/lib/planes.ts `cotizar` y src/lib/productos.ts `cotizarProducto`), con la tabla vigente. Así el número
// que ve una visita en el sitio es exactamente el que después cobra el servidor.
//
//   Gestión escolar ........ escalera proporcional (1–50 $19.90 · 51–150 $14 · 151–300 $10 · 301–500 $7 ·
//                             501–900 $5 · 901+ $3.50); anual = 10 mensualidades por 12 meses.
//   Campus virtual ......... $3.50 por alumno al mes; anual = 12 meses, sin el descuento de 10 × 12.
//   Piloto Fundador ........ 50 % el primer año, solo sobre la gestión escolar (promoción de lanzamiento).
// Todos los montos ya incluyen IVA.

import { LIMITE_ALUMNOS } from './planes.js'
import { cotizarProducto, type Producto } from './productos.js'

/** Orden en que el cotizador muestra los escenarios. */
export const ESCENARIOS: Producto[] = ['base', 'ambos', 'campus']

export interface Cifras {
  /** Precio mensual, IVA incluido. */
  mensual: number
  /** Precio del plan anual (12 meses de servicio), IVA incluido. */
  anual: number
  /** Costo promedio por alumno al mes, IVA incluido. */
  porAlumno: number
}

export interface CotizacionPublica {
  alumnos: number
  escenario: Producto
  lista: Cifras
  /** Piloto Fundador (50 % el primer año en la gestión). null en «solo campus», donde no aplica. */
  fundador: { mensual: number; anual: number } | null
}

/** Alumnos que acepta el cotizador: entero de 1 a 100 000 (lo mismo que acepta la cotización real). */
export function alumnosDelCotizador(valor: string | number): number | null {
  const n = typeof valor === 'number' ? valor : Number(String(valor).replace(/[\s,]/g, ''))
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > LIMITE_ALUMNOS) return null
  return n
}

export function cotizacionPublica(alumnos: number, escenario: Producto): CotizacionPublica {
  const mensual = cotizarProducto(alumnos, 'mensual', escenario)
  const anual = cotizarProducto(alumnos, 'anual', escenario)
  const conFundador = escenario !== 'campus'
  return {
    alumnos: mensual.alumnos,
    escenario,
    lista: { mensual: mensual.total, anual: anual.total, porAlumno: mensual.porAlumno },
    fundador: conFundador ? { mensual: cotizarProducto(alumnos, 'mensual', escenario, true).total, anual: cotizarProducto(alumnos, 'anual', escenario, true).total } : null,
  }
}
