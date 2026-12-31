/**
 * Contratación de EDUGRID por la Escuela (Mensaje 40): plan, aceptación de los documentos con evidencia,
 * pago con tarjeta en la cuenta Conekta de EDUGRID, licencia con folio por correo, avisos de vencimiento
 * y suspensión por falta de pago.
 *
 *   - El precio SIEMPRE se recalcula aquí (src/lib/planes.ts); el navegador solo elige plan.
 *   - La aceptación de cada documento se guarda como evidencia (aceptaciones_contrato): versión, hash del
 *     texto que el servidor recalcula, confirmación de scroll revisada aquí, tiempo real de lectura medido
 *     con un token firmado por el servidor, IP y navegador. Nunca se edita ni se borra (trigger en la base).
 *   - Cobro: cuenta Conekta de EDUGRID (llaves guardadas por la plataforma o CONEKTA_PRIVATE_KEY). Fuera
 *     de producción solo con llaves de prueba; en producción, llaves reales solo con EDUGRID_COBRO_REAL=si.
 *   - Si el correo de la licencia falla, el pago NO se revierte: queda «pendiente», en el log y en el panel.
 *   - Suspendida o cancelada: se ven y se exportan todos los datos; se bloquean altas de alumnos, cargos
 *     nuevos y cobros en línea a familias (402).
 */
import { facturarPago } from './facturacion.js'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { enContexto, enEscuela, type Operacion } from './servicio.js'
import { limpiar } from './registro.js'
import { ErrorCuenta } from './cuentas.js'
import { llavesPlataforma, type ClienteConekta, type RespuestaConekta } from './conekta.js'
import type { AdaptadorCorreo, Mensaje } from './correo.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import { TERMINOS_VERSION } from '../../src/lib/legal.js'
import { DOCUMENTOS_ACEPTABLES, esDocumentoAceptable, hashDocumento, type DocumentoAceptable } from '../../src/data/legal/index.js'
import { bandaDe, esPlan, LIMITE_ALUMNOS, sumarMeses, TARIFAS, tablaTarifas, tarifasParaEscuela, type CatalogoTarifas, type Cotizacion, type PlanPago, type TablaTarifas } from '../../src/lib/planes.js'
import { conCampus, cotizarProducto, esProducto, incluyeCampus, PRODUCTO_PREDETERMINADO, prorrateoCampus, sinCampus, type Producto } from '../../src/lib/productos.js'
import { modoDeLlave } from '../../src/lib/conekta.js'
import { estadoCampusPrueba, type CampusSesion } from '../../src/lib/campusPrueba.js'
import { pdfAcuerdos, pdfLicencia } from '../../src/lib/licenciaPdf.js'
import {
  AVISOS,
  calcularEstado,
  fechaDeAviso,
  llegoAbajo,
  type AceptacionGuardada,
  type AvisoGuardado,
  type EstadoContratacion,
  type EvidenciaScroll,
  type PagoSuscripcion,
  type PanelSuscripcion,
  type ResultadoContratacion,
  type ResumenSuscripcion,
  type ResultadoCambioCampus,
  type TipoAviso,
} from '../../src/lib/suscripcion.js'

export interface ContextoSuscripcion {
  variables: Record<string, string | undefined>
  cliente: ClienteConekta
  correo: AdaptadorCorreo
  ahora: Date
  /** Dirección de la app (regreso de la página de pago y ligas de los correos). */
  app: string
  /** IP y navegador que vio el servidor (evidencia de la aceptación). */
  ip?: string | null
  agente?: string | null
  puedeSimular?: boolean
  /** Solo pruebas: catálogo de tarifas (simular un cambio de tarifas). Si no, el de src/lib/planes.ts. */
  tarifas?: CatalogoTarifas
  /** Mensaje 67 — solo pruebas: fetch simulado de Facturama. */
  pedirFacturama?: typeof fetch
}

const DIA = 86_400_000
/** Tiempo mínimo de lectura por documento, medido por el servidor entre que abrió la pantalla y el pago. */
export const MS_MINIMOS_LECTURA = 1500
const VIGENCIA_LECTURA_MS = 6 * 60 * 60 * 1000

const nuevoId = (p: string) => `${p}-${randomBytes(6).toString('hex')}`
const fecha = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)))
const iso = (v: unknown) => fecha(v).toISOString()
const objeto = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

// ───────────────────────── Lectura de la base ─────────────────────────

const SQL_PAGOS = `select * from "suscripciones" where school_id = $1 order by periodo_fin desc, created_at desc`
const SQL_ESTADO = `select fundadora, cancelada_at, avisos, producto, campus_baja_at, campus_prueba_fin from "suscripcion_estado" where school_id = $1`

const productoDeFila = (v: unknown): Producto => (esProducto(v) ? v : PRODUCTO_PREDETERMINADO)

function aPago(f: Record<string, unknown>): PagoSuscripcion {
  return {
    id: String(f.id),
    ordenId: String(f.orden_id),
    plan: f.plan === 'anual' ? 'anual' : 'mensual',
    alumnos: Number(f.alumnos),
    tramo: String(f.tramo),
    inicioAt: iso(f.periodo_inicio),
    finAt: iso(f.periodo_fin),
    subtotal: Number(f.subtotal),
    descuento: Number(f.descuento),
    iva: Number(f.iva),
    total: Number(f.total),
    metodo: 'tarjeta',
    modo: f.modo === 'real' ? 'real' : 'pruebas',
    licenciaFolio: String(f.licencia_folio),
    nombre: String(f.nombre),
    correo: String(f.correo),
    versionTerminos: String(f.version_terminos),
    versionTarifas: String(f.version_tarifas),
    pagadoAt: iso(f.created_at),
    correoEstado: f.correo_estado === 'enviado' ? 'enviado' : 'pendiente',
    correoMotivo: f.correo_motivo ? String(f.correo_motivo) : null,
    producto: productoDeFila(f.producto),
    concepto: f.concepto === 'campus' ? 'campus' : 'periodo',
    campus: Number(f.campus ?? 0),
  }
}

function aAceptacion(f: Record<string, unknown>): AceptacionGuardada {
  return {
    id: String(f.id),
    documento: String(f.documento) as DocumentoAceptable,
    version: String(f.version),
    hash: String(f.hash),
    aceptadaAt: iso(f.aceptada_at),
    nombre: String(f.nombre),
    correo: String(f.correo),
    scrollConfirmado: f.scroll_confirmado === true,
    ip: f.ip ? String(f.ip) : null,
  }
}

const avisosDe = (f: Record<string, unknown> | undefined): Record<string, AvisoGuardado> => {
  const a = f?.avisos
  return objeto(typeof a === 'string' ? JSON.parse(a) : a) as Record<string, AvisoGuardado>
}

/** Resumen a partir de la fila más reciente (la de fin más lejano) y la cancelación pedida. */
export function resumenDe(filas: Record<string, unknown>[], estado: Record<string, unknown> | undefined, ahora: Date): ResumenSuscripcion | null {
  const ultima = filas[0]
  if (!ultima) return null
  const fin = fecha(ultima.periodo_fin)
  const cancelada = estado?.cancelada_at ? fecha(estado.cancelada_at) : null
  // Periodo en curso: el que cubre hoy; si ninguno (vencida o renovada por adelantado), el más reciente.
  const actual = filas.find((f) => fecha(f.periodo_inicio) <= ahora && ahora < fecha(f.periodo_fin)) ?? ultima
  return {
    ...calcularEstado(fin, cancelada, ahora),
    plan: actual.plan === 'anual' ? 'anual' : 'mensual',
    alumnos: Number(actual.alumnos),
    licenciaFolio: String(actual.licencia_folio),
    inicioAt: iso(actual.periodo_inicio),
  }
}

/**
 * Mensaje 48 — derecho que la Escuela usa HOY (qué se muestra):
 *   - Con un periodo pagado que cubre hoy, el derecho de ese periodo (el campus añadido a mitad del ciclo
 *     es una fila propia que también cubre hoy, y es la más nueva). Así, quitar el campus no lo apaga a la
 *     mitad: sigue hasta el fin del ciclo pagado.
 *   - Sin periodo vigente (prueba gratis, gracia o suspendida), el derecho contratado.
 */
