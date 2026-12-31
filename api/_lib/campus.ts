/**
 * Mensaje 47 — Campus virtual, Fase 1 (aula virtual). Lo que revisa el servidor:
 *   - Acceso cerrado: sin sesión de EDUGRID (demo pública) no se recibe ni se escribe nada del campus. Con sesión,
 *     cada escuela solo ve lo suyo (RLS por school_id, como todas las tablas).
 *   - Dentro de la escuela, /api/datos solo manda a cada perfil los cursos que le tocan: la alumna o el alumno, los
 *     de su grupo; la familia, los de los grupos de sus hijas e hijos; la persona docente, los de sus materias.
 *   - Cursos y materiales los crean o cambian la persona docente que da esa materia a ese grupo, o la dirección.
 *     La familia y el alumnado solo leen.
 *   - Material en archivo (PDF o imagen, hasta 10 MB): sube en partes a «adjuntos» como las entregas del Mensaje 41
 *     y solo lo puede abrir quien ve el curso.
 */
import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { enEscuela, insertarFilas, type Cambio, type Operacion } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import type { Course, CourseMaterial, Database, Homework, Meta, Student, TableName } from '../../src/data/types'
import { firmaCoincide, PARTE_BASE64, primerosBytes, tipoBase } from '../../src/lib/entregas.js'
import { CICLO_CAMPUS } from '../../src/lib/usuariosCampus.js'
import { campusSoloLectura } from '../../src/lib/campusPrueba.js'
import { docenteDelCurso, MAX_NOMBRE_CURSO, revisarMaterial, TIPOS_MATERIAL, TOPE_MATERIAL } from '../../src/lib/campus.js'
import { incluyeCampus, PRODUCTO_PREDETERMINADO, type Producto } from '../../src/lib/productos.js'

const TABLAS_CAMPUS: TableName[] = ['courses', 'courseMaterials']
const parse = <T,>(d: unknown): T => (typeof d === 'string' ? JSON.parse(d) : d) as T
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/

const cambiosDe = (o: Operacion): Cambio[] => (o.op === 'lote' ? o.operaciones : o.op === 'reiniciar' ? [] : [o])

/** Sin sesión (demo pública): ¿la operación toca el campus? Entonces se rechaza. */
export function tocaCampus(o: Operacion): boolean {
  return cambiosDe(o).some(
    (c) =>
      c.op !== 'meta' &&
      (TABLAS_CAMPUS.includes(c.tabla) ||
        (c.tabla === 'homework' && ((c.op === 'insert' || c.op === 'upsert') ? c.filas.some((f) => 'courseId' in f) : c.op === 'update' && 'courseId' in c.cambios))),
  )
}

/** Datos sin nada del campus (demo pública): ni cursos, ni materiales, ni tareas de curso. */
export function sinCampus(db: Database): Database {
  return { ...db, courses: [], courseMaterials: [], homework: (db.homework ?? []).filter((h) => !h.courseId) }
}

/** Datos del campus que le tocan a cada perfil. La dirección (y el personal con rol, ya filtrado por área) los ve todos. */
export function filtrarCampus(db: Database, s: SesionPublica): Database {
  const tipo = s.perfil?.tipo
  if (!tipo || tipo === 'administrador') return db
  const persona = s.perfil!.referencia
  const cursos = db.courses ?? []
  let visibles: Course[]
  if (tipo === 'docente') visibles = cursos.filter((c) => docenteDelCurso(db, c, persona))
  else {
    const grupos = new Set(db.students.filter((a) => (tipo === 'alumno' ? a.id === persona : a.guardianIds.includes(persona))).map((a) => a.groupId))
    visibles = cursos.filter((c) => grupos.has(c.groupId))
  }
  const ids = new Set(visibles.map((c) => c.id))
  return {
    ...db,
    courses: visibles,
    courseMaterials: (db.courseMaterials ?? []).filter((m) => ids.has(m.courseId)),
    homework: db.homework.filter((h) => !h.courseId || ids.has(h.courseId)),
  }
}

// ───────────── Mensaje 51: escuelas con solo el campus (filtrado por producto en el servidor) ─────────────

