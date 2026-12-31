import { apiUrl } from './apiAdapter'

/**
 * Mensaje 107: la llave de la sesión vive en una cookie HttpOnly que este código no puede leer (api/_lib/sesionCookie.ts).
 * Aquí solo queda una marca, «en-cookie.<id>», que dice cuál cookie usar y por sí sola no sirve para entrar.
 */
const MARCA = 'en-cookie.'
const ENCABEZADO = 'x-edugrid-sesion'
const PENDIENTES = 'edugrid.porCerrar'

/** La cookie solo viaja si la API está en la misma dirección que la app y la conexión es segura. */
const conCookie = (): boolean => typeof window !== 'undefined' && window.isSecureContext && /^\/(?!\/)/.test(apiUrl())

/**
 * Encabezados de sesión de una petición. Sin `token` piden que, si se abre una sesión, su llave salga en la cookie. Una
 * llave guardada antes de este cambio se manda como siempre y el servidor la pasa a la cookie.
 * public/tema.js repite esta regla porque corre antes que la app.
 */
export function encabezadosSesion(token: string | null | undefined): Record<string, string> {
  if (token?.startsWith(MARCA)) return { [ENCABEZADO]: token.slice(MARCA.length) }
  return { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(conCookie() ? { [ENCABEZADO]: 'nueva' } : {}) }
}

/**
 * Sesiones que la persona ya cerró aquí y el servidor todavía no confirma. Como este código no puede borrar la cookie, si
 * al salir no había internet se vuelve a pedir en la siguiente apertura.
 */
export function leerPorCerrar(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PENDIENTES) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.startsWith(MARCA)) : []
  } catch {
    return []
  }
}

export function anotarPorCerrar(token: string, pendiente: boolean): void {
  if (!token.startsWith(MARCA)) return
  try {
    const lista = [...leerPorCerrar().filter((x) => x !== token), ...(pendiente ? [token] : [])]
    if (lista.length) localStorage.setItem(PENDIENTES, JSON.stringify(lista))
    else localStorage.removeItem(PENDIENTES)
  } catch {
    /* sin almacenamiento */
  }
}
