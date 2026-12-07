// Mensaje 41: entrega de tareas en el navegador. Prepara el archivo (revisa tipo real y tope, reduce las
// fotos), lo sube en partes al servidor y registra la entrega; sin servidor (demo en el navegador), guarda
// el archivo en este navegador (IndexedDB) y la entrega en la copia local.
import { useCallback, useMemo } from 'react'
import { cuentaApi, hayServidor } from '../data/cuenta'
import type { FormatoEntrega, Homework, HomeworkSubmission } from '../data/types'
import { useApp } from '../state/context'
import { ACEPTAR, formatoTamano, NOMBRE_FORMATO, PARTE_BASE64, QUE_SE_PIDE, revisarArchivo, TIPOS, TOPES, tipoBase, type FormatoArchivo } from './entregas'
import { nowISO, todayISO, uid } from './format'

export { ACEPTAR }

/** Archivo listo para entregar (ya revisado), con su vista previa. */
export interface ArchivoListo {
  formato: FormatoArchivo
  nombre: string
  tipo: string
  blob: Blob
  tamano: number
  url: string
}

const POR_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  webm: 'video/webm',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
}

/** Tipo del archivo: el que dice el navegador o, si no dice, el de su extensión. */
function tipoDe(file: File, formato: FormatoArchivo): string {
  let t = tipoBase(file.type || '')
  if (!t) t = POR_EXTENSION[(file.name.split('.').pop() ?? '').toLowerCase()] ?? ''
  // Un .webm o .mp4 elegido como audio se guarda como audio.
  if (formato === 'audio' && (t === 'video/webm' || t === 'video/mp4')) t = t.replace('video/', 'audio/')
  return t
}

const cabeceraDe = async (b: Blob) => new Uint8Array(await b.slice(0, 16).arrayBuffer())

/** Reduce una foto a JPEG (lado mayor 2000 px) hasta que quepa en el tope de foto. */
async function reducirFoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No se pudo abrir la foto. Prueba con otra o tómala de nuevo.'))
      i.src = url
    })
    for (const [lado, calidad] of [[2000, 0.85], [1600, 0.78], [1280, 0.7], [1000, 0.6]] as const) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * escala))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * escala))
      const ctx = canvas.getContext('2d')
      if (!ctx) break
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', calidad))
      if (blob && blob.size <= TOPES.foto) return blob
    }
    throw new Error('La foto sigue pesando más de 5 MB aun reducida. Tómala otra vez.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Revisa el archivo elegido o grabado: tipo permitido para el formato, firma real (primeros bytes) y tope.
 * Las fotos se reducen antes de medir el tope (una foto de celular de 8 MB queda en ~1 MB).
 */
export async function prepararArchivo(formato: FormatoArchivo, file: Blob, nombre: string): Promise<ArchivoListo> {
  const tipo = file instanceof File ? tipoDe(file, formato) : tipoBase(file.type)
  if (!TIPOS[formato].includes(tipo)) throw new Error(`Ese tipo de archivo no se acepta como ${NOMBRE_FORMATO[formato].toLowerCase()}. ${QUE_SE_PIDE[formato]}`)
  const antes = revisarArchivo(formato, tipo, formato === 'foto' ? Math.min(file.size, 1) : file.size, await cabeceraDe(file))
  if (antes) throw new Error(antes)
  let blob: Blob = file
  let tipoFinal = tipo
  let nombreFinal = nombre
  if (formato === 'foto') {
    blob = await reducirFoto(file)
    tipoFinal = 'image/jpeg'
    nombreFinal = nombre.replace(/\.\w+$/, '') + '.jpg'
  }
  const motivo = revisarArchivo(formato, tipoFinal, blob.size, await cabeceraDe(blob))
  if (motivo) throw new Error(motivo)
  return { formato, nombre: nombreFinal, tipo: tipoFinal, blob: blob.type === tipoFinal ? blob : new Blob([blob], { type: tipoFinal }), tamano: blob.size, url: URL.createObjectURL(blob) }
}

export const leerBase64 = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => {
      const s = String(r.result)
      resolve(s.slice(s.indexOf(',') + 1))
    }
    r.onerror = () => reject(new Error('No se pudo leer el archivo.'))
    r.readAsDataURL(b)
  })

export function base64ABlob(partes: string[], tipo: string): Blob {
  const trozos = partes.map((p) => {
    const bin = atob(p)
    const u = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
    return u
  })
  return new Blob(trozos, { type: tipo })
}

// ── Demo sin servidor: los archivos se quedan en este navegador (IndexedDB; localStorage no alcanza para un video).
const BASE_LOCAL = 'edugrid-entregas'
function abrirLocal(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(BASE_LOCAL, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('archivos')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(new Error('Este navegador no permite guardar archivos de la demo.'))
  })
}
async function guardarLocal(id: string, blob: Blob): Promise<void> {
  const db = await abrirLocal()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('archivos', 'readwrite')
    tx.objectStore('archivos').put(blob, id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(new Error('No se pudo guardar el archivo en este navegador.'))
  })
}
async function leerLocal(id: string): Promise<Blob> {
  const db = await abrirLocal()
  return new Promise((resolve, reject) => {
    const r = db.transaction('archivos').objectStore('archivos').get(id)
    r.onsuccess = () => (r.result instanceof Blob ? resolve(r.result) : reject(new Error('El archivo de esta entrega se guardó en otro navegador.')))
    r.onerror = () => reject(new Error('No se pudo abrir el archivo.'))
  })
}

export interface Contenido {
  formato: FormatoEntrega
  texto?: string
  archivo?: ArchivoListo
}