/**
 * Lista permitida: las únicas tablas que /api/datos entrega (GET) y deja cambiar (POST) a una escuela cuyo producto
 * efectivo es «campus». Todo lo demás llega vacío (misma forma, arreglos vacíos) y cualquier cambio se rechaza con
 * 403 + bitácora, aunque el rol lo permitiría. El Mensaje 52 (lista de usuarios propia del campus) agrega aquí sus
 * tablas. Por qué va cada una (verificado leyendo AulaVirtual.tsx, EntregaTarea.tsx, src/lib/campus.ts,
 * src/lib/scope.ts, src/lib/profile.ts y RolesPersonal.tsx):
 *   Contenido del campus
 *   - courses, courseMaterials: los cursos y sus materiales.
 *   - homework: SOLO las tareas de curso (con courseId); las de «Tareas» de gestión se quitan.
 *   - homeworkSubmissions: SOLO las entregas de esas tareas (estado, revisión y calificación en el aula).
 *   Datos de referencia que el aula necesita para funcionar y mostrar nombres
 *   - groups: nombre del grupo (groupLabel) y su ciclo al crear un curso.
 *   - grades, carreras: groupLabel («1° A», carrera en universidad) y levelOfGroup (escala 5–10 o logro 1–4).
 *   - subjects: nombre y color de la materia del curso (subjectName, SubjectTag).
 *   - teachers: quién da el curso (teacherName) y el perfil de la persona docente.
 *   - assignments: a qué docente le toca cada materia y grupo (docenteDelCurso, opciones al crear un curso).
 *   - students: alumnado del grupo (lista de entregas, cursos de la alumna o el alumno y de sus familias).
 *   - guardians: perfil de la familia (nombre y avatar en «Mi perfil»).
 *   - staff, staffRoles, roleAssignments: personal propio de la escuela, perfil de la dirección y la pantalla
 *     «Usuarios y roles», que es parte del producto campus (RUTAS_SOLO_CAMPUS).
 * Lo que NO va (llega vacío): ciclos y periodos, calificaciones oficiales y cierres, asistencia, pagos y facturación,
 * avisos y comunicación, entradas, novedades, chat, bitácora, aulas y horarios.
 */
export const TABLAS_CAMPUS_PRODUCTO: readonly TableName[] = [
  'courses',
  'courseMaterials',
  'homework',
  'homeworkSubmissions',
  'groups',
  'grades',
  'carreras',
  'subjects',
  'teachers',
  'assignments',
  'students',
  'guardians',
  'staff',
  'staffRoles',
  'roleAssignments',
]

/** Claves de la configuración (meta) que son de gestión: cobro, banco, CFDI, Conekta y lugares de entrada. */
const META_GESTION: (keyof Meta)[] = ['bank', 'cobro', 'cfdiConfig', 'conekta', 'checkinPlaces']

const esSoloCampus = (s: SesionPublica) => s.escuela.producto === 'campus'

/**
 * GET /api/datos de una escuela con solo el campus: solo la lista permitida (tareas y entregas, solo las de curso).
 * La configuración llega sin datos bancarios, cobro ni Conekta, y con los datos fiscales en blanco (misma forma).
 * Se aplica después de filtrarCampus (que necesita la base completa para saber qué cursos le tocan a cada perfil).
 */
export function soloProductoCampus(db: Database): Database {
  const out = { ...db } as Record<string, unknown>
  for (const [t, v] of Object.entries(db)) if (t !== 'meta' && Array.isArray(v) && !TABLAS_CAMPUS_PRODUCTO.includes(t as TableName)) out[t] = []
  const tareas = (db.homework ?? []).filter((h) => h.courseId)
  const ids = new Set(tareas.map((h) => h.id))
  out.homework = tareas
  out.homeworkSubmissions = (db.homeworkSubmissions ?? []).filter((e) => ids.has(e.homeworkId))
  if (db.meta) {
    const resto = { ...db.meta }
    delete resto.bank
    delete resto.cobro
    delete resto.conekta
    delete resto.checkinPlaces
    // Mensaje 52: el ciclo de los grupos nuevos (el activo); si la escuela no tiene, el que crea el servidor.
    resto.cicloCampus = cicloActivoDe(db) ?? CICLO_CAMPUS
    out.meta = { ...resto, ...(resto.cfdiConfig ? { cfdiConfig: { ...resto.cfdiConfig, rfcEmisor: '', razonSocial: '', regimenFiscal: '' } } : {}) }
  }
  return out as Database
}

// ───────────── Mensaje 52: grupos de una escuela con solo el campus (ciclo asignado por el servidor) ─────────────

/**
 * Un grupo necesita `cycleId`, pero los ciclos no viajan a una escuela con solo el campus (no son parte del campus).
 * Decisión: el servidor es el dueño del ciclo. Toda escuela nace con su ciclo activo (registrarEscuela →
 * datosEscuelaNueva); el GET le dice a la app cuál es en `meta.cicloCampus`, y al guardar un grupo el servidor
 * IGNORA el `cycleId` que mande la app y pone el del ciclo activo. Si la escuela no tuviera ciclo activo, el
 * servidor crea uno («Ciclo del campus», id fijo CICLO_CAMPUS) en el mismo lote. Así `cycles` sigue fuera de la
 * lista permitida y la app no puede crear ni cambiar ciclos.
 */
