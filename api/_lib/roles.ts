/**
 * Roles del personal (Mensaje 22), lo que verifica el servidor:
 *   - Cada consulta de /api/datos: una persona con rol recibe solo las tablas de sus áreas.
 *   - Cada cambio: si su rol no tiene «Todo» en el área de esa tabla, se rechaza (403) y queda en la bitácora.
 *   - Asignar roles y dar de alta personal: solo el administrador, nunca a sí mismo, y la escuela
 *     nunca se queda sin administrador.
 * Las reglas por área están en src/lib/roles.ts (las mismas que usa el menú).
 */
import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { enEscuela, insertarFilas, type Cambio, type Operacion } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import type { AuditEntry, Database, RoleAssignment, StaffMember } from '../../src/data/types'
import { puedeCambiarMeta, puedeEscribirTabla, ROL_ADMIN, ROL_SIN_ACCESO, type Permisos } from '../../src/lib/roles.js'

/** ¿Es el administrador de la escuela (perfil administrador sin rol limitado)? */
export const esAdministrador = (s: SesionPublica): boolean => s.perfil?.tipo === 'administrador' && !s.rol

/** Permisos del rol de esta sesión; null si no tiene rol limitado (administrador o perfil fijo). */
export const permisosDe = (s: SesionPublica): Permisos | null => (s.perfil?.tipo === 'administrador' && s.rol ? (s.rol.permisos as Permisos) : null)

/** Lo que el personal con rol cambia de su propia ficha («Mi perfil»). El nombre, el puesto y la foto institucional, la administración. */
const MI_FICHA = ['profilePhoto', 'email', 'phone', 'modoSencillo']

/**
 * Mensaje 115: la dirección y el personal reciben su propia campana, no la de otras personas, y ningún chat entre
 * docentes y familias (la matriz de permisos no se los da y ninguna pantalla suya los usa).
 */
export function soloLoSuyo(db: Database, s: SesionPublica): Database {
  if (s.perfil?.tipo !== 'administrador') return db
  const clave = `admin:${s.perfil.referencia}`
  return { ...db, chatThreads: [], chatMessages: [], notifications: (db.notifications ?? []).filter((n) => n.userKey === clave) }
}

/** Lo que no se permite de un cambio, o null si todo está permitido. */
function revisarCambio(s: SesionPublica, c: Cambio, metaActual: () => Promise<Record<string, unknown>>): Promise<string | null> | string | null {
  const tipo = s.perfil?.tipo
  const p = permisosDe(s)
  if (c.op === 'meta') {
    if (tipo !== 'administrador') return null // Matriz base (sin cambios en este mensaje).
    if (!p) return null
    return (async () => {
      const actual = await metaActual()
      for (const [k, v] of Object.entries(c.cambios)) if (!puedeCambiarMeta(p, k, v, actual[k])) return `Intentó cambiar la configuración «${k}» sin permiso`
      for (const k of c.quitar ?? []) if (!puedeCambiarMeta(p, k, undefined, actual[k])) return `Intentó quitar la configuración «${k}» sin permiso`
      return null
    })()
  }
  // Mensaje 115: la bitácora solo se agrega (nadie la edita ni la borra) y el chat es de la docente y la familia.
  if (c.tabla === 'audit' && c.op !== 'insert') return 'Intentó cambiar la bitácora'
  if (tipo === 'administrador' && (c.tabla === 'chatThreads' || c.tabla === 'chatMessages')) return 'Intentó escribir en el chat entre docentes y familias'
  // Los roles solo se asignan con la API de roles (ahí se revisa que nadie se quite el suyo).
  if (c.tabla === 'roleAssignments') return 'Intentó cambiar roles fuera de «Roles y permisos»'
  if (c.tabla === 'staffRoles' && tipo !== 'administrador') return 'Intentó cambiar roles sin ser personal de la escuela'
  if (tipo !== 'administrador') return null
  if (c.tabla === 'staff' && c.op === 'remove' && c.id === s.perfil?.referencia) return 'Intentó borrar su propia ficha de personal'
  if (!p) return null
  if (c.tabla === 'audit') return null
  // Su propia ficha (foto, teléfono) y marcar sus avisos como leídos.
  if (c.tabla === 'staff' && c.op === 'update' && c.id === s.perfil?.referencia && [...Object.keys(c.cambios), ...(c.quitar ?? [])].every((k) => MI_FICHA.includes(k))) return null
  if (c.tabla === 'notifications' && c.op === 'update' && Object.keys(c.cambios).every((k) => k === 'readAt')) return null
  if (puedeEscribirTabla(p, c.tabla)) return null
  return `Intentó cambiar «${c.tabla}» sin permiso de su rol (${s.rol?.nombre ?? 'sin rol'})`
}

