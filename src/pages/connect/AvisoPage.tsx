import { useParams } from 'react-router'
import { Badge, Button, Card, EmptyState, LinkButton, PageHeader } from '../../components/ui'
import { tituloLargo, formatDateTime, plural } from '../../lib/format'
import { audienceLabel, visibleAnnouncements } from '../../lib/scope'
import { useEstadoPantalla } from '../../lib/regreso'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import { familiesRead, recipientsOf, useAcuse } from './acuse'
import { Acuses } from './Acuses'

/** Mensaje 86: un aviso completo, con su única acción (confirmar la lectura, o ver quién ya lo leyó). */
export function AvisoPage() {
  const { id = '' } = useParams()
  const { db, session } = useApp()
  useDatosAlDia()
  const { isRead, acknowledge } = useAcuse()
  const [acuses, setAcuses] = useEstadoPantalla('acuses', false)
  const a = visibleAnnouncements(db, session).find((x) => x.id === id)
  if (!a)
    return (
      <EmptyState icon="avisos" title="No encontramos este aviso" action={<LinkButton to="/avisos">Ver todos los avisos</LinkButton>}>
        Puede que la escuela lo haya quitado o que sea para otro grupo.
      </EmptyState>
    )
  const escribe = session.role === 'admin' || session.role === 'docente'
  const leido = isRead(a)
  const familias = recipientsOf(db, a)
  const esAutor = escribe && (session.role === 'admin' || a.authorId === session.personId)
  return (
    <div data-aviso-detalle={a.id}>
      <PageHeader title={a.title} subtitle={`${a.authorName} · ${formatDateTime(a.createdAt)}`} dato />
      <Card as="article">
        <div className="mb-3 flex flex-wrap items-center gap-2" data-extra="">
          <Badge>{audienceLabel(db, a.audience)}</Badge>
          {!escribe && (leido ? <Badge tone="exito">Leído</Badge> : <Badge tone="info">Nuevo</Badge>)}
          {a.requiresAck && <Badge tone="aviso">Requiere confirmación</Badge>}
        </div>
        {tituloLargo(a.title) && <p className="mb-2 font-bold text-heading">{a.title}</p>}
        <p className="whitespace-pre-line">{a.body}</p>
        {!escribe && !leido && (
          <Button className="mt-4" icon="check" onClick={() => void acknowledge(a)} data-confirmar-aviso>
            {a.requiresAck ? 'Enterado, confirmo lectura' : 'Marcar como leído'}
          </Button>
        )}
        {esAutor && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="secundario" icon="ojo" onClick={() => setAcuses(true)}>Ver quién lo leyó</Button>
            <span className="text-sm text-muted">Leído por {familiesRead(db, a, familias).length} de {plural(familias.length, 'familia', 'familias')}</span>
          </div>
        )}
      </Card>
      <Acuses aviso={acuses ? a : null} onClose={() => setAcuses(false)} />
    </div>
  )
}
