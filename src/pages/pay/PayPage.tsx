import { Grupo, GrupoDeColores } from '../../components/Pila'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BotonExportar } from '../../components/BotonExportar'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, Card, EmptyState, Field, Input, LinkButton, Modal, Notice, PageHeader, Select, Stat, Table, Tabs, Textarea, TD, TH } from '../../components/ui'
import type { Charge, ConceptKind, Level, Payment, PaymentConcept, PaymentChannel, PaymentMethod, PaymentReceipt, PaymentReview, Reminder, TerminalProveedor } from '../../data/types'
import { formatoTamano, useCobro } from '../../lib/cobroCliente'
import { conektaConectada, formaDePago, MENSAJE_FALTA_FOLIO, nombreDe, TERMINALES } from '../../lib/cobro'
import { demoDate, formatDate, formatMoney, nowISO, todayISO, uid, plural } from '../../lib/format'
import { chargeView, monthCollection, studentCharges } from '../../lib/finance'
import { LEVEL_LABEL, LEVELS, groupLabel, levelOfGroup, schoolLevels, studentName } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import { StatList } from '../../components/StatList'
import { FilaEnlace } from '../../components/FilaEnlace'
import { useVista } from '../../lib/modoSencillo'
import { puedeIr, rutaPago } from '../../lib/destinos'
import { DateInput } from '../../components/DateInput'

/** Siguiente referencia REF-DEMO consecutiva, para que todos los pagos tengan una. */
const nextReference = (refs: string[]) => {
  const nums = refs.map((r) => /^REF-DEMO-(\d+)$/.exec(r)?.[1]).filter((n): n is string => !!n).map(Number)
  return `REF-DEMO-${nums.length ? Math.max(...nums) + 1 : 1000}`
}

type View = 'adeudos' | 'recibidos' | 'validar' | 'pago' | 'cargos' | 'conceptos'
const VISTAS: View[] = ['adeudos', 'recibidos', 'validar', 'pago', 'cargos', 'conceptos']

export function PayPage() {
  const [params, setParams] = useSearchParams()
  const reg = params.get('registrar')
  const view: View = reg === 'cargo' ? 'cargos' : reg ? 'pago' : (VISTAS.find((v) => v === params.get('vista')) ?? 'adeudos')
  const preStudent = params.get('alumno') ?? ''
  const { db, session, esDemo } = useApp()
  const { sencillo } = useVista()
  // E3: los comprobantes que suben las familias y los pagos que registra otra persona llegan sin recargar.
  useDatosAlDia()
  const porValidar = db.paymentReviews.filter((r) => r.status === 'en-revision').length
  return (
    <>
      <PageHeader
        title="Pagos y cuotas"
        corto="Pagos"
        subtitle={conektaConectada(db.meta) ? 'Cargos, cobros y adeudos. Pago en línea con Conekta.' : esDemo ? 'Cargos, cobros y adeudos. Pago en línea en modo demo.' : 'Cargos, cobros y adeudos.'}
        actions={
          <>
            {sencillo && view !== 'pago' && <Button icon="mas" onClick={() => setParams({ vista: 'pago' })}>Registrar pago</Button>}
            {puedeIr(session, '/admin/cobro') && <span className="contents" data-extra=""><LinkButton to="/admin/cobro" variant="secundario" icon="cartera">Formas de cobro</LinkButton></span>}
          </>
        }
      />
      {/* Mensaje 88: en modo sencillo se ven los adeudos y «Registrar pago»; las demás secciones, con «Ver todo». */}
      <div data-extra={view === 'adeudos' || view === 'pago' ? '' : undefined}><Tabs
        label="Secciones de pagos"
        value={view}
        onChange={(v) => setParams({ vista: v }, { replace: true })}
        options={[{ value: 'adeudos', label: 'Adeudos' }, { value: 'recibidos', label: 'Pagos recibidos' }, { value: 'validar', label: porValidar ? `Por validar (${porValidar})` : 'Por validar' }, { value: 'pago', label: 'Registrar pago' }, { value: 'cargos', label: 'Cargos' }, { value: 'conceptos', label: 'Conceptos' }]}
      /></div>
      {view === 'adeudos' && <Debts />}
      {view === 'recibidos' && <Recibidos />}
      {view === 'validar' && <PorValidar />}
      {view === 'pago' && <RegisterPayment initialStudent={preStudent} />}
      {view === 'cargos' && <Charges initialStudent={preStudent} />}
      {view === 'conceptos' && <Concepts />}
    </>
  )
}

/** Mensaje 86: pagos recibidos este mes; cada uno abre su recibo. */
function Recibidos() {
  const { db } = useApp()
  const { collected, expected, payments } = monthCollection(db, todayISO())
  const lista = [...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id.localeCompare(a.id))
  return (
    <Card title="Pagos recibidos este mes" action={<span className="text-sm font-semibold text-heading">{formatMoney(collected)} de {formatMoney(expected)}</span>}>
      {lista.length === 0 ? (
        <EmptyState icon="pagos" title="Aún no hay pagos este mes">En cuanto registres uno en «Registrar pago» aparecerá aquí con su recibo.</EmptyState>
      ) : (
        <ul className="divide-y divide-line" data-pagos-recibidos>
          {lista.map((p) => <li key={p.id}><FilaPago pago={p} /></li>)}
        </ul>
      )}
    </Card>
  )
}

/** Un pago: abre su recibo (o el estado de cuenta, si el recibo aún no se emite). */
function FilaPago({ pago: p }: { pago: Payment }) {
  const { db } = useApp()
  return (
    <FilaEnlace to={rutaPago(db, p)} className="text-sm" abre="Pago de">
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-semibold text-heading">{studentName(db.students.find((s) => s.id === p.studentId))}</span>
          <span className="block text-xs text-muted" data-pago-reciente={p.id}>{formatDate(p.paidAt)} · {formaDePago(p)}{p.method === 'tarjeta' && p.channel !== 'en-linea' && p.reference ? ` · Folio ${p.reference}` : ''}{p.cancelledAt ? ' · Cancelado' : ''}</span>
        </span>
        <span className="font-semibold whitespace-nowrap text-heading">{formatMoney(p.amount)}</span>
      </span>
    </FilaEnlace>
  )
}

