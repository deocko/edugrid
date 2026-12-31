import type { Announcement, Database } from '../../data/types'
import { nowISO, uid } from '../../lib/format'
import { familiesOf, levelOfGroup, userKey, type Family } from '../../lib/scope'
import { useApp } from '../../state/context'

/**
 * Familias que deben recibir un aviso, según su audiencia. Una familia es un hogar: los hermanos
 * comparten tutores, así que se cuentan una sola vez (no por tutor ni por alumno).
 */
export const recipientsOf = (db: Database, a: Announcement) => {
  const students = db.students.filter((s) => {
    if (s.status !== 'activo') return false
    if (a.audience.type === 'escuela') return true
    if (a.audience.type === 'grupo') return s.groupId === a.audience.groupId
    const lvl = levelOfGroup(db, s.groupId)
    return lvl === a.audience.level || (a.audience.level === 'kinder' && lvl === 'maternal')
  })
  return familiesOf(db, students)
}

/** Familias que ya leyeron: basta con que uno de sus tutores lo haya marcado. */
export const familiesRead = (db: Database, a: Announcement, families: Family[]) => {
  const keys = new Set(db.receipts.filter((r) => r.announcementId === a.id && r.userKey.startsWith('familia:')).map((r) => r.userKey.slice(8)))
  return families.filter((f) => f.guardians.some((g) => keys.has(g.id)))
}

/** Lectura de un aviso por quien tiene la sesión: si ya lo leyó y cómo confirmarla. */
export function useAcuse() {
  const { db, session, act } = useApp()
  const me = userKey(session)
  const isRead = (a: Announcement) => db.receipts.some((r) => r.announcementId === a.id && r.userKey === me)
  const acknowledge = async (a: Announcement) => {
    if (isRead(a)) return
    const now = nowISO()
    // Las notificaciones de la campana sobre este aviso también se dan por leídas, para que los contadores bajen al momento.
    const related = db.notifications.filter((n) => n.userKey === me && !n.readAt && n.kind === 'aviso' && n.link.includes(a.id))
    await act(
      async (repo) => {
        await repo.insert('receipts', [{ id: uid('rr'), announcementId: a.id, userKey: me, userName: session.name, readAt: now }])
        for (const n of related) await repo.update('notifications', n.id, { readAt: now })
      },
      { action: 'Confirmó lectura', detail: a.title, kind: 'acceso' },
    )
  }
  return { isRead, acknowledge }
}
