// Mensaje 48: qué contrató la Escuela (derecho de producto o «entitlement") y cuánto cuesta.
//
//   base   → solo gestión escolar (lo que hay hoy).
//   campus → solo campus virtual (alta standalone: mismo registro, mismos roles y mismo login).
//   ambos  → gestión escolar + campus virtual.
//
// El derecho decide qué se muestra (menú, pestaña Campus y rutas) y qué se cobra:
//   - Gestión: la escalera proporcional vigente de src/lib/planes.ts (Mensaje 43). No se toca.
//   - Campus: $3.50 por alumno al mes, IVA incluido, el mismo precio solo o combinado.
// Lo usan la app (para mostrar) y el servidor (para cobrar): el monto se recalcula siempre en el servidor.

import { RUTA_AULA } from './campus.js'
import { cotizar, desglosarIva, TARIFAS_VIGENTES, type Cotizacion, type PlanPago, type TablaTarifas } from './planes.js'

export type Producto = 'base' | 'campus' | 'ambos'
export const PRODUCTOS: Producto[] = ['base', 'campus', 'ambos']
export const esProducto = (v: unknown): v is Producto => v === 'base' || v === 'campus' || v === 'ambos'
/** Sin derecho guardado (escuelas de antes de este mensaje y la demo): solo gestión, como hasta hoy. */
export const PRODUCTO_PREDETERMINADO: Producto = 'base'

/** Nombre del derecho para mostrar (panel de suscripción). */
export const NOMBRE_PRODUCTO: Record<Producto, string> = {
  base: 'Gestión escolar',
  ambos: 'Gestión escolar + campus virtual',
  campus: 'Solo campus virtual',
}

export const incluyeCampus = (p: Producto | undefined | null) => p === 'campus' || p === 'ambos'
export const incluyeGestion = (p: Producto | undefined | null) => p !== 'campus'

/** Campus virtual: $3.50 por alumno al mes, IVA incluido (en centavos), en la tabla vigente. */
export const TARIFA_CAMPUS_CENTAVOS = 350

/**
 * Tarifa del campus por versión de la tabla de tarifas (Mensaje 45, src/lib/planes.ts TARIFAS). El campus se
 * cotiza con la MISMA tabla que la gestión de cada escuela: una Fundadora con precio congelado conserva también
 * su tarifa de campus. Si algún día se publica otra tabla, se agrega aquí su tarifa de campus (nunca se edita
 * una ya publicada). Una versión sin tarifa propia usa la vigente.
 */
export const TARIFA_CAMPUS_POR_VERSION: Readonly<Record<string, number>> = { [TARIFAS_VIGENTES.version]: TARIFA_CAMPUS_CENTAVOS }
export const tarifaCampusCentavos = (tarifas: Pick<TablaTarifas, 'version'> = TARIFAS_VIGENTES): number => TARIFA_CAMPUS_POR_VERSION[tarifas.version] ?? TARIFA_CAMPUS_CENTAVOS

/** Ruta de la pestaña Campus: la misma del aula virtual del Mensaje 47 (incluye sus cursos, `/modulo/campus/curso/:id`). */
export const RUTA_CAMPUS = RUTA_AULA

/**
 * Con derecho solo `campus` la plataforma muestra únicamente: Campus, Usuarios y roles, Perfil y
 * Notificaciones. Además se dejan abrir las pantallas de la cuenta que toda escuela necesita: la de
 * tarjetas («Configuración»/«Más», ya filtrada), la suscripción (para pagar) y las páginas legales.
 * Todo lo demás (alumnado, calificaciones oficiales, asistencia, pagos y CFDI, inscripciones,
 * reportes…) se rechaza y se manda al Campus con un aviso.
 */
/**
 * Mensaje 52: lista de usuarios propia de las escuelas con solo el campus (grupos, materias, docentes, alumnado y
 * familias sobre las mismas tablas). Solo existe con derecho `campus`: con gestión se usan Alumnado, Docentes,
 * Familias y Ciclos y grupos.
 */
export const RUTA_USUARIOS_CAMPUS = '/admin/usuarios-campus'

export const RUTAS_SOLO_CAMPUS: string[] = [
  RUTA_CAMPUS,
  RUTA_USUARIOS_CAMPUS,
  '/admin/permisos',
  '/perfil',
  '/notificaciones',
  '/ajustes/notificaciones',
  '/admin/suscripcion',
  '/admin/ajustes',
  '/mas',
  '/privacidad',
  '/accesibilidad',
]

const coincide = (ruta: string, pathname: string) => pathname === ruta || pathname.startsWith(`${ruta}/`)

/** ¿Este derecho deja abrir esta pantalla? (la pestaña Campus solo con campus; con solo campus, solo su lista). */
export function rutaPermitida(producto: Producto | undefined | null, pathname: string): boolean {
  const p = producto ?? PRODUCTO_PREDETERMINADO
  if (coincide(RUTA_CAMPUS, pathname)) return incluyeCampus(p)
  if (coincide(RUTA_USUARIOS_CAMPUS, pathname)) return p === 'campus'
  if (p === 'campus') return RUTAS_SOLO_CAMPUS.some((r) => coincide(r, pathname))
  return true
}

