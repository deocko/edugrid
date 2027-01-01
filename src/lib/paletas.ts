// Mensaje 110: paletas de color preestablecidas (Configuración → Marca). Cada una son seis colores: el que le da nombre y
// cinco que combinan con él. De esos seis sale todo lo demás (fondos, textos, botones, menús, tarjetas), en claro y oscuro,
// y cada par de texto y fondo llega al menos a 4.5:1 (lo revisa prueba-mensaje-110).
//
// No se guarda nada nuevo: elegir una paleta guarda su color base y su acento como los de la marca de la escuela
// (`meta.branding`), y la paleta está en uso mientras esos dos colores sigan siendo suyos (Mensaje 112: como principal, cualquiera de los seis). Así la reconocen también el
// acceso con la dirección de la escuela y los PDF. Si la escuela cambia uno de los dos, vuelve a mandar su color propio.
import { contrast, luminancia, mix } from './color.js'
import type { Rubro, TonoRubro } from './rubros.js'

/** Lugar de cada color en la paleta. */
const BASE = 0
const PROFUNDO = 1
const MEDIO = 2
const APOYO = 3
const CLARO = 4
const ACENTO = 5

export interface Paleta {
  id: string
  nombre: string
  /** El color que le da nombre y sus cinco compatibles. */
  colores: readonly (readonly [nombre: string, hex: string])[]
  /** Fondo de los menús oscuros y de las franjas. */
  menu: number
  /** Lo que resalta sobre ese fondo: cápsula de la opción activa, contadores y foco. */
  resalte: number
  /** Botones en modo claro y en modo oscuro (ahí se aclara si se pierde contra la tarjeta). */
  boton: number
  botonOscuro: number
  /** Enlaces y controles en modo claro. */
  enlace: number
  /** De dónde sale el tinte de los fondos claros. */
  tinte: number
  /** Mensaje 112: cuál de los seis va al frente (botones y tarjeta de inicio). Sin él, el que le da nombre. */
  principal?: number
}

const normal = { menu: PROFUNDO, resalte: ACENTO, boton: BASE, botonOscuro: BASE, enlace: BASE, tinte: BASE }

export const PALETAS: readonly Paleta[] = [
  { id: 'amarillo', nombre: 'Amarillo', colores: [['Amarillo sol', '#f5c518'], ['Café tostado', '#4a3410'], ['Ocre', '#8a6100'], ['Terracota', '#a8501c'], ['Vainilla', '#fbe7a1'], ['Miel', '#f2a33a']], ...normal, resalte: BASE, enlace: MEDIO },
  { id: 'rojo', nombre: 'Rojo', colores: [['Rojo escolar', '#c81e2c'], ['Vino', '#5c0f1b'], ['Carmín', '#8f1526'], ['Terracota', '#b04a2a'], ['Rosa claro', '#f6b8b5'], ['Durazno', '#ffb27a']], ...normal },
  { id: 'verde', nombre: 'Verde', colores: [['Verde bandera', '#1b7f4b'], ['Bosque', '#0e3b26'], ['Pino', '#14603a'], ['Olivo', '#5f6f1e'], ['Menta', '#a8ddbf'], ['Lima', '#c2dc4a']], ...normal },
  { id: 'azul', nombre: 'Azul', colores: [['Azul rey', '#2546c7'], ['Medianoche', '#131f5c'], ['Cobalto', '#1b3596'], ['Acero', '#3f6591'], ['Cielo', '#a9c8f5'], ['Azul brillante', '#5cb8ff']], ...normal },
  { id: 'morado', nombre: 'Morado', colores: [['Morado', '#6f3fc4'], ['Uva', '#2c1657'], ['Violeta', '#4e2a94'], ['Ciruela', '#8a3a8f'], ['Lavanda', '#cdb9f2'], ['Orquídea', '#e79be0']], ...normal },
  { id: 'cafe', nombre: 'Café', colores: [['Café', '#7a4b2a'], ['Espresso', '#33200f'], ['Chocolate', '#5a3419'], ['Canela', '#a35a2a'], ['Crema', '#e9d3b4'], ['Caramelo', '#e5a85b']], ...normal },
  { id: 'gris', nombre: 'Gris', colores: [['Gris', '#5f6b7a'], ['Grafito', '#262d36'], ['Pizarra', '#444f5c'], ['Acero', '#4e6e84'], ['Niebla', '#c7ced6'], ['Hielo', '#a7d3e8']], ...normal },
  { id: 'negro', nombre: 'Negro', colores: [['Negro', '#141414'], ['Carbón', '#2a2a2d'], ['Grafito', '#47474c'], ['Humo', '#66666c'], ['Plata', '#cfd0d4'], ['Dorado', '#e2b64b']], ...normal, menu: BASE, botonOscuro: ACENTO, tinte: CLARO },
  { id: 'blanco', nombre: 'Blanco', colores: [['Blanco', '#ffffff'], ['Tinta', '#23303f'], ['Acero', '#4c5d70'], ['Azul niebla', '#557592'], ['Perla', '#e4e9ef'], ['Plata', '#b8c6d4']], ...normal, resalte: BASE, boton: MEDIO, enlace: MEDIO, tinte: CLARO },
  { id: 'naranja', nombre: 'Naranja', colores: [['Naranja', '#f07a1f'], ['Nogal', '#4a1f0a'], ['Óxido', '#8f3a0c'], ['Mandarina', '#bf420e'], ['Durazno', '#ffd0a6'], ['Ámbar', '#ffb938']], ...normal, enlace: MEDIO },
]

