import { formatDate } from '../lib/format'
import { useIdioma } from '../lib/idioma'
import { useStore } from '../state/context'
import { LinkButton } from './ui'

/**
 * Banner de la suscripción (Mensaje 40) en TODOS los perfiles de la escuela: en gracia, suspendida o con
 * los datos por eliminar explica qué sigue funcionando, qué no y cómo reactivar. La administradora ve
 * además el aviso de «vence pronto» y el botón para reactivar en un clic.
 */
export function BannerSuscripcion() {
  const { cuenta } = useStore()
  const { t } = useIdioma()
  const C = t.contratacion
  const s = cuenta?.escuela.suscripcion
  if (!cuenta || !s) return null
  const admin = cuenta.perfil?.tipo === 'administrador' && !cuenta.rol
  const boton = admin ? (
    <LinkButton to="/contratar" icon="tarjeta" className="w-fit">
      {s.bloqueada ? C.bannerReactivar : C.renovar}
    </LinkButton>
  ) : null

  if (s.bloqueada)
    return (
      <div className="mb-4 grid gap-2 rounded-2xl border border-danger/40 bg-danger-bg p-4 text-ink" role="alert" data-banner-suscripcion={s.estado}>
        <p className="font-bold text-heading">{C.bannerSuspendida}</p>
        <ul className="grid gap-1 text-sm">
          <li>✓ {C.bannerSigue}</li>
          <li>⏸ {C.bannerPausa}</li>
          <li>{s.estado === 'cancelada' ? C.bannerEliminar : C.bannerConserva(formatDate(s.eliminacionAt))}</li>
        </ul>
        {boton ?? <p className="text-sm font-semibold">{C.bannerPideDireccion}</p>}
      </div>
    )
  if (s.estado === 'en_gracia')
    return (
      <div className="mb-4 grid gap-2 rounded-2xl border border-warning/50 bg-warning-bg p-4 text-ink" role="status" data-banner-suscripcion={s.estado}>
        <p className="font-semibold text-heading">{C.bannerGracia(formatDate(s.finAt), formatDate(s.graciaHastaAt))}</p>
        {boton ?? <p className="text-sm">{C.bannerPideDireccion}</p>}
      </div>
    )
  // Activa: solo la administradora ve que vence pronto o que la canceló.
  if (!admin || (!s.canceladaAt && s.diasRestantes > 7)) return null
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-info/40 bg-info-bg p-4 text-ink" role="status" data-banner-suscripcion="por-vencer">
      <p className="flex-1 font-semibold text-heading">{s.canceladaAt ? C.bannerCancelada(formatDate(s.finAt)) : C.bannerPorVencer(formatDate(s.finAt), s.diasRestantes)}</p>
      {boton}
    </div>
  )
}
