// Mensaje 125 — giro de la escuela: a qué se dedica. Cambia el vocabulario y los módulos que se ven, nunca los datos.
// Vive en la configuración de la escuela (meta.giro). Sin giro guardado la escuela es Escolar y nada cambia.

export const GIROS = ['escolar', 'deporte', 'idiomas', 'talleres'] as const
export type TipoGiro = (typeof GIROS)[number]
export const SUBTIPOS = {
  escolar: [],
  deporte: ['futbol', 'basquetbol', 'americano', 'natacion'],
  idiomas: ['ingles'],
  talleres: ['taller'],
} as const satisfies Record<TipoGiro, readonly string[]>
export type Subtipo = (typeof SUBTIPOS)[TipoGiro][number]
export interface Giro {
  tipo: TipoGiro
  subtipo?: Subtipo
}

export const NOMBRE_GIRO: Record<TipoGiro, string> = { escolar: 'Escolar', deporte: 'Deporte', idiomas: 'Idiomas', talleres: 'Talleres' }
export const NOMBRE_SUBTIPO: Record<Subtipo, string> = {
  futbol: 'Fútbol',
  basquetbol: 'Básquetbol',
  americano: 'Fútbol americano',
  natacion: 'Natación',
  ingles: 'Inglés',
  taller: 'Taller',
}

/** Un giro válido a partir de lo que llegó (registro, datos guardados); null si no lo es. */
export function leerGiro(x: unknown): Giro | null {
  if (typeof x !== 'object' || x === null) return null
  const { tipo, subtipo } = x as Record<string, unknown>
  if (!GIROS.includes(tipo as TipoGiro)) return null
  const t = tipo as TipoGiro
  if (subtipo === undefined || subtipo === null || subtipo === '') return { tipo: t }
  return (SUBTIPOS[t] as readonly unknown[]).includes(subtipo) ? { tipo: t, subtipo: subtipo as Subtipo } : null
}

/** El giro de una escuela. Las de antes del Mensaje 125 no lo tienen: son escolares. */
export const giroDe = (meta: { giro?: unknown } | null | undefined): Giro => leerGiro(meta?.giro) ?? { tipo: 'escolar' }
export const esEscolar = (meta: { giro?: unknown } | null | undefined) => giroDe(meta).tipo === 'escolar'

/** «Progreso» existe solo en deporte, idiomas y talleres: en una escuela escolar no aparece en ningún menú ni se abre. */
export const giroPermite = (giro: TipoGiro | undefined, ruta: string) => !/^\/(admin|docente|familia|alumno)\/progreso(\/|$|\?)/.test(ruta) || (!!giro && giro !== 'escolar')

/** «Deporte · Natación». */
export const nombreGiro = (g: Giro) => (g.subtipo ? `${NOMBRE_GIRO[g.tipo]} · ${NOMBRE_SUBTIPO[g.subtipo]}` : NOMBRE_GIRO[g.tipo])

/** En la demo pública el giro es un cambio de esta pantalla (como «Campus virtual»): se recuerda en este navegador y no se guarda en la base. */
export const CLAVE_GIRO_DEMO = 'edugrid.demo.giro'
export const leerGiroDemo = (): Giro | null => {
  try {
    const g = leerGiro(JSON.parse(localStorage.getItem(CLAVE_GIRO_DEMO) ?? 'null'))
    return g?.tipo === 'escolar' ? null : g
  } catch {
    return null
  }
}
export const guardarGiroDemo = (g: Giro | null) => {
  try {
    if (g) localStorage.setItem(CLAVE_GIRO_DEMO, JSON.stringify(g))
    else localStorage.removeItem(CLAVE_GIRO_DEMO)
  } catch {
    /* sin almacenamiento: dura lo que dure la pestaña */
  }
}
