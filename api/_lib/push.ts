/**
 * Notificaciones push (Mensaje 28). El push es el ESPEJO de una notificación que ya existe dentro de
 * la app: nunca crea filas en «notifications», solo manda su título, cuerpo y liga al celular.
 *
 *   - Suscripciones en «push_subscriptions»: una por dispositivo (celular, tablet, computadora).
 *     RLS por escuela Y por persona: la transacción fija `edugrid.escuela` y `edugrid.usuario`
 *     y solo ve las suscripciones de esa persona.
 *   - Llaves VAPID en las variables del hosting (VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
 *     VAPID_SUBJECT). Si falta alguna, el push queda apagado y todo lo demás sigue igual.
 */
import { randomBytes } from 'node:crypto'
import webpush from 'web-push'
import type { Ejecutor } from './db.js'
import { enContexto } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import type { AppNotification, Role } from '../../src/data/types'

export interface SuscripcionPush {
  endpoint: string
  p256dh: string
  auth: string
}

/** Quien manda los push al servicio del navegador (FCM, Mozilla, Apple, Windows). */
export interface EnviadorPush {
  nombre: string
  /** Hosts extra que se aceptan como endpoint (solo pruebas). */
  hostsExtra?: RegExp[]
  /** Devuelve el código HTTP del servicio push (201 = entregado; 404/410 = suscripción muerta). */
  enviar(s: SuscripcionPush, payload: string): Promise<number>
}

/** Servicios push de los navegadores. Solo a estos hosts se manda: nunca a una dirección cualquiera. */
const SERVICIOS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
]

/** Enviador real con web-push, o null si faltan llaves (push apagado). */
export function pushDe(v: Record<string, string | undefined>): EnviadorPush | null {
  const publica = (v.VAPID_PUBLIC_KEY ?? v.VITE_VAPID_PUBLIC_KEY ?? '').trim()
  const privada = (v.VAPID_PRIVATE_KEY ?? '').trim()
  const sujeto = (v.VAPID_SUBJECT ?? '').trim()
  if (!publica || !privada || !sujeto) return null
  const vapidDetails = { subject: sujeto, publicKey: publica, privateKey: privada }
  return {
    nombre: 'web-push',
    enviar: async (s, payload) => {
      try {
        const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails, TTL: 60 * 60 * 24, urgency: 'high', timeout: 10_000 })
        return r.statusCode
      } catch (e) {
        if (e instanceof webpush.WebPushError) return e.statusCode
        console.error('[edugrid-push]', e instanceof Error ? e.message : e)
        return 0
      }
    },
  }
}

/** ¿La configuración VAPID está completa? (para /api/salud, sin decir ningún valor). */
export const pushActivo = (v: Record<string, string | undefined>) => pushDe(v) !== null

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function endpointValido(endpoint: unknown, enviador: EnviadorPush): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
  return [...SERVICIOS, ...(enviador.hostsExtra ?? [])].some((r) => r.test(url.hostname))
}

/** Contexto de la transacción: la escuela y la persona (y, al suscribir, el dispositivo). */
const ajustes = (escuela: string, usuario: string, endpoint?: string): Record<string, string> => ({
  'edugrid.escuela': escuela,
  'edugrid.usuario': usuario,
  ...(endpoint ? { 'edugrid.endpoint': endpoint } : {}),
})

