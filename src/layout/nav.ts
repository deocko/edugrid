import type { IconName } from '../components/Icon'
import type { Role, Session } from '../data/types'
import { textosDe, type Textos } from '../lib/idioma'
import type { EtiquetaMenu, GrupoMenu, RutaMenu, TemaHub } from '../lib/idiomaPanel'
import { giroPermite } from '../lib/giro'
import { inicioDe, puedeAbrir, puedeVer } from '../lib/roles'
import { RUTA_CAMPUS, RUTA_USUARIOS_CAMPUS, rutaPermitida } from '../lib/productos'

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
    // Mensaje 48: pestaña Campus (aula virtual del Mensaje 47). Solo se ve si el derecho incluye campus.
    { to: RUTA_CAMPUS, icon: 'campus' },
    // Mensaje 52: solo con el campus contratado (rutaPermitida la deja fuera con gestión).
    { to: RUTA_USUARIOS_CAMPUS, icon: 'alumnos' },
    { to: '/admin/entradas', icon: 'qr' },
    { to: '/admin/alumnos', icon: 'alumnos' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/admin/familias', icon: 'hijo' },
    { to: '/admin/docentes', icon: 'docente' },
    { to: '/admin/calificaciones', icon: 'calificaciones' },
    { to: '/admin/progreso', icon: 'historial' },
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
    { to: RUTA_CAMPUS, icon: 'campus' },
    { to: '/docente/entradas', icon: 'qr' },
    { to: '/docente/novedades', icon: 'camara' },
    { to: '/docente/chat', icon: 'chat' },
    { to: '/docente/asistencia', icon: 'asistencia' },
    { to: '/docente/calificaciones', icon: 'calificaciones' },
    { to: '/docente/progreso', icon: 'historial' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/docente/tareas', icon: 'tareas' },
    { to: '/docente/horario', icon: 'horario' },
  ],
  familia: [
    { to: '/familia', icon: 'hijo', end: true },
    { to: RUTA_CAMPUS, icon: 'campus' },
    { to: '/familia/progreso', icon: 'historial' },
    { to: '/familia/qr', icon: 'qr' },
    { to: '/familia/chat', icon: 'chat' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/familia/calendario', icon: 'calendario' },
    { to: '/familia/pagos', icon: 'pagos' },
    { to: '/familia/tarjetas', icon: 'tarjeta' },
  ],
  alumno: [
    { to: '/alumno', icon: 'inicio', end: true },
    { to: RUTA_CAMPUS, icon: 'campus' },
    { to: '/alumno/horario', icon: 'horario' },
    { to: '/alumno/tareas', icon: 'tareas' },
    { to: '/alumno/calificaciones', icon: 'calificaciones' },
    { to: '/alumno/progreso', icon: 'historial' },
    { to: '/alumno/qr', icon: 'qr' },
    { to: '/alumno/pagos', icon: 'pagos' },
    { to: '/avisos', icon: 'avisos' },
  ],
}

/** Tarjeta de «Configuración»/«Más»: ruta e ícono; el color es el de su sección (`rubroDe`). Nombre y descripción salen del diccionario. */
interface SettingsDef {
  to: string
  icon: IconName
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
  { to: '/perfil', icon: 'persona' },
  { to: '/ajustes/notificaciones', icon: 'campana' },
  { to: RUTA_USUARIOS_CAMPUS, icon: 'alumnos' },
  { to: '/admin/familias', icon: 'hijo' },
  { to: '/admin/docentes', icon: 'docente' },
  { to: '/admin/calificaciones', icon: 'calificaciones' },
  { to: '/admin/progreso', icon: 'historial' },
  { to: '/admin/calendario', icon: 'calendario' },
  { to: '/admin/clases', icon: 'horario' },
  { to: '/admin/aulas', icon: 'aula' },
  { to: '/admin/escuela', icon: 'estructura' },
  { to: '/pagos', icon: 'pagos' },
  { to: '/facturacion', icon: 'factura' },
  { to: '/admin/cobro', icon: 'cartera' },
  { to: '/admin/datos-bancarios', icon: 'banco' },
  { to: '/admin/configuracion', icon: 'ajustes' },
  { to: '/admin/lugares-qr', icon: 'qr' },
  { to: '/admin/permisos', icon: 'escudo' },
  { to: '/admin/respaldo', icon: 'respaldo' },
  { to: '/admin/entradas', icon: 'camara' },
  { to: '/admin/suscripcion', icon: 'tarjeta' },
  { to: '/admin/bitacora', icon: 'bitacora' },
  { to: '/admin/giro', icon: 'estructura' },
  { to: '/privacidad', icon: 'candado' },
]

/**
 * Lo que no cabe en la barra inferior del celular, en tarjetas: docente, familia y alumno. Mensaje 98: todo lo que está
 * en el menú lateral y no en la barra está aquí, para no perder nada al pasar de un menú a otro.
 */
const MORE_ITEMS: Record<Exclude<Role, 'admin'>, SettingsDef[]> = {
  docente: [
    { to: '/perfil', icon: 'persona' },
    { to: '/docente/asistencia', icon: 'asistencia' },
    { to: '/docente/calificaciones', icon: 'calificaciones' },
    { to: '/docente/progreso', icon: 'historial' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/docente/tareas', icon: 'tareas' },
    { to: '/docente/horario', icon: 'horario' },
    { to: '/docente/chat', icon: 'chat' },
    { to: '/docente/novedades', icon: 'camara' },
    { to: '/docente/entradas', icon: 'qr' },
    { to: '/ajustes/notificaciones', icon: 'campana' },
    { to: '/privacidad', icon: 'candado' },
  ],
  familia: [
    { to: '/perfil', icon: 'persona' },
    { to: '/familia/progreso', icon: 'historial' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/familia/calendario', icon: 'calendario' },
    { to: '/familia/pagos', icon: 'pagos' },
    { to: '/familia/tarjetas', icon: 'tarjeta' },
    { to: '/ajustes/notificaciones', icon: 'campana' },
    { to: '/privacidad', icon: 'candado' },
  ],
  alumno: [
    { to: '/perfil', icon: 'persona' },
    { to: '/alumno/calificaciones', icon: 'calificaciones' },
    { to: '/alumno/progreso', icon: 'historial' },
    { to: '/alumno/qr', icon: 'qr' },
    { to: '/alumno/pagos', icon: 'pagos' },
    { to: '/avisos', icon: 'avisos' },
    { to: '/ajustes/notificaciones', icon: 'campana' },
    { to: '/privacidad', icon: 'candado' },
  ],
}

const RUTA_TARJETAS = '/familia/tarjetas'
interface TemaDef {
  id: TemaHub
  rutas: string[]
}
type QuienNavega = Pick<Session, 'role' | 'permisos' | 'conCuenta' | 'producto' | 'campusDemo' | 'giro'>

const conTarjetas = (who: QuienNavega, ruta: string) => ruta !== RUTA_TARJETAS || !who.conCuenta

/**
 * Qué pantallas del menú se ven:
 * - Mensaje 47: el campus virtual solo existe con la cuenta de la escuela (sin demo pública del campus).
 * - Mensaje 48: el derecho de la escuela (base, campus o ambos) decide si aparece Campus y, con solo campus,
 *   deja únicamente Campus, Usuarios y roles y Configuración/Perfil.
 * - Mensaje 114: «Mis tarjetas» guarda tarjetas de prueba para el pago de demostración: solo en la demo pública.
 * - Mensaje 125: «Progreso», solo si el giro lo lleva.
 * - Mensaje 53: en la demo pública, el interruptor «Campus virtual» prendido muestra Campus (producto «ambos»).
 */
const visible = (who: QuienNavega) => (d: NavDef) => giroPermite(who.giro, d.to) && conTarjetas(who, d.to) && (d.to !== RUTA_CAMPUS || !!who.conCuenta || !!who.campusDemo) && rutaPermitida(who.producto, d.to)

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
 * Las tarjetas de «Configuración» y «Más» por tema, con los nombres de los grupos del menú lateral. Solo las acomoda: qué
 * tarjetas ve cada quien lo decide `hubFor`. Un tema sin tarjetas para ese rol no aparece.
 */
const CUENTA: TemaDef = { id: 'miCuenta', rutas: ['/perfil', '/ajustes/notificaciones', '/privacidad'] }
const TEMAS: Record<Role, TemaDef[]> = {
  admin: [
    CUENTA,
    { id: 'comunidad', rutas: [RUTA_USUARIOS_CAMPUS, '/admin/familias', '/admin/docentes'] },
    { id: 'academica', rutas: ['/admin/calificaciones', '/admin/progreso', '/admin/calendario', '/admin/clases', '/admin/aulas', '/admin/escuela'] },
    { id: 'finanzas', rutas: ['/pagos', '/facturacion', '/admin/cobro', '/admin/datos-bancarios', '/admin/suscripcion'] },
    { id: 'controlAcceso', rutas: ['/admin/lugares-qr', '/admin/entradas'] },
    { id: 'sistema', rutas: ['/admin/configuracion', '/admin/permisos', '/admin/respaldo', '/admin/bitacora', '/admin/giro'] },
  ],
  docente: [
    CUENTA,
    { id: 'jornada', rutas: ['/docente/asistencia', '/docente/horario', '/docente/entradas'] },
    { id: 'gestion', rutas: ['/docente/calificaciones', '/docente/progreso', '/docente/tareas'] },
    { id: 'comunicacion', rutas: ['/avisos', '/docente/chat', '/docente/novedades'] },
  ],
  familia: [
    CUENTA,
    { id: 'progreso', rutas: ['/familia/progreso'] },
    { id: 'comunicacionAgenda', rutas: ['/avisos', '/familia/calendario'] },
    { id: 'finanzasFamiliares', rutas: ['/familia/pagos', RUTA_TARJETAS] },
  ],
  alumno: [CUENTA, { id: 'miEscuela', rutas: ['/alumno/calificaciones', '/alumno/progreso', '/alumno/qr', '/alumno/pagos', '/avisos'] }],
}

/** Una sección de la pantalla de tarjetas, con su título. */
export interface SeccionHub {
  id: TemaHub
  titulo: string
  items: SettingsItem[]
}

/** Las tarjetas de `hubFor` repartidas por tema. */
export const seccionesDelHub = (role: Role, items: readonly SettingsItem[], tx: TextosPanel = ES): SeccionHub[] =>
  TEMAS[role]
    .map(({ id, rutas }) => ({ id, titulo: tx.temas[id], items: rutas.map((r) => items.find((i) => i.to === r)).filter((i): i is SettingsItem => !!i) }))
    .filter((s) => s.items.length > 0)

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
      items: tarjetas('admin', ADMIN_SETTINGS, tx).filter((i) => puedeAbrir(who.permisos, i.to) && giroPermite(who.giro, i.to) && rutaPermitida(who.producto, i.to)),
    }
  }
  return { to: '/mas', label: tx.hub.mas, short: undefined, ajustes: false, title: tx.hub.masOpciones, subtitle: tx.hub.subMas, items: tarjetas(who.role, MORE_ITEMS[who.role], tx).filter((i) => conTarjetas(who, i.to) && giroPermite(who.giro, i.to) && rutaPermitida(who.producto, i.to)) }
}

