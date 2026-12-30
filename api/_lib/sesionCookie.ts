/**
 * Mensaje 107 — la llave de la sesión viaja en una cookie que el código de la página no puede leer.
 *
 * Antes la app guardaba la llave en localStorage: un script ajeno que lograra correr en la página podía copiarla. Ahora:
 *   - Al abrir sesión, si la app lo pide («x-edugrid-sesion: nueva»), la llave sale en una cookie HttpOnly, Secure y
 *     SameSite=Strict, y el cuerpo de la respuesta solo lleva una marca («en-cookie.<id>») que por sí sola no sirve.
 *   - En cada petición la app manda «x-edugrid-sesion: <id>» y el servidor toma la llave de la cookie de ese id. Cada
 *     sesión tiene su cookie: dos pestañas con cuentas distintas nunca se mezclan.
 *   - Protección CSRF: la cookie sola no autentica nada. Hace falta el encabezado propio, que otro sitio no puede mandar
 *     (el navegador pregunta antes y el servidor no lo permite), además de SameSite=Strict.
 *   - Quien ya tenía una sesión guardada no la pierde: en su siguiente apertura la llave pasa sola a la cookie.
 * «Authorization: Bearer» sigue funcionando para versiones anteriores de la app, el cron y el monitor.
 */
import { huella } from './cuentas.js'

export const ENCABEZADO_SESION = 'x-edugrid-sesion'
const PREFIJO = '__Host-edugrid-'
const ID = /^[0-9a-f]{16}$/
const MAX_COOKIES = 10
export const SIN_SESION = 'sin-sesion'

const cookiesDe = (req: Request): [string, string][] =>
  (req.headers.get('cookie') ?? '').split(';').flatMap((c) => {
    const i = c.indexOf('=')
    const nombre = c.slice(0, i).trim()
    return i > 0 && nombre.startsWith(PREFIJO) ? [[nombre.slice(PREFIJO.length), c.slice(i + 1).trim()] as [string, string]] : []
  })

/**
 * Llave de sesión de la petición: «Authorization: Bearer …» o la cookie que dice el encabezado. Si la app dice que tiene
 * sesión y la cookie ya no está, devuelve un texto que nunca es válido: responde 401, no la demo pública.
 */
export function tokenDe(req: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')
  if (m) return m[1]!
  const id = req.headers.get(ENCABEZADO_SESION)
  if (!id || id === 'nueva') return null
  return (ID.test(id) && cookiesDe(req).find(([k]) => k === id)?.[1]) || SIN_SESION
}

/** Acciones de /api/cuenta que devuelven una sesión (con su llave). */
const ENTREGAN_SESION = new Set(['registro', 'iniciar', 'aceptar', 'restablecer', 'sesion', 'perfil', 'subdominio', 'prueba'])

const galleta = (id: string, valor: string, segundos: number) => `${PREFIJO}${id}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Strict`

/** Solo fuera de producción: EDUGRID_SESION_EN_COOKIE=no deja la llave en el cuerpo para las pruebas que la leen. */
const enCookie = (v: Record<string, string | undefined>) => !((v.EDUGRID_SESION_EN_COOKIE ?? '').trim().toLowerCase() === 'no' && v.VERCEL_ENV !== 'production')

/** Pasa la llave de la respuesta a su cookie (si la app lo pidió) y borra la cookie al cerrar la sesión. */
export async function conSesionEnCookie(req: Request, res: Response, ahora: Date, v: Record<string, string | undefined>): Promise<Response> {
  if (!req.headers.get(ENCABEZADO_SESION) || !enCookie(v)) return res
  const accion = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop() ?? ''
  const h = new Headers(res.headers)
  if (accion === 'cerrar' && res.ok) {
    const id = req.headers.get(ENCABEZADO_SESION)!
    if (ID.test(id)) h.append('set-cookie', galleta(id, '', 0))
    return new Response(res.body, { status: res.status, headers: h })
  }
  if (!res.ok || !ENTREGAN_SESION.has(accion)) return res
  const cuerpo = (await res.json()) as Record<string, unknown>
  const sesion = (typeof cuerpo.token === 'string' ? cuerpo : cuerpo.sesion) as { token?: unknown; expiraAt?: unknown } | undefined
  if (typeof sesion?.token === 'string') {
    const llave = sesion.token
    const id = huella(llave).slice(0, 16)
    const previas = cookiesDe(req)
    if (!previas.some(([k, valor]) => k === id && valor === llave)) {
      const segundos = Math.max(0, Math.floor((Date.parse(String(sesion.expiraAt)) - ahora.getTime()) / 1000))
      h.append('set-cookie', galleta(id, llave, segundos))
      // Un navegador compartido no acumula cookies sin fin: se quitan las que sobran, de la más vieja a la más nueva.
      for (const [k] of previas.filter(([x]) => x !== id && ID.test(x)).slice(0, Math.max(0, previas.length + 1 - MAX_COOKIES))) h.append('set-cookie', galleta(k, '', 0))
    }
    sesion.token = `en-cookie.${id}`
  }
  return new Response(JSON.stringify(cuerpo), { status: res.status, headers: h })
}
