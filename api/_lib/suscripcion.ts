/**
 * Suscripción de la escuela a EDUGRID (Mensaje 40): contratación con lectura obligatoria de los
 * documentos, pago con tarjeta por la cuenta Conekta de EDUGRID, licencia con folio EDU-AAAA-NNNN por
 * correo y suspensión por falta de pago que NUNCA bloquea ver ni exportar los datos.
 *
 *   - Lectura: al mostrar cada documento, la app pide «abrir» (el servidor anota la hora); al llegar el
 *     scroll al final pide «terminar» con sus medidas. El servidor exige que el scroll de verdad llegue
 *     abajo (tolerancia 24 px) y un tiempo mínimo de lectura. Marcar la casilla desde la consola no
 *     sirve: sin esas lecturas terminadas, la orden de pago no se crea.
 *   - Evidencia: al confirmarse el pago se guarda una aceptación por documento (quién, versión, huella
 *     SHA-256 del texto, hora, scroll confirmado, IP del servidor y el texto mismo). Esa tabla no se puede
 *     editar ni borrar (disparador en la base).
 *   - Cobro: siempre la cuenta Conekta de EDUGRID (llavesPlataforma), nunca la de la escuela. Con llaves
 *     de producción (live) no se cobra sin EDUGRID_COBRO_REAL_AUTORIZADO=si.
 *   - Correo: si no sale (dominio sin verificar, modo demo), el pago NO se revierte: la licencia queda
 *     pendiente de envío en «avisos_suscripcion», en el log y en el panel, con sus descargas en pantalla.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { enContexto, enEscuela } from './servicio.js'
import { ErrorCuenta, type Opciones } from './cuentas.js'
import type { ClienteConekta, RespuestaConekta } from './conekta.js'
import { llavesPlataforma } from './conekta.js'
import { mensajeConLiga, type AdaptadorCorreo, type Mensaje } from './correo.js'
import { esAdministrador } from './roles.js'
import type { Operacion } from './servicio.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import type { AceptacionGuardada, AvisoSuscripcion, DocumentoVigente, PanelSuscripcion, PeriodoPagado, ResultadoContratacion, SuscripcionSesion } from '../../src/data/suscripcionTipos.js'
import { DOCUMENTOS, DOCUMENTOS_ACEPTACION, TERMINOS_VERSION, esDocumentoAceptacion, textoCanonico, type DocumentoAceptacion, type DocumentoDatos, type DocumentoId } from '../../src/lib/legal.js'
import { documentoPdf } from '../../src/lib/legalPdf.js'
import { AVISOS_ANTES, DIAS_AVISO_ELIMINACION, bloqueaOperacion, cotizar, eliminacionAt, estadoEn, finDePeriodo, suspensionAt, type Periodicidad } from '../../src/lib/planes.js'
import { modoDeLlave } from '../../src/lib/conekta.js'

const DIA = 86_400_000
/** Tolerancia del scroll para considerar que se llegó al final (px). */
export const TOLERANCIA_SCROLL = 24
/** Clave (server-only) de «escuelas».data con la versión simulada de los documentos (solo pruebas). */
export const CLAVE_LEGAL_SIMULADA = 'legalSimulada'

export interface ContextoSuscripcion {
  variables: Record<string, string | undefined>
  cliente: ClienteConekta
  correo: AdaptadorCorreo
  app: string
  op: Opciones
  /** IP que ve el servidor y navegador, para la evidencia. */
  ip: string | null
  userAgent: string | null
}

