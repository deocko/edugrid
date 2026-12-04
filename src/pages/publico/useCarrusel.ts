import { useCallback, useEffect, useRef, useState, type KeyboardEvent as KeyboardEventReact, type PointerEvent as PointerEventReact } from 'react'

/**
 * Carrusel circular de las páginas públicas (Mensaje 38 para los módulos; Mensaje 39 lo reutiliza para las
 * capturas de cada función). Tres casillas (anterior, actual y siguiente) en una pista que se desliza con el
 * dedo o arrastrando con el mouse —solo el gesto horizontal; el vertical sigue desplazando la página—, con
 * las flechas del teclado y con los controles que ponga cada página. Al terminar la animación avisa con
 * `alLlegar(indice)` (la página navega a su ruta, con historial normal). Sin avance automático.
 */

/** Distancia mínima del gesto para cambiar (o el 20 % del ancho, lo que sea menor). */
const UMBRAL_PX = 50
export const DURACION_MS = 380
// Mensaje 41: también cuando la persona eligió «Reducir movimiento» en el botón de accesibilidad.
const sinMovimiento = () =>
  typeof window !== 'undefined' && (document.documentElement.classList.contains('a11y-sin-movimiento') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** Destino de una animación: a qué elemento va y por qué lado entra (1 = desde la derecha, -1 = desde la izquierda). */
type Destino = { indice: number; lado: 1 | -1 }

export function useCarrusel({ total, indice, alLlegar }: { total: number; indice: number; alLlegar: (indice: number) => void }) {
  const circular = useCallback((i: number) => ((i % total) + total) % total, [total])
  // Arrastre en px (mientras el dedo o el mouse se mueve) y animación en curso.
  const [arrastre, setArrastre] = useState(0)
  const [destino, setDestino] = useState<Destino | null>(null)
  const [regresando, setRegresando] = useState(false)
  const vista = useRef<HTMLDivElement>(null)
  const gesto = useRef<{ x: number; y: number; id: number; eje: 'h' | 'v' | null } | null>(null)
  const temporizador = useRef<number | undefined>(undefined)

  const terminar = useCallback(
    (d: Destino) => {
      window.clearTimeout(temporizador.current)
      setDestino(null)
      setArrastre(0)
      alLlegar(d.indice)
    },
    [alLlegar],
  )

  /** Cambia al elemento `nuevo` animando desde el lado indicado (o sin animación si se pidió menos movimiento). */
  const ir = useCallback(
    (nuevo: number, lado: 1 | -1) => {
      if (indice < 0 || destino) return
      const d: Destino = { indice: circular(nuevo), lado }
      if (d.indice === indice) return
      if (sinMovimiento()) return terminar(d)
      setRegresando(false)
      setDestino(d)
      // Por si el navegador no dispara transitionend (pestaña oculta, etc.).
      temporizador.current = window.setTimeout(() => terminar(d), DURACION_MS + 200)
    },
    [indice, destino, circular, terminar],
  )
  const anterior = useCallback(() => ir(indice - 1, -1), [ir, indice])
  const siguiente = useCallback(() => ir(indice + 1, 1), [ir, indice])

  useEffect(() => () => window.clearTimeout(temporizador.current), [])

  // Flechas del teclado en cualquier parte de la página (salvo dentro de un campo de texto).
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); anterior() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); siguiente() }
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [anterior, siguiente])

  const alBajar = (e: PointerEventReact<HTMLDivElement>) => {
    if (destino || (e.pointerType === 'mouse' && e.button !== 0)) return
    gesto.current = { x: e.clientX, y: e.clientY, id: e.pointerId, eje: null }
    setRegresando(false)
  }
  const alMover = (e: PointerEventReact<HTMLDivElement>) => {
    const g = gesto.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.eje) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      g.eje = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'
      if (g.eje === 'h') e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (g.eje === 'h') setArrastre(dx)
  }
  const alSoltar = (e: PointerEventReact<HTMLDivElement>) => {
    const g = gesto.current
    gesto.current = null
    if (!g || g.id !== e.pointerId || g.eje !== 'h') return
    const dx = e.clientX - g.x
    const ancho = vista.current?.clientWidth ?? 1
    if (Math.abs(dx) >= Math.min(UMBRAL_PX, ancho * 0.2)) {
      if (dx < 0) siguiente()
      else anterior()
    } else {
      // No llegó al mínimo: regresa a su lugar.
      setRegresando(true)
      setArrastre(0)
    }
  }
  /** Inicio/Fin dentro de la región del carrusel: primer y último elemento. */
  const alTeclaRegion = (e: KeyboardEventReact<HTMLElement>) => {
    if (e.key === 'Home') { e.preventDefault(); ir(0, -1) }
    if (e.key === 'End') { e.preventDefault(); ir(total - 1, 1) }
  }

  // Tres casillas: izquierda, actual y derecha. Durante una animación, la casilla del lado de entrada muestra
  // el destino (así funcionan igual los controles que saltan a un elemento no contiguo).
  const izq = destino?.lado === -1 ? destino.indice : circular(indice - 1)
  const der = destino?.lado === 1 ? destino.indice : circular(indice + 1)

  return {
    ir,
    anterior,
    siguiente,
    alTeclaRegion,
    casillas: [izq, indice, der] as const,
    vista,
    eventos: { onPointerDown: alBajar, onPointerMove: alMover, onPointerUp: alSoltar, onPointerCancel: alSoltar },
    posicion: destino ? (destino.lado === 1 ? '-200%' : '0%') : `calc(-100% + ${arrastre}px)`,
    animando: destino !== null || regresando,
    alTerminarTransicion: () => {
      if (destino) terminar(destino)
      else setRegresando(false)
    },
  }
}

export type Carrusel = ReturnType<typeof useCarrusel>

/** Flechas del carrusel. Escritorio: a los lados, a media altura. Celular: pequeñas, junto a los controles de abajo. */
export const FLECHA_LADO =
  'absolute top-1/2 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-heading shadow-lg transition hover:bg-surface-2 focus-visible:outline-heading sm:grid dark:border-white/60 dark:bg-[#101d32]/70 dark:text-white dark:backdrop-blur-sm dark:hover:bg-[#101d32]/90 dark:focus-visible:outline-white'
export const FLECHA_CELULAR =
  'grid size-9 place-items-center rounded-full border border-[#7b8798] text-heading transition hover:bg-surface-2 focus-visible:outline-heading sm:hidden dark:border-white/40 dark:text-white/90 dark:hover:bg-white/10 dark:focus-visible:outline-white'
