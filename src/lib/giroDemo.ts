// Mensaje 125 — la demo con otro giro: los mismos alumnos y grupos ficticios con categorías, materias y avances de muestra.
// Solo cambia lo que se ve en este navegador; no se guarda. Se descarga al elegir un giro que no sea escolar.
import { EDAD, MATERIAS_GIRO } from '../data/escuelaNueva'
import type { Avance, Database, Level } from '../data/types'
import { conGrados, REGLAS, type Giro } from './giro'
import { DOMINIO, habilidadesDe, MODULOS, NIVELES_MCER, NIVELES_NATACION, porCategoria, PRUEBAS } from './progreso'
import { LEVELS } from './scope'

const MATERIAS: Record<'futbol' | 'natacion' | 'idiomas' | 'talleres', string[]> = {
  futbol: ['Técnica', 'Táctica', 'Preparación física', 'Juego en equipo', 'Reglamento', 'Nutrición deportiva'],
  natacion: ['Técnica de nado', 'Resistencia', 'Salidas y vueltas', 'Respiración', 'Flotación', 'Seguridad en el agua'],
  idiomas: ['Conversación', 'Comprensión auditiva', 'Lectura', 'Escritura', 'Gramática', 'Vocabulario'],
  talleres: ['Técnica', 'Proyecto', 'Materiales', 'Diseño', 'Seguridad', 'Muestra final'],
}
const materiasDe = (g: Giro) => MATERIAS_GIRO[g.tipo] ?? MATERIAS[g.tipo === 'deporte' ? (g.subtipo === 'natacion' ? 'natacion' : 'futbol') : g.tipo === 'idiomas' ? 'idiomas' : 'talleres']

/** Un nombre distinto para cada grado de la demo, en orden. */
function nombreGrado(g: Giro, n: Level, i: number): string {
  if (porCategoria(g)) return n === 'universidad' ? `Primera fuerza ${i + 1}` : ({ maternal: ['Sub-4'], kinder: ['Sub-5', 'Sub-6', 'Sub-7'], primaria: ['Sub-8', 'Sub-9', 'Sub-10', 'Sub-11', 'Sub-12', 'Sub-13'], secundaria: ['Sub-14', 'Sub-15', 'Sub-16'], preparatoria: ['Sub-17', 'Sub-18', 'Sub-20'] } as Record<string, string[]>)[n]![i] ?? `Sub-${i + 5}`
  return `${EDAD[n]} ${i + 1}`
}

export function muestraDeGiro(db: Database, giro: Giro): Database {
  const propios = new Set((db.progress ?? []).map((a) => a.id))
  const conAvances = (x: Database): Database => (REGLAS[giro.tipo].progreso ? { ...x, progress: [...(x.progress ?? []), ...avancesDeMuestra(x, giro).filter((a) => !propios.has(a.id))] } : x)
  // Mensaje 126: los giros con grados escolares (especial, guardería, regularización…) conservan los de la demo.
  if (conGrados(giro)) return conAvances({ ...db, meta: { ...db.meta, giro } })
  const lista = materiasDe(giro)
  const grades = db.grades.map((x) => ({ ...x, name: nombreGrado(giro, x.level, x.order - 1) }))
  const nivelDeGrado = new Map(grades.map((x) => [x.id, x]))
  const materia = new Map<string, string>()
  for (const n of LEVELS) db.subjects.filter((s) => s.level === n).forEach((s, i) => materia.set(s.id, lista[i % lista.length]!))
  const groups = db.groups.map((g) => {
    const x = nivelDeGrado.get(g.gradeId)
    return giro.tipo === 'idiomas' && x ? { ...g, name: NIVELES_MCER[(LEVELS.indexOf(x.level) + x.order - 1) % 6]! } : g
  })
  const mia = {
    ...db,
    meta: { ...db.meta, giro },
    grades,
    groups,
    carreras: (db.carreras ?? []).map((c) => ({ ...c, nombre: 'Programa abierto' })),
    subjects: db.subjects.map((s) => ({ ...s, name: materia.get(s.id) ?? s.name })),
    homework: db.homework.map((h) => (h.courseId ? h : { ...h, title: `Práctica de ${(materia.get(h.subjectId) ?? 'clase').toLowerCase()}`, description: 'Practica 20 minutos en casa y sube una foto o un video corto.' })),
  }
  return conAvances(mia)
}

function avancesDeMuestra(db: Database, giro: Giro): Avance[] {
  const escala = porCategoria(giro) ? null : giro.subtipo === 'natacion' ? NIVELES_NATACION : giro.tipo === 'idiomas' ? NIVELES_MCER : MODULOS
  const direccion = db.staff[0]
  const r: Avance[] = []
  db.students.filter((s) => s.status === 'activo').forEach((s, n) => {
    const docente = db.assignments.find((a) => a.groupId === s.groupId)?.teacherId ?? ''
    const d = db.teachers.find((t) => t.id === docente)
    if (!d) return
    const pon = (k: string, date: string, x: Pick<Avance, 'kind' | 'name'> & Partial<Avance>) =>
      r.push({
        id: `av-demo-${giro.tipo}-${giro.subtipo ?? ''}-${s.id}-${k}`, studentId: s.id, groupId: s.groupId, note: '', date, at: `${date}T12:00:00`, recordedBy: `docente:${d.id}`, recordedByName: `${d.firstName} ${d.lastName}`,
        status: 'validado', reviewedBy: direccion ? `admin:${direccion.id}` : '', reviewedByName: direccion?.name ?? 'Dirección', reviewedAt: `${date}T16:00:00`, ...x,
      })
    const espera = { status: 'pendiente', reviewedBy: undefined, reviewedByName: undefined, reviewedAt: undefined } as const
    if (escala) {
      const i = n % (escala.length - 1)
      if (i > 0) pon('1', '2026-09-18', { kind: 'nivel', name: escala[i - 1]!, next: escala[i]! })
      pon('2', '2026-11-06', { kind: 'nivel', name: escala[i]!, next: escala[i + 1]!, note: 'Completó los objetivos y está listo para el siguiente reto.' })
      if (n % 9 === 4) pon('3', '2026-11-24', { kind: 'nivel', name: escala[i + 1]!, ...(escala[i + 2] ? { next: escala[i + 2]! } : {}), ...espera })
    }
    habilidadesDe(giro).slice(0, 5).forEach((h, i) => {
      pon(`h${i}a`, '2026-09-25', { kind: 'habilidad', name: h, value: DOMINIO[0]! })
      if ((n + i) % 3) pon(`h${i}b`, `2026-11-${String(10 + i)}`, { kind: 'habilidad', name: h, value: DOMINIO[(n + i) % 3]! })
      if (i === 0 && n % 9 === 4) pon('h9', '2026-11-24', { kind: 'habilidad', name: h, value: DOMINIO[2]!, ...espera })
    })
    if (giro.subtipo === 'natacion')
      PRUEBAS.slice(0, 3).forEach((p, i) => {
        const t = (x: number) => `00:${String(Math.floor(x))}.${String(20 + ((n * 7) % 70))}`
        pon(`m${i}a`, '2026-10-09', { kind: 'marca', name: p, value: t([24, 46, 52][i]! + (n % 6)) })
        pon(`m${i}b`, '2026-11-13', { kind: 'marca', name: p, value: t([22, 43, 49][i]! + (n % 6)) })
      })
  })
  return r
}
