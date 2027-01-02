import { useSearchParams } from 'react-router'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { Card, EmptyState, PageHeader, Tabs } from '../../components/ui'
import { todayISO } from '../../lib/format'
import { eventDetail, groupLabel, studentName, subjectName, visibleEvents, visibleStudents } from '../../lib/scope'
import { useApp } from '../../state/context'
import { subjectClass } from '../../lib/subjects'
import { WeekAgenda } from '../../components/WeekAgenda'
import { FilaCalendario } from '../../components/FilaEnlace'
import { rutaTarea } from '../../lib/destinos'
import { useEstadoPantalla } from '../../lib/regreso'
import { localeVista } from '../../lib/traductor'

interface Item {
  date: string
  title: string
  detail: string
  kind: 'evento' | 'tarea' | 'registro'
  subjectId?: string
  /** Lo que abre: la tarea o el registro de ese día. Eventos y trimestres ya se leen completos aquí. */
  to?: string
}

const monthTitle = (m: string) => {
  const s = new Date(`${m}-15T12:00:00`).toLocaleDateString(localeVista(), { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function FamilyCalendar() {
  const { db, session } = useApp()
  const kids = visibleStudents(db, session)
  const today = todayISO()
  const [who, setWho] = useEstadoPantalla('de-quien', 'todos')
  // La tarjeta «Próximas fechas» del inicio abre el calendario en ese día.
  const fecha = useSearchParams()[0].get('fecha')
  const inicio = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : undefined
  const shown = who === 'todos' ? kids : kids.filter((k) => k.id === who)
  const weekAgo = shiftDate(today, -7)
  const items: Item[] = [
    ...visibleEvents(db, session).filter((e) => (e.endDate ?? e.date) >= today).map((e) => ({ date: e.date, title: e.title, detail: eventDetail(db, e), kind: 'evento' as const })),
    ...shown.flatMap((k) => db.homework.filter((h) => h.groupId === k.groupId && h.dueDate >= today).map((h) => ({ date: h.dueDate, title: `${k.firstName}: ${h.title}`, detail: `Tarea de ${subjectName(db, h.subjectId)} · ${groupLabel(db, k.groupId)}`, kind: 'tarea' as const, subjectId: h.subjectId, to: rutaTarea(session, h, k.id) }))),
    ...shown.flatMap((k) => {
      const days = [...new Set(db.checkins.filter((c) => c.studentId === k.id && c.date >= weekAgo).map((c) => c.date))]
      return days.map((d) => {
        const list = db.checkins.filter((c) => c.studentId === k.id && c.date === d).sort((a, b) => a.at.localeCompare(b.at))
        const notes = db.studentUpdates.filter((u) => u.studentId === k.id && u.at.startsWith(d)).length
        return { date: d, title: `${k.firstName}: ${list.map((c) => `${c.type === 'entrada' ? 'entró' : 'salió'} ${c.at.slice(11, 16)}`).join(' y ')}`, detail: `Registro con QR${notes ? ` · ${notes === 1 ? '1 novedad de su docente' : `${notes} novedades de su docente`}` : ''}`, kind: 'registro' as const, to: `/familia/hijo/${k.id}?vista=dia` }
      })
    }),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'registro' ? -1 : 1))
  const months = [...new Set(items.map((i) => i.date.slice(0, 7)))]

  return (
    <>
      <PageHeader title="Calendario" subtitle="Eventos, tareas y las entradas y salidas de cada día." />
      {kids.length > 1 && (
        <Tabs label="Ver calendario de" value={who} onChange={setWho} options={[{ value: 'todos', label: 'Todos' }, ...kids.map((k) => ({ value: k.id, label: studentName(k) }))]} />
      )}
      <WeekAgenda
        inicio={inicio}
        items={items.map((i) => ({
          date: i.date,
          title: i.title,
          detail: i.detail,
          to: i.to,
          tone: i.kind === 'evento' ? 'bg-info-bg text-info' : i.kind === 'registro' ? 'bg-success-bg text-success' : i.subjectId ? `${subjectClass(db, i.subjectId)} border-l-4 border-l-[var(--s)] bg-[var(--s-bg)] text-[var(--s-ink)]` : 'bg-warning-bg text-warning',
        }))}
      />
      {items.length === 0 ? (
        <EmptyState icon="calendario" title="No hay fechas próximas">Aquí aparecerán los eventos de la escuela, las entregas de tareas y los cierres de trimestre.</EmptyState>
      ) : (
        <Pila nombre="meses" titulo="Próximas fechas">
        <Grupo className="space-y-4">
          {months.map((m) => (
            <Pieza key={m} id={m} titulo={monthTitle(m)} icono="calendario" tono="seccion" dato={items.filter((i) => i.date.startsWith(m)).length}>
            <Card title={monthTitle(m)}>
              <ul className="divide-y divide-line">
                {items.filter((i) => i.date.startsWith(m)).map((i, idx) => (
                  <li key={idx}><FilaCalendario to={i.to}>
                    <span className={`flex size-12 shrink-0 flex-col items-center justify-center rounded-xl text-xs font-semibold ${i.kind === 'evento' ? 'bg-info-bg text-info' : i.kind === 'registro' ? 'bg-success-bg text-success' : i.subjectId ? `${subjectClass(db, i.subjectId)} border-l-4 border-l-[var(--s)] bg-[var(--s-bg)] text-[var(--s-ink)]` : 'bg-warning-bg text-warning'}`}>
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
    </>
  )
}

const shiftDate = (d: string, days: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + days)
  return x.toISOString().slice(0, 10)
}