/** Mensaje 112: la misma paleta con otro de sus seis colores al frente. Menús, fondos y enlaces no cambian. */
const conPrincipal = (p: Paleta, i: number): Paleta => (i === BASE ? p : { ...p, principal: i, boton: i, botonOscuro: i })

/**
 * La paleta que corresponde a una marca, o null si usa la de EDUGRID o colores propios. El acento dice cuál es (no se repite
 * entre familias) y el principal, qué color va al frente.
 */
export function paletaDe(b: { primary: string; accent: string }): Paleta | null {
  const p = PALETAS.find((x) => x.colores[ACENTO]![1] === b.accent.toLowerCase())
  const i = p ? p.colores.findIndex(([, hex]) => hex === b.primary.toLowerCase()) : -1
  return p && i >= 0 ? conPrincipal(p, i) : null
}

/** Lo que se guarda en la marca de la escuela al elegir una paleta, con uno de sus colores al frente. */
export const coloresDeMarca = (p: Paleta, principal = BASE) => ({ primary: p.colores[principal]![1], accent: p.colores[ACENTO]![1] })

const BLANCO = '#ffffff'
const NEGRO = '#000000'

/** El mismo tono con la luminancia pedida, mezclado con blanco o con negro. */
function conLuz(color: string, luz: number) {
  const hacia = luminancia(color) > luz ? NEGRO : BLANCO
  let [a, b] = [0, 1]
  for (let i = 0; i < 24; i++) {
    const t = (a + b) / 2
    if (luminancia(mix(color, hacia, t)) > luz === (hacia === NEGRO)) a = t
    else b = t
  }
  return mix(color, hacia, b)
}

/** Avanza hacia blanco o negro, lo menos posible, hasta separarse `min`:1 de todos los fondos. */
function legible(color: string, fondos: string[], hacia: string, min = 4.5) {
  let c = color
  for (let i = 1; i <= 50 && fondos.some((f) => contrast(c, f) < min); i++) c = mix(color, hacia, i * 0.02)
  return c
}

export interface TonosPaleta {
  fondo: string
  superficie: string
  superficie2: string
  linea: string
  titulo: string
  tinta: string
  apoyo: string
  boton: string
  botonHover: string
  sobreBoton: string
  enlace: string
  /** Controles y barras sin texto encima: 3:1 contra la tarjeta, sin acercarse al blanco de la perilla. */
  trazo: string
  infoFondo: string
  foco: string
  control: string
  /** Franjas y piezas del color de la marca que llevan texto blanco encima. */
  nav: string
  resalte: string
  /** Acento de texto de las páginas de acceso: 7:1. */
  acentoPublico: string
}

