import type { Database } from '../../data/types'

/**
 * Mensaje 117 — lo que escribió la escuela: nombres de personas, avisos, eventos, tareas, materiales, novedades y
 * mensajes. El traductor lo deja igual aunque coincida con un texto de la interfaz (una alumna de nombre «Abril», un aviso
 * que se llama «Tareas»). Los grados, materias y conceptos que la app trae de fábrica sí se traducen.
 */
export function textosDeLaEscuela(db: Database): ReadonlySet<string> {
  const s = new Set<string>()
  const mete = (filas: readonly object[] | undefined, ...campos: string[]) => {
    for (const f of filas ?? []) for (const c of campos) {
      const v = (f as Record<string, unknown>)[c]
      if (typeof v === 'string' && v.trim()) s.add(v.replace(/\s+/g, ' ').trim())
    }
  }
  for (const p of [db.students, db.teachers, db.guardians]) mete(p, 'firstName', 'lastName')
  mete(db.staff, 'name')
  mete(db.announcements, 'title', 'body')
  mete(db.events, 'title', 'description')
  mete(db.homework, 'title', 'description')
  mete(db.homeworkSubmissions, 'text', 'reviewComment')
  mete(db.courses, 'description')
  mete(db.courseMaterials, 'title', 'text')
  mete(db.studentUpdates, 'text')
  mete(db.chatMessages, 'text')
  mete(db.progress, 'note', 'reason')
  s.add(db.meta.school.name)
  return s
}