export { CICLO_CAMPUS }
const cicloActivoDe = (db: Pick<Database, 'cycles'>): string | undefined =>
  [...(db.cycles ?? [])].filter((c) => c.active).sort((a, b) => b.startDate.localeCompare(a.startDate))[0]?.id

/** Solo campus: fija el ciclo de los grupos que se crean (y agrega el ciclo si falta). Con gestión no cambia nada. */
export async function asignarCicloCampus(db: Ejecutor, s: SesionPublica, o: Operacion, ahora: Date): Promise<Operacion> {
  if (!esSoloCampus(s)) return o
  const grupos = cambiosDe(o).filter((c) => c.op !== 'meta' && c.tabla === 'groups' && (c.op === 'insert' || c.op === 'upsert'))
  if (grupos.length === 0) return o
  const [f] = await enEscuela(db, s.escuela.id, [
    { text: `select id from "cycles" where school_id = $1 and data->>'active' = 'true' order by data->>'startDate' desc limit 1`, params: [s.escuela.id] },
  ])
  let ciclo = f?.[0]?.id ? String(f[0].id) : null
  const extra: Cambio[] = []
  if (!ciclo) {
    ciclo = CICLO_CAMPUS
    const y = ahora.getUTCMonth() >= 7 ? ahora.getUTCFullYear() : ahora.getUTCFullYear() - 1
    extra.push({ op: 'upsert', tabla: 'cycles', filas: [{ id: ciclo, name: 'Ciclo del campus', startDate: `${y}-08-01`, endDate: `${y + 1}-07-31`, active: true } as { id: string }] })
  }
  for (const c of grupos) if (c.op === 'insert' || c.op === 'upsert') c.filas = c.filas.map((g) => ({ ...g, cycleId: ciclo }))
  if (extra.length === 0) return o
  return { op: 'lote', operaciones: [...extra, ...(o.op === 'lote' ? o.operaciones : [o as Cambio])] }
}

// ───────────── Mensaje 59: escuelas con solo la gestión (espejo del Mensaje 51) ─────────────

/** Producto efectivo de la sesión. Sin derecho guardado (escuelas de antes del Mensaje 48): «base», como en la app. */
export const productoDeSesion = (s: SesionPublica): Producto => s.escuela.producto ?? PRODUCTO_PREDETERMINADO

/** ¿La escuela contrató solo la gestión? (producto «base», o sin derecho guardado). */
const esSinCampus = (s: SesionPublica) => !incluyeCampus(productoDeSesion(s))

/**
 * Lo exclusivo del campus, que una escuela con solo la gestión no recibe ni escribe (espejo de TABLAS_CAMPUS_PRODUCTO):
 *   - courses, courseMaterials: completas.
 *   - homework: SOLO las tareas de curso (con courseId); las de «Tareas» de gestión siguen igual.
 *   - homeworkSubmissions: SOLO las entregas de esas tareas de curso.
 *   - meta.cicloCampus: lo agrega el servidor solo para «campus»; nunca se guarda.
 * Todo lo demás (incluidas las tablas de referencia que comparte con el aula) es de la gestión y no cambia.
 */
export const TABLAS_SOLO_CAMPUS: readonly TableName[] = TABLAS_CAMPUS
const META_CAMPUS: (keyof Meta)[] = ['cicloCampus']

/** GET /api/datos de una escuela con solo la gestión: lo mismo de siempre, sin cursos, materiales ni tareas de curso. */
export function soloProductoBase(db: Database): Database {
  const tareas = (db.homework ?? []).filter((h) => !h.courseId)
  const ids = new Set(tareas.map((h) => h.id))
  const out: Database = { ...db, courses: [], courseMaterials: [], homework: tareas, homeworkSubmissions: (db.homeworkSubmissions ?? []).filter((e) => ids.has(e.homeworkId)) }
  if (db.meta && 'cicloCampus' in db.meta) {
    const { cicloCampus: _c, ...resto } = db.meta
    void _c
    out.meta = resto
  }
  return out
}

/** Datos que recibe la sesión según su producto: «campus» solo el campus; «base» sin el campus; «ambos» todo, como siempre. */
export const filtrarProducto = (db: Database, s: SesionPublica): Database => (esSoloCampus(s) ? soloProductoCampus(db) : esSinCampus(s) ? soloProductoBase(db) : db)

/** Texto del 403 de /api/datos cuando el cambio no es parte del producto contratado. */
export const errorProducto = (s: SesionPublica): string =>
  esSoloCampus(s)
    ? 'Tu escuela contrató solo el campus virtual: este cambio no es parte del campus. El intento quedó en la bitácora.'
    : 'Tu escuela no tiene contratado el campus virtual: este cambio es del campus. El intento quedó en la bitácora.'

