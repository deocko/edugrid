import type { Appearance, Meta } from '../data/types'
import { rubroDe } from '../layout/headerArt'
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

/**
 * Clase de color de las tarjetas en una ruta. Mensaje 108: el rubro de la sección siempre da el color sólido; si la escuela
 * eligió un color fijo, manda en las tarjetas de contenido, y con «Sin color» quedan blancas.
 */
export function claseTarjetas(a: Appearance, pathname: string): string {
  if (a.cards === 'seccion') return rubroDe(pathname)
  return a.cards === 'blanco' ? `${rubroDe(pathname)} tarjetas-blancas` : `subj-${a.cards}`
}

/**
 * Mensaje 110: lo que queda de las opciones de color al elegir una paleta. Los menús conservan su opción y las tarjetas «Sin color» también, pero los colores elegidos a mano para la marca anterior
 * se quitan: así nada se queda con el color de antes. Después se pueden volver a elegir y mandan sobre la paleta.
 */
export function sinColoresFijos(look: Appearance): Appearance {
  const { menuColor: _lateral, menuAbajoColor: _abajo, ...resto } = look
  void _lateral
  void _abajo
  return { ...resto, cards: look.cards === 'blanco' ? 'blanco' : 'seccion' }
}
