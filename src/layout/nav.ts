import type { IconName } from '../components/Icon'
import type { Role, Session, SubjectColor } from '../data/types'
import { inicioDe, puedeAbrir, puedeVer } from '../lib/roles'

export interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
  /** Etiqueta corta para la barra inferior en celular. */
  short?: string
}

export const NAV: Record<Role, NavItem[]> = {
  admin: [
    { to: '/admin', label: 'Inicio', icon: 'inicio', end: true },
    { to: '/admin/entradas', label: 'Entradas y salidas', short: 'Entradas', icon: 'qr' },
    { to: '/admin/alumnos', label: 'Alumnos', icon: 'alumnos' },
    { to: '/avisos', label: 'Avisos', icon: 'avisos' },
    { to: '/admin/familias', label: 'Familias', icon: 'hijo' },
    { to: '/admin/docentes', label: 'Docentes', icon: 'docente' },
    { to: '/admin/calificaciones', label: 'Calificaciones', icon: 'calificaciones' },
    { to: '/admin/calendario', label: 'Calendario', icon: 'calendario' },
    { to: '/admin/clases', label: 'Clases', icon: 'horario' },
    { to: '/admin/aulas', label: 'Aulas', icon: 'aula' },
    { to: '/admin/escuela', label: 'Ciclos y grupos', icon: 'estructura' },
    { to: '/pagos', label: 'Pagos', icon: 'pagos' },
    { to: '/facturacion', label: 'Facturación', icon: 'factura' },
    { to: '/admin/ajustes', label: 'Configuración', icon: 'ajustes' },
    { to: '/admin/permisos', label: 'Roles y permisos', icon: 'escudo' },
    { to: '/admin/bitacora', label: 'Bitácora', icon: 'bitacora' },
  ],
  docente: [
    { to: '/docente', label: 'Inicio', icon: 'inicio', end: true },
    { to: '/docente/entradas', label: 'Escanear QR', short: 'Escanear', icon: 'qr' },
    { to: '/docente/novedades', label: 'Novedades', icon: 'camara' },
    { to: '/docente/chat', label: 'Chat', icon: 'chat' },
    { to: '/docente/asistencia', label: 'Asistencia', icon: 'asistencia' },
    { to: '/docente/calificaciones', label: 'Calificaciones', short: 'Calificar', icon: 'calificaciones' },
    { to: '/avisos', label: 'Avisos', icon: 'avisos' },
    { to: '/docente/tareas', label: 'Tareas', icon: 'tareas' },
    { to: '/docente/horario', label: 'Horario', icon: 'horario' },
  ],
  familia: [
    { to: '/familia', label: 'Mis hijos', icon: 'hijo', end: true },
    { to: '/familia/qr', label: 'Credencial QR', short: 'QR', icon: 'qr' },
    { to: '/familia/chat', label: 'Chat', icon: 'chat' },
    { to: '/avisos', label: 'Avisos', icon: 'avisos' },
    { to: '/familia/calendario', label: 'Calendario', icon: 'calendario' },
    { to: '/familia/pagos', label: 'Pagos', icon: 'pagos' },
    { to: '/familia/tarjetas', label: 'Mis tarjetas', short: 'Tarjetas', icon: 'tarjeta' },
  ],
  alumno: [
    { to: '/alumno', label: 'Inicio', icon: 'inicio', end: true },
    { to: '/alumno/horario', label: 'Horario', icon: 'horario' },
    { to: '/alumno/tareas', label: 'Tareas', icon: 'tareas' },
    { to: '/alumno/calificaciones', label: 'Calificaciones', short: 'Boleta', icon: 'calificaciones' },
    { to: '/alumno/qr', label: 'Mi credencial QR', short: 'QR', icon: 'qr' },
    { to: '/alumno/pagos', label: 'Pagos', icon: 'pagos' },
    { to: '/avisos', label: 'Avisos', icon: 'avisos' },
  ],
}

export interface SettingsItem {
  to: string
  label: string
  icon: IconName
  description: string
  /** Tono pastel de la tarjeta (usa la misma paleta accesible de las materias). */
  color: SubjectColor
}

/**
 * Secciones que la dirección abre desde «Configuración»: en el celular sustituye al botón «Más»
 * y muestra una tarjeta por sección.
 */