/**
 * POST /api/datos de una escuela con solo la gestión: rechaza cualquier cambio a cursos, materiales o tareas de curso
 * (aunque el rol lo permitiría, incluida la dirección). Espejo de la revisión de «campus» de revisarProducto.
 */
async function revisarProductoBase(db: Ejecutor, s: SesionPublica, o: Operacion): Promise<string | null> {
  for (const c of cambiosDe(o)) {
    if (c.op === 'meta') {
      const claves = [...Object.keys(c.cambios), ...(c.quitar ?? [])]
      if (claves.some((k) => META_CAMPUS.includes(k as keyof Meta))) return 'Intentó cambiar la configuración del campus virtual sin tenerlo contratado'
      continue
    }
    if (TABLAS_SOLO_CAMPUS.includes(c.tabla)) return `Intentó cambiar «${c.tabla}», que es del campus virtual, sin tenerlo contratado`
    if (c.tabla === 'homework') {
      if (c.op === 'insert' || c.op === 'upsert') {
        if ((c.filas as Homework[]).some((f) => 'courseId' in f && f.courseId !== undefined && f.courseId !== null)) return 'Intentó dejar una tarea en un curso del campus virtual sin tenerlo contratado'
      } else if (c.op === 'update' || c.op === 'remove') {
        const actual = await fila<Homework>(db, s.escuela.id, 'homework', c.id)
        if (actual?.courseId) return 'Intentó cambiar una tarea del campus virtual sin tenerlo contratado'
        if (c.op === 'update' && 'courseId' in c.cambios && c.cambios.courseId) return 'Intentó mover una tarea a un curso del campus virtual sin tenerlo contratado'
      }
    }
  }
  return null
}

/**
 * POST /api/datos según el producto. Con solo el campus: rechaza cualquier cambio fuera de la lista permitida (aunque el
 * rol lo permitiría, incluida la dirección). Las tareas solo si son de curso. La bitácora acepta la anotación que hace
 * la app después de cada acción (solo insertar, como en roles.ts). Devuelve el motivo del rechazo o null.
 */
export async function revisarProducto(db: Ejecutor, s: SesionPublica, o: Operacion): Promise<string | null> {
  // Mensaje 59: el espejo, solo la gestión sin nada del campus. «ambos» no cambia.
  if (esSinCampus(s)) return revisarProductoBase(db, s, o)
  if (!esSoloCampus(s)) return null
  for (const c of cambiosDe(o)) {
    if (c.op === 'meta') {
      const claves = [...Object.keys(c.cambios), ...(c.quitar ?? [])]
      if (claves.some((k) => META_GESTION.includes(k as keyof Meta))) return 'Intentó cambiar la configuración de gestión (cobro, banco o CFDI) con solo el campus contratado'
      continue
    }
    if (c.tabla === 'audit' && c.op === 'insert') continue
    if (!TABLAS_CAMPUS_PRODUCTO.includes(c.tabla)) return `Intentó cambiar «${c.tabla}», que no es parte del campus, con solo el campus contratado`
    // Mensaje 52: el ciclo de un grupo lo pone el servidor (asignarCicloCampus); no se cambia desde la app.
    if (c.tabla === 'groups' && c.op === 'update' && ('cycleId' in c.cambios || c.quitar?.includes('cycleId'))) return 'Intentó cambiar el ciclo de un grupo con solo el campus contratado'
    if (c.tabla === 'homework') {
      if (c.op === 'insert' || c.op === 'upsert') {
        if ((c.filas as Homework[]).some((f) => !f.courseId)) return 'Intentó dejar una tarea fuera de un curso con solo el campus contratado'
      } else if (c.op === 'update' || c.op === 'remove') {
        const actual = await fila<Homework>(db, s.escuela.id, 'homework', c.id)
        if (actual && !actual.courseId) return 'Intentó cambiar una tarea que no es del campus con solo el campus contratado'
        if (c.op === 'update' && (('courseId' in c.cambios && !c.cambios.courseId) || c.quitar?.includes('courseId'))) return 'Intentó sacar una tarea de su curso con solo el campus contratado'
      }
    }
  }
  return null
}

async function fila<T>(db: Ejecutor, escuela: string, tabla: string, id: string): Promise<T | null> {
  const [f] = await enEscuela(db, escuela, [{ text: `select data from "${tabla}" where school_id = $1 and id = $2`, params: [escuela, id] }])
  const d = f?.[0]?.data
  return d ? parse<T>(d) : null
}