export function productoDe(filas: Record<string, unknown>[], estado: Record<string, unknown> | undefined, ahora: Date): Producto {
  const vigente = filas.find((f) => fecha(f.periodo_inicio) <= ahora && ahora < fecha(f.periodo_fin))
  return vigente ? productoDeFila(vigente.producto) : productoDeFila(estado?.producto)
}

/**
 * Mensaje 54 — ¿el campus está pagado hoy? Un periodo pagado que cubre hoy e incluye el campus (también el pago del
 * campus añadido a mitad del ciclo), o el último periodo con campus en sus días de gracia (la gracia no corta nada).
 */
export function campusPagado(filas: Record<string, unknown>[], estado: Record<string, unknown> | undefined, ahora: Date): boolean {
  const vigentes = filas.filter((f) => fecha(f.periodo_inicio) <= ahora && ahora < fecha(f.periodo_fin))
  if (vigentes.some((f) => incluyeCampus(productoDeFila(f.producto)))) return true
  if (vigentes.length) return false
  const r = resumenDe(filas, estado, ahora)
  return r?.estado === 'en_gracia' && incluyeCampus(productoDeFila(filas[0]?.producto))
}

/** Mensaje 54 — estado de la prueba del campus (null: escuela sin prueba de campus registrada, de antes de este mensaje). */
export function campusDe(filas: Record<string, unknown>[], estado: Record<string, unknown> | undefined, ahora: Date): CampusSesion | null {
  const fin = estado?.campus_prueba_fin ? fecha(estado.campus_prueba_fin) : null
  return estadoCampusPrueba(fin, campusPagado(filas, estado, ahora), ahora)
}

/** Consultas que leerSesion agrega a su transacción (no cuesta otra vuelta a la base). */
export const consultasResumen = (escuela: string): Consulta[] => [
  { text: `select plan, alumnos, licencia_folio, periodo_inicio, periodo_fin, producto from "suscripciones" where school_id = $1 order by periodo_fin desc, created_at desc limit 4`, params: [escuela] },
  { text: SQL_ESTADO, params: [escuela] },
]

export async function leerProducto(db: Ejecutor, escuela: string, ahora: Date): Promise<{ efectivo: Producto; contratado: Producto; campusBajaAt: string | null }> {
  const [filas, est] = await enEscuela(db, escuela, consultasResumen(escuela))
  const e = est?.[0]
  return { efectivo: productoDe(filas ?? [], e, ahora), contratado: productoDeFila(e?.producto), campusBajaAt: e?.campus_baja_at ? iso(e.campus_baja_at) : null }
}

export async function leerResumen(db: Ejecutor, escuela: string, ahora: Date): Promise<ResumenSuscripcion | null> {
  const [filas, est] = await enEscuela(db, escuela, consultasResumen(escuela))
  return resumenDe(filas ?? [], est?.[0], ahora)
}

// ───────────────────────── Bloqueos por suspensión ─────────────────────────

export const MENSAJE_SUSPENDIDA =
  'La suscripción de tu escuela a EDUGRID está suspendida por falta de pago. Tu información sigue disponible para ver y exportar, pero no se pueden registrar alumnos nuevos, generar cargos nuevos ni recibir pagos de familias por la plataforma hasta reactivarla (Configuración → Suscripción).'

/** 402 si la suscripción está suspendida o cancelada. Sin suscripción (prueba gratis) no bloquea aquí. */
export async function exigirOperable(db: Ejecutor, escuela: string, ahora: Date): Promise<void> {
  const r = await leerResumen(db, escuela, ahora)
  if (r?.bloqueada) throw new ErrorCuenta(402, MENSAJE_SUSPENDIDA, { suscripcion: r.estado })
}

/**
 * Guarda de /api/datos: con la suscripción suspendida no se registran alumnos nuevos ni cargos nuevos.
 * Editar un alumno o un cargo que ya existe (upsert de un id existente) sí se permite; leer, siempre.
 */
export async function revisarAltas(db: Ejecutor, escuela: string, o: Operacion, ahora: Date): Promise<void> {
  const cambios = o.op === 'lote' ? o.operaciones : o.op === 'reiniciar' ? [] : [o]
  const ids: Record<'students' | 'charges', Set<string>> = { students: new Set(), charges: new Set() }
  let soloUpsert = true
  for (const c of cambios) {
    if ((c.op !== 'insert' && c.op !== 'upsert') || (c.tabla !== 'students' && c.tabla !== 'charges')) continue
    if (c.op === 'insert') soloUpsert = false
    for (const f of c.filas) ids[c.tabla].add(f.id)
  }
  if (!ids.students.size && !ids.charges.size) return
  const r = await leerResumen(db, escuela, ahora)
  if (!r?.bloqueada) return
  if (soloUpsert) {
    const [al, ca] = await enEscuela(db, escuela, [
      { text: `select id from "students" where school_id = $1 and id = any($2::text[])`, params: [escuela, [...ids.students]] },
      { text: `select id from "charges" where school_id = $1 and id = any($2::text[])`, params: [escuela, [...ids.charges]] },
    ])
    const existentes = new Set([...(al ?? []), ...(ca ?? [])].map((f) => String(f.id)))
    if ([...ids.students, ...ids.charges].every((id) => existentes.has(id))) return
  }
  throw new ErrorCuenta(402, MENSAJE_SUSPENDIDA, { suscripcion: r.estado })
}

// ───────────────────────── Token de lectura ─────────────────────────

const claveLectura = (v: Record<string, string | undefined>) => (v.EDUGRID_CLAVE_CIFRADO || v.DATABASE_URL || 'edugrid-local-sin-clave').trim()
const firma = (v: Record<string, string | undefined>, texto: string) => createHmac('sha256', claveLectura(v)).update(texto).digest('base64url')

export function emitirLectura(v: Record<string, string | undefined>, escuela: string, usuarioId: string, ahora: Date): string {
  const t = String(ahora.getTime())
  return `${t}.${firma(v, `${escuela}|${usuarioId}|${t}`)}`
}

/** Milisegundos que la pantalla estuvo abierta (o error si el token no es de esta persona). */
function msDeLectura(v: Record<string, string | undefined>, token: unknown, escuela: string, usuarioId: string, ahora: Date): number {
  const [t, f] = typeof token === 'string' ? token.split('.') : []
  if (!t || !f || !/^\d{10,16}$/.test(t)) throw new ErrorCuenta(400, 'Vuelve a abrir la pantalla de contratación para leer los documentos.')
  const esperado = Buffer.from(firma(v, `${escuela}|${usuarioId}|${t}`))
  const recibido = Buffer.from(f)
  if (esperado.length !== recibido.length || !timingSafeEqual(esperado, recibido)) throw new ErrorCuenta(400, 'La lectura de los documentos no es válida. Recarga la pantalla y léelos de nuevo.')
  const ms = ahora.getTime() - Number(t)
  if (ms < 0 || ms > VIGENCIA_LECTURA_MS) throw new ErrorCuenta(400, 'Pasó mucho tiempo desde que abriste los documentos. Recarga la pantalla y léelos de nuevo.')
  return ms
}

// ───────────────────────── Contratación ─────────────────────────

async function contarAlumnos(db: Ejecutor, escuela: string): Promise<number> {
  const [f] = await enEscuela(db, escuela, [{ text: `select count(*)::int as n from "students" where school_id = $1 and coalesce(data->>'status', 'activo') <> 'baja'`, params: [escuela] }])
  return Number(f?.[0]?.n ?? 0)
}

async function leerAceptaciones(db: Ejecutor, escuela: string, ids?: string[]): Promise<AceptacionGuardada[]> {
  const [filas] = await enEscuela(db, escuela, [
    ids
      ? { text: `select * from "aceptaciones_contrato" where school_id = $1 and id = any($2::text[]) order by aceptada_at desc`, params: [escuela, ids] }
      : { text: `select * from "aceptaciones_contrato" where school_id = $1 order by aceptada_at desc`, params: [escuela] },
  ])
  return (filas ?? []).map(aAceptacion)
}

/** La aceptación más reciente de cada documento en la versión vigente (null si falta alguno). */
function vigentes(lista: AceptacionGuardada[]): AceptacionGuardada[] | null {
  const porDoc = DOCUMENTOS_ACEPTABLES.map((d) => lista.find((a) => a.documento === d && a.version === TERMINOS_VERSION && a.scrollConfirmado))
  return porDoc.every(Boolean) ? (porDoc as AceptacionGuardada[]) : null
}

