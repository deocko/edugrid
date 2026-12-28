/**
 * Mensaje 96 — peticiones que public/tema.js deja hechas antes de que llegue el código de la app.
 *
 * En una red lenta el código tarda más de un segundo en bajar, y hasta entonces no se pedían los datos. Ahora, si hay una
 * sesión guardada (o se abre la demo), tema.js las pide de inmediato y la app usa esa respuesta en su primera consulta.
 * Cada una sirve una sola vez, solo para la misma sesión y solo si es reciente; si falla, se pide como siempre.
 */
interface Adelanto {
  token: string | null
  en: number
  pedidos: Partial<Record<string, Promise<Response>>>
}
declare global {
  interface Window {
    edugridAdelanto?: Adelanto
  }
}
const VIGENCIA_MS = 30_000

/** `ruta` va sin la dirección de la API: «datos» o «cuenta/sesion». */
export function pedirConAdelanto(ruta: string, token: string | null | undefined, pedir: () => Promise<Response>): Promise<Response> {
  const a = typeof window === 'undefined' ? undefined : window.edugridAdelanto
  const pedido = a?.pedidos[ruta]
  if (!a || !pedido) return pedir()
  delete a.pedidos[ruta]
  if (a.token !== (token ?? null) || Date.now() - a.en > VIGENCIA_MS) return pedir()
  return pedido.catch(pedir)
}
