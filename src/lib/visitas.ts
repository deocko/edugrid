import { useEffect, useState } from 'react'
import { apiUrl } from '../data/apiAdapter'

/**
 * Mensaje 84 — contador de visitas del sitio público. Una visita por sesión de navegación (pestaña): la primera página
 * pública la suma y las demás, igual que las recargas, solo muestran el total ya recibido. En sessionStorage queda el
 * total (o vacío mientras no llega), sin ningún identificador, y se borra al cerrar la pestaña. Si algo falla, el
 * contador no se muestra y la página sigue igual.
 */
export const CLAVE_VISITA = 'edugrid.visita'

const totalValido = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null)

async function pedirTotal(): Promise<number | null> {
  // Navegador automático (pruebas, robots): ni cuenta ni consulta.
  if (navigator.webdriver) return null
  let guardado: string | null
  try {
    guardado = sessionStorage.getItem(CLAVE_VISITA)
    // Se marca antes de avisar: si la respuesta se pierde, recargar no vuelve a sumar.
    if (guardado === null) sessionStorage.setItem(CLAVE_VISITA, '')
  } catch {
    // Sin sessionStorage no se puede saber si ya se contó: solo se consulta.
    guardado = ''
  }
  const conocido = totalValido(Number(guardado))
  if (conocido) return conocido
  const res = await fetch(`${apiUrl().replace(/\/+$/, '')}/visitas`, { method: guardado === null ? 'POST' : 'GET', credentials: 'omit' })
  if (!res.ok) return null
  const total = totalValido(((await res.json()) as { total?: unknown } | null)?.total)
  if (total) {
    try {
      sessionStorage.setItem(CLAVE_VISITA, String(total))
    } catch {
      /* sin almacenamiento: se muestra igual */
    }
  }
  return total
}

let pedido: Promise<number | null> | null = null

/** Total de visitas, o null mientras no se conoce (o si no se pudo leer). Con `activo` falso no cuenta ni consulta. */
export function useVisitas(activo: boolean): number | null {
  const [total, setTotal] = useState<number | null>(null)
  useEffect(() => {
    if (!activo) return
    let vivo = true
    // Una sola petición por carga, aunque se cambie de página pública.
    pedido ??= pedirTotal().catch(() => null)
    void pedido.then((t) => vivo && setTotal(t))
    return () => {
      vivo = false
    }
  }, [activo])
  return activo ? total : null
}