/** ¿Con qué cuenta de EDUGRID se cobra y está permitido cobrar con ella aquí? */
async function cuentaDeCobro(db: Ejecutor, v: Record<string, string | undefined>) {
  const llaves = await llavesPlataforma(db, v)
  if (!llaves) return { disponible: false as const, modo: 'desconocido' as const, motivo: 'Falta configurar la cuenta Conekta de EDUGRID (CONEKTA_PRIVATE_KEY) en el servidor.' }
  const modo = modoDeLlave(llaves.privada)
  const real = modo !== 'pruebas'
  if (real && !(v.VERCEL_ENV === 'production' && (v.EDUGRID_COBRO_REAL ?? '').toLowerCase() === 'si'))
    return {
      disponible: false as const,
      modo,
      motivo:
        v.VERCEL_ENV === 'production'
          ? 'El cobro real de suscripciones todavía no está autorizado (EDUGRID_COBRO_REAL). No se hizo ningún cargo.'
          : 'Fuera de producción solo se cobra con llaves de PRUEBA de Conekta. No se hizo ningún cargo.',
    }
  return { disponible: true as const, modo, llaves }
}

async function fundadoraDe(db: Ejecutor, escuela: string): Promise<boolean> {
  const [f] = await enEscuela(db, escuela, [{ text: SQL_ESTADO, params: [escuela] }])
  return f?.[0]?.fundadora === true
}

/**
 * Con qué se cotiza hoy a la escuela:
 *   - descuento: Piloto Fundador −50 %, solo durante el primer año desde la activación (primer pago).
 *   - tarifas (Mensaje 45): una Fundadora dentro de los 24 meses desde su activación cotiza con la tabla guardada
 *     en ese primer pago (precio congelado); fuera de ese plazo, o sin Fundador, con la vigente.
 */
async function condicionesDe(db: Ejecutor, escuela: string, ctx: Pick<ContextoSuscripcion, 'ahora' | 'tarifas'>): Promise<{ descuento: boolean; tarifas: TablaTarifas }> {
  const catalogo = ctx.tarifas ?? TARIFAS
  if (!(await fundadoraDe(db, escuela))) return { descuento: false, tarifas: catalogo.vigente }
  const [f] = await enEscuela(db, escuela, [
    { text: `select created_at, version_tarifas from "suscripciones" where school_id = $1 order by created_at asc, id asc limit 1`, params: [escuela] },
  ])
  const primero = f?.[0]
  const activacion = primero ? fecha(primero.created_at) : null
  return {
    descuento: !activacion || ctx.ahora.getTime() - activacion.getTime() < 365 * DIA,
    tarifas: tarifasParaEscuela({ fundadora: true, activacion, versionActivacion: primero ? String(primero.version_tarifas) : null, ahora: ctx.ahora }, catalogo),
  }
}

/** GET contratar — todo lo que la pantalla /contratar necesita. */
export async function estadoContratacion(db: Ejecutor, s: SesionPublica, ctx: ContextoSuscripcion): Promise<EstadoContratacion> {
  const escuela = s.escuela.id
  const [alumnos, lista, resumen, cond, cobro, producto] = await Promise.all([
    contarAlumnos(db, escuela),
    leerAceptaciones(db, escuela),
    leerResumen(db, escuela, ctx.ahora),
    condicionesDe(db, escuela, ctx),
    cuentaDeCobro(db, ctx.variables),
    leerProducto(db, escuela, ctx.ahora),
  ])
  const v = vigentes(lista)
  const n = Math.max(1, alumnos)
  return {
    escuela: { id: escuela, nombre: s.escuela.nombre },
    administradora: { nombre: s.perfil?.nombre || s.usuario.nombre, correo: s.usuario.correo },
    alumnosRegistrados: alumnos,
    fundadora: cond.descuento,
    versionTarifas: cond.tarifas.version,
    version: TERMINOS_VERSION,
    documentos: await Promise.all(DOCUMENTOS_ACEPTABLES.map(async (id) => ({ id, version: TERMINOS_VERSION, hash: await hashDocumento(id) }))),
    aceptacionVigente: v ? { aceptadaAt: v.map((a) => a.aceptadaAt).sort().at(-1) ?? '', version: TERMINOS_VERSION, nombre: v[0]?.nombre ?? '' } : null,
    versionAnterior: lista.find((a) => a.version !== TERMINOS_VERSION)?.version ?? null,
    suscripcion: resumen,
    lectura: emitirLectura(ctx.variables, escuela, s.usuario.id, ctx.ahora),
    cobro: cobro.disponible ? { disponible: true, modo: cobro.modo } : { disponible: false, modo: cobro.modo, motivo: cobro.motivo },
    producto: producto.contratado,
    cotizaciones: { mensual: cotizarProducto(n, 'mensual', producto.contratado, cond.descuento, cond.tarifas), anual: cotizarProducto(n, 'anual', producto.contratado, cond.descuento, cond.tarifas) },
  }
}

const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)

/** Revisa la evidencia de scroll que manda el navegador (no basta con «alFinal: true»). */
function leerScroll(v: unknown): EvidenciaScroll {
  const o = objeto(v)
  const e = { alFinal: o.alFinal === true, scrollTop: numero(o.scrollTop), clientHeight: numero(o.clientHeight), scrollHeight: numero(o.scrollHeight), msLectura: numero(o.msLectura) }
  const valido =
    e.alFinal &&
    [e.scrollTop, e.clientHeight, e.scrollHeight, e.msLectura].every((x) => Number.isFinite(x) && x >= 0) &&
    e.clientHeight > 0 &&
    e.scrollHeight >= e.clientHeight &&
    e.scrollTop <= e.scrollHeight &&
    llegoAbajo(e)
  if (!valido) throw new ErrorCuenta(400, 'Para aceptar cada documento hay que leerlo hasta el final.')
  return e
}

interface AceptacionNueva {
  documento: DocumentoAceptable
  hash: string
  scroll: EvidenciaScroll
}

async function leerAceptacionesEnviadas(cuerpo: Record<string, unknown>, s: SesionPublica, ctx: ContextoSuscripcion): Promise<AceptacionNueva[] | null> {
  const lista = cuerpo.aceptaciones
  if (lista === undefined || (Array.isArray(lista) && lista.length === 0)) return null
  if (!Array.isArray(lista) || lista.length !== DOCUMENTOS_ACEPTABLES.length) throw new ErrorCuenta(400, 'Hay que aceptar por separado los 3 documentos: términos, aviso de privacidad y acuerdo de tratamiento de datos.')
  const ms = msDeLectura(ctx.variables, cuerpo.lectura, s.escuela.id, s.usuario.id, ctx.ahora)
  if (ms < MS_MINIMOS_LECTURA * DOCUMENTOS_ACEPTABLES.length) throw new ErrorCuenta(400, 'Tómate un momento para leer los documentos antes de aceptarlos.')
  const salida: AceptacionNueva[] = []
  for (const id of DOCUMENTOS_ACEPTABLES) {
    const a = objeto(lista.find((x) => objeto(x).documento === id))
    if (!esDocumentoAceptable(a.documento)) throw new ErrorCuenta(400, 'Hay que aceptar por separado los 3 documentos: términos, aviso de privacidad y acuerdo de tratamiento de datos.')
    if (a.version !== TERMINOS_VERSION) throw new ErrorCuenta(409, 'Los documentos cambiaron mientras los leías. Recarga la pantalla y léelos de nuevo.', { version: TERMINOS_VERSION })
    const hash = await hashDocumento(id)
    if (a.hash !== hash) throw new ErrorCuenta(409, 'El texto que leíste no coincide con la versión vigente. Recarga la pantalla y léelo de nuevo.', { version: TERMINOS_VERSION })
    salida.push({ documento: id, hash, scroll: leerScroll(a.scroll) })
  }
  return salida
}

