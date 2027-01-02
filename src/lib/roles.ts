// Roles del personal (Mensaje 22): además de los 4 perfiles fijos, la escuela crea roles para su
// personal administrativo (Caja, Control Escolar, Dirección, Recepción o uno a su medida). Un rol
// da a cada área de la matriz «Sin acceso», «Solo consulta» o «Todo». Este archivo lo usan el
// navegador (menú y rutas) y el servidor (cada consulta y cada cambio de datos), así que la regla
// es una sola. La matriz base de los 4 perfiles (permissions.ts) no cambia.
import type { Database, Meta, StaffRole, TableName } from '../data/types'

/** Áreas de la matriz que se pueden dar a un rol (el chat docente-familia no es del personal). */
export const AREAS = [
  'panel',
  'alumnos',
  'docentes',
  'estructura',
  'asistencia',
  'calificaciones',
  'tareas',
  'entradas',
  'novedades',
  'aulas',
  'avisos',
  'pagos',
  'facturacion',
  'configuracion',
  'bitacora',
] as const
export type AreaId = (typeof AREAS)[number]

export type Nivel = 'ninguno' | 'lectura' | 'total'
export type Permisos = Partial<Record<AreaId, Nivel>>

export const NIVEL_LABEL: Record<Nivel, string> = { ninguno: 'Sin acceso', lectura: 'Solo consulta', total: 'Todo' }

export const AREA_INFO: Record<AreaId, { nombre: string; descripcion: string }> = {
  panel: { nombre: 'Panel e indicadores', descripcion: 'Resumen de la escuela (conviene darlo junto con las áreas que resume)' },
  alumnos: { nombre: 'Alumnado y expedientes', descripcion: 'Alumnado, familias, inscripción y kárdex' },
  docentes: { nombre: 'Docentes', descripcion: 'Catálogo del personal docente' },
  estructura: { nombre: 'Ciclos, grados, grupos y materias', descripcion: 'Estructura escolar' },
  asistencia: { nombre: 'Asistencia', descripcion: 'Pase de lista' },
  calificaciones: { nombre: 'Calificaciones y boletas', descripcion: 'Captura, cierre y boletas' },
  tareas: { nombre: 'Tareas y horarios', descripcion: 'Actividades y clases de cada grupo' },
  entradas: { nombre: 'Entradas y salidas (QR)', descripcion: 'Escanear credenciales y ver registros' },
  novedades: { nombre: 'Novedades y fotos', descripcion: 'Lo que envían las maestras y los maestros a las familias' },
  aulas: { nombre: 'Aulas y clases', descripcion: 'Salones y cupo' },
  avisos: { nombre: 'Avisos y calendario', descripcion: 'Comunicación escolar y eventos' },
  pagos: { nombre: 'Pagos y estados de cuenta', descripcion: 'Cobros, depósitos por validar, recibos y adeudos' },
  facturacion: { nombre: 'Facturación (CFDI)', descripcion: 'Emisión de facturas' },
  configuracion: { nombre: 'Marca y configuración de la escuela', descripcion: 'Logo, colores y lugares de entrada' },
  bitacora: { nombre: 'Bitácora', descripcion: 'Accesos y cambios' },
}

export type PlantillaId = 'caja' | 'control' | 'direccion' | 'recepcion' | 'personalizado'

const todas = (n: Nivel): Permisos => Object.fromEntries(AREAS.map((a) => [a, n])) as Permisos

/** Plantillas por área de la matriz. Una persona tiene un solo rol. */
export const PLANTILLAS: Record<PlantillaId, { nombre: string; descripcion: string; permisos: Permisos }> = {
  caja: {
    nombre: 'Caja / Cobranza',
    descripcion: 'Registra efectivo y depósitos, valida comprobantes, emite y cancela recibos, estados de cuenta y adeudos.',
    permisos: { pagos: 'total' },
  },
  control: {
    nombre: 'Control Escolar',
    descripcion: 'Alumnado y expedientes, grupos, inscripción, calificaciones, asistencia, kárdex y boletas.',
    permisos: { alumnos: 'total', estructura: 'total', asistencia: 'total', calificaciones: 'total', tareas: 'total', aulas: 'lectura', avisos: 'lectura', docentes: 'lectura' },
  },
  direccion: {
    nombre: 'Dirección / Subdirección',
    descripcion: 'Toda la operación: académico, pagos, reportes, comunicación y entradas QR. Sin configuración, roles, plan, datos bancarios ni bitácora.',
    permisos: { ...todas('total'), configuracion: 'ninguno', bitacora: 'ninguno' },
  },
  recepcion: {
    nombre: 'Recepción',
    descripcion: 'Solo entradas y salidas con QR y novedades.',
    permisos: { entradas: 'total', novedades: 'total' },
  },
  personalizado: {
    nombre: 'Personalizado',
    descripcion: 'Eliges área por área qué puede hacer.',
    permisos: {},
  },
}