/** ¿La persona docente da esa materia a ese grupo? (o es quien creó el curso, salvo `soloAsignacion` al crearlo) */
async function esDocenteDelCurso(db: Ejecutor, escuela: string, teacherId: string, c: Pick<Course, 'teacherId' | 'groupId' | 'subjectId'>, soloAsignacion = false): Promise<boolean> {
  if (!soloAsignacion && c.teacherId === teacherId) return true
  const [f] = await enEscuela(db, escuela, [
    {
      text: `select 1 from "assignments" where school_id = $1 and data->>'teacherId' = $2 and data->>'groupId' = $3 and data->>'subjectId' = $4 limit 1`,
      params: [escuela, teacherId, c.groupId, c.subjectId],
    },
  ])
  return (f?.length ?? 0) > 0
}

/** ¿Puede esta sesión cambiar el curso? La dirección (con «Tareas» si tiene rol) o la persona docente del curso. */
async function puedeCambiarCurso(db: Ejecutor, s: SesionPublica, c: Pick<Course, 'teacherId' | 'groupId' | 'subjectId'>, alCrear = false): Promise<boolean> {
  if (s.perfil?.tipo === 'administrador') return true
  if (s.perfil?.tipo !== 'docente') return false
  return esDocenteDelCurso(db, s.escuela.id, s.perfil.referencia, c, alCrear)
}

/**
 * Revisa los cambios al campus que llegan por /api/datos con sesión. Devuelve el motivo del rechazo o null.
 * (El personal con rol ya pasó por la revisión de su área «Tareas» en roles.ts.)
 */
export async function revisarCampus(db: Ejecutor, s: SesionPublica, o: Operacion): Promise<string | null> {
  const tipo = s.perfil?.tipo
  const escuela = s.escuela.id
  for (const c of cambiosDe(o)) {
    if (c.op === 'meta') continue
    if (c.tabla === 'courses') {
      if (tipo === 'familia' || tipo === 'alumno') return 'Intentó cambiar un curso del campus sin ser docente ni de la dirección'
      if (c.op === 'insert' || c.op === 'upsert') {
        for (const f of c.filas as Course[]) {
          if (!texto(f.name, MAX_NOMBRE_CURSO) || !f.groupId || !f.subjectId || !f.teacherId || !f.cycleId) return 'Intentó guardar un curso incompleto'
          if (tipo === 'docente' && f.teacherId !== s.perfil!.referencia) return 'Intentó crear un curso a nombre de otra persona docente'
          if (!(await puedeCambiarCurso(db, s, f, true))) return 'Intentó crear un curso de una materia o grupo que no imparte'
        }
      } else if (c.op === 'update' || c.op === 'remove') {
        const actual = await fila<Course>(db, escuela, 'cursos', c.id)
        if (!actual) return null // El lote falla solo (registro inexistente).
        if (!(await puedeCambiarCurso(db, s, actual))) return 'Intentó cambiar un curso que no es suyo'
        if (c.op === 'update' && tipo === 'docente' && Object.keys(c.cambios).some((k) => k !== 'name' && k !== 'description')) return 'Intentó cambiar el grupo, la materia o la persona docente de un curso'
        if (c.op === 'remove') {
          const [m] = await enEscuela(db, escuela, [
            { text: `select (select count(*) from "materiales_curso" where school_id = $1 and data->>'courseId' = $2)::int + (select count(*) from "homework" where school_id = $1 and data->>'courseId' = $2)::int as n`, params: [escuela, c.id] },
          ])
          if (Number(m?.[0]?.n ?? 0) > 0) return 'Intentó borrar un curso que tiene materiales o tareas'
        }
      }
    }
    if (c.tabla === 'courseMaterials') {
      if (tipo === 'familia' || tipo === 'alumno') return 'Intentó cambiar un material del campus sin ser docente ni de la dirección'
      const nuevo = c.op === 'insert' || c.op === 'upsert'
      const filas: CourseMaterial[] = nuevo ? (c.filas as CourseMaterial[]) : []
      for (const f of filas) {
        if (f.file) return 'Intentó registrar un archivo de material sin subirlo'
        const motivo = revisarMaterial(f)
        if (motivo) return `Intentó guardar un material no válido: ${motivo}`
      }
      // Un material en archivo se borra con «campus-material-borrar» (así su archivo se va con él).
      if (c.op === 'remove' || c.op === 'update') {
        const actual = await fila<CourseMaterial>(db, escuela, 'materiales_curso', c.id)
        if (actual?.file && c.op === 'remove') return 'Intentó borrar un material en archivo sin su archivo'
        if (c.op === 'update' && Object.keys(c.cambios).some((k) => !['title', 'text', 'url'].includes(k))) return 'Intentó cambiar el tipo o el archivo de un material'
        if (actual) filas.push(actual)
      }
      for (const f of filas) {
        const curso = await fila<Course>(db, escuela, 'cursos', f.courseId)
        if (!curso) return 'Intentó agregar material a un curso que no existe'
        if (!(await puedeCambiarCurso(db, s, curso))) return 'Intentó cambiar el material de un curso que no es suyo'
      }
    }
    if (c.tabla === 'homework') {
      // Tareas de un curso: solo en el curso de quien la deja, con su mismo grupo y materia.
      const filas: Homework[] = c.op === 'insert' || c.op === 'upsert' ? (c.filas as Homework[]).filter((f) => f.courseId) : []
      for (const f of filas) {
        const curso = await fila<Course>(db, escuela, 'cursos', f.courseId!)
        if (!curso) return 'Intentó dejar una tarea en un curso que no existe'
        if (curso.groupId !== f.groupId || curso.subjectId !== f.subjectId) return 'Intentó dejar una tarea de otro grupo o materia en un curso'
        if (!(await puedeCambiarCurso(db, s, curso))) return 'Intentó dejar una tarea en un curso que no es suyo'
      }
      if (c.op === 'update' && 'courseId' in c.cambios) return 'Intentó mover una tarea de curso'
    }
  }
  return null
}