const iso = (v: unknown): string => (v instanceof Date ? v : new Date(String(v))).toISOString()
const isoONull = (v: unknown): string | null => (v === null || v === undefined ? null : iso(v))
const json = <T,>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T
const objeto = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
export const sha256 = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex')
const nuevoId = (p: string) => `${p}-${randomBytes(8).toString('hex')}`
const pesos = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`
const fechaLarga = (d: string) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'America/Mexico_City' }).format(new Date(d))

// ───────────────────────── Documentos vigentes ─────────────────────────

/** Versión vigente de los documentos. En pruebas, una escuela puede simular que se publicó una versión nueva. */
export const versionVigente = (simulada?: string | null) => (simulada ? `${TERMINOS_VERSION}+${simulada}` : TERMINOS_VERSION)

export function documentoVigente(id: DocumentoId, simulada?: string | null): DocumentoVigente {
  const doc = DOCUMENTOS[id]
  const version = versionVigente(simulada)
  return { id, titulo: doc.titulo, version, hash: sha256(textoCanonico(doc, version)) }
}

async function versionSimulada(db: Ejecutor, escuela: string): Promise<string | null> {
  const [f] = (await enEscuela(db, escuela, [{ text: `select data->>'${CLAVE_LEGAL_SIMULADA}' as v from "escuelas" where school_id = $1`, params: [escuela] }]))[0] ?? []
  return f?.v ? String(f.v) : null
}

// ───────────────────────── Estado ─────────────────────────

interface FilaSuscripcion {
  id: string
  folio: string
  plan: Periodicidad
  alumnos: number
  inicioAt: string
  finAt: string
  subtotal: number
  iva: number
  total: number
  metodo: string
  canceladaAt: string | null
  pagadaAt: string
  orden: string
  usuario: { id: string; nombre: string; correo: string }
}

const aFila = (f: Record<string, unknown>): FilaSuscripcion => {
  const d = json<Record<string, unknown>>(f.data)
  return {
    id: String(f.id),
    folio: String(f.folio),
    plan: f.plan as Periodicidad,
    alumnos: Number(f.alumnos),
    inicioAt: iso(f.inicio_at),
    finAt: iso(f.fin_at),
    subtotal: Number(f.monto),
    iva: Number(f.iva),
    total: Number(f.total),
    metodo: String(f.metodo),
    canceladaAt: isoONull(f.cancelada_at),
    pagadaAt: iso(f.created_at),
    orden: String(f.contratacion_id),
    usuario: objeto(d.usuario) as FilaSuscripcion['usuario'],
  }
}

const SELECT_SUSCRIPCION = `select id, folio, plan, alumnos, inicio_at, fin_at, monto, iva, total, metodo, cancelada_at, created_at, contratacion_id, data from "suscripciones" where school_id = $1`

/** La consulta que la sesión agrega para saber el estado (la última suscripción por fecha de fin). */
export const consultaUltima = (escuela: string): Consulta => ({ text: `${SELECT_SUSCRIPCION} order by fin_at desc, created_at desc limit 1`, params: [escuela] })

export function sesionDeFila(f: Record<string, unknown> | undefined, ahora: Date): SuscripcionSesion | null {
  if (!f) return null
  const s = aFila(f)
  const estado = estadoEn(s, ahora)
  return {
    estado,
    plan: s.plan,
    folio: s.folio,
    inicioAt: s.inicioAt,
    finAt: s.finAt,
    canceladaAt: s.canceladaAt,
    suspensionAt: suspensionAt(s).toISOString(),
    eliminacionAt: eliminacionAt(s).toISOString(),
    bloqueada: bloqueaOperacion(estado),
  }
}

export async function estadoDe(db: Ejecutor, escuela: string, ahora: Date): Promise<SuscripcionSesion | null> {
  return sesionDeFila((await enEscuela(db, escuela, [consultaUltima(escuela)]))[0]?.[0], ahora)
}

const aPeriodo = (s: FilaSuscripcion): PeriodoPagado => ({
  id: s.id, folio: s.folio, plan: s.plan, alumnos: s.alumnos, inicioAt: s.inicioAt, finAt: s.finAt, subtotal: s.subtotal, iva: s.iva, total: s.total,
  metodo: s.metodo, pagadaAt: s.pagadaAt, canceladaAt: s.canceladaAt, orden: s.orden,
})

// ───────────────────────── Bloqueos por suspensión ─────────────────────────

export const MENSAJE_SUSPENDIDA =
  'La suscripción de tu escuela está suspendida por falta de pago. Puedes ver y exportar toda tu información, pero no registrar alumnos nuevos, cobrar a las familias por la plataforma ni generar cargos nuevos. La dirección la reactiva en un clic desde Configuración → Suscripción.'

export const errorSuspendida = () => new ErrorCuenta(402, MENSAJE_SUSPENDIDA, { suscripcion: 'suspendida' })

/** Lanza 402 si la escuela está suspendida (para registrar alumnos, cobrar a familias o generar cargos). */
export function exigirNoSuspendida(sesion: SesionPublica): void {
  if (sesion.suscripcion?.bloqueada) throw errorSuspendida()
}

/**
 * /api/datos con la suscripción suspendida: rechaza dar de alta alumnos o cargos (ids que no existen) y
 * pagos o depósitos que registre la familia o el alumno (cobro por la plataforma). Editar, ver, exportar y
 * registrar en caja lo ya cobrado fuera de la plataforma siguen funcionando.
 */
export async function revisarSuspension(db: Ejecutor, sesion: SesionPublica, o: Operacion): Promise<void> {
  if (!sesion.suscripcion?.bloqueada || o.op === 'reiniciar') return
  const cambios = o.op === 'lote' ? o.operaciones : [o]
  const familia = sesion.perfil?.tipo === 'familia' || sesion.perfil?.tipo === 'alumno'
  const nuevos: Record<string, string[]> = {}
  for (const c of cambios) {
    if (c.op !== 'insert' && c.op !== 'upsert') continue
    if (c.tabla === 'students' || c.tabla === 'charges' || (familia && (c.tabla === 'payments' || c.tabla === 'paymentReviews')))
      (nuevos[c.tabla] ??= []).push(...c.filas.map((f) => f.id))
  }
  const tablas: Record<string, string> = { students: 'students', charges: 'charges', payments: 'payments', paymentReviews: 'payment_reviews' }
  const consultas = Object.entries(nuevos).map(([t, ids]) => ({ text: `select count(*)::int as n from "${tablas[t]}" where school_id = $1 and id = any($2::text[])`, params: [sesion.escuela.id, ids] }))
  if (!consultas.length) return
  const r = await enEscuela(db, sesion.escuela.id, consultas)
  const entradas = Object.entries(nuevos)
  for (let i = 0; i < entradas.length; i++) {
    const ids = new Set(entradas[i]![1])
    if (Number(r[i]?.[0]?.n ?? 0) < ids.size) throw errorSuspendida()
  }
}

// ───────────────────────── Panel ─────────────────────────

async function exigirAdminEscuela(s: SesionPublica): Promise<void> {
  if (!esAdministrador(s)) throw new ErrorCuenta(403, 'Solo la administradora o el administrador de la escuela puede contratar o ver la suscripción.')
}

async function alumnosActivos(db: Ejecutor, escuela: string): Promise<number> {
  const [f] = (await enEscuela(db, escuela, [{ text: `select count(*)::int as n from "students" where school_id = $1 and coalesce(data->>'status', 'activo') <> 'baja'`, params: [escuela] }]))[0] ?? []
  return Number(f?.n ?? 0)
}

const aAceptacion = (f: Record<string, unknown>): AceptacionGuardada => ({
  id: String(f.id),
  documento: f.documento as DocumentoAceptacion,
  titulo: DOCUMENTOS[f.documento as DocumentoId]?.titulo ?? String(f.documento),
  version: String(f.version),
  hash: String(f.hash),
  aceptadaAt: iso(f.aceptada_at),
  nombre: String(f.nombre),
  correo: String(f.correo),
  scrollConfirmado: f.scroll_confirmado === true,
  ip: f.ip ? String(f.ip) : null,
})

/** Última aceptación de cada documento de la escuela. */
async function ultimasAceptaciones(db: Ejecutor, escuela: string): Promise<AceptacionGuardada[]> {
  const filas = (await enEscuela(db, escuela, [
    {
      text: `select distinct on (documento) id, documento, version, hash, aceptada_at, nombre, correo, scroll_confirmado, ip from "aceptaciones_documentos"
