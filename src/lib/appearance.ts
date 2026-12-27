import type { Appearance, Meta, SubjectColor } from '../data/types'
import { artFor } from '../layout/headerArt'
import { isHex } from './branding'

export const DEFAULT_APPEARANCE: Appearance = { cards: 'seccion', menuLateral: 'contraste' }

const MENUS: Appearance['menuLateral'][] = ['contraste', 'tema', 'propio']

/**
 * Mensaje 87: la barra de abajo es fija por tema; un color guardado antes para ella (`menu`) se ignora.
 * Mensaje 95: `menuLateral` y `menuColor` son del menú lateral; sin elección, o con un valor que no existe, «Contraste».
 */
export function appearanceOf(meta: Meta): Appearance {
  const a = meta.appearance
  return {
    cards: a?.cards ?? DEFAULT_APPEARANCE.cards,
    menuLateral: MENUS.find((m) => m === a?.menuLateral) ?? DEFAULT_APPEARANCE.menuLateral,
    ...(typeof a?.menuColor === 'string' && isHex(a.menuColor) ? { menuColor: a.menuColor } : {}),
  }
}

/** Color de las tarjetas en una ruta (null = blanco). */
export function cardColorFor(a: Appearance, pathname: string): SubjectColor | null {
  if (a.cards === 'blanco') return null
  return a.cards === 'seccion' ? artFor(pathname).color : a.cards
}
