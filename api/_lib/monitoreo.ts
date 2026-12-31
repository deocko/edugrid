/**
 * Monitoreo por escuela (Mensaje 30): último respaldo automático (con su copia externa) y el tiempo
 * y tamaño de /api/datos. Vive en «monitoreo_escuelas» (migración 12), sin datos personales.
 *
 * Escribir: siempre con la escuela fijada (RLS normal). Leer todas: con «edugrid.monitoreo», que
 * solo abre esta tabla y solo para leer.
 */
import type { Ejecutor } from './db.js'
import { enContexto, enEscuela } from './servicio.js'
import type { AdaptadorCorreo } from './correo.js'
import type { CopiaExternaRegistro, EstadoRespaldo } from '../../src/lib/respaldo.js'

export interface MonitoreoRespaldo {
  at: string
  /** «fallo»: el respaldo no se generó (error); los demás son los estados del historial. */
  estado: EstadoRespaldo | 'fallo'
  motivo?: string
  externa?: CopiaExternaRegistro
  /** Mensaje 66: última vez que la copia externa salió bien (se conserva aunque los siguientes fallen). */
  externaOkAt?: string
}

export interface MonitoreoDatos {
  at: string
  ms: number
  bytes: number
}

export interface FilaMonitoreo {
  escuela: string
  respaldo: MonitoreoRespaldo | null
  datos: MonitoreoDatos | null
}

const leerJson = <T,>(v: unknown): T | null => (v === null || v === undefined ? null : ((typeof v === 'string' ? JSON.parse(v) : v) as T))

export async function anotarRespaldo(db: Ejecutor, escuela: string, r: MonitoreoRespaldo): Promise<void> {
  await enEscuela(db, escuela, [
    {
      text: `insert into "monitoreo_escuelas" (school_id, respaldo) values ($1, $2::jsonb)
on conflict (school_id) do update set respaldo = excluded.respaldo || case
  when excluded.respaldo ? 'externaOkAt' or "monitoreo_escuelas".respaldo->'externaOkAt' is null then '{}'::jsonb
  else jsonb_build_object('externaOkAt', "monitoreo_escuelas".respaldo->'externaOkAt') end, actualizado = now()`,
      params: [escuela, JSON.stringify(r)],
    },
  ])
}

/** Última vez que se guardó la medición de cada escuela (en esta instancia del servidor). */
const ultimaMedicion = new Map<string, number>()
/** Una medición por escuela cada 5 minutos: medir no debe costar una escritura por cada visita. */
export const CADA_MEDICION_MS = 5 * 60_000

export async function anotarDatos(db: Ejecutor, escuela: string, d: MonitoreoDatos): Promise<void> {
  const t = Date.parse(d.at)
  const antes = ultimaMedicion.get(escuela) ?? 0
  if (t - antes < CADA_MEDICION_MS) return
  ultimaMedicion.set(escuela, t)
  await enEscuela(db, escuela, [
    {
      text: `insert into "monitoreo_escuelas" (school_id, datos) values ($1, $2::jsonb)
on conflict (school_id) do update set datos = excluded.datos, actualizado = now()`,
      params: [escuela, JSON.stringify(d)],
    },
  ]).catch((e: unknown) => console.warn('[edugrid-monitoreo] no se guardó la medición de /api/datos', escuela, e instanceof Error ? e.message : e))
}

/** Solo pruebas. */
export const olvidarMediciones = () => ultimaMedicion.clear()

export async function leerMonitoreo(db: Ejecutor): Promise<FilaMonitoreo[]> {
  const [filas] = await enContexto(db, { 'edugrid.monitoreo': 'si' }, [{ text: 'select school_id, respaldo, datos from "monitoreo_escuelas" order by school_id' }])
  return (filas ?? []).map((f) => ({ escuela: String(f.school_id), respaldo: leerJson<MonitoreoRespaldo>(f.respaldo), datos: leerJson<MonitoreoDatos>(f.datos) }))
}