where school_id = $1 order by documento, aceptada_at desc`,
      params: [escuela],
    },
  ]))[0] ?? []
  return filas.map(aAceptacion).sort((a, b) => DOCUMENTOS_ACEPTACION.indexOf(a.documento) - DOCUMENTOS_ACEPTACION.indexOf(b.documento))
}

/** Si los 3 documentos están aceptados en la versión y con el texto vigentes, la renovación es en un clic. */
function aceptacionVigente(acept: AceptacionGuardada[], vigentes: DocumentoVigente[]): PanelSuscripcion['aceptacionVigente'] {
  const ok = DOCUMENTOS_ACEPTACION.every((d) => {
    const a = acept.find((x) => x.documento === d)
    const v = vigentes.find((x) => x.id === d)
    return a && v && a.version === v.version && a.hash === v.hash
  })
  if (!ok) return null
  const ultima = acept.map((a) => a.aceptadaAt).sort().at(-1)!
  return { at: ultima, version: acept[0]!.version }
}

async function cobroDisponible(db: Ejecutor, v: Record<string, string | undefined>): Promise<PanelSuscripcion['cobro']> {
  let llaves: Awaited<ReturnType<typeof llavesPlataforma>> = null
  try {
    llaves = await llavesPlataforma(db, v)
  } catch {
    return { disponible: false, modo: 'desconocido', motivo: 'No se pudieron leer las llaves de Conekta de EDUGRID (revisa EDUGRID_CLAVE_CIFRADO).' }
  }
  if (!llaves) return { disponible: false, modo: 'desconocido', motivo: 'EDUGRID todavía no tiene configurada su cuenta de Conekta (CONEKTA_PRIVATE_KEY).' }
  let modo = modoDeLlave(llaves.privada)
  if (modo === 'desconocido') modo = modoDeLlave(llaves.publica)
  if (modo === 'real' && (v.EDUGRID_COBRO_REAL_AUTORIZADO ?? '').toLowerCase() !== 'si')
    return { disponible: false, modo, motivo: 'La cuenta de Conekta de EDUGRID está en modo real y el cobro real todavía no está autorizado (EDUGRID_COBRO_REAL_AUTORIZADO).' }
  return { disponible: true, modo }
}

const aAviso = (f: Record<string, unknown>): AvisoSuscripcion => ({
  id: String(f.id),
  tipo: String(f.tipo),
  para: f.para ? String(f.para) : null,
  enviado: f.enviado === true,
  motivo: f.motivo ? String(f.motivo) : null,
  at: iso(f.created_at),
  ...(objeto(json(f.data)).folio ? { folio: String(objeto(json(f.data)).folio) } : {}),
})

/** GET suscripcion — todo lo del panel Configuración → Suscripción y de /contratar. */
export async function panel(db: Ejecutor, s: SesionPublica, ctx: ContextoSuscripcion): Promise<PanelSuscripcion> {
  await exigirAdminEscuela(s)
  const escuela = s.escuela.id
  const ahora = ctx.op.ahora()
  // Los avisos de vencimiento también se revisan al abrir el panel (además del cron diario).
  await avisosDeEscuela(db, escuela, ahora, ctx).catch((e: unknown) => console.error('[edugrid-suscripcion] avisos', e))
  const simulada = await versionSimulada(db, escuela)
  const [subs, avisos, esc] = await enEscuela(db, escuela, [
    { text: `${SELECT_SUSCRIPCION} order by fin_at desc, created_at desc`, params: [escuela] },
    { text: `select id, tipo, para, enviado, motivo, data, created_at from "avisos_suscripcion" where school_id = $1 and not enviado order by created_at desc limit 50`, params: [escuela] },
    { text: `select fundadora from "escuelas" where school_id = $1`, params: [escuela] },
  ])
  const filas = (subs ?? []).map(aFila)
  const documentos = [...DOCUMENTOS_ACEPTACION, 'licencia' as const].map((d) => documentoVigente(d, simulada))
  const aceptaciones = await ultimasAceptaciones(db, escuela)
  return {
    suscripcion: sesionDeFila(subs?.[0], ahora),
    historial: filas.map(aPeriodo),
    aceptaciones,
    documentos,
    aceptacionVigente: aceptacionVigente(aceptaciones, documentos),
    alumnos: await alumnosActivos(db, escuela),
    fundadora: esc?.[0]?.fundadora === true,
    cobro: await cobroDisponible(db, ctx.variables),
    pendientes: (avisos ?? []).map(aAviso),
    puedeSimular: ctx.op.puedeSimularPrueba,
  }
}

// ───────────────────────── Lectura con scroll ─────────────────────────

const minimoLecturaMs = (v: Record<string, string | undefined>) => {
  const n = Number(v.EDUGRID_LECTURA_MIN_MS)
  return Number.isFinite(n) && n >= 0 && v.VERCEL_ENV !== 'production' && (v.EDUGRID_LECTURA_MIN_MS ?? '') !== '' ? n : 3000
}

/** POST suscripcion-lectura { accion: 'abrir', documento } → { lecturaId, version, hash }. */
export async function lectura(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ctx: ContextoSuscripcion) {
  await exigirAdminEscuela(s)
  const escuela = s.escuela.id
  const ahora = ctx.op.ahora()
  if (cuerpo.accion === 'abrir') {
    if (!esDocumentoAceptacion(cuerpo.documento)) throw new ErrorCuenta(400, 'Documento desconocido.')
    const v = documentoVigente(cuerpo.documento, await versionSimulada(db, escuela))
    const id = nuevoId('lec')
    await enEscuela(db, escuela, [
      {
        text: `insert into "lecturas_documentos" (school_id, id, usuario_id, documento, version, hash, abierta_at) values ($1, $2, $3, $4, $5, $6, $7)`,
        params: [escuela, id, s.usuario.id, v.id, v.version, v.hash, ahora],
      },
    ])
    return { lecturaId: id, version: v.version, hash: v.hash }
  }
  if (cuerpo.accion !== 'terminar') throw new ErrorCuenta(400, 'Acción desconocida.')
  const id = typeof cuerpo.lecturaId === 'string' ? cuerpo.lecturaId : ''
  const m = objeto(cuerpo.metricas)
  const scrollTop = Number(m.scrollTop)
  const scrollHeight = Number(m.scrollHeight)
  const clientHeight = Number(m.clientHeight)
  if (![scrollTop, scrollHeight, clientHeight].every((n) => Number.isFinite(n) && n >= 0) || scrollHeight <= 0)
    throw new ErrorCuenta(400, 'Faltan las medidas del scroll del documento.')
  if (scrollTop + clientHeight < scrollHeight - TOLERANCIA_SCROLL) throw new ErrorCuenta(409, 'Todavía no llegas al final del documento.', { motivo: 'falta-scroll' })
  const [f] = (await enEscuela(db, escuela, [{ text: `select abierta_at, final_at, usuario_id from "lecturas_documentos" where school_id = $1 and id = $2`, params: [escuela, id] }]))[0] ?? []
  if (!f || String(f.usuario_id) !== s.usuario.id) throw new ErrorCuenta(404, 'No se encontró esa lectura. Recarga la página.')
  if (f.final_at) return { ok: true, finalAt: iso(f.final_at) }
  const transcurrido = ahora.getTime() - new Date(iso(f.abierta_at)).getTime()
  const minimo = minimoLecturaMs(ctx.variables)
  if (transcurrido < minimo) throw new ErrorCuenta(409, 'Tómate un momento para leer el documento.', { motivo: 'muy-rapido', esperaMs: minimo - transcurrido })
  await enEscuela(db, escuela, [
    {
      text: `update "lecturas_documentos" set final_at = $3, metricas = $4::jsonb where school_id = $1 and id = $2 and final_at is null`,
      params: [escuela, id, ahora, JSON.stringify({ scrollTop, scrollHeight, clientHeight, transcurridoMs: transcurrido, tolerancia: TOLERANCIA_SCROLL })],
    },
  ])
  return { ok: true, finalAt: ahora.toISOString() }
}

// ───────────────────────── Orden de pago ─────────────────────────

interface Contratacion {
  plan: Periodicidad
  alumnos: number
  cotizacion: ReturnType<typeof cotizar>
  inicioAt: string
  finAt: string
  /** Lecturas terminadas por documento (vacío si se renovó con la aceptación vigente). */
  lecturas: Partial<Record<DocumentoAceptacion, string>>
  version: string
  usuario: { id: string; nombre: string; correo: string }
  aceptadaAt: string
  ip: string | null
  userAgent: string | null
  folio?: string
}

async function llavesParaCobrar(db: Ejecutor, v: Record<string, string | undefined>): Promise<string> {
  const cobro = await cobroDisponible(db, v)
  if (!cobro.disponible) throw new ErrorCuenta(503, cobro.motivo ?? 'El cobro de la suscripción no está disponible.')
  return (await llavesPlataforma(db, v))!.privada
}

/**
 * POST suscripcion-orden { plan, alumnosEstimados?, lecturas? } — arma la orden de pago con la cuenta de
 * EDUGRID. El precio lo calcula el servidor con los alumnos registrados. Si los 3 documentos no están
 * aceptados en la versión vigente, exige una lectura terminada (scroll hasta abajo) de cada uno.
 */
export async function crearOrden(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ctx: ContextoSuscripcion) {
  await exigirAdminEscuela(s)
  const escuela = s.escuela.id
  const ahora = ctx.op.ahora()
  const plan = cuerpo.plan
  if (plan !== 'mensual' && plan !== 'anual') throw new ErrorCuenta(400, 'Elige el plan mensual o anual.')
  const registrados = await alumnosActivos(db, escuela)
  const estimados = Math.floor(Number(cuerpo.alumnosEstimados))
  if (registrados === 0 && !(estimados >= 1 && estimados <= 100_000)) throw new ErrorCuenta(400, 'Escribe cuántos alumnos calculas tener (de 1 en adelante).')
  const alumnos = registrados || estimados
  const simulada = await versionSimulada(db, escuela)
  const vigentes = DOCUMENTOS_ACEPTACION.map((d) => documentoVigente(d, simulada))
  const previa = aceptacionVigente(await ultimasAceptaciones(db, escuela), vigentes)
  const lecturas: Contratacion['lecturas'] = {}
  if (!previa) {
    const pedidas = objeto(cuerpo.lecturas)
    const ids = DOCUMENTOS_ACEPTACION.map((d) => (typeof pedidas[d] === 'string' ? (pedidas[d] as string) : ''))
    if (ids.some((x) => !x)) throw new ErrorCuenta(400, 'Lee hasta el final y marca los tres documentos antes de pagar.', { motivo: 'faltan-lecturas' })
    const filas = (await enEscuela(db, escuela, [
      { text: `select id, documento, version, hash, usuario_id, final_at, abierta_at from "lecturas_documentos" where school_id = $1 and id = any($2::text[])`, params: [escuela, ids] },
    ]))[0] ?? []
    for (const [i, d] of DOCUMENTOS_ACEPTACION.entries()) {
      const f = filas.find((x) => String(x.id) === ids[i])
      const v = vigentes[i]!
      const valida =
        f && String(f.documento) === d && String(f.usuario_id) === s.usuario.id && f.final_at && String(f.version) === v.version && String(f.hash) === v.hash && ahora.getTime() - new Date(iso(f.abierta_at)).getTime() < DIA
      if (!valida) throw new ErrorCuenta(409, `Falta leer hasta el final: ${v.titulo}. Recarga la página y vuelve a leerlo.`, { motivo: 'lectura-invalida', documento: d })
      lecturas[d] = ids[i]!
    }
  }
  const [esc] = (await enEscuela(db, escuela, [{ text: `select fundadora from "escuelas" where school_id = $1`, params: [escuela] }]))[0] ?? []
  const actual = await estadoDe(db, escuela, ahora)
  // Pagar antes de que termine el periodo (o durante la gracia) lo extiende sin huecos; suspendida, desde hoy.
  const inicio = actual && actual.estado !== 'suspendida' ? new Date(actual.finAt) : ahora
  const cot = cotizar(alumnos, plan, { fundadora: esc?.fundadora === true })
  const fin = finDePeriodo(inicio, cot.meses)
  const privada = await llavesParaCobrar(db, ctx.variables)
  const contratacionId = nuevoId('ctr')
  const app = ctx.app.replace(/\/+$/, '')
  const orden = {
    currency: 'MXN',
    customer_info: { name: s.usuario.nombre || s.escuela.nombre, email: s.usuario.correo },
    line_items: [{ name: `EDUGRID plan ${plan} · ${alumnos} alumnos · ${s.escuela.nombre}`.slice(0, 250), unit_price: Math.round(cot.total * 100), quantity: 1 }],
    metadata: { tipo: 'suscripcion', escuela, contratacionId, plan, alumnos: String(alumnos), subtotal: cot.subtotal.toFixed(2), iva: cot.iva.toFixed(2) },
    checkout: {
      type: 'HostedPayment',
      allowed_payment_methods: ['card'],
      success_url: `${app}/#/contratar?conekta=ok`,
      failure_url: `${app}/#/contratar?conekta=fallo`,
      expires_at: Math.floor(ahora.getTime() / 1000) + DIA / 1000,
    },
  }
  let r: RespuestaConekta
  try {
    r = await ctx.cliente('/orders', { llave: privada, metodo: 'POST', cuerpo: orden })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento.')
  }
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no aceptó la orden de pago. Intenta de nuevo en un momento.')
  const ordenId = String(r.cuerpo.id ?? '')
  const urlPago = String(objeto(r.cuerpo.checkout).url ?? '')
  if (!/^ord_[\w-]{4,80}$/.test(ordenId) || !/^https:\/\//.test(urlPago)) throw new ErrorCuenta(502, 'Conekta no devolvió la página de pago.')
  const datos: Contratacion = {
    plan,
    alumnos,
    cotizacion: cot,
    inicioAt: inicio.toISOString(),
    finAt: fin.toISOString(),
    lecturas,
    version: vigentes[0]!.version,
    usuario: { id: s.usuario.id, nombre: s.usuario.nombre, correo: s.usuario.correo },
    aceptadaAt: ahora.toISOString(),
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  }
  await enEscuela(db, escuela, [
    {
      text: `insert into "contrataciones" (school_id, id, usuario_id, data) values ($1, $2, $3, $4::jsonb)`,
      params: [escuela, contratacionId, s.usuario.id, JSON.stringify({ ...datos, orden: ordenId })],
    },
  ])
  return { contratacionId, ordenId, urlPago, cotizacion: cot, inicioAt: datos.inicioAt, finAt: datos.finAt }
}

