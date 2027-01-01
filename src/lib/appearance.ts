import type { Appearance, Meta } from '../data/types'
import { rubroDe } from '../layout/headerArt'
import { isHex } from './branding'
import { colorTarjetaGuardado } from './tarjetas'

export const DEFAULT_APPEARANCE: Appearance = { cards: 'seccion', menuLateral: 'contraste', menuAbajo: 'contraste', vistaTarjetas: 'encimadas' }

const MENUS: Appearance['menuLateral'][] = ['contraste', 'tema', 'propio']
export const VISTAS_TARJETAS: Appearance['vistaTarjetas'][] = ['normales', 'encimadas', 'deslizables', 'mixta']

/**
 * Mensaje 95: `menuLateral` y `menuColor` son del menú lateral; sin elección, o con un valor que no existe, «Contraste».
 * Mensaje 97: `menuAbajo` y `menuAbajoColor`, lo mismo para el menú de abajo. El color que se guardaba antes del
 * Mensaje 87 (`menu`) se sigue ignorando.
 * Mensaje 120: quien no ha elegido vista conserva lo del Mensaje 118: `pestanas` apagadas son «Normales»; si no, «Encimadas».
 */
export function appearanceOf(meta: Meta): Appearance {
  const a = meta.appearance
  return {
    cards: colorTarjetaGuardado(a?.cards) ?? DEFAULT_APPEARANCE.cards,
    menuLateral: MENUS.find((m) => m === a?.menuLateral) ?? DEFAULT_APPEARANCE.menuLateral,
    ...(typeof a?.menuColor === 'string' && isHex(a.menuColor) ? { menuColor: a.menuColor } : {}),
    menuAbajo: MENUS.find((m) => m === a?.menuAbajo) ?? DEFAULT_APPEARANCE.menuAbajo,
    ...(typeof a?.menuAbajoColor === 'string' && isHex(a.menuAbajoColor) ? { menuAbajoColor: a.menuAbajoColor } : {}),
    vistaTarjetas: VISTAS_TARJETAS.find((v) => v === a?.vistaTarjetas) ?? (a?.pestanas === false ? 'normales' : DEFAULT_APPEARANCE.vistaTarjetas),
  }
}

/**
 * Clase de color de las tarjetas en una ruta. Mensaje 108: el rubro de la sección siempre da el color sólido; si la escuela
 * eligió un color fijo, `tarjetasCss` pone ese color en todos los rubros (Mensaje 111), y con «Sin color» quedan blancas.
 */
export function claseTarjetas(a: Appearance, pathname: string): string {
  return a.cards === 'blanco' ? `${rubroDe(pathname)} tarjetas-blancas` : rubroDe(pathname)
}

/**
 * Mensaje 110: lo que queda de las opciones de color al elegir una paleta. Los menús conservan su opción, pero sus colores
 * elegidos a mano para la marca anterior se quitan; después se pueden volver a elegir y mandan sobre la paleta.
 * Mensaje 111: lo elegido en «Colores de tarjetas» se conserva siempre: es aparte de la paleta.
 */
export function sinColoresDeMenu(look: Appearance): Appearance {
  const { menuColor: _lateral, menuAbajoColor: _abajo, ...resto } = look
  void _lateral
  void _abajo
  return resto
}
