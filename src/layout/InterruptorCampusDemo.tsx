import { Link, useLocation, useNavigate } from 'react-router'
import { Switch } from '../components/ui'
import { RUTA_CAMPUS } from '../lib/productos'
import { useIdioma } from '../lib/idioma'
import { useStore } from '../state/context'
import { homeFor } from './nav'

/**
 * Mensaje 53: interruptor «Campus virtual» de la demo pública, debajo de la franja DEMO del encabezado (los 4
 * perfiles, celular y escritorio). Cambia solo el producto de la sesión demo entre «Gestión escolar» y «Gestión
 * escolar + campus virtual». Con una cuenta real no existe.
 */
export function InterruptorCampusDemo() {
  const { esDemo, session, campusDemo, cambiarCampusDemo } = useStore()
  const { t } = useIdioma()
  const tx = t.panel.campusDemo
  const { pathname } = useLocation()
  const navigate = useNavigate()
  if (!esDemo || !session) return null
  const enCampus = pathname === RUTA_CAMPUS || pathname.startsWith(`${RUTA_CAMPUS}/`)
  const cambiar = (prendido: boolean) => {
    cambiarCampusDemo(prendido)
    // Al apagarlo dentro del aula se vuelve al inicio del perfil (la demo de siempre).
    if (!prendido && enCampus) navigate(homeFor(session), { replace: true })
  }
  return (
    <div className="border-t border-warning/30 bg-warning-bg px-3 sm:px-4" data-interruptor-campus-demo={campusDemo ? 'activado' : 'desactivado'}>
      <div className="mx-auto flex max-w-6xl justify-center">
        <Switch
          checked={campusDemo}
          onChange={cambiar}
          label={<span className="font-semibold text-heading">{tx.etiqueta(campusDemo)}</span>}
          description={
            <span className="text-ink">
              {tx.explica}
              {campusDemo && !enCampus && (
                <>
                  {' '}
                  <Link to={RUTA_CAMPUS} className="font-semibold whitespace-nowrap text-link underline" data-abrir-campus-demo>
                    {tx.abrir}
                  </Link>
                </>
              )}
            </span>
          }
          icons={{ off: 'campus', on: 'campus' }}
          className="py-0.5"
        />
      </div>
    </div>
  )
}
