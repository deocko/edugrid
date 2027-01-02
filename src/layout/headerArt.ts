import type { IconName } from '../components/Icon'
import type { Rubro } from '../lib/rubros'

/** Ilustración del encabezado de cada sección: ícono principal, ícono de acento y rubro (su color, Mensaje 108). */
export interface HeaderArt {
  icon: IconName
  accent: IconName
  rubro: Rubro
}

// La ruta más específica gana (prefijo más largo).
const ART: [prefix: string, art: HeaderArt][] = [
  ['/admin', { icon: 'inicio', accent: 'escudo', rubro: 'inicio' }],
  ['/admin/alumnos', { icon: 'alumnos', accent: 'libro', rubro: 'personas' }],
  ['/alumnos', { icon: 'alumnos', accent: 'libro', rubro: 'personas' }],
  ['/admin/familias', { icon: 'hijo', accent: 'bebe', rubro: 'personas' }],
  ['/admin/docentes', { icon: 'docente', accent: 'libro', rubro: 'personas' }],
  ['/admin/aulas', { icon: 'aula', accent: 'alumnos', rubro: 'academico' }],
  ['/admin/clases', { icon: 'horario', accent: 'libro', rubro: 'agenda' }],
  ['/admin/escuela', { icon: 'estructura', accent: 'docente', rubro: 'academico' }],
  ['/admin/lugares-qr', { icon: 'qr', accent: 'aula', rubro: 'acceso' }],
  ['/admin/datos-bancarios', { icon: 'banco', accent: 'pagos', rubro: 'pagos' }],
  ['/admin/cobro', { icon: 'cartera', accent: 'pagos', rubro: 'pagos' }],
  ['/admin/configuracion', { icon: 'ajustes', accent: 'escudo', rubro: 'sistema' }],
  ['/admin/giro', { icon: 'estructura', accent: 'libro', rubro: 'sistema' }],
  ['/admin/ajustes', { icon: 'ajustes', accent: 'estructura', rubro: 'sistema' }],
  ['/admin/permisos', { icon: 'escudo', accent: 'rol', rubro: 'sistema' }],
  ['/admin/respaldo', { icon: 'respaldo', accent: 'nube', rubro: 'sistema' }],
  ['/admin/bitacora', { icon: 'bitacora', accent: 'ojo', rubro: 'sistema' }],
  ['/admin/entradas', { icon: 'qr', accent: 'check', rubro: 'acceso' }],
  ['/admin/calificaciones', { icon: 'calificaciones', accent: 'docente', rubro: 'academico' }],
  ['/admin/calendario', { icon: 'calendario', accent: 'horario', rubro: 'agenda' }],
  ['/admin/progreso', { icon: 'historial', accent: 'calificaciones', rubro: 'academico' }],
  ['/docente/progreso', { icon: 'historial', accent: 'calificaciones', rubro: 'academico' }],
  ['/familia/progreso', { icon: 'historial', accent: 'calificaciones', rubro: 'academico' }],
  ['/alumno/progreso', { icon: 'historial', accent: 'calificaciones', rubro: 'academico' }],
  ['/docente', { icon: 'docente', accent: 'libro', rubro: 'inicio' }],
  ['/docente/asistencia', { icon: 'asistencia', accent: 'check', rubro: 'agenda' }],
  ['/docente/calificaciones', { icon: 'calificaciones', accent: 'docente', rubro: 'academico' }],
  ['/docente/tareas', { icon: 'tareas', accent: 'libro', rubro: 'academico' }],
  ['/docente/horario', { icon: 'horario', accent: 'calendario', rubro: 'agenda' }],
  ['/docente/entradas', { icon: 'qr', accent: 'check', rubro: 'acceso' }],
  ['/docente/novedades', { icon: 'camara', accent: 'hijo', rubro: 'comunicacion' }],
  ['/docente/chat', { icon: 'chat', accent: 'mensajes', rubro: 'comunicacion' }],
  ['/familia', { icon: 'hijo', accent: 'bebe', rubro: 'inicio' }],
  ['/familia/hijo', { icon: 'libro', accent: 'docente', rubro: 'personas' }],
  ['/familia/calendario', { icon: 'calendario', accent: 'horario', rubro: 'agenda' }],
  ['/familia/pagos', { icon: 'pagos', accent: 'tarjeta', rubro: 'pagos' }],
  ['/familia/tarjetas', { icon: 'tarjeta', accent: 'candado', rubro: 'pagos' }],
  ['/familia/qr', { icon: 'qr', accent: 'check', rubro: 'acceso' }],
  ['/familia/chat', { icon: 'chat', accent: 'mensajes', rubro: 'comunicacion' }],
  ['/alumno', { icon: 'libro', accent: 'docente', rubro: 'inicio' }],
  ['/alumno/horario', { icon: 'horario', accent: 'calendario', rubro: 'agenda' }],
  ['/alumno/tareas', { icon: 'tareas', accent: 'libro', rubro: 'academico' }],
  ['/alumno/calificaciones', { icon: 'calificaciones', accent: 'docente', rubro: 'academico' }],
  ['/alumno/qr', { icon: 'qr', accent: 'check', rubro: 'acceso' }],
  ['/avisos', { icon: 'avisos', accent: 'campana', rubro: 'comunicacion' }],
  ['/notificaciones', { icon: 'campana', accent: 'avisos', rubro: 'comunicacion' }],
  ['/pagos', { icon: 'pagos', accent: 'factura', rubro: 'pagos' }],
  ['/facturacion', { icon: 'factura', accent: 'pagos', rubro: 'pagos' }],
  ['/alumno/pagos', { icon: 'pagos', accent: 'factura', rubro: 'pagos' }],
  ['/admin/suscripcion', { icon: 'tarjeta', accent: 'escudo', rubro: 'pagos' }],
  ['/admin/usuarios-campus', { icon: 'alumnos', accent: 'campus', rubro: 'personas' }],
  ['/modulo/campus', { icon: 'campus', accent: 'libro', rubro: 'academico' }],
  ['/grupos', { icon: 'alumnos', accent: 'libro', rubro: 'personas' }],
  ['/ajustes/notificaciones', { icon: 'campana', accent: 'pantalla', rubro: 'comunicacion' }],
  ['/accesibilidad', { icon: 'accesibilidad', accent: 'escudo', rubro: 'sistema' }],
  ['/privacidad', { icon: 'candado', accent: 'escudo', rubro: 'sistema' }],
  ['/perfil', { icon: 'persona', accent: 'camara', rubro: 'personas' }],
  ['/mas', { icon: 'menu', accent: 'ajustes', rubro: 'sistema' }],
]

/** La sección de una ruta (con o sin `?…`). */
export function artFor(ruta: string): HeaderArt {
  const pathname = ruta.split('?')[0]!
  let best: HeaderArt = { icon: 'inicio', accent: 'libro', rubro: 'inicio' }
  let len = -1
  for (const [p, art] of ART) {
    const hit = pathname === p || pathname.startsWith(`${p}/`)
    if (hit && p.length > len) {
      best = art
      len = p.length
    }
  }
  return best
}

/** Clase del rubro al que pertenece una ruta: su color sólido es el mismo en todos los perfiles (index.css, `.rubro-*`). */
export const rubroDe = (ruta: string) => `rubro-${artFor(ruta).rubro}`
