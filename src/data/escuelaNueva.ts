import { conGrados, esDeSiempre, type Giro, type TipoGiro } from '../lib/giro.js'
import { LEVELS } from '../lib/scope.js'
import type { Database, Level, SubjectColor, TableName } from './types'

/** Grados de cada nivel, con los mismos nombres que la escuela demo. */
export const GRADOS_POR_NIVEL: Record<Level, string[]> = {
  maternal: ['Maternal'],
  kinder: ['1° de kínder', '2° de kínder', '3° de kínder'],
  primaria: ['1° de primaria', '2° de primaria', '3° de primaria', '4° de primaria', '5° de primaria', '6° de primaria'],
  secundaria: ['1° de secundaria', '2° de secundaria', '3° de secundaria'],
  preparatoria: ['1° de preparatoria', '2° de preparatoria', '3° de preparatoria'],
  // Semestres: cubre licenciaturas de 4 y 5 años; los grados sin alumnos no estorban.
  universidad: Array.from({ length: 10 }, (_, i) => `${i + 1}° semestre`),
}

const MATERIAS_POR_NIVEL: Record<Level, [string, SubjectColor][]> = {
  maternal: [['Desarrollo personal y social', 'ambar'], ['Lenguaje y comunicación', 'rojo'], ['Exploración del mundo', 'verde']],
  kinder: [['Lenguaje y comunicación', 'rojo'], ['Pensamiento matemático', 'azul'], ['Exploración del mundo', 'verde'], ['Artes', 'rosa']],
  primaria: [['Español', 'rojo'], ['Matemáticas', 'azul'], ['Ciencias Naturales', 'verde'], ['Historia', 'naranja'], ['Inglés', 'morado'], ['Educación Física', 'turquesa']],
  secundaria: [['Español', 'rojo'], ['Matemáticas', 'azul'], ['Ciencias', 'verde'], ['Historia', 'naranja'], ['Inglés', 'morado'], ['Educación Física', 'turquesa']],
  preparatoria: [['Matemáticas', 'azul'], ['Lectura y Redacción', 'rojo'], ['Física', 'indigo'], ['Historia', 'naranja'], ['Inglés', 'morado']],
  // Punto de partida genérico: cada escuela las edita y agrega las de sus carreras.
  universidad: [['Matemáticas', 'azul'], ['Lectura y Redacción', 'rojo'], ['Inglés', 'morado'], ['Ética Profesional', 'verde'], ['Metodología de la Investigación', 'indigo']],
}

// Mensaje 125 — con qué arranca una escuela que no es escolar. Los niveles por dentro son los mismos (de ellos dependen
// tarifas, avisos y permisos); cambian los nombres de sus categorías o etapas, sus grupos y sus materias.
export const EDAD: Record<Level, string> = { maternal: 'Primera infancia', kinder: 'Iniciación', primaria: 'Infantil', secundaria: 'Juvenil', preparatoria: 'Juvenil mayor', universidad: 'Adultos' }
const CATEGORIAS: Record<Level, string[]> = { maternal: ['Sub-4'], kinder: ['Sub-6'], primaria: ['Sub-8', 'Sub-10', 'Sub-12'], secundaria: ['Sub-14', 'Sub-16'], preparatoria: ['Sub-18'], universidad: ['Primera fuerza'] }
const TRES: [string, string[]][] = [['1', ['A1', 'A2']], ['2', ['B1', 'B2']], ['3', ['C1', 'C2']]]

/** Mensaje 126: con qué materias arranca cada giro que va por etapas. Son un punto de partida: la escuela las cambia o borra. */
export const MATERIAS_GIRO: Partial<Record<TipoGiro, string[]>> = {
  tecnologia: ['Programación', 'Robótica', 'Diseño digital', 'Electrónica', 'Redes y soporte', 'Proyecto'],
  capacitacion: ['Teoría', 'Práctica', 'Seguridad', 'Herramientas', 'Atención a clientes', 'Proyecto'],
  bienestar: ['Movilidad', 'Fuerza', 'Resistencia', 'Relajación', 'Postura', 'Nutrición'],
  artes: ['Dibujo', 'Pintura', 'Escultura', 'Fotografía', 'Grabado', 'Historia del arte'],
  musica: ['Piano', 'Guitarra', 'Violín', 'Canto', 'Batería y percusiones', 'Instrumentos de viento'],
  escenicas: ['Danza', 'Teatro', 'Expresión corporal', 'Voz', 'Improvisación', 'Montaje'],
  religiosa: ['Valores', 'Estudio', 'Convivencia', 'Servicio', 'Reflexión', 'Canto'],
  ambiental: ['Naturaleza', 'Experimentos', 'Agua y energía', 'Reciclaje', 'Huerto', 'Astronomía'],
  empresarial: ['Liderazgo', 'Comunicación', 'Trabajo en equipo', 'Seguridad e higiene', 'Ventas', 'Gestión de proyectos'],
  otros: ['Teoría', 'Práctica', 'Proyecto', 'Seguridad', 'Herramientas', 'Evaluación final'],
}
const COLORES: SubjectColor[] = ['azul', 'morado', 'naranja']