/** Rol especial: el administrador de la escuela (todo, incluidos roles, respaldo y datos bancarios). */
export const ROL_ADMIN = 'admin'
/** Rol especial: la persona sigue en la lista pero ya no entra a nada. */
export const ROL_SIN_ACCESO = ''

export const nivelDe = (p: Permisos | null | undefined, a: AreaId): Nivel => (p ? (p[a] ?? 'ninguno') : 'total')
export const puedeVer = (p: Permisos | null | undefined, a: AreaId) => nivelDe(p, a) !== 'ninguno'
export const puedeEditar = (p: Permisos | null | undefined, a: AreaId) => nivelDe(p, a) === 'total'
export const sinNingunAcceso = (p: Permisos) => AREAS.every((a) => nivelDe(p, a) === 'ninguno')

/** Revisa y limpia los permisos que llegan del navegador. */
export function limpiarPermisos(v: unknown): Permisos {
  const out: Permisos = {}
  if (typeof v !== 'object' || v === null) return out
  for (const a of AREAS) {
    const n = (v as Record<string, unknown>)[a]
    if (n === 'lectura' || n === 'total') out[a] = n
  }
  return out
}

// ───────────── Rutas ─────────────

/** «soloAdmin»: solo el administrador de la escuela (sin importar el rol). «libre»: cualquiera con sesión. */
export type Regla = AreaId | 'soloAdmin' | 'libre'

/** Área de cada ruta de la dirección. La primera que coincide gana (de la más específica a la más general). */
const RUTAS: [prefijo: string, regla: Regla, exacta?: boolean][] = [
  ['/admin', 'panel', true],
  ['/admin/ajustes', 'libre'],
  ['/admin/alumnos', 'alumnos'],
  ['/alumnos/', 'alumnos'],
  ['/admin/familias', 'alumnos'],
  ['/admin/docentes', 'docentes'],
  ['/admin/escuela', 'estructura'],
  // Mensaje 86: la página de cada grupo es parte de «Ciclos, grados, grupos y materias».
  ['/grupos', 'estructura'],
  ['/admin/calificaciones', 'calificaciones'],
  ['/docente/calificaciones', 'calificaciones'],
  ['/admin/progreso', 'calificaciones'],
  ['/docente/asistencia', 'asistencia'],
  ['/admin/clases', 'tareas'],
  ['/admin/aulas', 'aulas'],
  ['/admin/entradas', 'entradas'],
  ['/admin/calendario', 'avisos'],
  ['/avisos', 'avisos'],
  ['/pagos', 'pagos'],
  ['/facturacion/configuracion', 'facturacion'],
  ['/facturacion', 'facturacion'],
  ['/admin/configuracion', 'configuracion'],
  ['/admin/giro', 'configuracion'],
  ['/admin/lugares-qr', 'configuracion'],
  ['/admin/bitacora', 'bitacora'],
  ['/admin/datos-bancarios', 'soloAdmin'],
  ['/admin/cobro', 'soloAdmin'],
  ['/admin/permisos', 'soloAdmin'],
  ['/admin/respaldo', 'soloAdmin'],
  ['/admin/suscripcion', 'soloAdmin'],
  // Mensaje 47: el campus virtual (aula) es parte de «Tareas» para el personal con rol.
  ['/modulo/campus', 'tareas'],
  // Mensaje 52: «Usuarios del campus» (solo campus) también es del campus. Cada sección pide además, para guardar,
  // el área que el servidor exige a su tabla (estructura, docentes o alumnos).
  ['/admin/usuarios-campus', 'tareas'],
]

