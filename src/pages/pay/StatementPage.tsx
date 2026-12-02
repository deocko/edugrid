import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { AccessDenied } from '../../components/guards'
import { InvoiceActions } from '../../components/InvoiceActions'
import { Badge, Button, Card, DemoBadge, EmptyState, LinkButton, Modal, Notice, PageHeader, Textarea, type Tone } from '../../components/ui'
import type { Payment } from '../../data/types'
import { formaDePago, nombreDe, reciboDePago } from '../../lib/cobro'
import { useCobro } from '../../lib/cobroCliente'
import { formatDate, formatMoney, nowISO } from '../../lib/format'
import { STATUS_LABEL, studentBalance, studentCharges, type ChargeStatus } from '../../lib/finance'
import { canSeeStudent, groupLabel, studentName } from '../../lib/scope'
import { useApp } from '../../state/context'

const TONE: Record<ChargeStatus, Tone> = { pagado: 'exito', parcial: 'aviso', vencido: 'peligro', pendiente: 'neutro' }

export function StatementPage() {
  const { id = '' } = useParams()
  const { db, session, log } = useApp()
  const [cancelar, setCancelar] = useState<Payment | null>(null)
  const student = db.students.find((s) => s.id === id)
  const allowed = canSeeStudent(db, session, id)
  const logged = useRef('')
  useEffect(() => {
    if (!allowed || !student || logged.current === id) return
    logged.current = id
    void log({ action: 'Consultó estado de cuenta', detail: studentName(student), kind: 'acceso' })
  }, [allowed, student, id, log])

  if (!student || !allowed) return <AccessDenied detail={`Estado de cuenta del alumno ${id}`} />
  const charges = studentCharges(db, id)
  const bal = studentBalance(db, id)
  const isAdmin = session.role === 'admin'

  return (
    <>
      <PageHeader
        title="Estado de cuenta"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {studentName(student)} · {groupLabel(db, student.groupId)} · Ciclo 2026-2027 <DemoBadge />
          </span>
        }
        actions={
          <>
            {isAdmin && <LinkButton to={`/pagos?registrar=1&alumno=${id}`} icon="pagos">Registrar pago</LinkButton>}
            <Button variant="secundario" onClick={() => window.print()} className="no-print">Imprimir</Button>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="card-tint rounded-2xl border p-4 shadow-sm"><p className="text-sm text-muted">Total de cargos</p><p className="text-2xl font-extrabold text-heading">{formatMoney(bal.total)}</p></div>
        <div className="card-tint rounded-2xl border p-4 shadow-sm"><p className="text-sm text-muted">Pagado</p><p className="text-2xl font-extrabold text-success">{formatMoney(bal.paid)}</p></div>
        <div className="card-tint rounded-2xl border p-4 shadow-sm"><p className="text-sm text-muted">Saldo pendiente</p><p className={`text-2xl font-extrabold ${bal.overdue ? 'text-danger' : 'text-heading'}`}>{formatMoney(bal.balance)}</p>{bal.overdue > 0 && <p className="text-sm text-danger">{formatMoney(bal.overdue)} vencido</p>}</div>
      </div>
      <Card title="Movimientos">
        {charges.length === 0 ? (
          <EmptyState icon="pagos" title="Sin cargos registrados">Aquí aparecen las colegiaturas, inscripciones y otros cargos en cuanto la escuela los genera.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {charges.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-heading">{c.description}</p>
                    <p className="text-sm text-muted">Vence {formatDate(c.dueDate)} · Cargo {formatMoney(c.amount)}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
                    {c.balance > 0 && <p className="mt-1 text-sm font-semibold text-heading">Saldo {formatMoney(c.balance)}</p>}
                  </div>
                </div>
                {c.payments.length + c.cancelled.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {c.cancelled.map((p) => (
                      <li key={p.id} className="flex flex-col gap-1 rounded-xl border border-dashed border-line px-3 py-2 text-sm md:flex-row md:items-center md:justify-between" data-pago-cancelado={p.id}>
                        <span className="text-muted">
                          <span className="line-through">Pago {formatDate(p.paidAt)} · {formaDePago(p)}{p.reference ? ` · ${p.method === 'tarjeta' && p.channel !== 'en-linea' ? 'Folio ' : ''}${p.reference}` : ''} · {formatMoney(p.amount)}</span>
                          <span className="block text-xs">Cancelado {p.cancelledAt ? formatDate(p.cancelledAt) : ''}{p.cancelledBy ? ` por ${nombreDe(db, p.cancelledBy)}` : ''}{p.cancelReason ? ` · ${p.cancelReason}` : ''}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge tone="peligro">Cancelado</Badge>
                          <ReciboAcciones pagoId={p.id} />
                        </span>
                      </li>
                    ))}
                    {c.payments.map((p) => {
                      const inv = db.invoices.find((i) => i.id === p.invoiceId)
                      return (
                        <li key={p.id} className="flex flex-col gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm md:flex-row md:items-center md:justify-between" data-pago={p.id}>
                          <span>
                            Pago {formatDate(p.paidAt)} · {formaDePago(p)}{p.reference ? ` · ${p.method === 'tarjeta' && p.channel !== 'en-linea' ? 'Folio ' : ''}${p.reference}` : ''} · <strong className="text-heading">{formatMoney(p.amount)}</strong>
                            <span className="mt-1 flex flex-wrap items-center gap-2"><ReciboAcciones pagoId={p.id} />{isAdmin && <Button variant="fantasma" icon="borrar" onClick={() => setCancelar(p)} aria-label={`Cancelar pago ${p.reference}`}>Cancelar pago</Button>}</span>
                          </span>
                          {inv ? (
                            <span className="flex flex-wrap items-center gap-2">
                              <Badge tone={inv.status === 'vigente' ? 'info' : 'peligro'}>Factura {inv.serie}-{inv.folio}{inv.status === 'cancelada' ? ' cancelada' : ''}</Badge>
                              <InvoiceActions invoice={inv} />
                            </span>
                          ) : isAdmin ? (
                            <LinkButton to={`/facturacion?pago=${p.id}`} variant="fantasma" icon="factura">Facturar este pago</LinkButton>
                          ) : (
                            <span className="text-xs text-muted">Sin factura. Solicítala en la escuela.</span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-4 text-sm no-print">
        <LinkButton to={isAdmin ? '/pagos' : session.role === 'alumno' ? '/alumno/pagos' : '/familia/pagos'} variant="fantasma" icon="izquierda">Volver a pagos</LinkButton>
      </p>
      <Modal open={!!cancelar} onClose={() => setCancelar(null)} title="Cancelar pago">
        {cancelar && <CancelarPago pago={cancelar} onDone={() => setCancelar(null)} />}
      </Modal>
    </>
  )
}

/** Ver o pedir el recibo de un pago. */
function ReciboAcciones({ pagoId }: { pagoId: string }) {
  const { db, session } = useApp()
  const { emitirRecibo } = useCobro()
  const [busy, setBusy] = useState(false)
  const r = reciboDePago(db, pagoId)
  if (r) return <LinkButton to={`/pagos/recibo/${r.id}`} variant="fantasma" icon="factura">Recibo {r.folio}</LinkButton>
  // Pagos de antes del Mensaje 20: la escuela puede emitir su recibo.
  if (session.role !== 'admin') return null
  return (
    <Button variant="fantasma" icon="factura" disabled={busy} onClick={() => { setBusy(true); void emitirRecibo(pagoId).finally(() => setBusy(false)) }}>
      {busy ? 'Emitiendo…' : 'Emitir recibo'}
    </Button>
  )
}

/** Los pagos no se borran ni se editan: se cancelan con motivo; el saldo vuelve al cargo y el recibo queda cancelado. */
function CancelarPago({ pago, onDone }: { pago: Payment; onDone: () => void }) {
  const { db, session, act } = useApp()
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inv = db.invoices.find((i) => i.id === pago.invoiceId && i.status === 'vigente')
  const recibo = reciboDePago(db, pago.id)
  const cargo = db.charges.find((c) => c.id === pago.chargeId)
  const confirmar = async () => {
    if (!motivo.trim()) return setError('Escribe el motivo de la cancelación.')
    setBusy(true)
    const at = nowISO()
    await act(
      async (repo) => {
        await repo.update('payments', pago.id, { cancelledAt: at, cancelledBy: session.personId, cancelReason: motivo.trim() })
        if (recibo) await repo.update('paymentReceipts', recibo.id, { status: 'cancelado', cancelledAt: at, cancelledBy: session.personId })
      },
      { action: 'Canceló pago', detail: `${cargo?.description ?? ''} · ${formatMoney(pago.amount)} · ${pago.reference}${recibo ? ` · recibo ${recibo.folio}` : ''} · Motivo: ${motivo.trim()}` },
    )
    onDone()
  }
  if (inv) return <Notice tone="aviso">Este pago tiene la factura {inv.serie}-{inv.folio} vigente. Cancela primero la factura en Facturación.</Notice>
  return (
    <div className="space-y-3" data-cancelar-pago>
      <p className="text-sm">
        Se cancela el pago de <strong>{formatMoney(pago.amount)}</strong> ({pago.reference}). El monto vuelve al saldo de «{cargo?.description}»{recibo ? <> y el recibo <strong>{recibo.folio}</strong> queda cancelado</> : ''}. No se borra: queda en el historial y en la bitácora.
      </p>
      <label className="block text-sm font-semibold text-heading">
        Motivo
        <Textarea className="mt-1" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </label>
      {error && <Notice tone="peligro">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="secundario" onClick={onDone}>Volver</Button>
        <Button variant="peligro" onClick={() => void confirmar()} disabled={busy}>{busy ? 'Cancelando…' : 'Cancelar pago'}</Button>
      </div>
    </div>
  )
}
