import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { AccessDenied } from '../../components/guards'
import { Badge, Button, Card, DemoBadge, LinkButton, Notice, PageHeader } from '../../components/ui'
import type { EmailStatus } from '../../data/types'
import { CANAL_LABEL, formaDePago, nombreDe } from '../../lib/cobro'
import { saveFile } from '../../lib/env'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { buildReciboPdf, responsableDe } from '../../lib/reciboPdf'
import { canSeeStudent, groupLabel, studentName } from '../../lib/scope'
import { useApp } from '../../state/context'

const CORREO: Record<EmailStatus['estado'], string> = {
  enviado: 'Enviado por correo',
  demo: 'Correo registrado (modo demo: no se envía)',
  pendiente: 'Correo pendiente',
  'sin-correo': 'El responsable no tiene correo registrado',
  error: 'No se pudo enviar el correo',
}

/** Recibo de un pago (/pagos/recibo/:id): ver, imprimir y descargar en PDF. No es una factura (CFDI). */
export function ReceiptPage() {
  const { id = '' } = useParams()
  const { db, session, esDemo, log } = useApp()
  const r = db.paymentReceipts.find((x) => x.id === id)
  const [aviso, setAviso] = useState('')
  const [busy, setBusy] = useState(false)
  const permitido = !!r && session.role !== 'docente' && canSeeStudent(db, session, r.studentId)
  const logged = useRef('')
  useEffect(() => {
    if (!permitido || !r || logged.current === r.id) return
    logged.current = r.id
    void log({ action: 'Consultó recibo de pago', detail: r.folio, kind: 'acceso' })
  }, [permitido, r, log])
  if (!r || !permitido) return <AccessDenied detail={`Recibo ${id}`} />
  const student = db.students.find((s) => s.id === r.studentId)
  const cargo = db.charges.find((c) => c.id === r.chargeId)
  const demo = esDemo || r.reference.startsWith('DEMO-')
  const descargar = async () => {
    setBusy(true)
    setAviso('')
    try {
      const res = await saveFile(await buildReciboPdf(db, r, demo), `Recibo-${r.folio}.pdf`)
      if (res === 'no-disponible') setAviso('En esta vista previa no se pueden descargar archivos. Usa «Imprimir» y elige «Guardar como PDF».')
    } catch {
      setAviso('No se pudo generar el PDF. Usa «Imprimir».')
    } finally {
      setBusy(false)
    }
  }
  const filas: [string, string][] = [
    ['Fecha del pago', formatDate(r.paidAt)],
    ['Recibido de', responsableDe(db, r) || '—'],
    ['Alumno', student ? `${studentName(student)} · ${groupLabel(db, student.groupId)}` : '—'],
    ['Concepto', cargo?.description ?? '—'],
    ['Monto', formatMoney(r.amount)],
    // La tarjeta ya dice si fue en terminal o en línea (Mensaje 29); las demás llevan el canal.
    ['Forma de pago', r.method === 'tarjeta' ? formaDePago(r) : `${formaDePago(r)} · ${CANAL_LABEL[r.channel]}`],
    [r.method === 'tarjeta' && r.channel === 'ventanilla' ? 'Folio de autorización' : 'Referencia', r.reference || '—'],
    [r.channel === 'deposito' ? 'Validó' : 'Registró', nombreDe(db, r.issuedBy)],
    ['Emitido', formatDateTime(r.issuedAt)],
  ]
  return (
    <>
      <PageHeader
        title={`Recibo ${r.folio}`}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2">{db.meta.school.name}{demo && <DemoBadge />}</span>}
        actions={
          <>
            <Button variant="secundario" icon="descargar" onClick={() => void descargar()} disabled={busy} className="no-print">{busy ? 'Generando…' : 'Descargar PDF'}</Button>
            <Button variant="secundario" onClick={() => window.print()} className="no-print">Imprimir</Button>
          </>
        }
      />
      {aviso && <div className="mb-4 no-print" role="status"><Notice tone="info">{aviso}</Notice></div>}
      <Card title="Recibo de pago" action={r.status === 'vigente' ? <Badge tone="exito">Vigente</Badge> : <Badge tone="peligro">Cancelado</Badge>}>
        <div data-recibo-detalle={r.folio}>
          {r.status === 'cancelado' && (
            <div className="mb-3"><Notice tone="peligro">Este recibo se canceló{r.cancelledAt ? ` el ${formatDate(r.cancelledAt)}` : ''}{r.cancelledBy ? ` (${nombreDe(db, r.cancelledBy)})` : ''}. El monto volvió al saldo del cargo.</Notice></div>
          )}
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
            <dt className="text-sm text-muted">Folio</dt>
            <dd className="font-mono font-semibold text-heading">{r.folio}</dd>
            {filas.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="font-semibold break-words text-heading">{v}</dd>
              </div>
            ))}
          </dl>
          {r.email && <p className="mt-3 text-sm text-muted no-print" data-recibo-correo={r.email.estado}>{CORREO[r.email.estado]}{r.email.para.length ? `: ${r.email.para.join(', ')}` : ''}</p>}
          <p className="mt-4 border-t border-line pt-3 text-sm text-muted">Este recibo no es una factura (CFDI). Si necesitas factura, solicítala a la escuela. El pago se hizo a la cuenta de la escuela.</p>
        </div>
      </Card>
      <p className="mt-4 text-sm no-print">
        <LinkButton to={`/pagos/estado/${r.studentId}`} variant="fantasma" icon="izquierda">Estado de cuenta</LinkButton>
      </p>
    </>
  )
}
