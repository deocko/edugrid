import type { Appearance, Meta, SubjectColor } from '../data/types'
import { artFor } from '../layout/headerArt'
import { isHex } from './branding'

export const DEFAULT_APPEARANCE: Appearance = { cards: 'seccion', menuLateral: 'contraste', menuAbajo: 'contraste' }

const MENUS: Appearance['menuLateral'][] = ['contraste', 'tema', 'propio']

/**
 * Mensaje 95: `menuLateral` y `menuColor` son del menú lateral; sin elección, o con un valor que no existe, «Contraste».
 * Mensaje 97: `menuAbajo` y `menuAbajoColor`, lo mismo para el menú de abajo. El color que se guardaba antes del
 * Mensaje 87 (`menu`) se sigue ignorando.
 */
export function appearanceOf(meta: Meta): Appearance {
  const a = meta.appearance
  return {
    cards: a?.cards ?? DEFAULT_APPEARANCE.cards,
    menuLateral: MENUS.find((m) => m === a?.menuLateral) ?? DEFAULT_APPEARANCE.menuLateral,
    ...(typeof a?.menuColor === 'string' && isHex(a.menuColor) ? { menuColor: a.menuColor } : {}),
    menuAbajo: MENUS.find((m) => m === a?.menuAbajo) ?? DEFAULT_APPEARANCE.menuAbajo,
    ...(typeof a?.menuAbajoColor === 'string' && isHex(a.menuAbajoColor) ? { menuAbajoColor: a.menuAbajoColor } : {}),
  }
}

/** Color de las tarjetas en una ruta (null = blanco). */
export function cardColorFor(a: Appearance, pathname: string): SubjectColor | null {
  if (a.cards === 'blanco') return null
  return a.cards === 'seccion' ? artFor(pathname).color : a.cards
}
