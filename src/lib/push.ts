// Mensaje 28: notificaciones push en el celular. Cada notificación que la app ya crea (entradas y
// salidas, avisos, chat y novedades) se manda también como push a los dispositivos que la persona
// activó en «Notificaciones». Es un espejo: si el push falla o está apagado, la notificación dentro
// de la app queda exactamente igual. Sin dependencias: solo las API del navegador.
import { apiUrl } from '../data/apiAdapter'
import type { AppNotification } from '../data/types'
import { esIos, yaInstalada } from './instalar'
import { conFolio } from './folio'

/** Llave pública VAPID (Vercel: VITE_VAPID_PUBLIC_KEY). Sin ella, el push está apagado. */
export const llavePublica = (): string => (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()

export type SoportePush =
  /** Se puede activar en este dispositivo. */
  | 'si'
  /** El navegador no tiene push. */
  | 'no-soporta'
  /** iPhone/iPad en Safari: primero hay que agregar EDUGRID a la pantalla de inicio (iOS 16.4+). */
  | 'ios-instalar'
  /** Este servidor no tiene las llaves VAPID (o no hay servidor: GitHub Pages). */
  | 'apagado'

export function soportePush(): SoportePush {
  if (typeof window === 'undefined') return 'no-soporta'
  const tiene = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!tiene) return esIos() && !yaInstalada() ? 'ios-instalar' : 'no-soporta'
  if (!llavePublica() || !apiUrl()) return 'apagado'
  return 'si'
}

/** Clave por escuela y persona: el interruptor es de esta persona en ESTE dispositivo. */
const clave = (escuela: string, usuario: string) => `edugrid.push.${escuela}.${usuario}`

const leerLocal = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const ponerLocal = (k: string, v: string | null) => {
  try {
    if (v) localStorage.setItem(k, v)
    else localStorage.removeItem(k)
  } catch {
    /* sin almacenamiento: el servidor sigue sabiendo si está suscrito */
  }
}

async function pedir<T>(accion: string, token: string, cuerpo: unknown): Promise<T> {
  const res = await fetch(`${apiUrl().replace(/\/+$/, '')}/push/${accion}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(cuerpo),
  })
  const r = (await res.json().catch(() => null)) as { error?: string; folio?: string } | null
  if (!res.ok) throw new Error(conFolio(r?.error ?? `El servidor respondió con error ${res.status}.`, res.status, r?.folio))
  return r as T
}

/** Registro del service worker (solo existe en la app publicada). Espera hasta 8 s. */
async function registro(): Promise<ServiceWorkerRegistration> {
  const listo = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((r) => setTimeout(() => r(null), 8000)),
  ])
  if (!listo) throw new Error('La app todavía no termina de prepararse en este dispositivo. Recarga la página e intenta de nuevo.')
  return listo
}

const bytesDeLlave = (base64url: string): Uint8Array<ArrayBuffer> => {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Navegador y sistema, en palabras simples, para reconocer el dispositivo. */
export function nombreDispositivo(): string {
  const ua = navigator.userAgent
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Otro'
  const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  return `${nav} en ${so}${yaInstalada() ? ' (app instalada)' : ''}`
}

/** ¿Está activo el push de esta persona en este dispositivo? Lo confirma el servidor. */
export async function pushActivoAqui(token: string, escuela: string, usuario: string): Promise<boolean> {
  if (soportePush() !== 'si' || Notification.permission !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) {
    ponerLocal(clave(escuela, usuario), null)
    return false
  }
  try {
    const r = await pedir<{ suscrito: boolean }>('estado', token, { endpoint: sub.endpoint })
    ponerLocal(clave(escuela, usuario), r.suscrito ? sub.endpoint : null)
    return r.suscrito
  } catch {
    // Sin red: lo último que se supo en este dispositivo.
    return leerLocal(clave(escuela, usuario)) === sub.endpoint
  }
}

/** Activa el push: pide el permiso del navegador (solo aquí, cuando la persona lo pide) y suscribe. */
export async function activarPush(token: string, escuela: string, usuario: string): Promise<void> {
  if (soportePush() !== 'si') throw new Error('Este navegador no admite notificaciones.')
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted')
    throw new Error(permiso === 'denied' ? 'El navegador tiene bloqueadas las notificaciones de EDUGRID. Permítelas en los ajustes del navegador y vuelve a intentarlo.' : 'No se dio el permiso para mandar notificaciones.')
  const reg = await registro()
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeLlave(llavePublica()) }))
  const j = sub.toJSON()
  await pedir('suscribir', token, { endpoint: sub.endpoint, keys: { p256dh: j.keys?.p256dh, auth: j.keys?.auth }, dispositivo: nombreDispositivo() })
  ponerLocal(clave(escuela, usuario), sub.endpoint)
}

/** Apaga el push en este dispositivo: lo borra del servidor y del navegador. */
export async function desactivarPush(token: string, escuela: string, usuario: string): Promise<void> {
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  const sub = await reg?.pushManager?.getSubscription()
  ponerLocal(clave(escuela, usuario), null)
  if (!sub) return
  await pedir('cancelar', token, { endpoint: sub.endpoint })
  await sub.unsubscribe().catch(() => false)
}

/**
 * Al cerrar sesión: si esta persona tenía el push activo en este dispositivo, se apaga (en un
 * celular compartido, la siguiente persona no recibe los avisos de la anterior).
 */
export async function apagarAlSalir(token: string, escuela: string, usuario: string): Promise<void> {
  if (!leerLocal(clave(escuela, usuario))) return
  await desactivarPush(token, escuela, usuario).catch(() => undefined)
}

/**
 * Manda el push de notificaciones que la app acaba de guardar (mismo destinatario, título, cuerpo y
 * liga). Solo con una cuenta real (la demo no manda push). Nunca lanza error ni espera: el fallo
 * del push no toca la notificación dentro de la app.
 */
export function espejarEnPush(token: string | null | undefined, notas: AppNotification[]): void {
  if (!token || !notas.length || !apiUrl()) return
  void (async () => {
    for (let i = 0; i < notas.length; i += 200) {
      const lote = notas.slice(i, i + 200).map((n) => ({ id: n.id, userKey: n.userKey, kind: n.kind, title: n.title, body: n.body, link: n.link }))
      await pedir('enviar', token, { notificaciones: lote }).catch(() => undefined)
    }
  })()
}

// Al tocar una notificación con la app abierta, el service worker pide ir a su liga sin recargar.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
    const d = e.data as { tipo?: string; link?: unknown } | null
    if (d?.tipo === 'edugrid-abrir' && typeof d.link === 'string' && d.link.startsWith('/')) window.location.hash = d.link
  })
}