// ───────────── Material en archivo (PDF o imagen) ─────────────

export async function cursoQueCambia(db: Ejecutor, s: SesionPublica, cursoId: string): Promise<Course> {
  const curso = cursoId ? await fila<Course>(db, s.escuela.id, 'cursos', cursoId) : null
  if (!curso) throw new ErrorCuenta(404, 'No se encontró el curso.')
  if (!(await puedeCambiarCurso(db, s, curso))) throw new ErrorCuenta(403, 'Solo la maestra o el maestro del curso, o la dirección, pueden agregar materiales.')
  return curso
}

/** Paso 1: revisa curso, tipo y tamaño declarado y aparta su lugar en «adjuntos». */
export async function iniciarMaterial(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ id: string; parte: number }> {
  await cursoQueCambia(db, s, texto(cuerpo.cursoId, 80))
  const tipo = tipoBase(texto(cuerpo.tipo, 120))
  const tamano = Number(cuerpo.tamano)
  if (!TIPOS_MATERIAL.includes(tipo)) throw new ErrorCuenta(400, 'El material en archivo debe ser un PDF o una imagen (JPG, PNG o WebP).')
  if (!Number.isFinite(tamano) || tamano <= 0) throw new ErrorCuenta(400, 'El archivo está vacío.')
  if (tamano > TOPE_MATERIAL) throw new ErrorCuenta(413, 'El archivo pesa más de 10 MB. Para un video, pega su enlace de YouTube o Drive.')
  const nombre = texto(cuerpo.nombre, 120) || 'material'
  const persona = s.perfil?.referencia ?? s.usuario.id
  const id = `adj-${ahora.getTime().toString(36)}-${randomBytes(16).toString('hex')}`
  await enEscuela(db, s.escuela.id, [
    {
      text: `delete from "adjuntos" where school_id = $1 and persona_id = $2 and uso = 'material' and not completo and created_at < $3::timestamptz - interval '1 day'`,
      params: [s.escuela.id, persona, ahora.toISOString()],
    },
    {
      text: `insert into "adjuntos" (school_id, id, usuario_id, persona_id, nombre, tipo, tamano, datos, uso, completo, partes) values ($1, $2, $3, $4, $5, $6, $7, $8, 'material', false, 0)`,
      params: [s.escuela.id, id, s.usuario.id, persona, nombre, tipo, Math.round(tamano), `data:${tipo};base64,`],
    },
  ])
  return { id, parte: PARTE_BASE64 }
}

/** Paso 2: agrega una parte, en orden, sin pasar del tope. */
export async function parteMaterial(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>): Promise<{ partes: number }> {
  const id = texto(cuerpo.id, 80)
  const indice = Number(cuerpo.indice)
  const datos = typeof cuerpo.datos === 'string' ? cuerpo.datos : ''
  const persona = s.perfil?.referencia ?? s.usuario.id
  if (!id || !Number.isInteger(indice) || indice < 0) throw new ErrorCuenta(400, 'Falta la parte del archivo.')
  if (!datos || datos.length > PARTE_BASE64 || !BASE64.test(datos)) throw new ErrorCuenta(400, 'Una parte del archivo llegó dañada. Vuelve a intentarlo.')
  const [f] = await enEscuela(db, s.escuela.id, [
    { text: `select tipo from "adjuntos" where school_id = $1 and id = $2 and persona_id = $3 and uso = 'material' and not completo`, params: [s.escuela.id, id, persona] },
  ])
  const a = f?.[0]
  if (!a) throw new ErrorCuenta(404, 'No se encontró el archivo que estabas subiendo. Vuelve a elegirlo.')
  const maximo = `data:${String(a.tipo)};base64,`.length + Math.ceil(TOPE_MATERIAL / 3) * 4
  const [r] = await enEscuela(db, s.escuela.id, [
    {
      text: `update "adjuntos" set datos = datos || $4, partes = partes + 1
where school_id = $1 and id = $2 and persona_id = $3 and uso = 'material' and not completo and partes = $5 and length(datos) + length($4) <= $6 returning partes`,
      params: [s.escuela.id, id, persona, datos, indice, maximo],
    },
  ])
  const n = r?.[0]?.partes
  if (n === undefined) throw new ErrorCuenta(413, 'El archivo pesa más de 10 MB o llegó en desorden. Vuelve a elegirlo.')
  return { partes: Number(n) }
}