/** Revisa toda la operación (un lote se acepta o se rechaza completo). */
export async function revisarOperacion(db: Ejecutor, s: SesionPublica, o: Operacion): Promise<string | null> {
  if (o.op === 'reiniciar') return null
  let meta: Record<string, unknown> | null = null
  const metaActual = async () => {
    if (!meta) {
      const [filas] = await enEscuela(db, s.escuela.id, [{ text: 'select data from "escuelas" where school_id = $1', params: [s.escuela.id] }])
      const d = filas?.[0]?.data
      meta = (typeof d === 'string' ? JSON.parse(d) : d) as Record<string, unknown>
    }
    return meta
  }
  for (const c of o.op === 'lote' ? o.operaciones : [o]) {
    const motivo = await revisarCambio(s, c, metaActual)
    if (motivo) return motivo
  }
  return null
}

/** Deja en la bitácora un intento denegado (lo escribe el servidor, no el navegador). */
export async function anotarDenegado(db: Ejecutor, s: SesionPublica, detalle: string, ahora: Date): Promise<void> {
  const rol = s.perfil ? ({ administrador: 'admin', docente: 'docente', familia: 'familia', alumno: 'alumno' } as const)[s.perfil.tipo] : 'admin'
  const fila: AuditEntry = {
    id: `lg-${randomBytes(6).toString('hex')}`,
    at: ahora.toISOString(),
    actorKey: `${rol}:${s.perfil?.referencia ?? s.usuario.id}`,
    actorName: s.perfil?.nombre || s.usuario.nombre,
    role: rol,
    action: 'Acceso denegado',
    detail: s.rol ? `${detalle} · rol ${s.rol.nombre}` : detalle,
    kind: 'denegado',
  }
  await enEscuela(db, s.escuela.id, [insertarFilas(s.escuela.id, 'audit', [fila])]).catch(() => undefined)
}

/** Mensaje 115: la escuela llegó al tope diario de invitaciones por correo. Un renglón por día, sin datos personales. */
export async function anotarTope(db: Ejecutor, s: SesionPublica, ahora: Date): Promise<void> {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(ahora)
  const fila: AuditEntry = {
    id: `lg-tope-invitaciones-${dia}`,
    at: ahora.toISOString(),
    actorKey: `admin:${s.perfil?.referencia ?? s.usuario.id}`,
    actorName: s.perfil?.nombre || s.usuario.nombre,
    role: 'admin',
    action: 'Tope de invitaciones por correo',
    detail: 'La escuela llegó al tope de invitaciones por correo de hoy. Las que faltan se pueden mandar mañana con «Reenviar».',
    kind: 'denegado',
  }
  await enEscuela(db, s.escuela.id, [insertarFilas(s.escuela.id, 'audit', [fila])]).catch(() => undefined)
}

/** Lanza 403 (y lo anota) si la sesión no es del administrador de la escuela. */
export async function exigirAdministrador(db: Ejecutor, s: SesionPublica, que: string, ahora: Date): Promise<void> {
  if (esAdministrador(s)) return
  await anotarDenegado(db, s, `Intentó ${que}`, ahora)
  throw new ErrorCuenta(403, 'Solo la administración de la escuela puede hacerlo.')
}

