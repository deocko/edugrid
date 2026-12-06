// Mensaje 41: opciones de accesibilidad de cada persona. Se guardan en este navegador (localStorage,
// nunca en la base) y se aplican de inmediato como clases en <html>, así funcionan en todas las páginas:
// las públicas, la demo y la app con sesión.
import { useSyncExternalStore } from 'react'

export type TamanoLetra = 'normal' | 'grande' | 'muy-grande'

export interface OpcionesAccesibilidad {
  letra: TamanoLetra
  contraste: boolean
  sinMovimiento: boolean
  subrayarEnlaces: boolean
  resaltarFoco: boolean
}

export const CLAVE_ACCESIBILIDAD = 'edugrid.accesibilidad'
export const OPCIONES_INICIALES: OpcionesAccesibilidad = { letra: 'normal', contraste: false, sinMovimiento: false, subrayarEnlaces: false, resaltarFoco: false }

function leer(): OpcionesAccesibilidad {
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE_ACCESIBILIDAD) ?? '{}') as Partial<OpcionesAccesibilidad>
    return {
      letra: crudo.letra === 'grande' || crudo.letra === 'muy-grande' ? crudo.letra : 'normal',
      contraste: crudo.contraste === true,
      sinMovimiento: crudo.sinMovimiento === true,
      subrayarEnlaces: crudo.subrayarEnlaces === true,
      resaltarFoco: crudo.resaltarFoco === true,
    }
  } catch {
    return OPCIONES_INICIALES
  }
}

let actuales: OpcionesAccesibilidad = typeof window === 'undefined' ? OPCIONES_INICIALES : leer()
const oyentes = new Set<() => void>()

/** Pone en <html> las clases de las opciones. El tema oscuro lo decide StoreProvider (contraste alto lo fuerza). */
export function aplicarAccesibilidad(o: OpcionesAccesibilidad = actuales): void {
  if (typeof document === 'undefined') return
  const c = document.documentElement.classList
  c.toggle('a11y-letra-grande', o.letra === 'grande')
  c.toggle('a11y-letra-muy-grande', o.letra === 'muy-grande')
  c.toggle('a11y-contraste', o.contraste)
  c.toggle('a11y-sin-movimiento', o.sinMovimiento)
  c.toggle('a11y-subrayar', o.subrayarEnlaces)
  c.toggle('a11y-foco', o.resaltarFoco)
}

export function cambiarAccesibilidad(cambios: Partial<OpcionesAccesibilidad>): void {
  actuales = { ...actuales, ...cambios }
  try {
    localStorage.setItem(CLAVE_ACCESIBILIDAD, JSON.stringify(actuales))
  } catch {
    /* sin almacenamiento: dura mientras esté abierta la página */
  }
  aplicarAccesibilidad()
  oyentes.forEach((f) => f())
}

export const restablecerAccesibilidad = () => cambiarAccesibilidad(OPCIONES_INICIALES)

export function suscribirAccesibilidad(f: () => void): () => void {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

export const contrasteAlto = () => actuales.contraste

export function useAccesibilidad(): OpcionesAccesibilidad {
  return useSyncExternalStore(suscribirAccesibilidad, () => actuales, () => OPCIONES_INICIALES)
}

// Se aplican al cargar el módulo (antes del primer dibujo de React) para que no parpadee.
aplicarAccesibilidad()
