/**
 * Mensaje 49 — panel de la plataforma EDUGRID (/plataforma), para los correos de EDUGRID_ADMINS_PLATAFORMA.
 *
 *   - Entrada con segundo factor (TOTP con alta por QR y 10 códigos de respaldo). Sin él no se entra, aunque el
 *     correo esté en la lista. Al pasar el código se emite un «pase» (60 min) ligado a ESA sesión; viaja en el
 *     encabezado «x-edugrid-pase». También lo exigen las llaves de Conekta de EDUGRID (Mensaje 29).
 *   - Tablero de escuelas: solo metadatos (nombre, derecho, conteo de alumnos, estatus de pago, próximo cobro,
 *     última actividad) y totales (escuelas activas, alumnos, MRR). Sin listas de personas ni exportación.
 *   - Registro de errores (api/_lib/registro.ts): filtros, búsqueda por folio y detalle técnico.
 *   - Bitácora: cada consulta del panel queda anotada (huella del administrador, acción, escuela y filtros).
 *     El diagnóstico de emergencia de una escuela exige justificación escrita y también queda anotado.
 *   - Incidentes: escuelas con varios errores 5xx en una ventana corta, arriba del tablero.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { contar, enContexto, enEscuela } from './servicio.js'
import { ErrorCuenta, huella, normalizarCorreo } from './cuentas.js'
import { diagnosticoPush, enviarPrueba, type EnviadorPush } from './push.js'
import { ROL_DE_PERFIL, NOMBRE_PERFIL, type TipoPerfil } from '../../src/data/cuentaTipos.js'
import { cifrar, descifrar, esAdminPlataforma } from './conekta.js'
import { leerMonitoreo } from './monitoreo.js'
import { productoDe, resumenDe } from './suscripcion.js'
import { esFolio, limpiar, DIAS_RETENCION_LOGS } from './registro.js'
import { codigoTotp, hashRespaldo, nuevoSecreto, nuevosRespaldos, pasoDe, uriTotp, verificarTotp } from './totp.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import { esProducto, PRODUCTO_PREDETERMINADO } from '../../src/lib/productos.js'
import {
  JUSTIFICACION_MINIMA,
  type AltaSegundoFactor,
  type CapaError,
  type DiagnosticoEmergencia,
  type EntradaBitacora,
  type EstadoSegundoFactor,
  type EstatusPago,
  type FilaTablero,
  type Incidente,
  type PaseSegundoFactor,
  type RegistroErrorPublico,
  type SeveridadError,
  type Tablero,
  type DiagnosticoPush,
  type ResultadoPrueba,
} from '../../src/lib/plataforma.js'

type Variables = Record<string, string | undefined>
const PLATAFORMA = { 'edugrid.plataforma': 'si' }
const enPlataforma = (db: Ejecutor, consultas: Consulta[]) => enContexto(db, PLATAFORMA, consultas)

const DIA = 86_400_000
const MAX_FALLOS = 5
const BLOQUEO_MS = 15 * 60_000
export const ENCABEZADO_PASE = 'x-edugrid-pase'

const fecha = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)))
const iso = (v: unknown): string | null => (v === null || v === undefined ? null : fecha(v).toISOString())
const leerJson = <T,>(v: unknown, def: T): T => (v === null || v === undefined ? def : ((typeof v === 'string' ? JSON.parse(v) : v) as T))

/** Huella del administrador: identifica sin guardar su correo (la bitácora no lleva datos personales). */
export const huellaAdmin = (correo: string) => `adm-${createHash('sha256').update(`edugrid-admin:${correo.trim().toLowerCase()}`).digest('hex').slice(0, 16)}`

const minutosPase = (v: Variables) => Math.min(Math.max(Number(v.EDUGRID_PASE_MINUTOS) || 60, 5), 480)

export interface ContextoPlataforma {
  db: Ejecutor
  sesion: SesionPublica
  /** Token de la sesión (el pase queda ligado a su huella). */
  token: string
  pase: string | null
  variables: Variables
  ahora: Date
}

/** Solo las cuentas de EDUGRID_ADMINS_PLATAFORMA (403 para cualquier otra, con o sin URL directa). */
export function exigirAdmin(s: SesionPublica, v: Variables): string {
  if (!esAdminPlataforma(s.usuario.correo, v)) throw new ErrorCuenta(403, 'Solo la administración de la plataforma EDUGRID puede ver esta sección.')
  return huellaAdmin(s.usuario.correo)
}

// ───────────────────────── Bitácora ─────────────────────────

export async function anotarBitacora(db: Ejecutor, admin: string, accion: string, ahora: Date, o: { escuela?: string | null; detalle?: string | null; justificacion?: string | null } = {}): Promise<void> {
  await enPlataforma(db, [
    {
      text: `insert into "bitacora_plataforma" (id, at, admin, accion, school_id, detalle, justificacion) values ($1, $2, $3, $4, $5, $6, $7)`,
      params: [`bit-${randomBytes(8).toString('hex')}`, ahora.toISOString(), admin, accion, o.escuela ?? null, o.detalle ? limpiar(o.detalle, 400) : null, o.justificacion ? limpiar(o.justificacion, 1000) : null],
    },
  ])
}