// ───────────── Asignar roles y dar de alta personal ─────────────

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Escuela y quién asigna. En la demo pública (sin sesión) cualquiera prueba con el Colegio Demo. */
export interface QuienAsigna {
  escuela: string
  staffId: string | null
  nombre: string
}

async function revisarRolDestino(db: Ejecutor, escuela: string, roleId: string): Promise<void> {
  if (roleId === ROL_ADMIN || roleId === ROL_SIN_ACCESO) return
  const [r] = await enEscuela(db, escuela, [{ text: 'select 1 from "staff_roles" where school_id = $1 and id = $2', params: [escuela, roleId] }])
  if (!r?.length) throw new ErrorCuenta(404, 'Ese rol ya no existe.')
}

/**
 * Cambia el rol de una persona del personal. Nunca el de quien asigna, y la escuela nunca se
 * queda sin administrador (el que asigna lo es, así que siempre queda al menos uno).
 */
export async function asignarRol(db: Ejecutor, q: QuienAsigna, cuerpo: Record<string, unknown>, ahora: Date): Promise<RoleAssignment> {
  const staffId = texto(cuerpo.staffId, 80)
  const roleId = typeof cuerpo.roleId === 'string' ? cuerpo.roleId.slice(0, 80) : ''
  if (!staffId) throw new ErrorCuenta(400, 'Falta la persona.')
  if (q.staffId && staffId === q.staffId) throw new ErrorCuenta(400, 'No puedes cambiar ni quitar tu propio rol: la escuela siempre necesita un administrador.')
  await revisarRolDestino(db, q.escuela, roleId)
  const [ficha, admins] = await enEscuela(db, q.escuela, [
    { text: 'select 1 from "staff" where school_id = $1 and id = $2', params: [q.escuela, staffId] },
    {
      text: `select count(*)::int as n from "staff" f left join "role_assignments" a on a.school_id = f.school_id and a.id = f.id
where f.school_id = $1 and f.id <> $2 and (a.id is null or a.data->>'roleId' = '${ROL_ADMIN}')`,
      params: [q.escuela, staffId],
    },
  ])
  if (!ficha?.length) throw new ErrorCuenta(404, 'No se encontró a esa persona del personal.')
  if (roleId !== ROL_ADMIN && Number(admins?.[0]?.n ?? 0) < 1) throw new ErrorCuenta(400, 'La escuela no puede quedarse sin administrador.')
  const fila: RoleAssignment = { id: staffId, staffId, roleId, at: ahora.toISOString(), by: q.nombre }
  await enEscuela(db, q.escuela, [insertarFilas(q.escuela, 'roleAssignments', [fila])])
  return fila
}

/** Alta de personal con su rol, en una sola transacción (nunca queda una ficha sin rol que la haría administrador). */
export async function agregarPersonal(db: Ejecutor, q: QuienAsigna, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ staff: StaffMember; asignacion: RoleAssignment }> {
  const name = texto(cuerpo.nombre, 120)
  const email = texto(cuerpo.correo, 200).toLowerCase()
  const position = texto(cuerpo.puesto, 80) || 'Personal administrativo'
  const roleId = typeof cuerpo.roleId === 'string' ? cuerpo.roleId.slice(0, 80) : ''
  if (name.length < 3) throw new ErrorCuenta(400, 'Escribe el nombre de la persona.')
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErrorCuenta(400, 'El correo no tiene un formato válido.')
  await revisarRolDestino(db, q.escuela, roleId)
  const staff: StaffMember = { id: `st-${randomBytes(5).toString('hex')}`, name, position, ...(email ? { email } : {}) }
  const asignacion: RoleAssignment = { id: staff.id, staffId: staff.id, roleId, at: ahora.toISOString(), by: q.nombre }
  await enEscuela(db, q.escuela, [insertarFilas(q.escuela, 'staff', [staff]), insertarFilas(q.escuela, 'roleAssignments', [asignacion])])
  return { staff, asignacion }
}

