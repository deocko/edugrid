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
import { createECDH, randomBytes } from 'node:crypto'
import type { Agent } from 'node:https'
import webpush from 'web-push'
import type { Ejecutor } from './db.js'
import { palabrasDeEscuela } from './giro.js'
import { enContexto } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import type { AppNotification, Role } from '../../src/data/types'
import type { DiagnosticoPush, ResultadoDispositivo, ResultadoPrueba, VariablePush } from '../../src/lib/plataforma.js'

export type { DiagnosticoPush, ResultadoPrueba }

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

// ───────────── Mensaje 69: diagnóstico de las llaves VAPID ─────────────

/** Nombres exactos de las variables en Vercel. */
export const VARIABLES_PUSH = ['VITE_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const
const decodificar = (b64url: string): Buffer | null => {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(b64url)) return null
  try {
    return Buffer.from(b64url.replace(/=+$/, ''), 'base64url')
  } catch {
    return null
  }
}

/**
 * Revisa las tres variables sin mostrar ningún valor: que existan, que tengan la forma de un par VAPID
 * (P-256: pública de 65 bytes, privada de 32), que la privada sea pareja de la pública y que el contacto
 * sea «mailto:» o «https:». Lo usan /api/salud, el panel de la plataforma y el propio envío.
 */
export function diagnosticoPush(v: Record<string, string | undefined>): DiagnosticoPush {
  const leer = (k: string) => (v[k] ?? '').trim()
  const publicaApp = leer('VITE_VAPID_PUBLIC_KEY')
  const publicaServidor = leer('VAPID_PUBLIC_KEY')
  const publica = publicaServidor || publicaApp
  const privada = leer('VAPID_PRIVATE_KEY')
  const sujeto = leer('VAPID_SUBJECT')
  const faltan: VariablePush[] = []
  // La app (al compilar) solo conoce VITE_VAPID_PUBLIC_KEY: sin ella el interruptor no aparece aunque el servidor la tenga.
  if (!publicaApp) faltan.push('VITE_VAPID_PUBLIC_KEY')
  if (!privada) faltan.push('VAPID_PRIVATE_KEY')
  if (!sujeto) faltan.push('VAPID_SUBJECT')
  const invalidas: DiagnosticoPush['invalidas'] = []
  const bytesPub = publica ? decodificar(publica) : null
  const nombrePub: VariablePush = publicaServidor ? 'VAPID_PUBLIC_KEY' : 'VITE_VAPID_PUBLIC_KEY'
  if (publica && (!bytesPub || bytesPub.length !== 65 || bytesPub[0] !== 4))
    invalidas.push({ variable: nombrePub, motivo: 'No parece una llave pública VAPID (base64url de 65 bytes, empieza con «B»). Copia la «Public Key» completa.' })
  if (publicaApp && publicaServidor && publicaApp !== publicaServidor)
    invalidas.push({ variable: 'VAPID_PUBLIC_KEY', motivo: 'Es distinta de VITE_VAPID_PUBLIC_KEY. Borra VAPID_PUBLIC_KEY (no hace falta) o pon la misma llave en las dos.' })
  const bytesPriv = privada ? decodificar(privada) : null
  if (privada && (!bytesPriv || bytesPriv.length !== 32))
    invalidas.push({ variable: 'VAPID_PRIVATE_KEY', motivo: 'No parece una llave privada VAPID (base64url de 32 bytes, unos 43 caracteres). Copia la «Private Key» completa.' })
  else if (privada && bytesPub?.length === 65 && !invalidas.length) {
    try {
      const ecdh = createECDH('prime256v1')
      ecdh.setPrivateKey(bytesPriv!)
      if (!ecdh.getPublicKey().equals(bytesPub))
        invalidas.push({ variable: 'VAPID_PRIVATE_KEY', motivo: 'No es pareja de la llave pública. Las dos deben salir del mismo «npx web-push generate-vapid-keys».' })
    } catch {
      invalidas.push({ variable: 'VAPID_PRIVATE_KEY', motivo: 'No es una llave privada P-256 válida.' })
    }
  }
  if (sujeto && !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(sujeto) && !/^https:\/\/[^\s]+$/i.test(sujeto))
    invalidas.push({ variable: 'VAPID_SUBJECT', motivo: 'Debe empezar con «mailto:» (por ejemplo mailto:contacto@edugrid.mx) o con «https://».' })
  const presentes = VARIABLES_PUSH.length - faltan.length
  const estado: DiagnosticoPush['estado'] = presentes === 0 ? 'apagado' : faltan.length ? 'incompleto' : invalidas.length ? 'invalido' : 'activo'
  const pasos: string[] = []
  if (faltan.length) pasos.push(`Agrega en Vercel (Production y Preview): ${faltan.join(', ')}. Guía: docs/PUSH-VAPID.md.`)
  for (const i of invalidas) pasos.push(`${i.variable}: ${i.motivo}`)
  if (estado !== 'activo') pasos.push('Después de guardar las variables, vuelve a desplegar (Redeploy): la llave pública se integra a la app al compilar.')
  return { configurado: estado === 'activo', estado, faltan, invalidas, pasos }
}

