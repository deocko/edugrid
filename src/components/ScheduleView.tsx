import type { Database, ScheduleSlot } from '../data/types'
import { DAYS, demoDate } from '../lib/format'
import { groupLabel, subjectName, teacherName } from '../lib/scope'
import { subjectCard } from '../lib/subjects'
import { EmptyState } from './ui'

const RECESS = { start: '10:30', end: '11:00' }

type Item = { kind: 'clase'; slot: ScheduleSlot } | { kind: 'recreo' | 'libre'; start: string; end: string }

/** Intercala el recreo y las horas sin clase para que el horario no tenga huecos sin explicar. */
function withBreaks(list: ScheduleSlot[]): Item[] {
  const out: Item[] = []
  list.forEach((slot, i) => {
    const prev = list[i - 1]
    if (prev && prev.end < slot.start) {
      if (prev.end <= RECESS.start && slot.start >= RECESS.end) {
        if (prev.end < RECESS.start) out.push({ kind: 'libre', start: prev.end, end: RECESS.start })
        out.push({ kind: 'recreo', ...RECESS })
        if (slot.start > RECESS.end) out.push({ kind: 'libre', start: RECESS.end, end: slot.start })
      } else out.push({ kind: 'libre', start: prev.end, end: slot.start })
    }
    out.push({ kind: 'clase', slot })
  })
  return out
}

/** Horario semanal: columnas por día en escritorio, lista por día en móvil. */
export function ScheduleView({ db, slots, show }: { db: Database; slots: ScheduleSlot[]; show: 'grupo' | 'docente' }) {
  if (slots.length === 0) return <EmptyState icon="horario" title="Sin clases en el horario">El horario aparece cuando la dirección agrega las clases del grupo en Clases.</EmptyState>
  const today = demoDate().getDay()
  // Mensaje 88: en modo sencillo se ven las clases de hoy (en fin de semana, toda la semana).
  const hoyHabil = today >= 1 && today <= 5
  return (
    <div className="grid gap-3 medio:grid-cols-3 amplio:grid-cols-5">
      {[1, 2, 3, 4, 5].map((d) => {
        const list = slots.filter((s) => s.day === d).sort((a, b) => a.start.localeCompare(b.start))
        return (
          <section key={d} data-extra={hoyHabil && d !== today ? '' : undefined} className={`mosaico sombra-tarjeta flex min-w-0 flex-col ${d === today ? 'outline-3 outline-offset-2 outline-[var(--r)]' : ''}`}>
            <h3 className="banda flex items-center justify-between text-lg font-extrabold tracking-tight text-heading sm:px-4!">
              {DAYS[d]}
              {d === today && <span className="rounded-full bg-[var(--r-on)] px-2 text-xs text-[var(--r)]">Hoy</span>}
            </h3>
            <div className="panel flex-1 sm:mx-2! sm:mb-2! sm:p-2!">
            {list.length === 0 ? (
              <p className="text-sm text-muted">Sin clases</p>
            ) : (
              <ul className="space-y-2">
                {withBreaks(list).map((item) =>
                  item.kind === 'clase' ? (
                    <li key={item.slot.id} className={`rounded-xl px-3 py-2 text-sm ${subjectCard(db, item.slot.subjectId)}`}>
                      <p className="text-xs font-semibold text-muted">{item.slot.start} – {item.slot.end}</p>
                      <p className="font-semibold break-words text-heading">{subjectName(db, item.slot.subjectId)}</p>
                      <p className="text-xs break-words text-muted" data-extra={show === 'docente' ? undefined : ''}>{show === 'docente' ? groupLabel(db, item.slot.groupId) : teacherName(db, item.slot.teacherId)}</p>
                    </li>
                  ) : (
                    <li key={`${d}-${item.start}`} className="rounded-xl border border-dashed border-line px-3 py-1.5 text-xs text-muted">
                      <span className="font-semibold">{item.start} – {item.end}</span> · {item.kind === 'recreo' ? 'Recreo' : 'Sin clase'}
                    </li>
                  ),
                )}
              </ul>
            )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