/** Menú del perfil; el personal con rol solo ve los módulos de su rol. */
export const navFor = (who: QuienNavega, tx: TextosPanel = ES): NavItem[] => {
  if (who.role !== 'admin') return NAV[who.role].filter(visible(who)).map((d) => etiquetar(d, tx))
  const items = NAV.admin.filter((i) => puedeAbrir(who.permisos, i.to) && visible(who)(i))
  // E2: un rol sin secciones de configuración (Caja, Control Escolar…) no ve «Configuración»; ve «Mi perfil».
  return (sinConfiguracion(who) ? items.map((i) => (i.to === '/admin/ajustes' ? PERFIL_ITEM : i)) : items).map((d) => etiquetar(d, tx))
}

/**
 * Mensaje 32: grupos del menú (acordeón) por perfil. Solo reagrupan las secciones que `navFor` ya deja ver:
 * no agregan rutas ni permisos. `suelto` = sin acordeón (Inicio / Mis hijos); `destacado` = módulo central,
 * con el ícono más visible. El nombre de cada grupo sale del diccionario (`tx.grupos`).
 */
export type GrupoId = GrupoMenu

interface GrupoDef {
  id: GrupoId
  icon: IconName
  rutas: string[]
  suelto?: boolean
  destacado?: boolean
}