/** Luminancias de los fondos de EDUGRID: con las mismas, los colores de estado se leen igual con cualquier paleta. */
const LUZ = {
  claro: { fondo: 0.885, superficie: 0.962, superficie2: 0.85, linea: 0.74, infoFondo: 0.86 },
  oscuro: { fondo: 0.0066, superficie: 0.0122, superficie2: 0.0205, linea: 0.034, infoFondo: 0.026 },
}

/** Tope del fondo de las etiquetas de rubro en oscuro: con los colores claros, el 30 % deja sin contraste al texto. */
const LUZ_TENUE = 0.045

const hechos = new Map<string, TonosPaleta>()

export function tonosPaleta(p: Paleta, tema: 'claro' | 'oscuro'): TonosPaleta {
  const clave = `${p.id} ${p.principal ?? BASE} ${tema}`
  const ya = hechos.get(clave)
  if (ya) return ya
  const c = (i: number) => p.colores[i]![1]
  const luz = LUZ[tema]
  const esClaro = tema === 'claro'
  const nav = c(p.menu)
  // Los fondos llevan solo un aire del color: bajan de saturación con gris.
  const tinte = esClaro ? c(p.tinte) : mix(nav, '#808080', 0.35)
  const de = (l: number) => conLuz(tinte, l)
  const [fondo, superficie, superficie2, linea, infoFondo] = [luz.fondo, luz.superficie, luz.superficie2, luz.linea, luz.infoFondo].map(de) as [string, string, string, string, string]
  const texto = mix(c(PROFUNDO), '#808080', 0.3)
  const oscura = conLuz(texto, 0.0122)
  const fondos = [fondo, superficie, superficie2, infoFondo]
  const boton = esClaro ? c(p.boton) : legible(c(p.botonOscuro), [superficie], BLANCO, 3)
  const sobreBoton = contrast(BLANCO, boton) >= 4.5 ? BLANCO : oscura
  // En oscuro los enlaces también van sobre las etiquetas de color de las materias (20 %) y de los rubros (30 %).
  const enlace = esClaro
    ? legible(c(p.enlace), [...fondos, conLuz(tinte, 0.83)], NEGRO)
    : legible(mix(c(p.enlace), BLANCO, 0.35), [...fondos, mix(superficie, '#e8bd45', 0.2), conLuz(tinte, LUZ_TENUE)], BLANCO)
  const resalte = legible(c(p.resalte), [nav], BLANCO)
  const t: TonosPaleta = {
    fondo,
    superficie,
    superficie2,
    linea,
    titulo: esClaro ? oscura : BLANCO,
    tinta: conLuz(texto, esClaro ? 0.031 : 0.8),
    apoyo: esClaro ? legible(conLuz(texto, 0.1), fondos, NEGRO, 5) : conLuz(texto, 0.47),
    boton,
    botonHover: sobreBoton === BLANCO ? mix(boton, NEGRO, 0.15) : mix(boton, BLANCO, 0.2),
    sobreBoton,
    enlace,
    trazo: esClaro ? enlace : legible(c(p.enlace), [superficie, superficie2], BLANCO, 3.1),
    infoFondo,
    foco: esClaro ? enlace : legible(c(p.resalte), fondos, BLANCO),
    control: esClaro ? legible(conLuz(texto, 0.24), fondos, NEGRO, 3.1) : legible(conLuz(texto, 0.2), fondos, BLANCO, 3.1),
    nav,
    resalte,
    acentoPublico: esClaro ? legible(c(p.enlace), [fondo, superficie], NEGRO, 7) : legible(c(p.resalte), [fondo, superficie, nav], BLANCO, 7),
  }
  hechos.set(clave, t)
  return t
}

type Superficies = Pick<TonosPaleta, 'fondo' | 'superficie' | 'titulo'>