// ───────────────────────── Segundo factor ─────────────────────────

async function filaFactor(db: Ejecutor, admin: string): Promise<Record<string, unknown> | undefined> {
  return (await enPlataforma(db, [{ text: `select * from "plataforma_2fa" where admin = $1`, params: [admin] }]))[0]?.[0]
}

async function paseValido(ctx: ContextoPlataforma, admin: string): Promise<boolean> {
  if (!ctx.pase || !/^[A-Za-z0-9_-]{20,80}$/.test(ctx.pase)) return false
  const [f] = (await enPlataforma(ctx.db, [{ text: `select 1 as ok from "plataforma_pases" where token = $1 and admin = $2 and sesion = $3 and expira_at > $4`, params: [huella(ctx.pase), admin, huella(ctx.token), ctx.ahora] }]))[0] ?? []
  return Boolean(f)
}

/** Admin + segundo factor vigente: todo el panel (y las llaves de Conekta de EDUGRID) pasa por aquí. */
export async function exigirPanel(ctx: ContextoPlataforma): Promise<string> {
  const admin = exigirAdmin(ctx.sesion, ctx.variables)
  if (!(await paseValido(ctx, admin))) throw new ErrorCuenta(403, 'Confirma tu código de verificación (segundo factor) para entrar al panel de la plataforma.', { segundoFactor: 'requerido' })
  return admin
}

export async function estadoFactor(ctx: ContextoPlataforma): Promise<EstadoSegundoFactor> {
  const admin = exigirAdmin(ctx.sesion, ctx.variables)
  const f = await filaFactor(ctx.db, admin)
  const bloqueo = f?.bloqueado_hasta && fecha(f.bloqueado_hasta) > ctx.ahora ? iso(f.bloqueado_hasta) : null
  return { activo: f?.activo === true, respaldoRestantes: leerJson<string[]>(f?.respaldo, []).length, pase: await paseValido(ctx, admin), bloqueadoHasta: bloqueo }
}

/** Alta (o cambio de celular, con pase vigente): secreto nuevo pendiente hasta confirmar un código. */
export async function altaFactor(ctx: ContextoPlataforma): Promise<AltaSegundoFactor> {
  const admin = exigirAdmin(ctx.sesion, ctx.variables)
  const f = await filaFactor(ctx.db, admin)
  if (f?.activo === true && !(await paseValido(ctx, admin))) throw new ErrorCuenta(403, 'Para cambiar la app autenticadora, primero entra con tu código actual o con un código de respaldo.', { segundoFactor: 'requerido' })
  const secreto = nuevoSecreto()
  await enPlataforma(ctx.db, [
    {
      text: `insert into "plataforma_2fa" (admin, pendiente) values ($1, $2)
on conflict (admin) do update set pendiente = excluded.pendiente, actualizado = now()`,
      params: [admin, cifrar(secreto, ctx.variables)],
    },
  ])
  await anotarBitacora(ctx.db, admin, '2fa-alta', ctx.ahora, { detalle: f?.activo ? 'Cambio de app autenticadora' : 'Alta del segundo factor' })
  return { uri: uriTotp(secreto, ctx.sesion.usuario.correo), secreto }
}

async function emitirPase(ctx: ContextoPlataforma, admin: string): Promise<{ pase: string; expiraAt: string }> {
  const pase = randomBytes(24).toString('base64url')
  const expira = new Date(ctx.ahora.getTime() + minutosPase(ctx.variables) * 60_000)
  await enPlataforma(ctx.db, [
    { text: `delete from "plataforma_pases" where expira_at < $1`, params: [ctx.ahora] },
    { text: `insert into "plataforma_pases" (token, admin, sesion, expira_at) values ($1, $2, $3, $4)`, params: [huella(pase), admin, huella(ctx.token), expira] },
  ])
  return { pase, expiraAt: expira.toISOString() }
}

async function fallo2fa(ctx: ContextoPlataforma, admin: string, f: Record<string, unknown>): Promise<never> {
  const fallos = Number(f.fallos ?? 0) + 1
  const bloquear = fallos >= MAX_FALLOS
  await enPlataforma(ctx.db, [
    {
      text: `update "plataforma_2fa" set fallos = $2, bloqueado_hasta = $3, actualizado = now() where admin = $1`,
      params: [admin, bloquear ? 0 : fallos, bloquear ? new Date(ctx.ahora.getTime() + BLOQUEO_MS) : (f.bloqueado_hasta ?? null)],
    },
  ])
  await anotarBitacora(ctx.db, admin, '2fa-fallo', ctx.ahora, { detalle: bloquear ? `Código incorrecto ${MAX_FALLOS} veces: bloqueado 15 minutos` : `Código incorrecto (${fallos} de ${MAX_FALLOS})` })
  throw new ErrorCuenta(bloquear ? 429 : 400, bloquear ? 'Demasiados códigos incorrectos. Espera 15 minutos e intenta de nuevo.' : 'El código no es correcto o ya se usó. Revisa la hora de tu celular y usa el código más reciente.')
}