/** Escuelas con respaldo automático programado que no corrió en su horario (más de 26 horas tarde). */
export async function respaldosAtrasados(db: Ejecutor, ahora: Date): Promise<{ escuela: string; proximo: string }[]> {
  const [filas] = await enContexto(db, { 'edugrid.cron': 'si' }, [
    { text: `select school_id, proximo from "respaldo_config" where proximo is not null and proximo < $1 order by proximo`, params: [new Date(ahora.getTime() - 26 * 3_600_000)] },
  ])
  return (filas ?? []).map((f) => ({ escuela: String(f.school_id), proximo: new Date(String(f.proximo)).toISOString() }))
}

// ───────────── Mensaje 76: estado del respaldo automático según la programación de cada escuela ─────────────

/** Cuántas escuelas tienen el respaldo automático encendido y cuándo toca el siguiente (el más cercano). */
export interface ProgramacionRespaldos {
  programadas: number
  proximo: string | null
}

export async function programacionRespaldos(db: Ejecutor): Promise<ProgramacionRespaldos> {
  const [filas] = await enContexto(db, { 'edugrid.cron': 'si' }, [
    { text: `select count(*)::int as n, min(proximo) as proximo from "respaldo_config" where proximo is not null` },
  ])
  const f = filas?.[0]
  return { programadas: Number(f?.n ?? 0), proximo: f?.proximo ? new Date(String(f.proximo)).toISOString() : null }
}

/**
 * - fallo: el último respaldo automático de alguna escuela no se generó.
 * - vencido: alguna escuela programada lleva más de 26 horas pasada su hora sin respaldarse (el cron no corrió o no la alcanzó).
 * - sin-programar: ninguna escuela tiene el respaldo automático encendido (no hay nada que esperar).
 * - sin-registro: hay programación, pero todavía no corre el primero.
 * - al-dia: lo demás. La antigüedad del último respaldo por sí sola NO es falla: una escuela con respaldo semanal
 *   pasa días sin respaldo y está bien. Lo que cuenta es si alguna se pasó de SU horario (vencido).
 */
export type EstadoRespaldoAutomatico = 'al-dia' | 'fallo' | 'vencido' | 'sin-programar' | 'sin-registro'

export interface ResumenRespaldos extends ProgramacionRespaldos {
  estado: EstadoRespaldoAutomatico
  /** Texto para personas, sin escuelas, motivos ni datos personales (va a /api/salud sin token y a la bitácora). */
  texto: string
  ultimo: string | null
  horasDesdeUltimo: number | null
  fallidos: number
  vencidos: number
  /** El horario más atrasado entre las escuelas vencidas. */
  vencidoDesde: string | null
}

export const fechaMx = (iso: string) =>
  `${new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short' })} (hora del centro)`
export const hace = (horas: number | null) => (horas === null ? '' : horas < 1 ? 'hace menos de una hora' : horas < 48 ? `hace ${horas} h` : `hace ${Math.floor(horas / 24)} días`)
const escuelas = (n: number) => (n === 1 ? '1 escuela' : `${n} escuelas`)