export function reglaDeRuta(pathname: string): Regla {
  for (const [p, regla, exacta] of RUTAS) {
    if (exacta ? pathname === p : pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`)) return regla
  }
  return 'libre'
}

/** ¿Puede abrir esta ruta? `permisos` null = administrador de la escuela (todo). */
export function puedeAbrir(permisos: Permisos | null | undefined, pathname: string): boolean {
  const regla = reglaDeRuta(pathname)
  if (regla === 'libre') return true
  if (!permisos) return true
  if (regla === 'soloAdmin') return false
  return puedeVer(permisos, regla)
}

/** Primera pantalla que sí puede abrir (para mandarle ahí al entrar). */
export function inicioDe(permisos: Permisos | null | undefined, rutas: string[]): string {
  return rutas.find((r) => puedeAbrir(permisos, r)) ?? '/perfil'
}

// ───────────── Datos (servidor) ─────────────

/**
 * Qué áreas dan acceso a cada tabla. `leer`: con «Solo consulta» o «Todo» en alguna de ellas se
 * reciben sus filas; `escribir`: hace falta «Todo» en alguna. «base»: catálogos que necesita
 * cualquier persona del personal para que las pantallas muestren nombres (grupos, alumnos…).
 * «admin»: solo el administrador. Las tablas de roles se cambian solo con la API de roles.
 */
const TABLA_AREAS: Record<TableName, { leer: AreaId[] | 'base' | 'admin'; escribir: AreaId[] | 'admin' }> = {
  staff: { leer: 'base', escribir: 'admin' },
  staffRoles: { leer: 'base', escribir: 'admin' },
  roleAssignments: { leer: 'base', escribir: 'admin' },
  cycles: { leer: 'base', escribir: ['estructura'] },
  periods: { leer: 'base', escribir: ['estructura'] },
  grades: { leer: 'base', escribir: ['estructura'] },
  carreras: { leer: 'base', escribir: ['estructura'] },
  // Mensaje 47: el campus virtual es parte de «Tareas» para el personal con rol.
  courses: { leer: ['tareas'], escribir: ['tareas'] },
  courseMaterials: { leer: ['tareas'], escribir: ['tareas'] },
  groups: { leer: 'base', escribir: ['estructura', 'alumnos'] },
  subjects: { leer: 'base', escribir: ['estructura'] },
  teachers: { leer: 'base', escribir: ['docentes'] },
  assignments: { leer: 'base', escribir: ['estructura', 'docentes'] },
  schedule: { leer: 'base', escribir: ['tareas', 'aulas'] },
  rooms: { leer: 'base', escribir: ['aulas'] },
  students: { leer: 'base', escribir: ['alumnos'] },
  guardians: { leer: 'base', escribir: ['alumnos'] },
  attendance: { leer: ['asistencia', 'calificaciones'], escribir: ['asistencia'] },
  gradeRecords: { leer: ['calificaciones'], escribir: ['calificaciones'] },
  closures: { leer: ['calificaciones'], escribir: ['calificaciones'] },
  homework: { leer: ['tareas', 'avisos'], escribir: ['tareas'] },
  homeworkSubmissions: { leer: ['tareas'], escribir: ['tareas'] },
  announcements: { leer: ['avisos'], escribir: ['avisos'] },
  receipts: { leer: ['avisos'], escribir: ['avisos'] },
  events: { leer: ['avisos', 'tareas'], escribir: ['avisos'] },
  concepts: { leer: ['pagos', 'facturacion'], escribir: ['pagos'] },
  charges: { leer: ['pagos', 'facturacion'], escribir: ['pagos'] },
  payments: { leer: ['pagos', 'facturacion'], escribir: ['pagos'] },
  reminders: { leer: ['pagos'], escribir: ['pagos'] },
  paymentReceipts: { leer: ['pagos', 'facturacion'], escribir: ['pagos'] },
  paymentReviews: { leer: ['pagos'], escribir: ['pagos'] },
  cards: { leer: ['pagos'], escribir: 'admin' },
  invoices: { leer: ['facturacion', 'pagos'], escribir: ['facturacion'] },
  checkins: { leer: ['entradas'], escribir: ['entradas'] },
  studentUpdates: { leer: ['novedades'], escribir: ['novedades'] },
  // Mensaje 125: validar un avance es como capturar una calificación.
  progress: { leer: ['calificaciones'], escribir: ['calificaciones'] },
  // La matriz base: el chat docente-familia no lo ve la dirección; tampoco el personal.
  chatThreads: { leer: 'admin', escribir: 'admin' },
  chatMessages: { leer: 'admin', escribir: 'admin' },
  // Avisos al celular: los generan los escaneos QR, los avisos, las novedades y los pagos.
  notifications: { leer: ['avisos', 'entradas', 'novedades', 'pagos'], escribir: ['avisos', 'entradas', 'novedades', 'pagos'] },
  // La bitácora se lee con su permiso; anotar en ella (inserción) lo puede cualquiera con sesión.
  audit: { leer: ['bitacora'], escribir: 'admin' },
}

export function puedeLeerTabla(p: Permisos, t: TableName): boolean {
  const r = TABLA_AREAS[t].leer
  if (r === 'admin') return false
  if (r === 'base') return !sinNingunAcceso(p)
  return r.some((a) => puedeVer(p, a))
}

export function puedeEscribirTabla(p: Permisos, t: TableName): boolean {
  const r = TABLA_AREAS[t].escribir
  if (r === 'admin') return false
  return r.some((a) => puedeEditar(p, a))
}

/**
 * Datos que recibe una persona con rol: las tablas sin permiso llegan vacías y la configuración
 * (meta) llega sin lo que es del administrador:
 *   - `bank` (CLABE, banco, beneficiario): nunca. Ninguna pantalla del personal lo usa.
 *   - `cobro` (métodos de cobro): solo con «Pagos».
 *   - `cfdiConfig`: completo solo con «Facturación» o «Configuración». Los demás reciben RFC, razón
 *     social y régimen vacíos; se conserva el código postal fiscal (lo usan Alumnos y Familias como
 *     dato fiscal por omisión de una familia nueva), la serie y el folio.
 */
export function filtrarDatos(db: Database, p: Permisos, yo = ''): Database {
  const out = { ...db } as Record<string, unknown>
  for (const t of Object.keys(TABLA_AREAS) as TableName[]) if (!puedeLeerTabla(p, t) && Array.isArray(out[t])) out[t] = []
  out.meta = filtrarMeta(db.meta, p)
  recortarPersonas(out as Database, p, yo)
  return out as Database
}

/**
 * Mensaje 115: las listas de personas llegan a todo el personal para mostrar nombres, pero los datos de contacto,
 * identidad y fiscales, solo a las áreas que los usan. Los campos quedan en blanco (misma forma). Quien puede cambiar
 * una de estas tablas recibe sus filas completas.
 */
function recortarPersonas(db: Database, p: Permisos, yo: string): void {
  const alguna = (...areas: AreaId[]) => areas.some((a) => puedeVer(p, a))
  if (!alguna('alumnos')) {
    const curp = alguna('calificaciones', 'facturacion') // Boleta y complemento educativo de la factura.
    const matricula = alguna('calificaciones', 'estructura', 'pagos', 'facturacion', 'tareas')
    const qr = alguna('entradas')
    db.students = (db.students ?? []).map((s) => {
      const { email: _e, withdrawReason: _w, ...resto } = s
      void _e
      void _w
      return { ...resto, birthDate: '', curp: curp ? s.curp : '', enrollmentId: matricula ? s.enrollmentId : '', qrCode: qr ? s.qrCode : '' }
    })
    const correo = alguna('pagos')
    const fiscal = alguna('facturacion')
    db.guardians = (db.guardians ?? []).map((g) => ({
      ...g,
      phone: '',
      email: correo ? g.email : '',
      consentAt: null,
      ...(fiscal ? {} : { rfc: '', taxName: '', taxZip: '', taxRegime: '' }),
    }))
  }
  if (!alguna('docentes')) {
    const correo = alguna('estructura') // La importación de grupos busca a la persona titular por su correo.
    db.teachers = (db.teachers ?? []).map((t) => ({ ...t, phone: '', email: correo ? t.email : '' }))
  }
  db.staff = (db.staff ?? []).map((x) => {
    if (x.id === yo) return x
    const { email: _e, phone: _p, ...resto } = x
    void _e
    void _p
    return resto
  })
}

export function filtrarMeta(meta: Meta, p: Permisos): Meta {
  const { bank: _bank, cobro, cfdiConfig, ...resto } = meta
  void _bank
  const fiscal = puedeVer(p, 'facturacion') || puedeVer(p, 'configuracion')
  return {
    ...resto,
    ...(cobro && puedeVer(p, 'pagos') ? { cobro } : {}),
    cfdiConfig: fiscal || !cfdiConfig ? cfdiConfig : { ...cfdiConfig, rfcEmisor: '', razonSocial: '', regimenFiscal: '' },
  }
}

/** Claves de la configuración (meta) que puede cambiar un rol. Datos bancarios y cobro: solo el administrador. */
export function puedeCambiarMeta(p: Permisos, clave: keyof Meta | string, nuevo: unknown, actual: unknown): boolean {
  switch (clave) {
    case 'school':
    case 'branding':
    case 'appearance':
    case 'checkinPlaces':
    case 'giro':
      return puedeEditar(p, 'configuracion')
    case 'cfdiConfig':
      // Al timbrar avanza el folio: con Facturación basta; lo demás de CFDI es configuración.
      if (puedeEditar(p, 'configuracion')) return true
      return puedeEditar(p, 'facturacion') && soloCambia(nuevo, actual, 'nextFolio')
    default:
      return false
  }
}

function soloCambia(nuevo: unknown, actual: unknown, campo: string): boolean {
  if (typeof nuevo !== 'object' || nuevo === null || typeof actual !== 'object' || actual === null) return false
  const a = actual as Record<string, unknown>
  const n = nuevo as Record<string, unknown>
  const claves = new Set([...Object.keys(a), ...Object.keys(n)])
  return [...claves].every((k) => k === campo || JSON.stringify(a[k]) === JSON.stringify(n[k]))
}

export const nombreRol = (roles: StaffRole[], roleId: string | undefined): string =>
  roleId === undefined || roleId === ROL_ADMIN ? 'Administración' : roleId === ROL_SIN_ACCESO ? 'Sin acceso' : (roles.find((r) => r.id === roleId)?.nombre ?? 'Sin acceso')
