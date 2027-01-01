// Mensaje 121: en un grupo de tarjetas ninguna repite color. Aquí se decide qué color lleva cada una; lo aplican Pila.tsx
// (pestañas y cuadrículas) y las tarjetas de ui.tsx. La cuenta depende solo del orden de la pantalla y de los colores de la
// escuela: no de cuál está al frente, del tema ni del ancho, así que una tarjeta conserva su color.
import { createContext, useContext } from 'react'
import type { Appearance, Branding } from '../data/types'
import { rubrosDeMarca } from './branding'
import { contrast, distancia, mix } from './color'
import { superficiesDe } from './menuColor'
import { tenueClaro, tonoSolido } from './paletas'
import { varsUrgente, type Rubro, type TonoRubro } from './rubros'
import { colorDeTarjeta } from './tarjetas'

const RUBROS: readonly Rubro[] = ['inicio', 'personas', 'academico', 'agenda', 'comunicacion', 'pagos', 'acceso', 'sistema']

/**
 * En cualquier tramo de este tamaño no se repite ningún color. Alcanza para una pila (`MAXIMO_POR_PILA`), un carrusel
 * (`MAXIMO_POR_TIRA`) y un renglón de cualquier ancho con el de abajo.
 */
export const SIN_REPETIR = RUBROS.length
/** Distancia (OKLab) desde la que dos tarjetas juntas se distinguen a simple vista. */
const SE_DISTINGUE = 0.06

const memoria = new Map<string, unknown>()
function recordar<T>(clave: string, hacer: () => T): T {
  if (!memoria.has(clave)) memoria.set(clave, hacer())
  return memoria.get(clave) as T
}
const claveDe = (b: Branding) => `${b.primary} ${b.accent}`

type Distancia = (a: number, b: number) => number
/** Qué tanto se separan dos colores en el tema en que más se parecen. */
const separacion = (t: readonly Pick<TonoRubro, 'solido' | 'oscuro'>[]): Distancia => {
  const tabla = t.map((a) => t.map((b) => Math.min(distancia(a.solido, b.solido), distancia(a.oscuro, b.oscuro))))
  return (a, b) => tabla[a]![b]!
}

/** Lo que se separa cada tarjeta de las dos que le siguen (la de al lado y la de abajo en dos columnas): manda la más justa. */
const justeza = (orden: readonly number[], d: Distancia) => {
  let peor = Infinity
  for (let i = 1; i < orden.length; i++) {
    peor = Math.min(peor, d(orden[i]!, orden[i - 1]!))
    if (i > 1) peor = Math.min(peor, d(orden[i]!, orden[i - 2]!) * 2)
  }
  return peor
}

/**
 * Un color por tarjeta. Cada una conserva el de su sección si nadie antes lo lleva; la que lo repetiría toma uno libre, el que
 * más se separa de sus vecinas. Con más tarjetas que colores, después de la octava se siguen usando en el mismo orden.
 */
export function repartirRubros(preferidos: readonly Rubro[], b: Branding): Rubro[] {
  return recordar(`${claveDe(b)} ${preferidos.join()}`, () => {
    const tonos = rubrosDeMarca(b)
    const d = separacion(RUBROS.map((r) => tonos[r]))
    const suyos = preferidos.map((r) => RUBROS.indexOf(r))
    const orden = sinRepetir(suyos.slice(0, SIN_REPETIR), d, suyos.length > SIN_REPETIR)
    return suyos.map((_, i) => RUBROS[orden[i % SIN_REPETIR]!]!)
  })
}

/** Hasta ocho tarjetas, todas distintas. `sigue`: después de la última se vuelve a empezar. */
function sinRepetir(suyos: readonly number[], d: Distancia, sigue: boolean): number[] {
  // Cede su color la que lo repetiría y también la que no se distinguiría de la anterior (en algunas paletas dos se parecen).
  const fijos: (number | undefined)[] = []
  for (const [i, c] of suyos.entries()) {
    const previo = fijos[i - 1]
    fijos.push(fijos.includes(c) || (previo !== undefined && d(c, previo) < SE_DISTINGUE) ? undefined : c)
  }
  const justo = (o: number[]) => justeza(sigue ? [...o, ...o.slice(0, 2)] : o, d)
  const orden = acomodar(fijos, d, justo)
  if (justo(orden) >= SE_DISTINGUE) return orden
  // Ni así se distinguen las de junto: solo la primera conserva el suyo y las demás se acomodan de nuevo.
  const otro = acomodar(fijos.map((c, i) => (i ? undefined : c)), d, justo)
  return justo(otro) > justo(orden) ? otro : orden
}

