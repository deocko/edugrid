// Mensaje 95: color del menú lateral (y del menú deslizable del celular). Lo elige la escuela en Marca:
//   contraste — sólido opuesto al tema: marino en modo claro, claro en modo oscuro (predeterminado);
//   tema      — el del Mensaje 90: claro en modo claro, oscuro en modo oscuro, con el tono de la escuela;
//   propio    — un color de la escuela, igual en los dos temas; el texto se ajusta solo para que se lea.
// Mensaje 97: el menú de abajo del celular tiene las mismas opciones, guardadas aparte (`menuAbajo`), y sus propios tonos.
import { LOGO_CYAN, LOGO_NAVY } from '../brand/logoPaths'
import type { Appearance, Branding } from '../data/types'
import { brandTokens, contrast, ensureContrast, isDefaultBranding, isHex, mix, navOscuro } from './branding'

export type TemaMenu = 'claro' | 'oscuro'

export const MENU_MARINO = '#101d32'
export const MENU_CLARO = '#f9fbfd'

export interface TonosMenu {
  fondo: string
  tinta: string
  /** Nombre de la escuela, títulos y opción bajo el cursor. */
  fuerte: string
  hover: string
  linea: string
  /** Borde de botones: 3:1 contra el fondo. */
  control: string
  /** Punto de pendientes. */
  aviso: string
  foco: string
  /** Contorno de la opción activa cuando el color principal casi no se separa del fondo. */
  contorno: string
  /** Tinta del logotipo de EDUGRID: la de color o la invertida, sin tonos nuevos. */
  logo: string
  /** Placa detrás del logotipo de la escuela y del de EDUGRID. */
  placa: string
  placaEdugrid: string
  esquema: 'light' | 'dark'
}

const BLANCO = '#ffffff'
const NADA = 'transparent'

/** El color que aplica con la opción «Color propio»: el elegido o, si no hay, el principal de la escuela. */
export function colorPropio(elegido: string | undefined, b: Branding): string {
  const c = elegido && isHex(elegido) ? elegido : isHex(b.primary) ? b.primary : MENU_MARINO
  return c.toLowerCase()
}

/** Avanza de `fondo` hacia `tinta` hasta separarse `min`:1 del fondo. */
function borde(fondo: string, tinta: string, min = 3) {
  let c = fondo
  for (let i = 1; i <= 20 && contrast(c, fondo) < min; i++) c = mix(fondo, tinta, i * 0.05)
  return c
}

function claro(primario: string): TonosMenu {
  return {
    fondo: MENU_CLARO,
    tinta: '#243247',
    fuerte: MENU_MARINO,
    hover: '#e2f0f3',
    linea: '#d5e3e7',
    control: '#7b8798',
    aviso: primario,
    foco: primario,
    contorno: NADA,
    logo: LOGO_NAVY,
    placa: NADA,
    placaEdugrid: NADA,
    esquema: 'light',
  }
}

function oscuro(fondo: string, tinta: string, marca: { primary: string; linkDark: string }, acento: string): TonosMenu {
  return {
    fondo,
    tinta,
    fuerte: BLANCO,
    hover: mix(fondo, BLANCO, 0.1),
    linea: mix(fondo, BLANCO, 0.1),
    control: borde(fondo, BLANCO),
    aviso: ensureContrast(acento, fondo, 3),
    foco: ensureContrast(acento, fondo, 3),
    contorno: contrast(marca.primary, fondo) < 3 ? marca.linkDark : NADA,
    logo: BLANCO,
    placa: BLANCO,
    placaEdugrid: NADA,
    esquema: 'dark',
  }
}

function propio(fondo: string, primario: string): TonosMenu {
  // El blanco o, si no llega a 4.5:1, el marino; en tonos medios, negro: uno de los dos extremos siempre alcanza.
  const tinta = [BLANCO, MENU_MARINO].find((c) => contrast(c, fondo) >= 4.5) ?? '#000000'
  const clara = tinta === BLANCO
  // Bajo el cursor el fondo se aleja de la tinta (el texto gana contraste); en los extremos no hay a dónde y se acerca.
  const lejos = mix(fondo, clara ? '#000000' : BLANCO, 0.25)
  const hover = contrast(lejos, fondo) >= 1.12 ? lejos : mix(fondo, tinta, clara ? 0.12 : 0.07)
  // El turquesa del logotipo necesita al menos el contraste que tiene sobre blanco; si no, va sobre su placa clara.
  const conPlaca = contrast(LOGO_CYAN, fondo) < 2.4
  return {
    fondo,
    tinta: contrast(tinta, hover) >= 4.5 ? tinta : clara ? BLANCO : '#000000',
    fuerte: clara ? BLANCO : tinta,
    hover,
    linea: mix(fondo, tinta, 0.2),
    control: borde(fondo, tinta),
    aviso: tinta,
    foco: tinta,
    contorno: contrast(primario, fondo) < 3 ? tinta : NADA,
    logo: clara && !conPlaca ? BLANCO : LOGO_NAVY,
    placa: BLANCO,
    placaEdugrid: conPlaca ? BLANCO : NADA,
    esquema: clara ? 'dark' : 'light',
  }
}

