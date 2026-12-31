/**
 * Entrega de tareas (Mensaje 41), lo que hace el servidor:
 *   - Recibir el archivo de una entrega en partes (una petición a Vercel no pasa de 4.5 MB) y guardarlo en
 *     «adjuntos», con el tope de su formato (foto 5 MB, audio 10 MB, video 25 MB, archivo 10 MB).
 *   - Al entregar, revisar otra vez el tipo real del archivo (sus primeros bytes), el tope y que la tarea
 *     acepte ese formato; registrar quién entregó (la alumna o el alumno, o su familia) y la versión.
 *   - Marcar una entrega como revisada con comentario (la persona docente de la tarea o la escuela).
 *   - Entregar el archivo en partes a quien puede verlo; borrar una entrega solo la administración (con bitácora).
 * Las entregas nunca pasan por /api/datos: ahí se rechaza cualquier cambio a «homeworkSubmissions».
 */
import { randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { enEscuela, insertarFilas } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import type { AuditEntry, FormatoEntrega, Group, Homework, HomeworkSubmission, SchoolGrade, Student } from '../../src/data/types'
import { MENSAJE_CAMPUS_VENCIDO } from '../../src/lib/campusPrueba.js'
import { redondearCalificacion, revisarCalificacion } from '../../src/lib/campus.js'
import { FORMATOS, MAX_TEXTO, PARTE_BASE64, primerosBytes, revisarArchivo, TIPOS, TOPES, tipoBase, type FormatoArchivo } from '../../src/lib/entregas.js'

/** Quién pide. En la demo pública (sin sesión) la app dice con qué persona del Colegio Demo entró. */
export interface QuienEntrega {
  escuela: string
  demo: boolean
  rol: 'admin' | 'docente' | 'familia' | 'alumno'
  personaId: string
  nombre: string
  usuarioId: string | null
  /** Administración de la escuela sin rol limitado (la única que puede borrar una entrega). */
  administradora: boolean
  /** Mensaje 115: personal cuyo rol solo consulta «Tareas»: ve las entregas, no las revisa. */
  soloConsulta?: boolean
  /** Mensaje 51: la escuela contrató solo el campus; solo existen las tareas de curso. */
  soloCampus?: boolean
  /** Mensaje 54: la prueba del campus venció: sus tareas se consultan, pero no se entregan, revisan ni borran. */
  campusSoloLectura?: boolean
  /** Anota en la bitácora un intento rechazado (solo con sesión). */
  anotar?: (motivo: string) => Promise<void>
  /** Mensaje 59 (espejo): la escuela no tiene el campus («base»); las tareas de curso no existen para ella. */
  sinCampus?: boolean
}

const json = (v: unknown) => JSON.stringify(v)
const parse = <T,>(d: unknown): T => (typeof d === 'string' ? JSON.parse(d) : d) as T
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/

async function fila<T>(db: Ejecutor, escuela: string, tabla: string, id: string): Promise<T | null> {
  const [f] = await enEscuela(db, escuela, [{ text: `select data from "${tabla}" where school_id = $1 and id = $2`, params: [escuela, id] }])
  const d = f?.[0]?.data
  return d ? parse<T>(d) : null
}

/**
 * Mensaje 51: con solo el campus, una tarea que no es de curso no existe para esta escuela (como en /api/datos).
 * Mensaje 59 (espejo): sin el campus, una tarea de curso tampoco existe.
 */
function exigirDelProducto(q: QuienEntrega, tarea: Homework | null): void {
  if (q.soloCampus && tarea && !tarea.courseId) throw new ErrorCuenta(404, 'No se encontró la tarea.')
  if (q.sinCampus && tarea?.courseId) throw new ErrorCuenta(404, 'No se encontró la tarea.')
}

/** Mensaje 54: con el campus en solo lectura, una tarea de curso no se entrega, ni se revisa, ni se borra su entrega (403 + bitácora). */
async function exigirCampusEscribible(q: QuienEntrega, tarea: Homework | null, que: string): Promise<void> {
  if (!q.campusSoloLectura || !tarea?.courseId) return
  await q.anotar?.(`Intentó ${que} con la prueba del campus vencida (solo lectura)`)
  throw new ErrorCuenta(403, MENSAJE_CAMPUS_VENCIDO, { campus: 'solo-lectura' })
}

async function tareaYAlumno(db: Ejecutor, q: QuienEntrega, tareaId: string, alumnoId: string): Promise<{ tarea: Homework; alumno: Student }> {
  const [tarea, alumno] = await Promise.all([fila<Homework>(db, q.escuela, 'homework', tareaId), fila<Student>(db, q.escuela, 'students', alumnoId)])
  if (!tarea) throw new ErrorCuenta(404, 'No se encontró la tarea.')
  exigirDelProducto(q, tarea)
  await exigirCampusEscribible(q, tarea, 'entregar una tarea del campus')
  if (!alumno) throw new ErrorCuenta(404, 'No se encontró a la alumna o al alumno.')
  return { tarea, alumno }
}

/** La alumna o el alumno por sí; la familia (mamá, papá o tutor registrado) por su hija o hijo. */
function exigirQuienEntrega(q: QuienEntrega, alumno: Student, tarea?: Homework): 'alumno' | 'familia' {
  if (q.rol === 'alumno' && alumno.id === q.personaId) return 'alumno'
  // Mensaje 47: en el campus virtual la familia solo consulta; la tarea del curso la entrega la alumna o el alumno.
  if (q.rol === 'familia' && tarea?.courseId) throw new ErrorCuenta(403, 'Las tareas del campus virtual las entrega la alumna o el alumno con su cuenta. La familia puede consultarlas.')
  if (q.rol === 'familia' && alumno.guardianIds.includes(q.personaId)) return 'familia'
  throw new ErrorCuenta(403, 'Solo la alumna o el alumno, o su familia, pueden entregar esta tarea.')
}

async function esDocenteDe(db: Ejecutor, q: QuienEntrega, tarea: Homework): Promise<boolean> {
  if (q.rol !== 'docente') return false
  if (tarea.teacherId === q.personaId) return true
  const [f] = await enEscuela(db, q.escuela, [
    {
      text: `select 1 from "assignments" where school_id = $1 and data->>'teacherId' = $2 and data->>'groupId' = $3 and data->>'subjectId' = $4 limit 1`,
      params: [q.escuela, q.personaId, tarea.groupId, tarea.subjectId],
    },
  ])
  return (f?.length ?? 0) > 0
}

const esFormato = (v: unknown): v is FormatoEntrega => typeof v === 'string' && (FORMATOS as string[]).includes(v)
const esFormatoArchivo = (v: unknown): v is FormatoArchivo => esFormato(v) && v !== 'texto'

function exigirFormato(tarea: Homework, formato: unknown): FormatoEntrega {
  if (!esFormato(formato)) throw new ErrorCuenta(400, 'Elige cómo vas a entregar.')
  const permitidos = tarea.formats ?? []
  if (permitidos.length === 0) throw new ErrorCuenta(400, 'Esta tarea se entrega en clase, no en línea.')
  if (!permitidos.includes(formato)) throw new ErrorCuenta(400, 'Esta tarea no acepta ese formato de entrega.')
  if (tarea.closed) throw new ErrorCuenta(409, 'La maestra o el maestro ya cerró las entregas de esta tarea.')
  return formato
}

/** Paso 1 de un archivo: revisa tarea, formato, tipo y tamaño declarado, y aparta su lugar en «adjuntos». */
export async function iniciarArchivo(db: Ejecutor, q: QuienEntrega, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ id: string; parte: number }> {
  const { tarea, alumno } = await tareaYAlumno(db, q, texto(cuerpo.tareaId, 80), texto(cuerpo.alumnoId, 80))
  exigirQuienEntrega(q, alumno, tarea)
  const formato = exigirFormato(tarea, cuerpo.formato)
  if (!esFormatoArchivo(formato)) throw new ErrorCuenta(400, 'Una entrega de texto no lleva archivo.')
  const tipo = tipoBase(texto(cuerpo.tipo, 120))
  const tamano = Number(cuerpo.tamano)
  const motivo = revisarArchivo(formato, tipo, Number.isFinite(tamano) ? tamano : 0, null)
  if (motivo) throw new ErrorCuenta(tamano > TOPES[formato] ? 413 : 400, motivo)
  const nombre = texto(cuerpo.nombre, 120) || `entrega-${formato}`
  const id = `adj-${ahora.getTime().toString(36)}-${randomBytes(16).toString('hex')}`
  await enEscuela(db, q.escuela, [
    // Partes abandonadas de esta persona (más de un día sin terminar): se liberan.
    {
      text: `delete from "adjuntos" where school_id = $1 and persona_id = $2 and uso like 'entrega:%' and not completo and created_at < $3::timestamptz - interval '1 day'`,
      params: [q.escuela, q.personaId, ahora.toISOString()],
    },
    {
      text: `insert into "adjuntos" (school_id, id, usuario_id, persona_id, nombre, tipo, tamano, datos, uso, completo, partes) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, 0)`,
      params: [q.escuela, id, q.usuarioId, q.personaId, nombre, tipo, Math.round(tamano), `data:${tipo};base64,`, `entrega:${formato}`],
    },
  ])
  return { id, parte: PARTE_BASE64 }
}

/** Paso 2: agrega una parte (en orden). Nunca deja que lo guardado pase del tope del formato. */
export async function parteArchivo(db: Ejecutor, q: QuienEntrega, cuerpo: Record<string, unknown>): Promise<{ partes: number }> {
  const id = texto(cuerpo.id, 80)
  const indice = Number(cuerpo.indice)
  const datos = typeof cuerpo.datos === 'string' ? cuerpo.datos : ''
  if (!id || !Number.isInteger(indice) || indice < 0) throw new ErrorCuenta(400, 'Falta la parte del archivo.')
  if (!datos || datos.length > PARTE_BASE64 || !BASE64.test(datos)) throw new ErrorCuenta(400, 'Una parte del archivo llegó dañada. Vuelve a intentarlo.')
  const [f] = await enEscuela(db, q.escuela, [
    { text: `select uso, tipo from "adjuntos" where school_id = $1 and id = $2 and persona_id = $3 and not completo`, params: [q.escuela, id, q.personaId] },
  ])
  const a = f?.[0]
  if (!a) throw new ErrorCuenta(404, 'No se encontró el archivo que estabas subiendo. Vuelve a elegirlo.')
  const formato = String(a.uso).slice('entrega:'.length)
  if (!esFormatoArchivo(formato)) throw new ErrorCuenta(400, 'Ese archivo no es de una entrega.')
  const maximo = `data:${String(a.tipo)};base64,`.length + Math.ceil(TOPES[formato] / 3) * 4
  const [r] = await enEscuela(db, q.escuela, [
    {
      text: `update "adjuntos" set datos = datos || $4, partes = partes + 1
where school_id = $1 and id = $2 and persona_id = $3 and not completo and partes = $5 and length(datos) + length($4) <= $6 returning partes`,
      params: [q.escuela, id, q.personaId, datos, indice, maximo],
    },
  ])
  const n = r?.[0]?.partes
  if (n === undefined) throw new ErrorCuenta(413, `El archivo pesa más de lo permitido para ${formato} (${TOPES[formato] / 1024 / 1024} MB) o llegó en desorden. Vuelve a elegirlo.`)
  return { partes: Number(n) }
}

/** Paso 3: la entrega. Con archivo, se revisa el archivo completo (tamaño real y primeros bytes). */
export async function entregar(db: Ejecutor, q: QuienEntrega, cuerpo: Record<string, unknown>, ahora: Date, hoy: string): Promise<HomeworkSubmission> {
  const { tarea, alumno } = await tareaYAlumno(db, q, texto(cuerpo.tareaId, 80), texto(cuerpo.alumnoId, 80))
  const rol = exigirQuienEntrega(q, alumno, tarea)
  const formato = exigirFormato(tarea, cuerpo.formato)
  const consultas: Consulta[] = []
  let file: HomeworkSubmission['file']
  let textoEntrega: string | undefined
  if (formato === 'texto') {
    textoEntrega = typeof cuerpo.texto === 'string' ? cuerpo.texto.trim() : ''
    if (!textoEntrega) throw new ErrorCuenta(400, 'Escribe tu respuesta antes de entregar.')
    if (textoEntrega.length > MAX_TEXTO) throw new ErrorCuenta(400, `La respuesta pasa de ${MAX_TEXTO} caracteres. Acórtala o entrégala como archivo si la tarea lo permite.`)
  } else {
    const adjuntoId = texto(cuerpo.adjuntoId, 80)
    const [f] = await enEscuela(db, q.escuela, [
      {
        text: `select nombre, tipo, uso, completo, length(datos) as n, substr(datos, 1, 200) as ini, right(datos, 2) as fin from "adjuntos" where school_id = $1 and id = $2 and persona_id = $3`,
        params: [q.escuela, adjuntoId, q.personaId],
      },
    ])
    const a = f?.[0]
    if (!a || a.completo) throw new ErrorCuenta(404, 'No se encontró el archivo de la entrega. Vuelve a elegirlo.')
    if (a.uso !== `entrega:${formato}`) throw new ErrorCuenta(400, 'El archivo no corresponde al formato elegido.')
    const tipo = String(a.tipo)
    const prefijo = `data:${tipo};base64,`
    const ini = String(a.ini ?? '')
    const largo = Number(a.n) - prefijo.length
    const fin = String(a.fin ?? '')
    const tamano = largo > 0 ? Math.floor((largo * 3) / 4) - (fin.endsWith('==') ? 2 : fin.endsWith('=') ? 1 : 0) : 0
    let cabecera: Uint8Array | null = null
    try {
      cabecera = ini.startsWith(prefijo) && largo > 0 ? primerosBytes(ini.slice(prefijo.length)) : new Uint8Array()
    } catch {
      cabecera = new Uint8Array()
    }
    const motivo = !(TIPOS[formato] as string[]).includes(tipo) ? 'Ese tipo de archivo no se acepta.' : revisarArchivo(formato, tipo, tamano, cabecera)
    if (motivo) {
      await enEscuela(db, q.escuela, [{ text: `delete from "adjuntos" where school_id = $1 and id = $2`, params: [q.escuela, adjuntoId] }])
      throw new ErrorCuenta(tamano > TOPES[formato] ? 413 : 400, motivo)
    }
    file = { attachmentId: adjuntoId, name: String(a.nombre), mimeType: tipo, size: tamano, storage: 'db' }
    consultas.push({ text: `update "adjuntos" set completo = true, tamano = $3 where school_id = $1 and id = $2`, params: [q.escuela, adjuntoId, tamano] })
  }
  const [c] = await enEscuela(db, q.escuela, [
    { text: `select count(*)::int as n from "entregas_tarea" where school_id = $1 and tarea = $2 and alumno = $3`, params: [q.escuela, tarea.id, alumno.id] },
  ])
  const entrega: HomeworkSubmission = {
    id: `ent-${ahora.getTime().toString(36)}-${randomBytes(4).toString('hex')}`,
    homeworkId: tarea.id,
    studentId: alumno.id,
    submittedBy: { role: rol, personId: q.personaId, name: q.nombre },
    kind: formato,
    ...(textoEntrega ? { text: textoEntrega } : {}),
    ...(file ? { file } : {}),
    at: ahora.toISOString(),
    version: Number(c?.[0]?.n ?? 0) + 1,
    late: hoy > tarea.dueDate,
    status: 'entregada',
  }
  await enEscuela(db, q.escuela, [...consultas, insertarFilas(q.escuela, 'homeworkSubmissions', [entrega])])
  return entrega
}

/** La persona docente de la tarea (o la escuela) marca la entrega como revisada, con comentario opcional. */
export async function revisarEntrega(db: Ejecutor, q: QuienEntrega, cuerpo: Record<string, unknown>, ahora: Date): Promise<HomeworkSubmission> {
  if (q.soloConsulta) {
    await q.anotar?.('Intentó revisar una entrega con «Solo consulta» en Tareas')
    throw new ErrorCuenta(403, 'Tu rol solo consulta Tareas.')
  }
  const entrega = await fila<HomeworkSubmission>(db, q.escuela, 'entregas_tarea', texto(cuerpo.entregaId, 80))
  if (!entrega) throw new ErrorCuenta(404, 'No se encontró la entrega.')
  const tarea = await fila<Homework>(db, q.escuela, 'homework', entrega.homeworkId)
  if (!tarea) throw new ErrorCuenta(404, 'No se encontró la tarea.')
  exigirDelProducto(q, tarea)
  await exigirCampusEscribible(q, tarea, 'revisar o calificar una entrega del campus')
  if (q.rol !== 'admin' && !(await esDocenteDe(db, q, tarea))) throw new ErrorCuenta(403, 'Solo la maestra o el maestro de la tarea puede revisarla.')
  const comentario = texto(cuerpo.comentario, 1000)
  // Mensaje 47: en una tarea del campus, la revisión puede llevar calificación (la misma escala del control escolar).
  let score: number | undefined
  if (cuerpo.calificacion !== undefined && cuerpo.calificacion !== null && cuerpo.calificacion !== '') {
    if (!tarea.courseId) throw new ErrorCuenta(400, 'Solo las tareas del campus se califican al revisarlas. Las demás, en Calificaciones.')
    if (q.demo) throw new ErrorCuenta(403, 'El campus virtual solo está disponible con la cuenta de tu escuela.')
    const grupo = await fila<Group>(db, q.escuela, 'groups', tarea.groupId)
    const grado = grupo ? await fila<SchoolGrade>(db, q.escuela, 'grades', grupo.gradeId) : null
    const valor = Number(cuerpo.calificacion)
    const motivo = revisarCalificacion(grado?.level, valor)
    if (motivo) throw new ErrorCuenta(400, motivo)
    score = redondearCalificacion(grado?.level, valor)
  }
  const cambios: Partial<HomeworkSubmission> = {
    status: 'revisada',
    reviewedBy: { personId: q.personaId, name: q.nombre },
    reviewedAt: ahora.toISOString(),
    ...(comentario ? { reviewComment: comentario } : {}),
    ...(score !== undefined ? { score } : {}),
  }
  await enEscuela(db, q.escuela, [
    {
      text: `update "entregas_tarea" set data = (data - 'reviewComment') || $3::jsonb, actualizado = now() where school_id = $1 and id = $2`,
      params: [q.escuela, entrega.id, json(cambios)],
    },
  ])
  const { reviewComment: _anterior, ...sinComentario } = entrega
  void _anterior
  return { ...sinComentario, ...cambios }
}

/** Solo la administración de la escuela borra una entrega (con su archivo); queda en la bitácora. */
export async function borrarEntrega(db: Ejecutor, q: QuienEntrega, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ ok: true }> {
  if (!q.administradora) throw new ErrorCuenta(403, 'Solo la administración de la escuela puede eliminar una entrega.')
  const entrega = await fila<HomeworkSubmission>(db, q.escuela, 'entregas_tarea', texto(cuerpo.entregaId, 80))
  if (!entrega) throw new ErrorCuenta(404, 'No se encontró la entrega.')
  if (q.soloCampus || q.sinCampus || q.campusSoloLectura) {
    const tarea = await fila<Homework>(db, q.escuela, 'homework', entrega.homeworkId)
    exigirDelProducto(q, tarea)
    await exigirCampusEscribible(q, tarea, 'borrar una entrega del campus')
  }
  const motivo = texto(cuerpo.motivo, 300)
  const registro: AuditEntry = {
    id: `lg-${randomBytes(6).toString('hex')}`,
    at: ahora.toISOString(),
    actorKey: `admin:${q.personaId}`,
    actorName: q.nombre,
    role: 'admin',
    action: 'Eliminó una entrega de tarea',
    kind: 'cambio',
    detail: `Entrega ${entrega.id} (versión ${entrega.version}, ${entrega.kind}) de ${entrega.studentId} · tarea ${entrega.homeworkId}${motivo ? ` · motivo: ${motivo}` : ''}`,
  }
  await enEscuela(db, q.escuela, [
    { text: `delete from "entregas_tarea" where school_id = $1 and id = $2`, params: [q.escuela, entrega.id] },
    ...(entrega.file?.attachmentId ? [{ text: `delete from "adjuntos" where school_id = $1 and id = $2`, params: [q.escuela, entrega.file.attachmentId] }] : []),
    insertarFilas(q.escuela, 'audit', [registro]),
  ])
  return { ok: true }
}

/** El archivo de una entrega, por partes (?parte=0,1,…), a quien puede verlo. */
export async function leerArchivoEntrega(
  db: Ejecutor,
  q: QuienEntrega,
  entregaId: string | null,
  parte: number,
): Promise<{ nombre: string; tipo: string; tamano: number; partes: number; parte: number; datos: string }> {
  const entrega = entregaId ? await fila<HomeworkSubmission>(db, q.escuela, 'entregas_tarea', entregaId) : null
  if (!entrega?.file) throw new ErrorCuenta(404, 'No se encontró el archivo de la entrega.')
  if (q.soloCampus || q.sinCampus) exigirDelProducto(q, await fila<Homework>(db, q.escuela, 'homework', entrega.homeworkId))
  let puede = q.rol === 'admin'
  if (q.rol === 'docente') {
    const tarea = await fila<Homework>(db, q.escuela, 'homework', entrega.homeworkId)
    puede = !!tarea && (await esDocenteDe(db, q, tarea))
  }
  if (q.rol === 'alumno' || q.rol === 'familia') {
    const alumno = await fila<Student>(db, q.escuela, 'students', entrega.studentId)
    puede = !!alumno && (q.rol === 'alumno' ? alumno.id === q.personaId : alumno.guardianIds.includes(q.personaId))
  }
  if (!puede) throw new ErrorCuenta(403, 'No puedes ver esta entrega.')
  const prefijo = `data:${entrega.file.mimeType};base64,`.length
  const p = Number.isInteger(parte) && parte >= 0 ? parte : 0
  const [f] = await enEscuela(db, q.escuela, [
    {
      text: `select tipo, nombre, length(datos) as n, substr(datos, $3::int, $4::int) as trozo from "adjuntos" where school_id = $1 and id = $2 and completo`,
      params: [q.escuela, entrega.file.attachmentId, prefijo + 1 + p * PARTE_BASE64, PARTE_BASE64],
    },
  ])
  const a = f?.[0]
  if (!a) throw new ErrorCuenta(404, 'El archivo de la entrega ya no está disponible.')
  const largo = Number(a.n) - prefijo
  return { nombre: String(a.nombre), tipo: String(a.tipo), tamano: entrega.file.size, partes: Math.max(1, Math.ceil(largo / PARTE_BASE64)), parte: p, datos: String(a.trozo ?? '') }
}
