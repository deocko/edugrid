// Mensaje 80: logotipo animado (páginas públicas y acceso). El cubo se traza de un solo movimiento, como una «e»
// escrita a mano, y después suben las letras. No deforma ni recolorea el arte: los trazos solo son máscaras que lo
// descubren, y al terminar queda el <Logo> de siempre. Sin movimiento (sistema o panel) se ve completo desde el inicio.
import { useEffect, useId, useState, type CSSProperties } from 'react'
import { Logo } from './Logo'
import { ISO_GRAY_D, ISO_NAVY_D, LOGO_CYAN, LOGO_CYAN_D, LOGO_GRAY, LOGO_NAVY, LOGO_NAVY_D, LOGO_VIEWBOX } from './logoPaths'

/** Lo que dura toda la animación; los tiempos de cada trazo están en index.css (.logo-animado). */
const DURACION_MS = 2450

type Lugar = 'publico' | 'acceso'

/** Cuándo empezó en cada lugar: se anima una sola vez por visita, aunque el encabezado se vuelva a montar. */
const inicio: Partial<Record<Lugar, number>> = {}

// El inicio ya viene escrito en el HTML (prerender) y su logo empieza a dibujarse antes de que React monte: se anota
// cuánto lleva, para seguir desde ahí en vez de volver a empezar. Si ya terminó (carga lenta), no se repite.
if (typeof document !== 'undefined') {
  const escrito = document.querySelector('#root [data-logo-animado]')
  if (escrito?.getClientRects().length) {
    const lleva = escrito.getAnimations?.({ subtree: true })[0]?.currentTime
    inicio.publico = performance.now() - (typeof lleva === 'number' ? lleva : DURACION_MS)
  }
}

function transcurrido(lugar: Lugar): number {
  if (typeof document === 'undefined') return 0
  const ahora = performance.now()
  inicio[lugar] ??= ahora
  return ahora - inicio[lugar]
}

// Cada letra con su hueco, a partir de los trazos originales: E, D, U (marino) y G, R, I, D (turquesa).
const trazos = (d: string) => d.match(/M[^M]+/g) ?? []
const [, E, D1, U, huecoD1] = trazos(LOGO_NAVY_D)
const [G, R, I, D2, huecoR, huecoD2] = trazos(LOGO_CYAN_D)
const LETRAS = [
  { d: E, marino: true },
  { d: `${D1}${huecoD1}`, marino: true },
  { d: U, marino: true },
  { d: G, marino: false },
  { d: `${R}${huecoR}`, marino: false },
  { d: I, marino: false },
  { d: `${D2}${huecoD2}`, marino: false },
]

export function LogoAnimado({ height = 36, lugar }: { height?: number; lugar: Lugar }) {
  const id = useId()
  const [desde] = useState(() => transcurrido(lugar))
  const [listo, setListo] = useState(desde >= DURACION_MS)
  useEffect(() => {
    if (listo) return
    const espera = window.setTimeout(() => setListo(true), DURACION_MS - desde)
    return () => window.clearTimeout(espera)
  }, [desde, listo])

  if (listo) return <Logo height={height} tone="auto" />

  const area = { maskUnits: 'userSpaceOnUse', x: -20, y: -20, width: 520, height: 550 } as const
  return (
    <svg
      className="logo-animado"
      style={desde > 0 ? ({ '--logo-desde': `${-Math.round(desde)}ms` } as CSSProperties) : undefined}
      width={(height * LOGO_VIEWBOX.w) / LOGO_VIEWBOX.h}
      height={height}
      viewBox={`0 0 ${LOGO_VIEWBOX.w} ${LOGO_VIEWBOX.h}`}
      role="img"
      aria-label="EDUGRID"
      data-logo-animado
    >
      <defs>
        <mask id={`${id}gris`} {...area}>
          <path className="trazo trazo-barra" pathLength={1} d="M-30 137L262 308" />
        </mask>
        <mask id={`${id}marino`} {...area}>
          {/* El marino que va debajo de la barra gris (se asoma como filo en el arte original). */}
          <path className="trazo trazo-barra trazo-filo" pathLength={1} d="M-28 133L264 304" />
          <path className="trazo trazo-arriba" pathLength={1} d="M226.6 321.3L406.6 208.3A50 50 0 0 0 405.3 122.8L270.3 43.8A50 50 0 0 0 218.5 44.6L13.5 172.6" />
          <path className="trazo trazo-abajo" pathLength={1} d="M70.0 195.0L70.0 332.0A50 50 0 0 0 94.3 374.9L224.3 452.9A50 50 0 0 0 276.5 452.4L516.5 302.4" />
        </mask>
        <clipPath id={`${id}letras`}>
          <rect x={500} y={138} width={1370} height={234} />
        </clipPath>
      </defs>
      <g mask={`url(#${id}marino)`}>
        <path fill={LOGO_NAVY} className="dark:fill-white" fillRule="evenodd" d={ISO_NAVY_D} />
      </g>
      <g mask={`url(#${id}gris)`}>
        <path fill={LOGO_GRAY} fillRule="evenodd" d={ISO_GRAY_D} />
      </g>
      <g clipPath={`url(#${id}letras)`}>
        {LETRAS.map(({ d, marino }, i) => (
          <path
            key={i}
            fill={marino ? LOGO_NAVY : LOGO_CYAN}
            className={marino ? 'letra dark:fill-white' : 'letra'}
            style={{ '--letra': i } as CSSProperties}
            fillRule="evenodd"
            d={d}
          />
        ))}
      </g>
    </svg>
  )
}
