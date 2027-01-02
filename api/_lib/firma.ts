/**
 * Mensaje 115 — quién firma lo que se guarda en /api/datos. La app manda el nombre de la persona en cada mensaje, aviso,
 * novedad, entrada, acuse y renglón de bitácora; con sesión, el servidor pone el nombre real de quien entró, para que
 * nadie pueda escribir a nombre de otra persona. Se aplica después de revisar los permisos.
 */
import type { Operacion } from './servicio.js'
import { ROL_DE_PERFIL, type SesionPublica } from '../../src/data/cuentaTipos.js'
import type { TableName } from '../../src/data/types'

/** En cada tabla: el campo con la clave de quien escribe y el campo donde va su nombre. */
const FIRMAS: Partial<Record<TableName, { clave: string; nombre: string; ficha?: true }>> = {
  chatMessages: { clave: 'fromKey', nombre: 'fromName' },
  receipts: { clave: 'userKey', nombre: 'userName' },
  checkins: { clave: 'scannedBy', nombre: 'scannedByName' },
  announcements: { clave: 'authorId', nombre: 'authorName', ficha: true },
  progress: { clave: 'recordedBy', nombre: 'recordedByName' },
  studentUpdates: { clave: 'teacherId', nombre: 'teacherName', ficha: true },
}

export function firmar(o: Operacion, s: SesionPublica): Operacion {
  if (!s.perfil || o.op === 'reiniciar') return o
  const rol = ROL_DE_PERFIL[s.perfil.tipo]
  const ficha = s.perfil.referencia
  const clave = `${rol}:${ficha}`
  const nombre = s.perfil.nombre || s.usuario.nombre
  for (const c of o.op === 'lote' ? o.operaciones : [o]) {
    if (c.op !== 'insert' && c.op !== 'upsert') continue
    const filas = c.filas as unknown as Record<string, unknown>[]
    if (c.tabla === 'audit') for (const f of filas) Object.assign(f, { actorKey: clave, actorName: nombre, role: rol })
    const firma = FIRMAS[c.tabla]
    // Mensaje 125: también firma quien valida un avance.
    if (c.tabla === 'progress') for (const f of filas) if (f.reviewedBy === clave) f.reviewedByName = nombre
    if (firma) for (const f of filas) if (f[firma.clave] === (firma.ficha ? ficha : clave)) f[firma.nombre] = nombre
  }
  return o
}
