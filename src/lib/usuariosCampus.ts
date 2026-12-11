// Mensaje 52 — «Usuarios del campus»: lista de usuarios propia de una escuela con solo el campus virtual.
// Reglas que comparten la pantalla (src/pages/campus/UsuariosCampus.tsx) y su prueba (scripts/prueba-mensaje-52.ts).
// Usa las MISMAS tablas y validaciones que Alumnado, Docentes y Familias (gestión): groups, subjects, teachers,
// assignments, students y guardians. Sin tablas nuevas.
import type { PersonaInvitada } from '../data/cuentaTipos'
import type { Database, Guardian, Level, Student, TeachingAssignment } from '../data/types'
import type { AreaId, Permisos } from './roles.js'
import { isPreschool, levelOfGroup, studentName } from './scope.js'

/** Mismos formatos que Familias.tsx y Teachers.tsx. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PHONE_RE = /^[\d\s+()-]{10,}$/

/**
 * Ciclo de los grupos de una escuela con solo el campus. El servidor es el dueño (api/_lib/campus.ts
 * asignarCicloCampus): pone siempre el ciclo activo al guardar un grupo y, si no hay, crea este.
 */
export const CICLO_CAMPUS = 'c-campus'
/** El ciclo que la app pone en un grupo nuevo: el que anuncia el servidor; el servidor lo vuelve a fijar al guardar. */
export const cicloParaGrupo = (db: Database) => db.meta.cicloCampus ?? db.groups[0]?.cycleId ?? CICLO_CAMPUS

export type SeccionCampus = 'grupos' | 'materias' | 'docentes' | 'alumnado' | 'familias'
export const SECCIONES: SeccionCampus[] = ['grupos', 'materias', 'docentes', 'alumnado', 'familias']

/** Área que el servidor exige para guardar cada sección (api roles: TABLA_AREAS). La dirección sin rol, todas. */
export const AREA_SECCION: Record<SeccionCampus, AreaId> = { grupos: 'estructura', materias: 'estructura', docentes: 'docentes', alumnado: 'alumnos', familias: 'alumnos' }
export const editaSeccion = (permisos: Permisos | null | undefined, s: SeccionCampus) => !permisos || permisos[AREA_SECCION[s]] === 'total'

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// ───────────── Grupos y materias ─────────────

export function errorGrupo(db: Database, g: { name: string; gradeId: string }, id?: string): string | null {
  if (!g.name.trim()) return 'Escribe el nombre del grupo (por ejemplo, A).'
  if (!g.gradeId || !db.grades.some((x) => x.id === g.gradeId)) return 'Elige el grado del grupo.'
  if (db.groups.some((x) => x.id !== id && x.gradeId === g.gradeId && igual(x.name, g.name))) return 'Ese grado ya tiene un grupo con ese nombre.'
  return null
}

/** Un grupo solo se borra si no tiene alumnado, docentes ni cursos. */
export const usoDeGrupo = (db: Database, id: string) =>
  db.students.filter((s) => s.groupId === id).length + db.assignments.filter((a) => a.groupId === id).length + (db.courses ?? []).filter((c) => c.groupId === id).length

export function errorMateria(db: Database, m: { name: string; level: Level | '' }, id?: string): string | null {
  if (!m.name.trim()) return 'Escribe el nombre de la materia.'
  if (!m.level) return 'Elige el nivel de la materia.'
  if (db.subjects.some((x) => x.id !== id && x.level === m.level && igual(x.name, m.name))) return 'Ese nivel ya tiene una materia con ese nombre.'
  return null
}

export const usoDeMateria = (db: Database, id: string) => db.assignments.filter((a) => a.subjectId === id).length + (db.courses ?? []).filter((c) => c.subjectId === id).length

// ───────────── Docentes ─────────────

/** En el campus la persona docente necesita correo: es como recibe su invitación para entrar. */
export function errorDocente(db: Database, d: { firstName: string; lastName: string; email: string }, id?: string): string | null {
  if (!d.firstName.trim() || !d.lastName.trim()) return 'Escribe nombre y apellidos.'
  if (!d.email.trim()) return 'Escribe su correo: ahí recibe la invitación para entrar al campus.'
  if (!EMAIL_RE.test(d.email.trim())) return 'El correo no tiene un formato válido.'
  if (db.teachers.some((t) => t.id !== id && igual(t.email, d.email))) return 'Ese correo ya es de otra persona docente.'
  return null
}

/** ¿Quién más da esa materia en ese grupo? (un grupo tiene una sola persona docente por materia) */
export const ocupadaPor = (db: Database, groupId: string, subjectId: string, teacherId: string) =>
  db.assignments.find((a) => a.groupId === groupId && a.subjectId === subjectId && a.teacherId !== teacherId)