export const ADMIN_SETTINGS: SettingsItem[] = [
  { to: '/perfil', label: 'Perfil', icon: 'persona', description: 'Tu foto, correo y teléfono', color: 'indigo' },
  { to: '/admin/familias', label: 'Familias', icon: 'hijo', description: 'Tutores, datos fiscales y hermanos', color: 'rosa' },
  { to: '/admin/docentes', label: 'Docentes', icon: 'docente', description: 'Catálogo, grupos y materias', color: 'azul' },
  { to: '/admin/calificaciones', label: 'Calificaciones', icon: 'calificaciones', description: 'Captura y cierre por trimestre', color: 'morado' },
  { to: '/admin/calendario', label: 'Calendario', icon: 'calendario', description: 'Eventos, trimestres y tareas', color: 'naranja' },
  { to: '/admin/clases', label: 'Clases', icon: 'horario', description: 'Horario de cada grupo', color: 'turquesa' },
  { to: '/admin/aulas', label: 'Aulas', icon: 'aula', description: 'Salones, cupo y espacios', color: 'verde' },
  { to: '/admin/escuela', label: 'Ciclos y grupos', icon: 'estructura', description: 'Ciclos, grados, grupos y materias', color: 'indigo' },
  { to: '/pagos', label: 'Pagos', icon: 'pagos', description: 'Cargos, cobros y adeudos', color: 'ambar' },
  { to: '/facturacion', label: 'Facturación', icon: 'factura', description: 'CFDI de demostración', color: 'rojo' },
  { to: '/admin/cobro', label: 'Cobro', icon: 'cartera', description: 'Tarjeta, SPEI, OXXO, efectivo y depósito', color: 'verde' },
  { to: '/admin/datos-bancarios', label: 'Datos bancarios', icon: 'banco', description: 'CLABE para SPEI y depósitos', color: 'ambar' },
  { to: '/admin/configuracion', label: 'Marca', icon: 'ajustes', description: 'Logo, colores, tarjetas y menú', color: 'azul' },
  { to: '/admin/lugares-qr', label: 'Entradas QR', icon: 'qr', description: 'Dónde se escanean entradas y salidas', color: 'verde' },
  { to: '/admin/permisos', label: 'Roles y permisos', icon: 'escudo', description: 'Qué ve cada perfil y los roles del personal', color: 'morado' },
  { to: '/admin/respaldo', label: 'Respaldo y almacenamiento', icon: 'nube', description: 'Dónde se guarda la copia de la escuela', color: 'turquesa' },
  { to: '/admin/bitacora', label: 'Bitácora', icon: 'bitacora', description: 'Accesos y cambios', color: 'gris' },
  { to: '/privacidad', label: 'Privacidad', icon: 'candado', description: 'Aviso de privacidad', color: 'turquesa' },
]

/** Lo que no cabe en la barra inferior del celular, en tarjetas: docente, familia y alumno. */
export const MORE_ITEMS: Record<Exclude<Role, 'admin'>, SettingsItem[]> = {
  docente: [
    { to: '/perfil', label: 'Perfil', icon: 'persona', description: 'Tu foto, correo y teléfono', color: 'azul' },
    { to: '/docente/asistencia', label: 'Asistencia', icon: 'asistencia', description: 'Pase de lista del día', color: 'verde' },
    { to: '/docente/calificaciones', label: 'Calificaciones', icon: 'calificaciones', description: 'Captura por materia y trimestre', color: 'morado' },
    { to: '/avisos', label: 'Avisos', icon: 'avisos', description: 'Mensajes a tus grupos', color: 'naranja' },
    { to: '/docente/tareas', label: 'Tareas', icon: 'tareas', description: 'Deja y revisa tareas', color: 'rosa' },
    { to: '/docente/horario', label: 'Horario', icon: 'horario', description: 'Tus clases de la semana', color: 'turquesa' },
    { to: '/privacidad', label: 'Privacidad', icon: 'candado', description: 'Aviso de privacidad', color: 'gris' },
  ],
  familia: [
    { to: '/perfil', label: 'Perfil', icon: 'persona', description: 'Tu foto, correo y teléfono', color: 'azul' },
    { to: '/familia/calendario', label: 'Calendario', icon: 'calendario', description: 'Eventos, tareas y entradas', color: 'naranja' },
    { to: '/familia/pagos', label: 'Pagos', icon: 'pagos', description: 'Colegiaturas y estado de cuenta', color: 'ambar' },
    { to: '/familia/tarjetas', label: 'Mis tarjetas', icon: 'tarjeta', description: 'Tarjetas para pagar en la app', color: 'morado' },
    { to: '/privacidad', label: 'Privacidad', icon: 'candado', description: 'Aviso de privacidad', color: 'turquesa' },
  ],
  alumno: [
    { to: '/perfil', label: 'Perfil', icon: 'persona', description: 'Tu foto, correo y teléfono', color: 'morado' },
    { to: '/alumno/qr', label: 'Mi credencial', icon: 'qr', description: 'Tu código QR para entrar', color: 'azul' },
    { to: '/alumno/pagos', label: 'Pagos', icon: 'pagos', description: 'Tus cargos y estado de cuenta', color: 'ambar' },
    { to: '/avisos', label: 'Avisos', icon: 'avisos', description: 'Lo que manda tu escuela', color: 'naranja' },
    { to: '/privacidad', label: 'Privacidad', icon: 'candado', description: 'Aviso de privacidad', color: 'turquesa' },
  ],
}

