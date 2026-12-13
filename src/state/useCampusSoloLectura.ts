import { campusSoloLectura } from '../lib/campusPrueba'
import { useStore } from './context'

/** Mensaje 54: ¿el campus de la cuenta está en solo lectura? (la prueba de 30 días venció sin campus pagado) */
export function useCampusSoloLectura(): boolean {
  const { cuenta } = useStore()
  return campusSoloLectura(cuenta)
}