/** Los grados de un nivel con sus grupos, y las materias de la escuela, según el giro. */
export function arranqueDe(giro: Giro | undefined, n: Level): { grados: { name: string; grupos: string[] }[]; materias: [string, SubjectColor][] } {
  switch (giro?.tipo) {
    case 'deporte':
      return giro.subtipo === 'natacion'
        ? { grados: TRES.map(([x]) => ({ name: `${EDAD[n]} ${x}`, grupos: ['A'] })), materias: [['Técnica de nado', 'azul'], ['Resistencia', 'turquesa'], ['Salidas y vueltas', 'morado']] }
        : { grados: CATEGORIAS[n].map((name) => ({ name, grupos: ['A'] })), materias: [['Técnica', 'azul'], ['Táctica', 'morado'], ['Preparación física', 'verde']] }
    case 'idiomas':
      return { grados: TRES.map(([x, grupos]) => ({ name: `${EDAD[n]} ${x}`, grupos })), materias: [['Conversación', 'azul'], ['Comprensión auditiva', 'morado'], ['Lectura y escritura', 'rojo'], ['Gramática', 'verde']] }
    case 'talleres':
      return { grados: TRES.map(([x]) => ({ name: `${EDAD[n]} ${x}`, grupos: ['A'] })), materias: [['Técnica', 'azul'], ['Proyecto', 'naranja'], ['Muestra final', 'morado']] }
    default:
      if (giro && !conGrados(giro))
        return { grados: TRES.map(([x]) => ({ name: `${EDAD[n]} ${x}`, grupos: ['A'] })), materias: MATERIAS_GIRO[giro.tipo]!.slice(0, 3).map((m, i) => [m, COLORES[i]!]) }
      return { grados: GRADOS_POR_NIVEL[n].map((name) => ({ name, grupos: ['A'] })), materias: MATERIAS_POR_NIVEL[n] }
  }
}

export const TODAS_LAS_TABLAS: TableName[] = [
  'staff', 'cycles', 'periods', 'grades', 'groups', 'subjects', 'teachers', 'assignments', 'schedule', 'guardians', 'students',
  'attendance', 'gradeRecords', 'closures', 'homework', 'homeworkSubmissions', 'announcements', 'receipts', 'events', 'concepts', 'charges', 'payments',
  'reminders', 'invoices', 'audit', 'rooms', 'checkins', 'studentUpdates', 'chatThreads', 'chatMessages', 'notifications', 'cards',
  'paymentReceipts', 'paymentReviews', 'staffRoles', 'roleAssignments', 'carreras', 'courses', 'courseMaterials', 'progress',
]

/**
 * Datos con los que arranca una escuela que se da de alta sola: su nombre, el
 * ciclo escolar en curso con tres trimestres, los grados (con un grupo A) y materias de los
 * niveles que atiende y la ficha de su administrador. Todo lo demás, vacío.
 */
export function datosEscuelaNueva(o: { id: string; nombre: string; niveles: Level[]; giro?: Giro; correoContacto: string; admin: { id: string; nombre: string; correo: string }; hoy: Date }): Database {
  // El ciclo escolar empieza a fines de agosto: de enero a julio sigue el que empezó el año anterior.
  const y = o.hoy.getMonth() >= 7 ? o.hoy.getFullYear() : o.hoy.getFullYear() - 1
  const ciclo = { id: `c${y}`, name: `Ciclo ${y}-${y + 1}`, startDate: `${y}-08-24`, endDate: `${y + 1}-07-09`, active: true }
  const db = Object.fromEntries(TODAS_LAS_TABLAS.map((t) => [t, []])) as unknown as Database
  const niveles = LEVELS.filter((n) => o.niveles.includes(n))
  db.meta = {
    seedVersion: 1,
    school: { id: o.id, name: o.nombre, shortName: o.nombre, cct: '', rvoe: '', address: '', phone: '', email: o.correoContacto, demo: false },
    // La facturación sigue en modo demo (sin PAC real) hasta configurarla.
    cfdiConfig: { rfcEmisor: '', razonSocial: o.nombre.toUpperCase(), regimenFiscal: '601', codigoPostal: '', serie: 'A', nextFolio: 1, pacProvider: 'demo', demo: true },
    checkinPlaces: ['Puerta principal', 'Salón'],
    ...(o.giro && !esDeSiempre(o.giro) ? { giro: o.giro } : {}),
  }
  db.staff = [{ id: o.admin.id, name: o.admin.nombre, position: 'Dirección', email: o.admin.correo }]
  db.cycles = [ciclo]
  db.periods = [
    { id: 'p1', cycleId: ciclo.id, name: '1er trimestre', startDate: `${y}-08-24`, endDate: `${y}-11-13` },
    { id: 'p2', cycleId: ciclo.id, name: '2º trimestre', startDate: `${y}-11-16`, endDate: `${y + 1}-03-12` },
    { id: 'p3', cycleId: ciclo.id, name: '3er trimestre', startDate: `${y + 1}-03-15`, endDate: `${y + 1}-07-09` },
  ]
  for (const n of niveles) {
    const { grados, materias } = arranqueDe(o.giro, n)
    grados.forEach(({ name, grupos }, i) => {
      db.grades.push({ id: `g-${n}-${i + 1}`, level: n, name, order: i + 1 })
      // Un grupo «A» por grado para poder inscribir desde el primer día (sin titular todavía).
      for (const g of grupos) db.groups.push({ id: `gr-${n}-${i + 1}${g}`, gradeId: `g-${n}-${i + 1}`, cycleId: ciclo.id, name: g, homeroomTeacherId: '', room: '' })
    })
    materias.forEach(([name, color], i) => db.subjects.push({ id: `s-${n}-${i + 1}`, name, level: n, color }))
  }
  return db
}
