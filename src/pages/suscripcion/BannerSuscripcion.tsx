import { Link } from 'react-router'
import { useIdioma } from '../../lib/idioma'
import { formatDate } from '../../lib/format'
import { useStore } from '../../state/context'

/**
 * Aviso de la suscripción (Mensaje 40) arriba de cada pantalla con sesión.
 *   - Suspendida: en TODOS los perfiles de la escuela, con qué sigue funcionando, qué no y cómo reactivar.
 *   - En gracia, cancelada o por vencer (7 días o menos): solo a la administración, con «Renovar».
 */
export function BannerSuscripcion() {
  const { cuenta } = useStore()
  const { t } = useIdioma()
  const S = t.suscripcion
  const s = cuenta?.suscripcion
  if (!cuenta || !s) return null
  const admin = cuenta.perfil?.tipo === 'administrador' && !cuenta.rol
  const boton = admin && (
    <Link to="/contratar" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary no-underline hover:bg-primary-hover" data-reactivar>
      {s.estado === 'suspendida' ? S.reactivar : S.renovar}
    </Link>
  )
  if (s.estado === 'suspendida')
    return (
      <div className="mb-4 rounded-2xl border border-danger/50 bg-danger-bg p-4" role="alert" data-banner-suscripcion="suspendida">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-base font-bold text-heading">{S.suspendidaTitulo}</p>
            <p className="mt-1">✓ {S.suspendidaSigue}</p>
            <p>✕ {S.suspendidaNo}</p>
            <p className="mt-1 font-semibold text-heading">{admin ? S.suspendidaAdmin : S.suspendidaOtros}</p>
          </div>
          {boton}
        </div>
      </div>
    )
  if (!admin) return null
  const dias = Math.ceil((new Date(s.finAt).getTime() - Date.now()) / 86_400_000)
  const texto =
    s.estado === 'en_gracia' ? S.graciaTitulo(formatDate(s.suspensionAt)) : s.estado === 'cancelada' ? S.canceladaBanner(formatDate(s.finAt)) : s.estado === 'activa' && dias <= 7 ? S.porVencer(dias, formatDate(s.finAt)) : null
  if (!texto) return null
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/50 bg-warning-bg p-4" role="status" data-banner-suscripcion={s.estado}>
      <p className="min-w-0 flex-1 font-semibold text-heading">{texto}</p>
      {boton}
    </div>
  )
}
