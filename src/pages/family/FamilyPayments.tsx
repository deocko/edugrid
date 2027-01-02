import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon, IconoGigante } from '../../components/Icon'
import { FilaEnlace } from '../../components/FilaEnlace'
import { Cabeza, FueraDePila, PieDePila } from '../../components/Cabeza'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { Avatar, Badge, Button, Card, EmptyState, FilePickButton, Input, LinkButton, Modal, Notice, PageHeader, Select, Tabs } from '../../components/ui'
import { VirtualCard } from '../../components/VirtualCard'
import type { MetodoCobro, Payment, PaymentReceipt, PaymentReview, Student } from '../../data/types'
import { BRAND_LABEL, formatExpiry, isExpired } from '../../lib/cards'
import { bankOf, formatClabe } from '../../lib/banco'
import { alumnoPuedePagar, conektaConectada, formatoOxxo, METODO_COBRO_LABEL, metodosDisponibles } from '../../lib/cobro'
import { formatoTamano, prepararComprobante, useCobro, type Comprobante } from '../../lib/cobroCliente'
import { ahoraReal, formatDate, formatMoney, hoyReal, todayISO, uid } from '../../lib/format'
import { combinedBalance, studentBalance, studentCharges, type ChargeView } from '../../lib/finance'
import { avatarOf } from '../../lib/profile'
import { rubroDeHijo } from '../../lib/rubros'
import { groupLabel, studentName, visibleStudents } from '../../lib/scope'
import { pasarelaDeEscuela, type PasarelaCobro, type ResultadoCobro } from '../../cobro/pasarela'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'

/** Nombre corto de cada forma de pago en las pestañas del diálogo. */
const PESTANA: Record<MetodoCobro, string> = { tarjeta: 'Tarjeta', spei: 'SPEI', oxxo: 'OXXO', deposito: 'Depósito', efectivo: 'En la escuela' }

/** «tarjeta, SPEI, OXXO o en la escuela» para el subtítulo. */
function listaMetodos(metodos: MetodoCobro[]): string {
  const t: Record<MetodoCobro, string> = { tarjeta: 'con tu tarjeta', spei: 'por SPEI', oxxo: 'en OXXO', deposito: 'con depósito y comprobante', efectivo: 'en la escuela' }
  const partes = metodos.map((m) => t[m])
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} o ${partes.at(-1)}`
}

/** Para la tarjeta principal, en dos renglones de celular: «Paga con tarjeta, SPEI, OXXO, depósito o en la escuela.» */
function pagaCon(metodos: MetodoCobro[]): string {
  const t: Partial<Record<MetodoCobro, string>> = { tarjeta: 'tarjeta', spei: 'SPEI', oxxo: 'OXXO', deposito: 'depósito' }
  const con = metodos.flatMap((m) => t[m] ?? [])
  const partes = metodos.includes('efectivo') ? [...con, 'en la escuela'] : con
  return `Paga ${con.length ? 'con ' : ''}${partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} o ${partes.at(-1)}`}.`
}

type Resultado = { tipo: 'pago'; pago: Payment; recibo: PaymentReceipt | null } | { tipo: 'revision'; review: PaymentReview }

/** Pasarela de la escuela: su cuenta Conekta (Mensaje 29); la de demostración, solo en la demo pública (Mensaje 114). */
function usePasarela(): PasarelaCobro {
  const { esDemo, cuenta } = useApp()
  return pasarelaDeEscuela(esDemo, cuenta?.token)
}

/** Orden con tarjeta que se mandó a la página de Conekta: al volver se confirma con el servidor. */
const CLAVE_ORDEN = 'edugrid.conekta.orden'
interface OrdenPendiente { id: string; cargoId: string; studentId: string; monto: number }
const leerPendiente = (): OrdenPendiente | null => {
  try {
    const v = sessionStorage.getItem(CLAVE_ORDEN)
    return v ? (JSON.parse(v) as OrdenPendiente) : null
  } catch {
    return null
  }
}
const guardarPendiente = (o: OrdenPendiente | null) => {
  try {
    if (o) sessionStorage.setItem(CLAVE_ORDEN, JSON.stringify(o))
    else sessionStorage.removeItem(CLAVE_ORDEN)
  } catch {
    /* sin almacenamiento: la familia verá el pago cuando Conekta avise */
  }
}

/** Pagos de la familia (/familia/pagos). */
export function FamilyPayments() {
  const { db, session } = useApp()
  return <PagosPanel kids={visibleStudents(db, session)} esAlumno={false} puedePagar={db.students.length > 0} key={session.personId} />
}

/** Pagos del alumno (/alumno/pagos): sus propios cargos; paga solo si la escuela lo permite (secundaria y prepa). */
export function StudentPayments() {
  const { db, session } = useApp()
  const yo = db.students.find((s) => s.id === session.personId)
  return <PagosPanel kids={yo ? [yo] : []} esAlumno puedePagar={alumnoPuedePagar(db, yo)} key={session.personId} />
}