/** Guarda (o actualiza) la suscripción de ESTE dispositivo para la persona en sesión. */
export async function suscribir(db: Ejecutor, escuela: string, usuario: string, cuerpo: Record<string, unknown>, enviador: EnviadorPush): Promise<{ ok: true; id: string }> {
  const llaves = (typeof cuerpo.keys === 'object' && cuerpo.keys !== null ? cuerpo.keys : {}) as Record<string, unknown>
  const endpoint = cuerpo.endpoint
  const p256dh = texto(llaves.p256dh, 200)
  const auth = texto(llaves.auth, 100)
  if (!endpointValido(endpoint, enviador)) throw new ErrorCuenta(400, 'La dirección de notificaciones de este navegador no es válida.')
  if (!BASE64URL.test(p256dh) || p256dh.length < 40 || !BASE64URL.test(auth) || auth.length < 8) throw new ErrorCuenta(400, 'Faltan las llaves de la suscripción.')
  const dispositivo = texto(cuerpo.dispositivo, 120)
  const id = `ps-${randomBytes(6).toString('hex')}`
  const [, filas] = await enContexto(db, ajustes(escuela, usuario, endpoint), [
    // Si este mismo dispositivo estaba suscrito con otra persona de la escuela (celular compartido),
    // deja de avisarle a ella: quien tiene el endpoint es quien tiene el dispositivo.
    { text: `delete from "push_subscriptions" where school_id = $1 and endpoint = $2 and user_key <> $3`, params: [escuela, endpoint, usuario] },
    {
      text: `insert into "push_subscriptions" (school_id, id, user_key, endpoint, p256dh, auth, dispositivo)
values ($1, $2, $3, $4, $5, $6, $7)
on conflict (school_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, dispositivo = excluded.dispositivo, updated_at = now()
returning id`,
      params: [escuela, id, usuario, endpoint, p256dh, auth, dispositivo],
    },
  ])
  return { ok: true, id: String(filas?.[0]?.id ?? id) }
}

/** Borra la suscripción de ese dispositivo (solo si es de la persona en sesión). */
export async function cancelar(db: Ejecutor, escuela: string, usuario: string, endpoint: unknown): Promise<{ ok: true; borradas: number }> {
  if (typeof endpoint !== 'string' || !endpoint || endpoint.length > 1000) throw new ErrorCuenta(400, 'Falta la dirección de notificaciones del dispositivo.')
  const [filas] = await enContexto(db, ajustes(escuela, usuario), [
    { text: `delete from "push_subscriptions" where school_id = $1 and user_key = $2 and endpoint = $3 returning id`, params: [escuela, usuario, endpoint] },
  ])
  return { ok: true, borradas: filas?.length ?? 0 }
}

/** ¿Este dispositivo está suscrito para la persona en sesión? (para el interruptor) */
export async function estado(db: Ejecutor, escuela: string, usuario: string, endpoint: unknown): Promise<{ suscrito: boolean; dispositivos: number }> {
  const [filas] = await enContexto(db, ajustes(escuela, usuario), [
    { text: `select endpoint from "push_subscriptions" where school_id = $1 and user_key = $2`, params: [escuela, usuario] },
  ])
  const lista = filas ?? []
  return { suscrito: typeof endpoint === 'string' && lista.some((f) => f.endpoint === endpoint), dispositivos: lista.length }
}

/** Qué perfiles crean cada tipo de notificación hoy (los mismos lugares de la app). */
const QUIEN_CREA: Record<AppNotification['kind'], Role[]> = {
  entrada: ['admin', 'docente'],
  salida: ['admin', 'docente'],
  aviso: ['admin', 'docente'],
  estatus: ['admin', 'docente'],
  chat: ['admin', 'docente', 'familia', 'alumno'],
}

const MAX_POR_PETICION = 200
/** Ventana para mandar el push de una notificación recién creada (hora del servidor). */
const VENTANA_MIN = 15

export interface ResultadoEnvio {
  ok: true
  apagado: boolean
  notificaciones: number
  enviados: number
  fallidos: number
  borradas: number
}

/**
 * Manda el push de notificaciones que YA están guardadas en la escuela. Del navegador solo se toma
 * el id: título, cuerpo, liga y destinatario salen de la fila guardada (y deben coincidir con lo que
 * mandó la app). Cada notificación se manda una sola vez (queda marcada con «pushAt»).
 */
