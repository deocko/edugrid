import { createElement, lazy, useState, type ComponentType } from 'react'

// Mensaje 72: las pantallas se descargan al abrirlas; mientras llega una pantalla se ve «Cargando…».
// Si se publicó una versión nueva con la app abierta, el archivo viejo de la pantalla ya no existe: se recarga la
// página una sola vez (con la versión nueva); si vuelve a fallar, se muestra el error.
const CLAVE_RECARGA = 'edugrid.recarga-pantalla'

/** Una pantalla que se descarga al abrirla y que se puede pedir antes con `precargar`. */
export type Perezosa<C> = C & { precargar: () => Promise<void> }
type Componente = ComponentType<Record<string, unknown>>

export function perezosa<M extends Record<string, unknown>, K extends keyof M & string>(cargar: () => Promise<M>, nombre: K): Perezosa<M[K]> {
  let lista: Componente | null = null
  const traer = async () => (lista = (await cargar())[nombre] as Componente)
  const AlAbrir = lazy(async () => {
    try {
      const pantalla = await traer()
      try {
        sessionStorage.removeItem(CLAVE_RECARGA)
      } catch {
        // sin almacenamiento de sesión
      }
      return { default: pantalla }
    } catch (e) {
      let yaRecargo = true
      try {
        yaRecargo = sessionStorage.getItem(CLAVE_RECARGA) === location.href
        sessionStorage.setItem(CLAVE_RECARGA, location.href)
      } catch {
        // sin almacenamiento de sesión: no se arriesga un ciclo de recargas
      }
      if (yaRecargo) throw e
      location.reload()
      return new Promise<never>(() => undefined)
    }
  })
  // Mensaje 96: si ya se descargó, se dibuja directo, sin pasar por «Cargando…» (React.lazy siempre espera un turno).
  // Se decide una vez por montaje: cambiar de componente a medio camino borraría lo capturado en la pantalla.
  function Pantalla(props: Record<string, unknown>) {
    const [Actual] = useState<Componente>(() => lista ?? AlAbrir)
    return createElement(Actual, props)
  }
  return Object.assign(Pantalla, { precargar: () => traer().then(() => undefined) }) as unknown as Perezosa<M[K]>
}

/** Pide varias pantallas a la vez. Si alguna falla no pasa nada: se vuelve a pedir al abrirla. */
export const precargarPantallas = (pantallas: { precargar: () => Promise<void> }[]): Promise<void> =>
  Promise.all(pantallas.map((p) => p.precargar().catch(() => undefined))).then(() => undefined)
