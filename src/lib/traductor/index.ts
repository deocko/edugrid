// Mensaje 117 — inglés en toda la app. Las pantallas siguen escritas en español; con el idioma en inglés, el runtime de
// JSX (jsx-runtime.ts) pasa cada texto y cada nombre accesible por aquí antes de dibujarlo. En español no hace nada: ni
// descarga el diccionario ni revisa textos. Lo que se guarda (bitácora, conceptos, avisos) siempre queda en español.
import { useSyncExternalStore } from 'react'
import type { Database } from '../../data/types'
import { giroDe, palabrasDelGiro, type Giro } from '../giro'
import { creaTraductor, type Traduce } from '../ingles/traduce'
import type { creaVocabulario, Vocabulario } from '../vocabulario'
import { textosDeLaEscuela } from './escuela'

let traduce: Traduce | null = null
let colores: Record<string, string> = {}
let frases: Record<string, string> = {}
let base: Database | null = null
let escrito: { de: Database | null; textos: ReadonlySet<string> } = { de: null, textos: new Set() }
let enIngles = false
let pidiendo: Promise<void> | null = null

// Mensaje 125 — el giro de la escuela cambia el vocabulario (grupo → equipo, docente → entrenador) por el mismo camino, después
// del idioma. El vocabulario se descarga solo si la escuela no es escolar; en una escolar todo sigue exactamente como antes.
let crea: typeof creaVocabulario | null = null
let palabras: { de: Database | null; voc: Vocabulario | null } = { de: null, voc: null }
const vocabulario = (): Vocabulario | null => {
  if (!crea || !base) return null
  // Se rehace con los datos nuevos: lo que la escuela acaba de escribir también se respeta.
  if (palabras.de !== base) palabras = { de: base, voc: crea(giroDe(base.meta), [...propiosDelGiro(giroDe(base.meta)), ...textosDeLaEscuela(base), ...nombresPropios(base)], !GRADO_ESCOLAR.test(base.grades.map((g) => g.name).join('|'))) }
  return palabras.voc
}
/** Mensaje 126: lo que la institución escribió de su propio giro. */
const propiosDelGiro = (g: Giro) => [g.nombre ?? '', ...(g.propias ?? [])]
/** Mensaje 126: nombres del catálogo de giros («Talleres», «Grupos multiedad»): no pasan por las palabras del giro puesto. */
let delCatalogo: ReadonlySet<string> = new Set()
export const fijarCatalogo = (textos: readonly string[]) => {
  delCatalogo = new Set(textos)
}
/** Mensaje 126: cómo se diría un texto con otro giro, para verlo antes de guardar. Necesita `prepararGiro` con ese giro. */
export const enPalabrasDe = (g: Giro, texto: string): string => {
  const voc = crea?.(g)
  const t = aIngles()
  return t ? (voc?.en(t(texto), texto) ?? t(texto)) : (voc?.es(texto) ?? texto)
}
/** Los nombres que la escuela puso a sus grados, grupos y materias no cambian aunque digan «Taller» o «Grupo». */
const nombresPropios = (db: Database) =>
  [db.grades, db.groups, db.subjects, db.rooms ?? [], db.concepts, db.carreras ?? [], db.courses ?? []].flatMap((t) => (t as object[]).map((f) => String((f as { name?: string }).name ?? (f as { nombre?: string }).nombre ?? '')))
const GRADO_ESCOLAR = /maternal|k[ií]nder|primaria|secundaria|preparatoria|semestre/i
/** Lo público (portada, precios, registro, acceso) y el contrato hablan de EDUGRID, no de la escuela abierta. */
const PUBLICA = /^#?\/?($|\?|(iniciar-sesion|precios|cotizador|preguntas-frecuentes|quienes-somos|modulo\/(?!campus)[\w-]+|registro-escuela|contratar|terminos|aviso-privacidad|acuerdo-tratamiento-datos|licencia-uso|accesibilidad|invitacion|restablecer|plataforma)(?![\w-]))/
const conGiro = () => !!vocabulario() && !(typeof location !== 'undefined' && PUBLICA.test(location.hash))

/** Descarga el vocabulario si estos datos lo necesitan. Se espera antes de mostrarlos para que nada cambie de nombre a la vista. */
export function prepararGiro(db: { meta: { giro?: unknown } } | null): Promise<void> | null {
  if (crea || palabrasDelGiro(giroDe(db?.meta)) === 'escolar') return null
  return import('../vocabulario').then((m) => void (crea = m.creaVocabulario)).catch(() => undefined)
}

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

const aIngles = (): Traduce | null => (enIngles ? traduce : null)
const enGiro: Traduce = (texto) => (delCatalogo.has(texto) ? texto : (vocabulario()?.es(texto) ?? texto))
const enGiroEIngles: Traduce = (texto, piezas) => {
  const t = traduce ? traduce(texto, piezas) : texto
  return delCatalogo.has(texto) ? t : (vocabulario()?.en(t, texto) ?? t)
}
/** El traductor en uso (idioma, giro o los dos), o null si los textos se ven como están escritos. */
export const traductorActivo = (): Traduce | null => (conGiro() ? (aIngles() ? enGiroEIngles : enGiro) : aIngles())
/** Un texto en español con las palabras del giro: para los PDF, que siempre van en español. */
export const enPalabrasDelGiro = (texto: string): string => vocabulario()?.es(texto) ?? texto
/** Avisa que cambió el giro de la escuela abierta: se vuelve a dibujar todo. */
export const avisaGiro = () => avisa()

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
export const trColor = (nombre: string): string => (aIngles() ? (colores[nombre] ?? nombre) : nombre)

/** Una frase con sus valores ya listos: trCon('{0}, de {1}', …). Para valores que el traductor no reconoce por sí solo. */
export const trCon = (frase: string, ...valores: string[]): string =>
  (aIngles() ? (frases[frase] ?? frase) : frase).replace(/\{(\d+)\}/g, (_, n: string) => valores[Number(n)] ?? '')

/** Idioma para fechas sueltas (día o mes abreviado: «mar» es martes y marzo). Las fechas completas las traduce el diccionario. */
export const localeVista = () => (aIngles() ? 'en-US' : 'es-MX')