function PagosPanel({ kids, esAlumno, puedePagar }: { kids: Student[]; esAlumno: boolean; puedePagar: boolean }) {
  const { db, session, esDemo } = useApp()
  // E3: con la vista abierta (y con el diálogo de pago abierto) se vuelven a pedir los datos al abrir, cada 10 s
  // y al regresar a la pestaña: un depósito aprobado o rechazado, o un cambio en las formas de pago, se ve sin recargar.
  useDatosAlDia()
  const [paying, setPaying] = useState<{ charge: ChargeView; metodo?: MetodoCobro } | null>(null)
  const [hecho, setHecho] = useState<Resultado | null>(null)
  const [vuelta, setVuelta] = useState<'' | 'revisando' | 'pendiente' | 'fallo'>('')
  const metodos = metodosDisponibles(db.meta, esDemo)
  const pasarela = usePasarela()
  const aplicarVuelta = useAplicarPago()
  const [params, setParams] = useSearchParams()
  const conekta = params.get('conekta')
  // Mensaje 29: la familia regresa de la página de Conekta (tarjeta). El servidor consulta la orden y, si se cobró, registra el pago.
  useEffect(() => {
    if (!conekta) return
    const p = leerPendiente()
    setParams((q) => (q.delete('conekta'), q), { replace: true })
    if (conekta !== 'ok' || !p || pasarela.demo) return setVuelta(conekta === 'ok' ? '' : 'fallo')
    setVuelta('revisando')
    void pasarela
      .simularConfirmacion({ id: p.id, estado: 'pendiente', referencia: p.id, demo: false })
      .then(async (r) => {
        if (r.estado !== 'pagado') return setVuelta(r.estado === 'rechazado' ? 'fallo' : 'pendiente')
        guardarPendiente(null)
        const c = studentCharges(db, p.studentId).find((x) => x.id === p.cargoId)
        setVuelta('')
        if (c) setHecho(await aplicarVuelta(c, p.monto, r, 'tarjeta', 'Conekta'))
      })
      .catch(() => setVuelta('pendiente'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conekta])
  const hasCards = db.cards.some((c) => c.guardianId === session.personId)
  const ids = new Set(kids.map((k) => k.id))
  const reminders = esAlumno ? [] : db.reminders.filter((r) => r.guardianId === session.personId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  // Depósitos enviados: el último de cada cargo (si lo rechazaron y se volvió a subir, solo cuenta el nuevo).
  const revisiones = useMemo(() => {
    const ultimas = new Map<string, PaymentReview>()
    for (const r of [...db.paymentReviews].filter((x) => ids.has(x.studentId)).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))) ultimas.set(r.chargeId, r)
    return [...ultimas.values()].filter((r) => r.status !== 'aprobado').sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.paymentReviews, kids])
  const enRevision = new Set(revisiones.filter((r) => r.status === 'en-revision').map((r) => r.chargeId))
  const recibos = db.paymentReceipts.filter((r) => ids.has(r.studentId)).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
  const subtitulo = esAlumno
    ? puedePagar
      ? pagaCon(metodos.filter((m) => m !== 'tarjeta'))
      : 'Tus cargos. Los pagos los hace tu familia.'
    : metodos.length
      ? pagaCon(metodos)
      : 'Consulta lo que falta. Para pagar, acude a la escuela.'

  const total = combinedBalance(db, kids.map((k) => k.id))

  const charge = (c: ChargeView, metodo?: MetodoCobro) => {
    setHecho(null)
    setPaying({ charge: c, metodo })
  }

  return (
    <>
      <PageHeader title="Pagos" subtitle={subtitulo} />
      {hecho?.tipo === 'pago' && (
        <div className="mb-4" role="status" data-pago-hecho>
          <Notice tone="exito" icon="check">
            Pago aplicado: {formatMoney(hecho.pago.amount)} con referencia {hecho.pago.reference}.{' '}
            {hecho.recibo ? (
              <>
                Tu recibo <Link className="font-semibold text-link underline" to={`/pagos/recibo/${hecho.recibo.id}`}>{hecho.recibo.folio}</Link> ya está en «Recibos»{hecho.recibo.email?.estado === 'enviado' ? ' y te llegó por correo' : ''}.
              </>
            ) : (
              'Ya aparece en el estado de cuenta.'
            )}
          </Notice>
        </div>
      )}
      {vuelta && (
        <div className="mb-4" role="status" data-vuelta-conekta={vuelta}>
          <Notice tone={vuelta === 'fallo' ? 'peligro' : 'info'}>
            {vuelta === 'revisando' ? 'Revisando tu pago con Conekta…' : vuelta === 'fallo' ? 'Conekta no hizo el cargo. Prueba con otra tarjeta u otra forma de pago.' : 'Conekta todavía no confirma tu pago. En cuanto lo haga, se aplica solo y aparece tu recibo.'}
          </Notice>
        </div>
      )}
      {hecho?.tipo === 'revision' && (
        <div className="mb-4" role="status" data-deposito-enviado>
          <Notice tone="info" icon="check">Comprobante enviado: la escuela lo revisará. Mientras tanto el pago aparece «En revisión».</Notice>
        </div>
      )}
      {!esAlumno && metodos.includes('tarjeta') && !hasCards && pasarela.demo && (
        <div data-extra="" className="mb-4 flex flex-wrap items-center justify-between gap-3 card-tint sombra-tarjeta rounded-[1.75rem] border p-4 sm:px-6">
          <p className="text-sm text-ink">Guarda una tarjeta para pagar desde aquí en un paso.</p>
          <LinkButton to="/familia/tarjetas" icon="tarjeta">Agregar tarjeta</LinkButton>
        </div>
      )}
      {reminders.length > 0 && (
        <div data-extra=""><Card title="Recordatorios de la escuela" className="mb-4">
          <ul className="divide-y divide-line" data-recordatorios>
            {reminders.map((r) => (
              <li key={r.id}><FilaEnlace to={`/pagos/estado/${r.studentId}`} className="text-sm" abre="Estado de cuenta">
                <p className="text-heading">{r.message}</p>
                <p className="text-xs text-muted">{formatDate(r.createdAt)}{r.auto ? ' · Automático' : ''}{r.email?.estado === 'enviado' ? ' · Enviado por correo' : ''}</p>
              </FilaEnlace></li>
            ))}
          </ul>
        </Card></div>
      )}
      {revisiones.length > 0 && (
        <Card title="Depósitos enviados" className="mb-4">
          <ul className="divide-y divide-line" data-revisiones>
            {revisiones.map((r) => {
              const c = studentCharges(db, r.studentId).find((x) => x.id === r.chargeId)
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" data-revision={r.status}>
                  <div className="min-w-0">
                    <p className="font-semibold text-heading">{c?.description ?? 'Cargo'} · {formatMoney(r.amount)}</p>
                    <p className="text-xs text-muted">Folio {r.operationFolio} · enviado {formatDate(r.submittedAt)}</p>
                    {r.status === 'rechazado' && <p className="mt-1 text-danger" data-motivo-rechazo>Motivo: {r.reason}</p>}
                  </div>
                  {r.status === 'en-revision' ? (
                    <Badge tone="aviso">En revisión</Badge>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Badge tone="peligro">Rechazado</Badge>
                      {c && c.balance > 0 && puedePagar && <Button variant="secundario" icon="subir" onClick={() => charge(c, 'deposito')}>Volver a subir</Button>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      {kids.length === 0 && <EmptyState icon="pagos" title="No hay alumnado vinculado">{esAlumno ? 'Pide a la escuela que revise tu ficha.' : 'Pide a la escuela que vincule a tus hijas e hijos con tu cuenta para ver sus pagos.'}</EmptyState>}
      {/* Mensaje 101: la suma de todas las hijas e hijos. Con una sola persona sería la misma cifra de su tarjeta. */}
      {kids.length > 1 && (
        <section className="rubro-inicio solido sombra-tarjeta mb-4 flex items-end gap-2 overflow-hidden rounded-[1.75rem] p-5 sm:p-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-snug font-extrabold tracking-tight text-heading">Por pagar</h2>
            <p className="text-[2rem] leading-tight font-extrabold tracking-tight tabular-nums text-heading sm:text-5xl" data-total-por-pagar>{formatMoney(total.balance)}</p>
            <p className="mt-1 text-sm text-muted">{total.balance > 0 ? 'Suma de lo pendiente de tus hijas e hijos.' : 'No hay nada pendiente de tus hijas e hijos.'}</p>
          </div>
          <IconoGigante name="cartera" size={112} className="-mr-10 -mb-9 size-24 sm:-mr-8 sm:size-32" />
        </section>
      )}
      <Pila nombre="hijos" titulo="Pagos por estudiante">
      <Grupo className="grid gap-4 medio:grid-cols-2">
        {kids.map((k, indice) => {
          const bal = studentBalance(db, k.id)
          const pending = studentCharges(db, k.id).filter((c) => c.balance > 0)
          return (
            <Pieza key={k.id} id={k.id} titulo={studentName(k)} icono="pagos" dato={formatMoney(bal.balance)} color={kids.length > 1 ? rubroDeHijo(indice) : undefined} tono="seccion">
            {(color) => (
              <section className={`${color} mosaico sombra-tarjeta flex flex-col`} data-tarjeta-contenido>
                <div className="banda">
                  <Cabeza as="h2" />
                  <div className="flex items-center gap-3">
                    <Avatar name={`${k.firstName} ${k.lastName}`} src={avatarOf(k)} size={52} />
                    <div className="min-w-0 flex-1">
                      <FueraDePila><h2 className="text-lg leading-tight font-extrabold tracking-tight text-heading">{studentName(k)}</h2></FueraDePila>
                      <p className="text-sm text-muted">{groupLabel(db, k.groupId)}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted">Por pagar</p>
                  <p data-por-pagar-de={k.id} className="text-3xl leading-tight font-extrabold tracking-tight tabular-nums text-heading">{formatMoney(bal.balance)}</p>
                  {pending.length === 0 && <p className="mt-1 text-sm font-bold text-heading">Estás al corriente. ¡Gracias!</p>}
                </div>
                {pending.length > 0 && (
                  <ul className="space-y-2 px-2 pb-2 sm:px-3 sm:pb-3">
                    {pending.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[1.25rem] bg-surface p-3.5 sencillo:text-base" data-cargo={c.id}>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="leading-snug font-bold text-heading">{c.description}</p>
                          <p className="mt-0.5 text-xs text-muted">Vence {formatDate(c.dueDate)}{c.paid > 0 ? ` · pagado ${formatMoney(c.paid)} de ${formatMoney(c.amount)}` : ''}</p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-bold tabular-nums text-heading">{formatMoney(c.balance)}</span>
                            {enRevision.has(c.id) && <Badge tone="info">En revisión</Badge>}
                            {c.paid > 0 && <Badge tone="aviso">Pago parcial</Badge>}
                            {!enRevision.has(c.id) && c.status === 'vencido' && <Badge tone="peligro">Vencido</Badge>}
                            {!enRevision.has(c.id) && c.paid === 0 && c.status !== 'vencido' && <Badge tone="neutro">Por vencer</Badge>}
                          </p>
                        </div>
                        {/* «Pagar» siempre está para la familia: si falta algo, el diálogo explica qué. El alumno solo si la escuela lo permite. */}
                        {puedePagar && (
                          <Button icon="pagos" className="min-h-12" onClick={() => charge(c)} aria-label={`Pagar ${c.description} de ${k.firstName}`}>
                            Pagar
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-auto px-2 pb-2 sm:px-3 sm:pb-3" data-extra=""><LinkButton to={`/pagos/estado/${k.id}`} variant="secundario" className="min-h-12 w-full rounded-[1.25rem]!" icon="factura">{esAlumno ? 'Mi estado de cuenta' : 'Estado de cuenta y facturas'}</LinkButton></div>
                <PieDePila />
              </section>
            )}
            </Pieza>
          )
        })}
      </Grupo>
      </Pila>
      <div data-extra=""><Card title="Recibos" className="mt-4">
        {recibos.length === 0 ? (
          <p className="text-sm text-muted">Aquí aparece el recibo de cada pago, en cuanto se registra.</p>
        ) : (
          <ul className="divide-y divide-line" data-recibos>
            {recibos.map((r) => {
              const s = db.students.find((x) => x.id === r.studentId)
              const c = db.charges.find((x) => x.id === r.chargeId)
              return (
                <li key={r.id} data-recibo={r.folio}><FilaEnlace to={`/pagos/recibo/${r.id}`} className="text-sm" abre="Recibo"><div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-heading">{r.folio} · {formatMoney(r.amount)}</p>
                    <p className="text-xs text-muted">{formatDate(r.paidAt)} · {s ? s.firstName : ''} · {c?.description ?? ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.status === 'cancelado' ? <Badge tone="peligro">Cancelado</Badge> : <Badge tone="exito">Vigente</Badge>}
                  </div>
                </div></FilaEnlace></li>
              )
            })}
          </ul>
        )}
      </Card></div>
      <Modal open={!!paying} onClose={() => setPaying(null)} title="Pagar">
        {paying && <PayDialog charge={paying.charge} inicial={paying.metodo} esAlumno={esAlumno} onDone={(r) => { setPaying(null); setHecho(r) }} />}
      </Modal>
    </>
  )
}

/** Diálogo de pago con las formas de pago que la escuela tiene activas. */
function PayDialog({ charge, inicial, esAlumno, onDone }: { charge: ChargeView; inicial?: MetodoCobro; esAlumno: boolean; onDone: (r: Resultado) => void }) {
  const { db, esDemo } = useApp()
  const metodos = metodosDisponibles(db.meta, esDemo)
  const [metodo, setMetodo] = useState<MetodoCobro | null>(inicial && metodos.includes(inicial) ? inicial : (metodos[0] ?? null))
  const [habiaBanco] = useState(!!bankOf(db.meta))
  const banco = bankOf(db.meta)
  const [montoTxt, setMontoTxt] = useState(charge.balance.toFixed(2))
  const activo = metodo && metodos.includes(metodo) ? metodo : (metodos[0] ?? null)
  const monto = Math.round(Number(montoTxt.replace(/[^\d.]/g, '')) * 100) / 100
  const montoError = !(monto > 0) ? 'Escribe el monto a pagar.' : monto > charge.balance ? `El monto no puede ser mayor que el saldo (${formatMoney(charge.balance)}).` : ''
  const student = db.students.find((s) => s.id === charge.studentId)
  return (
    <div className="space-y-4">
      {habiaBanco && !banco && (
        <div data-banco-retirado>
          <Notice tone="aviso">La escuela quitó sus datos bancarios: SPEI y el depósito ya no están disponibles.{metodos.length ? ` Puedes pagar ${listaMetodos(metodos)}.` : ''}</Notice>
        </div>
      )}
      <div className="rounded-2xl bg-surface-2 p-4">
        <p className="text-sm text-muted">{student ? studentName(student) : ''}</p>
        <p className="font-semibold text-heading">{charge.description}</p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums text-heading">{formatMoney(charge.balance)}</p>
        {charge.paid > 0 && <p className="text-xs text-muted">Ya pagado: {formatMoney(charge.paid)} de {formatMoney(charge.amount)}</p>}
      </div>
      {!activo ? (
        <Notice tone="aviso">La escuela no tiene formas de pago en línea activas. Pregunta en la escuela cómo pagar.</Notice>
      ) : (
        <>
          {metodos.length > 1 && <Tabs label="Forma de pago" value={activo} onChange={setMetodo} options={metodos.map((m) => ({ value: m, label: PESTANA[m] }))} />}
          {activo !== 'efectivo' && (
            <label className="block text-sm font-semibold text-heading">
              Monto a pagar
              <Input className="mt-1 tabular-nums" inputMode="decimal" value={montoTxt} onChange={(e) => setMontoTxt(e.target.value)} aria-describedby="monto-ayuda" data-monto />
              <span id="monto-ayuda" className="mt-1 block text-xs font-normal text-muted">{montoError || 'Puedes pagar una parte; el resto queda como saldo.'}</span>
            </label>
          )}
          {activo === 'tarjeta' && (esAlumno ? <Notice tone="info">Las tarjetas guardadas son de tu familia. Paga por SPEI, OXXO o depósito, o pide a tu familia que pague desde su cuenta.</Notice> : <PayWithCard charge={charge} monto={monto} error={montoError} onDone={onDone} />)}
          {activo === 'spei' && (banco || conektaConectada(db.meta)) && <PayBySpei charge={charge} monto={monto} error={montoError} onDone={onDone} />}
          {activo === 'oxxo' && <PayAtOxxo charge={charge} monto={monto} error={montoError} onDone={onDone} />}
          {activo === 'deposito' && banco && <PayByDeposit charge={charge} monto={monto} error={montoError} onDone={onDone} />}
          {activo === 'efectivo' && (
            <div data-pago-efectivo>
              <Notice tone="info" icon="pagos">Paga en la caja de la escuela. En cuanto lo registren, tu recibo aparece aquí en «Recibos» y te llega por correo.</Notice>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function CopyRow({ label, value, shown, mono }: { label: string; value: string; shown?: string; mono?: boolean }) {
  const [copied, setCopied] = useState<'si' | 'no' | ''>('')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied('si')
    } catch {
      setCopied('no')
    }
    window.setTimeout(() => setCopied(''), 2500)
  }
  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className={`font-semibold text-heading ${mono ? 'font-mono text-sm whitespace-nowrap tabular-nums' : 'break-words'}`}>{shown ?? value}</dd>
      </div>
      <Button variant="fantasma" icon={copied === 'si' ? 'check' : 'copiar'} onClick={() => void copy()} aria-label={`Copiar ${label.toLowerCase()}`}>
        {copied === 'si' ? 'Copiado' : copied === 'no' ? 'Selecciónalo y cópialo' : 'Copiar'}
      </Button>
    </div>
  )
}

interface PanelProps {
  charge: ChargeView
  monto: number
  error: string
  onDone: (r: Resultado) => void
}

/** Pago en línea (tarjeta, SPEI u OXXO) ya confirmado: se registra el pago y sale su recibo. */
function useAplicarPago() {
  const { db, session } = useApp()
  const { registrarPago, emitirRecibo } = useCobro()
  return async (charge: ChargeView, monto: number, r: ResultadoCobro, metodo: 'tarjeta' | 'spei' | 'oxxo', detalle: string): Promise<Resultado> => {
    const student = db.students.find((s) => s.id === charge.studentId)
    const pago: Payment = { id: r.pagoId ?? uid('pg'), chargeId: charge.id, studentId: charge.studentId, amount: monto, method: metodo, paidAt: hoyReal(), reference: r.referencia, registeredBy: session.personId, invoiceId: null, channel: 'en-linea' }
    // Conekta real (Mensaje 29): el servidor ya registró el pago con lo que cobró Conekta; aquí solo se trae su recibo.
    if (r.pagoId) {
      let recibo: PaymentReceipt | null = null
      try {
        recibo = await emitirRecibo(r.pagoId)
      } catch {
        /* el recibo se puede volver a pedir desde el estado de cuenta */
      }
      return { tipo: 'pago', pago: recibo ? { ...pago, amount: recibo.amount, reference: recibo.reference } : pago, recibo }
    }
    let recibo: PaymentReceipt | null = null
    try {
      recibo = await registrarPago(pago, { action: `Pagó en línea (${METODO_COBRO_LABEL[metodo]})`, detail: `${student ? studentName(student) : ''} · ${charge.description} · ${formatMoney(monto)} · ${detalle} · orden ${r.id}` })
    } catch {
      // El pago quedó registrado; si el recibo falla se puede volver a pedir desde el estado de cuenta.
    }
    return { tipo: 'pago', pago, recibo }
  }
}

function DemoAviso() {
  const { db } = useApp()
  const pasarela = usePasarela()
  if (!pasarela.demo)
    return (
      <p className="text-xs text-muted" data-conekta-real>
        Pago con Conekta, a la cuenta de la escuela. El dinero de las colegiaturas va directo a la escuela.
        {db.meta.conekta?.modo === 'pruebas' && ' Modo de pruebas: no se hacen cargos reales.'}
      </p>
    )
  return <p className="text-xs text-muted">Pago de demostración (Conekta en modo demo): no se hace ningún cargo real. El dinero de las colegiaturas va a la cuenta de la escuela.</p>
}

/** Tarjeta con la cuenta Conekta de la escuela: la familia la escribe en la página segura de Conekta. */
function PayWithCardConekta({ charge, monto, error }: PanelProps) {
  const pasarela = usePasarela()
  const { session } = useApp()
  const [busy, setBusy] = useState(false)
  const [fallo, setFallo] = useState('')
  const ir = async () => {
    if (error) return
    setBusy(true)
    setFallo('')
    try {
      const r = await pasarela.crearOrden({ monto, moneda: 'MXN', metodo: 'tarjeta', descripcion: charge.description, fecha: hoyReal(), cliente: { nombre: session.name, correo: '' }, cargoId: charge.id })
      if (!r.urlPago) throw new Error('Conekta no devolvió la página de pago.')
      guardarPendiente({ id: r.id, cargoId: charge.id, studentId: charge.studentId, monto })
      window.location.assign(r.urlPago)
    } catch (e) {
      setBusy(false)
      setFallo(e instanceof Error ? e.message : 'No se pudo iniciar el pago.')
    }
  }
  return (
    <div className="space-y-4" data-pago-tarjeta data-pago-tarjeta-conekta>
      <p className="text-sm">Escribe tu tarjeta en la página segura de Conekta. EDUGRID nunca ve ni guarda los datos de tu tarjeta. Al terminar regresas aquí con tu recibo.</p>
      {fallo && <Notice tone="peligro">{fallo}</Notice>}
      <DemoAviso />
      <div className="flex justify-end">
        <Button icon="candado" onClick={() => void ir()} disabled={busy || !!error}>{busy ? 'Abriendo Conekta…' : `Pagar ${formatMoney(monto || 0)} con tarjeta`}</Button>
      </div>
    </div>
  )
}

/** Conekta real: «Ya pagué» pregunta al servidor; si aún no llega, se avisa (el aviso de Conekta lo aplicará solo). */
function useConfirmarReal() {
  const [pendiente, setPendiente] = useState(false)
  return { pendiente, setPendiente }
}

function PayWithCard(props: PanelProps) {
  return usePasarela().demo ? <PayWithCardDemo {...props} /> : <PayWithCardConekta {...props} />
}

function PayWithCardDemo({ charge, monto, error, onDone }: PanelProps) {
  const { db, session } = useApp()
  const aplicar = useAplicarPago()
  const pasarela = usePasarela()
  const cards = db.cards.filter((c) => c.guardianId === session.personId && !isExpired(c.expMonth, c.expYear, todayISO()))
  const [cardId, setCardId] = useState(cards.find((c) => c.isDefault)?.id ?? cards[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [fallo, setFallo] = useState('')
  const card = cards.find((c) => c.id === cardId)
  const pay = async () => {
    if (!card || error) return
    setBusy(true)
    setFallo('')
    const consecutivo = db.payments.filter((p) => p.reference.startsWith('DEMO-TAR-')).length + 1
    // A la pasarela solo viajan la marca y los últimos 4 (nunca el número completo ni el código de seguridad).
    const r = await pasarela.crearOrden({ monto, moneda: 'MXN', metodo: 'tarjeta', descripcion: charge.description, fecha: hoyReal(), cliente: { nombre: session.name, correo: '' }, tarjeta: { marca: card.brand, ultimos4: card.last4, consecutivo } })
    if (r.estado !== 'pagado') {
      setBusy(false)
      return setFallo('El banco rechazó el cargo. Prueba con otra tarjeta u otra forma de pago.')
    }
    onDone(await aplicar(charge, monto, r, 'tarjeta', `${BRAND_LABEL[card.brand]} ${card.last4}`))
  }
  if (cards.length === 0)
    return (
      <div className="space-y-4" data-pagar-falta>
        <Notice tone="aviso">
          {db.cards.some((c) => c.guardianId === session.personId) ? 'Tus tarjetas guardadas están vencidas. ' : 'Todavía no tienes una tarjeta guardada. '}
          Agrega una tarjeta en Mis tarjetas o paga en la escuela.
        </Notice>
        <div className="flex justify-end">
          <LinkButton to="/familia/tarjetas" icon="tarjeta">Ir a Mis tarjetas</LinkButton>
        </div>
      </div>
    )
  return (
    <div className="space-y-4" data-pago-tarjeta>
      {cards.length > 1 && (
        <label className="block text-sm font-semibold text-heading">
          Tarjeta
          <Select className="mt-1" value={cardId} onChange={(e) => setCardId(e.target.value)}>
            {cards.map((c) => <option key={c.id} value={c.id}>{BRAND_LABEL[c.brand]} terminación {c.last4}</option>)}
          </Select>
        </label>
      )}
      {card && (
        <div className="flex justify-center">
          <VirtualCard brand={card.brand} last4={card.last4} holder={card.holder} expiry={formatExpiry(card.expMonth, card.expYear)} flipped={false} schoolName={db.meta.school.shortName} />
        </div>
      )}
      {fallo && <Notice tone="peligro">{fallo}</Notice>}
      <DemoAviso />
      <div className="flex justify-end">
        <Button icon="candado" onClick={() => void pay()} disabled={busy || !card || !!error}>{busy ? 'Procesando…' : `Pagar ${formatMoney(monto || 0)}`}</Button>
      </div>
    </div>
  )
}

function PayBySpei({ charge, monto, error, onDone }: PanelProps) {
  const { db, session } = useApp()
  const aplicar = useAplicarPago()
  const pasarela = usePasarela()
  const real = !pasarela.demo
  const bankEscuela = bankOf(db.meta)
  const student = db.students.find((s) => s.id === charge.studentId)
  const [orden, setOrden] = useState<ResultadoCobro | null>(null)
  const [busy, setBusy] = useState(false)
  const [falloOrden, setFalloOrden] = useState('')
  const { pendiente, setPendiente } = useConfirmarReal()
  // Con Conekta real la CLABE es la que da Conekta para esta orden (llega a la cuenta Conekta de la escuela).
  const bank = real ? { banco: 'STP (Conekta)', clabe: orden?.clabe ?? '', beneficiario: db.meta.school.name, referencia: '' } : bankEscuela!
  useEffect(() => {
    let vivo = true
    void pasarela
      .crearOrden({ monto: real ? monto || charge.balance : charge.balance, moneda: 'MXN', metodo: 'spei', descripcion: charge.description, fecha: hoyReal(), cliente: { nombre: session.name, correo: '' }, clabeEscuela: bankEscuela?.clabe, cargoId: charge.id })
      .then((r) => vivo && setOrden(r))
      .catch((e: unknown) => vivo && setFalloOrden(e instanceof Error ? e.message : 'No se pudo generar la referencia.'))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charge.id, charge.balance, charge.description, session.name, bankEscuela?.clabe, real])
  const confirmar = async () => {
    if (!orden || error) return
    setBusy(true)
    const r = await pasarela.simularConfirmacion(orden).catch(() => ({ ...orden, estado: 'pendiente' as const }))
    if (real && r.estado !== 'pagado') {
      setBusy(false)
      return setPendiente(true)
    }
    onDone(await aplicar(charge, monto, r, 'spei', `SPEI a CLABE terminación ${(r.clabe ?? bank.clabe).slice(-4)}`))
  }
  if (falloOrden) return <Notice tone="peligro">{falloOrden}</Notice>
  return (
    <div className="space-y-3" data-pago-transferencia data-pago-spei>
      <p className="flex items-center gap-2 text-sm font-semibold text-heading"><Icon name="banco" size={18} /> Transfiere por SPEI a la cuenta de la escuela</p>
      <dl className="divide-y divide-line rounded-xl border border-line px-3">
        <CopyRow label="Banco" value={bank.banco} />
        <CopyRow label="CLABE" value={bank.clabe} shown={formatClabe(bank.clabe)} mono />
        <CopyRow label="Beneficiario" value={bank.beneficiario} />
        <CopyRow label="Monto exacto" value={(monto || 0).toFixed(2)} shown={formatMoney(monto || 0)} />
        {orden && <CopyRow label="Referencia" value={orden.referencia} mono />}
        {bank.referencia && <CopyRow label="Concepto" value={bank.referencia} />}
        {student?.enrollmentId && <CopyRow label="Matrícula" value={student.enrollmentId} />}
      </dl>
      <p className="text-xs text-muted">Escribe la referencia en el concepto de la transferencia y manda el monto exacto. {real ? 'Conekta avisa cuando llega la transferencia y el pago se aplica solo, con su recibo.' : 'En producción, Conekta avisa cuando llega la transferencia y el pago se aplica solo, con su recibo.'}</p>
      {pendiente && <Notice tone="info">Todavía no llega tu transferencia. En cuanto Conekta la confirme, el pago se aplica solo y aparece tu recibo.</Notice>}
      <DemoAviso />
      <div className="flex justify-end">
        <Button variant="secundario" icon="check" onClick={() => void confirmar()} disabled={busy || !orden || !!error}>{busy ? (real ? 'Revisando…' : 'Aplicando…') : real ? 'Ya transferí: revisar pago' : 'Simular pago recibido (DEMO)'}</Button>
      </div>
    </div>
  )
}

function PayAtOxxo({ charge, monto, error, onDone }: PanelProps) {
  const { session } = useApp()
  const aplicar = useAplicarPago()
  const pasarela = usePasarela()
  const real = !pasarela.demo
  const [orden, setOrden] = useState<ResultadoCobro | null>(null)
  const [busy, setBusy] = useState(false)
  const [fallo, setFallo] = useState('')
  const { pendiente, setPendiente } = useConfirmarReal()
  const generar = async () => {
    if (error) return
    setBusy(true)
    setFallo('')
    try {
      setOrden(await pasarela.crearOrden({ monto, moneda: 'MXN', metodo: 'oxxo', descripcion: charge.description, fecha: hoyReal(), cliente: { nombre: session.name, correo: '' }, cargoId: charge.id }))
    } catch (e) {
      setFallo(e instanceof Error ? e.message : 'No se pudo generar la referencia.')
    }
    setBusy(false)
  }
  const confirmar = async () => {
    if (!orden) return
    setBusy(true)
    const r = await pasarela.simularConfirmacion(orden).catch(() => ({ ...orden, estado: 'pendiente' as const }))
    if (real && r.estado !== 'pagado') {
      setBusy(false)
      return setPendiente(true)
    }
    onDone(await aplicar(charge, monto, r, 'oxxo', `OXXO ${orden.codigoOxxo ?? ''}`))
  }
  if (!orden)
    return (
      <div className="space-y-3" data-pago-oxxo>
        <p className="text-sm">Genera una referencia y paga {formatMoney(monto || 0)} en efectivo en cualquier OXXO. OXXO puede cobrar una comisión.</p>
        {fallo && <Notice tone="peligro">{fallo}</Notice>}
        <DemoAviso />
        <div className="flex justify-end">
          <Button icon="pagos" onClick={() => void generar()} disabled={busy || !!error}>{busy ? 'Generando…' : 'Generar referencia OXXO'}</Button>
        </div>
      </div>
    )
  return (
    <div className="space-y-3" data-pago-oxxo>
      <dl className="divide-y divide-line rounded-xl border border-line px-3">
        <CopyRow label="Referencia OXXO" value={orden.codigoOxxo ?? ''} shown={formatoOxxo(orden.codigoOxxo ?? '')} mono />
        <CopyRow label="Monto" value={(monto || 0).toFixed(2)} shown={formatMoney(monto || 0)} />
      </dl>
      <p className="text-xs text-muted">Muestra esta referencia en la caja de OXXO. {real ? 'Conekta avisa cuando pagas y el pago se aplica solo, con su recibo.' : 'En producción, Conekta avisa cuando pagas y el pago se aplica solo, con su recibo.'}</p>
      {pendiente && <Notice tone="info">Todavía no llega tu pago en OXXO. En cuanto Conekta lo confirme, se aplica solo y aparece tu recibo.</Notice>}
      <DemoAviso />
      <div className="flex justify-end">
        <Button variant="secundario" icon="check" onClick={() => void confirmar()} disabled={busy}>{busy ? (real ? 'Revisando…' : 'Aplicando…') : real ? 'Ya pagué: revisar pago' : 'Simular pago en OXXO (DEMO)'}</Button>
      </div>
    </div>
  )
}

function PayByDeposit({ charge, monto, error, onDone }: PanelProps) {
  const { db, session, act, esDemo } = useApp()
  const { subirComprobante } = useCobro()
  const bank = bankOf(db.meta)!
  const matricula = db.students.find((s) => s.id === charge.studentId)?.enrollmentId
  const [folio, setFolio] = useState('')
  const [archivo, setArchivo] = useState<Comprobante | null>(null)
  const [aviso, setAviso] = useState('')
  const [busy, setBusy] = useState(false)
  const elegir = async (f: File) => {
    setAviso('')
    setArchivo(null)
    try {
      setArchivo(await prepararComprobante(f))
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo leer el archivo.')
    }
  }
  const enviar = async () => {
    const faltan = [!folio.trim() && 'el folio de la operación', !archivo && 'la foto o PDF del comprobante'].filter(Boolean)
    if (error) return setAviso(error)
    if (faltan.length) return setAviso(`Falta ${faltan.join(' y ')}.`)
    setBusy(true)
    setAviso('')
    try {
      const adj = await subirComprobante(archivo!)
      const review: PaymentReview = {
        id: uid('dep'),
        chargeId: charge.id,
        studentId: charge.studentId,
        submittedBy: session.personId,
        submittedRole: session.role === 'alumno' ? 'alumno' : 'familia',
        amount: monto,
        operationFolio: folio.trim(),
        attachment: { id: adj.id, name: archivo!.nombre, mime: archivo!.tipo, size: archivo!.tamano, storage: adj.storage, ...(adj.dataUrl ? { dataUrl: adj.dataUrl } : {}) },
        status: 'en-revision',
        submittedAt: ahoraReal(),
      }
      await act((repo) => repo.insert('paymentReviews', [review]), { action: 'Envió comprobante de depósito', detail: `${charge.description} · ${formatMoney(monto)} · folio ${review.operationFolio}` })
      onDone({ tipo: 'revision', review })
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo enviar el comprobante.')
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3" data-pago-deposito>
      <p className="text-sm">Deposita o transfiere a la cuenta de la escuela y sube tu comprobante. La escuela lo valida y te llega el recibo.</p>
      <dl className="divide-y divide-line rounded-xl border border-line px-3">
        <CopyRow label="Banco" value={bank.banco} />
        <CopyRow label="CLABE" value={bank.clabe} shown={formatClabe(bank.clabe)} mono />
        <CopyRow label="Beneficiario" value={bank.beneficiario} />
        {!esDemo && bank.referencia && <CopyRow label="Concepto" value={bank.referencia} />}
        {!esDemo && matricula && <CopyRow label="Matrícula" value={matricula} />}
      </dl>
      <label className="block text-sm font-semibold text-heading">
        Folio u operación del depósito
        <Input className="mt-1" value={folio} onChange={(e) => setFolio(e.target.value)} autoComplete="off" maxLength={40} />
      </label>
      <p className="text-xs text-muted" data-aviso-jpg>Las fotos (JPG, PNG o WebP) se guardan como JPG comprimido para que pesen menos; los PDF se suben tal cual, hasta 2 MB.</p>
      <div className="flex flex-wrap items-center gap-3">
        <FilePickButton icon="subir" accept="image/*,application/pdf" onFile={(f) => void elegir(f)}>{archivo ? 'Cambiar comprobante' : 'Subir comprobante'}</FilePickButton>
        {archivo && <span className="text-sm text-muted" data-comprobante-listo>{archivo.nombre} · {formatoTamano(archivo.tamano)}</span>}
      </div>
      {aviso && <Notice tone="peligro">{aviso}</Notice>}
      <div className="flex justify-end">
        <Button icon="enviar" onClick={() => void enviar()} disabled={busy}>{busy ? 'Enviando…' : 'Enviar comprobante'}</Button>
      </div>
    </div>
  )
}