export function resumenRespaldos(filas: FilaMonitoreo[], atrasados: { escuela: string; proximo: string }[], programacion: ProgramacionRespaldos, ahora: Date): ResumenRespaldos {
  const ultimo = filas.flatMap((f) => (f.respaldo ? [f.respaldo.at] : [])).sort().at(-1) ?? null
  const horasDesdeUltimo = horasDesde(ultimo, ahora)
  const fallidos = filas.filter((f) => f.respaldo?.estado === 'fallo').length
  const vencidoDesde = atrasados.map((a) => a.proximo).sort()[0] ?? null
  const base = { ...programacion, ultimo, horasDesdeUltimo, fallidos, vencidos: atrasados.length, vencidoDesde }
  const proximo = programacion.proximo ? ` El próximo toca el ${fechaMx(programacion.proximo)}.` : ''
  if (fallidos)
    return { ...base, estado: 'fallo', texto: `Falló el último respaldo automático de ${escuelas(fallidos)}.${proximo}` }
  if (atrasados.length)
    return { ...base, estado: 'vencido', texto: `Vencido: ${escuelas(atrasados.length)} no se ${atrasados.length === 1 ? 'respaldó' : 'respaldaron'} en su horario; el más atrasado tocaba el ${fechaMx(vencidoDesde!)}.` }
  if (!programacion.programadas)
    return { ...base, estado: 'sin-programar', texto: 'Ninguna escuela tiene el respaldo automático encendido.' }
  if (!ultimo)
    return { ...base, estado: 'sin-registro', texto: `Programado en ${escuelas(programacion.programadas)}; todavía no hay ningún respaldo automático registrado.${proximo}` }
  return { ...base, estado: 'al-dia', texto: `Al día: el último respaldo automático fue ${hace(horasDesdeUltimo)}.${proximo}` }
}

export const NOMBRE_ESTADO_RESPALDO: Record<EstadoRespaldoAutomatico, string> = {
  'al-dia': 'Al día',
  fallo: 'Falló',
  vencido: 'Vencido',
  'sin-programar': 'Sin programar',
  'sin-registro': 'Sin registro aún',
}

/**
 * Mensaje 76: la bitácora de la plataforma recibe cada CAMBIO de estado del respaldo automático
 * («respaldo-automatico-<estado>», admin «sistema:respaldos»). La primera vez solo si no está al día.
 * La escriben el cron y /api/salud: así, aunque el cron deje de correr, el vencimiento queda anotado
 * en cuanto alguien (o el monitor externo) consulta la salud. Nunca rompe a quien llama.
 */
export async function anotarEstadoRespaldos(db: Ejecutor, r: ResumenRespaldos, anotar: (accion: string, detalle: string) => Promise<void>): Promise<boolean> {
  const accion = `respaldo-automatico-${r.estado}`
  try {
    const [filas] = await enContexto(db, { 'edugrid.plataforma': 'si' }, [
      { text: `select accion from "bitacora_plataforma" where accion like 'respaldo-automatico-%' order by at desc limit 1` },
    ])
    const previa = filas?.[0]?.accion ? String(filas[0].accion) : undefined
    if (previa === accion || (previa === undefined && (r.estado === 'al-dia' || r.estado === 'sin-programar'))) return false
    await anotar(accion, `[${NOMBRE_ESTADO_RESPALDO[r.estado]}] ${r.texto}`)
    return true
  } catch (err) {
    console.error('[edugrid-alerta] no se anotó el estado del respaldo automático en la bitácora:', err instanceof Error ? err.message : err)
    return false
  }
}

export interface Alerta {
  nivel: 'critica' | 'aviso'
  escuela?: string
  texto: string
  /** Mensaje 66: alertas de la copia fuera de Neon (van también a la bitácora de la plataforma). */
  tipo?: 'copia-externa'
}

/** Mensaje 66: horas sin una copia externa buena a partir de las cuales hay alerta crítica. */
export const HORAS_SIN_COPIA_EXTERNA = 48

/** Horas completas entre una fecha ISO y ahora (null si no hay fecha). */
export const horasDesde = (iso: string | null | undefined, ahora: Date): number | null =>
  iso ? Math.max(0, Math.floor((ahora.getTime() - Date.parse(iso)) / 3_600_000)) : null

/**
 * Lo que debe ver Diego. «critica» hace fallar el monitor externo; «aviso» solo se muestra.
 * Mensaje 66: con `externa` (destino configurado), cada escuela cuya última copia externa buena tiene
 * más de 48 horas también es crítica.
 */
