import { Navigate, Outlet, useLocation } from 'react-router'
import { useEffect, useRef } from 'react'
import { LinkButton, Notice } from '../../components/ui'
import { AulaVirtual } from './AulaVirtual'
import { Icon } from '../../components/Icon'
import { homeFor } from '../../layout/nav'
import { destinoCalificaciones, incluyeCampus, RUTA_CAMPUS, RUTA_USUARIOS_CAMPUS, rutaPermitida } from '../../lib/productos'
import { useStore } from '../../state/context'
import { AvisoCampusSoloLectura, BannerCampusPrueba } from '../../components/BannerCampusPrueba'

/** Estado de navegación con el que se llega al Campus desde una ruta de gestión (escuela con solo campus). */
interface EstadoCampus {
  rechazada?: string
}

/**
 * Mensaje 48 — pestaña Campus de cada perfil: es el aula virtual del Mensaje 47 (`AulaVirtual`). Solo añade,
 * arriba, el aviso de las escuelas con solo campus que llegaron aquí desde una ruta de gestión, y marca en el
 * DOM el derecho y hacia dónde van las calificaciones (con gestión + campus las lee el control escolar; con
 * solo campus se quedan en el campus).
 */
export function CampusPage() {
  const { session } = useStore()
  const { state } = useLocation() as { state: EstadoCampus | null }
  if (!session) return null
  return (
    <div className="grid gap-4" data-campus-producto={session.producto ?? 'base'} data-destino-calificaciones={destinoCalificaciones(session.producto)}>
      {state?.rechazada && (
        <div role="status" data-aviso-solo-campus={state.rechazada}>
          <Notice tone="aviso" icon="candado">
            Tu escuela contrató solo el campus virtual. Esa sección es de la gestión escolar (alumnado, calificaciones oficiales, asistencia, pagos, facturación o reportes) y no está incluida, así que te trajimos al Campus.
          </Notice>
        </div>
      )}
      {/* Mensaje 54: días que faltan de la prueba del campus (dirección) y aviso de solo lectura (todos). */}
      <BannerCampusPrueba siempre />
      <AvisoCampusSoloLectura />
      <AulaVirtual />
    </div>
  )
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
