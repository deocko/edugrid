// Mensaje 88 — «Modo sencillo»: una vista con menos botones y menos texto para personas poco tecnológicas. Es solo
// presentación: mismas rutas, mismos datos y mismos permisos. La elección se recuerda por persona en este navegador y,
// si su cuenta puede cambiar su propia ficha, también ahí (así la encuentra en otro dispositivo).
import { createContext, useContext, useSyncExternalStore } from 'react'
import { useApp } from '../state/context'
import { useCampusSoloLectura } from '../state/useCampusSoloLectura'
import { profileOf } from './profile'
import { userKey } from './scope'

const clave = (usuario: string) => `edugrid.sencillo.${usuario}`
/** Sin almacenamiento (modo privado) la elección dura lo que la pestaña. */
const enMemoria = new Map<string, boolean>()
const oyentes = new Set<() => void>()

const leer = (usuario: string): boolean | null => {
  try {
    const v = localStorage.getItem(clave(usuario))
    if (v !== null) return v === '1'
  } catch {
    // sin almacenamiento
  }
  return enMemoria.get(usuario) ?? null
}
const guardar = (usuario: string, valor: boolean) => {
  enMemoria.set(usuario, valor)
  try {
    localStorage.setItem(clave(usuario), valor ? '1' : '0')
  } catch {
    // sin almacenamiento
  }
  oyentes.forEach((f) => f())
}
const suscribir = (f: () => void) => {
  oyentes.add(f)
  window.addEventListener('storage', f)
  return () => {
    oyentes.delete(f)
    window.removeEventListener('storage', f)
  }
}

/** Lo elegido en este dispositivo gana; si aquí no ha elegido, vale lo guardado en su ficha. */
export const modoElegido = (dispositivo: boolean | null, ficha: boolean | undefined): boolean => dispositivo ?? ficha ?? false

/** Para el saludo: «Mtra. Patricia Ruiz» → «Patricia». */
export const nombreDePila = (nombre: string): string => nombre.split(' ').find((p) => p && !p.endsWith('.')) ?? nombre

export function useModoSencillo() {
  const { db, session, act, esDemo } = useApp()
  const soloLectura = useCampusSoloLectura()
  const usuario = userKey(session)
  const perfil = profileOf(db, session)
  const sencillo = modoElegido(useSyncExternalStore(suscribir, () => leer(usuario)), perfil.modoSencillo)
  const cambiar = (valor: boolean) => {
    guardar(usuario, valor)
    // El personal con rol no puede cambiar su ficha (solo la administración), y la demo no guarda: basta el dispositivo.
    const puedeGuardar = !esDemo && !session.permisos && !soloLectura && db[perfil.table].some((x) => x.id === perfil.id)
    if (puedeGuardar) void act((repo) => repo.update(perfil.table, perfil.id, { modoSencillo: valor })).catch(() => undefined)
  }
  return { sencillo, cambiar }
}

/** Cómo se ve la pantalla actual. `esencial`: modo sencillo sin haber tocado «Ver todo». */
export interface Vista {
  sencillo: boolean
  esencial: boolean
  /** «Ver todo» / «Ver menos» de esta pantalla; se conserva al volver a ella. */
  alternar: () => void
}
export const VistaContext = createContext<Vista>({ sencillo: false, esencial: false, alternar: () => undefined })
export const useVista = () => useContext(VistaContext)