/** Texto corto para /api/salud («push»), compatible con el del Mensaje 28. */
export const textoPush = (d: DiagnosticoPush): string =>
  d.configurado ? 'activo' : d.estado === 'invalido' ? `apagado (revisa ${d.invalidas.map((i) => i.variable).join(', ')})` : `apagado (faltan ${d.faltan.join(', ')})`

/** Enviador real con web-push, o null si las llaves faltan o no sirven (push apagado). */
export function pushDe(v: Record<string, string | undefined>, o: { agente?: Agent } = {}): EnviadorPush | null {
  if (!diagnosticoPush(v).configurado) return null
  const publica = (v.VAPID_PUBLIC_KEY ?? v.VITE_VAPID_PUBLIC_KEY ?? '').trim()
  const vapidDetails = { subject: (v.VAPID_SUBJECT ?? '').trim(), publicKey: publica, privateKey: (v.VAPID_PRIVATE_KEY ?? '').trim() }
  return {
    nombre: 'web-push',
    enviar: async (s, payload) => {
      try {
        const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          vapidDetails,
          TTL: 60 * 60 * 24,
          urgency: 'high',
          timeout: 10_000,
          // Solo pruebas: certificado del servicio push local (scripts/prueba-mensaje-69.ts).
          ...(o.agente ? { agent: o.agente } : {}),
        })
        return r.statusCode
      } catch (e) {
        if (e instanceof webpush.WebPushError) return e.statusCode
        console.error('[edugrid-push]', e instanceof Error ? e.message : e)
        return 0
      }
    },
  }
}