const exigirNoBloqueado = (f: Record<string, unknown> | undefined, ahora: Date) => {
  if (f?.bloqueado_hasta && fecha(f.bloqueado_hasta) > ahora) throw new ErrorCuenta(429, 'Demasiados códigos incorrectos. Espera 15 minutos e intenta de nuevo.')
}

/** Confirma el alta con el primer código: activa el factor, entrega los códigos de respaldo (una sola vez) y el pase. */
export async function activarFactor(ctx: ContextoPlataforma, codigo: unknown): Promise<PaseSegundoFactor> {
  const admin = exigirAdmin(ctx.sesion, ctx.variables)
  const f = await filaFactor(ctx.db, admin)
  if (!f?.pendiente) throw new ErrorCuenta(409, 'Primero genera el código QR para dar de alta tu app autenticadora.')
  exigirNoBloqueado(f, ctx.ahora)
  const secreto = descifrar(String(f.pendiente), ctx.variables)
  const paso = verificarTotp(secreto, String(codigo ?? '').replace(/\s/g, ''), ctx.ahora)
  if (paso === null) return fallo2fa(ctx, admin, f)
  const respaldo = nuevosRespaldos()
  await enPlataforma(ctx.db, [
    {
      text: `update "plataforma_2fa" set secreto = pendiente, pendiente = null, activo = true, respaldo = $2::jsonb, ultimo_paso = $3, fallos = 0, bloqueado_hasta = null, actualizado = now() where admin = $1`,
      params: [admin, JSON.stringify(respaldo.map(hashRespaldo)), paso],
    },
  ])
  await anotarBitacora(ctx.db, admin, '2fa-activado', ctx.ahora, { detalle: 'Segundo factor activo; 10 códigos de respaldo nuevos' })
  return { ...(await emitirPase(ctx, admin)), respaldo, respaldoRestantes: respaldo.length }
}

/** Entrada al panel: código de la app (6 dígitos) o un código de respaldo (XXXX-XXXX, se gasta). */
export async function entrarFactor(ctx: ContextoPlataforma, codigo: unknown): Promise<PaseSegundoFactor> {
  const admin = exigirAdmin(ctx.sesion, ctx.variables)
  const f = await filaFactor(ctx.db, admin)
  if (f?.activo !== true || !f.secreto) throw new ErrorCuenta(409, 'Todavía no das de alta tu app autenticadora.', { segundoFactor: 'alta' })
  exigirNoBloqueado(f, ctx.ahora)
  const texto = String(codigo ?? '').trim()
  const respaldo = leerJson<string[]>(f.respaldo, [])
  if (/^\d{3}\s?\d{3}$/.test(texto)) {
    const paso = verificarTotp(descifrar(String(f.secreto), ctx.variables), texto.replace(/\s/g, ''), ctx.ahora)
    // Un código ya usado (mismo paso o anterior) no vuelve a servir.
    if (paso === null || paso <= Number(f.ultimo_paso ?? 0)) return fallo2fa(ctx, admin, f)
    await enPlataforma(ctx.db, [{ text: `update "plataforma_2fa" set ultimo_paso = $2, fallos = 0, actualizado = now() where admin = $1`, params: [admin, paso] }])
    await anotarBitacora(ctx.db, admin, '2fa-entrada', ctx.ahora, { detalle: 'Entró con la app autenticadora' })
  } else {
    const h = hashRespaldo(texto)
    if (!texto || !respaldo.includes(h)) return fallo2fa(ctx, admin, f)
    respaldo.splice(respaldo.indexOf(h), 1)
    await enPlataforma(ctx.db, [{ text: `update "plataforma_2fa" set respaldo = $2::jsonb, fallos = 0, actualizado = now() where admin = $1`, params: [admin, JSON.stringify(respaldo)] }])
    await anotarBitacora(ctx.db, admin, '2fa-entrada', ctx.ahora, { detalle: `Entró con un código de respaldo (quedan ${respaldo.length})` })
  }
  return { ...(await emitirPase(ctx, admin)), respaldoRestantes: respaldo.length }
}

/** Cierra el pase de esta sesión (botón «Salir del panel»). */
export async function salirPanel(ctx: ContextoPlataforma): Promise<{ ok: true }> {
  const admin = exigirAdmin(ctx.sesion, ctx.variables)
  await enPlataforma(ctx.db, [{ text: `delete from "plataforma_pases" where admin = $1 and sesion = $2`, params: [admin, huella(ctx.token)] }])
  return { ok: true }
}

