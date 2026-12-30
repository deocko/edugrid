import type { HeaderArt as Art } from '../layout/headerArt'
import { IconoCaja } from './Icon'

/**
 * Ilustración decorativa del encabezado: formas planas en un tono del sólido de la sección, con su ícono en grande
 * dentro de un contenedor claro (Mensaje 108). Es solo decoración (aria-hidden).
 */
export function HeaderArt({ art, sencilla = false }: { art: Art; sencilla?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
      {!sencilla && (
        <svg className="absolute -right-10 -bottom-12 h-[150%] w-auto sm:-right-4" viewBox="0 0 260 220" fill="var(--r-forma)">
          <circle cx="160" cy="120" r="96" opacity="0.07" />
          <circle cx="160" cy="120" r="66" opacity="0.08" />
          <circle cx="58" cy="50" r="22" opacity="0.1" />
          <rect x="18" y="138" width="54" height="54" rx="16" transform="rotate(-14 45 165)" opacity="0.08" />
        </svg>
      )}
      <div className="absolute top-1/2 right-6 hidden -translate-y-1/2 sm:right-16 sm:block">
        <div className="relative" data-icono-principal>
          <IconoCaja tipo="clara" name={art.icon} size={68} medida="size-26" className="-rotate-6" />
          <span className="absolute -bottom-3 -left-7 rounded-[30%] ring-4 ring-[var(--r)]">
            <IconoCaja tipo="clara" name={art.accent} size={28} medida="size-12" className="rotate-6" />
          </span>
        </div>
      </div>
      <div className="absolute top-1/2 left-3.5 -translate-y-1/2 sm:hidden" data-icono-principal>
        <IconoCaja tipo="clara" name={art.icon} size={32} medida="size-12" />
      </div>
    </div>
  )
}
