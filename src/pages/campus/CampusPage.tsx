import { useLocation } from 'react-router'
import { Notice } from '../../components/ui'
import { AulaVirtual } from './AulaVirtual'
import { destinoCalificaciones } from '../../lib/productos'
import type { EstadoCampus } from './GuardaProducto'
import { useStore } from '../../state/context'
import { AvisoCampusSoloLectura, BannerCampusPrueba } from '../../components/BannerCampusPrueba'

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