/** Solo pruebas automáticas: el código actual de un secreto (lo usan prueba-mensaje-49 y los e2e). */
export const codigoActual = (secreto: string, ahora: Date) => codigoTotp(secreto, pasoDe(ahora))

// ───────────────────────── Tablero ─────────────────────────

const umbralIncidentes = (v: Variables) => Math.max(Number(v.EDUGRID_INCIDENTE_UMBRAL) || 3, 1)
const ventanaIncidentesMin = (v: Variables) => Math.max(Number(v.EDUGRID_INCIDENTE_MINUTOS) || 15, 1)

/** Cobro mensual equivalente de un pago (pesos con IVA): anual / 12; el campus prorrateado, por su duración. */
function mensualDe(f: Record<string, unknown>): number {
  const total = Number(f.total) || 0
  if (f.concepto === 'campus') {
    const dias = (fecha(f.periodo_fin).getTime() - fecha(f.periodo_inicio).getTime()) / DIA
    return dias > 0 ? (total * 30.4375) / dias : 0
  }
  return f.plan === 'anual' ? total / 12 : total
}

const redondear = (n: number) => Math.round(n * 100) / 100

async function incidentes(db: Ejecutor, v: Variables, ahora: Date, nombres: Map<string, string>): Promise<Incidente[]> {
  const desde = new Date(ahora.getTime() - ventanaIncidentesMin(v) * 60_000)
  // Solo la ventana corta (pocas filas): el conteo por escuela y por capa se hace aquí.
  const [recientes] = await enPlataforma(db, [
    { text: `select folio, at, school_id, capa from "registro_errores" where estado >= 500 and at >= $1 and at <= $2 order by at`, params: [desde, ahora] },
  ])
  const grupos = new Map<string, Record<string, unknown>[]>()
  for (const r of recientes ?? []) {
    const k = r.school_id === null ? '' : String(r.school_id)
    grupos.set(k, [...(grupos.get(k) ?? []), r])
  }
  const umbral = umbralIncidentes(v)
  return [...grupos.entries()]
    .filter(([, g]) => g.length >= umbral)
    .map(([k, g]) => {
      const capas: Partial<Record<CapaError, number>> = {}
      for (const r of g) capas[r.capa as CapaError] = (capas[r.capa as CapaError] ?? 0) + 1
      const [primero, ultimo] = [g[0] ?? {}, g.at(-1) ?? {}]
      return { escuela: k || null, nombre: k ? (nombres.get(k) ?? null) : null, errores: g.length, desde: iso(primero.at) ?? '', hasta: iso(ultimo.at) ?? '', ultimoFolio: String(ultimo.folio), capas }
    })
    .sort((a, b) => b.errores - a.errores)
}

