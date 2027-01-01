import { createContext, useContext } from 'react'
import type { Tarjeta } from './pestanas'

/** Mensaje 122: la tarjeta que se dibuja dentro de una pila o un carrusel; null en cuadrícula, donde se ve como siempre. */
export const EnPila = createContext<Tarjeta | null>(null)
export const useEnPila = () => useContext(EnPila)
