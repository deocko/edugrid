import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { SubjectColor } from '../data/types'
import { Icon, type IconName } from './Icon'

export interface AccesoRapido {
  /** Ruta que abre (si no hay ruta, `onClick`). */
  to?: string
  onClick?: () => void
  icon: IconName
  /** Tono pastel: la misma paleta accesible de las materias. */
  color: SubjectColor
  label: string
  description?: ReactNode
  /** Dato destacado de la tarjeta grande (siguiente clase, pendientes, promedio…). */
  valor?: ReactNode
  /** Contador (sin leer, pendientes) junto al nombre. */
  contador?: number
  contadorLabel?: string
}

/**
 * Mensaje 32: accesos rápidos de los tableros de docente, familia y alumno. Cada tarjeta enlaza a una ruta que ya existe.
 * `grande`: tarjetas grandes y coloridas del alumno, con un dato destacado.
 */
export function AccesosRapidos({ titulo, items, grande = false, className = '' }: { titulo: string; items: AccesoRapido[]; grande?: boolean; className?: string }) {
  return (
    <section aria-label={titulo} className={className} data-accesos-rapidos>
      <h2 className="mb-2 text-sm font-bold text-muted">{titulo}</h2>
      <ul className={`grid grid-cols-2 gap-3 ${grande ? 'xl:grid-cols-4' : 'lg:grid-cols-4'}`}>
        {items.map((it) => {
          const clase = `subj-${it.color} group relative isolate flex h-full overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--s)_24%,var(--c-line))] bg-[var(--s-card)] text-left no-underline shadow-sm transition hover:shadow-md hover:ring-1 hover:ring-[var(--s)] ${
            grande ? 'min-h-44 flex-col p-4 sm:p-5' : 'items-center gap-3 p-3 sm:p-4'
          }`
          const contenido = (
            <>
              {grande && (
                <span aria-hidden="true" className="pointer-events-none absolute -right-5 -bottom-5 -z-10 rotate-12 text-[var(--s)] opacity-[0.13] dark:opacity-[0.18]">
                  <Icon name={it.icon} size={120} />
                </span>
              )}
              <span className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-surface text-[var(--s-ink)] shadow-sm ring-1 ring-[color-mix(in_srgb,var(--s)_28%,transparent)] ${grande ? 'size-12' : 'size-11'}`}>
                <Icon name={it.icon} size={grande ? 24 : 22} />
              </span>
              <span className={`min-w-0 ${grande ? 'mt-3 flex flex-1 flex-col' : 'flex-1'}`}>
                <span className={`flex items-center gap-2 font-bold text-heading ${grande ? 'text-lg' : 'text-base'}`}>
                  <span className="min-w-0">{it.label}</span>
                  {!!it.contador && it.contador > 0 && (
                    <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--s-ink)] px-1.5 text-xs font-bold text-surface">
                      <span aria-hidden="true">{it.contador}</span>
                      {it.contadorLabel && <span className="sr-only">{it.contadorLabel}</span>}
                    </span>
                  )}
                </span>
                {grande && it.valor !== undefined && <span className="mt-1 block text-[var(--s-ink)]">{it.valor}</span>}
                {it.description && <span className={`block text-sm text-muted ${grande ? 'mt-auto pt-2' : ''}`}>{it.description}</span>}
              </span>
              {!grande && <Icon name="derecha" size={18} className="hidden text-muted group-hover:text-link sm:block" />}
            </>
          )
          return (
            <li key={it.label}>
              {it.to ? (
                <Link to={it.to} className={clase}>
                  {contenido}
                </Link>
              ) : (
                <button type="button" onClick={it.onClick} className={`${clase} w-full`}>
                  {contenido}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
