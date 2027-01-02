import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { TituloEnlace } from '../../components/FilaEnlace'
import { rutaAviso } from '../../lib/destinos'
import { useEstadoPantalla } from '../../lib/regreso'
import { FueraDePila } from '../../components/Cabeza'
import { IconoCaja } from '../../components/Icon'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Notice, PageHeader, Select, Tabs, Switch, Textarea } from '../../components/ui'
import type { Announcement, AppNotification, Audience, Level } from '../../data/types'
import { formatDateTime, nowISO, uid, plural } from '../../lib/format'
import { espejarEnPush } from '../../lib/push'
import { LEVEL_LABEL, audienceLabel, groupLabel, schoolLevels, teacherGroupIds, visibleAnnouncements } from '../../lib/scope'
import { useApp } from '../../state/context'
import { Acuses } from './Acuses'
import { familiesRead, recipientsOf, useAcuse } from './acuse'

type View = 'aviso' | 'mensaje'

export function ConnectPage() {
  const { db, session } = useApp()
  const canWrite = session.role === 'admin' || session.role === 'docente'
  const [view, setView] = useEstadoPantalla<View>('tipo', session.role === 'docente' ? 'mensaje' : 'aviso')
  const [composer, setComposer] = useState(false)
  const [detail, setDetail] = useState<Announcement | null>(null)
  const all = visibleAnnouncements(db, session)
  const list = all.filter((a) => a.kind === view)
  const { isRead, acknowledge } = useAcuse()
  const [params] = useSearchParams()

  // Las notificaciones anteriores enlazan a la lista con el aviso: se abre ese aviso.
  const pedido = params.get('aviso')
  if (pedido) return <Navigate to={rutaAviso(pedido)} replace />

  return (
    <>
      <PageHeader
        title={session.role === 'docente' ? 'Mensajes y avisos' : 'Avisos'}
        corto="Avisos"
        subtitle="De la escuela a las familias, con confirmación de lectura."
        actions={canWrite ? <Button icon="enviar" onClick={() => setComposer(true)}>{session.role === 'admin' ? 'Publicar aviso' : 'Enviar mensaje al grupo'}</Button> : undefined}
      />
      <Tabs
        label="Tipo de comunicación"
        value={view}
        onChange={setView}
        options={(['aviso', 'mensaje'] as const).map((k) => {
          const items = all.filter((a) => a.kind === k)
          const pending = canWrite ? 0 : items.filter((a) => !isRead(a)).length
          return { value: k, label: `${k === 'aviso' ? 'Avisos institucionales' : 'Mensajes de grupo'} (${items.length})${pending ? ` · ${pending} sin leer` : ''}` }
        })}
      />
      {list.length === 0 ? (
        <EmptyState
          icon={view === 'aviso' ? 'avisos' : 'mensajes'}
          title={view === 'aviso' ? 'No hay avisos' : 'No hay mensajes de grupo'}
          action={canWrite ? <Button icon="enviar" onClick={() => setComposer(true)}>{session.role === 'admin' ? 'Publicar aviso' : 'Enviar mensaje al grupo'}</Button> : undefined}
        >
          {view === 'aviso'
            ? canWrite
              ? 'Los avisos institucionales llegan a todas las familias (o al nivel o grupo que elijas) y puedes pedir que confirmen la lectura.'
              : 'Aquí aparecerán los avisos de la escuela. Te llegará una notificación cuando haya uno nuevo.'
            : canWrite
              ? 'Los mensajes de grupo llegan solo a las familias de ese grupo, con confirmación de lectura.'
              : 'Aquí aparecerán los mensajes de sus maestras y maestros para el grupo de tu hija o hijo.'}
        </EmptyState>
      ) : (
        <Pila nombre={`lista-${view}`} titulo={view === 'aviso' ? 'Avisos de la escuela' : 'Mensajes de grupo'}>
        <Grupo as="ul" className="grid grid-cols-1 gap-3 ancho:grid-cols-2">
          {list.map((a) => {
            const read = isRead(a)
            const recipients = recipientsOf(db, a)
            const readers = familiesRead(db, a, recipients)
            const author = canWrite && (session.role === 'admin' || a.authorId === session.personId)
            return (
              <Pieza key={a.id} id={a.id} titulo={a.title} icono={a.kind === 'mensaje' ? 'mensajes' : 'avisos'} tono="seccion" dato={!canWrite && !read ? <Badge tone={a.requiresAck ? 'aviso' : 'info'}>{a.requiresAck ? 'Confirma lectura' : 'Nuevo'}</Badge> : undefined}>
                <Card as="article" className="tarjeta-tocable h-full" clasePanel={!read && !canWrite ? 'border-l-4 border-l-primary' : ''} titular={<TituloEnlace to={rutaAviso(a.id)} flecha={false}>{a.title}</TituloEnlace>}>
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <FueraDePila><IconoCaja name={a.kind === 'mensaje' ? 'mensajes' : 'avisos'} size={30} medida="size-12" /></FueraDePila>
                    <div className="min-w-0 flex-1 basis-40">
                      <FueraDePila><h2 className="text-lg font-bold text-heading"><TituloEnlace to={rutaAviso(a.id)}>{a.title}</TituloEnlace></h2></FueraDePila>
                      <p className="text-xs text-muted" data-extra="">{a.authorName} · {formatDateTime(a.createdAt)} · {audienceLabel(db, a.audience)}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {!canWrite && (read ? <Badge tone="exito">Leído</Badge> : <Badge tone="info">Nuevo</Badge>)}
                      {a.requiresAck && <Badge tone="aviso">Requiere confirmación</Badge>}
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-line" data-extra="">{a.body}</p>
                  {/* Mensaje 88: en modo sencillo la tarjeta abre el aviso completo, y ahí se confirma o se ven los acuses. */}
                  <div data-extra="" className="mt-3 flex flex-wrap items-center gap-3">
                    {!canWrite && !read && (
                      <Button variant={a.requiresAck ? 'primario' : 'secundario'} icon="check" onClick={() => void acknowledge(a)}>
                        {a.requiresAck ? 'Enterado, confirmo lectura' : 'Marcar como leído'}
                      </Button>
                    )}
                    {author && (
                      <>
                        <span className="text-sm text-muted">Leído por {readers.length} de {plural(recipients.length, 'familia', 'familias')}</span>
                        <Button variant="fantasma" icon="ojo" onClick={() => setDetail(a)}>Ver acuses</Button>
                      </>
                    )}
                  </div>
                </Card>
              </Pieza>
            )
          })}
        </Grupo>
        </Pila>
      )}
      <Modal open={composer} onClose={() => setComposer(false)} title={session.role === 'admin' ? 'Publicar aviso' : 'Mensaje al grupo'}>
        <Composer onDone={(k) => { setComposer(false); setView(k) }} />
      </Modal>
      <Acuses aviso={detail} onClose={() => setDetail(null)} />
    </>
  )
}

