// Mensaje 41: reglas de la entrega de tareas que comparten el navegador y el servidor. Formatos, topes
// por archivo, tipos aceptados y su firma real (los primeros bytes del archivo, no la extensión), quién
// puede entregar por quién y en qué estado queda cada tarea para cada alumna o alumno.
import type { Database, FormatoEntrega, Homework, HomeworkSubmission } from '../data/types'

export const FORMATOS: FormatoEntrega[] = ['texto', 'foto', 'audio', 'video', 'archivo']
export type FormatoArchivo = Exclude<FormatoEntrega, 'texto'>

const MB = 1024 * 1024
/** Topes por archivo (Mensaje 41). Se revisan en el navegador y otra vez en el servidor. */
export const TOPES: Record<FormatoArchivo, number> = { foto: 5 * MB, audio: 10 * MB, video: 25 * MB, archivo: 10 * MB }
/** Largo máximo de una entrega de texto. */
export const MAX_TEXTO = 5000
/**
 * Tamaño de cada parte al subir o bajar un archivo (en caracteres base64, múltiplo de 4). Una petición
 * a Vercel no puede pasar de 4.5 MB: 3 000 000 caracteres más el JSON quedan por debajo.
 */
export const PARTE_BASE64 = 3_000_000

export const NOMBRE_FORMATO: Record<FormatoEntrega, string> = { texto: 'Texto', foto: 'Foto', audio: 'Audio', video: 'Video', archivo: 'Archivo' }

/** Tipos aceptados por formato (sin parámetros: «audio/webm;codecs=opus» cuenta como «audio/webm»). */
export const TIPOS: Record<FormatoArchivo, string[]> = {
  foto: ['image/jpeg', 'image/png', 'image/webp'],
  audio: ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav'],
  video: ['video/webm', 'video/mp4', 'video/quicktime'],
  archivo: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword',
    'application/vnd.ms-powerpoint',
    'application/vnd.ms-excel',
    'image/jpeg',
    'image/png',
  ],
}

/** Qué aceptar en el selector de archivos del dispositivo. */
export const ACEPTAR: Record<FormatoArchivo, string> = {
  foto: 'image/jpeg,image/png,image/webp',
  audio: 'audio/*',
  video: 'video/*',
  archivo: '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,application/pdf',
}

/** Texto claro de lo que se pide, según el formato. */
export const QUE_SE_PIDE: Record<FormatoEntrega, string> = {
  texto: `Escribe tu respuesta (hasta ${MAX_TEXTO.toLocaleString('es-MX')} caracteres).`,
  foto: 'Toma una foto de tu trabajo o elígela de la galería (hasta 5 MB).',
  audio: 'Graba un audio de hasta 5 minutos o elige uno de tu dispositivo (hasta 10 MB).',
  video: 'Graba un video de hasta 2 minutos o elige uno de tu dispositivo (hasta 25 MB).',
  archivo: 'Sube un PDF, un documento de Word, PowerPoint o Excel, o una imagen (hasta 10 MB).',
}

/** Duración máxima de una grabación en el navegador (segundos). */
export const DURACION_MAX: Record<'audio' | 'video', number> = { audio: 300, video: 120 }

export const tipoBase = (mime: string) => mime.split(';')[0]!.trim().toLowerCase()