// ───────────────────────── Confirmación: suscripción, licencia y evidencia ─────────────────────────

async function leerContratacion(db: Ejecutor, escuela: string, id: string) {
  const [f] = (await enEscuela(db, escuela, [{ text: `select id, estado, data from "contrataciones" where school_id = $1 and id = $2`, params: [escuela, id] }]))[0] ?? []
  if (!f) return null
  return { id: String(f.id), estado: String(f.estado), data: json<Contratacion & { orden: string }>(f.data) }
}

export const valoresLicencia = (escuela: string, folio: string, c: Pick<Contratacion, 'plan' | 'alumnos' | 'inicioAt' | 'finAt'>): Record<string, string> => ({
  escuela,
  folio,
  plan: c.plan === 'anual' ? 'Anual (12 meses)' : 'Mensual',
  alumnos: String(c.alumnos),
  inicio: fechaLarga(c.inicioAt),
  fin: fechaLarga(c.finAt),
})

/**
 * POST suscripcion-confirmar { contratacionId } — al volver de Conekta. Consulta la orden con la llave
 * de EDUGRID y, si ya se pagó: suscripción + licencia con folio + aceptaciones (una sola vez, aunque se
 * confirme dos veces) y el correo con los 2 PDF. Si el correo falla, el pago sigue firme.
 */