/** POST contratar-orden — guarda la aceptación (evidencia) y abre la página de pago segura de Conekta. */
export async function crearOrdenSuscripcion(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ctx: ContextoSuscripcion): Promise<{ ordenId: string; urlPago: string; cotizacion: Cotizacion; modo: string; aceptaciones: AceptacionGuardada[] }> {
  const escuela = s.escuela.id
  if (!esPlan(cuerpo.plan)) throw new ErrorCuenta(400, 'Elige el plan: mensual o anual.')
  const plan: PlanPago = cuerpo.plan
  const registrados = await contarAlumnos(db, escuela)
  let alumnos = registrados
  if (registrados === 0) {
    const est = Math.floor(numero(cuerpo.alumnosEstimados))
    if (!(est >= 1 && est <= LIMITE_ALUMNOS)) throw new ErrorCuenta(400, 'Escribe cuántos alumnos esperas tener (entre 1 y 100,000).')
    alumnos = est
  }
  const nuevas = await leerAceptacionesEnviadas(cuerpo, s, ctx)
  const previas = vigentes(await leerAceptaciones(db, escuela))
  if (!nuevas && !previas) throw new ErrorCuenta(400, 'Antes de pagar, lee hasta el final y acepta los 3 documentos.', { version: TERMINOS_VERSION })
  const cobro = await cuentaDeCobro(db, ctx.variables)
  if (!cobro.disponible) throw new ErrorCuenta(409, cobro.motivo)
  // Mensaje 48: se cobra el derecho contratado (gestión, campus o ambos), recalculado aquí con la tabla de la escuela.
  const { contratado: producto } = await leerProducto(db, escuela, ctx.ahora)
  const cond = await condicionesDe(db, escuela, ctx)
  const cot = cotizarProducto(alumnos, plan, producto, cond.descuento, cond.tarifas)
  const nombre = s.perfil?.nombre || s.usuario.nombre
  let aceptaciones = previas ?? []
  if (nuevas) {
    // Evidencia: una fila por documento, con la IP y el navegador que vio el servidor.
    const filas = nuevas.map((a) => ({ id: nuevoId('acp'), ...a }))
    await enEscuela(
      db,
      escuela,
      filas.map((a) => ({
        text: `insert into "aceptaciones_contrato" (school_id, id, usuario_id, nombre, correo, documento, version, hash, scroll_confirmado, scroll, ip, agente, aceptada_at)
values ($1, $2, $3, $4, $5, $6, $7, $8, true, $9::jsonb, $10, $11, $12)`,
        params: [escuela, a.id, s.usuario.id, nombre, s.usuario.correo, a.documento, TERMINOS_VERSION, a.hash, JSON.stringify(a.scroll), ctx.ip ?? null, (ctx.agente ?? '').slice(0, 300) || null, ctx.ahora],
      })),
    )
    aceptaciones = await leerAceptaciones(db, escuela, filas.map((f) => f.id))
  }
  const app = ctx.app.replace(/\/+$/, '')
  const orden = {
    currency: 'MXN',
    customer_info: { name: nombre, email: s.usuario.correo },
    line_items: [{ name: `EDUGRID plan ${plan} · ${NOMBRE_PRODUCTO[producto]} · hasta ${cot.alumnos} alumnos (IVA incluido)`.slice(0, 250), unit_price: Math.round(cot.total * 100), quantity: 1 }],
    metadata: { tipo: 'suscripcion-edugrid', concepto: 'periodo', producto, escuela, plan, alumnos: String(cot.alumnos), usuarioId: s.usuario.id, version: TERMINOS_VERSION, aceptaciones: aceptaciones.map((a) => a.id).join(',') },
    checkout: {
      type: 'HostedPayment',
      allowed_payment_methods: ['card'],
      success_url: `${app}/#/contratar?pago=ok`,
      failure_url: `${app}/#/contratar?pago=fallo`,
      expires_at: Math.floor(ctx.ahora.getTime() / 1000) + 2 * 86_400,
    },
  }
  let r: RespuestaConekta
  try {
    r = await ctx.cliente('/orders', { llave: cobro.llaves.privada, metodo: 'POST', cuerpo: orden })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento. Tu aceptación quedó guardada.')
  }
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no aceptó la orden de pago. Intenta de nuevo en un momento.')
  const ordenId = String(r.cuerpo.id ?? '')
  const urlPago = String(objeto(r.cuerpo.checkout).url ?? '')
  if (!ordenId || !urlPago) throw new ErrorCuenta(502, 'Conekta no devolvió la página de pago. Intenta de nuevo en un momento.')
  return { ordenId, urlPago, cotizacion: cot, modo: cobro.modo, aceptaciones }
}

const SQL_INSERTAR_PAGO = `with n as (
  insert into "licencia_consecutivos" (anio, ultimo) values ($21, 1)
  on conflict (anio) do update set ultimo = "licencia_consecutivos".ultimo + 1
  returning ultimo
)
insert into "suscripciones" (school_id, id, orden_id, plan, alumnos, tramo, periodo_inicio, periodo_fin, subtotal, descuento, iva, total, metodo, modo,
  licencia_folio, usuario_id, nombre, correo, version_terminos, aceptaciones, created_at, version_tarifas, producto, concepto, campus)
select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'EDU-' || $21::text || '-' || lpad(n.ultimo::text, greatest(4, length(n.ultimo::text)), '0'), $15, $16, $17, $18, $19::text[], $20, $22, $23, $24, $25 from n
returning *`

/** Nombre corto del derecho (orden de Conekta y correo de la licencia). */
const NOMBRE_PRODUCTO: Record<Producto, string> = { base: 'gestión escolar', campus: 'campus virtual', ambos: 'gestión escolar + campus virtual' }

const esDuplicado = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === '23505'

/** Mensaje 67: un pago de la suscripción por su id (para facturarlo). */
export async function pagoPorId(db: Ejecutor, escuela: string, id: string): Promise<PagoSuscripcion | null> {
  const [f] = await enEscuela(db, escuela, [{ text: `select * from "suscripciones" where school_id = $1 and id = $2`, params: [escuela, id] }])
  return f?.[0] ? aPago(f[0]) : null
}

async function pagoPorOrden(db: Ejecutor, escuela: string, ordenId: string): Promise<PagoSuscripcion | null> {
  const [f] = await enEscuela(db, escuela, [{ text: `select * from "suscripciones" where school_id = $1 and orden_id = $2`, params: [escuela, ordenId] }])
  return f?.[0] ? aPago(f[0]) : null
}