/** El mejor acomodo de los colores libres entre los fijos. Se prueban todos (a lo más 7!) y el resultado se recuerda. */
function acomodar(fijos: readonly (number | undefined)[], d: Distancia, justo: (orden: number[]) => number): number[] {
  let mejor: number[] = []
  let marca = -1
  const probar = (orden: number[], quedan: readonly number[]) => {
    if (orden.length === fijos.length) {
      // Primero, que se distingan las de junto; luego, que las que cambian no se parezcan a ninguna otra del grupo.
      let parecido = 1
      for (const [i, c] of orden.entries()) if (fijos[i] === undefined) for (const x of orden) if (x !== c) parecido = Math.min(parecido, d(c, x))
      const puntos = Math.min(justo(orden), 0.12) + parecido / 2
      if (puntos > marca) [mejor, marca] = [orden, puntos]
      return
    }
    const fijo = fijos[orden.length]
    if (fijo !== undefined) probar([...orden, fijo], quedan)
    else for (const c of quedan) probar([...orden, c], quedan.filter((x) => x !== c))
  }
  probar([], RUBROS.map((_, i) => i).filter((c) => !fijos.includes(c)))
  return mejor
}

export interface TonoGrupo extends TonoRubro {
  /** Texto e íconos en oscuro, si no son los mismos que en claro. */
  textoOscuro: string
  formaOscura: string
  tenueClaro: string
}

/**
 * Con un solo color para todas (uno fijo o «Sin color»), ese color y otros siete tonos suyos, más claros u oscuros. El
 * primero es el elegido, tal cual; van acomodados para que los de junto sean los que más se distinguen. null si cada
 * tarjeta va en el color de su sección.
 */
export function tonosDeGrupo(look: Pick<Appearance, 'cards'>, b: Branding): TonoGrupo[] | null {
  if (look.cards === 'seccion') return null
  return recordar(`${claveDe(b)} ${look.cards}`, () => {
    const color = colorDeTarjeta(look.cards)
    const tonos = color ? derivados(color.hex, b) : neutros(b)
    const d = separacion(tonos)
    let mejor = tonos.map((_, i) => i)
    let marca = -1
    const probar = (orden: number[]) => {
      if (orden.length === tonos.length) {
        // Después del último se vuelve a empezar: también ahí tienen que distinguirse.
        const j = justeza([...orden, orden[0]!, orden[1]!], d)
        if (j > marca) [mejor, marca] = [orden, j]
        return
      }
      for (let c = 1; c < tonos.length; c++) if (!orden.includes(c)) probar([...orden, c])
    }
    probar([0])
    return mejor.map((i) => tonos[i]!)
  })
}

function derivados(hex: string, b: Branding): TonoGrupo[] {
  const [claro, oscuro] = [superficiesDe(b, 'claro'), superficiesDe(b, 'oscuro')]
  const hacer = (c: string): TonoGrupo => {
    const t = tonoSolido(c, claro, oscuro, (sobreOscuro) => (sobreOscuro ? mix(c, '#ffffff', 0.58) : mix(c, claro.titulo, 0.5)))
    return { ...t, textoOscuro: t.texto, formaOscura: t.forma, tenueClaro: tenueClaro(c) }
  }
  const seLee = (t: TonoGrupo) => [t.solido, t.oscuro].every((f) => contrast(t.texto, f) >= 4.5 && contrast(t.texto, mix(f, t.forma, 0.2)) >= 4.5)
  const base = hacer(hex)
  const pasos = Array.from({ length: 45 }, (_, i) => (i + 1) * 0.02)
  const candidatos = pasos.flatMap((p) => [mix(hex, '#ffffff', p), mix(hex, '#000000', p)]).map(hacer).filter(seLee)
  candidatos.sort((x, y) => distancia(x.solido, hex) - distancia(y.solido, hex))
  // Los más cercanos al elegido que se distingan entre sí; si no salen ocho, se pide un poco menos de distancia.
  for (let minimo = SE_DISTINGUE; ; minimo -= 0.005) {
    const tonos = [base]
    for (const t of candidatos) if (tonos.length < SIN_REPETIR && tonos.every((x) => distancia(x.solido, t.solido) >= minimo && distancia(x.oscuro, t.oscuro) >= minimo)) tonos.push(t)
    if (tonos.length === SIN_REPETIR || minimo <= 0.01) return tonos
  }
}

