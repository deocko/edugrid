import type { AppNotification, Avance } from '../../data/types'
import { nowISO, uid } from '../../lib/format'
import { queLogro } from '../../lib/progreso'
import { espejarEnPush } from '../../lib/push'
import { useApp } from '../../state/context'
import type { AuditInput } from '../../state/context'

/** Guarda el avance. Solo cuando queda validado se avisa a la familia y a quien avanzó, en la app y en su celular. */
export function useGuardarAvance() {
  const { db, act, cuenta } = useApp()
  return async (a: Avance, audit: AuditInput) => {
    const s = db.students.find((x) => x.id === a.studentId)
    const avisos: AppNotification[] =
      a.status !== 'validado' || !s
        ? []
        : [...s.guardianIds.map((g) => [`familia:${g}`, `/familia/progreso?alumno=${s.id}`]), [`alumno:${s.id}`, '/alumno/progreso']].map(([userKey, link]) => ({
            id: uid('nt'), userKey: userKey!, kind: 'estatus', title: `Avance de ${s.firstName}`, body: queLogro(a), link: link!, studentId: s.id, at: nowISO(), readAt: null,
          }))
    await act(async (repo) => {
      // Alta nueva o, al validar, la misma fila completa (los avances de muestra de la demo aún no están guardados).
      if (a.reviewedAt && a.reviewedAt !== a.at) await repo.upsert('progress', [a])
      else await repo.insert('progress', [a])
      if (avisos.length) await repo.insert('notifications', avisos)
    }, audit)
    espejarEnPush(cuenta?.token, avisos)
  }
}
