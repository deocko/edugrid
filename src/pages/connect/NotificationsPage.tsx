import { Link } from 'react-router'
import { ligaNotificacion, puedeIr } from '../../lib/destinos'
import { Icon, type IconName } from '../../components/Icon'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui'
import type { AppNotification } from '../../data/types'
import { formatDateTime, nowISO } from '../../lib/format'
import { userKey } from '../../lib/scope'
import { useApp } from '../../state/context'

const ICON: Record<AppNotification['kind'], IconName> = { entrada: 'qr', salida: 'qr', estatus: 'camara', chat: 'chat', aviso: 'avisos' }

/** Notificaciones de la cuenta: entradas y salidas, novedades, mensajes del chat. */
export function NotificationsPage() {
  const { db, session, act } = useApp()
  const me = userKey(session)
  const list = db.notifications.filter((n) => n.userKey === me).sort((a, b) => b.at.localeCompare(a.at))
  const unread = list.filter((n) => !n.readAt)

  const marcar = (n: AppNotification) => {
    if (!n.readAt) void act((repo) => repo.update('notifications', n.id, { readAt: nowISO() }))
  }
  const readAll = async () => {
    const at = nowISO()
    await act(async (repo) => { for (const n of unread) await repo.update('notifications', n.id, { readAt: at }) })
  }

  return (
    <>
      <PageHeader title="Notificaciones" subtitle={session.role === 'familia' ? 'Lo que pasa con tus hijas e hijos en la escuela, al momento.' : 'Lo que pasa en tu escuela, al momento.'} actions={unread.length > 0 ? <Button variant="secundario" icon="check" onClick={() => void readAll()}>Marcar todas como leídas</Button> : undefined} />
      {/* Mensaje 28: las mismas notificaciones pueden llegar al celular (push) */}
      <p className="mb-3 text-sm">
        <Link to="/ajustes/notificaciones" className="inline-flex min-h-11 items-center gap-1.5 font-semibold">
          <Icon name="campana" size={16} />
          Recibirlas también en tu celular
        </Link>
      </p>
      <Card>
        {list.length === 0 ? (
          <EmptyState icon="campana" title="No tienes notificaciones">Te avisaremos aquí de entradas y salidas, avisos de la escuela y mensajes nuevos.</EmptyState>
        ) : (
          <ul className="-mx-2 space-y-1">
            {list.map((n) => {
              const liga = ligaNotificacion(n.link)
              const abre = puedeIr(session, liga)
              const clase = `flex w-full items-start gap-3 rounded-xl p-3 text-left text-ink ${n.readAt ? '' : 'bg-info-bg'}`
              const contenido = (
                <>
                  <span className={`mt-0.5 rounded-lg p-2 ${n.kind === 'entrada' ? 'bg-success-bg text-success' : 'bg-surface-2 text-link'}`}><Icon name={ICON[n.kind]} size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-semibold text-heading">
                      {n.title}
                      {!n.readAt && <span className="size-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Sin leer" />}
                    </span>
                    <span className="block text-sm">{n.body}</span>
                    <span className="block text-xs text-muted">{formatDateTime(n.at)}</span>
                  </span>
                  {abre && <Icon name="derecha" size={18} className="mt-1 shrink-0 text-muted" />}
                </>
              )
              return (
                <li key={n.id}>
                  {abre ? (
                    <Link to={liga} onClick={() => marcar(n)} data-tarjeta={liga} className={`${clase} no-underline hover:bg-surface-2`}>{contenido}</Link>
                  ) : (
                    <div className={clase}>{contenido}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
}
