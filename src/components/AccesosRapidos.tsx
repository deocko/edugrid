import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { SubjectColor } from '../data/types'
import { estaEnBarra } from '../layout/nav'
import { useVista } from '../lib/modoSencillo'
import { useApp } from '../state/context'
import { Icon, type IconName } from './Icon'

export interface AccesoRapido {
  /** Ruta que abre. */
  to: string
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
 * Mensaje 32: accesos rápidos de los tableros de docente y alumno. Cada tarjeta enlaza a una ruta que ya existe.
 * Familia no los lleva (Mensaje 93): los mismos destinos ya están en la barra de abajo y en el menú.
 * Mensaje 101: lo que ya está en la barra de abajo de la vista actual (completa o sencilla) no se repite aquí.
 * `grande`: tarjetas grandes y coloridas del alumno, con un dato destacado.
 */
export function AccesosRapidos({ titulo, items: todos, grande = false, className = '' }: { titulo: string; items: AccesoRapido[]; grande?: boolean; className?: string }) {
  const { session } = useApp()
  const { sencillo } = useVista()
  const items = todos.filter((it) => !estaEnBarra(session, sencillo, it.to))
  if (items.length === 0) return null
  return (
    <section aria-label={titulo} className={className} data-accesos-rapidos>
      <h2 className="mb-2 text-sm font-bold text-muted">{titulo}</h2>
      <ul className={`grid grid-cols-2 gap-3 ${items.length > 2 ? 'amplio:grid-cols-4' : ''}`}>
        {items.map((it) => {
          const clase = `subj-${it.color} group relative isolate flex h-full overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--s)_24%,var(--c-line))] bg-[var(--s-card)] text-left no-underline shadow-sm transition hover:shadow-md hover:ring-1 hover:ring-[var(--s)] ${
            grande ? 'min-h-44 flex-col p-3 min-[421px]:p-4 sm:p-5' : 'flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4 amplio:gap-2 amplio:p-3 ancho:gap-3 ancho:p-4'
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
                <span className={`flex items-center gap-2 font-bold text-heading ${grande ? 'text-lg max-[420px]:text-base max-[375px]:text-sm' : 'text-base max-[420px]:text-[0.9375rem]'}`}>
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
              {!grande && <Icon name="derecha" size={18} className="hidden text-muted group-hover:text-link sm:block amplio:hidden ancho:block" />}
            </>
          )
          return (
            <li key={it.label}>
              <Link to={it.to} className={clase}>
                {contenido}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
