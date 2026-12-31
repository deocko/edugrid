import { Modal } from '../../components/ui'
import type { Announcement } from '../../data/types'
import { formatDateTime, plural } from '../../lib/format'
import type { Family } from '../../lib/scope'
import { useApp } from '../../state/context'
import { familiesRead, recipientsOf } from './acuse'

/** Ventana «Acuses de lectura»: qué familias ya leyeron el aviso y cuáles faltan. */
export function Acuses({ aviso, onClose }: { aviso: Announcement | null; onClose: () => void }) {
  return (
    <Modal open={!!aviso} onClose={onClose} title="Acuses de lectura">
      {aviso && <Receipts a={aviso} />}
    </Modal>
  )
}

function Receipts({ a }: { a: Announcement }) {
  const { db } = useApp()
  const families = recipientsOf(db, a)
  const read = familiesRead(db, a, families)
  const pending = families.filter((f) => !read.includes(f))
  const readAt = (f: Family) => db.receipts.filter((r) => r.announcementId === a.id && f.guardians.some((g) => r.userKey === `familia:${g.id}`)).map((r) => r.readAt).sort()[0]
  const names = (f: Family) => f.guardians.map((g) => `${g.firstName} ${g.lastName}`).join(' y ')
  return (
    <div className="space-y-4 text-sm">
      <p className="font-semibold text-heading">{a.title}</p>
      <div>
        <h3 className="mb-1 font-bold text-success">Confirmaron ({plural(read.length, 'familia', 'familias')})</h3>
        {read.length === 0 ? <p className="text-muted">Ninguna familia lo ha leído todavía.</p> : (
          <ul className="space-y-1">{read.map((f) => <li key={f.key} className="flex justify-between gap-2"><span>{names(f)}</span><span className="text-muted">{formatDateTime(readAt(f) ?? '')}</span></li>)}</ul>
        )}
      </div>
      <div>
        <h3 className="mb-1 font-bold text-warning">Pendientes ({plural(pending.length, 'familia', 'familias')})</h3>
        <ul className="space-y-1">{pending.slice(0, 40).map((f) => <li key={f.key}>{names(f)}</li>)}</ul>
        {pending.length > 40 && <p className="text-muted">y {pending.length - 40} más</p>}
      </div>
    </div>
  )
}
