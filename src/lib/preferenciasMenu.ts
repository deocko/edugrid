// Mensaje 32: preferencias del menú guardadas en este navegador, por usuario (sin migración):
// modo compacto de la barra lateral y el último grupo que la persona dejó abierto.
import type { GrupoMenu } from './idiomaPanel'

const leer = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const escribir = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    // Sin almacenamiento (modo privado): la preferencia dura lo que la sesión de la pestaña.
  }
}

const claveCompacto = (usuario: string) => `edugrid.menu.compacto.${usuario}`
const claveGrupo = (usuario: string) => `edugrid.menu.grupo.${usuario}`

export const leerCompacto = (usuario: string) => leer(claveCompacto(usuario)) === '1'
export const guardarCompacto = (usuario: string, compacto: boolean) => escribir(claveCompacto(usuario), compacto ? '1' : null)

/** Último grupo abierto («» = la persona los cerró todos). */
export const leerGrupo = (usuario: string): GrupoMenu | '' | null => leer(claveGrupo(usuario)) as GrupoMenu | '' | null
export const guardarGrupo = (usuario: string, grupo: GrupoMenu | null) => escribir(claveGrupo(usuario), grupo ?? '')