export async function tablero(ctx: ContextoPlataforma): Promise<Tablero> {
  const admin = await exigirPanel(ctx)
  const { db, ahora } = ctx
  const [escuelas, pagos, estados, metricas, errores] = await enPlataforma(db, [
    { text: `select school_id, nombre, subdominio, creada, trial_ends_at from "escuelas" order by creada` },
    { text: `select school_id, plan, total, periodo_inicio, periodo_fin, producto, concepto, modo, alumnos, licencia_folio, created_at from "suscripciones" order by periodo_fin desc, created_at desc` },
    { text: `select school_id, cancelada_at, producto, campus_baja_at, avisos, fundadora from "suscripcion_estado"` },
    { text: `select escuela, alumnos, ultima_sesion from edugrid_metricas_plataforma()` },
    { text: `select school_id, count(*)::int as n from "registro_errores" where at >= $1 and school_id is not null group by school_id`, params: [new Date(ahora.getTime() - DIA)] },
  ])
  const monitoreo = new Map((await leerMonitoreo(db)).map((m) => [m.escuela, m]))
  const porEscuela = new Map<string, Record<string, unknown>[]>()
  for (const p of pagos ?? []) porEscuela.set(String(p.school_id), [...(porEscuela.get(String(p.school_id)) ?? []), p])
  const estadoDe = new Map((estados ?? []).map((e) => [String(e.school_id), e]))
  const metricaDe = new Map((metricas ?? []).map((m) => [String(m.escuela), m]))
  const erroresDe = new Map((errores ?? []).map((e) => [String(e.school_id), Number(e.n)]))

  const filas: FilaTablero[] = (escuelas ?? []).map((e) => {
    const id = String(e.school_id)
    const suyos = porEscuela.get(id) ?? []
    const est = estadoDe.get(id)
    const m = metricaDe.get(id)
    const r = resumenDe(suyos, est, ahora)
    let estatus: EstatusPago
    let detalle: string | null = null
    let proximo: string | null = null
    if (id === 'demo') estatus = 'demo'
    else if (!r) {
      const fin = e.trial_ends_at ? fecha(e.trial_ends_at) : null
      estatus = fin && fin > ahora ? 'prueba' : 'prueba_vencida'
      proximo = fin ? fin.toISOString() : null
      detalle = estatus === 'prueba' ? 'Sin contratar todavía' : 'Terminó la prueba sin contratar'
    } else if (r.estado === 'activa') {
      estatus = r.diasRestantes <= 7 ? 'por_vencer' : 'al_corriente'
      proximo = r.canceladaAt ? null : r.finAt
      detalle = r.canceladaAt ? `Canceló: no se renueva (termina ${r.finAt.slice(0, 10)})` : r.diasRestantes <= 7 ? `Vence en ${r.diasRestantes} día${r.diasRestantes === 1 ? '' : 's'}` : null
    } else {
      estatus = 'vencido'
      proximo = r.finAt
      detalle = r.estado === 'en_gracia' ? `En gracia hasta ${r.graciaHastaAt.slice(0, 10)}` : r.estado === 'suspendida' ? 'Suspendida por falta de pago' : 'Cancelada'
    }
    const vigentes = suyos.filter((p) => fecha(p.periodo_inicio) <= ahora && ahora < fecha(p.periodo_fin))
    const mensual = redondear(vigentes.reduce((s, p) => s + mensualDe(p), 0))
    const datos = monitoreo.get(id)?.datos
    const actividad = [iso(m?.ultima_sesion), datos?.at ?? null].filter((x): x is string => Boolean(x)).sort().at(-1) ?? null
    return {
      escuela: id,
      nombre: String(e.nombre ?? id),
      subdominio: e.subdominio ? String(e.subdominio) : null,
      producto: id === 'demo' ? PRODUCTO_PREDETERMINADO : productoDe(suyos, est, ahora),
      alumnos: Number(m?.alumnos ?? 0),
      estatus,
      detalle,
      plan: r?.plan ?? null,
      proximoCobro: proximo,
      ultimaActividad: actividad,
      mensual,
      modo: vigentes.length ? (vigentes.some((p) => p.modo === 'real') ? 'real' : 'pruebas') : null,
      errores24h: erroresDe.get(id) ?? 0,
    }
  })
  const reales = filas.filter((f) => f.estatus !== 'demo')
  const activas = reales.filter((f) => f.estatus === 'al_corriente' || f.estatus === 'por_vencer' || f.estatus === 'prueba' || (f.estatus === 'vencido' && f.detalle?.startsWith('En gracia')))
  const nombres = new Map(filas.map((f) => [f.escuela, f.nombre]))
  const t: Tablero = {
    generadoAt: ahora.toISOString(),
    totales: {
      escuelasActivas: activas.length,
      escuelas: reales.length,
      alumnos: reales.reduce((s, f) => s + f.alumnos, 0),
      mrr: redondear(reales.filter((f) => f.modo === 'real').reduce((s, f) => s + f.mensual, 0)),
      mrrPruebas: redondear(reales.filter((f) => f.modo === 'pruebas').reduce((s, f) => s + f.mensual, 0)),
    },
    incidentes: await incidentes(db, ctx.variables, ahora, nombres),
    ventanaIncidentesMin: ventanaIncidentesMin(ctx.variables),
    umbralIncidentes: umbralIncidentes(ctx.variables),
    escuelas: filas,
  }
  await anotarBitacora(db, admin, 'tablero', ahora, { detalle: `Vio el tablero: ${reales.length} escuelas, ${t.incidentes.length} incidentes activos` })
  return t
}

// ───────────────────────── Registro de errores ─────────────────────────

const CAPAS_VALIDAS: CapaError[] = ['usuario', 'aplicacion', 'base_de_datos', 'proveedor']
const SEVERIDADES_VALIDAS: SeveridadError[] = ['aviso', 'error', 'critico']
const idEscuela = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,80}$/.test(v) ? v : null)
const diaValido = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

function aPublico(f: Record<string, unknown>, nombres: Map<string, string>, conTraza: boolean): RegistroErrorPublico {
  const escuela = f.school_id ? String(f.school_id) : null
  return {
    folio: String(f.folio),
    at: iso(f.at)!,
    escuela,
    nombreEscuela: escuela ? (nombres.get(escuela) ?? null) : null,
    endpoint: String(f.endpoint),
    metodo: String(f.metodo),
    estado: Number(f.estado),
    codigo: f.codigo ? String(f.codigo) : null,
    capa: f.capa as CapaError,
    severidad: f.severidad as SeveridadError,
    mensaje: String(f.mensaje),
    diagnostico: String(f.diagnostico),
    traza: conTraza && f.traza ? String(f.traza) : null,
    ms: f.ms === null || f.ms === undefined ? null : Number(f.ms),
  }
}