/** Entregar, revisar, abrir y (la administración) borrar entregas, con o sin servidor. */
export function useEntregas() {
  const { repo, cuenta, session, act, db } = useApp()
  const token = cuenta?.token
  // Demo pública con servidor: la API necesita saber con qué persona del Colegio Demo se entró.
  const como = useMemo(() => (token ? undefined : { rol: session.role, persona: session.personId, nombre: session.name }), [token, session.role, session.personId, session.name])

  const entregar = useCallback(
    async (tarea: Homework, studentId: string, c: Contenido, progreso?: (p: number) => void): Promise<HomeworkSubmission> => {
      if (session.role !== 'alumno' && session.role !== 'familia') throw new Error('Solo la alumna o el alumno, o su familia, pueden entregar.')
      if (!hayServidor()) {
        const previas = db.homeworkSubmissions.filter((e) => e.homeworkId === tarea.id && e.studentId === studentId).length
        const e: HomeworkSubmission = {
          id: uid('ent'),
          homeworkId: tarea.id,
          studentId,
          submittedBy: { role: session.role, personId: session.personId, name: session.name },
          kind: c.formato,
          ...(c.texto ? { text: c.texto.trim() } : {}),
          at: nowISO(),
          version: previas + 1,
          late: todayISO() > tarea.dueDate,
          status: 'entregada',
        }
        if (c.archivo) {
          const id = uid('adj')
          await guardarLocal(id, c.archivo.blob)
          e.file = { attachmentId: id, name: c.archivo.nombre, mimeType: c.archivo.tipo, size: c.archivo.tamano, storage: 'local' }
        }
        progreso?.(1)
        await act((rp) => rp.insert('homeworkSubmissions', [e]), { action: 'Entregó tarea', detail: `${tarea.title} · ${NOMBRE_FORMATO[c.formato]} · versión ${e.version}` })
        return e
      }
      await repo.confirmar?.()
      let adjuntoId: string | undefined
      if (c.archivo) {
        const a = c.archivo
        const ini = await cuentaApi.tareaArchivoIniciar(token, { como, tareaId: tarea.id, alumnoId: studentId, formato: a.formato, tipo: a.tipo, tamano: a.tamano, nombre: a.nombre })
        const b64 = await leerBase64(a.blob)
        const total = Math.max(1, Math.ceil(b64.length / PARTE_BASE64))
        for (let i = 0; i < total; i++) {
          await cuentaApi.tareaArchivoParte(token, { como, id: ini.id, indice: i, datos: b64.slice(i * PARTE_BASE64, (i + 1) * PARTE_BASE64) })
          progreso?.((i + 1) / (total + 1))
        }
        adjuntoId = ini.id
      }
      const e = await cuentaApi.tareaEntregar(token, { como, tareaId: tarea.id, alumnoId: studentId, formato: c.formato, texto: c.texto, adjuntoId, hoy: todayISO() })
      progreso?.(1)
      await repo.actualizar?.().catch(() => undefined)
      return e
    },
    [db, repo, token, session, act, como],
  )

  const revisar = useCallback(
    async (e: HomeworkSubmission, comentario: string, calificacion?: number) => {
      if (!hayServidor()) {
        const cambios: Partial<HomeworkSubmission> = { status: 'revisada', reviewedBy: { personId: session.personId, name: session.name }, reviewedAt: nowISO(), reviewComment: comentario.trim() || undefined, ...(calificacion !== undefined ? { score: calificacion } : {}) }
        await act((rp) => rp.update('homeworkSubmissions', e.id, cambios), { action: 'Revisó entrega', detail: `${e.id}${comentario.trim() ? ` · ${comentario.trim()}` : ''}` })
        return
      }
      // Mensaje 47: en las tareas del campus la revisión lleva calificación.
      await cuentaApi.tareaRevisar(token, { como, entregaId: e.id, comentario, ...(calificacion !== undefined ? { calificacion } : {}) })
      await repo.actualizar?.().catch(() => undefined)
    },
    [repo, token, session, act, como],
  )

  const borrar = useCallback(
    async (e: HomeworkSubmission, motivo: string) => {
      if (!hayServidor()) {
        await act((rp) => rp.remove('homeworkSubmissions', e.id), { action: 'Eliminó una entrega de tarea', detail: `${e.id}${motivo ? ` · motivo: ${motivo}` : ''}` })
        return
      }
      await cuentaApi.tareaEntregaBorrar(token, { como, entregaId: e.id, motivo })
      await repo.actualizar?.().catch(() => undefined)
    },
    [repo, token, act, como],
  )

  /** El archivo de la entrega como Blob (para la vista previa o la descarga). */
  const abrir = useCallback(
    async (e: HomeworkSubmission): Promise<Blob> => {
      if (!e.file) throw new Error('Esta entrega no tiene archivo.')
      if (e.file.storage === 'local') return leerLocal(e.file.attachmentId)
      const q = (parte: number) =>
        `?id=${encodeURIComponent(e.id)}&parte=${parte}${como ? `&rol=${encodeURIComponent(como.rol)}&persona=${encodeURIComponent(como.persona)}&nombre=${encodeURIComponent(como.nombre)}` : ''}`
      const primera = await cuentaApi.tareaArchivo(token, q(0))
      const partes = [primera.datos]
      for (let i = 1; i < primera.partes; i++) partes.push((await cuentaApi.tareaArchivo(token, q(i))).datos)
      return base64ABlob(partes, primera.tipo)
    },
    [token, como],
  )

  return { entregar, revisar, borrar, abrir }
}

export { formatoTamano }