export async function confirmar(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ctx: ContextoSuscripcion): Promise<ResultadoContratacion> {
  await exigirAdminEscuela(s)
  const escuela = s.escuela.id
  const id = typeof cuerpo.contratacionId === 'string' ? cuerpo.contratacionId : ''
  const c = await leerContratacion(db, escuela, id)
  if (!c) throw new ErrorCuenta(404, 'No se encontró ese pago de la suscripción.')
  if (c.estado === 'pagada') return resultadoPagado(db, escuela, c.id)
  const privada = await llavesParaCobrar(db, ctx.variables)
  let r: RespuestaConekta
  try {
    r = await ctx.cliente(`/orders/${c.data.orden}`, { llave: privada })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento.')
  }
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no respondió. Intenta de nuevo en un momento.')
  const o = r.cuerpo
  const meta = objeto(o.metadata)
  if (meta.escuela !== escuela || meta.tipo !== 'suscripcion' || meta.contratacionId !== c.id) throw new ErrorCuenta(404, 'Esa orden no es de esta escuela.')
  if (o.payment_status !== 'paid') return { estado: o.payment_status === 'expired' || o.payment_status === 'canceled' ? 'rechazado' : 'pendiente' }
  if (Math.round(Number(o.amount ?? 0)) !== Math.round(c.data.cotizacion.total * 100)) throw new ErrorCuenta(409, 'El monto cobrado no coincide con el de la suscripción. Escríbenos para revisarlo.')

  // 1) Folio consecutivo del año (una sola vez por contratación).
  const anio = new Date(c.data.aceptadaAt).getUTCFullYear()
  const [asignado] = (await enEscuela(db, escuela, [
    {
      text: `with f as (
  insert into "folios_licencia" (anio, ultimo) select $3, 1 where exists (select 1 from "contrataciones" where school_id = $1 and id = $2 and estado = 'pendiente')
  on conflict (anio) do update set ultimo = "folios_licencia".ultimo + 1 returning ultimo
)
update "contrataciones" c set estado = 'procesando', actualizado = now(),
  data = c.data || jsonb_build_object('folio', 'EDU-' || $3::text || '-' || lpad(f.ultimo::text, 4, '0'))
from f where c.school_id = $1 and c.id = $2 and c.estado = 'pendiente' returning c.data->>'folio' as folio`,
      params: [escuela, c.id, anio],
    },
  ]))[0] ?? []
  const actual = asignado?.folio ? { ...c, data: { ...c.data, folio: String(asignado.folio) } } : await leerContratacion(db, escuela, c.id)
  if (!actual?.data.folio) throw new ErrorCuenta(409, 'No se pudo asignar el folio de la licencia. Intenta de nuevo.')
  if (actual.estado === 'pagada') return resultadoPagado(db, escuela, c.id)
  const folio = actual.data.folio
  const d = actual.data

  // 2) Suscripción, licencia y evidencia de aceptación (idempotente: confirmar dos veces no duplica nada).
  const licencia = DOCUMENTOS.licencia
  const valores = valoresLicencia(s.escuela.nombre, folio, d)
  const hashLicencia = sha256(textoCanonico(licencia, d.version, valores))
  const susId = `sus-${c.id}`
  const consultas: Consulta[] = [
    {
      text: `insert into "licencias" (school_id, id, folio, suscripcion_id, hash, data) values ($1, $2, $3, $4, $5, $6::jsonb) on conflict do nothing`,
      params: [escuela, `lic-${folio}`, folio, susId, hashLicencia, JSON.stringify({ version: d.version, valores, documento: licencia, escuela: s.escuela.nombre })],
    },
    {
      text: `insert into "suscripciones" (school_id, id, folio, plan, alumnos, inicio_at, fin_at, monto, iva, total, metodo, contratacion_id, data)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'tarjeta', $11, $12::jsonb) on conflict do nothing`,
      params: [escuela, susId, folio, d.plan, d.alumnos, d.inicioAt, d.finAt, d.cotizacion.subtotal, d.cotizacion.iva, d.cotizacion.total, c.id, JSON.stringify({ usuario: d.usuario, cotizacion: d.cotizacion, orden: d.orden, conekta: { id: o.id, livemode: o.livemode === true } })],
    },
  ]
  for (const doc of DOCUMENTOS_ACEPTACION) {
    const lec = d.lecturas[doc]
    if (!lec) continue
    // La lectura ya la validó el servidor al crear la orden; aquí solo se copia como evidencia.
    consultas.push({
      text: `insert into "aceptaciones_documentos" (school_id, id, usuario_id, nombre, correo, documento, version, hash, scroll_confirmado, lectura_id, lectura, ip, user_agent, contratacion_id, documento_json, aceptada_at)
select $1, $2, $3, $4, $5, l.documento, l.version, l.hash, true, l.id,
  jsonb_build_object('abiertaAt', l.abierta_at, 'finalAt', l.final_at, 'metricas', l.metricas), $6, $7, $8, $9::jsonb, $10
from "lecturas_documentos" l where l.school_id = $1 and l.id = $11 and l.final_at is not null
on conflict do nothing`,
      params: [escuela, `acp-${c.id}-${doc}`, d.usuario.id, d.usuario.nombre, d.usuario.correo, d.ip, d.userAgent, c.id, JSON.stringify(DOCUMENTOS[doc]), d.aceptadaAt, lec],
    })
  }
  consultas.push({ text: `update "contrataciones" set estado = 'pagada', actualizado = now() where school_id = $1 and id = $2`, params: [escuela, c.id] })
  await enEscuela(db, escuela, consultas)

  // 3) Correo con la licencia y los términos. Si falla, queda pendiente (el pago no se toca).
  const correo = await enviarLicencia(db, escuela, folio, ctx)
  const res = await resultadoPagado(db, escuela, c.id)
  return { ...res, correo }
}

