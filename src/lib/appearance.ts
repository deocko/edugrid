import type { Appearance, Meta, SubjectColor } from '../data/types'
import { artFor } from '../layout/headerArt'

export const DEFAULT_APPEARANCE: Appearance = { cards: 'seccion' }

/** Mensaje 87: solo las tarjetas. Un color de menú guardado antes por la escuela (`menu`) se ignora: la barra es fija por tema. */
export const appearanceOf = (meta: Meta): Appearance => ({ cards: meta.appearance?.cards ?? DEFAULT_APPEARANCE.cards })

/** Color de las tarjetas en una ruta (null = blanco). */
export function cardColorFor(a: Appearance, pathname: string): SubjectColor | null {
  if (a.cards === 'blanco') return null
  return a.cards === 'seccion' ? artFor(pathname).color : a.cards
}