export async function enviar(db: Ejecutor, escuela: string, rol: Role, cuerpo: Record<string, unknown>, enviador: EnviadorPush | null, ahora: Date): Promise<ResultadoEnvio> {
  const lista = cuerpo.notificaciones
  if (!Array.isArray(lista) || lista.length === 0 || lista.length > MAX_POR_PETICION) throw new ErrorCuenta(400, `Manda de 1 a ${MAX_POR_PETICION} notificaciones.`)
  const pedidas = new Map<string, Record<string, unknown>>()
  for (const n of lista) {
    if (typeof n !== 'object' || n === null || typeof (n as { id?: unknown }).id !== 'string') throw new ErrorCuenta(400, 'Cada notificación necesita su «id».')
    pedidas.set((n as { id: string }).id.slice(0, 80), n as Record<string, unknown>)
  }
  const vacio: ResultadoEnvio = { ok: true, apagado: !enviador, notificaciones: 0, enviados: 0, fallidos: 0, borradas: 0 }
  if (!enviador) return vacio
  // Primero se revisan las notificaciones guardadas; solo las que pasan se marcan (y así nadie
  // puede «gastar» el push de una notificación ajena pidiéndola con datos que no coinciden).
  const [guardadas] = await enContexto(db, { 'edugrid.escuela': escuela }, [
    {
      text: `select data from "notifications"
where school_id = $1 and id in (select jsonb_array_elements_text($2::jsonb))
  and not (data ? 'pushAt') and actualizado > now() - make_interval(mins => $3)`,
      params: [escuela, JSON.stringify([...pedidas.keys()]), VENTANA_MIN],
    },
  ])
  const revisadas: string[] = []
  for (const f of guardadas ?? []) {
    const n = (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as AppNotification
    const p = pedidas.get(n.id)
    // Lo que manda la app debe ser exactamente lo guardado: el push no inventa ni cambia nada.
    if (!p || p.userKey !== n.userKey || p.title !== n.title || p.body !== n.body || p.link !== n.link || p.kind !== n.kind) continue
    if (!QUIEN_CREA[n.kind]?.includes(rol)) continue
    revisadas.push(n.id)
  }
  if (!revisadas.length) return vacio
  // Marca y lee en un solo paso: si dos peticiones piden la misma notificación, solo una la manda.
  const [marcadas] = await enContexto(db, { 'edugrid.escuela': escuela }, [
    {
      text: `update "notifications" set data = data || jsonb_build_object('pushAt', $3::text)
where school_id = $1 and id in (select jsonb_array_elements_text($2::jsonb)) and not (data ? 'pushAt')
returning data`,
      params: [escuela, JSON.stringify(revisadas), ahora.toISOString()],
    },
  ])
  const validas = (marcadas ?? []).map((f) => (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as AppNotification)
  const r: ResultadoEnvio = { ...vacio, notificaciones: validas.length }
  const porPersona = new Map<string, AppNotification[]>()
  for (const n of validas) porPersona.set(n.userKey, [...(porPersona.get(n.userKey) ?? []), n])
  for (const [usuario, notas] of porPersona) {
    // RLS: esta transacción solo ve las suscripciones del destinatario.
    const [subs] = await enContexto(db, ajustes(escuela, usuario), [
      { text: `select id, endpoint, p256dh, auth from "push_subscriptions" where school_id = $1 and user_key = $2`, params: [escuela, usuario] },
    ])
    if (!subs?.length) continue
    const muertas = new Set<string>()
    const envios = notas.flatMap((n) => {
      // Solo título, cuerpo y liga (más el id como «tag» para no apilar la misma notificación dos veces).
      const payload = JSON.stringify({ title: n.title, body: n.body, link: n.link, tag: n.id })
      return subs.map((s) => async () => {
        if (muertas.has(String(s.id))) return
        const estado = await enviador.enviar({ endpoint: String(s.endpoint), p256dh: String(s.p256dh), auth: String(s.auth) }, payload)
        if (estado >= 200 && estado < 300) r.enviados++
        else {
          r.fallidos++
          if (estado === 404 || estado === 410) muertas.add(String(s.id))
        }
      })
    })
    // De 10 en 10 para no tardar de más con un aviso a toda la escuela.
    for (let i = 0; i < envios.length; i += 10) await Promise.all(envios.slice(i, i + 10).map((f) => f()))
    if (muertas.size) {
      const [borradas] = await enContexto(db, ajustes(escuela, usuario), [
        { text: `delete from "push_subscriptions" where school_id = $1 and user_key = $2 and id in (select jsonb_array_elements_text($3::jsonb)) returning id`, params: [escuela, usuario, JSON.stringify([...muertas])] },
      ])
      r.borradas += borradas?.length ?? 0
    }
  }
  return r
}