async function resultadoPagado(db: Ejecutor, escuela: string, contratacionId: string): Promise<ResultadoContratacion> {
  const [f] = (await enEscuela(db, escuela, [{ text: `${SELECT_SUSCRIPCION} and contratacion_id = $2`, params: [escuela, contratacionId] }]))[0] ?? []
  if (!f) throw new ErrorCuenta(409, 'El pago está confirmado pero la suscripción todavía no se registra. Intenta de nuevo.')
  const s = aFila(f)
  const [av] = (await enEscuela(db, escuela, [{ text: `select enviado, para, motivo from "avisos_suscripcion" where school_id = $1 and id = $2`, params: [escuela, `licencia-${s.folio}`] }]))[0] ?? []
  return {
    estado: 'pagado',
    folio: s.folio,
    suscripcion: aPeriodo(s),
    ...(av ? { correo: { enviado: av.enviado === true, para: String(av.para ?? s.usuario.correo), ...(av.motivo ? { motivo: String(av.motivo) } : {}) } } : {}),
  }
}

// ───────────────────────── PDF ─────────────────────────

const base64 = (b: ArrayBuffer) => Buffer.from(b).toString('base64')

async function pdfLicencia(db: Ejecutor, escuela: string, folio: string): Promise<{ nombre: string; contenido: string }> {
  const [f] = (await enEscuela(db, escuela, [
    {
      text: `select l.folio, l.hash, l.data, s.plan, s.alumnos, s.inicio_at, s.fin_at, s.monto, s.iva, s.total, s.created_at from "licencias" l
join "suscripciones" s on s.school_id = l.school_id and s.id = l.suscripcion_id where l.school_id = $1 and l.folio = $2`,
      params: [escuela, folio],
    },
  ]))[0] ?? []
  if (!f) throw new ErrorCuenta(404, 'No se encontró esa licencia.')
  const d = json<{ version: string; valores: Record<string, string>; documento: DocumentoDatos; escuela: string }>(f.data)
  const pdf = documentoPdf(d.documento, {
    version: d.version,
    valores: d.valores,
    hash: String(f.hash),
    resumen: [
      ['Folio', folio],
      ['Escuela', d.escuela],
      ['Plan', d.valores.plan ?? String(f.plan)],
      ['Alumnos', String(f.alumnos)],
      ['Vigencia', `${d.valores.inicio} al ${d.valores.fin}`],
      ['Pagado', `${pesos(Number(f.total))} (subtotal ${pesos(Number(f.monto))} + IVA ${pesos(Number(f.iva))})`],
      ['Fecha de pago', fechaLarga(iso(f.created_at))],
    ],
  })
  return { nombre: `Licencia-EDUGRID-${folio}.pdf`, contenido: base64(pdf) }
}

/** Documento aceptado (con su constancia) o, si nunca se aceptó, el vigente. */
async function pdfDocumento(db: Ejecutor, escuela: string, doc: DocumentoAceptacion): Promise<{ nombre: string; contenido: string }> {
  const [f] = (await enEscuela(db, escuela, [
    {
      text: `select version, hash, nombre, correo, aceptada_at, documento_json from "aceptaciones_documentos" where school_id = $1 and documento = $2 order by aceptada_at desc limit 1`,
      params: [escuela, doc],
    },
  ]))[0] ?? []
  const nombre = { terminos: 'Terminos-y-condiciones', 'aviso-privacidad': 'Aviso-de-privacidad', 'tratamiento-datos': 'Acuerdo-de-tratamiento-de-datos' }[doc]
  if (!f) {
    const v = documentoVigente(doc, await versionSimulada(db, escuela))
    return { nombre: `${nombre}-${v.version}.pdf`, contenido: base64(documentoPdf(DOCUMENTOS[doc], { version: v.version, hash: v.hash })) }
  }
  const version = String(f.version)
  const pdf = documentoPdf(json<DocumentoDatos>(f.documento_json), {
    version,
    aceptacion: { nombre: String(f.nombre), correo: String(f.correo), aceptadaAt: `${fechaLarga(iso(f.aceptada_at))} (${iso(f.aceptada_at)})`, hash: String(f.hash) },
  })
  return { nombre: `${nombre}-${version}.pdf`, contenido: base64(pdf) }
}