/** Paso 3: revisa el archivo completo (tamaño real y primeros bytes) y guarda el material en el curso. */
export async function terminarMaterial(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ahora: Date): Promise<CourseMaterial> {
  const curso = await cursoQueCambia(db, s, texto(cuerpo.cursoId, 80))
  const titulo = texto(cuerpo.titulo, 160)
  if (!titulo) throw new ErrorCuenta(400, 'Escribe el título del material.')
  const adjuntoId = texto(cuerpo.adjuntoId, 80)
  const persona = s.perfil?.referencia ?? s.usuario.id
  const [f] = await enEscuela(db, s.escuela.id, [
    {
      text: `select nombre, tipo, completo, length(datos) as n, substr(datos, 1, 200) as ini, right(datos, 2) as fin from "adjuntos" where school_id = $1 and id = $2 and persona_id = $3 and uso = 'material'`,
      params: [s.escuela.id, adjuntoId, persona],
    },
  ])
  const a = f?.[0]
  if (!a || a.completo) throw new ErrorCuenta(404, 'No se encontró el archivo del material. Vuelve a elegirlo.')
  const tipo = String(a.tipo)
  const prefijo = `data:${tipo};base64,`
  const ini = String(a.ini ?? '')
  const largo = Number(a.n) - prefijo.length
  const fin = String(a.fin ?? '')
  const tamano = largo > 0 ? Math.floor((largo * 3) / 4) - (fin.endsWith('==') ? 2 : fin.endsWith('=') ? 1 : 0) : 0
  let cabecera: Uint8Array = new Uint8Array()
  try {
    if (ini.startsWith(prefijo) && largo > 0) cabecera = primerosBytes(ini.slice(prefijo.length))
  } catch {
    cabecera = new Uint8Array()
  }
  const motivo =
    tamano <= 0 ? 'El archivo está vacío.' : tamano > TOPE_MATERIAL ? 'El archivo pesa más de 10 MB.' : !firmaCoincide(tipo, cabecera) ? 'El contenido del archivo no corresponde a su tipo. Vuelve a elegirlo.' : null
  if (motivo) {
    await enEscuela(db, s.escuela.id, [{ text: `delete from "adjuntos" where school_id = $1 and id = $2`, params: [s.escuela.id, adjuntoId] }])
    throw new ErrorCuenta(tamano > TOPE_MATERIAL ? 413 : 400, motivo)
  }
  const material: CourseMaterial = {
    id: `mat-${ahora.getTime().toString(36)}-${randomBytes(4).toString('hex')}`,
    courseId: curso.id,
    title: titulo,
    kind: 'archivo',
    file: { attachmentId: adjuntoId, name: String(a.nombre), mimeType: tipo, size: tamano },
    createdAt: ahora.toISOString(),
    createdBy: persona,
  }
  await enEscuela(db, s.escuela.id, [
    { text: `update "adjuntos" set completo = true, tamano = $3 where school_id = $1 and id = $2`, params: [s.escuela.id, adjuntoId, tamano] },
    insertarFilas(s.escuela.id, 'courseMaterials', [material]),
  ])
  return material
}

/** ¿La sesión ve el curso? La dirección, su docente, su alumnado y las familias de su alumnado. */
async function veCurso(db: Ejecutor, s: SesionPublica, curso: Course): Promise<boolean> {
  const tipo = s.perfil?.tipo
  if (tipo === 'administrador') return true
  if (tipo === 'docente') return esDocenteDelCurso(db, s.escuela.id, s.perfil!.referencia, curso)
  if (tipo === 'alumno') return (await fila<Student>(db, s.escuela.id, 'students', s.perfil!.referencia))?.groupId === curso.groupId
  if (tipo === 'familia') {
    const [f] = await enEscuela(db, s.escuela.id, [
      { text: `select 1 from "students" where school_id = $1 and data->>'groupId' = $2 and data->'guardianIds' @> jsonb_build_array($3::text) limit 1`, params: [s.escuela.id, curso.groupId, s.perfil!.referencia] },
    ])
    return (f?.length ?? 0) > 0
  }
  return false
}

