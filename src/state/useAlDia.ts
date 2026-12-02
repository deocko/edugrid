import { useCallback, useEffect } from 'react'
import { useApp } from './context'

/**
 * E3: vuelve a leer algo al abrir la vista, cada `cadaMs` mientras está abierta y al regresar
 * a la pestaña o a la ventana. Así lo que otra persona hizo (aprobar un depósito, aceptar una
 * invitación, pagar) se ve en esta pantalla sin recargar.
 */
export function useAlDia(traer: () => void, cadaMs = 10_000) {
  useEffect(() => {
    traer()
    const cada = window.setInterval(() => document.visibilityState !== 'hidden' && traer(), cadaMs)
    const alVolver = () => document.visibilityState === 'visible' && traer()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', traer)
    return () => {
      window.clearInterval(cada)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', traer)
    }
  }, [traer, cadaMs])
}

/** Los datos de la escuela al día en esta vista (solo con base de datos en línea; en el navegador no hace falta). */
export function useDatosAlDia(cadaMs = 10_000) {
  const { repo } = useApp()
  const traer = useCallback(() => void repo.actualizar?.().catch(() => undefined), [repo])
  useAlDia(traer, cadaMs)
}