/** GET suscripcion-pdf?tipo=licencia&folio=… | tipo=terminos|aviso-privacidad|tratamiento-datos */
export async function pdf(db: Ejecutor, s: SesionPublica, tipo: string | null, folio: string | null) {
  await exigirAdminEscuela(s)
  const r = tipo === 'licencia' ? await pdfLicencia(db, s.escuela.id, folio ?? '') : esDocumentoAceptacion(tipo) ? await pdfDocumento(db, s.escuela.id, tipo) : null
  if (!r) throw new ErrorCuenta(400, 'Documento desconocido.')
  return { nombre: r.nombre, tipo: 'application/pdf', datos: r.contenido }
}

// ───────────────────────── Correos ─────────────────────────

/** Guarda el resultado de un correo de la suscripción. Si no salió, queda pendiente en el panel y en el log. */
async function anotarAviso(db: Ejecutor, escuela: string, id: string, tipo: string, para: string | null, r: { enviado: boolean; motivo?: string }, data: Record<string, unknown>) {
  if (!r.enviado) console.warn(`[edugrid-suscripcion] Correo pendiente (${tipo}) de la escuela ${escuela}: ${r.motivo ?? 'sin motivo'}`)
  await enEscuela(db, escuela, [
    {
      text: `insert into "avisos_suscripcion" (school_id, id, tipo, para, enviado, motivo, data, enviado_at) values ($1, $2, $3, $4, $5, $6, $7::jsonb, case when $5 then now() end)
on conflict (school_id, id) do update set para = excluded.para, enviado = excluded.enviado, motivo = excluded.motivo, enviado_at = excluded.enviado_at`,
      params: [escuela, id, tipo, para, r.enviado, r.enviado ? null : (r.motivo ?? 'No se envió.'), JSON.stringify(data)],
    },
  ])
}

async function enviarLicencia(db: Ejecutor, escuela: string, folio: string, ctx: ContextoSuscripcion): Promise<{ enviado: boolean; para: string; motivo?: string }> {
  const [f] = (await enEscuela(db, escuela, [{ text: `${SELECT_SUSCRIPCION} and folio = $2`, params: [escuela, folio] }]))[0] ?? []
  if (!f) throw new ErrorCuenta(404, 'No se encontró esa licencia.')
  const s = aFila(f)
  const para = s.usuario.correo
  let r: { enviado: boolean; motivo?: string }
  try {
    const [licencia, terminos] = await Promise.all([pdfLicencia(db, escuela, folio), pdfDocumento(db, escuela, 'terminos')])
    const base = mensajeConLiga({
      para,
      asunto: `Tu licencia de EDUGRID — folio ${folio}`,
      saludo: `Hola, ${s.usuario.nombre}:`,
      parrafos: [
        `Gracias por contratar EDUGRID. Tu pago quedó confirmado y tu licencia de uso tiene el folio ${folio}.`,
        `Plan: ${s.plan === 'anual' ? 'anual (12 meses)' : 'mensual'} para ${s.alumnos} alumnos.`,
        `Vigencia: del ${fechaLarga(s.inicioAt)} al ${fechaLarga(s.finAt)}.`,
        `Monto pagado: ${pesos(s.total)} (subtotal ${pesos(s.subtotal)} + IVA ${pesos(s.iva)}).`,
        'Adjuntamos tu licencia de uso y los términos y condiciones vigentes en PDF. También puedes descargarlos cuando quieras en Configuración → Suscripción.',
      ],
      boton: 'Ver mi suscripción',
      liga: `${ctx.app.replace(/\/+$/, '')}/#/admin/suscripcion`,
      pie: 'Si tienes dudas sobre tu suscripción, responde a este correo.',
    })
    const mensaje: Mensaje = { ...base, adjuntos: [licencia, terminos] }
    const [res] = await ctx.correo.enviar([mensaje])
    r = res ?? { enviado: false, motivo: 'No se envió.' }
  } catch (e) {
    console.error('[edugrid-suscripcion] No se pudo preparar el correo de la licencia', e)
    r = { enviado: false, motivo: 'No se pudo preparar el correo.' }
  }
  await anotarAviso(db, escuela, `licencia-${folio}`, 'licencia', para, r, { folio })
  return { para, ...r }
}

/** POST suscripcion-reenviar { folio } — vuelve a mandar la licencia (cuando el correo ya funcione). */
export async function reenviar(db: Ejecutor, s: SesionPublica, folio: unknown, ctx: ContextoSuscripcion) {
  await exigirAdminEscuela(s)
  if (typeof folio !== 'string' || !/^EDU-\d{4}-\d{4,}$/.test(folio)) throw new ErrorCuenta(400, 'Folio inválido.')
  return enviarLicencia(db, s.escuela.id, folio, ctx)
}

// ───────────────────────── Avisos antes y después del corte ─────────────────────────

type Etapa = { tipo: string; desde: Date; asunto: string; parrafos: string[] }

function etapas(s: FilaSuscripcion, escuela: string): Etapa[] {
  const fin = new Date(s.finAt)
  const susp = suspensionAt(s)
  const elim = eliminacionAt(s)
  const cancelada = !!s.canceladaAt
  const lista: Etapa[] = []
  if (!cancelada) {
    for (const dias of AVISOS_ANTES)
      lista.push({
        tipo: `vence-${dias}`,
        desde: new Date(fin.getTime() - dias * DIA),
        asunto: `Tu suscripción de EDUGRID vence en ${dias} días`,
        parrafos: [`La suscripción de ${escuela} vence el ${fechaLarga(s.finAt)}.`, 'Renueva en un clic desde Configuración → Suscripción para no interrumpir el servicio.'],
      })
    lista.push({
      tipo: 'vence-hoy',
      desde: fin,
      asunto: 'Tu suscripción de EDUGRID venció hoy',
      parrafos: [
        `La suscripción de ${escuela} venció hoy. Tienes 5 días de gracia con el servicio completo, hasta el ${fechaLarga(susp.toISOString())}.`,
        'Renueva en un clic desde Configuración → Suscripción.',
      ],
    })
  }
  lista.push({
    tipo: 'suspension',
    desde: susp,
    asunto: 'Tu suscripción de EDUGRID quedó suspendida',
    parrafos: [
      `La suscripción de ${escuela} quedó suspendida. Sigues viendo y exportando toda tu información.`,
      'Mientras esté suspendida no se pueden registrar alumnos nuevos, cobrar a las familias por la plataforma ni generar cargos nuevos.',
      `Reactívala en un clic desde Configuración → Suscripción. Si no se reactiva, los datos se conservan hasta el ${fechaLarga(elim.toISOString())} y después se eliminan de forma segura.`,
    ],
  })
  lista.push({
    tipo: 'eliminacion-30',
    desde: new Date(elim.getTime() - DIAS_AVISO_ELIMINACION * DIA),
    asunto: 'Tus datos de EDUGRID se eliminarán en 30 días',
    parrafos: [
      `La suscripción de ${escuela} sigue suspendida. Conforme al aviso de privacidad, sus datos se eliminarán el ${fechaLarga(elim.toISOString())}.`,
      'Descarga tu información desde Configuración → Suscripción → Exportar todos los datos, o reactiva la suscripción en un clic para conservarla.',
    ],
  })
  return lista
}

