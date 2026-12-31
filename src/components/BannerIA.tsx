import { formatMoney } from '../lib/format'
import { useIA } from '../state/useIA'
import { LinkButton } from './ui'

/** Mensaje 99: aviso a la administración cuando la IA del campus se apagó sola al llegar al tope del mes. */
export function BannerIA({ enlace = true }: { enlace?: boolean }) {
  const { admin } = useIA().estado
  if (!admin?.apagadaPorTope) return null
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/50 bg-warning-bg p-4 text-ink" role="status" data-banner-ia-tope>
      <p className="min-w-0 flex-1 basis-64 font-semibold text-heading">
        La IA del campus llegó a su tope y se apagó
        <span className="block text-sm font-normal text-muted">
          Uso estimado del mes: {formatMoney(admin.gasto)} de {formatMoney(admin.tope)}. Tus docentes siguen trabajando a mano, sin perder nada. Para volver a encenderla, sube el tope o espera al próximo mes.
        </span>
      </p>
      {enlace && <LinkButton to="/admin/ajustes" variant="secundario" icon="ajustes">Revisar el tope</LinkButton>}
    </div>
  )
}
