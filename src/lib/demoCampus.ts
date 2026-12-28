// Mensaje 53 — interruptor «Campus virtual» de la demo pública.
//
// En la demo (Colegio Demo, sin cuenta) se puede prender y apagar el campus para ver la diferencia entre
// «Gestión escolar» (base) y «Gestión escolar + campus virtual» (ambos). Es un cambio de la SESIÓN demo en este
// navegador: no escribe el producto de ninguna escuela, ni la base de datos, ni toca precios o suscripción.
//   - Apagado (lo predeterminado): la demo de siempre, sin nada del campus (como sinCampus del servidor).
//   - Prendido: producto efectivo «ambos» y el campus de muestra de la semilla (`muestraCampus` en
//     src/data/seed.json, que no es una tabla: el servidor no lo carga en la base), que viaja con la app. El servidor
//     sigue sin mandar ni recibir nada del campus para la demo (Mensaje 47): el aula de muestra es de consulta (no se
//     crean cursos, ni se entregan o califican tareas del campus en la demo).
import type { Database } from '../data/types'
import type { Producto } from './productos'

/** Dónde se recuerda el interruptor (solo en este navegador y solo para la demo). */
export const CLAVE_CAMPUS_DEMO = 'edugrid.demo.campus'

/** Producto efectivo de la sesión demo según el interruptor. */
export const productoDemo = (campus: boolean): Producto => (campus ? 'ambos' : 'base')

export const leerCampusDemo = (): boolean => {
  try {
    return localStorage.getItem(CLAVE_CAMPUS_DEMO) === 'si'
  } catch {
    return false
  }
}

export const guardarCampusDemo = (campus: boolean) => {
  try {
    if (campus) localStorage.setItem(CLAVE_CAMPUS_DEMO, 'si')
    else localStorage.removeItem(CLAVE_CAMPUS_DEMO)
  } catch {
    /* sin almacenamiento: el interruptor dura lo que dure la pestaña */
  }
}

/** Datos de la demo sin nada del campus: ni cursos, ni materiales, ni tareas de curso, ni sus entregas. */
export function demoSinCampus(db: Database): Database {
  const tareasCurso = new Set((db.homework ?? []).filter((h) => h.courseId).map((h) => h.id))
  return {
    ...db,
    courses: [],
    courseMaterials: [],
    homework: (db.homework ?? []).filter((h) => !h.courseId),
    homeworkSubmissions: (db.homeworkSubmissions ?? []).filter((e) => !tareasCurso.has(e.homeworkId)),
  }
}

export type MuestraCampus = Pick<Database, 'courses' | 'courseMaterials' | 'homework' | 'homeworkSubmissions'>
/** La semilla demo con su bloque de campus de muestra (fuera de las tablas). */
export type SemillaDemo = Database & { muestraCampus?: Partial<MuestraCampus> }

/** Los datos sin el bloque `muestraCampus` (la copia local sin servidor guarda la semilla entera). */
export function sinMuestra(db: SemillaDemo): Database {
  if (!('muestraCampus' in db)) return db
  const copia: SemillaDemo = { ...db }
  delete copia.muestraCampus
  return copia
}

/** El campus de muestra de la semilla demo: cursos, materiales, tareas de curso y sus entregas calificadas. */
export function muestraCampus(semilla: SemillaDemo): MuestraCampus {
  const m = semilla.muestraCampus ?? {}
  const homework = (m.homework ?? []).filter((h) => h.courseId)
  const ids = new Set(homework.map((h) => h.id))
  return {
    courses: m.courses ?? [],
    courseMaterials: m.courseMaterials ?? [],
    homework,
    homeworkSubmissions: (m.homeworkSubmissions ?? []).filter((e) => ids.has(e.homeworkId)),
  }
}

/**
 * Datos que ve la sesión demo: sin campus con el interruptor apagado; con él prendido, la demo de siempre más el
 * campus de muestra (solo los cursos de grupos, materias y docentes que siguen existiendo en la demo).
 */
export function datosDemo(db: Database, campus: boolean, semilla: SemillaDemo | null): Database {
  const base = demoSinCampus(sinMuestra(db))
  if (!campus || !semilla) return base
  const m = muestraCampus(semilla)
  const grupos = new Set(db.groups.map((g) => g.id))
  const courses = m.courses.filter((c) => grupos.has(c.groupId))
  const cursos = new Set(courses.map((c) => c.id))
  const homework = m.homework.filter((h) => cursos.has(h.courseId!))
  const tareas = new Set(homework.map((h) => h.id))
  const alumnado = new Set(db.students.map((s) => s.id))
  return {
    ...base,
    courses,
    courseMaterials: m.courseMaterials.filter((x) => cursos.has(x.courseId)),
    homework: [...base.homework, ...homework],
    homeworkSubmissions: [...base.homeworkSubmissions, ...m.homeworkSubmissions.filter((e) => tareas.has(e.homeworkId) && alumnado.has(e.studentId))],
  }
}