/** Manda (una sola vez) el aviso de la etapa más reciente que ya llegó. Si no sale, queda en el panel. */
export async function avisosDeEscuela(db: Ejecutor, escuela: string, ahora: Date, ctx: Pick<ContextoSuscripcion, 'correo' | 'app'>): Promise<string | null> {
  const [filas, esc] = await enEscuela(db, escuela, [consultaUltima(escuela), { text: `select nombre from "escuelas" where school_id = $1`, params: [escuela] }])
  const f = filas?.[0]
  if (!f) return null
  const s = aFila(f)
  const lista = etapas(s, String(esc?.[0]?.nombre ?? 'tu escuela'))
  const vencidas = lista.filter((e) => e.desde.getTime() <= ahora.getTime())
  const etapa = vencidas.at(-1)
  if (!etapa) return null
  const id = `${etapa.tipo}-${s.id}`
  const ya = (await enEscuela(db, escuela, [{ text: `select 1 from "avisos_suscripcion" where school_id = $1 and id = $2`, params: [escuela, id] }]))[0] ?? []
  if (ya.length) return null
  const para = s.usuario.correo || null
  let r: { enviado: boolean; motivo?: string } = { enviado: false, motivo: 'No hay correo de la administradora.' }
  if (para) {
    const m = mensajeConLiga({ para, asunto: etapa.asunto, saludo: `Hola, ${s.usuario.nombre}:`, parrafos: etapa.parrafos, boton: 'Ir a mi suscripción', liga: `${ctx.app.replace(/\/+$/, '')}/#/admin/suscripcion`, pie: 'Este aviso se manda una sola vez.' })
    try {
      r = (await ctx.correo.enviar([m]))[0] ?? { enviado: false, motivo: 'No se envió.' }
    } catch {
      r = { enviado: false, motivo: 'No se pudo conectar con el servicio de correo.' }
    }
  }
  await anotarAviso(db, escuela, id, etapa.tipo, para, r, { suscripcion: s.id, folio: s.folio })
  return etapa.tipo
}

/** Cron diario: revisa los avisos de todas las escuelas con suscripción (solo lee qué escuelas son). */
export async function avisosDelDia(db: Ejecutor, ahora: Date, ctx: Pick<ContextoSuscripcion, 'correo' | 'app'>) {
  const escuelas = ((await enContexto(db, { 'edugrid.cron': 'si' }, [{ text: `select distinct school_id from "suscripciones"` }]))[0] ?? []).map((f) => String(f.school_id))
  const enviados: { escuela: string; tipo: string }[] = []
  for (const e of escuelas) {
    try {
      const tipo = await avisosDeEscuela(db, e, ahora, ctx)
      if (tipo) enviados.push({ escuela: e, tipo })
    } catch (err) {
      console.error('[edugrid-suscripcion] avisos de', e, err)
    }
  }
  return { escuelas: escuelas.length, avisos: enviados }
}

// ───────────────────────── Cancelar y simular ─────────────────────────

/** POST suscripcion-cancelar — el servicio sigue hasta el fin del periodo pagado y luego queda suspendida. */
export async function cancelar(db: Ejecutor, s: SesionPublica, ctx: ContextoSuscripcion) {
  await exigirAdminEscuela(s)
  const ahora = ctx.op.ahora()
  const [f] = (await enEscuela(db, s.escuela.id, [
    {
      text: `update "suscripciones" set cancelada_at = $2 where school_id = $1 and cancelada_at is null and fin_at > $2 returning id`,
      params: [s.escuela.id, ahora],
    },
  ]))[0] ?? []
  if (!f) throw new ErrorCuenta(409, 'No hay una suscripción vigente que cancelar.')
  return panel(db, s, ctx)
}

/** POST suscripcion-simular (solo desarrollo y vista previa): mueve fechas o publica una versión nueva de los documentos. */
export async function simular(db: Ejecutor, s: SesionPublica, cuerpo: Record<string, unknown>, ctx: ContextoSuscripcion) {
  if (!ctx.op.puedeSimularPrueba) throw new ErrorCuenta(403, 'Simular la suscripción solo se puede en desarrollo o en la vista previa.')
  await exigirAdminEscuela(s)
  const escuela = s.escuela.id
  const ahora = ctx.op.ahora().getTime()
  const accion = cuerpo.accion
  if (accion === 'nueva-version') {
    await enEscuela(db, escuela, [
      { text: `update "escuelas" set data = data || jsonb_build_object('${CLAVE_LEGAL_SIMULADA}', $2::text) where school_id = $1`, params: [escuela, `sim${Date.now().toString(36)}`] },
    ])
    return panel(db, s, ctx)
  }
  const fines: Record<string, number> = { activa: ahora + 30 * DIA, 'vence-en-3': ahora + 3 * DIA - 60_000, en_gracia: ahora - DIA, suspendida: ahora - 6 * DIA }
  if (typeof accion !== 'string' || !(accion in fines)) throw new ErrorCuenta(400, 'Acción desconocida.')
  const [f] = (await enEscuela(db, escuela, [
    {
      text: `update "suscripciones" set fin_at = $2, cancelada_at = null where school_id = $1 and id = (select id from "suscripciones" where school_id = $1 order by fin_at desc, created_at desc limit 1) returning id`,
      params: [escuela, new Date(fines[accion]!)],
    },
  ]))[0] ?? []
  if (!f) throw new ErrorCuenta(404, 'Primero contrata una suscripción de prueba.')
  return panel(db, s, ctx)
}