export interface NavGroup {
  id: GrupoId
  label: string
  icon: IconName
  suelto: boolean
  destacado: boolean
  items: NavItem[]
}

const CAMPUS: GrupoDef = { id: 'campus', icon: 'campus', rutas: [RUTA_CAMPUS], suelto: true, destacado: true }

const GRUPOS: Record<Role, GrupoDef[]> = {
  admin: [
    { id: 'inicio', icon: 'inicio', rutas: ['/admin'], suelto: true },
    CAMPUS,
    { id: 'comunidad', icon: 'alumnos', rutas: [RUTA_USUARIOS_CAMPUS, '/admin/alumnos', '/admin/familias', '/admin/docentes'], destacado: true },
    { id: 'academica', icon: 'libro', rutas: ['/admin/escuela', '/admin/clases', '/admin/aulas', '/admin/calificaciones', '/admin/progreso'], destacado: true },
    { id: 'comunicacionAgenda', icon: 'avisos', rutas: ['/avisos', '/admin/calendario'] },
    { id: 'finanzas', icon: 'cartera', rutas: ['/pagos', '/facturacion'] },
    { id: 'controlAcceso', icon: 'qr', rutas: ['/admin/entradas'] },
    // E2 (Mensaje 22): sin secciones de configuración, «Configuración» se vuelve «Mi perfil» en el mismo lugar.
    { id: 'sistema', icon: 'ajustes', rutas: ['/admin/ajustes', '/perfil', '/admin/permisos', '/admin/bitacora'] },
  ],
  docente: [
    { id: 'inicio', icon: 'inicio', rutas: ['/docente'], suelto: true },
    CAMPUS,
    { id: 'jornada', icon: 'horario', rutas: ['/docente/horario', '/docente/asistencia', '/docente/entradas'], destacado: true },
    { id: 'gestion', icon: 'libro', rutas: ['/docente/calificaciones', '/docente/progreso', '/docente/tareas'] },
    { id: 'comunicacion', icon: 'chat', rutas: ['/docente/chat', '/avisos'] },
    { id: 'actualizaciones', icon: 'camara', rutas: ['/docente/novedades'] },
  ],
  familia: [
    { id: 'hijos', icon: 'hijo', rutas: ['/familia'], suelto: true },
    CAMPUS,
    { id: 'progreso', icon: 'historial', rutas: ['/familia/progreso'], suelto: true },
    { id: 'accesoEscolar', icon: 'qr', rutas: ['/familia/qr'], destacado: true },
    { id: 'comunicacionEscolar', icon: 'chat', rutas: ['/familia/chat', '/avisos'] },
    { id: 'agenda', icon: 'calendario', rutas: ['/familia/calendario'] },
    { id: 'finanzasFamiliares', icon: 'cartera', rutas: ['/familia/pagos', '/familia/tarjetas'] },
  ],
  alumno: [
    { id: 'inicio', icon: 'inicio', rutas: ['/alumno'], suelto: true },
    CAMPUS,
    { id: 'actividades', icon: 'libro', rutas: ['/alumno/horario', '/alumno/tareas', '/alumno/calificaciones', '/alumno/progreso'] },
    { id: 'comunicacionEscolar', icon: 'avisos', rutas: ['/avisos'] },
    { id: 'identidad', icon: 'qr', rutas: ['/alumno/qr'] },
    { id: 'finanzas', icon: 'cartera', rutas: ['/alumno/pagos'] },
  ],
}