/** «Sin color»: blanco (o la superficie, en oscuro) y siete grises suaves de la escuela. */
function neutros(b: Branding): TonoGrupo[] {
  const [claro, oscuro] = [superficiesDe(b, 'claro'), superficiesDe(b, 'oscuro')]
  const { inicio } = rubrosDeMarca(b)
  return Array.from({ length: SIN_REPETIR }, (_, i) => {
    const solido = mix('#ffffff', claro.titulo, i * 0.05)
    return {
      solido,
      oscuro: mix(oscuro.superficie, '#ffffff', i * 0.055),
      texto: claro.titulo,
      textoOscuro: '#ffffff',
      tinta: inicio.tinta,
      acento: inicio.acento,
      forma: claro.titulo,
      formaOscura: '#ffffff',
      borde: mix(solido, claro.titulo, 0.14),
      tenueClaro: '#ffffff',
    }
  })
}

/** Hoja de estilos de esos tonos (`rubro-tono-1`…). Va después de la del color fijo. Vacía con el color de cada sección. */
export function tonosCss(look: Pick<Appearance, 'cards'>, b: Branding): string {
  const tonos = tonosDeGrupo(look, b)
  if (!tonos) return ''
  const neutro = look.cards === 'blanco'
  const { inicio } = rubrosDeMarca(b)
  const reglas = tonos.map((t, i) => {
    const c = `.rubro-tono-${i + 1}`
    // Con «Sin color», el color de la escuela sigue en los íconos y en lo que va dentro del panel.
    const s = neutro ? `;--s:${inicio.solido};--s-ink:${inicio.tinta};--s-card:#ffffff` : ''
    const sOscuro = neutro ? '--s-card:var(--c-surface)' : ''
    return `${c}{ --r:${t.solido};--r-on:${t.texto};--r-ink:${t.tinta};--r-ac:${t.acento};--r-forma:${t.forma};--r-borde:${t.borde ?? 'transparent'};--r-tenue:color-mix(in srgb, var(--r-forma) 20%, var(--r));${varsUrgente(t, neutro ? [t.solido] : undefined)}--s-bg:${t.tenueClaro}${s}}
.dark ${c}{ --r:${t.oscuro};--r-on:${t.textoOscuro};--r-forma:${t.formaOscura};${varsUrgente({ ...t, texto: t.textoOscuro }, neutro ? [t.oscuro] : undefined)}${t.tenueOscuro ? `--s-bg:${t.tenueOscuro};` : ''}${sOscuro}}`
  })
  if (neutro) {
    const dentro = `:is([class*='rubro-tono-']) > .panel`
    reglas.push(`${dentro}{ --r:${inicio.solido};--r-on:${inicio.texto};--r-ac:${inicio.acento};--r-forma:${inicio.forma}}\n.dark ${dentro}{ --r:${inicio.oscuro};--r-on:${inicio.texto};--r-forma:${inicio.forma}}`)
  }
  return reglas.join('\n')
}

/** Lo que hace falta saber de cada tarjeta para darle color. */
export interface TarjetaDeGrupo {
  id: string
  /** Clase del color de su sección (`rubro-…`). */
  color: string
  /** Lleva el color de su sección también con «Sin color» (accesos, hijas e hijos). */
  solida: boolean
}

/** Clase de color de cada tarjeta de un grupo, por su `id`. */
export function coloresDeGrupo(tarjetas: readonly TarjetaDeGrupo[], look: Pick<Appearance, 'cards'>, b: Branding): ReadonlyMap<string, string> {
  const rubros = repartirRubros(tarjetas.map((t) => t.color.replace('rubro-', '') as Rubro), b)
  return new Map(
    tarjetas.map((t, i) => {
      const porSeccion = look.cards === 'seccion' || (look.cards === 'blanco' && t.solida)
      return [t.id, porSeccion ? `rubro-${rubros[i]}` : `rubro-tono-${(i % SIN_REPETIR) + 1}`]
    }),
  )
}

export const ColoresGrupo = createContext<ReadonlyMap<string, string> | null>(null)
/** El color de la `Pieza` que envuelve a una tarjeta: manda sobre el que la tarjeta elegiría sola. */
export const ColorPieza = createContext<string | undefined>(undefined)

/** El color que le tocó a una tarjeta en su grupo, o undefined si está suelta. */
export function useColorGrupo(id: string): string | undefined {
  const pieza = useContext(ColorPieza)
  const grupo = useContext(ColoresGrupo)
  return pieza ?? grupo?.get(id)
}