/** Una tarjeta de un color sólido cualquiera, con todo lo que va encima, sobre los fondos de la escuela en cada tema. */
export function tonoSolido(solido: string, claro: Superficies, oscuro: Superficies, acentoDe: (sobreOscuro: boolean) => string): TonoRubro & { borde: string; tenueOscuro: string } {
  const texto = contrast(BLANCO, solido) >= 4.5 ? BLANCO : claro.titulo
  // En oscuro la tarjeta se tiene que separar del fondo, sin que el texto pierda contraste.
  const enOscuro = legible(solido, [oscuro.fondo], BLANCO, 1.7)
  const forma = [solido, enOscuro].every((f) => contrast(texto, mix(f, texto, 0.2)) >= 4.5) ? texto : texto === BLANCO ? oscuro.fondo : BLANCO
  // Una tarjeta casi del color del fondo (blanco, perla, vainilla) lleva una línea que la delimita.
  const borde = contrast(solido, claro.fondo) < 1.35 ? mix(solido, texto, 0.22) : 'transparent'
  const tenue = mix(oscuro.superficie, enOscuro, 0.3)
  const tenueOscuro = luminancia(tenue) > LUZ_TENUE ? conLuz(tenue, LUZ_TENUE) : tenue
  return { solido, oscuro: enOscuro, texto, tinta: contrast(solido, claro.superficie) >= 4.5 ? solido : claro.titulo, acento: acentoDe(texto === BLANCO), forma, borde, tenueOscuro }
}

/** Fondo tenue de las etiquetas en claro: el 10 % del color sobre blanco, sin bajar de la luz en que se leen los enlaces. */
export function tenueClaro(solido: string): string {
  const c = mix(solido, BLANCO, 0.9)
  return luminancia(c) < 0.86 ? conLuz(c, 0.86) : c
}

/** Tarjetas por rubro: los seis colores tal cual y dos mezclas de ellos. El que va al frente cambia de lugar con el base. */
export function rubrosDePaleta(p: Paleta): Record<Rubro, TonoRubro> {
  const c = (i: number) => p.colores[i]![1]
  const frente = p.principal ?? BASE
  const lugar = (i: number) => c(i === BASE ? frente : i === frente ? BASE : i)
  const [claro, oscuro] = [tonosPaleta(p, 'claro'), tonosPaleta(p, 'oscuro')]
  const t = (solido: string) => tonoSolido(solido, claro, oscuro, (sobreOscuro) => (sobreOscuro ? c(p.resalte === BASE ? BASE : ACENTO) : c(MEDIO)))
  return {
    inicio: t(lugar(BASE)),
    personas: t(lugar(MEDIO)),
    academico: t(lugar(APOYO)),
    agenda: t(lugar(CLARO)),
    comunicacion: t(lugar(ACENTO)),
    pagos: t(lugar(PROFUNDO)),
    acceso: t(mix(c(APOYO), c(PROFUNDO), 0.4)),
    sistema: t(mix(mix(c(MEDIO), '#808080', 0.35), c(PROFUNDO), 0.2)),
  }
}

/** Variables de la paleta en un tema: las mismas que declara index.css, más las que ahí solo tienen un valor por omisión. */
export function varsPaleta(p: Paleta, tema: 'claro' | 'oscuro'): Record<`--${string}`, string> {
  const t = tonosPaleta(p, tema)
  return {
    '--c-bg': t.fondo,
    '--c-surface': t.superficie,
    '--c-surface-2': t.superficie2,
    '--c-ink': t.tinta,
    '--c-heading': t.titulo,
    '--c-muted': t.apoyo,
    '--c-line': t.linea,
    '--c-primary': t.boton,
    '--c-primary-hover': t.botonHover,
    '--c-on-primary': t.sobreBoton,
    '--c-nav-active': t.sobreBoton,
    '--c-trazo': t.trazo,
    '--c-link': t.enlace,
    '--c-info': t.enlace,
    '--c-info-bg': t.infoFondo,
    '--c-focus': t.foco,
    '--c-control': t.control,
    '--c-nav': tema === 'claro' ? t.nav : mix(t.nav, NEGRO, 0.25),
    '--c-nav-ink': mix(t.nav, BLANCO, 0.88),
    '--c-accent': t.resalte,
    '--c-brand-navy': t.nav,
    '--c-brand-accent': t.resalte,
    '--c-acento-publico': t.acentoPublico,
    '--c-tinta-clara': tonosPaleta(p, 'claro').titulo,
    '--c-sombra-icono': p.colores[MEDIO]![1],
  }
}