/** POST contratar-confirmar — al volver de Conekta: si se pagó, crea la suscripción, la licencia y manda el correo. */
export async function confirmarSuscripcion(db: Ejecutor, s: SesionPublica, ordenIdBruto: unknown, ctx: ContextoSuscripcion): Promise<ResultadoContratacion> {
  const escuela = s.escuela.id
  const ordenId = typeof ordenIdBruto === 'string' ? ordenIdBruto : ''
  if (!/^ord_[\w-]{4,80}$/.test(ordenId)) throw new ErrorCuenta(400, 'Orden de Conekta inválida.')
  const ya = await pagoPorOrden(db, escuela, ordenId)
  if (ya) return { estado: 'pagado', pago: ya, aceptaciones: await aceptacionesDePago(db, escuela, ya), correo: { enviado: ya.correoEstado === 'enviado', motivo: ya.correoMotivo ?? undefined }, suscripcion: (await leerResumen(db, escuela, ctx.ahora)) ?? undefined }
  const llaves = await llavesPlataforma(db, ctx.variables)
  if (!llaves) throw new ErrorCuenta(409, 'Falta configurar la cuenta Conekta de EDUGRID en el servidor.')
  let r: RespuestaConekta
  try {
    r = await ctx.cliente(`/orders/${ordenId}`, { llave: llaves.privada })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento.')
  }
  if (r.estado === 404) throw new ErrorCuenta(404, 'Conekta no tiene esa orden.')
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no respondió. Intenta de nuevo en un momento.')
  const o = r.cuerpo
  const meta = objeto(o.metadata)
  if (meta.tipo !== 'suscripcion-edugrid' || meta.escuela !== escuela) throw new ErrorCuenta(404, 'Esa orden no es de la suscripción de esta escuela.')
  if (o.payment_status !== 'paid') return { estado: o.payment_status === 'expired' || o.payment_status === 'canceled' ? 'rechazado' : 'pendiente' }
  const plan: PlanPago = meta.plan === 'anual' ? 'anual' : 'mensual'
  const esCampus = meta.concepto === 'campus'
  // Sin «producto» en la orden (órdenes de antes del Mensaje 48): solo gestión, como se cobraron.
  const producto: Producto = esCampus ? 'ambos' : productoDeFila(meta.producto)
  const resumen = await leerResumen(db, escuela, ctx.ahora)
  let inicio: Date
  let fin: Date
  let montos: { subtotal: number; descuento: number; iva: number; total: number; campus: number; alumnos: number; tramo: string; versionTarifas: string }
  if (esCampus) {
    // Campus añadido a mitad del ciclo (T5): se recalcula el prorrateo con los datos que el servidor puso en la orden.
    const calc = new Date(String(meta.calculadoAt ?? ''))
    inicio = new Date(String(meta.inicio ?? ''))
    fin = new Date(String(meta.fin ?? ''))
    if ([calc, inicio, fin].some((d) => Number.isNaN(d.getTime()))) throw new ErrorCuenta(409, 'La orden del campus no trae su periodo. Escríbenos para aclararlo; no se perdió tu pago.')
    const alumnos = Number(meta.alumnos) || 1
    // Con la tabla de tarifas con que se cotizó el ciclo vigente (la de la escuela).
    const tarifas = tablaTarifas(typeof meta.versionTarifas === 'string' ? meta.versionTarifas : null, ctx.tarifas ?? TARIFAS)
    const pr = prorrateoCampus(alumnos, plan, inicio, fin, calc, tarifas)
    if (Math.round(Number(o.amount ?? 0)) !== Math.round(pr.total * 100)) {
      console.error(`[edugrid-suscripcion] La orden de campus ${ordenId} de ${escuela} no coincide con el prorrateo: no se activa el campus.`)
      throw new ErrorCuenta(409, 'El monto pagado no coincide con el precio del campus. Escríbenos para aclararlo; no se perdió tu pago.')
    }
    inicio = calc.getTime() < fin.getTime() ? calc : inicio
    montos = { subtotal: pr.subtotal, descuento: 0, iva: pr.iva, total: pr.total, campus: pr.total, alumnos, tramo: bandaDe(alumnos), versionTarifas: tarifas.version }
  } else {
    const cond = await condicionesDe(db, escuela, ctx)
    const cot = cotizarProducto(Number(meta.alumnos) || 1, plan, producto, cond.descuento, cond.tarifas)
    // El monto cobrado tiene que ser el que calcula el servidor: si no, no se emite licencia.
    if (Math.round(Number(o.amount ?? 0)) !== Math.round(cot.total * 100)) {
      console.error(`[edugrid-suscripcion] La orden ${ordenId} de ${escuela} no coincide con el precio calculado: no se emite licencia.`)
      throw new ErrorCuenta(409, 'El monto pagado no coincide con el precio del plan. Escríbenos para aclararlo; no se perdió tu pago.')
    }
    // Renovar antes de vencer no pierde días: el periodo nuevo empieza donde termina el vigente.
    inicio = resumen && Date.parse(resumen.finAt) > ctx.ahora.getTime() ? new Date(resumen.finAt) : ctx.ahora
    fin = sumarMeses(inicio, cot.meses)
    montos = { subtotal: cot.subtotal, descuento: cot.descuento, iva: cot.iva, total: cot.total, campus: cot.campus, alumnos: cot.alumnos, tramo: cot.tramo, versionTarifas: cot.versionTarifas }
  }
  const modo = o.livemode === true || modoDeLlave(llaves.privada) === 'real' ? 'real' : 'pruebas'
  const aceptaciones = String(meta.aceptaciones ?? '').split(',').filter((x) => /^acp-[0-9a-f]{12}$/.test(x))
  const anio = Number(new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: 'America/Mexico_City' }).format(ctx.ahora))
  let pago: PagoSuscripcion
  try {
    const [, filas] = await enEscuela(db, escuela, [
      // Pagar de nuevo quita la cancelación pedida (la Escuela decidió seguir). Pagar el campus deja el
      // derecho contratado en «ambos» (y quita una baja del campus pedida antes).
      esCampus
        ? { text: `insert into "suscripcion_estado" (school_id, producto) values ($1, 'ambos') on conflict (school_id) do update set producto = 'ambos', campus_baja_at = null, actualizado = now()`, params: [escuela] }
        : { text: `insert into "suscripcion_estado" (school_id, producto) values ($1, $2) on conflict (school_id) do update set cancelada_at = null, actualizado = now()`, params: [escuela, producto] },
      {
        text: SQL_INSERTAR_PAGO,
        params: [escuela, nuevoId('sus'), ordenId, plan, montos.alumnos, montos.tramo, inicio, fin, montos.subtotal, montos.descuento, montos.iva, montos.total, 'tarjeta', modo, s.usuario.id, s.perfil?.nombre || s.usuario.nombre, s.usuario.correo, String(meta.version ?? TERMINOS_VERSION), aceptaciones, ctx.ahora, anio, montos.versionTarifas, producto, esCampus ? 'campus' : 'periodo', montos.campus],
      },
    ])
    const fila = filas?.[0]
    if (!fila) throw new Error('La base no devolvió el pago de la suscripción recién guardado.')
    pago = aPago(fila)
  } catch (e) {
    // Dos confirmaciones al mismo tiempo (la pantalla y un reintento): la segunda lee la que ya quedó.
    if (!esDuplicado(e)) throw e
    const otro = await pagoPorOrden(db, escuela, ordenId)
    if (!otro) throw e
    return { estado: 'pagado', pago: otro, aceptaciones: await aceptacionesDePago(db, escuela, otro), correo: { enviado: otro.correoEstado === 'enviado' }, suscripcion: (await leerResumen(db, escuela, ctx.ahora)) ?? undefined }
  }
  const acs = await aceptacionesDePago(db, escuela, pago)
  const correo = await enviarLicencia(db, escuela, s.escuela.nombre, pago, acs, ctx)
  // Mensaje 67: CFDI 4.0 del pago. Nunca tumba la confirmación: si el PAC falla, queda «error» para reintentar.
  const factura = await facturarPago(db, escuela, pago, { variables: ctx.variables, ahora: ctx.ahora, pedir: ctx.pedirFacturama }).catch((e: unknown) => {
    console.error('[edugrid-facturacion] no se pudo registrar el comprobante', escuela, e instanceof Error ? e.message : e)
    return null
  })
  return { estado: 'pagado', pago: { ...pago, correoEstado: correo.enviado ? 'enviado' : 'pendiente', correoMotivo: correo.motivo ?? null }, aceptaciones: acs, correo, factura, suscripcion: (await leerResumen(db, escuela, ctx.ahora)) ?? undefined }
}

async function aceptacionesDePago(db: Ejecutor, escuela: string, p: PagoSuscripcion): Promise<AceptacionGuardada[]> {
  const [f] = await enEscuela(db, escuela, [{ text: `select aceptaciones from "suscripciones" where school_id = $1 and id = $2`, params: [escuela, p.id] }])
  const ids = (f?.[0]?.aceptaciones as string[] | undefined) ?? []
  if (ids.length) return leerAceptaciones(db, escuela, ids)
  return (await leerAceptaciones(db, escuela)).filter((a) => a.version === p.versionTerminos)
}

// ───────────────────────── Correo de la licencia ─────────────────────────

const dinero = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n)
const dia = (d: string) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date(d))
const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

