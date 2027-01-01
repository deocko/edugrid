// Mensaje 111: color de las tarjetas (Configuración → Marca → «Colores de tarjetas»). La escuela puede elegir cualquiera de
// los colores de las diez familias del Mensaje 110, y además rosa y turquesa. Se guarda el color (`meta.appearance.cards`),
// aparte de la paleta: cambiar una cosa no toca la otra. El color elegido va tal cual en todas las tarjetas de la app y
// el texto encima es blanco u oscuro, el que llegue a 4.5:1 (lo revisa prueba-mensaje-111).
import type { Appearance, Branding } from '../data/types'
import { superficiesDe } from './menuColor'
import { mix } from './color'
import { PALETAS, tenueClaro, tonoSolido } from './paletas'
import { varsUrgente } from './rubros'

export interface FamiliaTarjetas {
  id: string
  nombre: string
  colores: readonly (readonly [nombre: string, hex: string])[]
}

export const FAMILIAS_TARJETAS: readonly FamiliaTarjetas[] = [
  ...PALETAS.map(({ id, nombre, colores }) => ({ id, nombre, colores })),
  { id: 'rosa', nombre: 'Rosa y turquesa', colores: [['Rosa', '#c93a82'], ['Frambuesa', '#951c5d'], ['Rosa pastel', '#f7bfd8'], ['Turquesa', '#0b7a89'], ['Petróleo', '#0a6470'], ['Aqua', '#9adfe6']] },
]

export interface ColorTarjeta {
  hex: `#${string}`
  nombre: string
  familia: string
}

const COLORES = new Map<string, ColorTarjeta>(FAMILIAS_TARJETAS.flatMap((f) => f.colores.map(([nombre, hex]) => [hex, { hex: hex as `#${string}`, nombre, familia: f.nombre }])))

/** El color fijo elegido, o undefined con «Color de cada sección» y «Sin color». */
export const colorDeTarjeta = (cards: string) => COLORES.get(cards)

/** Los diez círculos de antes se guardaban por nombre: cada uno sigue en su color, o en el más parecido de la paleta. */
const ANTERIORES: Record<string, `#${string}`> = {
  azul: '#1b3596',
  rojo: '#8f1526',
  verde: '#14603a',
  naranja: '#8f3a0c',
  morado: '#4e2a94',
  turquesa: '#0a6470',
  rosa: '#951c5d',
  ambar: '#8a6100',
  indigo: '#1b3596',
  gris: '#444f5c',
}

/** Lo guardado, solo si es una opción que existe. */
export function colorTarjetaGuardado(v: unknown): Appearance['cards'] | undefined {
  if (typeof v !== 'string') return undefined
  if (v === 'seccion' || v === 'blanco') return v
  return colorDeTarjeta(v.toLowerCase())?.hex ?? (Object.hasOwn(ANTERIORES, v) ? ANTERIORES[v] : undefined)
}

/** Tonos de la tarjeta con el color elegido, sobre los fondos de la marca en uso. */
export function tonoDeTarjetas(look: Pick<Appearance, 'cards'>, b: Branding) {
  const color = colorDeTarjeta(look.cards)
  if (!color) return null
  const { hex } = color
  const claro = superficiesDe(b, 'claro')
  // El segundo tono de los íconos es el mismo color, más claro o más oscuro.
  const t = tonoSolido(hex, claro, superficiesDe(b, 'oscuro'), (sobreOscuro) => (sobreOscuro ? mix(hex, '#ffffff', 0.58) : mix(hex, claro.titulo, 0.5)))
  return { ...t, tenueClaro: tenueClaro(hex) }
}

/** Hoja de estilos del color fijo: todos los rubros pasan a ese color. Va después de la de la marca. Vacía sin color fijo. */
export function tarjetasCss(look: Pick<Appearance, 'cards'>, b: Branding): string {
  const t = tonoDeTarjetas(look, b)
  if (!t) return ''
  return `:root,[class*='rubro-']{--r:${t.solido};--r-on:${t.texto};--r-ink:${t.tinta};--r-ac:${t.acento};--r-forma:${t.forma};--r-borde:${t.borde};${varsUrgente(t)}--r-tenue:color-mix(in srgb, var(--r-forma) 20%, var(--r))}
[class*='rubro-']{--s-bg:${t.tenueClaro}}
.dark,.dark [class*='rubro-']{--r:${t.oscuro}}
.dark [class*='rubro-']{--s-bg:${t.tenueOscuro}}`
}