async function nombresEscuelas(db: Ejecutor): Promise<Map<string, string>> {
  const [f] = await enPlataforma(db, [{ text: `select school_id, nombre from "escuelas"` }])
  return new Map((f ?? []).map((x) => [String(x.school_id), String(x.nombre ?? x.school_id)]))
}

export async function listarLogs(ctx: ContextoPlataforma, q: URLSearchParams): Promise<{ registros: RegistroErrorPublico[]; limite: number; retencionDias: number }> {
  const admin = await exigirPanel(ctx)
  const where: string[] = []
  const params: unknown[] = []
  const agrega = (cond: string, v: unknown) => {
    params.push(v)
    where.push(cond.replace('?', `$${params.length}`))
  }
  const folio = (q.get('folio') ?? '').trim().toUpperCase()
  const escuela = q.get('escuela') === 'sin-escuela' ? 'sin-escuela' : idEscuela(q.get('escuela'))
  const desde = diaValido(q.get('desde'))
  const hasta = diaValido(q.get('hasta'))
  const capa = CAPAS_VALIDAS.find((c) => c === q.get('capa')) ?? null
  const severidad = SEVERIDADES_VALIDAS.find((s) => s === q.get('severidad')) ?? null
  if (folio) {
    if (!esFolio(folio)) throw new ErrorCuenta(400, 'El folio tiene la forma E-AAMMDD-XXXXXX.')
    agrega('folio = ?', folio)
  }
  if (escuela === 'sin-escuela') where.push('school_id is null')
  else if (escuela) agrega('school_id = ?', escuela)
  // Fechas de México (UTC−6): el día completo de la persona que consulta.
  if (desde) agrega(`at >= (?::date)::timestamp at time zone 'America/Mexico_City'`, desde)
  if (hasta) agrega(`at < ((?::date) + 1)::timestamp at time zone 'America/Mexico_City'`, hasta)
  if (capa) agrega('capa = ?', capa)
  if (severidad) agrega('severidad = ?', severidad)
  const limite = 200
  const [filas] = await enPlataforma(ctx.db, [
    { text: `select * from "registro_errores" ${where.length ? `where ${where.join(' and ')}` : ''} order by at desc limit ${limite}`, params },
  ])
  const nombres = await nombresEscuelas(ctx.db)
  const filtros = [folio && `folio=${folio}`, escuela && `escuela=${escuela}`, desde && `desde=${desde}`, hasta && `hasta=${hasta}`, capa && `capa=${capa}`, severidad && `severidad=${severidad}`].filter(Boolean).join(', ')
  await anotarBitacora(ctx.db, admin, folio ? 'logs-folio' : 'logs', ctx.ahora, { escuela: escuela && escuela !== 'sin-escuela' ? escuela : null, detalle: `Consultó el registro de errores (${filtros || 'sin filtros'}): ${filas?.length ?? 0} resultados` })
  return { registros: (filas ?? []).map((f) => aPublico(f, nombres, false)), limite, retencionDias: DIAS_RETENCION_LOGS }
}

export async function detalleLog(ctx: ContextoPlataforma, folioCrudo: string | null): Promise<RegistroErrorPublico> {
  const admin = await exigirPanel(ctx)
  const folio = (folioCrudo ?? '').trim().toUpperCase()
  if (!esFolio(folio)) throw new ErrorCuenta(400, 'El folio tiene la forma E-AAMMDD-XXXXXX.')
  const [filas] = await enPlataforma(ctx.db, [{ text: `select * from "registro_errores" where folio = $1`, params: [folio] }])
  const f = filas?.[0]
  if (!f) throw new ErrorCuenta(404, 'No hay ningún error con ese folio (o ya pasó de 90 días).')
  await anotarBitacora(ctx.db, admin, 'log-detalle', ctx.ahora, { escuela: f.school_id ? String(f.school_id) : null, detalle: `Abrió el detalle técnico del folio ${folio}` })
  return aPublico(f, await nombresEscuelas(ctx.db), true)
}

// ───────────────────────── Bitácora del panel ─────────────────────────

export async function leerBitacora(ctx: ContextoPlataforma): Promise<{ entradas: EntradaBitacora[] }> {
  const admin = await exigirPanel(ctx)
  const [filas] = await enPlataforma(ctx.db, [{ text: `select * from "bitacora_plataforma" order by at desc limit 300` }])
  // La huella se muestra como el correo si ese administrador sigue en la lista (solo lo ve otro administrador).
  const correos = new Map(
    (ctx.variables.EDUGRID_ADMINS_PLATAFORMA ?? '')
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean)
      .map((c) => [huellaAdmin(c), c]),
  )
  await anotarBitacora(ctx.db, admin, 'bitacora', ctx.ahora, { detalle: 'Consultó la bitácora del panel' })
  return {
    entradas: (filas ?? []).map((f) => ({
      id: String(f.id),
      at: iso(f.at)!,
      admin: correos.get(String(f.admin)) ?? String(f.admin),
      accion: String(f.accion),
      escuela: f.school_id ? String(f.school_id) : null,
      detalle: f.detalle ? String(f.detalle) : null,
      justificacion: f.justificacion ? String(f.justificacion) : null,
    })),
  }
}