export function tonosMenu(look: Appearance, tema: TemaMenu, b: Branding): TonosMenu {
  const t = brandTokens(b)
  if (look.menuLateral === 'propio') return propio(colorPropio(look.menuColor, b), t.primary)
  if ((look.menuLateral === 'tema') === (tema === 'claro')) return claro(t.primary)
  if (look.menuLateral === 'tema') return oscuro(isDefaultBranding(b) ? '#0d1829' : navOscuro(t.nav), '#dbe3ee', t, t.accentOnNav)
  return oscuro(MENU_MARINO, '#e6ecf4', t, t.accentOnNav)
}

/** Tonos del menú de abajo del celular (Mensaje 97). */
export interface TonosBarra {
  fondo: string
  /** Íconos y nombres. */
  tinta: string
  /** Opción bajo el cursor. */
  fuerte: string
  /** Mensaje 103: cápsula que encierra la opción activa; al menos 3:1 contra la barra. */
  capsula: string
  /** Ícono y nombre sobre la cápsula: 4.5:1. */
  activo: string
  linea: string
  foco: string
}

/**
 * Mensaje 103: la cápsula de la opción activa y lo que va encima. Sobre barra clara, marina con texto claro; sobre barra
 * oscura, el acento de la escuela (cian de fábrica) con texto marino o, si no llega a 4.5:1 contra la barra o contra su
 * texto, la clara del manual. Alcanza con cualquier color: si la barra lleva tinta blanca, el blanco ya da 4.5:1 sobre
 * ella; si no, es tan clara que el marino se separa más de 3:1.
 */
function capsulaEn(fondo: string, barraOscura: boolean, acento: string): Pick<TonosBarra, 'capsula' | 'activo'> {
  if (!barraOscura) return { capsula: MENU_MARINO, activo: MENU_CLARO }
  const sirve = contrast(acento, fondo) >= 4.5 && contrast(acento, MENU_MARINO) >= 4.5
  return { capsula: sirve ? acento : MENU_CLARO, activo: MENU_MARINO }
}

export function tonosBarra(look: Appearance, tema: TemaMenu, b: Branding): TonosBarra {
  const t = brandTokens(b)
  if (look.menuAbajo === 'propio') {
    const m = propio(colorPropio(look.menuAbajoColor, b), t.primary)
    return { fondo: m.fondo, tinta: m.tinta, fuerte: m.fuerte, ...capsulaEn(m.fondo, m.esquema === 'dark', t.accentOnNav), linea: m.linea, foco: m.foco }
  }
  // Solo hay dos sólidos, los del manual: el marino y el claro. «Contraste» y «Según el tema» los reparten al revés.
  const esClara = (look.menuAbajo === 'tema') === (tema === 'claro')
  const m = esClara ? claro(t.primary) : oscuro(MENU_MARINO, '#e6ecf4', t, t.accentOnNav)
  return { fondo: m.fondo, tinta: m.tinta, fuerte: m.fuerte, ...capsulaEn(m.fondo, !esClara, ensureContrast(t.accentOnNav, MENU_MARINO, 4.5)), linea: m.linea, foco: m.foco }
}

export const varsBarra = (m: TonosBarra): Record<`--c-barra${string}`, string> => ({
  '--c-barra': m.fondo,
  '--c-barra-ink': m.tinta,
  '--c-barra-strong': m.fuerte,
  '--c-barra-capsula': m.capsula,
  '--c-barra-activo': m.activo,
  '--c-barra-line': m.linea,
  '--c-barra-foco': m.foco,
})

/** Los tonos como variables CSS: las usa todo el menú (`bg-menu`, `text-menu-ink`…). */
export const varsMenu = (m: TonosMenu): Record<`--c-menu${string}`, string> => ({
  '--c-menu': m.fondo,
  '--c-menu-ink': m.tinta,
  '--c-menu-strong': m.fuerte,
  '--c-menu-hover': m.hover,
  '--c-menu-line': m.linea,
  '--c-menu-control': m.control,
  '--c-menu-aviso': m.aviso,
  '--c-menu-foco': m.foco,
  '--c-menu-contorno': m.contorno,
  '--c-menu-logo': m.logo,
  '--c-menu-placa': m.placa,
  '--c-menu-placa-edugrid': m.placaEdugrid,
  '--c-menu-esquema': m.esquema,
})

/** Los dos temas van juntos en la hoja: al cambiar de tema solo cambia la clase de <html> y no hay parpadeo. */
export function menuCss(look: Appearance, b: Branding) {
  const bloque = (tema: TemaMenu) => Object.entries({ ...varsMenu(tonosMenu(look, tema, b)), ...varsBarra(tonosBarra(look, tema, b)) }).map(([k, v]) => `${k}:${v}`).join(';')
  return `:root{${bloque('claro')}}\n.dark{${bloque('oscuro')}}`
}
