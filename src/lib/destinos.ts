// Mensaje 86 — a dónde lleva cada tarjeta y a dónde se regresa. Un solo lugar para las rutas de detalle, para que la
// tarjeta, el buscador y las notificaciones abran lo mismo. No da permisos: solo pregunta las reglas que ya existen.
import type { Database, Homework, Payment, Role, Session } from '../data/types'
import { homeFor } from '../layout/nav'
import { RUTA_AULA, rutaCurso } from './campus'
import { giroPermite } from './giro'
import { rutaPermitida } from './productos'
import { puedeAbrir } from './roles'

type Quien = Pick<Session, 'role' | 'permisos' | 'producto' | 'conCuenta' | 'campusDemo' | 'giro'>

/** Perfiles que abren cada ruta: los mismos de `RequireRole` en App.tsx (gana el primer prefijo que coincide). */
const PERFILES: [prefijo: string, perfiles: Role[]][] = [
  ['/docente/asistencia', ['docente', 'admin']],
  ['/docente/calificaciones', ['docente', 'admin']],
  ['/docente', ['docente']],
  ['/familia', ['familia']],
  ['/alumno', ['alumno']],
  ['/alumnos', ['admin', 'docente']],
  ['/grupos', ['admin', 'docente']],
  ['/admin', ['admin']],
  ['/pagos/estado', ['admin', 'familia', 'alumno']],
  ['/pagos/recibo', ['admin', 'familia', 'alumno']],
  ['/pagos', ['admin']],
  ['/facturacion', ['admin']],
  ['/mas', ['docente', 'familia', 'alumno']],
]
/** Páginas fuera del marco de la app: se abren con cualquier producto. */
const PUBLICAS = ['/', '/contratar', '/terminos', '/aviso-privacidad', '/acuerdo-tratamiento-datos', '/licencia-uso', '/precios', '/plataforma', '/registro-escuela', '/demo', '/iniciar-sesion']

const dentroDe = (prefijo: string, ruta: string) => ruta === prefijo || ruta.startsWith(`${prefijo}/`)

/** ¿Este perfil puede abrir esta liga? Si no, la tarjeta se muestra informativa (sin flecha) o no se muestra. */
export function puedeIr(quien: Quien | null, liga: string): boolean {
  if (!quien) return true
  const ruta = liga.split(/[?#]/)[0] || '/'
  if (PUBLICAS.includes(ruta)) return true
  if (dentroDe(RUTA_AULA, ruta) && !quien.conCuenta && !quien.campusDemo) return false
  const perfiles = PERFILES.find(([p]) => dentroDe(p, ruta))?.[1]
  if (perfiles && !perfiles.includes(quien.role)) return false
  if (!rutaPermitida(quien.producto, ruta) || !giroPermite(quien.giro, ruta)) return false
  return quien.role !== 'admin' || puedeAbrir(quien.permisos, ruta)
}

export const rutaAviso = (id: string) => `/avisos/${encodeURIComponent(id)}`
/** Una notificación de aviso abre ese aviso (las anteriores enlazan a la lista con `?aviso=`). */
export const ligaNotificacion = (liga: string): string => {
  const m = liga.match(/^\/avisos\?aviso=([^&]+)/)
  return m ? `/avisos/${m[1]}` : liga
}
export const rutaGrupo = (id: string) => `/grupos/${encodeURIComponent(id)}`

/** La tarea que abre cada perfil. Con `alumnoId`, la familia ve la de esa hija o hijo. */
export function rutaTarea(quien: Quien, tarea: Pick<Homework, 'id' | 'courseId'>, alumnoId?: string): string {
  const id = encodeURIComponent(tarea.id)
  if (tarea.courseId) {
    const campus = `${rutaCurso(tarea.courseId)}/tarea/${id}${quien.role === 'familia' && alumnoId ? `?alumno=${encodeURIComponent(alumnoId)}` : ''}`
    if (puedeIr(quien, campus)) return campus
  }
  if (quien.role === 'familia') return alumnoId ? `/familia/hijo/${encodeURIComponent(alumnoId)}/tarea/${id}` : '/familia/calendario'
  if (quien.role === 'admin') return `/admin/calendario/tarea/${id}`
  return `/${quien.role}/tareas/${id}`
}

/** Un pago abre su recibo; si todavía no lo tiene, el estado de cuenta donde aparece. */
export function rutaPago(db: Pick<Database, 'paymentReceipts'>, pago: Pick<Payment, 'id' | 'studentId'>): string {
  const recibo = db.paymentReceipts.find((r) => r.paymentId === pago.id)
  return recibo ? `/pagos/recibo/${recibo.id}` : `/pagos/estado/${pago.studentId}`
}

/** Pantalla de la que cuelga cada detalle: la que queda atrás cuando se abrió por una liga. */
export function rutaSuperior(quien: Quien, pathname: string): string {
  const pagos = quien.role === 'admin' ? '/pagos' : `/${quien.role}/pagos`
  const reglas: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/^(\/modulo\/campus\/curso\/[^/]+)\/tarea\//, (m) => m[1]!],
    [/^\/modulo\/campus\/curso\//, () => RUTA_AULA],
    [/^(\/familia\/hijo\/[^/]+)\/tarea\//, (m) => `${m[1]}?vista=tareas`],
    [/^\/admin\/calendario\/tarea\//, () => '/admin/calendario'],
    [/^\/(alumno|docente)\/tareas\//, (m) => `/${m[1]}/tareas`],
    [/^\/avisos\//, () => '/avisos'],
    [/^\/alumnos\//, () => '/admin/alumnos'],
    [/^\/grupos\//, () => '/admin/escuela'],
    [/^\/pagos\/(estado|recibo)\//, () => pagos],
    [/^\/facturacion\/configuracion/, () => '/facturacion'],
  ]
  for (const [re, destino] of reglas) {
    const m = pathname.match(re)
    if (m && puedeIr(quien, destino(m))) return destino(m)
  }
  return homeFor(quien)
}