// ───────────────────────── Acceso de emergencia ─────────────────────────

/**
 * Diagnóstico técnico de UNA escuela, más allá de metadatos y logs: conteo de registros por tabla, sesiones
 * abiertas, estado de Conekta y de respaldos, última medición de /api/datos y sus últimos folios. Sigue sin
 * datos personales, pero es estado interno de la escuela: exige justificación escrita y queda en la bitácora.
 */
export async function emergencia(ctx: ContextoPlataforma, cuerpo: Record<string, unknown>): Promise<DiagnosticoEmergencia> {
  const admin = await exigirPanel(ctx)
  const escuela = idEscuela(cuerpo.escuela)
  const justificacion = typeof cuerpo.justificacion === 'string' ? cuerpo.justificacion.trim() : ''
  if (!escuela) throw new ErrorCuenta(400, 'Elige la escuela.')
  if (justificacion.length < JUSTIFICACION_MINIMA)
    throw new ErrorCuenta(400, `Escribe la justificación del acceso de emergencia (al menos ${JUSTIFICACION_MINIMA} caracteres): qué reportó la escuela y qué vas a revisar.`)
  const [esc] = (await enPlataforma(ctx.db, [{ text: `select nombre from "escuelas" where school_id = $1`, params: [escuela] }]))[0] ?? []
  if (!esc) throw new ErrorCuenta(404, 'No existe esa escuela.')
  // Primero la bitácora: si no se puede anotar, no se abre nada.
  await anotarBitacora(ctx.db, admin, 'emergencia', ctx.ahora, { escuela, detalle: 'Abrió el diagnóstico técnico de emergencia', justificacion })
  const registros = await contar(ctx.db, escuela)
  const [sesiones, conekta, respaldo, susFilas, susEstado] = await enEscuela(ctx.db, escuela, [
    { text: `select count(*)::int as n from "sesiones" where school_id = $1 and cerrada_at is null and expira_at > $2`, params: [escuela, ctx.ahora] },
    { text: `select data->>'estado' as estado, data->>'modo' as modo from "conekta_escuela" where school_id = $1`, params: [escuela] },
    { text: `select data->>'destino' as destino from "respaldo_config" where school_id = $1`, params: [escuela] },
    { text: `select plan, periodo_inicio, periodo_fin, producto, concepto from "suscripciones" where school_id = $1 order by periodo_fin desc, created_at desc limit 4`, params: [escuela] },
    { text: `select producto, cancelada_at from "suscripcion_estado" where school_id = $1`, params: [escuela] },
  ])
  const m = (await leerMonitoreo(ctx.db)).find((x) => x.escuela === escuela)
  const [folios] = await enPlataforma(ctx.db, [{ text: `select folio, at, estado, capa, diagnostico from "registro_errores" where school_id = $1 order by at desc limit 20`, params: [escuela] }])
  const c = conekta?.[0]
  const producto = productoDe(susFilas ?? [], susEstado?.[0], ctx.ahora)
  return {
    escuela,
    nombre: String(esc.nombre ?? escuela),
    abiertoAt: ctx.ahora.toISOString(),
    registros,
    producto: esProducto(producto) ? producto : PRODUCTO_PREDETERMINADO,
    sesionesActivas: Number(sesiones?.[0]?.n ?? 0),
    conekta: c ? `${c.estado ?? 'sin estado'} (${c.modo ?? 'sin modo'})` : 'Sin cuenta Conekta propia (modo demo)',
    respaldo: { destino: respaldo?.[0]?.destino ? String(respaldo[0].destino) : null, ultimo: m?.respaldo?.at ?? null, estado: m?.respaldo?.estado ?? null },
    datos: m?.datos ?? null,
    ultimosFolios: (folios ?? []).map((f) => ({ folio: String(f.folio), at: iso(f.at)!, estado: Number(f.estado), capa: f.capa as CapaError, diagnostico: String(f.diagnostico) })),
  }
}

/** Llaves de Conekta de EDUGRID (Mensaje 29): ahora también con segundo factor y en la bitácora. */
export async function exigirPanelConekta(ctx: ContextoPlataforma, accion: string): Promise<void> {
  const admin = await exigirPanel(ctx)
  const que: Record<string, string> = { 'plataforma-conekta': 'consultó el estado', 'plataforma-conekta-guardar': 'guardó llaves nuevas', 'plataforma-conekta-probar': 'probó la conexión', 'plataforma-conekta-borrar': 'borró las llaves guardadas' }
  await anotarBitacora(ctx.db, admin, accion === 'plataforma-conekta' ? 'conekta-ver' : 'conekta-cambiar', ctx.ahora, { detalle: `Cuenta Conekta de EDUGRID: ${que[accion] ?? accion}` })
}

