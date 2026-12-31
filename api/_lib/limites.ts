/**
 * Mensaje 107 — límite de peticiones de la API. Dos capas:
 *
 *   1. General (memoria de cada instancia del servidor, sin tocar la base): por sesión y por IP. Los topes están
 *      pensados para una escuela completa detrás de una misma IP; frenan ráfagas automáticas, no a las personas.
 *   2. Reforzado (tabla «limites_uso», compartida por todas las instancias): inicio de sesión, recuperar y restablecer
 *      contraseña, registro, invitaciones y segundo factor. Al entrar solo cuentan los intentos FALLIDOS: el uso
 *      correcto se devuelve, así que mil personas entrando desde la red de la escuela no gastan el tope.
 *
 * Qué se guarda: una huella (HMAC) de la IP, el correo o la liga, el conteo y cuándo vence. Nunca el dato original;
 * las filas vencidas se borran solas.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { asegurarEsquema, enContexto } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import { SIN_SESION } from './sesionCookie.js'

type Variables = Record<string, string | undefined>
const MIN = 60_000

/** Peticiones por minuto en cada instancia. */
export interface TopesGenerales {
  /** Una misma sesión (un dispositivo). */
  sesion: number
  /** Sin sesión, una misma IP: páginas públicas, acceso y demo. */
  anonimo: number
  /** Todo lo que llega de una misma IP. */
  ip: number
}
export const TOPES_GENERALES: TopesGenerales = { sesion: 300, anonimo: 1500, ip: 6000 }

/** Topes reforzados: cuántos y en cuánto tiempo. */
export const TOPES = {
  /** Datos dejados en el chat de ayuda (Mensaje 113): desde una misma IP y en todo el sitio. */
  contactoIp: { tope: 10, ventana: 60 * MIN },
  contactoSitio: { tope: 300, ventana: 24 * 60 * MIN },
  /** Solicitudes de prueba del cotizador (Mensaje 61): desde una misma IP y en todo el sitio. */
  solicitudIp: { tope: 10, ventana: 60 * MIN },
  solicitudSitio: { tope: 300, ventana: 24 * 60 * MIN },
  /** Contraseñas incorrectas de un mismo correo desde una misma IP. */
  iniciarCorreoIp: { tope: 10, ventana: 15 * MIN },
  /** Contraseñas incorrectas de un mismo correo desde cualquier lugar (ataque repartido). */
  iniciarCorreo: { tope: 60, ventana: 15 * MIN },
  /** Contraseñas incorrectas de una misma IP, con cualquier correo. */
  iniciarIp: { tope: 300, ventana: 15 * MIN },
  recuperarCorreo: { tope: 10, ventana: 60 * MIN },
  recuperarIp: { tope: 200, ventana: 60 * MIN },
  /** Escuelas creadas desde una misma IP. */
  registroIp: { tope: 20, ventana: 60 * MIN },
  /** Fallos con una misma liga de invitación (pide la contraseña si la cuenta ya existe). */
  ligaToken: { tope: 10, ventana: 15 * MIN },
  /** Ligas de invitación o recuperación que no sirven, desde una misma IP. */
  ligaIp: { tope: 300, ventana: 15 * MIN },
  /** Códigos incorrectos del segundo factor (además del bloqueo que ya tiene el panel). */
  factor: { tope: 10, ventana: 15 * MIN },
  /** Mensaje 115: reenvíos de una misma invitación. */
  reenviarInvitacion: { tope: 5, ventana: 24 * 60 * MIN },
} as const
export type NombreTope = keyof typeof TOPES

/** Solo fuera de producción: EDUGRID_LIMITES=no los apaga para pruebas de punta a punta que crean muchas escuelas. */
export const limitesActivos = (v: Variables): boolean => !((v.EDUGRID_LIMITES ?? '').trim().toLowerCase() === 'no' && v.VERCEL_ENV !== 'production')

/**
 * IP de quien llama. Vercel escribe «x-forwarded-for» y descarta el que mande el navegador; el servidor propio hace lo
 * mismo (servidor/index.ts). En IPv6 cuenta la red /64, porque un solo equipo puede usar todas sus direcciones.
 */
