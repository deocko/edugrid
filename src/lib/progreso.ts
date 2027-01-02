// Mensajes 125 y 126 — progreso por niveles. Quien enseña registra, la escuela valida y solo entonces lo ven la familia y el alumnado.
import type { Avance, Database, Student } from '../data/types'
import { giroDe, type Giro } from './giro'
import { gradeOfGroup, LEVELS } from './scope'

export const NIVELES_NATACION = ['Adaptación al agua', 'Principiante', 'Intermedio', 'Avanzado', 'Competencia']
export const NIVELES_MCER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
export const MODULOS = ['Módulo 1', 'Módulo 2', 'Módulo 3', 'Módulo 4', 'Módulo 5', 'Módulo 6']
export const DOMINIO = ['Inicia', 'Avanza', 'Domina']
export const PRUEBAS = ['25 m libre', '50 m libre', '50 m dorso', '50 m pecho', '50 m mariposa', '100 m libre']
const HABILIDADES: Record<string, string[]> = {
  futbol: ['Conducción', 'Pase', 'Control', 'Tiro', 'Defensa', 'Juego en equipo'],
  basquetbol: ['Bote', 'Pase', 'Tiro', 'Rebote', 'Defensa', 'Juego en equipo'],
  americano: ['Pase', 'Recepción de pase', 'Bloqueo', 'Tacleo', 'Carrera con balón', 'Lectura de jugadas'],
}
const HABILIDADES_DEPORTE = ['Técnica', 'Coordinación', 'Condición física', 'Táctica', 'Juego en equipo']

export type Tipo = Avance['kind']
/** En deporte el nivel es la categoría (Sub-10, Sub-12…); en natación, idiomas y los demás giros, una escala fija. */
export const porCategoria = (g: Giro) => g.tipo === 'deporte' && g.subtipo !== 'natacion'
export const tiposDe = (g: Giro): Tipo[] => (porCategoria(g) ? ['nivel', 'habilidad'] : g.subtipo === 'natacion' ? ['nivel', 'marca'] : ['nivel'])
export const habilidadesDe = (g: Giro) => (porCategoria(g) ? (HABILIDADES[g.subtipo ?? ''] ?? HABILIDADES_DEPORTE) : [])

export function escalaDe(db: Database): string[] {
  const g = giroDe(db.meta)
  if (g.subtipo === 'natacion') return NIVELES_NATACION
  if (g.tipo === 'idiomas') return NIVELES_MCER
  if (g.tipo !== 'deporte') return MODULOS
  const orden = [...db.grades].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.order - b.order)
  return [...new Set(orden.map((x) => x.name))]
}

const reciente = (a: Avance, b: Avance) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)
export const avancesDe = (db: Database, studentId: string) => (db.progress ?? []).filter((a) => a.studentId === studentId).sort(reciente)
export const validadosDe = (db: Database, studentId: string) => avancesDe(db, studentId).filter((a) => a.status === 'validado')
export const porValidar = (db: Database) => (db.progress ?? []).filter((a) => a.status === 'pendiente').sort((a, b) => a.at.localeCompare(b.at))

export interface Nivel {
  escala: string[]
  /** Posición en la escala; -1 si aún no tiene nivel. */
  i: number
  actual?: string
  siguiente?: string
}
/** Nivel actual y siguiente: el último validado o, en deporte, la categoría de su grupo. */
export function nivelDe(db: Database, s: Student): Nivel {
  const escala = escalaDe(db)
  const ultimo = validadosDe(db, s.id).find((a) => a.kind === 'nivel' && escala.includes(a.name))
  const actual = ultimo?.name ?? (porCategoria(giroDe(db.meta)) ? gradeOfGroup(db, s.groupId)?.name : undefined)
  const i = actual ? escala.indexOf(actual) : -1
  return { escala, i, actual, siguiente: escala[i + 1] }
}

/** Lo más reciente de cada habilidad. */
export function habilidadesDeAlumno(db: Database, studentId: string): Avance[] {
  const vistas = new Map<string, Avance>()
  for (const a of validadosDe(db, studentId)) if (a.kind === 'habilidad' && !vistas.has(a.name)) vistas.set(a.name, a)
  return [...vistas.values()]
}

/** «1:05.2», «65.20» → «01:05.20»; null si no es un tiempo. */
export function leerTiempo(x: string): string | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(x.trim())
  if (!m || (m[1] !== undefined && Number(m[2]) > 59)) return null
  const centesimas = (Number(m[1] ?? 0) * 60 + Number(m[2])) * 100 + Number((m[3] ?? '').padEnd(2, '0'))
  if (centesimas === 0 || centesimas >= 360_000) return null
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(Math.floor(centesimas / 6000))}:${dos(Math.floor(centesimas / 100) % 60)}.${dos(centesimas % 100)}`
}

/** Mejor tiempo y el más reciente de cada prueba. Todos se guardan «mm:ss.cc»: se comparan como texto. */
export function marcasDeAlumno(db: Database, studentId: string): { prueba: string; mejor: Avance; ultima: Avance }[] {
  const r = new Map<string, { prueba: string; mejor: Avance; ultima: Avance }>()
  for (const a of validadosDe(db, studentId)) {
    if (a.kind !== 'marca') continue
    const ya = r.get(a.name)
    if (!ya) r.set(a.name, { prueba: a.name, mejor: a, ultima: a })
    else if ((a.value ?? '') < (ya.mejor.value ?? '')) ya.mejor = a
  }
  return [...r.values()]
}

/** «B1», «Pase: Domina», «50 m libre: 00:35.20». */
export const queLogro = (a: Avance) => (a.value ? `${a.name}: ${a.value}` : a.name)
