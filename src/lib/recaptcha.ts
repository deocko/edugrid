// reCAPTCHA v3 invisible en el registro de escuela y al aceptar una invitación (Mensaje 23).
// La llave pública llega por VITE_RECAPTCHA_SITE_KEY al construir. Sin ella (modo demo) no se carga
// el script de Google ni se bloquea nada: el servidor, también en modo demo, acepta sin token.
// El sello flotante de Google (abajo a la derecha) se deja visible, como piden sus reglas de uso.
import { useEffect } from 'react'

interface Grecaptcha {
  ready(cb: () => void): void
  execute(llave: string, opciones: { action: string }): Promise<string>
}
declare global {
  interface Window { grecaptcha?: Grecaptcha }
}

const LLAVE = ((import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined) ?? '').trim()
/** true cuando hay llave pública: se carga Google y cada envío lleva su token. */
export const recaptchaActivo = LLAVE !== ''

let carga: Promise<Grecaptcha> | null = null
function cargar(): Promise<Grecaptcha> {
  carga ??= new Promise<Grecaptcha>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(LLAVE)}`
    s.async = true
    s.onload = () => (window.grecaptcha ? window.grecaptcha.ready(() => resolve(window.grecaptcha!)) : reject(new Error('reCAPTCHA')))
    s.onerror = () => {
      carga = null
      s.remove()
      reject(new Error('reCAPTCHA'))
    }
    document.head.appendChild(s)
  })
  return carga
}

/** El sello de Google solo se ve en las pantallas que usan reCAPTCHA (registro e invitación). */
function verSello(visible: boolean) {
  document.querySelectorAll<HTMLElement>('.grecaptcha-badge').forEach((b) => (b.style.visibility = visible ? 'visible' : 'hidden'))
}

/** Carga reCAPTCHA al abrir la pantalla (si hay llave) para que el sello aparezca desde el inicio. */
export function useRecaptcha() {
  useEffect(() => {
    if (!recaptchaActivo) return
    cargar().then(() => verSello(true), () => {})
    return () => verSello(false)
  }, [])
}

/** Token para enviar con la solicitud. null en modo demo (sin llave). Lanza si Google no responde. */
export async function tokenRecaptcha(accion: 'registro' | 'invitacion' | 'solicitud'): Promise<string | null> {
  if (!recaptchaActivo) return null
  const g = await cargar()
  return g.execute(LLAVE, { action: accion })
}
