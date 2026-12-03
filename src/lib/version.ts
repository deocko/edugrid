/**
 * Aviso de versión nueva (Mensaje 30). Cada compilación lleva su identificador (__EDUGRID_VERSION__)
 * y publica el mismo en /version.json. La app lo consulta al volver a la pestaña y cada 5 minutos:
 * si el publicado es otro, hay una versión nueva y se avisa en vez de cambiar por debajo sin decirlo.
 */
import { useEffect, useState } from 'react'

declare const __EDUGRID_VERSION__: string
export const VERSION_APP: string = typeof __EDUGRID_VERSION__ === 'string' ? __EDUGRID_VERSION__ : 'desarrollo'
const CADA_MS = 5 * 60_000

// Sin «?t=…»: el service worker guarda en caché cada dirección distinta; con no-store y su
// estrategia de red primero, siempre se pide al servidor y la caché tiene una sola copia.
export async function versionPublicada(): Promise<string | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' })
    if (!r.ok) return null
    const v = ((await r.json()) as { version?: unknown }).version
    return typeof v === 'string' && v ? v : null
  } catch {
    return null
  }
}

/** true cuando el servidor ya publica una versión distinta de la que corre en esta pestaña. */
export function useVersionNueva(): boolean {
  const [nueva, setNueva] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD || VERSION_APP === 'desarrollo') return
    let vivo = true
    const revisar = async () => {
      const v = await versionPublicada()
      if (vivo && v && v !== VERSION_APP) setNueva(true)
    }
    const alVolver = () => document.visibilityState === 'visible' && void revisar()
    const t = window.setInterval(revisar, CADA_MS)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('edugrid:revisar-version', revisar)
    void revisar()
    return () => {
      vivo = false
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('edugrid:revisar-version', revisar)
    }
  }, [])
  return nueva
}
