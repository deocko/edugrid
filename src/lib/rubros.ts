// Mensaje 108: sistema de color de las tarjetas. Cada familia de secciones (rubro) tiene un color sólido de la paleta del
// manual, el mismo en todos los perfiles. Los tonos de EDUGRID están también en index.css (`.rubro-*`); con la marca de
// una escuela se derivan de sus colores (brandCss) y el texto encima siempre llega a 4.5:1.
import { contrast, ensureContrast, mix } from './color.js'

export type Rubro = 'inicio' | 'personas' | 'academico' | 'agenda' | 'comunicacion' | 'pagos' | 'acceso' | 'sistema'

export interface TonoRubro {
  /** Fondo sólido de la tarjeta, en claro y en oscuro. */
  solido: string
  oscuro: string
  /** Texto e íconos encima del sólido. */
  texto: string
  /** El color del rubro como ícono sobre un contenedor claro. */
  tinta: string
  /** Segundo tono del ícono cuando va directo sobre el sólido. */
  acento: string
  /** Formas decorativas del fondo (al 16 %): nunca acercan el sólido al color del texto si eso lo baja de 4.5:1. */
  forma: string
  /** Mensaje 110: línea de las tarjetas casi del color del fondo (solo con una paleta, que además pone
   * el fondo de las etiquetas dentro de la tarjeta, `--r-tenue`, del lado que no le quita contraste al texto). */
  borde?: string
  /** Fondo tenue de sus etiquetas en modo oscuro; sin él, el 30 % del sólido (index.css). */
  tenueOscuro?: string
}

const MARINO = '#101d32'
const CLARO = '#f9fbfd'
const FONDO_OSCURO = '#0a1322'

/** Texto blanco o marino, el que más contraste dé; si ninguno llega a 4.5:1, se ajusta el sólido. */
function tono(solido: string, nav: string, primario: string, acento: string): TonoRubro {
  const blanco = contrast('#ffffff', solido) >= 4.5
  const s = blanco || contrast(nav, solido) >= 4.5 ? solido : ensureContrast(solido, '#ffffff', 4.6)
  const texto = contrast('#ffffff', s) >= 4.5 ? '#ffffff' : nav
  // En oscuro el sólido se tiene que separar del fondo: primero hacia el color principal y luego hacia el blanco.
  let oscuro = s
  for (let i = 1; i <= 10 && contrast(oscuro, FONDO_OSCURO) < 1.7; i++) oscuro = mix(mix(s, primario, Math.min(0.4, i * 0.1)), '#ffffff', Math.max(0, i - 3) * 0.05)
  const forma = [s, oscuro].every((f) => contrast(texto, mix(f, texto, 0.2)) >= 4.5) ? texto : texto === '#ffffff' ? FONDO_OSCURO : '#ffffff'
  return { solido: s, oscuro, texto, tinta: contrast(s, CLARO) >= 4.5 ? s : nav, acento: texto === '#ffffff' ? acento : '#ffffff', forma }
}

/** Los ocho rubros a partir del color principal, el acento y el marino (o el tono oscuro de la escuela). */
export function tonosDeRubros(primario = '#1769d2', acento = '#35c5d9', nav = MARINO): Record<Rubro, TonoRubro> {
  const t = (c: string) => tono(c, nav, primario, acento)
  return {
    inicio: t(primario),
    personas: t(mix(primario, nav, 0.4)),
    academico: t(mix(acento, nav, 0.62)),
    agenda: t(mix(primario, '#ffffff', 0.52)),
    comunicacion: t(acento),
    pagos: t(nav),
    acceso: t(mix(acento, nav, 0.44)),
    sistema: t(mix(mix(nav, primario, 0.35), '#ffffff', 0.25)),
  }
}

/**
 * Mensaje 121: cuerpo del ícono de lo urgente (adeudos, pendientes) sobre cada sólido: el color del texto teñido con el de
 * su estado, tanto como se pueda sin bajar de 4.5:1 en ninguno de los dos temas.
 */
export function varsUrgente(t: Pick<TonoRubro, 'solido' | 'oscuro' | 'texto'>, temas = [t.solido, t.oscuro]): string {
  const tenido = (estado: string, tope: number) => {
    let p = tope
    while (p > 0 && temas.some((f) => contrast(mix(t.texto, estado, p), f) < 4.5)) p = Math.max(0, Math.round((p - 0.02) * 100) / 100)
    return mix(t.texto, estado, p)
  }
  return `--r-peligro: ${tenido('#d92d20', 0.32)}; --r-aviso: ${tenido('#f5a524', 0.45)};`
}

/** Reglas `.rubro-*`. Las de EDUGRID en index.css son exactamente estas (lo revisa prueba-mensaje-108). */
export function cssRubros(tonos: Record<Rubro, TonoRubro>): string {
  return Object.entries(tonos)
    .map(([r, t]) => {
      const de = r === 'inicio' ? [':root', '.dark'] : []
      const cuerpo = `--r-on: ${t.texto}; --r-ink: ${t.tinta}; --r-ac: ${t.acento}; --r-forma: ${t.forma}; ${varsUrgente(t)}${t.borde ? ` --r-borde: ${t.borde}; --r-tenue: color-mix(in srgb, var(--r-forma) 20%, var(--r));` : ''}`
      return `${[...de.slice(0, 1), `.rubro-${r}`].join(', ')} { --r: ${t.solido}; ${cuerpo} }${t.oscuro === t.solido && !t.tenueOscuro ? '' : `\n${[...de.slice(1), `.dark .rubro-${r}`].join(', ')} { --r: ${t.oscuro};${t.tenueOscuro ? ` --s-bg: ${t.tenueOscuro};` : ''} }`}`
    })
    .join('\n')
}

/** Color de cada hija o hijo, el mismo en el inicio de la familia y en Pagos. */
const DE_HIJOS: Rubro[] = ['personas', 'academico', 'agenda', 'acceso', 'comunicacion']
export const rubroDeHijo = (indice: number) => `rubro-${DE_HIJOS[indice % DE_HIJOS.length]}`