function Debts() {
  const { db, session, act } = useApp()
  const today = todayISO()
  const rows = useMemo(() => {
    const views = db.charges.map((c) => chargeView(db, c, today)).filter((c) => c.status === 'vencido')
    const by = new Map<string, number>()
    for (const v of views) by.set(v.studentId, (by.get(v.studentId) ?? 0) + v.balance)
    return [...by.entries()].map(([studentId, overdue]) => ({ student: db.students.find((s) => s.id === studentId)!, overdue })).filter((r) => r.student).sort((a, b) => b.overdue - a.overdue)
  }, [db, today])
  const total = rows.reduce((s, r) => s + r.overdue, 0)
  const { collected: monthPaid, expected: monthExpected, payments: monthPayments } = monthCollection(db, today)
  const remindedToday = (studentId: string) => db.reminders.some((r) => r.studentId === studentId && r.createdAt.startsWith(today))
  /** Último pago vigente del alumno: método y fecha. */
  const ultimoPago = (studentId: string) => db.payments.filter((p) => p.studentId === studentId && !p.cancelledAt).sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id.localeCompare(a.id))[0]
  const parciales = useMemo(
    () => db.charges.map((c) => chargeView(db, c, today)).filter((c) => c.paid > 0 && c.balance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [db, today],
  )

  const remind = async (list: typeof rows) => {
    const reminders: Reminder[] = list.filter((r) => !remindedToday(r.student.id)).flatMap((r) =>
      r.student.guardianIds.map((gid) => ({ id: uid('rc'), studentId: r.student.id, guardianId: gid, amount: r.overdue, createdAt: nowISO(), createdBy: session.personId, message: `Te recordamos que ${r.student.firstName} tiene un saldo vencido de ${formatMoney(r.overdue)}. Si ya pagaste, por favor ignora este mensaje.` })),
    )
    if (reminders.length === 0) return
    await act((repo) => repo.insert('reminders', reminders), { action: 'Envió recordatorios de pago', detail: plural(new Set(reminders.map((r) => r.studentId)).size, 'estudiante', 'estudiantes') })
  }

  return (
    <>
      <GrupoDeColores>
      <Grupo titulo="Resumen de cobranza" className="piezas mb-4 grid grid-cols-2 gap-3" datos={{ 'data-extra': '' }}>
        <Stat ancha label="Adeudo vencido" value={formatMoney(total)} icon="alerta" tone="peligro" action="Ver por alumna o alumno" details={<StatList rows={[...rows].sort((a, b) => b.overdue - a.overdue).map((r) => ({ key: r.student.id, label: studentName(r.student), value: formatMoney(r.overdue), to: `/pagos/estado/${r.student.id}` }))} empty="No hay adeudos vencidos." />} />
        <Stat ancha label="Cobrado este mes" value={formatMoney(monthPaid)} hint={`de ${formatMoney(monthExpected)} esperado · ${plural(monthPayments.length, 'pago', 'pagos')}`} icon="pagos" tone="exito" action="Ver pagos" details={<StatList rows={monthPayments.map((p) => ({ key: p.id, label: studentName(db.students.find((s) => s.id === p.studentId)), value: `${formatMoney(p.amount)} · ${formatDate(p.paidAt)}`, to: rutaPago(db, p) }))} empty="Aún no hay pagos este mes." />} />
        <Stat label="Estudiantes con atraso" value={rows.length} hint={`de ${plural(db.students.filter((s) => s.status === 'activo').length, 'estudiante', 'estudiantes')}`} icon="alumnos" tone="aviso" progress={rows.length / Math.max(1, db.students.filter((s) => s.status === 'activo').length)} details={<StatList rows={rows.map((r) => ({ key: r.student.id, label: studentName(r.student), value: groupLabel(db, r.student.groupId), to: `/pagos/estado/${r.student.id}` }))} empty="Todas las familias están al corriente." />} />
        <Stat label="Recordatorios enviados" value={db.reminders.length} icon="campana" tone="info" details={<StatList rows={[...db.reminders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50).map((r) => ({ key: r.id, label: studentName(db.students.find((s) => s.id === r.studentId)), value: `${formatMoney(r.amount)} · ${formatDate(r.createdAt)}`, to: `/pagos/estado/${r.studentId}` }))} empty="Aún no se han enviado recordatorios." />} />
      </Grupo>
      <Card
        title="Alumnado con saldo vencido"
        action={
          <span className="inline-flex flex-wrap items-center gap-2">
              <span className="contents" data-extra=""><BotonExportar
                datos={() => ({
                  archivo: 'pagos-adeudos-vencidos',
                  hoja: 'Adeudos vencidos',
                  columnas: ['Alumna o alumno', 'Grupo', 'Vencido', 'Recordatorio'],
                  filas: rows.map((r) => [studentName(r.student), groupLabel(db, r.student.groupId), r.overdue, remindedToday(r.student.id) ? 'Recordado hoy' : 'Sin recordar hoy']),
                })}
              /></span>
              {rows.length > 0 && <Button variant="secundario" icon="campana" onClick={() => void remind(rows)}>Recordar a todos</Button>}
            </span>
        }
      >
        {rows.length === 0 ? (
          <EmptyState icon="check" title="No hay adeudos vencidos">Todas las familias están al corriente.</EmptyState>
        ) : (
          <Table caption="Adeudos vencidos">
            <thead>
              <tr>
                <th className={TH}>Alumna o alumno</th>
                <th className={`${TH} text-right`}>Vencido</th>
                <th className={TH} data-extra="">Último pago</th>
                <th className={`${TH} text-right`} data-extra="">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student.id}>
                  <td className={TD}>
                    <Link to={`/pagos/estado/${r.student.id}`} className="inline-flex min-h-11 items-center font-semibold text-link no-underline hover:underline">{studentName(r.student)}</Link>
                    <p className="text-xs text-muted">{groupLabel(db, r.student.groupId)}</p>
                  </td>
                  <td className={`${TD} text-right font-bold whitespace-nowrap text-danger`}>{formatMoney(r.overdue)}</td>
                  <td className={`${TD} text-sm whitespace-nowrap`} data-extra="">{(() => { const u = ultimoPago(r.student.id); return u ? `${formaDePago(u)} · ${formatDate(u.paidAt)}` : 'Sin pagos' })()}</td>
                  <td className={`${TD} text-right`} data-extra="">
                    {remindedToday(r.student.id) ? <Badge tone="exito">Recordado hoy</Badge> : <Button variant="fantasma" icon="campana" onClick={() => void remind([r])}>Recordar</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Grupo datos={{ 'data-extra': '' }}><Card title="Cargos con pago parcial" className="mt-4">
        {parciales.length === 0 ? (
          <p className="text-sm text-muted">No hay cargos con pago parcial.</p>
        ) : (
          <Table caption="Cargos con pago parcial">
            <thead>
              <tr>
                <th className={TH}>Alumna o alumno</th>
                <th className={TH}>Cargo</th>
                <th className={`${TH} text-right`}>Pagado</th>
                <th className={`${TH} text-right`}>Saldo</th>
                <th className={TH}>Último pago</th>
              </tr>
            </thead>
            <tbody data-parciales>
              {parciales.map((c) => {
                const u = c.payments.at(-1)
                const st = db.students.find((s) => s.id === c.studentId)
                return (
                  <tr key={c.id}>
                    <td className={TD}><Link to={`/pagos/estado/${c.studentId}`} className="inline-flex min-h-11 items-center font-semibold text-link no-underline hover:underline">{studentName(st)}</Link></td>
                    <td className={TD}>{c.description}<p className="text-xs text-muted">Vence {formatDate(c.dueDate)}</p></td>
                    <td className={`${TD} text-right whitespace-nowrap`}>{formatMoney(c.paid)} de {formatMoney(c.amount)}</td>
                    <td className={`${TD} text-right font-bold whitespace-nowrap ${c.status === 'vencido' ? 'text-danger' : 'text-heading'}`}>{formatMoney(c.balance)}</td>
                    <td className={`${TD} text-sm whitespace-nowrap`}>{u ? `${formaDePago(u)} · ${formatDate(u.paidAt)}` : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card></Grupo>
      </GrupoDeColores>
    </>
  )
}

/** Depósitos con comprobante que subieron las familias: la escuela los aprueba (pago + recibo) o los rechaza con motivo. */
function PorValidar() {
  const { db } = useApp()
  const [viendo, setViendo] = useState<PaymentReview | null>(null)
  const [rechazando, setRechazando] = useState<PaymentReview | null>(null)
  const [hecho, setHecho] = useState<{ tipo: 'aprobado'; recibo: PaymentReceipt | null; monto: number } | { tipo: 'rechazado' } | null>(null)
  const pendientes = db.paymentReviews.filter((r) => r.status === 'en-revision').sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
  const revisados = db.paymentReviews.filter((r) => r.status !== 'en-revision').sort((a, b) => (b.reviewedAt ?? '').localeCompare(a.reviewedAt ?? '')).slice(0, 10)
  return (
    <>
      {hecho?.tipo === 'aprobado' && (
        <div className="mb-4" role="status"><Notice tone="exito" icon="check">Depósito aprobado: pago de {formatMoney(hecho.monto)} aplicado{hecho.recibo ? <> con recibo <Link to={`/pagos/recibo/${hecho.recibo.id}`} className="font-semibold underline">{hecho.recibo.folio}</Link></> : ''}.</Notice></div>
      )}
      {hecho?.tipo === 'rechazado' && <div className="mb-4" role="status"><Notice tone="info">Depósito rechazado. La familia ve el motivo y puede volver a subir su comprobante.</Notice></div>}
      <Card title="Depósitos por validar">
        {pendientes.length === 0 ? (
          <EmptyState icon="check" title="No hay depósitos por validar">Cuando una familia suba su comprobante, aparece aquí.</EmptyState>
        ) : (
          <ul className="divide-y divide-line" data-por-validar>
            {pendientes.map((r) => {
              const st = db.students.find((s) => s.id === r.studentId)
              const c = db.charges.find((x) => x.id === r.chargeId)
              return (
                <li key={r.id} className="flex flex-col gap-2 py-3 text-sm md:flex-row md:items-center md:justify-between" data-revision={r.id}>
                  <div className="min-w-0">
                    <p className="font-semibold text-heading">{studentName(st)} · {formatMoney(r.amount)}</p>
                    <p className="text-muted">{c?.description ?? ''} · Folio {r.operationFolio}</p>
                    <p className="text-xs text-muted">Envió {nombreDe(db, r.submittedBy)} · {formatDate(r.submittedAt)} · {r.attachment.name} ({formatoTamano(r.attachment.size)})</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secundario" icon="ojo" onClick={() => setViendo(r)}>Ver comprobante</Button>
                    <Aprobar review={r} onDone={(recibo, monto) => setHecho({ tipo: 'aprobado', recibo, monto })} />
                    <Button variant="peligro" onClick={() => setRechazando(r)}>Rechazar</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {revisados.length > 0 && (
        <Card title="Revisados recientemente" className="mt-4">
          <ul className="divide-y divide-line">
            {revisados.map((r) => (
              <li key={r.id}><FilaEnlace to={r.paymentId ? rutaPago(db, { id: r.paymentId, studentId: r.studentId }) : `/pagos/estado/${r.studentId}`} className="text-sm"><span className="flex items-center justify-between gap-2">
                <span>{studentName(db.students.find((s) => s.id === r.studentId))} · {formatMoney(r.amount)} · Folio {r.operationFolio}{r.reason ? ` · ${r.reason}` : ''}</span>
                {r.status === 'aprobado' ? <Badge tone="exito">Aprobado</Badge> : <Badge tone="peligro">Rechazado</Badge>}
              </span></FilaEnlace></li>
            ))}
          </ul>
        </Card>
      )}
      <Modal open={!!viendo} onClose={() => setViendo(null)} title="Comprobante">
        {viendo && <VerComprobante review={viendo} />}
      </Modal>
      <Modal open={!!rechazando} onClose={() => setRechazando(null)} title="Rechazar depósito">
        {rechazando && <Rechazar review={rechazando} onDone={() => { setRechazando(null); setHecho({ tipo: 'rechazado' }) }} />}
      </Modal>
    </>
  )
}

function VerComprobante({ review }: { review: PaymentReview }) {
  const { verComprobante } = useCobro()
  const [datos, setDatos] = useState<string | null>(review.attachment.dataUrl ?? null)
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (datos) return
    void verComprobante(review.attachment.id).then(setDatos).catch((e: unknown) => setError(e instanceof Error ? e.message : 'No se pudo abrir el comprobante.'))
  }, [datos, review.attachment.id, verComprobante])
  // El PDF se muestra con una dirección blob: (los datos no salen del navegador).
  useEffect(() => {
    if (!datos || review.attachment.mime !== 'application/pdf') return
    let u = ''
    void fetch(datos).then((r) => r.blob()).then((b) => setUrl((u = URL.createObjectURL(b))))
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [datos, review.attachment.mime])
  if (error) return <Notice tone="peligro">{error}</Notice>
  if (!datos) return <p className="text-sm text-muted">Abriendo comprobante…</p>
  return (
    <div className="space-y-2" data-comprobante>
      <p className="text-sm text-muted">{review.attachment.name} · {formatoTamano(review.attachment.size)} · Folio {review.operationFolio}</p>
      {review.attachment.mime === 'application/pdf' ? (url ? <iframe src={url} title="Comprobante en PDF" className="h-[60vh] w-full rounded-xl border border-line" /> : null) : <img src={datos} alt={`Comprobante del depósito ${review.operationFolio}`} className="mx-auto max-h-[60vh] rounded-xl border border-line" />}
    </div>
  )
}

function Aprobar({ review, onDone }: { review: PaymentReview; onDone: (r: PaymentReceipt | null, monto: number) => void }) {
  const { db, session, act } = useApp()
  const { emitirRecibo } = useCobro()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const aprobar = async () => {
    const c = db.charges.find((x) => x.id === review.chargeId)
    const saldo = c ? chargeView(db, c).balance : 0
    if (review.amount > saldo + 0.001) return setError(`El depósito (${formatMoney(review.amount)}) es mayor que el saldo actual (${formatMoney(saldo)}). Recházalo con el motivo o registra el pago a mano.`)
    setBusy(true)
    const p: Payment = { id: uid('pg'), chargeId: review.chargeId, studentId: review.studentId, amount: review.amount, method: 'transferencia', paidAt: review.submittedAt.slice(0, 10), reference: review.operationFolio, registeredBy: session.personId, invoiceId: null, channel: 'deposito' }
    await act(
      async (repo) => {
        await repo.insert('payments', [p])
        await repo.update('paymentReviews', review.id, { status: 'aprobado', reviewedAt: nowISO(), reviewedBy: session.personId, paymentId: p.id })
      },
      { action: 'Aprobó depósito', detail: `${studentName(db.students.find((s) => s.id === review.studentId))} · ${c?.description ?? ''} · ${formatMoney(p.amount)} · folio ${review.operationFolio}` },
    )
    const recibo = await emitirRecibo(p.id).catch(() => null)
    onDone(recibo, p.amount)
  }
  return (
    <>
      <Button icon="check" onClick={() => void aprobar()} disabled={busy}>{busy ? 'Aprobando…' : 'Aprobar'}</Button>
      {error && <span className="basis-full"><Notice tone="peligro">{error}</Notice></span>}
    </>
  )
}

function Rechazar({ review, onDone }: { review: PaymentReview; onDone: () => void }) {
  const { db, session, act } = useApp()
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const rechazar = async () => {
    if (!motivo.trim()) return setError('Escribe el motivo: la familia lo verá para corregir su comprobante.')
    await act((repo) => repo.update('paymentReviews', review.id, { status: 'rechazado', reason: motivo.trim(), reviewedAt: nowISO(), reviewedBy: session.personId }), {
      action: 'Rechazó depósito',
      detail: `${studentName(db.students.find((s) => s.id === review.studentId))} · ${formatMoney(review.amount)} · folio ${review.operationFolio} · Motivo: ${motivo.trim()}`,
    })
    onDone()
  }
  return (
    <div className="space-y-3" data-rechazar>
      <p className="text-sm">Depósito de {formatMoney(review.amount)}, folio {review.operationFolio}. La familia verá el motivo y podrá volver a subir su comprobante.</p>
      <label className="block text-sm font-semibold text-heading">
        Motivo del rechazo
        <Textarea className="mt-1" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </label>
      {error && <Notice tone="peligro">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="secundario" onClick={onDone}>Volver</Button>
        <Button variant="peligro" onClick={() => void rechazar()}>Rechazar depósito</Button>
      </div>
    </div>
  )
}

function StudentSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const { db } = useApp()
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Elige a la alumna o al alumno</option>
      {schoolLevels(db).map((l) => (
        <optgroup key={l} label={LEVEL_LABEL[l]}>
          {db.students.filter((s) => s.status === 'activo' && levelOfGroup(db, s.groupId) === l).sort((a, b) => a.lastName.localeCompare(b.lastName)).map((s) => (
            <option key={s.id} value={s.id}>{s.lastName}, {s.firstName} · {groupLabel(db, s.groupId)}</option>
          ))}
        </optgroup>
      ))}
    </Select>
  )
}

function RegisterPayment({ initialStudent }: { initialStudent: string }) {
  const { db, session } = useApp()
  const { registrarPago } = useCobro()
  const [studentId, setStudentId] = useState(initialStudent)
  const pending = studentId ? studentCharges(db, studentId).filter((c) => c.balance > 0) : []
  const [chargeId, setChargeId] = useState('')
  const charge = pending.find((c) => c.id === chargeId) ?? pending[0]
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('transferencia')
  // Mensaje 29: la tarjeta se cobra en la terminal física de la escuela o en línea (Conekta).
  const [canalTarjeta, setCanalTarjeta] = useState<'terminal' | 'en-linea'>('terminal')
  const [terminal, setTerminal] = useState<TerminalProveedor>('clip')
  const [date, setDate] = useState(todayISO())
  const [reference, setReference] = useState('')
  const enTerminal = method === 'tarjeta' && canalTarjeta === 'terminal'
  const channel: PaymentChannel = method === 'tarjeta' && canalTarjeta === 'en-linea' ? 'en-linea' : 'ventanilla'
  const terminalProveedor = enTerminal ? terminal : undefined
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ pago: Payment; recibo: PaymentReceipt | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const recent = [...db.payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id.localeCompare(a.id)).slice(0, 8)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!charge) return setError('Elige a una alumna o un alumno con un cargo pendiente.')
    const value = amount === '' ? charge.balance : Number(amount)
    if (!(value > 0)) return setError('Escribe un monto mayor a cero.')
    if (value > charge.balance + 0.001) return setError(`El monto no puede ser mayor al saldo del cargo (${formatMoney(charge.balance)}).`)
    // Tarjeta en terminal: el folio de autorización del voucher es obligatorio (es la prueba del cobro).
    if (enTerminal && !reference.trim()) return setError(MENSAJE_FALTA_FOLIO)
    const p: Payment = {
      id: uid('pg'),
      chargeId: charge.id,
      studentId,
      amount: Math.round(value * 100) / 100,
      method,
      paidAt: date,
      reference: reference.trim() || nextReference(db.payments.map((x) => x.reference)),
      registeredBy: session.personId,
      invoiceId: null,
      channel,
      ...(terminalProveedor ? { terminalProveedor } : {}),
    }
    setBusy(true)
    // Cada pago genera su recibo (folio único) y se manda por correo al responsable.
    let recibo: PaymentReceipt | null = null
    try {
      recibo = await registrarPago(p, { action: 'Registró pago', detail: `${studentName(db.students.find((s) => s.id === studentId))} · ${charge.description} · ${formatMoney(p.amount)} · ${formaDePago({ method, channel, terminalProveedor })}` })
    } catch {
      /* el pago quedó; el recibo se puede emitir desde el estado de cuenta */
    } finally {
      setBusy(false)
    }
    setDone({ pago: p, recibo })
    setAmount('')
    setReference('')
    setChargeId('')
  }

  return (
    <div className="grid gap-4 medio:grid-cols-5">
      <Card title="Registrar pago" className="h-fit medio:col-span-3">
        <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
          <Field label="Alumna o alumno">{(id) => <StudentSelect id={id} value={studentId} onChange={(v) => { setStudentId(v); setChargeId(''); setDone(null) }} />}</Field>
          {studentId && pending.length === 0 && <Notice tone="exito" icon="check">No tiene cargos pendientes.</Notice>}
          {pending.length > 0 && (
            <fieldset>
              <legend className="mb-1 text-sm font-semibold text-heading">Cargo a pagar</legend>
              <ul className="space-y-2">
                {pending.map((c) => (
                  <li key={c.id}>
                    <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm ${charge?.id === c.id ? 'border-trazo bg-info-bg/50' : 'border-line'}`}>
                      <input type="radio" name="cargo" checked={charge?.id === c.id} onChange={() => setChargeId(c.id)} className="size-5 accent-trazo" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-heading">{c.description}</span>
                        <span className="text-xs text-muted">Vence {formatDate(c.dueDate)}{c.status === 'vencido' ? ' · vencido' : ''}</span>
                      </span>
                      <span className="font-bold whitespace-nowrap text-heading">{formatMoney(c.balance)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monto" hint={charge ? `Saldo: ${formatMoney(charge.balance)}` : undefined}>{(id) => <Input id={id} type="number" inputMode="decimal" min={0} step={0.01} placeholder={charge ? String(charge.balance) : '0.00'} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
            <Field label="Forma de pago">
              {(id) => (
                <Select id={id} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                  <option value="efectivo">Efectivo</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="tarjeta">Tarjeta</option>
                </Select>
              )}
            </Field>
            {method === 'tarjeta' && (
              <fieldset className="sm:col-span-2" data-canal-tarjeta>
                <legend className="mb-1 text-sm font-semibold text-heading">¿Cómo se cobró la tarjeta?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {([['terminal', 'En terminal física', 'Clip, Mercado Pago Point u otra terminal de la escuela.'], ['en-linea', 'En línea (Conekta)', 'La familia pagó en la app con Conekta.']] as const).map(([v, t, d]) => (
                    <label key={v} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 text-sm ${canalTarjeta === v ? 'border-trazo bg-info-bg/50' : 'border-line'}`}>
                      <input type="radio" name="canal-tarjeta" value={v} checked={canalTarjeta === v} onChange={() => setCanalTarjeta(v)} className="mt-0.5 size-5 accent-trazo" />
                      <span><span className="block font-semibold text-heading">{t}</span><span className="text-xs text-muted">{d}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {enTerminal && (
              <Field label="Terminal">
                {(id) => (
                  <Select id={id} value={terminal} onChange={(e) => setTerminal(e.target.value as TerminalProveedor)}>
                    {TERMINALES.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </Select>
                )}
              </Field>
            )}
            <Field label="Fecha de pago">{(id) => <DateInput id={id} max={todayISO()} value={date} onChange={(v) => setDate(v)} />}</Field>
            {enTerminal ? (
              <Field label="Folio de autorización" hint="El número de autorización que viene en el voucher de la terminal.">
                {(id) => <Input id={id} value={reference} onChange={(e) => setReference(e.target.value)} required aria-required="true" autoComplete="off" inputMode="text" placeholder="Por ejemplo 123456" />}
              </Field>
            ) : (
              <Field label="Referencia (opcional)">{(id) => <Input id={id} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Si la dejas vacía se asigna REF-DEMO" />}</Field>
            )}
          </div>
          {error && <Notice tone="peligro">{error}</Notice>}
          {done && (
            <div role="status" data-pago-registrado>
              <Notice tone="exito" icon="check">
                Pago de {formatMoney(done.pago.amount)} registrado.{' '}
                {done.recibo && <><Link to={`/pagos/recibo/${done.recibo.id}`} className="font-semibold underline">Recibo {done.recibo.folio}</Link> ·{' '}</>}
                <Link to={`/pagos/estado/${done.pago.studentId}`} className="font-semibold underline">Ver estado de cuenta</Link> ·{' '}
                <Link to={`/facturacion?pago=${done.pago.id}`} className="font-semibold underline">Facturar (factura electrónica demo)</Link>
              </Notice>
            </div>
          )}
          <div className="flex justify-end">
            <Button type="submit" icon="check" disabled={!charge || busy}>{busy ? 'Registrando…' : 'Registrar pago'}</Button>
          </div>
        </form>
      </Card>
      <Card title="Últimos pagos" className="h-fit medio:col-span-2">
        <ul className="divide-y divide-line">
          {recent.map((p) => <li key={p.id}><FilaPago pago={p} /></li>)}
        </ul>
      </Card>
    </div>
  )
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function Charges({ initialStudent }: { initialStudent: string }) {
  const { db, act } = useApp()
  const [studentId, setStudentId] = useState(initialStudent)
  const [conceptId, setConceptId] = useState(db.concepts[0]?.id ?? '')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [msg, setMsg] = useState<{ tone: 'exito' | 'peligro'; text: string } | null>(null)
  const [sinConcepto, setSinConcepto] = useState(false)
  const [, setParams] = useSearchParams()
  const nextMonth = demoDate()
  nextMonth.setMonth(nextMonth.getMonth() + 1)
  const bulkMonth = MONTHS[nextMonth.getMonth()] ?? ''
  const bulkYear = nextMonth.getFullYear()
  const bulkDesc = `Colegiatura de ${bulkMonth} ${bulkYear}`
  const bulkDue = `${bulkYear}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-10`

  const concept = db.concepts.find((c) => c.id === conceptId)
  const selectedStudent = db.students.find((s) => s.id === studentId)
  const level = selectedStudent ? levelOfGroup(db, selectedStudent.groupId) : undefined
  const suggested = concept && level ? concept.amounts[level] : undefined

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!studentId || !concept || !dueDate) return setMsg({ tone: 'peligro', text: 'Elige alumna o alumno, concepto y fecha de vencimiento.' })
    const value = amount === '' ? (suggested ?? 0) : Number(amount)
    if (!(value > 0)) return setMsg({ tone: 'peligro', text: 'El monto debe ser mayor a cero.' })
    const c: Charge = { id: uid('cg'), studentId, conceptId, description: description.trim() || concept.name, amount: value, dueDate, createdAt: nowISO() }
    await act((repo) => repo.insert('charges', [c]), { action: 'Generó cargo', detail: `${studentName(db.students.find((s) => s.id === studentId))} · ${c.description} · ${formatMoney(value)}` })
    setMsg({ tone: 'exito', text: `Cargo de ${formatMoney(value)} generado.` })
    setDescription('')
    setAmount('')
  }

  const bulk = async () => {
    const col = db.concepts.find((c) => c.kind === 'colegiatura' && c.active)
    setSinConcepto(false)
    // Sin concepto de colegiatura no hay tarifa con qué generar: se avisa y se lleva a crearlo (nunca en silencio).
    if (!col) return setSinConcepto(true)
    // Cada alumno con la tarifa de SU nivel (universidad incluida). Un nivel sin tarifa no genera cargos en cero: se avisa.
    const pendientes = db.students.filter((s) => s.status === 'activo' && !db.charges.some((c) => c.studentId === s.id && c.description.toLowerCase() === bulkDesc.toLowerCase()))
    const tarifa = (s: (typeof pendientes)[number]) => { const l = levelOfGroup(db, s.groupId); return l ? col.amounts[l] : undefined }
    const sinTarifa = pendientes.filter((s) => !(Number(tarifa(s)) > 0))
    const rows: Charge[] = pendientes
      .filter((s) => Number(tarifa(s)) > 0)
      .map((s) => ({ id: uid('cg'), studentId: s.id, conceptId: col.id, description: bulkDesc, amount: tarifa(s)!, dueDate: bulkDue, createdAt: nowISO() }))
    const nivelesSin = [...new Set(sinTarifa.map((s) => levelOfGroup(db, s.groupId)).filter((l): l is Level => !!l))].map((l) => LEVEL_LABEL[l]).join(', ')
    const avisoSin = sinTarifa.length ? ` ${plural(sinTarifa.length, 'alumna o alumno quedó', 'alumnas y alumnos quedaron')} sin cargo porque «${col.name}» no tiene tarifa para ${nivelesSin || 'su nivel'}: ajústala en Conceptos.` : ''
    if (rows.length === 0) return setMsg({ tone: sinTarifa.length ? 'peligro' : 'exito', text: sinTarifa.length ? avisoSin.trim() : `Todo el alumnado ya tiene la ${bulkDesc.toLowerCase()}.` })
    await act((repo) => repo.insert('charges', rows), { action: 'Generó colegiaturas', detail: `${bulkDesc} · ${plural(rows.length, 'estudiante', 'estudiantes')}` })
    setMsg({ tone: 'exito', text: `Se generó la ${bulkDesc.toLowerCase()} para ${plural(rows.length, 'estudiante', 'estudiantes')}.${avisoSin}` })
  }

  const recent = [...db.charges].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8)

  return (
    <div className="grid gap-4 medio:grid-cols-5">
      <Card title="Nuevo cargo" className="h-fit medio:col-span-3">
        <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
          <Field label="Alumna o alumno">{(id) => <StudentSelect id={id} value={studentId} onChange={setStudentId} />}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Concepto">
              {(id) => (
                <Select id={id} value={conceptId} onChange={(e) => setConceptId(e.target.value)}>
                  {db.concepts.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Monto" hint={suggested ? `Tarifa del nivel: ${formatMoney(suggested)}` : concept && level ? `«${concept.name}» no tiene tarifa para ${LEVEL_LABEL[level]}: escribe el monto o ajústala en Conceptos` : 'Elige a una alumna o un alumno para ver la tarifa'}>{(id) => <Input id={id} type="number" min={0} step={0.01} placeholder={suggested ? String(suggested) : '0.00'} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
            <Field label="Descripción">{(id) => <Input id={id} placeholder={concept?.name} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
            <Field label="Vence el">{(id) => <DateInput id={id} value={dueDate} onChange={(v) => setDueDate(v)} />}</Field>
          </div>
          {msg && <Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice>}
          <div className="flex justify-end"><Button type="submit" icon="mas">Generar cargo</Button></div>
        </form>
      </Card>
      <div className="space-y-4 medio:col-span-2">
        <Card title="Colegiatura del mes">
          <p className="text-sm">Genera la <strong>{bulkDesc.toLowerCase()}</strong> para todo el alumnado activo con la tarifa de su nivel. Vence el {formatDate(bulkDue)}.</p>
          <Button className="mt-3 w-full" variant="secundario" icon="mas" onClick={() => void bulk()}>Generar para todos</Button>
          {sinConcepto && (
            <div className="mt-3" role="alert" data-sin-concepto>
              <Notice tone="aviso">
                Primero crea un concepto/tarifa para generar los cargos: un concepto de tipo «Colegiatura» con su monto.
                <span className="mt-2 block"><Button icon="mas" onClick={() => setParams({ vista: 'conceptos', nuevo: 'colegiatura' })}>Crear concepto de colegiatura</Button></span>
              </Notice>
            </div>
          )}
        </Card>
        <Card title="Cargos recientes">
          {recent.length === 0 && <p className="py-2 text-sm text-muted">Aún no hay cargos. Genera uno con «Nuevo cargo» o la colegiatura del mes.</p>}
          <ul className="divide-y divide-line">
            {recent.map((c) => (
              <li key={c.id}><FilaEnlace to={`/pagos/estado/${c.studentId}`} className="text-sm" abre="Estado de cuenta de"><div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-heading">{studentName(db.students.find((s) => s.id === c.studentId))}</p>
                  <p className="text-xs text-muted">{c.description}</p>
                </div>
                <span className="font-semibold whitespace-nowrap text-heading">{formatMoney(c.amount)}</span>
              </div></FilaEnlace></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}

const KIND_LABEL: Record<ConceptKind, string> = { inscripcion: 'Inscripción', colegiatura: 'Colegiatura', otro: 'Otro' }

function Concepts() {
  const { db, act } = useApp()
  const [params, setParams] = useSearchParams()
  const paraColegiatura = params.get('nuevo') === 'colegiatura'
  const [name, setName] = useState(paraColegiatura ? 'Colegiatura mensual' : '')
  const [kind, setKind] = useState<ConceptKind>(paraColegiatura ? 'colegiatura' : 'otro')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [creado, setCreado] = useState<PaymentConcept | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [tarifas, setTarifas] = useState<{ concepto: PaymentConcept; nivel?: Level } | null>(null)
  const niveles = schoolLevels(db)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (guardando) return
    const value = Number(amount)
    // Un segundo clic justo después de crear el concepto (formulario ya vacío) no es un error: no se avisa nada.
    if (creado && !name.trim() && !amount) return
    setCreado(null)
    if (!name.trim() || !(value > 0)) return setError('Escribe el nombre y un monto mayor a cero.')
    const amounts = Object.fromEntries(LEVELS.map((l) => [l, value])) as Record<Level, number>
    const c: PaymentConcept = { id: uid('cp'), name: name.trim(), kind, amounts, satProductCode: '86121500', satUnitCode: 'E48', active: true }
    setGuardando(true)
    try {
      await act((repo) => repo.insert('concepts', [c]), { action: 'Creó concepto de cobro', detail: `${c.name} · ${formatMoney(value)}` })
    } finally {
      setGuardando(false)
    }
    setName('')
    setAmount('')
    setError('')
    setCreado(c)
    if (paraColegiatura) setParams({ vista: 'conceptos' }, { replace: true })
  }
  return (
    <div className="grid gap-4 medio:grid-cols-3">
      <Card title="Conceptos de cobro" className="medio:col-span-2">
        {db.concepts.length === 0 ? (
          <EmptyState icon="pagos" title="Aún no hay conceptos de cobro">Crea uno con «Nuevo concepto» (por ejemplo, la colegiatura mensual con su monto) para poder generar cargos.</EmptyState>
        ) : (
        <Table caption="Conceptos y tarifas por nivel">
          <thead>
            <tr>
              <th className={TH}>Concepto</th>
              {schoolLevels(db).map((l) => <th key={l} className={`${TH} hidden text-right xl:table-cell`}>{LEVEL_LABEL[l]}</th>)}
              <th className={`${TH} text-right xl:hidden`}>Desde</th>
            </tr>
          </thead>
          <tbody>
            {db.concepts.map((c) => (
              <tr key={c.id}>
                <td className={TD}>
                  <p className="font-semibold text-heading">{c.name}</p>
                  <p className="text-xs text-muted">{KIND_LABEL[c.kind]} · Clave SAT {c.satProductCode}</p>
                  <button type="button" className="mt-1 min-h-11 text-sm font-semibold text-link underline xl:min-h-0" onClick={() => setTarifas({ concepto: c })} data-editar-tarifas={c.id}>Editar tarifas por nivel</button>
                </td>
                {niveles.map((l) => (
                  <td key={l} className={`${TD} hidden text-right whitespace-nowrap xl:table-cell`}>
                    {/* Cada celda se edita: abre las tarifas del concepto con ese nivel listo para cambiar. */}
                    <button type="button" className="rounded-lg px-2 py-1 font-semibold text-heading underline decoration-dotted underline-offset-4 hover:bg-surface-2" onClick={() => setTarifas({ concepto: c, nivel: l })} aria-label={`Cambiar tarifa de ${LEVEL_LABEL[l]}: ${c.name}`} data-tarifa={`${c.id}:${l}`}>
                      {c.amounts[l] ? formatMoney(c.amounts[l]) : 'Sin tarifa'}
                    </button>
                  </td>
                ))}
                <td className={`${TD} text-right whitespace-nowrap xl:hidden`}>{(() => { const m = niveles.map((l) => c.amounts[l]).filter((v) => v > 0); return m.length ? formatMoney(Math.min(...m)) : 'Sin tarifa' })()}</td>
              </tr>
            ))}
          </tbody>
        </Table>
        )}
      </Card>
      <Card title="Nuevo concepto" className="h-fit">
        <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
          <Field label="Nombre">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Excursión escolar" />}</Field>
          <Field label="Tipo">
            {(id) => (
              <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as ConceptKind)}>
                <option value="inscripcion">Inscripción</option>
                <option value="colegiatura">Colegiatura</option>
                <option value="otro">Otro</option>
              </Select>
            )}
          </Field>
          <Field label="Monto (igual para todos los niveles)">{(id) => <Input id={id} type="number" min={0} step={0.01} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
          {creado && (
            <div role="status" data-concepto-creado>
              <Notice tone="exito" icon="check">
                Concepto «{creado.name}» creado. Ya aparece en la lista.{' '}
                {creado.kind === 'colegiatura' && <button type="button" className="font-semibold underline" onClick={() => setParams({ vista: 'cargos' })}>Generar los cargos</button>}
              </Notice>
            </div>
          )}
          {error && <Notice tone="peligro">{error}</Notice>}
          <Button type="submit" icon="mas" className="w-full" disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar concepto'}</Button>
          <p className="text-xs text-muted">Después ajusta el monto de cada nivel con «Editar tarifas por nivel».</p>
        </form>
      </Card>
      <Modal open={!!tarifas} onClose={() => setTarifas(null)} title={tarifas ? `Tarifas · ${tarifas.concepto.name}` : ''}>
        {tarifas && <TarifasForm concepto={db.concepts.find((c) => c.id === tarifas.concepto.id) ?? tarifas.concepto} enfocar={tarifas.nivel} onDone={() => setTarifas(null)} />}
      </Modal>
    </div>
  )
}

/** Monto de un concepto por nivel (Mensaje 26): la colegiatura y los demás cargos usan la tarifa del nivel del alumno. */
function TarifasForm({ concepto, enfocar, onDone }: { concepto: PaymentConcept; enfocar?: Level; onDone: () => void }) {
  const { db, act } = useApp()
  const niveles = schoolLevels(db)
  const [valores, setValores] = useState<Record<string, string>>(Object.fromEntries(niveles.map((l) => [l, concepto.amounts[l] ? String(concepto.amounts[l]) : ''])))
  const [error, setError] = useState('')
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const malos = niveles.filter((l) => !(Number(valores[l]) > 0))
    if (malos.length) return setError(`Escribe un monto mayor a cero para ${malos.map((l) => LEVEL_LABEL[l]).join(', ')}.`)
    const amounts = { ...concepto.amounts, ...Object.fromEntries(niveles.map((l) => [l, Math.round(Number(valores[l]) * 100) / 100])) } as Record<Level, number>
    const cambios = niveles.filter((l) => amounts[l] !== concepto.amounts[l])
    if (!cambios.length) return onDone()
    await act((repo) => repo.update('concepts', concepto.id, { amounts }), {
      action: 'Cambió tarifas de un concepto',
      detail: `${concepto.name} · ${cambios.map((l) => `${LEVEL_LABEL[l]}: ${concepto.amounts[l] ? formatMoney(concepto.amounts[l]) : 'sin tarifa'} → ${formatMoney(amounts[l])}`).join(', ')}`,
    })
    onDone()
  }
  return (
    <form onSubmit={(e) => void guardar(e)} className="space-y-3" noValidate data-tarifas-form>
      <p className="text-sm text-muted">Monto de «{concepto.name}» para cada nivel. Los cargos ya generados no cambian; los nuevos usan esta tarifa.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {niveles.map((l) => (
          <Field key={l} label={LEVEL_LABEL[l]}>
            {(id) => <Input id={id} type="number" min={0} step={0.01} inputMode="decimal" autoFocus={l === enfocar} value={valores[l] ?? ''} onChange={(e) => setValores({ ...valores, [l]: e.target.value })} data-nivel={l} />}
          </Field>
        ))}
      </div>
      {error && <Notice tone="peligro">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="secundario" onClick={onDone}>Cancelar</Button>
        <Button type="submit" icon="check">Guardar tarifas</Button>
      </div>
    </form>
  )
}