/** El archivo de un material, por partes (?parte=0,1,…), a quien ve el curso. */
export async function leerArchivoMaterial(db: Ejecutor, s: SesionPublica, materialId: string | null, parte: number) {
  const m = materialId ? await fila<CourseMaterial>(db, s.escuela.id, 'materiales_curso', materialId) : null
  if (!m?.file) throw new ErrorCuenta(404, 'No se encontró el archivo del material.')
  const curso = await fila<Course>(db, s.escuela.id, 'cursos', m.courseId)
  if (!curso || !(await veCurso(db, s, curso))) throw new ErrorCuenta(403, 'No puedes ver este material.')
  const prefijo = `data:${m.file.mimeType};base64,`.length
  const p = Number.isInteger(parte) && parte >= 0 ? parte : 0
  const [f] = await enEscuela(db, s.escuela.id, [
    {
      text: `select tipo, nombre, length(datos) as n, substr(datos, $3::int, $4::int) as trozo from "adjuntos" where school_id = $1 and id = $2 and uso = 'material' and completo`,
      params: [s.escuela.id, m.file.attachmentId, prefijo + 1 + p * PARTE_BASE64, PARTE_BASE64],
    },
  ])
  const a = f?.[0]
  if (!a) throw new ErrorCuenta(404, 'El archivo del material ya no está disponible.')
  const largo = Number(a.n) - prefijo
  return { nombre: String(a.nombre), tipo: String(a.tipo), tamano: m.file.size, partes: Math.max(1, Math.ceil(largo / PARTE_BASE64)), parte: p, datos: String(a.trozo ?? '') }
}

/** Al borrar un material en archivo, su archivo se borra con él (lo hace el servidor). */
export async function borrarMaterial(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>): Promise<{ ok: true }> {
  const m = await fila<CourseMaterial>(db, s.escuela.id, 'materiales_curso', texto(cuerpo.materialId, 80))
  if (!m) throw new ErrorCuenta(404, 'No se encontró el material.')
  await cursoQueCambia(db, s, m.courseId)
  await enEscuela(db, s.escuela.id, [
    { text: `delete from "materiales_curso" where school_id = $1 and id = $2`, params: [s.escuela.id, m.id] },
    ...(m.file ? [{ text: `delete from "adjuntos" where school_id = $1 and id = $2 and uso = 'material'`, params: [s.escuela.id, m.file.attachmentId] }] : []),
  ])
  return { ok: true }
}

// ───────────── Mensaje 54: campus en solo lectura al vencer la prueba de 30 días ─────────────

/**
 * POST /api/datos con el campus en solo lectura: devuelve el motivo para la bitácora si el cambio toca el campus.
 *   - Escuela que usa solo el campus (contratado así, o con la prueba de la gestión también vencida): todo cambio es
 *     del campus (cursos, materiales, tareas, sus listas de usuarios y su configuración). Solo pasa la anotación de
 *     la bitácora que la app hace al entrar (insertar en «audit»).
 *   - Escuela con gestión: solo se rechaza lo del campus (cursos, materiales y tareas de curso); la gestión sigue igual.
 */
export async function revisarCampusVencido(db: Ejecutor, s: SesionPublica, o: Operacion): Promise<string | null> {
  if (!campusSoloLectura(s)) return null
  const escuela = s.escuela.id
  const motivo = (que: string) => `Intentó ${que} con la prueba del campus vencida (solo lectura)`
  for (const c of cambiosDe(o)) {
    if (c.op !== 'meta' && c.tabla === 'audit' && c.op === 'insert') continue
    if (esSoloCampus(s)) return motivo(c.op === 'meta' ? 'cambiar la configuración' : `cambiar «${c.tabla}» del campus`)
    if (c.op === 'meta') continue
    if (TABLAS_CAMPUS.includes(c.tabla)) return motivo(c.tabla === 'courses' ? 'cambiar un curso del campus' : 'cambiar un material del campus')
    if (c.tabla !== 'homework') continue
    if (c.op === 'insert' || c.op === 'upsert') {
      if ((c.filas as Homework[]).some((f) => f.courseId)) return motivo('dejar una tarea en un curso del campus')
      if (c.op === 'upsert') for (const f of c.filas) if ((await fila<Homework>(db, escuela, 'homework', f.id))?.courseId) return motivo('cambiar una tarea del campus')
    } else if (c.op === 'update' || c.op === 'remove') {
      if (c.op === 'update' && 'courseId' in c.cambios) return motivo('mover una tarea al campus')
      if ((await fila<Homework>(db, escuela, 'homework', c.id))?.courseId) return motivo(c.op === 'remove' ? 'borrar una tarea del campus' : 'cambiar una tarea del campus')
    }
  }
  return null
}
