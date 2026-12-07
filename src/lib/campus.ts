// Mensaje 47 — Campus virtual, Fase 1 (aula virtual): reglas que comparten el navegador y el servidor.
// Quién ve cada curso, qué enlaces de video se aceptan, en qué escala se califica una tarea del curso y cómo
// llega esa calificación al control escolar (sin copiarla: se lee de la entrega).
import type { Course, CourseMaterial, Database, Homework, Level, Period, Session } from '../data/types'
import { entregasDe, estadoTarea, type EstadoTarea } from './entregas.js'

/** Ruta de la pestaña Campus (la misma que usa el Mensaje 48 para la pestaña de cada perfil). */
export const RUTA_AULA = '/modulo/campus'
export const rutaCurso = (id: string) => `${RUTA_AULA}/curso/${encodeURIComponent(id)}`

/** Largo máximo de los textos del curso y de sus materiales. */
export const MAX_NOMBRE_CURSO = 120
export const MAX_TITULO_MATERIAL = 160
export const MAX_TEXTO_MATERIAL = 5000

// ───────────── Enlaces de video ─────────────

export type ProveedorVideo = 'YouTube' | 'Google Drive' | 'Google Meet' | 'Zoom'

/** Dominios aceptados para un video (el video nunca se sube a EDUGRID: es un enlace externo). */
const PROVEEDORES: [RegExp, ProveedorVideo][] = [
  [/^(www\.|m\.)?youtube\.com$|^youtu\.be$|^(www\.)?youtube-nocookie\.com$/, 'YouTube'],
  [/^drive\.google\.com$|^docs\.google\.com$/, 'Google Drive'],
  [/^meet\.google\.com$/, 'Google Meet'],
  [/^([a-z0-9-]+\.)?zoom\.us$/, 'Zoom'],
]

/** Un enlace web seguro (solo https, sin usuario ni contraseña en la dirección). Devuelve la URL limpia o null. */
export function enlaceSeguro(valor: string): string | null {
  const t = valor.trim()
  if (!t || t.length > 2000) return null
  let u: URL
  try {
    u = new URL(t)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return null
  return u.toString()
}

/** Proveedor de un enlace de video, o null si no es de YouTube, Google Drive, Google Meet o Zoom. */
export function proveedorVideo(valor: string): ProveedorVideo | null {
  const url = enlaceSeguro(valor)
  if (!url) return null
  const host = new URL(url).hostname.toLowerCase()
  return PROVEEDORES.find(([re]) => re.test(host))?.[1] ?? null
}

// ───────────── Archivos de material ─────────────

/** Materiales en archivo: PDF o imagen, hasta 10 MB (se suben por la misma ruta en partes que las entregas). */
export const TIPOS_MATERIAL = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const TOPE_MATERIAL = 10 * 1024 * 1024
export const ACEPTAR_MATERIAL = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp'

// ───────────── Validación de un curso y de un material ─────────────

/** Motivo por el que un material no se puede guardar, o null. (El archivo lo revisa aparte su ruta de subida.) */
export function revisarMaterial(m: Pick<CourseMaterial, 'title' | 'kind' | 'url' | 'text' | 'file'>): string | null {
  if (!m.title?.trim()) return 'Escribe el título del material.'
  if (m.title.trim().length > MAX_TITULO_MATERIAL) return `El título no debe pasar de ${MAX_TITULO_MATERIAL} caracteres.`
  if (m.kind === 'video') {
    if (!m.url || !proveedorVideo(m.url)) return 'Pega el enlace del video de YouTube, Google Drive, Google Meet o Zoom (empieza con https://).'
  } else if (m.kind === 'texto') {
    if (!m.text?.trim() && !m.url) return 'Escribe el texto o pega un enlace.'
    if (m.url && !enlaceSeguro(m.url)) return 'El enlace debe empezar con https://.'
    if ((m.text ?? '').length > MAX_TEXTO_MATERIAL) return `El texto no debe pasar de ${MAX_TEXTO_MATERIAL.toLocaleString('es-MX')} caracteres.`
  } else if (m.kind === 'archivo') {
    if (!m.file) return 'Elige el PDF o la imagen.'
  } else return 'Tipo de material desconocido.'
  return null
}

// ───────────── Quién ve qué ─────────────

/** ¿La persona docente da esa materia a ese grupo? (o es quien creó el curso) */
export const docenteDelCurso = (db: Pick<Database, 'assignments'>, c: Pick<Course, 'teacherId' | 'groupId' | 'subjectId'>, teacherId: string) =>
  c.teacherId === teacherId || db.assignments.some((a) => a.teacherId === teacherId && a.groupId === c.groupId && a.subjectId === c.subjectId)

/** Alumnado activo de un grupo con el que la sesión tiene relación (la propia alumna o alumno, o las hijas e hijos). */
export function alumnosDeLaSesion(db: Database, session: Pick<Session, 'role' | 'personId'>) {
  if (session.role === 'alumno') return db.students.filter((s) => s.id === session.personId && s.status === 'activo')
  if (session.role === 'familia') return db.students.filter((s) => s.guardianIds.includes(session.personId) && s.status === 'activo')
  return []
}

/**
 * Cursos que puede ver la sesión. La dirección: todos los de su escuela. La persona docente: los de las materias
 * y grupos que imparte. La alumna o el alumno: los de su grupo. La familia: los de los grupos de sus hijas e hijos.
 */
export function cursosVisibles(db: Database, session: Pick<Session, 'role' | 'personId'>): Course[] {
  const cursos = db.courses ?? []
  const orden = (a: Course, b: Course) => a.name.localeCompare(b.name, 'es')
  if (session.role === 'admin') return [...cursos].sort(orden)
  if (session.role === 'docente') return cursos.filter((c) => docenteDelCurso(db, c, session.personId)).sort(orden)
  const grupos = new Set(alumnosDeLaSesion(db, session).map((s) => s.groupId))
  return cursos.filter((c) => grupos.has(c.groupId)).sort(orden)
}

export const materialesDe = (db: Database, courseId: string): CourseMaterial[] =>
  (db.courseMaterials ?? []).filter((m) => m.courseId === courseId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))

