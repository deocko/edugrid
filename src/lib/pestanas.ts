// Mensaje 118: tarjetas como pestañas encimadas. Aquí van las reglas de la pila (cuántas pilas, qué tarjeta va al frente);
// el dibujo está en components/Pila.tsx y los estilos, en components/Pila.css.
import { useStore } from '../state/context'
import { appearanceOf } from './appearance'

/** ¿La escuela tiene encendidas las «Tarjetas como pestañas»? (Configuración → Marca). */
export function usePestanas(): boolean {
  const { db } = useStore()
  return !!db && appearanceOf(db.meta).pestanas
}

/** Con más pestañas encimadas, la tarjeta del frente quedaría fuera de la pantalla de un celular. */
export const MAXIMO_POR_PILA = 6

/**
 * Cuántas tarjetas lleva cada pila, en el orden de siempre. En pantallas anchas hay una pila por columna; una lista larga
 * se reparte en varias pilas y siempre en renglones completos. Ninguna pila se queda con una sola tarjeta si hay más.
 */
export function repartir(total: number, columnas: number): number[] {
  if (total <= 0) return []
  const minimo = Math.ceil(total / MAXIMO_POR_PILA)
  const cols = Math.max(1, Math.min(columnas, Math.floor(total / 2)))
  const pilas = Math.min(Math.ceil(Math.max(minimo, cols) / cols) * cols, Math.max(1, Math.floor(total / 2)))
  return Array.from({ length: pilas }, (_, i) => Math.floor(total / pilas) + (i < total % pilas ? 1 : 0))
}

/** Lo último que se trajo al frente va primero. Sin elección, al frente está la primera tarjeta de la pila. */
export const alFrente = (ids: readonly string[], recientes: readonly string[]): string | undefined => recientes.find((id) => ids.includes(id)) ?? ids[0]

/** Tarjeta al frente de cada pantalla, por persona. Solo en memoria de esta pestaña, como lo demás que se recuerda al volver. */
const recordadas = new Map<string, string[]>()
export const recientesDe = (clave: string): string[] => recordadas.get(clave) ?? []
export const recordarFrente = (clave: string, recientes: string[]) => {
  recordadas.set(clave, recientes.slice(0, 60))
}

/** Columnas de cada pantalla: al volver se dibuja igual desde el principio, y el foco puede regresar a su tarjeta. */
export const columnasDe = new Map<string, number>()