type QuienNavega = Pick<Session, 'role' | 'permisos'>

/** E2: ¿el personal con rol tiene alguna sección de configuración? Sin ella, su menú no dice «Configuración». */
const sinConfiguracion = (who: QuienNavega) => who.role === 'admin' && !!who.permisos && !puedeVer(who.permisos, 'configuracion')
const PERFIL_ITEM: NavItem = { to: '/perfil', label: 'Mi perfil', short: 'Perfil', icon: 'persona' }

/** Pantalla de tarjetas de cada perfil: «Configuración» para dirección y «Más» para los demás. Con rol, solo sus secciones. */
export const hubFor = (who: QuienNavega) =>
  who.role === 'admin'
    ? {
        to: '/admin/ajustes',
        label: sinConfiguracion(who) ? 'Más' : 'Configuración',
        title: sinConfiguracion(who) ? 'Más opciones' : 'Configuración',
        subtitle: who.permisos ? 'Las secciones de tu rol, en un solo lugar.' : 'Todo lo que administra la dirección, en un solo lugar.',
        items: ADMIN_SETTINGS.filter((i) => puedeAbrir(who.permisos, i.to)),
      }
    : { to: '/mas', label: 'Más', title: 'Más opciones', subtitle: 'Todo lo que no cabe en la barra de abajo, en un solo lugar.', items: MORE_ITEMS[who.role] }

/** Menú del perfil; el personal con rol solo ve los módulos de su rol. */
export const navFor = (who: QuienNavega): NavItem[] => {
  if (who.role !== 'admin') return NAV[who.role]
  const items = NAV.admin.filter((i) => puedeAbrir(who.permisos, i.to))
  // E2: un rol sin secciones de configuración (Caja, Control Escolar…) no ve «Configuración»; ve «Mi perfil».
  return sinConfiguracion(who) ? items.map((i) => (i.to === '/admin/ajustes' ? PERFIL_ITEM : i)) : items
}

/** Inicio de cada sesión: el personal con rol entra a la primera sección que puede abrir. */
export const homeFor = (who: QuienNavega): string =>
  who.role === 'admin' && who.permisos ? inicioDe(who.permisos, [...NAV.admin.map((i) => i.to), ...ADMIN_SETTINGS.map((i) => i.to)]) : `/${who.role}`

/** ¿La ruta pertenece a la pantalla de tarjetas? (para marcar la pestaña activa en el celular) */
export const inHub = (who: QuienNavega, pathname: string) => {
  const hub = hubFor(who)
  return pathname === hub.to || hub.items.some((i) => pathname === i.to || pathname.startsWith(`${i.to}/`))
}

/** Módulo de EDUGRID al que pertenece cada vista (se muestra arriba del título). */
const MODULES: [prefix: string, name: string][] = [
  ['/familia/pagos', 'EDUGRID Pay'],
  ['/alumno/pagos', 'EDUGRID Pay'],
  ['/admin/cobro', 'EDUGRID Pay'],
  ['/familia/tarjetas', 'EDUGRID Pay'],
  ['/pagos', 'EDUGRID Pay'],
  ['/facturacion', 'EDUGRID Pay'],
  ['/avisos', 'EDUGRID Connect'],
  ['/notificaciones', 'EDUGRID Connect'],
  ['/docente/chat', 'EDUGRID Connect'],
  ['/familia/chat', 'EDUGRID Connect'],
  ['/admin', 'EDUGRID Admin'],
  ['/alumnos/', 'EDUGRID Admin'],
  ['/docente', 'EDUGRID Academy'],
  ['/familia', 'EDUGRID Family'],
  ['/alumno', 'EDUGRID Student'],
]

export function moduleForPath(pathname: string): string | null {
  const hit = MODULES.find(([p]) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`))
  return hit ? hit[1] : null
}