/**
 * Menú agrupado del perfil. Parte de `navFor` (mismo filtrado por `puedeAbrir`), así que agrupar no da ni quita
 * acceso; un grupo sin opciones para el rol no aparece.
 */
export const navGroupsFor = (who: QuienNavega, tx: TextosPanel = ES): NavGroup[] => {
  const items = navFor(who, tx)
  const porRuta = new Map(items.map((i) => [i.to, i]))
  return GRUPOS[who.role]
    .map((g) => ({
      id: g.id,
      icon: g.icon,
      suelto: !!g.suelto,
      destacado: !!g.destacado,
      label: tx.grupos[g.id],
      items: g.rutas.map((r) => porRuta.get(r)).filter((i): i is NavItem => !!i),
    }))
    .filter((g) => g.items.length > 0)
}

/** ¿La página actual es esta opción del menú? (igual que NavLink: exacta con `end`, o la ruta y sus subrutas) */
export const esRutaActiva = (item: Pick<NavItem, 'to' | 'end'>, pathname: string) =>
  pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`))

/** Grupo (acordeón) de la página actual, por la opción más específica que la contiene. Inicio no es acordeón: null. */
export const grupoDeRuta = (groups: NavGroup[], pathname: string): GrupoId | null => {
  let mejor: { id: GrupoId; largo: number } | null = null
  for (const g of groups) for (const i of g.suelto ? [] : g.items) if (esRutaActiva(i, pathname) && (!mejor || i.to.length > mejor.largo)) mejor = { id: g.id, largo: i.to.length }
  return mejor?.id ?? null
}

/** Accesos rápidos de la barra inferior del celular (Mensaje 32). Con rol, los que no puede abrir se cambian por los siguientes del menú. */
const BARRA: Record<Role, string[]> = {
  admin: ['/admin', '/admin/alumnos', '/pagos', '/avisos'],
  docente: ['/docente', '/docente/horario', '/docente/asistencia', '/avisos'],
  familia: ['/familia', '/familia/qr', '/familia/chat', '/familia/pagos'],
  alumno: ['/alumno', '/alumno/horario', '/alumno/tareas', '/avisos'],
}

export const barFor = (who: QuienNavega, tx: TextosPanel = ES): NavItem[] => {
  const items = navFor(who, tx)
  const elegidos = BARRA[who.role].map((r) => items.find((i) => i.to === r)).filter((i): i is NavItem => !!i)
  for (const i of items) if (elegidos.length < 4 && !elegidos.includes(i)) elegidos.push(i)
  return elegidos
}

/**
 * Mensaje 88 — modo sencillo: lo esencial de cada perfil, en secciones que ya existen. No da acceso: quien las usa
 * vuelve a preguntar los permisos. La lista con nombres y botones está en src/lib/esenciales.ts.
 */
export const RUTAS_ESENCIALES: Record<Role, string[]> = {
  admin: ['/admin/entradas', '/admin/alumnos', '/pagos', '/avisos', '/admin/escuela'],
  docente: ['/docente/asistencia', '/docente/tareas', '/avisos', '/docente/entradas'],
  familia: ['/familia/qr', '/familia/pagos', '/avisos'],
  alumno: ['/alumno/tareas', '/alumno/horario', '/avisos', '/alumno/calificaciones', '/alumno/qr'],
}

/**
 * Barra de abajo en modo sencillo: Inicio y Avisos (lo demás ya está en los botones grandes del inicio). El personal
 * con rol que no tiene ese inicio ve ahí sus secciones esenciales. «Más»/«Configuración» la agrega el marco.
 */
export const barraSencilla = (who: QuienNavega, tx: TextosPanel = ES): NavItem[] => {
  const items = navFor(who, tx)
  const inicio = homeFor(who)
  const rutas = inicio === `/${who.role}` ? [inicio, '/avisos'] : [...new Set([inicio, ...RUTAS_ESENCIALES[who.role]])]
  return rutas.map((r) => items.find((i) => i.to === r)).filter((i): i is NavItem => !!i).slice(0, 3)
}

/** La barra de abajo de la vista actual: el marco la pinta y los inicios la consultan para no repetir accesos (Mensaje 101). */
export const barraDe = (who: QuienNavega, sencillo: boolean, tx: TextosPanel = ES): NavItem[] => (sencillo ? barraSencilla(who, tx) : barFor(who, tx))
export const estaEnBarra = (who: QuienNavega, sencillo: boolean, ruta: string): boolean => barraDe(who, sencillo).some((i) => i.to === ruta)

/** Inicio de cada sesión: el personal con rol entra a la primera sección que puede abrir. */
export const homeFor = (who: QuienNavega): string =>
  // Mensaje 48: con solo campus, todos los perfiles entran al Campus.
  who.producto === 'campus'
    ? RUTA_CAMPUS
    : who.role === 'admin' && who.permisos
      ? inicioDe(who.permisos, [...NAV.admin.filter(visible(who)).map((i) => i.to), ...ADMIN_SETTINGS.map((i) => i.to)].filter((r) => rutaPermitida(who.producto, r)))
      : `/${who.role}`

/** ¿La ruta pertenece a la pantalla de tarjetas? (para marcar la pestaña activa en el celular) */
export const inHub = (who: QuienNavega, pathname: string) => {
  const hub = hubFor(who)
  return pathname === hub.to || hub.items.some((i) => pathname === i.to || pathname.startsWith(`${i.to}/`))
}

/** Módulo de EDUGRID al que pertenece cada vista (solo para el lector de pantalla, Mensaje 94). */
const MODULES: [prefix: string, name: string][] = [
  [RUTA_CAMPUS, 'EDUGRID Campus'],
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
  ['/grupos/', 'EDUGRID Academy'],
  ['/docente', 'EDUGRID Academy'],
  ['/familia', 'EDUGRID Family'],
  ['/alumno', 'EDUGRID Student'],
]

export function moduleForPath(pathname: string): string | null {
  const hit = MODULES.find(([p]) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`))
  return hit ? hit[1] : null
}
