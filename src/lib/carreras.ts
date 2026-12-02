import { GRADOS_POR_NIVEL } from '../data/escuelaNueva'
import type { Carrera, Database, Group, SchoolGrade } from '../data/types'

/** Carreras del nivel Universidad (Mensaje 26). */
export const MAX_SEMESTRES = GRADOS_POR_NIVEL.universidad.length

const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

export const carrerasDe = (db: Database): Carrera[] => db.carreras ?? []

/** Grados (semestres) de una carrera, en orden. */
export const gradosDeCarrera = (db: Database, carreraId: string): SchoolGrade[] =>
  db.grades.filter((g) => g.level === 'universidad' && g.carreraId === carreraId).sort((a, b) => a.order - b.order)

/** Alumnos (activos o dados de baja) en los grupos de esa carrera. */
export function alumnosDeCarrera(db: Database, carreraId: string, soloActivos = false) {
  const grados = new Set(gradosDeCarrera(db, carreraId).map((g) => g.id))
  const grupos = new Set(db.groups.filter((g) => grados.has(g.gradeId)).map((g) => g.id))
  return db.students.filter((s) => grupos.has(s.groupId) && (!soloActivos || s.status === 'activo'))
}

/** Semestres generales de universidad (de antes de las carreras o de una escuela que no las usa). */
export const gradosUniversidadSinCarrera = (db: Database): SchoolGrade[] =>
  db.grades.filter((g) => g.level === 'universidad' && !g.carreraId).sort((a, b) => a.order - b.order)

/**
 * Grados y grupos A que se crean con la carrera: los semestres de universidad truncados a su duración.
 * Los ids llevan el de la carrera para no chocar con los semestres generales (g-universidad-N).
 */
export function estructuraDeCarrera(c: Carrera, cicloId: string): { grados: SchoolGrade[]; grupos: Group[] } {
  const grados = GRADOS_POR_NIVEL.universidad.slice(0, c.duracionSemestres).map((name, i) => ({ id: `g-${c.id}-${i + 1}`, level: 'universidad' as const, name, order: i + 1, carreraId: c.id }))
  const grupos = grados.map((g) => ({ id: `gr-${c.id}-${g.order}A`, gradeId: g.id, cycleId: cicloId, name: 'A', homeroomTeacherId: '', room: '' }))
  return { grados, grupos }
}

/** Busca una carrera por nombre o clave (sin acentos ni mayúsculas). */
export const carreraPorTexto = (db: Database, texto: string): Carrera | undefined => {
  const t = normal(texto)
  if (!t) return undefined
  return carrerasDe(db).find((c) => normal(c.nombre) === t || (!!c.clave && normal(c.clave) === t))
}

/** Valida nombre, clave y duración de una carrera nueva. Devuelve el error o ''. */
export function validarCarrera(db: Database, c: { nombre: string; clave: string; duracion: number }): string {
  if (!c.nombre.trim()) return 'Escribe el nombre de la carrera.'
  if (!Number.isInteger(c.duracion) || c.duracion < 1 || c.duracion > MAX_SEMESTRES) return `La duración debe ser de 1 a ${MAX_SEMESTRES} semestres.`
  if (c.clave.trim() && !/^[A-Za-z0-9-]{1,10}$/.test(c.clave.trim())) return 'La clave es corta, sin espacios: por ejemplo ISC.'
  if (carrerasDe(db).some((x) => normal(x.nombre) === normal(c.nombre))) return 'Ya existe una carrera con ese nombre.'
  const clave = c.clave.trim()
  if (clave && carrerasDe(db).some((x) => (x.clave && normal(x.clave) === normal(clave)) || normal(x.nombre) === normal(clave))) return 'Ya existe una carrera con esa clave.'
  return ''
}

/** ¿El grupo es de una carrera desactivada? (no se ofrece al inscribir). */
export const grupoDeCarreraInactiva = (db: Database, groupId: string): boolean => {
  const g = db.groups.find((x) => x.id === groupId)
  const grado = g ? db.grades.find((x) => x.id === g.gradeId) : undefined
  const c = grado?.carreraId ? carrerasDe(db).find((x) => x.id === grado.carreraId) : undefined
  return !!c && !c.activa
}
