/**
 * Versión nueva (Mensaje 30, actualización automática en Mensaje 70).
 * Cada compilación lleva su identificador (__EDUGRID_VERSION__) y publica el mismo en /version.json.
 * La app lo consulta al abrirse, al volver a primer plano y cada 5 minutos. Si el publicado es otro:
 *  - se actualiza sola (recarga) cuando nadie está capturando nada, sin preguntar;
 *  - si hay un campo con texto o un cuadro abierto, espera y muestra el aviso «Recargar»; en cuanto la
 *    captura termina (o la app pasa a segundo plano sin captura), se actualiza sola.
 * Una sola recarga automática por versión (sessionStorage) para no entrar en un ciclo si la red
 * todavía sirve la versión anterior; en ese caso queda el aviso con el botón.
 */
import { useEffect, useState } from 'react'

declare const __EDUGRID_VERSION__: string
export const VERSION_APP: string = typeof __EDUGRID_VERSION__ === 'string' ? __EDUGRID_VERSION__ : 'desarrollo'
const CADA_MS = 5 * 60_000
const CLAVE_INTENTO = 'edugrid:actualizacion-intentada'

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

/** true si la persona está escribiendo o tiene un cuadro abierto: recargar le haría perder lo capturado. */
export function hayCapturaEnCurso(doc: Document = document): boolean {
  const activo = doc.activeElement as HTMLElement | null
  if (activo && (activo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(activo.tagName))) {
    const tipo = (activo as HTMLInputElement).type
    if (!['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file'].includes(tipo)) return true
  }
  if (doc.querySelector('dialog[open], [aria-modal="true"]')) return true
  for (const el of doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input')) {
    if (el.readOnly || el.disabled) continue
    if (el instanceof HTMLInputElement) {
      if (['hidden', 'button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'search'].includes(el.type)) continue
      if (el.type === 'file') {
        if (el.files && el.files.length) return true
        continue
      }
      if (el.closest('[data-sin-captura]')) continue
    }
    if (el.value !== '' && el.value !== el.defaultValue) return true
  }
  return false
}

/** Pide al navegador el service worker más reciente y recarga la pantalla actual (la ruta va en el #). */
async function actualizarAhora(version: string) {
  try {
    sessionStorage.setItem(CLAVE_INTENTO, version)
  } catch {
    /* sin sessionStorage: igual se recarga */
  }
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    await Promise.race([reg?.update(), new Promise((r) => setTimeout(r, 3000))])
  } catch {
    /* sin service worker o sin red: basta con recargar */
  }
  window.location.reload()
}

function yaSeIntento(version: string): boolean {
  try {
    return sessionStorage.getItem(CLAVE_INTENTO) === version
  } catch {
    return false
  }
}

/** true cuando hay versión nueva que no se pudo aplicar sola (hay captura en curso): se muestra el aviso. */
export function useVersionNueva(): boolean {
  const [nueva, setNueva] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD || VERSION_APP === 'desarrollo') return
    let vivo = true
    let pendiente: string | null = null
    let actualizando = false

    const intentar = () => {
      if (!vivo || !pendiente || actualizando) return
      if (yaSeIntento(pendiente) || hayCapturaEnCurso()) {
        setNueva(true)
        return
      }
      actualizando = true
      void actualizarAhora(pendiente)
    }
    const revisar = async () => {
      const v = await versionPublicada()
      if (!vivo || !v) return
      if (v === VERSION_APP) {
        pendiente = null
        return
      }
      pendiente = v
      intentar()
    }
    const alCambiarVisibilidad = () => {
      // Al salir de la app sin captura en curso se actualiza en segundo plano; al volver, se revisa.
      if (document.visibilityState === 'hidden') intentar()
      else void revisar()
    }
    // Con versión pendiente, al terminar una captura (sale del campo o cierra un cuadro) se reintenta.
    const alTerminarCaptura = () => {
      if (pendiente) window.setTimeout(intentar, 1500)
    }
    const t = window.setInterval(revisar, CADA_MS)
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    window.addEventListener('pageshow', alCambiarVisibilidad)
    document.addEventListener('focusout', alTerminarCaptura)
    document.addEventListener('click', alTerminarCaptura)
    window.addEventListener('edugrid:revisar-version', revisar)
    void revisar()
    return () => {
      vivo = false
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
      window.removeEventListener('pageshow', alCambiarVisibilidad)
      document.removeEventListener('focusout', alTerminarCaptura)
      document.removeEventListener('click', alTerminarCaptura)
      window.removeEventListener('edugrid:revisar-version', revisar)
    }
  }, [])
  return nueva
}