export function ipDe(req: Request): string {
  const ip = (req.headers.get('x-forwarded-for')?.split(',')[0] ?? req.headers.get('x-real-ip') ?? '').trim().toLowerCase().slice(0, 64)
  if (!ip.includes(':')) return ip
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip)
  if (v4) return v4[1]!
  const [izq = '', der] = ip.split('%')[0]!.split('::')
  const a = izq ? izq.split(':') : []
  const b = der ? der.split(':') : []
  const grupos = der === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b]
  return `${grupos.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`
}

const sha = (t: string) => createHash('sha256').update(t).digest('hex')
/** Compara un secreto sin revelar por el tiempo de respuesta cuántos caracteres coinciden. */
export const mismoSecreto = (a: string | null, b: string): boolean => a !== null && timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)))

const espera = (ms: number) => Math.max(1, Math.ceil(ms / 1000))
const enPalabras = (s: number) => (s <= 60 ? 'un minuto' : s <= 3600 ? `${Math.ceil(s / 60)} minutos` : s <= 7200 ? 'un par de horas' : `${Math.ceil(s / 3600)} horas`)

// ───────────── General ─────────────

const MAX_CLAVES = 20_000
const usos = new Map<string, { n: number; vence: number }>()
/** Solo para pruebas. */
export const olvidarUsos = () => usos.clear()

function sumar(clave: string, tope: number, ahora: number): number {
  const u = usos.get(clave)
  if (!u || u.vence <= ahora) {
    if (usos.size >= MAX_CLAVES) for (const [k, x] of usos) if (x.vence <= ahora || usos.size >= MAX_CLAVES) usos.delete(k)
    usos.set(clave, { n: 1, vence: ahora + MIN })
    return 0
  }
  u.n++
  return u.n > tope ? u.vence - ahora : 0
}

/** Respuesta 429 si esta petición pasa del límite general; null si puede seguir. */
export function limiteGeneral(req: Request, credencial: string | null, topes: TopesGenerales = TOPES_GENERALES, ahora = Date.now()): Response | null {
  const ip = ipDe(req)
  const falta = Math.max(
    ip ? sumar(`ip|${ip}`, topes.ip, ahora) : 0,
    credencial && credencial !== SIN_SESION ? sumar(`s|${sha(credencial).slice(0, 24)}`, topes.sesion, ahora) : ip ? sumar(`a|${ip}`, topes.anonimo, ahora) : 0,
  )
  if (!falta) return null
  const s = espera(falta)
  return new Response(JSON.stringify({ error: `Hay demasiadas peticiones seguidas. Espera ${enPalabras(s)} e intenta de nuevo.`, esperaS: s }), {
    status: 429,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': String(s) },
  })
}

// ───────────── Reforzado ─────────────

const CONTEXTO = { 'edugrid.limites': 'si' }
let contadas = 0

const huellaDe = (nombre: string, valor: string, v: Variables) => `${nombre}:${createHmac('sha256', (v.EDUGRID_CLAVE_CIFRADO ?? '').trim() || 'edugrid-limites').update(valor).digest('base64url').slice(0, 32)}`

export interface Reserva {
  /** El intento fue correcto: no cuenta para el tope. */
  devolver: () => Promise<void>
}

/**
 * Cuenta un intento ANTES de atenderlo (así muchas peticiones a la vez no se saltan el tope) y lanza 429 si ya se pasó.
 * Un valor vacío no se cuenta (por ejemplo, sin IP conocida).
 */
