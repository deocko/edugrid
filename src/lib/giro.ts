// Mensajes 125 y 126 — giro de la institución: a qué se dedica. Cambia el vocabulario y los módulos que se ven, nunca los datos.
// Vive en la configuración de la escuela (meta.giro). Sin giro guardado la escuela es Escolar y nada cambia.
// Aquí solo está lo que toda la app necesita al abrir; nombres, subgiros y especialidades viven en catalogoGiros.ts, que
// se descarga aparte. Tres niveles: 1 giro principal (obligatorio), 2 complementarios, 3 especialidades y servicios.
// La modalidad (presencial, en línea…) y el nivel educativo (primaria…) son otra cosa y se guardan por separado.

/** Conjuntos de palabras (vocabulario.ts). «escolar» es como está escrita la app. */
export type Palabras =
  | 'escolar' | 'universidad' | 'guarderia' | 'deporte' | 'equipos' | 'natacion' | 'idiomas' | 'musica' | 'artes' | 'talleres' | 'actividades'
  | 'tecnologia' | 'capacitacion' | 'empresarial' | 'regularizacion' | 'alternativa' | 'valores' | 'enlinea'
  /** Las del Mensaje 125, para las escuelas que ya las usaban. */
  | 'idiomas125' | 'talleres125'

interface Reglas {
  palabras: Palabras
  /** ¿Lleva el módulo «Progreso»? */
  progreso: boolean
  /** ¿Arranca con grados escolares (1° de primaria…)? Si no, con categorías o etapas por edad. */
  grados: boolean
}
const r = (palabras: Palabras, progreso: boolean, grados: boolean): Reglas => ({ palabras, progreso, grados })

/** Las 20 categorías, en el orden del catálogo. Agregar una es agregar su renglón aquí y su ficha en catalogoGiros.ts. */
export const REGLAS = {
  escolar: r('escolar', false, true),
  especial: r('escolar', false, true),
  adultos: r('escolar', false, true),
  idiomas: r('idiomas', true, false),
  tecnologia: r('tecnologia', true, false),
  capacitacion: r('capacitacion', true, false),
  regularizacion: r('regularizacion', true, true),
  deporte: r('deporte', true, false),
  bienestar: r('actividades', true, false),
  artes: r('artes', true, false),
  musica: r('musica', true, false),
  escenicas: r('artes', true, false),
  guarderia: r('guarderia', false, true),
  alternativa: r('alternativa', false, true),
  talleres: r('talleres', true, false),
  religiosa: r('valores', false, false),
  ambiental: r('actividades', true, false),
  enlinea: r('enlinea', false, true),
  empresarial: r('empresarial', true, false),
  otros: r('escolar', true, false),
} as const satisfies Record<string, Reglas>
export type TipoGiro = keyof typeof REGLAS
export const GIROS = Object.keys(REGLAS) as TipoGiro[]

export const MODALIDADES = ['presencial', 'en-linea', 'hibrida', 'a-distancia', 'flexible'] as const
export type Modalidad = (typeof MODALIDADES)[number]
export const SERVICIOS = ['transporte', 'comedor', 'extracurriculares', 'horario-extendido', 'biblioteca', 'enfermeria', 'psicologia', 'asesorias', 'becas', 'cursos-verano', 'tienda', 'certificaciones'] as const
export type Servicio = (typeof SERVICIOS)[number]
/** Palabras que puede elegir un giro personalizado. */
export const PALABRAS_A_ELEGIR = ['escolar', 'actividades', 'deporte', 'idiomas', 'musica', 'talleres', 'capacitacion', 'guarderia', 'universidad'] as const satisfies readonly Palabras[]

export interface Giro {
  /** Nivel 1: el giro principal, uno solo. */
  tipo: TipoGiro
  /** En qué se enfoca dentro del principal («futbol»). */
  subtipo?: string
  /** 2: elegido con el catálogo del Mensaje 126. Sin esto, Deporte, Idiomas y Talleres conservan sus palabras del 125. */
  v?: 2
  /** Giro personalizado: cómo lo llama la institución. */
  nombre?: string
  /** Solo en «otros»: con qué palabras se ve la app. */
  palabras?: Palabras
  /** Nivel 2: «musica» o «deporte.futbol». */
  complementarios?: string[]
  /** Nivel 3: «deporte.porteros». */
  especialidades?: string[]
  /** Nivel 3: especialidades que la institución escribió. */
  propias?: string[]
  servicios?: Servicio[]
  modalidades?: Modalidad[]
}

export const MAX_TEXTO_GIRO = 60
export const MAX_PROPIAS = 12
const CLAVE = /^[a-z0-9-]{2,40}$/
const esTipo = (x: unknown): x is TipoGiro => typeof x === 'string' && Object.hasOwn(REGLAS, x)
/** «deporte.futbol» → ['deporte', 'futbol']; null si no tiene esa forma. */
export function partesDe(ref: unknown): [TipoGiro, string | undefined] | null {
  if (typeof ref !== 'string') return null
  const [tipo, sub, ...mas] = ref.split('.')
  return esTipo(tipo) && !mas.length && (sub === undefined || CLAVE.test(sub)) ? [tipo, sub] : null
}
const texto = (x: unknown) => (typeof x === 'string' ? x.replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, MAX_TEXTO_GIRO) : '')
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x.slice(0, 400) : [])
const sinRepetir = <T,>(x: T[]) => [...new Set(x)]
const de = <T extends string>(opciones: readonly T[], x: unknown) => opciones.filter((o) => lista(x).includes(o))

