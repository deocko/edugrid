import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { puedeIr } from '../lib/destinos'
import { useStore } from '../state/context'
import { Icon } from './Icon'

/**
 * Mensaje 86 — renglón o tarjeta que abre algo: toda su superficie se toca (mínimo 44 px), Enter la activa y el lector
 * de pantalla dice qué abre. Si el perfil no puede abrir ese destino, queda informativa: sin flecha, sin mano y sin efecto.
 */
export function FilaEnlace({ to, children, className = '', flecha = true, abre }: { to: string; children: ReactNode; className?: string; flecha?: boolean; abre?: string }) {
  const { session } = useStore()
  if (!puedeIr(session, to))
    return (
      <div className={`flex min-h-11 items-center gap-2 py-2.5 ${className}`} data-tarjeta-informativa>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    )
  return (
    <Link to={to} className={`group -mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 py-2.5 text-ink no-underline transition hover:bg-surface-2 ${className}`} data-tarjeta={to}>
      <div className="min-w-0 flex-1">
        {abre && <span className="sr-only">{abre}: </span>}
        {children}
      </div>
      {flecha && <Icon name="derecha" size={18} className="shrink-0 text-muted group-hover:text-link" />}
    </Link>
  )
}

/**
 * Título que abre el detalle en una tarjeta que además tiene botones: la zona del enlace cubre toda la tarjeta (el
 * contenedor lleva `tarjeta-tocable`) y los botones quedan encima.
 */
export function TituloEnlace({ to, children, className = '', flecha = true }: { to: string; children: ReactNode; className?: string; flecha?: boolean }) {
  const { session } = useStore()
  if (!puedeIr(session, to)) return <span className={className}>{children}</span>
  return (
    <Link to={to} className={`enlace-tarjeta text-heading no-underline ${className}`} data-tarjeta={to}>
      {children}
      {flecha && <Icon name="derecha" size={16} className="ml-1 inline-block align-[-2px] text-muted" />}
    </Link>
  )
}

/** Renglón del calendario: la fecha a la izquierda; con `to` abre su detalle, sin él es informativo. */
export function FilaCalendario({ to, children }: { to?: string; children: ReactNode }) {
  const contenido = <div className="flex gap-3">{children}</div>
  return to ? <FilaEnlace to={to}>{contenido}</FilaEnlace> : <div className="py-2.5">{contenido}</div>
}