// ───────────────────────── Mensaje 69: notificaciones push ─────────────────────────

/** Diagnóstico de las llaves VAPID para el panel (nunca ningún valor). Con un servicio simulado (pruebas), activo. */
export async function diagnosticoPushPanel(ctx: ContextoPlataforma, simulado: EnviadorPush | undefined): Promise<DiagnosticoPush & { servicio: string | null }> {
  await exigirPanel(ctx)
  const d = diagnosticoPush(ctx.variables)
  if (simulado) return { configurado: true, estado: 'activo', faltan: [], invalidas: [], pasos: [], servicio: simulado.nombre }
  return { ...d, servicio: d.configurado ? 'web-push' : null }
}

/**
 * Envío de prueba a una persona elegida: la escuela (del tablero) y el correo de su cuenta. Llega a todos los
 * dispositivos donde esa cuenta activó las notificaciones, con cualquiera de sus perfiles (o solo el elegido).
 * La bitácora guarda la escuela, el perfil y los totales: nunca el correo, el nombre ni el endpoint.
 */
export async function pruebaPush(ctx: ContextoPlataforma, cuerpo: Record<string, unknown>, enviador: EnviadorPush | null): Promise<ResultadoPrueba> {
  const admin = await exigirPanel(ctx)
  const escuela = idEscuela(cuerpo.escuela)
  const correo = normalizarCorreo(cuerpo.correo)
  const tipo = typeof cuerpo.perfil === 'string' && cuerpo.perfil in ROL_DE_PERFIL ? (cuerpo.perfil as TipoPerfil) : null
  if (!escuela) throw new ErrorCuenta(400, 'Elige la escuela.')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo) || correo.length > 200) throw new ErrorCuenta(400, 'Escribe el correo con el que esa persona entra a EDUGRID.')
  const [esc] = (await enPlataforma(ctx.db, [{ text: `select nombre from "escuelas" where school_id = $1`, params: [escuela] }]))[0] ?? []
  if (!esc) throw new ErrorCuenta(404, 'No existe esa escuela.')
  const nombre = String(esc.nombre ?? escuela)
  const que = tipo ? `perfil ${NOMBRE_PERFIL[tipo]}` : 'todos sus perfiles'
  if (!enviador) {
    const d = diagnosticoPush(ctx.variables)
    await anotarBitacora(ctx.db, admin, 'push-prueba', ctx.ahora, { escuela, detalle: `Envío de prueba push (${que}): no se mandó, el push está apagado (${d.faltan.length ? `faltan ${d.faltan.join(', ')}` : `revisa ${d.invalidas.map((i) => i.variable).join(', ')}`})` })
    return { escuela, nombre, apagado: true, perfiles: 0, dispositivos: [], entregados: 0, vencidas: 0, fallidos: 0 }
  }
  const [perfiles] = await enEscuela(ctx.db, escuela, [
    {
      text: `select p.tipo, coalesce(p.personal_id, p.docente_id, p.tutor_id, p.alumno_id) as referencia from "perfiles" p
join "usuarios" u on u.school_id = p.school_id and u.id = p.usuario_id
where p.school_id = $1 and u.correo = $2 ${tipo ? 'and p.tipo = $3' : ''}`,
      params: tipo ? [escuela, correo, tipo] : [escuela, correo],
    },
  ])
  const usuarios = (perfiles ?? []).map((f) => `${ROL_DE_PERFIL[f.tipo as TipoPerfil]}:${String(f.referencia)}`)
  if (!usuarios.length) {
    await anotarBitacora(ctx.db, admin, 'push-prueba', ctx.ahora, { escuela, detalle: `Envío de prueba push (${que}): no hay ninguna cuenta con ese correo en la escuela` })
    throw new ErrorCuenta(404, tipo ? `En ${nombre} no hay ninguna cuenta con ese correo y el perfil ${NOMBRE_PERFIL[tipo]}.` : `En ${nombre} no hay ninguna cuenta con ese correo.`)
  }
  const r = await enviarPrueba(ctx.db, escuela, usuarios, enviador, ctx.ahora)
  const tipos = [...new Set(usuarios.map((u) => u.split(':')[0]))].join(', ')
  await anotarBitacora(ctx.db, admin, 'push-prueba', ctx.ahora, {
    escuela,
    detalle: r.dispositivos.length
      ? `Envío de prueba push (${que}; perfiles: ${tipos}): ${r.dispositivos.length} dispositivos, ${r.entregados} entregados, ${r.vencidas} vencidas (borradas), ${r.fallidos} con error`
      : `Envío de prueba push (${que}; perfiles: ${tipos}): la cuenta no tiene ningún dispositivo con notificaciones activas`,
  })
  return { escuela, nombre, apagado: false, ...r }
}
