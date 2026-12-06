import { useEffect, useState } from 'react'
import type { Branding } from '../data/types'
import { cuentaApi, hayServidor } from '../data/cuenta'
import { subdominioDeDireccion } from '../data/subdominio'

/** Escuela de la dirección web con la que se abrió la app (<subdominio>.edugrid.mx o ?escuela= en vista previa). */
export type EscuelaDeDireccion =
  | { estado: 'ninguna' }
  | { estado: 'cargando'; subdominio: string }
  | { estado: 'existe'; subdominio: string; nombre: string; branding: Branding }
  | { estado: 'no-existe'; subdominio: string }
  | { estado: 'error'; subdominio: string; mensaje: string }

/** Subdominio de esta dirección, leído una vez al arrancar (el hash cambia al navegar, el host no). */
const inicial = typeof window === 'undefined' ? null : subdominioDeDireccion(window.location.hostname, window.location.search, window.location.hash)
let pedido: Promise<EscuelaDeDireccion> | null = null

/**
 * ¿La dirección trae escuela (<subdominio>.edugrid.mx o ?escuela=)? Mensaje 35: con escuela, la raíz abre
 * su inicio de sesión; sin ella (edugrid.mx pelado, www, vistas previas, localhost), la página de inicio pública.
 */
export const hayEscuelaEnDireccion = (): boolean => inicial !== null

function resolver(subdominio: string): Promise<EscuelaDeDireccion> {
  pedido ??= cuentaApi
    .escuela(subdominio)
    .then((r): EscuelaDeDireccion => ({ estado: 'existe', subdominio, nombre: r.nombre, branding: r.branding }))
    .catch((e: unknown): EscuelaDeDireccion => {
      pedido = null
      if (typeof e === 'object' && e !== null && (e as { estado?: number }).estado === 404) return { estado: 'no-existe', subdominio }
      return { estado: 'error', subdominio, mensaje: e instanceof Error ? e.message : 'No se pudo revisar la dirección.' }
    })
  return pedido
}

/**
 * En edugrid.mx, www, vistas previas sin ?escuela= y localhost devuelve «ninguna»: todo sigue como antes.
 * Con subdominio, lo resuelve con la API (solo por subdominio) y dice si la escuela existe.
 */
export function useEscuelaDeDireccion(): EscuelaDeDireccion {
  const [e, setE] = useState<EscuelaDeDireccion>(inicial && hayServidor() ? { estado: 'cargando', subdominio: inicial } : { estado: 'ninguna' })
  useEffect(() => {
    if (e.estado !== 'cargando') return
    let vivo = true
    void resolver(e.subdominio).then((r) => vivo && setE(r))
    return () => {
      vivo = false
    }
  }, [e])
  return e
}
