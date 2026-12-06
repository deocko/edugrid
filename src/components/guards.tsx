import { useEffect, useRef, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Role } from '../data/types'
import { useStore } from '../state/context'
import { Icon } from './Icon'
import { LinkButton } from './ui'
import { homeFor } from '../layout/nav'
import { puedeAbrir, reglaDeRuta } from '../lib/roles'

export function AccessDenied({ detail }: { detail: string }) {
  const { log, session } = useStore()
  const logged = useRef(false)
  useEffect(() => {
    if (logged.current || !session) return
    logged.current = true
    void log({ action: 'Acceso denegado', detail, kind: 'denegado' })
  }, [detail, log, session])
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <span className="rounded-full bg-danger-bg p-4 text-danger">
        <Icon name="candado" size={28} />
      </span>
      <h1 className="text-xl font-bold text-heading">No tienes acceso a esta información</h1>
      <p className="text-muted">Por seguridad, cada cuenta solo puede ver lo que le corresponde. Este intento quedó registrado en la bitácora.</p>
      {session && <LinkButton to={homeFor(session)}>Volver a mi inicio</LinkButton>}
    </div>
  )
}

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { session } = useStore()
  if (!session) return <Navigate to="/" replace />
  if (!roles.includes(session.role)) return <AccessDenied detail={`Intentó abrir una sección para: ${roles.join(', ')}`} />
  return <RequireArea>{children}</RequireArea>
}

/**
 * Personal con rol (Mensaje 22): cada ruta pertenece a un área de la matriz y solo se abre si el rol
 * la tiene. Abrir por la dirección directa también se niega y queda en la bitácora. El servidor
 * aplica la misma regla a los datos, así que la pantalla tampoco recibiría lo que no le toca.
 */
function RequireArea({ children }: { children: ReactNode }) {
  const { session } = useStore()
  const { pathname } = useLocation()
  if (!session?.permisos || session.role !== 'admin' || puedeAbrir(session.permisos, pathname)) return <>{children}</>
  // El inicio de la dirección no es un intento: se le manda a la primera sección de su rol.
  const inicio = homeFor(session)
  if (pathname === '/admin' && inicio !== '/admin') return <Navigate to={inicio} replace />
  const regla = reglaDeRuta(pathname)
  return <AccessDenied detail={`Intentó abrir ${pathname} (${regla === 'soloAdmin' ? 'solo administración' : `área ${regla}`}) con el rol ${session.rolNombre ?? ''}`.trim()} />
}
