import { useState, type FormEvent } from 'react'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { Button, Card, EmptyState, Field, Input, Modal, Notice, PageHeader, Select, Tabs, Textarea } from '../../components/ui'
import type { Audience, Level, SchoolEvent } from '../../data/types'
import { formatDate, todayISO, uid } from '../../lib/format'
import { LEVEL_LABEL, audienceLabel, eventDetail, groupLabel, levelOfGroup, schoolLevels, subjectName } from '../../lib/scope'
import { subjectClass } from '../../lib/subjects'
import { useApp } from '../../state/context'
import { WeekAgenda } from '../../components/WeekAgenda'
import { FilaCalendario } from '../../components/FilaEnlace'
import { useEstadoPantalla } from '../../lib/regreso'
import { DateInput } from '../../components/DateInput'
import { localeVista } from '../../lib/traductor'

type Kind = 'evento' | 'periodo' | 'tarea'
interface Item {
  date: string
  title: string
  detail: string
  kind: Kind
  subjectId?: string
  /** Lo que abre: la tarea o el registro de ese día. Eventos y trimestres ya se leen completos aquí. */
  to?: string
}

const monthTitle = (m: string) => {
  const s = new Date(`${m}-15T12:00:00`).toLocaleDateString(localeVista(), { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const CHIP: Record<Kind, string> = { evento: 'bg-info-bg text-info', periodo: 'bg-success-bg text-success', tarea: 'bg-warning-bg text-warning' }

/** Calendario de la escuela para la dirección: eventos, inicio y cierre de trimestres y entregas de tareas de todos los grupos. */
export function AdminCalendar() {
  const { db } = useApp()
  const today = todayISO()
  const [view, setView] = useEstadoPantalla<'todo' | Kind>('mostrar', 'todo')
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<SchoolEvent | null>(null)
  const all: Item[] = [
    ...db.events.filter((e) => (e.endDate ?? e.date) >= today).map((e) => ({ date: e.date, title: e.title, detail: eventDetail(db, e), kind: 'evento' as const })),
    ...db.periods.filter((p) => p.cycleId === 'c2026').flatMap((p) => [
      { date: p.startDate, title: `Inicia el ${p.name}`, detail: 'Toda la escuela', kind: 'periodo' as const },
      { date: p.endDate, title: `Cierra el ${p.name}`, detail: 'Fecha límite para cerrar calificaciones', kind: 'periodo' as const },
    ]).filter((i) => i.date >= today),
    ...db.homework.filter((h) => h.dueDate >= today).map((h) => ({ date: h.dueDate, title: h.title, detail: `${groupLabel(db, h.groupId)} · ${subjectName(db, h.subjectId)}`, kind: 'tarea' as const, subjectId: h.subjectId, to: `/admin/calendario/tarea/${h.id}` })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
  const items = view === 'todo' ? all : all.filter((i) => i.kind === view)
  const months = [...new Set(items.map((i) => i.date.slice(0, 7)))]
  const count = (k: Kind) => all.filter((i) => i.kind === k).length

  return (
    <>
      <PageHeader title="Calendario" subtitle="Eventos, trimestres y tareas de todos los grupos." actions={<Button icon="mas" onClick={() => { setCreated(null); setCreating(true) }}>Nuevo evento</Button>} />
      {created && (
        <div className="mb-4" role="status">
          <Notice tone="exito" icon="check">Evento «{created.title}» agregado el {formatDate(created.date)}{created.time ? ` a las ${created.time} h` : ''} · {audienceLabel(db, created.audience)}. Ya lo ven las familias en su calendario.</Notice>
        </div>
      )}
      <WeekAgenda
        items={all.map((i) => ({ date: i.date, title: i.title, detail: i.detail, to: i.to, tone: i.subjectId ? `${subjectClass(db, i.subjectId)} border-l-4 border-l-[var(--s)] bg-[var(--s-bg)] text-[var(--s-ink)]` : CHIP[i.kind] }))}
      />
      <Tabs
        label="Mostrar"
        value={view}
        onChange={setView}
        options={[
          { value: 'todo', label: `Todo (${all.length})` },
          { value: 'evento', label: `Eventos (${count('evento')})` },
          { value: 'periodo', label: `Trimestres (${count('periodo')})` },
          { value: 'tarea', label: `Tareas (${count('tarea')})` },
        ]}
      />
      {items.length === 0 ? (
        <EmptyState icon="calendario" title="No hay fechas próximas" action={<Button icon="mas" onClick={() => setCreating(true)}>Nuevo evento</Button>}>
          Agrega festivales, juntas, suspensiones o salidas. Las familias del nivel o grupo que elijas los ven en su calendario.
        </EmptyState>
      ) : (
        <Pila nombre="meses" titulo="Próximas fechas">
        <Grupo className="space-y-4">
          {months.map((m) => (
            <Pieza key={m} id={m} titulo={monthTitle(m)} icono="calendario" tono="seccion" dato={items.filter((i) => i.date.startsWith(m)).length}>
            <Card title={monthTitle(m)}>
              <ul className="divide-y divide-line">
                {items.filter((i) => i.date.startsWith(m)).map((i, idx) => (
                  <li key={idx}><FilaCalendario to={i.to}>
                    <span className={`flex size-12 shrink-0 flex-col items-center justify-center rounded-xl text-xs font-semibold ${i.subjectId ? `${subjectClass(db, i.subjectId)} border-l-4 border-l-[var(--s)] bg-[var(--s-bg)] text-[var(--s-ink)]` : CHIP[i.kind]}`}>
                      <span className="text-lg leading-none font-extrabold">{Number(i.date.slice(8, 10))}</span>
                      {new Date(`${i.date}T12:00:00`).toLocaleDateString(localeVista(), { weekday: 'short' })}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-heading">{i.title}</p>
                      <p className="text-sm text-muted">{i.detail}</p>
                    </div>
                  </FilaCalendario></li>
                ))}
              </ul>
            </Card>
            </Pieza>
          ))}
        </Grupo>
        </Pila>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="Nuevo evento">
        {creating && <EventForm onDone={(e) => { setCreating(false); setCreated(e); setView('todo') }} />}
      </Modal>
    </>
  )
}

/** Alta de un evento: título, fecha, hora y a quién va (toda la escuela, un nivel o un grupo). */
function EventForm({ onDone }: { onDone: (e: SchoolEvent) => void }) {
  const { db, act } = useApp()
  const levels = schoolLevels(db)
  const ciclo = db.cycles.find((c) => c.active)
  const groups = db.groups.filter((g) => (!ciclo || g.cycleId === ciclo.id) && levels.includes(levelOfGroup(db, g.id)!))
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [scope, setScope] = useState<Audience['type']>('escuela')
  const [level, setLevel] = useState<Level>(levels[0] ?? 'primaria')
  const [groupId, setGroupId] = useState(groups[0]?.id ?? '')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const faltan = [!title.trim() && 'título', !date && 'fecha', scope === 'grupo' && !groupId && 'grupo'].filter(Boolean)
    if (faltan.length) return setError(`Falta: ${faltan.join(', ')}.`)
    if (date < todayISO()) return setError('La fecha ya pasó. Elige hoy o una fecha futura.')
    const audience: Audience = scope === 'escuela' ? { type: 'escuela' } : scope === 'nivel' ? { type: 'nivel', level } : { type: 'grupo', groupId }
    const e: SchoolEvent = { id: uid('ev'), title: title.trim(), date, description: description.trim(), audience, ...(time ? { time } : {}) }
    await act((repo) => repo.insert('events', [e]), { action: 'Agregó evento al calendario', detail: `${e.title} · ${formatDate(date)}${time ? ` ${time}` : ''} · ${audienceLabel(db, audience)}` })
    onDone(e)
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate data-form-evento>
      <Field label="Título">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Fecha">{(id) => <DateInput id={id} min={todayISO()} value={date} onChange={(v) => setDate(v)} />}</Field>
        <Field label="Hora (opcional)" hint="Sin hora: todo el día.">{(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
        <Field label="Para">
          {(id) => (
            <Select id={id} value={scope} onChange={(e) => setScope(e.target.value as Audience['type'])}>
              <option value="escuela">Toda la escuela</option>
              <option value="nivel">Un nivel</option>
              <option value="grupo" disabled={groups.length === 0}>Un grupo</option>
            </Select>
          )}
        </Field>
        {scope === 'nivel' && (
          <Field label="Nivel">{(id) => <Select id={id} value={level} onChange={(e) => setLevel(e.target.value as Level)}>{levels.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</Select>}</Field>
        )}
        {scope === 'grupo' && (
          <Field label="Grupo">{(id) => <Select id={id} value={groupId} onChange={(e) => setGroupId(e.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{groupLabel(db, g)}</option>)}</Select>}</Field>
        )}
      </div>
      <Field label="Descripción (opcional)">{(id) => <Textarea id={id} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      {error && <Notice tone="peligro">{error}</Notice>}
      <div className="flex justify-end"><Button type="submit" icon="check">Agregar evento</Button></div>
    </form>
  )
}
