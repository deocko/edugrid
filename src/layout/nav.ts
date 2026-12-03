import type { IconName } from '../components/Icon'
import type { Role, Session, SubjectColor } from '../data/types'
import { textosDe, type Textos } from '../lib/idioma'
import type { EtiquetaMenu, RutaMenu } from '../lib/idiomaPanel'
import { inicioDe, puedeAbrir, puedeVer } from '../lib/roles'

/** Textos del marco en el idioma elegido (Mensaje 27). Sin ellos, español. */
type TextosPanel = Textos['panel']
const ES = textosDe('es').panel

/** Sección del menú: ruta, ícono y permisos. Su nombre sale del diccionario por ruta (Mensaje 27). */
interface NavDef {
  to: RutaMenu
  icon: IconName
  end?: boolean
}

export interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
  /** Etiqueta corta para la barra inferior en celular. */
  short?: string
}

const NAV: Record<Role, NavDef[]> = {
  admin: [
    { to: '/admin', icon: 'inicio', end: true },
    { to: '/admin/entradas', icon: 'qr' },
    { to: '/admin/alumnos', icon: 'alumnos' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/admin/familias', icon: 'hijo' },
    { to: '/admin/docentes', icon: 'docente' },
    { to: '/admin/calificaciones', icon: 'calificaciones' },
    { to: '/admin/calendario', icon: 'calendario' },
    { to: '/admin/clases', icon: 'horario' },
    { to: '/admin/aulas', icon: 'aula' },
    { to: '/admin/escuela', icon: 'estructura' },
    { to: '/pagos', icon: 'pagos' },
    { to: '/facturacion', icon: 'factura' },
    { to: '/admin/ajustes', icon: 'ajustes' },
    { to: '/admin/permisos', icon: 'escudo' },
    { to: '/admin/bitacora', icon: 'bitacora' },
  ],
  docente: [
    { to: '/docente', icon: 'inicio', end: true },
    { to: '/docente/entradas', icon: 'qr' },
    { to: '/docente/novedades', icon: 'camara' },
    { to: '/docente/chat', icon: 'chat' },
    { to: '/docente/asistencia', icon: 'asistencia' },
    { to: '/docente/calificaciones', icon: 'calificaciones' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/docente/tareas', icon: 'tareas' },
    { to: '/docente/horario', icon: 'horario' },
  ],
  familia: [
    { to: '/familia', icon: 'hijo', end: true },
    { to: '/familia/qr', icon: 'qr' },
    { to: '/familia/chat', icon: 'chat' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/familia/calendario', icon: 'calendario' },
    { to: '/familia/pagos', icon: 'pagos' },
    { to: '/familia/tarjetas', icon: 'tarjeta' },
  ],
  alumno: [
    { to: '/alumno', icon: 'inicio', end: true },
    { to: '/alumno/horario', icon: 'horario' },
    { to: '/alumno/tareas', icon: 'tareas' },
    { to: '/alumno/calificaciones', icon: 'calificaciones' },
    { to: '/alumno/qr', icon: 'qr' },
    { to: '/alumno/pagos', icon: 'pagos' },
    { to: '/avisos', icon: 'avisos' },
  ],
}

/** Tarjeta de «Configuración»/«Más»: ruta, ícono y color. Nombre y descripción salen del diccionario. */
interface SettingsDef {
  to: string
  icon: IconName
  /** Tono pastel de la tarjeta (usa la misma paleta accesible de las materias). */
  color: SubjectColor
}

export interface SettingsItem extends SettingsDef {
  label: string
  description: string
}

/**
 * Secciones que la dirección abre desde «Configuración»: en el celular sustituye al botón «Más»
 * y muestra una tarjeta por sección.
 */
const ADMIN_SETTINGS: SettingsDef[] = [
  { to: '/perfil', icon: 'persona', color: 'indigo' },
  { to: '/ajustes/notificaciones', icon: 'campana', color: 'naranja' },
  { to: '/admin/familias', icon: 'hijo', color: 'rosa' },
  { to: '/admin/docentes', icon: 'docente', color: 'azul' },
  { to: '/admin/calificaciones', icon: 'calificaciones', color: 'morado' },
  { to: '/admin/calendario', icon: 'calendario', color: 'naranja' },
  { to: '/admin/clases', icon: 'horario', color: 'turquesa' },
  { to: '/admin/aulas', icon: 'aula', color: 'verde' },
  { to: '/admin/escuela', icon: 'estructura', color: 'indigo' },
  { to: '/pagos', icon: 'pagos', color: 'ambar' },
  { to: '/facturacion', icon: 'factura', color: 'rojo' },
  { to: '/admin/cobro', icon: 'cartera', color: 'verde' },
  { to: '/admin/datos-bancarios', icon: 'banco', color: 'ambar' },
  { to: '/admin/configuracion', icon: 'ajustes', color: 'azul' },
  { to: '/admin/lugares-qr', icon: 'qr', color: 'verde' },
  { to: '/admin/permisos', icon: 'escudo', color: 'morado' },
  { to: '/admin/respaldo', icon: 'nube', color: 'turquesa' },
  { to: '/admin/bitacora', icon: 'bitacora', color: 'gris' },
  { to: '/privacidad', icon: 'candado', color: 'turquesa' },
]

/** Lo que no cabe en la barra inferior del celular, en tarjetas: docente, familia y alumno. */
const MORE_ITEMS: Record<Exclude<Role, 'admin'>, SettingsDef[]> = {
  docente: [
    { to: '/perfil', icon: 'persona', color: 'azul' },
    { to: '/docente/asistencia', icon: 'asistencia', color: 'verde' },
    { to: '/docente/calificaciones', icon: 'calificaciones', color: 'morado' },
    { to: '/avisos', icon: 'avisos', color: 'naranja' },
    { to: '/docente/tareas', icon: 'tareas', color: 'rosa' },
    { to: '/docente/horario', icon: 'horario', color: 'turquesa' },
    { to: '/ajustes/notificaciones', icon: 'campana', color: 'ambar' },
    { to: '/privacidad', icon: 'candado', color: 'gris' },
  ],
  familia: [
    { to: '/perfil', icon: 'persona', color: 'azul' },
    { to: '/familia/calendario', icon: 'calendario', color: 'naranja' },
    { to: '/familia/pagos', icon: 'pagos', color: 'ambar' },
    { to: '/familia/tarjetas', icon: 'tarjeta', color: 'morado' },
    { to: '/ajustes/notificaciones', icon: 'campana', color: 'rosa' },
    { to: '/privacidad', icon: 'candado', color: 'turquesa' },
  ],
  alumno: [
    { to: '/perfil', icon: 'persona', color: 'morado' },
    { to: '/alumno/qr', icon: 'qr', color: 'azul' },
    { to: '/alumno/pagos', icon: 'pagos', color: 'ambar' },
    { to: '/avisos', icon: 'avisos', color: 'naranja' },
    { to: '/ajustes/notificaciones', icon: 'campana', color: 'verde' },
    { to: '/privacidad', icon: 'candado', color: 'turquesa' },
  ],
}

type QuienNavega = Pick<Session, 'role' | 'permisos'>

/** E2: ¿el personal con rol tiene alguna sección de configuración? Sin ella, su menú no dice «Configuración». */
const sinConfiguracion = (who: QuienNavega) => who.role === 'admin' && !!who.permisos && !puedeVer(who.permisos, 'configuracion')
const PERFIL_ITEM: NavDef = { to: '/perfil', icon: 'persona' }

const etiquetar = (d: NavDef, tx: TextosPanel): NavItem => {
  const e: EtiquetaMenu = tx.menu[d.to]
  return { ...d, label: e.label, ...(e.short ? { short: e.short } : {}) }
}

type Nombres = Record<string, { label: string; description: string } | undefined>
const tarjetas = (role: Role, defs: SettingsDef[], tx: TextosPanel): SettingsItem[] =>
  defs.map((d) => {
    const e = (tx.tarjetas[role] as Nombres)[d.to] ?? (ES.tarjetas[role] as Nombres)[d.to]
    return { ...d, label: e?.label ?? d.to, description: e?.description ?? '' }
  })

/**
 * Pantalla de tarjetas de cada perfil: «Configuración» para dirección y «Más» para los demás. Con rol, solo sus secciones.
 * `short` es el nombre en la barra de celulares angostos; `ajustes` dice si es la pantalla de configuración (ícono de engrane).
 */
export const hubFor = (who: QuienNavega, tx: TextosPanel = ES) => {
  if (who.role === 'admin') {
    const sin = sinConfiguracion(who)
    return {
      to: '/admin/ajustes',
      label: sin ? tx.hub.mas : tx.hub.configuracion,
      short: sin ? undefined : tx.hub.configuracionAngosto,
      ajustes: !sin,
      title: sin ? tx.hub.masOpciones : tx.hub.configuracion,
      subtitle: who.permisos ? tx.hub.subRol : tx.hub.subDireccion,
      items: tarjetas('admin', ADMIN_SETTINGS, tx).filter((i) => puedeAbrir(who.permisos, i.to)),
    }
  }
  return { to: '/mas', label: tx.hub.mas, short: undefined, ajustes: false, title: tx.hub.masOpciones, subtitle: tx.hub.subMas, items: tarjetas(who.role, MORE_ITEMS[who.role], tx) }
}

/** Menú del perfil; el personal con rol solo ve los módulos de su rol. */
export const navFor = (who: QuienNavega, tx: TextosPanel = ES): NavItem[] => {
  if (who.role !== 'admin') return NAV[who.role].map((d) => etiquetar(d, tx))
  const items = NAV.admin.filter((i) => puedeAbrir(who.permisos, i.to))
  // E2: un rol sin secciones de configuración (Caja, Control Escolar…) no ve «Configuración»; ve «Mi perfil».
  return (sinConfiguracion(who) ? items.map((i) => (i.to === '/admin/ajustes' ? PERFIL_ITEM : i)) : items).map((d) => etiquetar(d, tx))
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