export const tareasDelCurso = (db: Database, courseId: string): Homework[] =>
  db.homework.filter((h) => h.courseId === courseId).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'es'))

/** Estado de una tarea del curso para una alumna o alumno: pendiente, entregada o calificada. */
export type EstadoCampus = 'pendiente' | 'entregada' | 'calificada'
export function estadoCampus(db: Database, h: Homework, studentId: string, hoy: string): { estado: EstadoCampus; detalle: EstadoTarea; calificacion?: number } {
  const ultima = entregasDe(db, h.id, studentId)[0]
  const calificacion = entregasDe(db, h.id, studentId).find((e) => typeof e.score === 'number')?.score
  if (ultima && typeof ultima.score === 'number') return { estado: 'calificada', detalle: 'revisada', calificacion: ultima.score }
  const detalle = estadoTarea(db, h, studentId, hoy)
  if (ultima) return { estado: 'entregada', detalle, ...(calificacion !== undefined ? { calificacion } : {}) }
  return { estado: 'pendiente', detalle }
}

// ───────────── Calificación de la tarea → control escolar ─────────────

const PREESCOLAR: Level[] = ['maternal', 'kinder']

/** Misma escala que la captura del control escolar: 5 a 10 (un decimal) o, en preescolar, nivel de logro 1 a 4. */
export function revisarCalificacion(level: Level | undefined, valor: number): string | null {
  if (!Number.isFinite(valor)) return 'Escribe la calificación con número.'
  if (level && PREESCOLAR.includes(level)) return [1, 2, 3, 4].includes(valor) ? null : 'En preescolar se califica con el nivel de logro (1 a 4).'
  if (valor < 5 || valor > 10) return 'La calificación debe estar entre 5 y 10.'
  return null
}
export const redondearCalificacion = (level: Level | undefined, valor: number) => (level && PREESCOLAR.includes(level) ? valor : Math.round(valor * 10) / 10)

/**
 * Calificaciones de las tareas del campus de una alumna o alumno en una materia, grupo y periodo (por la fecha
 * de entrega de la tarea). Es lo que ve el control escolar: la misma calificación que puso la persona docente.
 */
export function calificacionesCampus(db: Database, o: { studentId: string; groupId: string; subjectId: string; period?: Pick<Period, 'startDate' | 'endDate'> }) {
  const cursos = new Set((db.courses ?? []).filter((c) => c.groupId === o.groupId && c.subjectId === o.subjectId).map((c) => c.id))
  if (cursos.size === 0) return []
  return db.homework
    .filter((h) => h.courseId && cursos.has(h.courseId) && (!o.period || (h.dueDate >= o.period.startDate && h.dueDate <= o.period.endDate)))
    .flatMap((h) => {
      const e = entregasDe(db, h.id, o.studentId).find((x) => typeof x.score === 'number')
      return e ? [{ tarea: h, calificacion: e.score as number, entrega: e }] : []
    })
}

/** Promedio de las tareas calificadas en el campus (null si no hay ninguna). */
export function promedioCampus(db: Database, o: Parameters<typeof calificacionesCampus>[1]): { promedio: number; tareas: number } | null {
  const cs = calificacionesCampus(db, o)
  if (cs.length === 0) return null
  return { promedio: Math.round((cs.reduce((s, c) => s + c.calificacion, 0) / cs.length) * 10) / 10, tareas: cs.length }
}