export function alertasDe(
  filas: FilaMonitoreo[],
  atrasados: { escuela: string; proximo: string }[],
  lentoMs: number,
  externa?: { ahora: Date; configurada: boolean },
): Alerta[] {
  const a: Alerta[] = []
  for (const f of filas) {
    const r = f.respaldo
    if (r?.estado === 'fallo') a.push({ nivel: 'critica', escuela: f.escuela, texto: `El respaldo automático falló: ${r.motivo ?? 'sin motivo'}` })
    else if (r?.estado === 'en-edugrid') a.push({ nivel: 'aviso', escuela: f.escuela, texto: `El destino de la escuela falló y el respaldo quedó en EDUGRID: ${r.motivo ?? ''}`.trim() })
    if (r?.externa?.estado === 'fallo') a.push({ nivel: 'critica', escuela: f.escuela, texto: `La copia fuera de Neon falló: ${r.externa.motivo ?? 'sin motivo'}`, tipo: 'copia-externa' })
    const horas = horasDesde(r?.externaOkAt, externa?.ahora ?? new Date())
    // Solo si después de la última copia buena hubo respaldos sin copia buena (si la escuela dejó de
    // respaldar, eso ya lo avisa «no corrió en su horario»).
    if (externa?.configurada && horas !== null && horas > HORAS_SIN_COPIA_EXTERNA && r!.at !== r!.externaOkAt)
      a.push({ nivel: 'critica', escuela: f.escuela, texto: `La copia fuera de Neon lleva ${horas} horas sin éxito (la última buena fue el ${r!.externaOkAt!.slice(0, 16).replace('T', ' ')} UTC)`, tipo: 'copia-externa' })
    if (f.datos && f.datos.ms > lentoMs) a.push({ nivel: 'aviso', escuela: f.escuela, texto: `/api/datos tardó ${f.datos.ms} ms (${Math.round(f.datos.bytes / 1024)} KB)` })
  }
  for (const t of atrasados) a.push({ nivel: 'critica', escuela: t.escuela, texto: `El respaldo automático no corrió en su horario (tocaba el ${t.proximo.slice(0, 16).replace('T', ' ')} UTC)` })
  return a
}

/** Correos de quien recibe las alertas: EDUGRID_CORREO_ALERTAS o, si falta, EDUGRID_ADMINS_PLATAFORMA. */
export function destinatariosAlertas(v: Record<string, string | undefined>): string[] {
  const lista = (v.EDUGRID_CORREO_ALERTAS ?? '').trim() || (v.EDUGRID_ADMINS_PLATAFORMA ?? '').trim()
  return lista.split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s))
}

/**
 * Avisa al administrador de EDUGRID por correo (Resend). Si no hay a quién o el correo es demo, lo
 * deja en el log con [edugrid-alerta]; en cualquier caso /api/salud lo muestra. Nunca en silencio.
 */
export async function avisarFallos(correo: AdaptadorCorreo, para: string[], alertas: Alerta[], ahora: Date): Promise<'correo' | 'log' | 'nada'> {
  if (!alertas.length) return 'nada'
  const lineas = alertas.map((x) => `• ${x.escuela ? `[${x.escuela}] ` : ''}${x.texto}`)
  for (const l of lineas) console.error(`[edugrid-alerta] ${l}`)
  if (!para.length || correo.demo) return 'log'
  const asunto = `EDUGRID: ${alertas.length} ${alertas.length === 1 ? 'alerta' : 'alertas'} de respaldo (${ahora.toISOString().slice(0, 10)})`
  const texto = ['Revisión automática de respaldos de EDUGRID.', '', ...lineas, '', 'Detalle en /api/salud (con el token de monitoreo).'].join('\n')
  const html = `<p>Revisión automática de respaldos de EDUGRID.</p><ul>${alertas.map((x) => `<li>${x.escuela ? `<b>${x.escuela}</b>: ` : ''}${x.texto.replace(/[<>&]/g, '')}</li>`).join('')}</ul><p>Detalle en /api/salud (con el token de monitoreo).</p>`
  const r = await correo.enviar(para.map((p) => ({ para: p, asunto, texto, html })))
  return r.some((x) => x.enviado) ? 'correo' : 'log'
}