export interface Imparte {
  subjectId: string
  groupId: string
}
export const clave = (x: Imparte) => `${x.subjectId}|${x.groupId}`

/** Lo que cambia en `assignments` al guardar qué materias da y en qué grupos. Ignora lo que ya da otra persona. */
export function cambiosAsignaciones(db: Database, teacherId: string, elegidas: Imparte[], nuevoId: () => string) {
  const antes = db.assignments.filter((a) => a.teacherId === teacherId)
  const quiere = new Set(elegidas.filter((x) => !ocupadaPor(db, x.groupId, x.subjectId, teacherId)).map(clave))
  const inserts: TeachingAssignment[] = [...quiere].filter((k) => !antes.some((a) => clave(a) === k)).map((k) => {
    const [subjectId, groupId] = k.split('|') as [string, string]
    return { id: nuevoId(), groupId, subjectId, teacherId }
  })
  const removes = antes.filter((a) => !quiere.has(clave(a)))
  return { inserts, removes }
}

// ───────────── Alumnado ─────────────

/** Igual que Alumnado: sin grupo no se guarda. */
export function errorAlumno(db: Database, a: { firstName: string; lastName: string; groupId: string; guardianId?: string }): string | null {
  if (!a.firstName.trim() || !a.lastName.trim()) return 'Escribe nombre y apellidos.'
  if (!a.groupId || !db.groups.some((g) => g.id === a.groupId)) return 'Elige el grupo de la alumna o el alumno.'
  if (a.guardianId && !db.guardians.some((g) => g.id === a.guardianId)) return 'Elige una familia de la lista.'
  return null
}

/**
 * Invitaciones del alumnado, igual que Alumnado (Students.tsx): desde primaria, al correo de su madre, padre, tutora o
 * tutor; en preescolar no hay cuenta de estudiante. El servidor no duplica: si ese correo ya entra como familia,
 * agrega el perfil de estudiante a esa cuenta; si tiene invitación pendiente, lo suma a la misma.
 */
export function invitacionAlumno(db: Database, s: Pick<Student, 'id' | 'firstName' | 'lastName' | 'groupId' | 'guardianIds'>): PersonaInvitada[] {
  if (isPreschool(levelOfGroup(db, s.groupId))) return []
  const tutor = s.guardianIds.map((id) => db.guardians.find((g) => g.id === id)).find((g) => g?.email.trim())
  return tutor ? [{ tipo: 'alumno', referencia: s.id, correo: tutor.email.trim().toLowerCase(), nombre: studentName(s as Student) }] : []
}

// ───────────── Familias ─────────────

/** Mismas reglas que Familias.tsx, y en el campus el correo es obligatorio (la invitación). */
export function errorFamilia(
  db: Database,
  f: { firstName: string; lastName: string; phone: string; email: string; consent: boolean },
  hijos: string[],
  antes: string[],
  id?: string,
): string | null {
  if (!f.firstName.trim() || !f.lastName.trim()) return 'Escribe nombre y apellidos.'
  if (!PHONE_RE.test(f.phone.trim())) return 'Escribe un teléfono de al menos 10 dígitos.'
  if (!f.email.trim()) return 'Escribe su correo: ahí recibe la invitación para entrar al campus.'
  if (!EMAIL_RE.test(f.email.trim())) return 'El correo no tiene un formato válido.'
  if (db.guardians.some((g) => g.id !== id && igual(g.email, f.email))) return 'Ese correo ya es de otra familia.'
  if (hijos.length === 0) return 'Elige al menos una hija o un hijo.'
  if (!f.consent) return 'Se necesita el consentimiento del aviso de privacidad para registrar a la familia.'
  const huerfano = antes.filter((x) => !hijos.includes(x)).map((x) => db.students.find((s) => s.id === x)).find((s) => s && s.guardianIds.length <= 1)
  if (huerfano) return `${studentName(huerfano)} se quedaría sin madre, padre, tutora o tutor. Primero registra a otra persona responsable.`
  return null
}

/** La familia y, desde primaria, sus hijas e hijos (al mismo correo). El servidor junta todo en una sola invitación. */
export function invitacionesFamilia(db: Database, g: Pick<Guardian, 'id' | 'firstName' | 'lastName' | 'email'>, hijos: string[]): PersonaInvitada[] {
  const correo = g.email.trim().toLowerCase()
  if (!correo) return []
  const alumnos = hijos
    .map((id) => db.students.find((s) => s.id === id))
    .filter((s): s is Student => !!s && !isPreschool(levelOfGroup(db, s.groupId)))
    .map((s) => ({ tipo: 'alumno' as const, referencia: s.id, correo, nombre: studentName(s) }))
  return [{ tipo: 'familia', referencia: g.id, correo, nombre: `${g.firstName} ${g.lastName}` }, ...alumnos]
}