function correoSencillo(para: string, asunto: string, parrafos: string[], liga?: { texto: string; url: string }): Mensaje {
  const texto = [...parrafos, ...(liga ? ['', `${liga.texto}: ${liga.url}`] : []), '', 'EDUGRID · La gestión escolar, en un solo lugar.'].join('\n')
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#243247">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#101d32;color:#fff;border-radius:16px 16px 0 0;padding:18px 24px;font-weight:bold;font-size:18px">EDU<span style="color:#35c5d9">GRID</span></div>
<div style="background:#fff;border-radius:0 0 16px 16px;padding:24px">
${parrafos.map((p) => `<p style="margin:0 0 12px">${escapar(p)}</p>`).join('\n')}
${liga ? `<p style="margin:24px 0"><a href="${escapar(liga.url)}" style="background:#1769d2;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:bold;display:inline-block">${escapar(liga.texto)}</a></p>` : ''}
</div>
<p style="text-align:center;font-size:12px;color:#5b6b82">EDUGRID · La gestión escolar, en un solo lugar.</p>
</div></body></html>`
  return { para, asunto, texto, html }
}

const base64 = (doc: { output(t: 'arraybuffer'): ArrayBuffer }) => Buffer.from(doc.output('arraybuffer')).toString('base64')

/** Manda la licencia y los términos en PDF. Si falla, el pago sigue: queda pendiente para reenviar. */
export async function enviarLicencia(db: Ejecutor, escuela: string, nombreEscuela: string, p: PagoSuscripcion, aceptaciones: AceptacionGuardada[], ctx: ContextoSuscripcion): Promise<{ enviado: boolean; motivo?: string }> {
  let enviado = false
  let motivo: string | undefined
  try {
    const [lic, acu] = await Promise.all([pdfLicencia(p, { nombre: nombreEscuela, id: escuela }), pdfAcuerdos(aceptaciones, { nombre: nombreEscuela }, {}, p.versionTerminos)])
    const m = correoSencillo(
      p.correo,
      `Tu licencia de EDUGRID — folio ${p.licenciaFolio}`,
      [
        `Hola, ${p.nombre}:`,
        `Recibimos el pago de ${nombreEscuela}. Esta es tu licencia de uso de EDUGRID.`,
        `Folio: ${p.licenciaFolio}`,
        `Plan: ${p.plan === 'anual' ? 'anual (12 meses)' : 'mensual'}, hasta ${p.alumnos} alumnos.`,
        p.concepto === 'campus' ? `Producto: campus virtual añadido a tu plan (proporcional hasta el fin del periodo).` : `Producto: ${NOMBRE_PRODUCTO[p.producto]}.`,
        `Periodo: del ${dia(p.inicioAt)} al ${dia(p.finAt)}. Tu licencia está vigente hasta el ${dia(p.finAt)}.`,
        `Monto pagado: ${dinero(p.total)}, IVA incluido (subtotal ${dinero(p.subtotal)} e IVA ${dinero(p.iva)}).`,
        ...(p.modo === 'pruebas' ? ['MODO DE PRUEBA: este pago se hizo con la cuenta de pruebas de Conekta; no es un cargo real.'] : []),
        'Adjuntamos en PDF la licencia y los términos y acuerdos que aceptaste (con su versión). También los puedes descargar siempre en Configuración → Suscripción.',
      ],
      { texto: 'Ver mi suscripción', url: `${ctx.app.replace(/\/+$/, '')}/#/admin/suscripcion` },
    )
    m.adjuntos = [
      { nombre: `licencia-${p.licenciaFolio}.pdf`, base64: base64(lic) },
      { nombre: `terminos-edugrid-${p.versionTerminos}.pdf`, base64: base64(acu) },
    ]
    const [r] = await ctx.correo.enviar([m])
    enviado = r?.enviado === true
    motivo = enviado ? undefined : ctx.correo.demo ? 'Modo demo: este servidor no tiene configurado el envío de correos.' : (r?.motivo ?? 'El correo no se pudo enviar.')
  } catch (e) {
    console.error('[edugrid-suscripcion] No se pudo preparar el correo de la licencia', limpiar(e instanceof Error ? e.message : String(e)))
    motivo = 'No se pudo preparar el correo de la licencia.'
  }
  if (!enviado) console.warn(`[edugrid-suscripcion] Correo de la licencia ${p.licenciaFolio} (${escuela}) PENDIENTE: ${motivo} El pago y la licencia quedaron guardados; se reenvía desde Configuración → Suscripción.`)
  await enEscuela(db, escuela, [
    {
      text: `update "suscripciones" set correo_estado = $3, correo_motivo = $4, correo_intentos = correo_intentos + 1, correo_at = $5 where school_id = $1 and id = $2`,
      params: [escuela, p.id, enviado ? 'enviado' : 'pendiente', motivo ?? null, ctx.ahora],
    },
  ])
  return { enviado, ...(motivo ? { motivo } : {}) }
}

/** POST suscripcion-reenviar — reenvía la licencia de un pago (o la más reciente). */
export async function reenviarLicencia(db: Ejecutor, s: SesionPublica, pagoId: unknown, ctx: ContextoSuscripcion) {
  const escuela = s.escuela.id
  const [filas] = await enEscuela(db, escuela, [{ text: SQL_PAGOS, params: [escuela] }])
  const pagos = (filas ?? []).map(aPago)
  const p = typeof pagoId === 'string' && pagoId ? pagos.find((x) => x.id === pagoId) : pagos[0]
  if (!p) throw new ErrorCuenta(404, 'No hay licencia que reenviar.')
  return enviarLicencia(db, escuela, s.escuela.nombre, p, await aceptacionesDePago(db, escuela, p), ctx)
}

// ───────────────────────── Avisos de vencimiento y suspensión ─────────────────────────

const TEXTO_AVISO: Record<TipoAviso, (r: ResumenSuscripcion, escuela: string) => { asunto: string; parrafos: string[] }> = {
  '7d': (r, e) => ({ asunto: `Tu plan de EDUGRID vence en 7 días`, parrafos: [`La suscripción de ${e} vence el ${dia(r.finAt)}.`, 'Renuévala en un clic para no tener interrupciones.'] }),
  '3d': (r, e) => ({ asunto: `Tu plan de EDUGRID vence en 3 días`, parrafos: [`La suscripción de ${e} vence el ${dia(r.finAt)}.`, 'Renuévala en un clic para no tener interrupciones.'] }),
  vence: (r, e) => ({
    asunto: 'Tu plan de EDUGRID venció hoy',
    parrafos: [`La suscripción de ${e} venció hoy. Tienes 5 días de gracia con todo funcionando, hasta el ${dia(r.graciaHastaAt)}.`, 'Después, la plataforma deja de registrar alumnos nuevos y de recibir pagos de familias; tu información sigue disponible para ver y exportar.'],
  }),
  suspension: (r, e) => ({
    asunto: 'Tu suscripción a EDUGRID está suspendida',
    parrafos: [
      `La suscripción de ${e} quedó suspendida.`,
      'Sigue funcionando: ver y exportar toda tu información.',
      'En pausa: registrar alumnos nuevos, recibir pagos de familias por la plataforma y generar cargos nuevos.',
      `Reactívala en un clic al pagar. Si no se reactiva, tus datos se conservan hasta el ${dia(r.eliminacionAt)}.`,
    ],
  }),
  eliminacion: (r, e) => ({
    asunto: 'Tus datos en EDUGRID se eliminarán en 30 días',
    parrafos: [`La suscripción de ${e} lleva suspendida casi 90 días. El ${dia(r.eliminacionAt)} se eliminarán sus datos conforme al aviso de privacidad.`, 'Exporta tu información o reactiva tu suscripción antes de esa fecha.'],
  }),
}

/** Manda los avisos que ya tocan (solo el más reciente si se juntaron varios) y los anota. */
export async function procesarAvisos(db: Ejecutor, escuela: string, nombreEscuela: string, ctx: ContextoSuscripcion): Promise<{ enviados: number; enPanel: number }> {
  const [filas, est] = await enEscuela(db, escuela, [
    { text: SQL_PAGOS, params: [escuela] },
    { text: SQL_ESTADO, params: [escuela] },
  ])
  const r = resumenDe(filas ?? [], est?.[0], ctx.ahora)
  if (!r) return { enviados: 0, enPanel: 0 }
  const ya = avisosDe(est?.[0])
  const clave = (t: TipoAviso) => `${r.finAt}:${t}`
  const debidos = AVISOS.filter((t) => fechaDeAviso(r, t).getTime() <= ctx.ahora.getTime() && !ya[clave(t)])
  // La cancelación pedida no tiene gracia: «vence» y «suspension» caen el mismo día; basta uno.
  const ultimo = debidos.at(-1)
  if (!ultimo) return { enviados: 0, enPanel: 0 }
  const nuevos: Record<string, AvisoGuardado> = {}
  for (const t of debidos.slice(0, -1)) nuevos[clave(t)] = { tipo: t, at: ctx.ahora.toISOString(), enviado: false, omitido: true }
  const para = filas?.[0]?.correo ? String(filas[0].correo) : ''
  const txt = TEXTO_AVISO[ultimo](r, nombreEscuela || 'tu escuela')
  let enviado = false
  let motivo: string | undefined
  if (para) {
    const [res] = await ctx.correo.enviar([correoSencillo(para, txt.asunto, txt.parrafos, { texto: r.bloqueada || ultimo === 'vence' ? 'Reactivar mi suscripción' : 'Renovar mi suscripción', url: `${ctx.app.replace(/\/+$/, '')}/#/contratar` })])
    enviado = res?.enviado === true
    motivo = enviado ? undefined : ctx.correo.demo ? 'Modo demo: este servidor no tiene configurado el envío de correos.' : res?.motivo
  } else motivo = 'Sin correo de la administradora.'
  if (!enviado) console.warn(`[edugrid-suscripcion] Aviso «${ultimo}» de ${escuela} no salió por correo (${motivo ?? 'sin motivo'}); queda en el panel.`)
  nuevos[clave(ultimo)] = { tipo: ultimo, at: ctx.ahora.toISOString(), enviado, ...(motivo ? { motivo } : {}) }
  await enEscuela(db, escuela, [
    {
      text: `insert into "suscripcion_estado" (school_id, avisos) values ($1, $2::jsonb)
on conflict (school_id) do update set avisos = "suscripcion_estado".avisos || excluded.avisos, actualizado = now()`,
      params: [escuela, JSON.stringify(nuevos)],
    },
  ])
  return { enviados: enviado ? 1 : 0, enPanel: enviado ? 0 : 1 }
}

