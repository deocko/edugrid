import { Fragment, type ReactNode } from 'react'
import { DURACION_MS, type Carrusel } from './useCarrusel'

/**
 * Vista y pista del carrusel. `diapositiva(i, actual)` dibuja cada casilla (ancho completo, sin encogerse);
 * `clave(i)` identifica el elemento para que la imagen no se vuelva a cargar cuando cambia de casilla.
 */
export function PistaCarrusel({ c, className, clave, diapositiva }: { c: Carrusel; className: string; clave: (i: number) => string; diapositiva: (i: number, actual: boolean) => ReactNode }) {
  return (
    <div ref={c.vista} className={`cursor-grab touch-pan-y overflow-hidden select-none active:cursor-grabbing ${className}`} {...c.eventos} data-carrusel-vista>
      <div
        className="flex"
        style={{
          transform: `translateX(${c.posicion})`,
          transition: c.animando ? `transform ${DURACION_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)` : 'none',
        }}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget) c.alTerminarTransicion()
        }}
        data-carrusel-pista
      >
        {c.casillas.map((i, k) => (
          // Si la misma casilla aparece dos veces (salto a un elemento no contiguo), la segunda lleva otra clave.
          <Fragment key={c.casillas.indexOf(i) === k ? clave(i) : `${clave(i)}-${k}`}>{diapositiva(i, k === 1)}</Fragment>
        ))}
      </div>
    </div>
  )
}

