import { useLocation, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { rutaSuperior } from '../lib/destinos'
import { useIdioma } from '../lib/idioma'
import { lugarActual, nombreAnterior } from '../lib/regreso'
import { useApp } from '../state/context'
import { homeFor } from './nav'

/**
 * Mensaje 86 — «Volver» en todas las pantallas menos el inicio. Hace lo mismo que el atrás del navegador (regresa con
 * la posición, los filtros y la pestaña); si la pantalla se abrió por una liga, lleva a la sección de la que cuelga.
 */
export function BotonVolver() {
  const { session } = useApp()
  const { t } = useIdioma()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  if (pathname === homeFor(session)) return null
  const hayAnterior = (lugarActual() ?? 0) > 0
  const nombre = hayAnterior ? nombreAnterior() : undefined
  return (
    <button
      type="button"
      onClick={() => (hayAnterior ? navigate(-1) : navigate(rutaSuperior(session, pathname), { replace: true }))}
      className="no-print mb-1 -ml-2 inline-flex min-h-11 max-w-full min-w-0 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-link hover:bg-info-bg"
      data-volver
    >
      <Icon name="izquierda" size={18} className="shrink-0" />
      <span className="line-clamp-2 text-left leading-tight">{nombre ? t.panel.volverA(nombre) : t.panel.volver}</span>
    </button>
  )
}