/** Cron diario: avisos de todas las escuelas con suscripción y reintento de licencias pendientes. */
export async function avisosDelDia(db: Ejecutor, ctx: ContextoSuscripcion) {
  const [escuelas] = await enContexto(db, { 'edugrid.cron': 'si' }, [{ text: `select distinct school_id from "suscripciones"` }])
  let enviados = 0
  let enPanel = 0
  let licencias = 0
  for (const f of escuelas ?? []) {
    const escuela = String(f.school_id)
    try {
      const [n] = await enEscuela(db, escuela, [{ text: `select nombre from "escuelas" where school_id = $1`, params: [escuela] }])
      const nombre = String(n?.[0]?.nombre ?? '')
      const r = await procesarAvisos(db, escuela, nombre, ctx)
      enviados += r.enviados
      enPanel += r.enPanel
      const [pend] = await enEscuela(db, escuela, [{ text: `select * from "suscripciones" where school_id = $1 and correo_estado = 'pendiente' and correo_intentos < 5`, params: [escuela] }])
      for (const p of (pend ?? []).map(aPago)) if ((await enviarLicencia(db, escuela, nombre, p, await aceptacionesDePago(db, escuela, p), ctx)).enviado) licencias++
    } catch (e) {
      console.error(`[edugrid-suscripcion] Avisos de ${escuela}`, limpiar(e instanceof Error ? e.message : String(e)))
    }
  }
  return { escuelas: escuelas?.length ?? 0, enviados, enPanel, licenciasReenviadas: licencias }
}

// ───────────────────────── Panel (Configuración → Suscripción) ─────────────────────────

export async function panelSuscripcion(db: Ejecutor, s: SesionPublica, ctx: ContextoSuscripcion): Promise<PanelSuscripcion> {
  const escuela = s.escuela.id
  await procesarAvisos(db, escuela, s.escuela.nombre, ctx)
  const [filas, est, acs] = await enEscuela(db, escuela, [
    { text: SQL_PAGOS, params: [escuela] },
    { text: SQL_ESTADO, params: [escuela] },
    { text: `select * from "aceptaciones_contrato" where school_id = $1 order by aceptada_at desc`, params: [escuela] },
  ])
  const aceptaciones = (acs ?? []).map(aAceptacion)
  const [alumnosRegistrados, cond] = await Promise.all([contarAlumnos(db, escuela), condicionesDe(db, escuela, ctx)])
  const e = est?.[0]
  const resumen = resumenDe(filas ?? [], e, ctx.ahora)
  const vigente = (filas ?? []).find((f) => fecha(f.periodo_inicio) <= ctx.ahora && ctx.ahora < fecha(f.periodo_fin))
  const producto = productoDe(filas ?? [], e, ctx.ahora)
  return {
    producto,
    productoContratado: productoDeFila(e?.producto),
    campusBajaAt: e?.campus_baja_at ? iso(e.campus_baja_at) : null,
    // Lo que costaría añadir el campus hoy (solo con un periodo pagado vigente de solo gestión).
    prorrateoCampus:
      vigente && productoDeFila(vigente.producto) === 'base' && resumen?.estado === 'activa'
        ? prorrateoCampus(Number(vigente.alumnos), vigente.plan === 'anual' ? 'anual' : 'mensual', fecha(vigente.periodo_inicio), fecha(vigente.periodo_fin), ctx.ahora, tablaDelPeriodo(vigente, ctx))
        : null,
    escuela: { id: escuela, nombre: s.escuela.nombre },
    alumnosRegistrados,
    fundadora: cond.descuento,
    versionTarifas: cond.tarifas.version,
    suscripcion: resumen,
    pagos: (filas ?? []).map(aPago),
    aceptaciones,
    avisos: Object.entries(avisosDe(e))
      .filter(([, a]) => !a.enviado && !a.omitido)
      .map(([clave, a]) => ({ clave, ...a }))
      .sort((a, b) => b.at.localeCompare(a.at)),
    version: TERMINOS_VERSION,
    aceptoVersionVigente: vigentes(aceptaciones) !== null,
    puedeSimular: ctx.puedeSimular === true,
  }
}

/** Resumen después de un cambio sobre una suscripción que ya se comprobó que existe. */
async function resumenGuardado(db: Ejecutor, escuela: string, ahora: Date): Promise<ResumenSuscripcion> {
  const r = await leerResumen(db, escuela, ahora)
  if (!r) throw new ErrorCuenta(404, 'Tu escuela no tiene suscripción.')
  return r
}

/** POST suscripcion-cancelar — el servicio sigue hasta el fin del periodo pagado y luego se suspende. */
export async function cancelarSuscripcion(db: Ejecutor, s: SesionPublica, ctx: ContextoSuscripcion): Promise<ResumenSuscripcion> {
  const r = await leerResumen(db, s.escuela.id, ctx.ahora)
  if (!r) throw new ErrorCuenta(404, 'Tu escuela no tiene una suscripción que cancelar.')
  if (r.canceladaAt) return r
  if (r.bloqueada) throw new ErrorCuenta(409, 'La suscripción ya está suspendida.')
  await enEscuela(db, s.escuela.id, [
    { text: `insert into "suscripcion_estado" (school_id, cancelada_at) values ($1, $2) on conflict (school_id) do update set cancelada_at = excluded.cancelada_at, actualizado = now()`, params: [s.escuela.id, ctx.ahora] },
  ])
  return resumenGuardado(db, s.escuela.id, ctx.ahora)
}

/** POST suscripcion-reanudar — quita la cancelación pedida mientras el periodo pagado sigue vigente. */
export async function reanudarSuscripcion(db: Ejecutor, s: SesionPublica, ctx: ContextoSuscripcion): Promise<ResumenSuscripcion> {
  const r = await leerResumen(db, s.escuela.id, ctx.ahora)
  if (!r) throw new ErrorCuenta(404, 'Tu escuela no tiene suscripción.')
  if (r.estado !== 'activa') throw new ErrorCuenta(409, 'El periodo ya terminó: para seguir, renueva tu suscripción.')
  await enEscuela(db, s.escuela.id, [{ text: `update "suscripcion_estado" set cancelada_at = null, actualizado = now() where school_id = $1`, params: [s.escuela.id] }])
  return resumenGuardado(db, s.escuela.id, ctx.ahora)
}

/**
 * POST suscripcion-simular — SOLO desarrollo y vista previa (como «terminar la prueba»): mueve las fechas
 * del periodo vigente para probar avisos, gracia y suspensión sin esperar. Nunca en producción.
 */
export async function simularSuscripcion(db: Ejecutor, s: SesionPublica, accion: unknown, ctx: ContextoSuscripcion): Promise<ResumenSuscripcion> {
  if (!ctx.puedeSimular) throw new ErrorCuenta(404, 'Acción desconocida.')
  const fines: Record<string, number> = { 'faltan-7': 6.5 * DIA, vencer: -60_000, suspender: -6 * DIA, eliminar: -66 * DIA, restaurar: 30 * DIA }
  const delta = typeof accion === 'string' ? fines[accion] : undefined
  if (delta === undefined) throw new ErrorCuenta(400, 'Acción de simulación desconocida.')
  const escuela = s.escuela.id
  const fin = new Date(ctx.ahora.getTime() + delta)
  const [f] = await enEscuela(db, escuela, [{ text: `select id from "suscripciones" where school_id = $1 order by periodo_fin desc limit 1`, params: [escuela] }])
  const id = f?.[0]?.id
  if (!id) throw new ErrorCuenta(404, 'Primero contrata (con la cuenta de pruebas) para tener una suscripción que simular.')
  await enEscuela(db, escuela, [
    // Las renovaciones por adelantado (periodos que terminan después) se recortan a la misma fecha.
    { text: `update "suscripciones" set periodo_fin = $2, periodo_inicio = least(periodo_inicio, $2::timestamptz - interval '30 days') where school_id = $1 and periodo_fin > $2::timestamptz`, params: [escuela, fin] },
    { text: `update "suscripciones" set periodo_fin = $3, periodo_inicio = least(periodo_inicio, $3::timestamptz - interval '30 days') where school_id = $1 and id = $2`, params: [escuela, id, fin] },
  ])
  return resumenGuardado(db, escuela, ctx.ahora)
}

