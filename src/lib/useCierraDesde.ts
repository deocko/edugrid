import { useEffect, useRef } from 'react'

/**
 * Mensaje 98: cierra una ventana que solo existe en pantallas angostas cuando la pantalla llega a `consulta` (girar la
 * tableta, agrandar la ventana). Oculta por CSS pero abierta, seguiría bloqueando todo lo demás.
 */
export function useCierraDesde(consulta: string, cerrar: () => void) {
  const ultimo = useRef(cerrar)
  useEffect(() => {
    ultimo.current = cerrar
  })
  useEffect(() => {
    const medio = window.matchMedia(consulta)
    const alCambiar = () => medio.matches && ultimo.current()
    medio.addEventListener('change', alCambiar)
    return () => medio.removeEventListener('change', alCambiar)
  }, [consulta])
}