function Composer({ onDone }: { onDone: (k: View) => void }) {
  const { db, session, act, cuenta } = useApp()
  const isAdmin = session.role === 'admin'
  const myGroups = isAdmin ? db.groups : db.groups.filter((g) => teacherGroupIds(db, session.personId).has(g.id))
  const [kind, setKind] = useState<View>(isAdmin ? 'aviso' : 'mensaje')
  const [scope, setScope] = useState<'escuela' | 'nivel' | 'grupo'>(isAdmin ? 'escuela' : 'grupo')
  const [level, setLevel] = useState<Level>(schoolLevels(db)[0] ?? 'primaria')
  const [groupId, setGroupId] = useState(myGroups[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [ack, setAck] = useState(true)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return setError('Escribe un título y el mensaje.')
    const audience: Audience = scope === 'escuela' ? { type: 'escuela' } : scope === 'nivel' ? { type: 'nivel', level } : { type: 'grupo', groupId }
    if (!isAdmin && (audience.type !== 'grupo' || !myGroups.some((g) => g.id === groupId))) return setError('Solo puedes escribir a tus grupos.')
    const k: View = isAdmin ? kind : 'mensaje'
    const now = nowISO()
    const a: Announcement = { id: uid('av'), kind: k, title: title.trim(), body: body.trim(), audience, authorId: session.personId, authorName: session.name, authorRole: session.role, createdAt: now, requiresAck: ack }
    // Cada tutor de las familias que lo reciben ve el aviso también en su campana.
    const notes: AppNotification[] = recipientsOf(db, a).flatMap((f) => f.guardians).map((g) => ({
      id: uid('nt'),
      userKey: `familia:${g.id}`,
      kind: 'aviso',
      title: k === 'aviso' ? `Aviso: ${a.title}` : `Mensaje de grupo: ${a.title}`,
      body: `${a.authorName}${ack ? ' · Pide confirmar lectura.' : ''}`,
      link: `/avisos?aviso=${a.id}`,
      at: now,
      readAt: null,
    }))
    await act(
      async (repo) => {
        await repo.insert('announcements', [a])
        if (notes.length) await repo.insert('notifications', notes)
      },
      { action: k === 'aviso' ? 'Publicó un aviso' : 'Envió mensaje de grupo', detail: `${title} · ${audienceLabel(db, audience)}` },
    )
    // Mensaje 28: el mismo aviso llega como push al celular de cada tutor.
    espejarEnPush(cuenta?.token, notes)
    onDone(k)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
      {isAdmin && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo">
            {(id) => (
              <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as View)}>
                <option value="aviso">Aviso institucional</option>
                <option value="mensaje">Mensaje de grupo</option>
              </Select>
            )}
          </Field>
          <Field label="Para">
            {(id) => (
              <Select id={id} value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
                <option value="escuela">Toda la escuela</option>
                <option value="nivel">Un nivel</option>
                <option value="grupo">Un grupo</option>
              </Select>
            )}
          </Field>
        </div>
      )}
      {scope === 'nivel' && (
        <Field label="Nivel">
          {(id) => (
            <Select id={id} value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              {schoolLevels(db).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
            </Select>
          )}
        </Field>
      )}
      {scope === 'grupo' && (
        <Field label="Grupo">
          {(id) => (
            <Select id={id} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {myGroups.map((g) => <option key={g.id} value={g.id}>{groupLabel(db, g)}</option>)}
            </Select>
          )}
        </Field>
      )}
      <Field label="Título">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Field label="Mensaje">{(id) => <Textarea id={id} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
      <Switch checked={ack} onChange={setAck} label="Pedir confirmación de lectura" description="Las familias verán un botón para confirmar que leyeron el aviso." />
      {error && <Notice tone="peligro">{error}</Notice>}
      <div className="flex justify-end">
        <Button type="submit" icon="enviar">Publicar</Button>
      </div>
    </form>
  )
}