/**
 * ¿A dónde va la calificación de una actividad del campus? Con gestión + campus fluye al control
 * escolar (como lo define el Mensaje 47); con solo campus se queda dentro del campus.
 */
export const destinoCalificaciones = (p: Producto | undefined | null): 'control-escolar' | 'campus' => (p === 'ambos' ? 'control-escolar' : 'campus')

// ───────────────────────── Precio ─────────────────────────

const alumnosValidos = (n: number) => Math.max(1, Math.min(100_000, Math.floor(n) || 1))
const pesos = (c: number) => c / 100

/** Campus por mes para N alumnos, con IVA (centavos). */
export const centavosCampusMensual = (alumnos: number, tarifas: Pick<TablaTarifas, 'version'> = TARIFAS_VIGENTES) => alumnosValidos(alumnos) * tarifaCampusCentavos(tarifas)

/**
 * Meses de campus que se cobran en cada plan. El campus no tiene descuento propio: el Contexto del
 * Mensaje 48 solo fija $3.50 por alumno al mes, así que el plan anual cobra 12 meses de campus (la regla
 * «anual = 10 mensualidades» y el 50 % Fundador son de la gestión). Si Diego decide extenderlos al campus,
 * se cambia solo esta constante y `cotizarProducto`.
 */
export const MESES_CAMPUS_COBRADOS: Record<PlanPago, number> = { mensual: 1, anual: 12 }

export interface CotizacionProducto extends Cotizacion {
  producto: Producto
  /** Parte de gestión (escalera vigente, con descuentos de gestión), con IVA. 0 si solo campus. */
  gestion: number
  /** Parte de campus del periodo, con IVA. 0 si solo gestión. */
  campus: number
  /** Campus por mes, con IVA (N × $3.50). */
  campusMensual: number
}

/**
 * Cotización por derecho. Para `base` devuelve exactamente `cotizar()` (los 15 ejemplos del Mensaje 43
 * no cambian); para `ambos` suma el campus; para `campus` cobra solo el campus.
 */
export function cotizarProducto(alumnos: number, plan: PlanPago, producto: Producto, fundadora = false, tarifas: TablaTarifas = TARIFAS_VIGENTES): CotizacionProducto {
  const n = alumnosValidos(alumnos)
  const g = cotizar(n, plan, fundadora, tarifas)
  const campusMensualC = incluyeCampus(producto) ? centavosCampusMensual(n, tarifas) : 0
  const campusC = campusMensualC * MESES_CAMPUS_COBRADOS[plan]
  const gestionC = incluyeGestion(producto) ? Math.round(g.total * 100) : 0
  if (producto === 'base') return { ...g, producto, gestion: g.total, campus: 0, campusMensual: 0 }
  const totalC = gestionC + campusC
  const total = pesos(totalC)
  const { subtotal, iva } = desglosarIva(total)
  const gestionMensualC = incluyeGestion(producto) ? Math.round(g.mensual * 100) : 0
  const mensualC = gestionMensualC + campusMensualC
  return {
    ...g,
    producto,
    mensual: pesos(mensualC),
    porAlumno: Math.round(mensualC / n) / 100,
    bruto: pesos((incluyeGestion(producto) ? Math.round(g.bruto * 100) : 0) + campusC),
    descuento: incluyeGestion(producto) ? g.descuento : 0,
    fundadora: incluyeGestion(producto) ? g.fundadora : false,
    subtotal,
    iva,
    total,
    gestion: pesos(gestionC),
    campus: pesos(campusC),
    campusMensual: pesos(campusMensualC),
  }
}

const DIA = 86_400_000

/**
 * Añadir el campus a mitad del ciclo (T5): se cobra solo lo que falta del periodo pagado, por días.
 * Campus del periodo completo × días que faltan ÷ días del periodo, redondeado al centavo.
 */
export function prorrateoCampus(alumnos: number, plan: PlanPago, inicio: Date, fin: Date, ahora: Date, tarifas: Pick<TablaTarifas, 'version'> = TARIFAS_VIGENTES): { total: number; dias: number; diasPeriodo: number; subtotal: number; iva: number } {
  const diasPeriodo = Math.max(1, Math.round((fin.getTime() - inicio.getTime()) / DIA))
  const dias = Math.max(0, Math.min(diasPeriodo, Math.ceil((fin.getTime() - ahora.getTime()) / DIA)))
  const periodoC = centavosCampusMensual(alumnos, tarifas) * MESES_CAMPUS_COBRADOS[plan]
  const totalC = Math.round((periodoC * dias) / diasPeriodo)
  const total = pesos(totalC)
  return { dias, diasPeriodo, ...desglosarIva(total) }
}

/** Producto que queda al añadir o quitar el campus (T5). */
export const conCampus = (p: Producto): Producto => (p === 'base' ? 'ambos' : p)
export const sinCampus = (p: Producto): Producto => (p === 'ambos' ? 'base' : p)