export async function reservar(db: Ejecutor, v: Variables, ahora: Date, pedidos: [NombreTope, string][]): Promise<Reserva> {
  const lista = limitesActivos(v) ? pedidos.filter(([, valor]) => valor).map(([n, valor]) => ({ clave: huellaDe(n, valor, v), ...TOPES[n] })) : []
  if (!lista.length) return { devolver: async () => undefined }
  await asegurarEsquema(db)
  // Siempre en el mismo orden, para que dos peticiones a la vez no se esperen una a la otra.
  lista.sort((a, b) => (a.clave < b.clave ? -1 : 1))
  const [filas] = await enContexto(db, CONTEXTO, [
    {
      text: `insert into "limites_uso" as l (clave, cuenta, vence)
select f->>'clave', 1, (f->>'vence')::timestamptz from jsonb_array_elements($1::jsonb) with ordinality as e(f, n) order by n
on conflict (clave) do update set
  cuenta = case when l.vence <= $2::timestamptz then 1 else l.cuenta + 1 end,
  vence = case when l.vence <= $2::timestamptz then excluded.vence else l.vence end
returning clave, cuenta, vence`,
      params: [JSON.stringify(lista.map((x) => ({ clave: x.clave, vence: new Date(ahora.getTime() + x.ventana).toISOString() }))), ahora.toISOString()],
    },
  ])
  if (++contadas % 100 === 1) await enContexto(db, CONTEXTO, [{ text: `delete from "limites_uso" where vence < $1::timestamptz`, params: [ahora.toISOString()] }])
  let falta = 0
  for (const f of filas ?? []) {
    const t = lista.find((x) => x.clave === f.clave)
    if (t && Number(f.cuenta) > t.tope) falta = Math.max(falta, new Date(f.vence as string | Date).getTime() - ahora.getTime())
  }
  if (falta > 0) {
    const s = espera(falta)
    throw new ErrorCuenta(429, `Demasiados intentos seguidos. Espera ${enPalabras(s)} e intenta de nuevo.`, { esperaS: s })
  }
  return {
    devolver: async () => {
      await enContexto(db, CONTEXTO, [{ text: `update "limites_uso" set cuenta = greatest(cuenta - 1, 0) where clave in (select jsonb_array_elements_text($1::jsonb))`, params: [JSON.stringify(lista.map((x) => x.clave))] }])
    },
  }
}

/** Corre `fn` contando solo los fallos: si termina bien, o falla por algo que no es adivinar (`cuenta`), se devuelve. */
export async function contandoFallos<T>(reservas: Reserva[], cuenta: (estado: number) => boolean, fn: () => Promise<T>): Promise<T> {
  const devolver = () => Promise.all(reservas.map((r) => r.devolver()))
  let r: T
  try {
    r = await fn()
  } catch (e) {
    if (!(e instanceof ErrorCuenta) || !cuenta(e.estado)) await devolver()
    throw e
  }
  await devolver()
  return r
}

// ───────────── Correos por escuela y día (Mensaje 115) ─────────────

/**
 * Correos que una escuela puede mandar al día (fecha de México). En la prueba gratis, para que una cuenta sin contratar
 * no sirva para correo masivo; ya contratada, un tope amplio que solo frena un error o un abuso. Cuentan solo los
 * correos que sí salieron.
 */
export const CUPOS_CORREO = {
  invitaciones: { prueba: 300, contratada: 5000 },
  /** Recibos y recordatorios de pago. */
  cobro: { prueba: 500, contratada: 10_000 },
} as const

export interface Cupo {
  /** Cuántos de los pedidos se pueden mandar hoy. */
  otorgado: number
  tope: number
  /** Los que al final no salieron no gastan el cupo. */
  devolver: (n: number) => Promise<void>
}

/** Aparta `n` correos de una vez: dos peticiones simultáneas no pueden pasar juntas del tope. */
export async function tomarCupo(db: Ejecutor, v: Variables, ahora: Date, cual: keyof typeof CUPOS_CORREO, escuela: string, prueba: boolean, n: number): Promise<Cupo> {
  const tope = CUPOS_CORREO[cual][prueba ? 'prueba' : 'contratada']
  if (n <= 0 || !limitesActivos(v)) return { otorgado: Math.max(0, n), tope, devolver: async () => undefined }
  await asegurarEsquema(db)
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(ahora)
  const clave = huellaDe(`correo-${cual}`, `${escuela}|${dia}`, v)
  const devolver = async (k: number) => {
    if (k > 0) await enContexto(db, CONTEXTO, [{ text: `update "limites_uso" set cuenta = greatest(cuenta - $2::int, 0) where clave = $1`, params: [clave, k] }])
  }
  const [f] = await enContexto(db, CONTEXTO, [
    {
      text: `insert into "limites_uso" as l (clave, cuenta, vence) values ($1, $2::int, $3::timestamptz)
on conflict (clave) do update set cuenta = l.cuenta + excluded.cuenta returning cuenta`,
      params: [clave, n, new Date(ahora.getTime() + 48 * 60 * MIN).toISOString()],
    },
  ])
  const otorgado = Math.min(n, Math.max(0, tope - (Number(f?.[0]?.cuenta) - n)))
  await devolver(n - otorgado)
  return { otorgado, tope, devolver }
}
