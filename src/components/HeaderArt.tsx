import type { HeaderArt as Art } from '../layout/headerArt'
import { IconoGigante } from './Icon'

/**
 * Ilustración decorativa de la tarjeta principal (Mensaje 108, «Mosaico»): el ícono de la sección, enorme, que se sale por la
 * orilla, sobre un círculo del mismo color. Es solo decoración (aria-hidden).
 */
export function HeaderArt({ art }: { art: Art }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <svg className="absolute -top-10 -right-12 size-46 sm:-top-16 sm:-right-10 sm:size-96" viewBox="0 0 100 100" fill="var(--r-forma)">
        <circle cx="50" cy="50" r="50" opacity="0.1" />
      </svg>
      <div className="absolute -right-4 -bottom-3 min-[385px]:-right-5.5 sm:right-8 sm:-bottom-9" data-icono-principal>
        <IconoGigante name={art.icon} size={92} className="size-21 min-[385px]:size-23 sm:size-54" />
      </div>
    </div>
  )
}