export const formatoTamano = (b: number) => (b >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

const empieza = (b: Uint8Array, firma: number[], desde = 0) => firma.every((x, i) => b[desde + i] === x)
const ascii = (b: Uint8Array, desde: number, texto: string) => empieza(b, [...texto].map((c) => c.charCodeAt(0)), desde)

/**
 * ¿Los primeros bytes del archivo corresponden al tipo que dice ser? Así un .exe renombrado a .jpg
 * (o un archivo cualquiera con tipo falso) no pasa. Basta con los primeros 16 bytes.
 */
export function firmaCoincide(tipo: string, b: Uint8Array): boolean {
  const t = tipoBase(tipo)
  const zip = empieza(b, [0x50, 0x4b, 0x03, 0x04])
  const ole = empieza(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  const ebml = empieza(b, [0x1a, 0x45, 0xdf, 0xa3]) // WebM / Matroska
  const ftyp = ascii(b, 4, 'ftyp') // MP4, M4A, QuickTime
  switch (t) {
    case 'image/jpeg':
      return empieza(b, [0xff, 0xd8, 0xff])
    case 'image/png':
      return empieza(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    case 'image/webp':
      return ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')
    case 'application/pdf':
      return ascii(b, 0, '%PDF-')
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return zip
    case 'application/msword':
    case 'application/vnd.ms-powerpoint':
    case 'application/vnd.ms-excel':
      return ole
    case 'audio/webm':
    case 'video/webm':
      return ebml
    case 'audio/mp4':
    case 'audio/x-m4a':
    case 'video/mp4':
    case 'video/quicktime':
      return ftyp || (t === 'video/quicktime' && (ascii(b, 4, 'moov') || ascii(b, 4, 'mdat') || ascii(b, 4, 'wide')))
    case 'audio/ogg':
      return ascii(b, 0, 'OggS')
    case 'audio/mpeg':
      return ascii(b, 0, 'ID3') || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0)
    case 'audio/wav':
    case 'audio/x-wav':
      return ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE')
    default:
      return false
  }
}

/** Los primeros bytes de un texto base64 (sin el prefijo data:). Funciona en el navegador y en Node. */
export function primerosBytes(b64: string, n = 16): Uint8Array {
  const trozo = b64.slice(0, Math.ceil(n / 3) * 4 + 4)
  const limpio = trozo.slice(0, trozo.length - (trozo.length % 4))
  const bin = atob(limpio)
  return Uint8Array.from(bin.slice(0, n), (c) => c.charCodeAt(0))
}

/** Bytes que representa un texto base64 completo (sin el prefijo data:). */
export const bytesDeBase64 = (b64: string) => Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)

/**
 * Revisa un archivo antes de guardarlo. Devuelve el motivo del rechazo, claro para quien lo sube,
 * o null si está bien. La usan el navegador (antes de leerlo) y el servidor (al terminar de recibirlo).
 */
export function revisarArchivo(formato: FormatoArchivo, tipo: string, tamano: number, cabecera: Uint8Array | null): string | null {
  const t = tipoBase(tipo)
  if (!TIPOS[formato].includes(t)) return `Ese tipo de archivo no se acepta como ${NOMBRE_FORMATO[formato].toLowerCase()}. ${QUE_SE_PIDE[formato]}`
  if (tamano <= 0) return 'El archivo está vacío.'
  if (tamano > TOPES[formato]) return `El archivo pesa ${formatoTamano(tamano)} y el máximo para ${NOMBRE_FORMATO[formato].toLowerCase()} es ${formatoTamano(TOPES[formato])}.`
  if (cabecera && !firmaCoincide(t, cabecera)) return 'El contenido del archivo no corresponde a su tipo. Vuelve a elegirlo o guárdalo otra vez en tu dispositivo.'
  return null
}

/** Formatos de una tarea. Las tareas de antes del Mensaje 41 no tienen: se entregan en clase. */
export const formatosDe = (h: Homework): FormatoEntrega[] => (h.formats ?? []).filter((f) => FORMATOS.includes(f))
export const seEntregaEnLinea = (h: Homework) => formatosDe(h).length > 0

/** Entregas de una alumna o alumno para una tarea, de la más reciente a la más vieja. */
export const entregasDe = (db: Database, homeworkId: string, studentId: string): HomeworkSubmission[] =>
  (db.homeworkSubmissions ?? []).filter((e) => e.homeworkId === homeworkId && e.studentId === studentId).sort((a, b) => b.version - a.version || b.at.localeCompare(a.at))

export type EstadoTarea = 'en-clase' | 'pendiente' | 'vencida' | 'cerrada' | 'entregada' | 'revisada'

/** Estado de la tarea para esa alumna o alumno, según su última entrega y la fecha. */
export function estadoTarea(db: Database, h: Homework, studentId: string, hoy: string): EstadoTarea {
  const ultima = entregasDe(db, h.id, studentId)[0]
  if (ultima) return ultima.status === 'revisada' ? 'revisada' : 'entregada'
  if (!seEntregaEnLinea(h)) return 'en-clase'
  if (h.closed) return 'cerrada'
  return h.dueDate < hoy ? 'vencida' : 'pendiente'
}

/** ¿Se puede entregar (o volver a entregar) hoy? Fuera de tiempo sí, salvo que la maestra o el maestro la cerró. */
export const puedeEntregar = (h: Homework) => seEntregaEnLinea(h) && !h.closed

/** ¿Esta persona puede entregar por esta alumna o alumno? La alumna o el alumno por sí, la familia por su hija o hijo. */
export function puedeEntregarPor(db: Database, rol: 'alumno' | 'familia', personaId: string, studentId: string): boolean {
  const s = db.students.find((x) => x.id === studentId)
  if (!s) return false
  return rol === 'alumno' ? s.id === personaId : s.guardianIds.includes(personaId)
}

/** ¿La persona docente puede revisar esta tarea? La que la dejó, o quien da esa materia a ese grupo. */
export const docenteDeTarea = (db: Database, h: Homework, teacherId: string) =>
  h.teacherId === teacherId || db.assignments.some((a) => a.teacherId === teacherId && a.groupId === h.groupId && a.subjectId === h.subjectId)

/** ¿Quién puede ver el archivo de una entrega? La escuela, la persona docente de la tarea, la alumna o el alumno y su familia. */
export function puedeVerEntrega(db: Database, rol: 'admin' | 'docente' | 'familia' | 'alumno', personaId: string, e: HomeworkSubmission): boolean {
  if (rol === 'admin') return true
  const h = db.homework.find((x) => x.id === e.homeworkId)
  if (rol === 'docente') return !!h && docenteDeTarea(db, h, personaId)
  return puedeEntregarPor(db, rol, personaId, e.studentId)
}

/**
 * Tareas que le faltan a una alumna o alumno: las que vencen hoy o después y aún no entrega, y las
 * vencidas que todavía se pueden entregar en línea (fuera de tiempo). Las ya entregadas no cuentan.
 */
export function tareasPendientes(db: Database, groupId: string, studentId: string, hoy: string): Homework[] {
  return db.homework
    .filter((h) => h.groupId === groupId)
    .filter((h) => {
      const e = estadoTarea(db, h, studentId, hoy)
      return e === 'pendiente' || e === 'vencida' || (e === 'en-clase' && h.dueDate >= hoy)
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

/** Tareas ya entregadas (con su última entrega), de la entrega más reciente a la más vieja. */
export function tareasEntregadas(db: Database, groupId: string, studentId: string): Homework[] {
  const ultima = (h: Homework) => entregasDe(db, h.id, studentId)[0]?.at ?? ''
  return db.homework.filter((h) => h.groupId === groupId && ultima(h)).sort((a, b) => ultima(b).localeCompare(ultima(a)))
}