/** ¿La configuración VAPID está completa y es válida? (sin decir ningún valor). */
export const pushActivo = (v: Record<string, string | undefined>) => diagnosticoPush(v).configurado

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
  // Mensaje 69 (renovación): el navegador cambió la suscripción de este dispositivo (venció, la renovó el
  // servicio push o cambiaron las llaves VAPID). La anterior se borra, solo si era de esta misma persona.
  const anterior = typeof cuerpo.anterior === 'string' && cuerpo.anterior !== endpoint && cuerpo.anterior.length <= 1000 ? cuerpo.anterior : null
  const [, , filas] = await enContexto(db, ajustes(escuela, usuario, endpoint), [
    { text: `delete from "push_subscriptions" where school_id = $1 and user_key = $2 and endpoint = $3`, params: [escuela, usuario, anterior ?? ''] },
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
export async function estado(db: Ejecutor, escuela: string, usuario: string, endpoint: unknown): Promise<{ suscrito: boolean; dispositivos: number; deOtraPersona: boolean }> {
  const valido = typeof endpoint === 'string' && endpoint.length > 0 && endpoint.length <= 1000
  // Con el endpoint fijado, la política «mismo_dispositivo_ver» deja saber si ESTE dispositivo quedó con otra
  // persona (celular compartido): en ese caso la app no lo renueva para quien lo tenía antes.
  const [filas, mismo] = await enContexto(db, ajustes(escuela, usuario, valido ? endpoint : undefined), [
    { text: `select endpoint from "push_subscriptions" where school_id = $1 and user_key = $2`, params: [escuela, usuario] },
    { text: `select user_key from "push_subscriptions" where school_id = $1 and endpoint = $2`, params: [escuela, valido ? endpoint : ''] },
  ])
  const lista = filas ?? []
  return {
    suscrito: valido && lista.some((f) => f.endpoint === endpoint),
    dispositivos: lista.length,
    deOtraPersona: (mismo ?? []).some((f) => f.user_key !== usuario),
  }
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
  const enGiro = await palabrasDeEscuela(db, escuela)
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
      // Mensaje 125: con las palabras del giro, menos lo que escribió una persona (avisos, chat y novedades).
      const payload = JSON.stringify({ title: n.kind === 'aviso' ? n.title : enGiro(n.title), body: n.kind === 'entrada' || n.kind === 'salida' ? enGiro(n.body) : n.body, link: n.link, tag: n.id })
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

// ───────────── Mensaje 69: envío de prueba desde el panel de la plataforma ─────────────

/** El push de prueba: no es una notificación de la app, solo confirma que el dispositivo la recibe. */
export const PAYLOAD_PRUEBA = (ahora: Date) =>
  JSON.stringify({
    title: 'Prueba de notificaciones de EDUGRID',
    body: 'Si ves este mensaje, las notificaciones llegan bien a este dispositivo. No tienes que hacer nada.',
    link: '/ajustes/notificaciones',
    tag: `edugrid-prueba-${ahora.getTime()}`,
  })

const servicioDe = (endpoint: string) => {
  try {
    return new URL(endpoint).hostname
  } catch {
    return 'desconocido'
  }
}

/**
 * Manda el push de prueba a TODOS los dispositivos de las personas indicadas (userKey «rol:ficha» de una cuenta).
 * Las suscripciones que el servicio da por muertas (404/410) se borran, igual que en el envío normal.
 */
export async function enviarPrueba(db: Ejecutor, escuela: string, usuarios: string[], enviador: EnviadorPush, ahora: Date): Promise<Omit<ResultadoPrueba, 'apagado'>> {
  const r: Omit<ResultadoPrueba, 'apagado'> = { perfiles: usuarios.length, dispositivos: [], entregados: 0, vencidas: 0, fallidos: 0 }
  const payload = PAYLOAD_PRUEBA(ahora)
  for (const usuario of usuarios) {
    const [subs] = await enContexto(db, ajustes(escuela, usuario), [
      { text: `select id, endpoint, p256dh, auth, dispositivo from "push_subscriptions" where school_id = $1 and user_key = $2 order by updated_at desc`, params: [escuela, usuario] },
    ])
    const muertas: string[] = []
    for (const s of subs ?? []) {
      const codigo = await enviador.enviar({ endpoint: String(s.endpoint), p256dh: String(s.p256dh), auth: String(s.auth) }, payload)
      const resultado: ResultadoDispositivo = codigo >= 200 && codigo < 300 ? 'entregado' : codigo === 404 || codigo === 410 ? 'vencida' : 'error'
      if (resultado === 'entregado') r.entregados++
      else if (resultado === 'vencida') {
        r.vencidas++
        muertas.push(String(s.id))
      } else r.fallidos++
      r.dispositivos.push({ dispositivo: String(s.dispositivo || 'Dispositivo sin nombre'), perfil: usuario.split(':')[0] as Role, resultado, codigo, servicio: servicioDe(String(s.endpoint)) })
    }
    if (muertas.length)
      await enContexto(db, ajustes(escuela, usuario), [
        { text: `delete from "push_subscriptions" where school_id = $1 and user_key = $2 and id in (select jsonb_array_elements_text($3::jsonb))`, params: [escuela, usuario, JSON.stringify(muertas)] },
      ])
  }
  return r
}
