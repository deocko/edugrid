import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { esencialesDe } from '../lib/esenciales'
import { useIdioma } from '../lib/idioma'
import { useApp } from '../state/context'
import { MenuAgrupado } from './MenuAgrupado'
import { barraSencilla, homeFor, hubFor } from './nav'
import type { ComponentProps } from 'react'

/**
 * Mensaje 88 — menú del modo sencillo (barra lateral y menú deslizable): inicio, lo esencial del perfil y ajustes.
 * «Ver todo» abre ahí mismo el menú completo de siempre.
 */
export function MenuSencillo(props: ComponentProps<typeof MenuAgrupado>) {
  const { db, session } = useApp()
  const { t } = useIdioma()
  const tx = t.panel.sencillo
  const { pathname, search } = useLocation()
  const [todo, setTodo] = useState(false)
  const inicio = homeFor(session)
  const hub = hubFor(session, t.panel)
  const primero = barraSencilla(session, t.panel).find((i) => i.to === inicio)
  const items: { to: string; label: string; icon: IconName }[] = [
    ...(primero ? [primero] : []),
    ...esencialesDe(db, session).flatMap((e) => (e.to && e.to !== inicio ? [{ to: e.to, icon: e.icon, label: e.hijo ? `${tx.botones[e.id]} · ${e.hijo.nombre}` : tx.botones[e.id] }] : [])),
    { to: hub.to, label: hub.label, icon: hub.ajustes ? 'ajustes' : 'menu' },
  ]
  const panel = `${props.idBase}-menu-completo`
  return (
    <div data-menu-sencillo={props.idBase}>
      <ul className="space-y-1">
        {items.map((i) => {
          const activa = i.to.includes('?') ? `${pathname}${search}` === i.to : pathname === i.to || (i.to !== inicio && pathname.startsWith(`${i.to}/`))
          const n = props.contadores?.[i.to] ?? 0
          return (
            <li key={i.to}>
              <Link
                to={i.to}
                onClick={props.alNavegar}
                aria-current={activa ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-base font-semibold no-underline ${activa ? 'bg-primary text-nav-active' : 'text-menu-ink hover:bg-menu-hover hover:text-menu-strong'}`}
              >
                <Icon name={i.icon} size={24} />
                <span className="min-w-0 flex-1">{i.label}</span>
                {n > 0 && (
                  <span className="min-w-6 rounded-full bg-cyan px-1.5 text-center text-sm font-bold text-navy">
                    <span aria-hidden="true">{n}</span>
                    <span className="sr-only">, {t.panel.sinLeer(n)}</span>
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        aria-expanded={todo}
        aria-controls={panel}
        onClick={() => setTodo(!todo)}
        className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-menu-strong ring-1 ring-menu-control hover:bg-menu-hover"
        data-menu-ver-todo
      >
        <Icon name="abajo" size={20} className={todo ? 'rotate-180' : ''} />
        {todo ? tx.verMenos : tx.verTodo}
      </button>
      <div id={panel} hidden={!todo} className="mt-3">
        {todo && <MenuAgrupado {...props} />}
      </div>
    </div>
  )
}
