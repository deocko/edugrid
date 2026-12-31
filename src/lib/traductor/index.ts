// Mensaje 117 — inglés en toda la app. Las pantallas siguen escritas en español; con el idioma en inglés, el runtime de
// JSX (jsx-runtime.ts) pasa cada texto y cada nombre accesible por aquí antes de dibujarlo. En español no hace nada: ni
// descarga el diccionario ni revisa textos. Lo que se guarda (bitácora, conceptos, avisos) siempre queda en español.
import { useSyncExternalStore } from 'react'
import type { Database } from '../../data/types'
import { creaTraductor, type Traduce } from '../ingles/traduce'
import { textosDeLaEscuela } from './escuela'

let traduce: Traduce | null = null
let colores: Record<string, string> = {}
let frases: Record<string, string> = {}
let base: Database | null = null
let escrito: { de: Database | null; textos: ReadonlySet<string> } = { de: null, textos: new Set() }
let enIngles = false
let pidiendo: Promise<void> | null = null
/** Los datos de la escuela abierta: lo que ella escribió no se traduce nunca (ver textosDeLaEscuela). Se revisan solo en inglés. */
export const fijarEscuela = (db: Database | null) => {
  base = db
}
const escribioLaEscuela = (s: string) => {
  if (escrito.de !== base) escrito = { de: base, textos: base ? textosDeLaEscuela(base) : new Set() }
  return escrito.textos.has(s)
}

const oyentes = new Set<() => void>()
const avisa = () => {
  // El lector de pantalla y el traductor del navegador necesitan saber en qué idioma está la página.
  if (typeof document !== 'undefined') document.documentElement.lang = enIngles && traduce ? 'en' : 'es-MX'
  oyentes.forEach((f) => f())
}

/** El traductor en uso, o null en español (o mientras llega el diccionario). */
export const traductorActivo = (): Traduce | null => (enIngles ? traduce : null)

/** Lo llama src/lib/idioma.ts al abrir y al cambiar de idioma. Si la descarga falla, la app sigue en español y se reintenta al volver a elegir. */
export function fijarIngles(si: boolean): Promise<void> {
  if (enIngles !== si) {
    enIngles = si
    avisa()
  }
  if (!si || traduce) return Promise.resolve()
  pidiendo ??= Promise.all([import('../ingles/diccionario.json'), import('../ingles/colores.json')])
    .then(([d, c]) => {
      colores = c.default
      frases = d.default
      traduce = creaTraductor(d.default, escribioLaEscuela, c.default)
      avisa()
    })
    .catch(() => undefined)
    .finally(() => (pidiendo = null))
  return pidiendo
}

/** Avisa a `f` cuando cambia el idioma o llega el diccionario. */
export const alCambiarTraductor = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
/** Vuelve a dibujar a quien lo usa cuando cambia el idioma o llega el diccionario. */
export const useTraductor = (): Traduce | null => useSyncExternalStore(alCambiarTraductor, traductorActivo, () => null)

/** Un texto de la interfaz en el idioma activo (para lo que no pasa por JSX: título de la pestaña, búsquedas). */
export const tr = (texto: string): string => traductorActivo()?.(texto) ?? texto

/** Nombre de un color. Va aparte porque «Rosa», «Violeta» o «Blanco» también son nombres y apellidos. */
export const trColor = (nombre: string): string => (traductorActivo() ? (colores[nombre] ?? nombre) : nombre)

/** Una frase con sus valores ya listos: trCon('{0}, de {1}', …). Para valores que el traductor no reconoce por sí solo. */
export const trCon = (frase: string, ...valores: string[]): string =>
  (traductorActivo() ? (frases[frase] ?? frase) : frase).replace(/\{(\d+)\}/g, (_, n: string) => valores[Number(n)] ?? '')

/** Idioma para fechas sueltas (día o mes abreviado: «mar» es martes y marzo). Las fechas completas las traduce el diccionario. */
export const localeVista = () => (traductorActivo() ? 'en-US' : 'es-MX')
