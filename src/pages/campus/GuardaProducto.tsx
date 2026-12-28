// Mensaje 96: aparte de CampusPage, porque esta guarda va en todas las pantallas con sesión y el aula no.
import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { Icon } from '../../components/Icon'
import { LinkButton } from '../../components/ui'
import { homeFor } from '../../layout/nav'
import { incluyeCampus, RUTA_CAMPUS, RUTA_USUARIOS_CAMPUS, rutaPermitida } from '../../lib/productos'
import { useStore } from '../../state/context'

/** Estado de navegación con el que se llega al Campus desde una ruta de gestión (escuela con solo campus). */
export interface EstadoCampus {
  rechazada?: string
}

/** Escuela sin campus contratado que abre la pestaña por su dirección: aviso claro, sin aula. */
function SinCampus() {
  const { session, log } = useStore()
  const anotado = useRef(false)
  useEffect(() => {
    if (anotado.current || !session) return
    anotado.current = true
    void log({ action: 'Acceso denegado', detail: 'Intentó abrir el Campus sin tenerlo contratado', kind: 'denegado' })
  }, [log, session])
  if (!session) return null
  const esDireccion = session.role === 'admin' && !session.permisos
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center" data-sin-campus>
      <span className="rounded-full bg-surface-2 p-4 text-muted">
        <Icon name="campus" size={28} />
      </span>
      <h1 className="text-xl font-bold text-heading">Tu escuela no tiene el campus virtual</h1>
      <p className="text-muted">
        {esDireccion
          ? 'El campus virtual es un complemento opcional de $3.50 por alumno al mes, IVA incluido. Puedes añadirlo desde Suscripción.'
          : 'El campus virtual no está contratado en tu escuela. Si lo necesitas, coméntalo con la dirección.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {esDireccion && <LinkButton to="/admin/suscripcion" icon="tarjeta">Ver suscripción</LinkButton>}
        <LinkButton to={homeFor(session)} variant={esDireccion ? 'secundario' : 'primario'}>Volver a mi inicio</LinkButton>
      </div>
    </div>
  )
}

/**
 * Mensaje 48 (T4): las rutas siguen el derecho de la escuela, no solo el menú.
 *   - Sin campus contratado, `#/modulo/campus` muestra un aviso (no el aula). En la demo pública (sin cuenta)
 *     el aula del Mensaje 47 ya muestra que el campus es solo para la escuela, así que esa ruta pasa tal cual.
 *   - Con solo campus, cualquier ruta de gestión manda al Campus con un aviso claro.
 */
export function GuardaProducto() {
  const { session } = useStore()
  const { pathname } = useLocation()
  if (!session || rutaPermitida(session.producto, pathname)) return <Outlet />
  // Mensaje 52: «Usuarios del campus» es solo para escuelas con solo el campus; con gestión, su lista es Alumnado.
  if (pathname === RUTA_USUARIOS_CAMPUS || pathname.startsWith(`${RUTA_USUARIOS_CAMPUS}/`)) return <Navigate to={homeFor(session)} replace />
  const esCampus = pathname === RUTA_CAMPUS || pathname.startsWith(`${RUTA_CAMPUS}/`)
  if (esCampus) return session.conCuenta ? <SinCampus /> : <Outlet />
  if (incluyeCampus(session.producto)) return <Navigate to={RUTA_CAMPUS} replace state={{ rechazada: pathname } satisfies EstadoCampus} />
  return <Navigate to={homeFor(session)} replace />
}
