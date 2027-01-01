// Mensaje 118: tarjetas como pestañas encimadas. Aquí van las reglas de la pila (cuántas pilas, qué tarjeta va al frente);
// el dibujo está en components/Pila.tsx y los estilos, en components/Pila.css.
// Mensaje 120: y las de las otras vistas de tarjetas; el carrusel se dibuja en components/Tira.tsx y Tira.css.
import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react'
import type { IconName } from '../components/Icon'
import type { Appearance } from '../data/types'
import { useStore } from '../state/context'
import { appearanceOf } from './appearance'

export type VistaTarjetas = Appearance['vistaTarjetas']
/** Cómo se acomodan las tarjetas de una pantalla. «Mixta» se resuelve en una de estas. */
export type Acomodo = Exclude<VistaTarjetas, 'mixta'>

/** Las pilas que son el inicio de un perfil, en vista completa y en modo sencillo. Las demás son listados. */
const DE_INICIO = ['inicio', 'esencial']

/** «Mixta»: encimadas en los inicios, donde se ve de un vistazo todo lo que hay; deslizables en los listados, que son largos. */
export const acomodoDe = (vista: VistaTarjetas, pila: string): Acomodo => (vista !== 'mixta' ? vista : DE_INICIO.includes(pila) ? 'encimadas' : 'deslizables')

/** El acomodo que eligió la escuela para una pila (Configuración → Marca → «Vista de tarjetas»). */
export function useAcomodo(pila: string): Acomodo {
  const { db } = useStore()
  return db ? acomodoDe(appearanceOf(db.meta).vistaTarjetas, pila) : 'normales'
}

/** Una tarjeta con lo que se dice de ella cuando no está al frente. */
export interface Tarjeta {
  id: string
  titulo: string
  icono: IconName
  dato?: ReactNode
  color?: string
  tono?: 'solida' | 'seccion'
  extra?: boolean
  /** Título de la sección a la que pertenece; sin él, el de su pila. */
  seccion?: string
  datos?: Record<`data-${string}`, string>
  nodo: ReactElement
}

/** Con más pestañas encimadas, la tarjeta del frente quedaría fuera de la pantalla de un celular. */
export const MAXIMO_POR_PILA = 6

/**
 * Cuántas tarjetas lleva cada pila, en el orden de siempre. En pantallas anchas hay una pila por columna; una lista larga
 * se reparte en varias pilas y siempre en renglones completos. Ninguna pila se queda con una sola tarjeta si hay más.
 */
export function repartir(total: number, columnas: number): number[] {
  if (total <= 0) return []
  const minimo = Math.ceil(total / MAXIMO_POR_PILA)
  const cols = Math.max(1, Math.min(columnas, Math.floor(total / 2)))
  const pilas = Math.min(Math.ceil(Math.max(minimo, cols) / cols) * cols, Math.max(1, Math.floor(total / 2)))
  return Array.from({ length: pilas }, (_, i) => Math.floor(total / pilas) + (i < total % pilas ? 1 : 0))
}

/** Tarjetas por carrusel: con más, llegar a las últimas deslizando sería muy largo. */
export const MAXIMO_POR_TIRA = 8

/** Cuántas tarjetas lleva cada carrusel, parejos y en el orden de siempre. */
export function repartirTiras(total: number): number[] {
  const tiras = Math.ceil(total / MAXIMO_POR_TIRA)
  return Array.from({ length: tiras }, (_, i) => Math.floor(total / tiras) + (i < total % tiras ? 1 : 0))
}

/** Tarjetas seguidas con el mismo título de sección, en el orden de siempre. Una sección nunca se mezcla con otra. */
export function porSeccion<T extends { seccion?: string }>(tarjetas: readonly T[]): { titulo?: string; tarjetas: T[] }[] {
  const secciones: { titulo?: string; tarjetas: T[] }[] = []
  for (const t of tarjetas) {
    const ultima = secciones.at(-1)
    if (ultima && ultima.titulo === t.seccion) ultima.tarjetas.push(t)
    else secciones.push({ titulo: t.seccion, tarjetas: [t] })
  }
  return secciones
}

/** Lo último que se trajo al frente va primero. Sin elección, al frente está la primera tarjeta de la pila. */
export const alFrente = (ids: readonly string[], recientes: readonly string[]): string | undefined => recientes.find((id) => ids.includes(id)) ?? ids[0]

/** Tarjeta al frente de cada pantalla, por persona. Solo en memoria de esta pestaña, como lo demás que se recuerda al volver. */
const recordadas = new Map<string, string[]>()
export const recientesDe = (clave: string): string[] => recordadas.get(clave) ?? []
export const recordarFrente = (clave: string, recientes: string[]) => {
  recordadas.set(clave, recientes.slice(0, 60))
}

/** Columnas de cada pantalla: al volver se dibuja igual desde el principio, y el foco puede regresar a su tarjeta. */
export const columnasDe = new Map<string, number>()

const TOCABLE = 'a[href], button, input, select, textarea, summary, [tabindex]'
export const sinMovimiento = () => document.documentElement.classList.contains('a11y-sin-movimiento') || matchMedia('(prefers-reduced-motion: reduce)').matches
/** Lo que se puede usar dentro de una tarjeta, en orden. */
export const controlesDe = (li: Element) => [...li.querySelectorAll<HTMLElement>(`:scope > .pila-cuerpo :is(${TOCABLE})`)].filter((e) => e.tabIndex >= 0 && !e.matches(':disabled'))
/** Qué sigue con la tarjeta ya al frente: abrirla, elegir entre varios enlaces o botones, o nada si solo informa. */
export type Abre = 'una' | 'varias' | 'nada'
export const abreDe = (li: Element): Abre => (['nada', 'una'] as const)[controlesDe(li).length] ?? 'varias'

/** Una tarjeta que solo informa no recibe el foco: se le da, para traerla al frente con el teclado. */
export function useSoloInforman(lista: RefObject<HTMLElement | null>, tarjetas: Tarjeta[]): string[] {
  const [informan, setInforman] = useState('')
  const ids = tarjetas.map((t) => t.id).join('\n')
  useLayoutEffect(() => {
    if (lista.current) setInforman([...lista.current.children].map((li) => (li.firstElementChild?.querySelector(TOCABLE) ? '' : '1')).join())
  }, [lista, ids])
  return informan.split(',')
}

/** ¿Hay un dedo o cursor presionando? El foco y el clic de un toque llegan justo después de soltar. */
export function usePuntero() {
  const conPuntero = useRef(false)
  const alPresionar = () => {
    conPuntero.current = true
    const soltar = () => {
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      window.setTimeout(() => (conPuntero.current = false), 400)
    }
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }
  return { conPuntero, alPresionar }
}