/** Un giro válido a partir de lo que llegó (registro, datos guardados); null si no lo es. Lo opcional que no se entienda se ignora. */
export function leerGiro(x: unknown): Giro | null {
  if (typeof x !== 'object' || x === null) return null
  const g = x as Record<string, unknown>
  const { tipo } = g
  if (!esTipo(tipo)) return null
  const subtipo = g.subtipo === undefined || g.subtipo === null || g.subtipo === '' ? undefined : g.subtipo
  if (subtipo !== undefined && (typeof subtipo !== 'string' || !CLAVE.test(subtipo))) return null
  const principal = subtipo ? `${tipo}.${subtipo}` : tipo
  const refs = sinRepetir(lista(g.complementarios).filter((c): c is string => !!partesDe(c) && c !== principal && c !== tipo))
  // «deporte» sobra si ya está «deporte.futbol».
  const complementarios = refs.filter((c) => c.includes('.') || !refs.some((o) => o.startsWith(`${c}.`)))
  const especialidades = sinRepetir(lista(g.especialidades).filter((c): c is string => !!partesDe(c)?.[1]))
  const propias = sinRepetir(lista(g.propias).map(texto).filter(Boolean)).slice(0, MAX_PROPIAS)
  const servicios = de(SERVICIOS, g.servicios)
  const modalidades = de(MODALIDADES, g.modalidades)
  const nombre = tipo === 'otros' ? texto(g.nombre) : ''
  const palabras = tipo === 'otros' ? PALABRAS_A_ELEGIR.find((p) => p === g.palabras && p !== 'escolar') : undefined
  return {
    tipo,
    ...(subtipo ? { subtipo } : {}),
    ...(g.v === 2 ? { v: 2 as const } : {}),
    ...(nombre ? { nombre } : {}),
    ...(palabras ? { palabras } : {}),
    ...(complementarios.length ? { complementarios } : {}),
    ...(especialidades.length ? { especialidades } : {}),
    ...(propias.length ? { propias } : {}),
    ...(servicios.length ? { servicios } : {}),
    ...(modalidades.length ? { modalidades } : {}),
  }
}

/** El giro de una escuela. Las de antes del Mensaje 125 no lo tienen: son escolares. */
export const giroDe = (meta: { giro?: unknown } | null | undefined): Giro => leerGiro(meta?.giro) ?? { tipo: 'escolar' }
/** Escolar y sin nada más elegido: lo mismo que no tener giro guardado. */
export const esDeSiempre = (g: Giro) => g.tipo === 'escolar' && Object.keys(g).every((k) => k === 'tipo' || k === 'v')
export const mismoGiro = (a: Giro, b: Giro) => JSON.stringify(leerGiro(a)) === JSON.stringify(leerGiro(b))
export const conGrados = (g: Giro) => REGLAS[g.tipo].grados

const EN_EQUIPO = ['futbol', 'basquetbol', 'voleibol', 'americano', 'beisbol']
const SUPERIOR = ['universidad', 'posgrado']
/** Con qué palabras se ve la app. Decide el giro principal; los complementarios no las cambian. */
export function palabrasDelGiro(g: Giro): Palabras {
  if (g.tipo === 'escolar' && SUPERIOR.includes(g.subtipo ?? '')) return 'universidad'
  if (g.tipo === 'deporte') return g.subtipo === 'natacion' ? 'natacion' : g.v !== 2 || EN_EQUIPO.includes(g.subtipo ?? '') ? 'equipos' : 'deporte'
  if (g.v !== 2 && (g.tipo === 'idiomas' || g.tipo === 'talleres')) return `${g.tipo}125`
  return g.palabras ?? REGLAS[g.tipo].palabras
}

/** «Progreso» existe solo donde se avanza por niveles o módulos: en una escuela escolar no aparece en ningún menú ni se abre. */
export const giroPermite = (giro: TipoGiro | undefined, ruta: string) => !/^\/(admin|docente|familia|alumno)\/progreso(\/|$|\?)/.test(ruta) || (!!giro && REGLAS[giro].progreso)

/** En la demo pública el giro es un cambio de esta pantalla (como «Campus virtual»): se recuerda en este navegador y no se guarda en la base. */
export const CLAVE_GIRO_DEMO = 'edugrid.demo.giro'
export const leerGiroDemo = (): Giro | null => {
  try {
    const g = leerGiro(JSON.parse(localStorage.getItem(CLAVE_GIRO_DEMO) ?? 'null'))
    return !g || esDeSiempre(g) ? null : g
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