// ───────────────────────── Mensaje 48: añadir o quitar el campus (T5) ─────────────────────────

/** Tabla de tarifas con que se cotizó un periodo pagado (Mensaje 45): el campus prorrateado usa la misma. */
const tablaDelPeriodo = (f: Record<string, unknown>, ctx: Pick<ContextoSuscripcion, 'tarifas'>): TablaTarifas =>
  tablaTarifas(f.version_tarifas ? String(f.version_tarifas) : null, ctx.tarifas ?? TARIFAS)

const fijarProducto = (escuela: string, producto: Producto, bajaAt: Date | null): Consulta => ({
  text: `insert into "suscripcion_estado" (school_id, producto, campus_baja_at) values ($1, $2, $3)
on conflict (school_id) do update set producto = excluded.producto, campus_baja_at = excluded.campus_baja_at, actualizado = now()`,
  params: [escuela, producto, bajaAt],
})

/**
 * POST suscripcion-campus { accion: 'agregar' | 'quitar' } — desde Configuración → Suscripción.
 *
 *   agregar (base → ambos):
 *     - En prueba, o sin periodo pagado vigente: el derecho cambia ya; el campus se cobra en la siguiente
 *       contratación o renovación (mismo flujo de pago).
 *     - Con un periodo pagado vigente: se cobra solo lo que falta del ciclo ($3.50 por alumno al mes, IVA
 *       incluido, prorrateado por días) con el mismo pago de Conekta. El campus se activa al confirmar el pago.
 *     - Si el campus ya estaba pagado en este ciclo (se había quitado), vuelve sin cobrar nada.
 *   quitar (ambos → base):
 *     - Con el campus pagado en el ciclo vigente, sigue hasta el fin del ciclo pagado (no a la mitad) y la
 *       renovación ya no lo cobra. Sin ciclo pagado, se quita ya.
 */
export async function cambiarCampus(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ctx: ContextoSuscripcion): Promise<ResultadoCambioCampus> {
  const escuela = s.escuela.id
  const accion = cuerpo.accion
  if (accion !== 'agregar' && accion !== 'quitar') throw new ErrorCuenta(400, 'Elige si quieres añadir o quitar el campus virtual.')
  const [filas, est] = await enEscuela(db, escuela, [
    { text: SQL_PAGOS, params: [escuela] },
    { text: SQL_ESTADO, params: [escuela] },
  ])
  const e = est?.[0]
  const contratado = productoDeFila(e?.producto)
  const resumen = resumenDe(filas ?? [], e, ctx.ahora)
  const vigente = resumen?.estado === 'activa' ? (filas ?? []).find((f) => fecha(f.periodo_inicio) <= ctx.ahora && ctx.ahora < fecha(f.periodo_fin)) : undefined
  const pagadoConCampus = !!vigente && incluyeCampus(productoDeFila(vigente.producto))
  const listo = async (estado: ResultadoCambioCampus['estado']): Promise<ResultadoCambioCampus> => ({ estado, ...(await leerProducto(db, escuela, ctx.ahora)) })

  if (contratado === 'campus') throw new ErrorCuenta(409, 'Tu escuela contrató solo el campus virtual. Para sumar la gestión escolar, escríbenos.')

  if (accion === 'quitar') {
    if (contratado === 'base') throw new ErrorCuenta(409, 'Tu escuela no tiene el campus virtual contratado.')
    // Hasta el fin del último ciclo ya pagado con campus (si renovó por adelantado, ese periodo también cuenta).
    const conCampusPagado = (filas ?? []).filter((f) => incluyeCampus(productoDeFila(f.producto)) && fecha(f.periodo_fin) > ctx.ahora)
    const hasta = pagadoConCampus && conCampusPagado.length ? new Date(Math.max(...conCampusPagado.map((f) => fecha(f.periodo_fin).getTime()))) : null
    await enEscuela(db, escuela, [fijarProducto(escuela, sinCampus(contratado), hasta)])
    return listo(hasta ? 'programado' : 'aplicado')
  }

  // agregar
  if (contratado === 'ambos') throw new ErrorCuenta(409, 'Tu escuela ya tiene el campus virtual.')
  if (!vigente || pagadoConCampus) {
    await enEscuela(db, escuela, [fijarProducto(escuela, conCampus(contratado), null)])
    return listo(vigente ? 'aplicado' : resumen ? 'al-renovar' : 'aplicado')
  }
  // Periodo pagado de solo gestión: se paga lo que falta del ciclo con el mismo flujo de Conekta.
  if (!vigentes(await leerAceptaciones(db, escuela))) throw new ErrorCuenta(409, 'Los términos cambiaron: antes de añadir el campus, léelos y acéptalos en Contratar.', { version: TERMINOS_VERSION, irA: '/contratar' })
  const plan: PlanPago = vigente.plan === 'anual' ? 'anual' : 'mensual'
  const alumnos = Number(vigente.alumnos) || 1
  const inicio = fecha(vigente.periodo_inicio)
  const fin = fecha(vigente.periodo_fin)
  const tarifas = tablaDelPeriodo(vigente, ctx)
  const pr = prorrateoCampus(alumnos, plan, inicio, fin, ctx.ahora, tarifas)
  if (pr.total <= 0) {
    await enEscuela(db, escuela, [fijarProducto(escuela, 'ambos', null)])
    return listo('al-renovar')
  }
  const cobro = await cuentaDeCobro(db, ctx.variables)
  if (!cobro.disponible) throw new ErrorCuenta(409, cobro.motivo)
  const nombre = s.perfil?.nombre || s.usuario.nombre
  const app = ctx.app.replace(/\/+$/, '')
  const orden = {
    currency: 'MXN',
    customer_info: { name: nombre, email: s.usuario.correo },
    line_items: [{ name: `EDUGRID campus virtual · ${alumnos} alumnos · ${pr.dias} de ${pr.diasPeriodo} días (IVA incluido)`.slice(0, 250), unit_price: Math.round(pr.total * 100), quantity: 1 }],
    metadata: {
      tipo: 'suscripcion-edugrid',
      concepto: 'campus',
      producto: 'ambos',
      escuela,
      plan,
      alumnos: String(alumnos),
      inicio: inicio.toISOString(),
      fin: fin.toISOString(),
      calculadoAt: ctx.ahora.toISOString(),
      versionTarifas: tarifas.version,
      usuarioId: s.usuario.id,
      version: TERMINOS_VERSION,
      aceptaciones: '',
    },
    checkout: {
      type: 'HostedPayment',
      allowed_payment_methods: ['card'],
      success_url: `${app}/#/contratar?pago=ok`,
      failure_url: `${app}/#/admin/suscripcion?pago=fallo`,
      expires_at: Math.floor(ctx.ahora.getTime() / 1000) + 2 * 86_400,
    },
  }
  let r: RespuestaConekta
  try {
    r = await ctx.cliente('/orders', { llave: cobro.llaves.privada, metodo: 'POST', cuerpo: orden })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento.')
  }
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no aceptó la orden de pago. Intenta de nuevo en un momento.')
  const ordenId = String(r.cuerpo.id ?? '')
  const urlPago = String(objeto(r.cuerpo.checkout).url ?? '')
  if (!ordenId || !urlPago) throw new ErrorCuenta(502, 'Conekta no devolvió la página de pago. Intenta de nuevo en un momento.')
  return { estado: 'pago', ordenId, urlPago, prorrateo: pr, modo: cobro.modo, efectivo: productoDe(filas ?? [], e, ctx.ahora), contratado, campusBajaAt: e?.campus_baja_at ? iso(e.campus_baja_at) : null }
}
