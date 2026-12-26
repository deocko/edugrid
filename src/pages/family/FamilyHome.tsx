import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { rutaAviso, rutaTarea } from '../../lib/destinos'
import { useEstadoPantalla } from '../../lib/regreso'
import { Icon, type IconName } from '../../components/Icon'
import { Avatar, Badge, Button, Card, EmptyState, LinkButton, PageHeader } from '../../components/ui'
import { ATT_LABEL, attendanceOfDay, attendanceSummary } from '../../lib/attendance'
import { formatDate, formatMoney, nowISO, todayISO } from '../../lib/format'
import { studentBalance } from '../../lib/finance'
import { avatarOf } from '../../lib/profile'
import { LEVEL_LABEL, averageFor, formatAverage, groupLabel, isPreschool, levelOfGroup, userKey, visibleAnnouncements, visibleEvents, visibleStudents } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import { checkinsOfDay } from '../../lib/presence'
import type { Database } from '../../data/types'
import { AccesosRapidos } from '../../components/AccesosRapidos'
import { useIdioma } from '../../lib/idioma'
import { myThreads, unreadIn } from '../../lib/chat'

export function FamilyHome() {
  const { db, session, act } = useApp()
  // E3: saldos y avisos al día sin recargar (por ejemplo, después de que la escuela aprueba un depósito).
  useDatosAlDia()
  const kids = visibleStudents(db, session)
  // Cada hijo es un expediente contraído; al tocarlo se abre con lo de hoy y sus datos.
  const [open, setOpen] = useEstadoPantalla<Set<string>>('expedientes', () => new Set())
  const toggle = (id: string) => setOpen((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const me = db.guardians.find((g) => g.id === session.personId)
  const unread = visibleAnnouncements(db, session).filter((a) => !db.receipts.some((r) => r.announcementId === a.id && r.userKey === userKey(session)))
  const upcoming = visibleEvents(db, session).filter((e) => (e.endDate ?? e.date) >= todayISO()).slice(0, 4)

  // Mensaje 32: accesos rápidos y resumen de cada hijo (textos del diccionario ES/EN).
  const { t, idioma } = useIdioma()
  const ac = t.panel.accesos
  const chatSinLeer = myThreads(db, session).reduce((n, th) => n + unreadIn(db, th.id, userKey(session)), 0)
  const porPagar = kids.reduce((n, k) => n + Math.max(studentBalance(db, k.id).balance, 0), 0)
  const irAHijos = () => {
    const lista = document.getElementById('expedientes-hijos')
    lista?.scrollIntoView({ behavior: document.documentElement.classList.contains('a11y-sin-movimiento') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    lista?.focus({ preventScroll: true })
  }

  const consent = async () => {
    await act((repo) => repo.update('guardians', session.personId, { consentAt: nowISO() }), { action: 'Otorgó consentimiento', detail: 'Aviso de privacidad aceptado desde el portal' })
  }

  return (
    <>
      <PageHeader title={`Hola, ${session.name.split(' ')[0]}`} subtitle="Aquí ves todo lo de tus hijas e hijos en la escuela." actions={kids.length > 0 ? <><LinkButton to="/familia/qr" icon="qr">Mostrar QR</LinkButton><LinkButton to="/familia/chat" variant="secundario" icon="chat">Chat con maestras</LinkButton></> : undefined} />
      {me && !me.consentAt && (
        <Card className="mb-4 border-warning/60">
          <p className="font-semibold text-heading">Necesitamos tu consentimiento</p>
          <p className="mt-1 text-sm">
            Para cuidar los datos de tus hijas e hijos, lee el{' '}
            <Link to="/privacidad" className="font-semibold text-link underline">aviso de privacidad</Link> y confirma que estás de acuerdo.
          </p>
          <Button className="mt-3" icon="check" onClick={() => void consent()}>Leí y acepto el aviso de privacidad</Button>
        </Card>
      )}
      {kids.length === 0 ? (
        <EmptyState icon="hijo" title="No hay estudiantes vinculados a tu cuenta">Si crees que es un error, comunícate con la escuela.</EmptyState>
      ) : (
        <ul id="expedientes-hijos" tabIndex={-1} className="scroll-mt-24 space-y-3 focus:outline-none" aria-label="Expedientes de tus hijas e hijos">
          {kids.map((k, idx) => {
            const level = levelOfGroup(db, k.groupId)
            const att = attendanceSummary(db, k.id)
            const avg = averageFor(db, k.id, 'p1')
            const bal = studentBalance(db, k.id)
            const isOpen = open.has(k.id)
            const panel = `expediente-${k.id}`
            return (
              <li key={k.id}>
                <article className={`${FOLDER_COLORS[idx % FOLDER_COLORS.length]} relative overflow-hidden rounded-3xl border border-line border-l-[6px] border-l-[var(--s)] bg-surface shadow-sm transition ${isOpen ? 'shadow-md' : 'hover:shadow-md'}`}>
                  <h2 className="m-0">
                    <button type="button" onClick={() => toggle(k.id)} aria-expanded={isOpen} aria-controls={panel} className="flex w-full items-center gap-3 rounded-3xl p-4 text-left sm:gap-4 sm:p-5">
                      <Avatar name={`${k.firstName} ${k.lastName}`} src={avatarOf(k)} size={64} />
                      <span aria-hidden="true" className="hidden h-14 w-px shrink-0 bg-line min-[400px]:block" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg leading-tight font-extrabold text-heading sm:text-xl">{k.firstName} {k.lastName}</span>
                        <span className="mt-0.5 block text-sm text-muted">{groupLabel(db, k.groupId)}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge tone="info">{level ? LEVEL_LABEL[level] : 'Sin nivel'}</Badge>
                          <Badge>Matrícula: {k.enrollmentId}</Badge>
                        </span>
                      </span>
                      <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-heading shadow-sm transition ${isOpen ? 'rotate-180 text-link' : ''}`}>
                        <Icon name="abajo" size={22} />
                      </span>
                      <span className="sr-only">{isOpen ? 'Contraer expediente' : 'Abrir expediente'}</span>
                    </button>
                  </h2>
                  <ResumenHijo db={db} studentId={k.id} groupId={k.groupId} idioma={idioma} />
                  {isOpen && (
                    <div id={panel} className="mx-4 space-y-3 border-t border-line pt-4 pb-4 sm:mx-5 sm:pb-5">
                      <TodayAttendance db={db} studentId={k.id} />
                      <LastNote db={db} studentId={k.id} />
                      <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        <Link to={`/familia/hijo/${k.id}?vista=asistencia`} className="subj-verde flex flex-col items-center rounded-2xl bg-[var(--s-bg)] px-1.5 py-3 text-center no-underline ring-1 ring-transparent transition hover:ring-[var(--s)] focus-visible:ring-[var(--s)]">
                          <Icon name="asistencia" size={24} className="text-[var(--s-ink)]" />
                          <span className="mt-1 text-xl font-extrabold tabular-nums text-heading min-[400px]:text-2xl">{att.rate}%</span>
                          <span className="text-xs text-heading min-[400px]:text-sm">Asistencia</span>
                          <span aria-hidden="true" className="mt-1.5 block h-1.5 w-4/5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-success" style={{ width: `${att.rate}%` }} /></span>
                        </Link>
                        <Link to={`/familia/hijo/${k.id}?vista=calificaciones`} className="subj-azul flex flex-col items-center rounded-2xl bg-[var(--s-bg)] px-1.5 py-3 text-center no-underline ring-1 ring-transparent transition hover:ring-[var(--s)] focus-visible:ring-[var(--s)]">
                          <Icon name="docente" size={24} className="text-[var(--s-ink)]" />
                          <span className="mt-1 text-xl font-extrabold tabular-nums text-heading min-[400px]:text-2xl">{isPreschool(level) ? 'Ver' : formatAverage(avg)}</span>
                          <span className="text-xs text-heading min-[400px]:text-sm">{isPreschool(level) ? 'Evaluación' : 'Promedio'}</span>
                        </Link>
                        <Link to={`/familia/hijo/${k.id}?vista=pagos`} className="subj-ambar flex flex-col items-center rounded-2xl bg-[var(--s-bg)] px-1.5 py-3 text-center no-underline ring-1 ring-transparent transition hover:ring-[var(--s)] focus-visible:ring-[var(--s)]">
                          <Icon name="cartera" size={24} className="text-[var(--s-ink)]" />
                          <span className={`mt-1 text-base font-extrabold tabular-nums min-[360px]:text-lg min-[400px]:text-xl ${bal.overdue > 0 ? 'text-danger' : 'text-heading'}`}>{formatMoney(bal.balance).replace(/\.00$/, '')}</span>
                          <span className="text-xs text-heading min-[400px]:text-sm">Saldo</span>
                        </Link>
                      </div>
                      {bal.overdue > 0 && <p className="text-sm font-semibold text-danger">Tienes {formatMoney(bal.overdue)} vencido.</p>}
                      <Link to={`/familia/hijo/${k.id}`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-primary px-4 font-bold text-link no-underline transition hover:bg-info-bg">
                        <Icon name="ojo" size={22} />
                        <span>Ver expediente de {k.firstName}</span>
                        <Icon name="flecha" size={20} />
                      </Link>
                    </div>
                  )}
                </article>
              </li>
            )
          })}
        </ul>
      )}
      <AccesosRapidos
        className="mt-5"
        titulo={ac.titulo}
        items={[
          { onClick: irAHijos, icon: 'hijo', color: 'rosa', ...ac.familia.hijos },
          { to: '/familia/qr', icon: 'qr', color: 'azul', ...ac.familia.qr },
          { to: '/familia/chat', icon: 'chat', color: 'turquesa', ...ac.familia.chat, contador: chatSinLeer, contadorLabel: t.panel.menuUi.mensajesSinLeer(chatSinLeer) },
          { to: '/familia/pagos', icon: 'pagos', color: 'ambar', label: ac.familia.pagos.label, description: porPagar > 0 ? ac.pendiente(formatMoney(porPagar)) : ac.familia.pagos.description },
        ]}
      />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <HomeCard color="subj-naranja" icon="avisos" title="Avisos sin leer" count={unread.length} link={{ to: '/avisos', label: 'Ir a avisos' }}>
          {unread.length === 0 ? (
            <p className="flex items-center gap-2 rounded-2xl bg-success-bg px-4 py-3 text-sm font-semibold text-success">
              <Icon name="check" size={18} /> Estás al día. No tienes avisos pendientes.
            </p>
          ) : (
            <ul className="space-y-2">
              {unread.slice(0, 4).map((a) => (
                <li key={a.id}>
                  <Link to={rutaAviso(a.id)} data-tarjeta={rutaAviso(a.id)} className="group flex items-center gap-3 rounded-2xl border border-transparent bg-surface p-3 no-underline shadow-sm transition hover:border-[var(--s)]">
                    <span className={`${a.kind === 'mensaje' ? 'subj-turquesa' : 'subj-naranja'} inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--s-bg)] text-[var(--s-ink)]`}>
                      <Icon name={a.kind === 'mensaje' ? 'mensajes' : 'avisos'} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug text-heading">{a.title}</span>
                      <span className="mt-0.5 block text-xs text-muted">{a.authorName} · {formatDate(a.createdAt.slice(0, 10))}</span>
                      {a.requiresAck && <span className="mt-1.5 inline-block"><Badge tone="aviso">Confirma lectura</Badge></span>}
                    </span>
                    <Icon name="derecha" size={18} className="text-muted group-hover:text-link" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </HomeCard>
        <HomeCard color="subj-azul" icon="calendario" title="Próximas fechas" link={{ to: '/familia/calendario', label: 'Ver calendario' }}>
          {upcoming.length === 0 ? (
            <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">No hay fechas próximas.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((e, i) => {
                const d = new Date(`${e.date}T12:00:00`)
                const days = Math.round((d.getTime() - new Date(`${todayISO()}T12:00:00`).getTime()) / 86400000)
                const when = days <= 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`
                return (
                  <li key={e.id}>
                    <Link to={`/familia/calendario?fecha=${e.date}`} data-tarjeta={`/familia/calendario?fecha=${e.date}`} className="group flex items-center gap-3 rounded-2xl border border-transparent bg-surface p-3 no-underline shadow-sm transition hover:border-[var(--s)]">
                      <span className={`${DATE_COLORS[i % DATE_COLORS.length]} flex w-14 shrink-0 flex-col items-center rounded-xl bg-[var(--s-bg)] py-1.5 text-[var(--s-ink)]`}>
                        <span className="text-[11px] font-bold uppercase">{d.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}</span>
                        <span className="text-xl leading-none font-extrabold tabular-nums">{d.getDate()}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-snug text-heading">{e.title}</span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {cap(d.toLocaleDateString('es-MX', { weekday: 'long' }))}
                          {e.endDate ? ` al ${formatDate(e.endDate)}` : ''} · {when}
                        </span>
                      </span>
                      <Icon name="derecha" size={18} className="text-muted group-hover:text-link" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </HomeCard>
      </div>
    </>
  )
}

const DATE_COLORS = ['subj-azul', 'subj-morado', 'subj-verde', 'subj-rosa']
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Tarjeta del inicio con ícono de color, título, contador opcional y enlace a la sección. */
function HomeCard({ color, icon, title, count, link, children }: { color: string; icon: IconName; title: string; count?: number; link: { to: string; label: string }; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${color} relative isolate overflow-hidden rounded-3xl border border-[color-mix(in_srgb,var(--s)_22%,var(--c-line))] bg-[var(--s-card)] p-4 shadow-sm sm:p-5`}>
      <div aria-hidden="true" className="pointer-events-none absolute -top-6 -right-6 -z-10 rotate-12 text-[var(--s)] opacity-[0.12] dark:opacity-[0.16]">
        <Icon name={icon} size={150} />
      </div>
      <div className="mb-3 flex items-center gap-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-[var(--s-ink)] shadow-sm ring-1 ring-[color-mix(in_srgb,var(--s)_25%,transparent)]">
          <Icon name={icon} size={22} />
        </span>
        <h2 className="min-w-0 flex-1 text-base font-bold text-heading sm:text-lg">
          {title}
          {count !== undefined && count > 0 && <span className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--s-ink)] px-1.5 align-middle text-xs font-bold text-surface">{count}</span>}
        </h2>
        <Link to={link.to} className="-mr-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-link no-underline hover:bg-surface">
          {link.label}
          <Icon name="derecha" size={16} />
        </Link>
      </div>
      {children}
    </section>
  )
}

/** Color de la franja de cada expediente (misma paleta accesible de las materias). */
const FOLDER_COLORS = ['subj-azul', 'subj-rosa', 'subj-verde', 'subj-morado', 'subj-naranja']

/** Asistencia de hoy: estado del día y horas de entrada/salida con QR. */
function TodayAttendance({ db, studentId }: { db: Database; studentId: string }) {
  const today = checkinsOfDay(db, studentId)
  const att = attendanceOfDay(db, studentId, todayISO())
  const entry = today.find((c) => c.type === 'entrada')
  const exit = today.findLast((c) => c.type === 'salida')
  const times = [entry && `Entrada registrada · ${entry.at.slice(11, 16)} h`, exit && `Salida · ${exit.at.slice(11, 16)} h`].filter(Boolean).join(' · ')
  return (
    <Link to={`/familia/hijo/${studentId}?vista=asistencia`} data-tarjeta="asistencia" className="-mx-2 flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1 text-ink no-underline transition hover:bg-surface-2">
      <span className="subj-verde inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--s-bg)] text-[var(--s-ink)]">
        <Icon name="asistencia" size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-heading">Asistencia de hoy<span className="sr-only">:</span></p>
        <p className="text-sm text-muted">{times || 'Aún sin registro de entrada'}</p>
      </div>
      {att ? (
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold ${PILL[att.status]}`}>
          {att.status === 'presente' && <Icon name="check" size={16} />}
          {ATT_LABEL[att.status]}
        </span>
      ) : (
        <Badge>Sin registro</Badge>
      )}
      <Icon name="derecha" size={18} className="shrink-0 text-muted" />
    </Link>
  )
}

const PILL = { presente: 'bg-success text-surface', retardo: 'bg-warning-bg text-warning', falta: 'bg-danger text-surface', justificada: 'bg-info-bg text-link' } as const

/** Última observación que escribió su docente (la más reciente, de cualquier día). */
function LastNote({ db, studentId }: { db: Database; studentId: string }) {
  const last = db.studentUpdates.filter((u) => u.studentId === studentId).sort((a, b) => b.at.localeCompare(a.at))[0]
  return (
    <Link to={`/familia/hijo/${studentId}?vista=dia`} data-tarjeta="dia" className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-ink no-underline transition hover:brightness-95 sm:p-4">
      <span className="subj-azul inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--s-bg)] text-[var(--s-ink)]">
        <Icon name="observacion" size={24} />
      </span>
      <div className="min-w-0 flex-1 border-l border-line pl-3">
        <p className="font-bold text-heading">Última observación docente</p>
        {last ? (
          <>
            <p className="mt-0.5 text-sm">{last.text}</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-heading">
              <Icon name="persona" size={16} className="text-muted" />
              {last.teacherName}
              {!last.at.startsWith(todayISO()) && <span className="font-normal text-muted">· {formatDate(last.at.slice(0, 10))}</span>}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-sm text-muted">Todavía no hay observaciones.</p>
        )}
      </div>
      <Icon name="derecha" size={18} className="shrink-0 text-muted" />
    </Link>
  )
}

const COLOR_ESTADO = { presente: 'text-success', retardo: 'text-warning', falta: 'text-danger', justificada: 'text-link' } as const

/**
 * Mensaje 32: resumen siempre visible de cada hijo (sin abrir el expediente): asistencia de hoy, próxima actividad
 * (tarea por entregar o evento de su grupo) y acceso a su información académica.
 */
function ResumenHijo({ db, studentId, groupId, idioma }: { db: Database; studentId: string; groupId: string; idioma: 'es' | 'en' }) {
  const { session } = useApp()
  const { t } = useIdioma()
  const tx = t.panel.accesos.hijo
  const hoy = todayISO()
  const att = attendanceOfDay(db, studentId, hoy)
  const tarea = db.homework.filter((h) => h.groupId === groupId && h.dueDate >= hoy).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  const evento = visibleEvents(db, session).filter((e) => (e.endDate ?? e.date) >= hoy).sort((a, b) => a.date.localeCompare(b.date))[0]
  const prox = tarea && (!evento || tarea.dueDate <= evento.date) ? { titulo: tarea.title, fecha: tarea.dueDate, to: rutaTarea(session, tarea, studentId) } : evento ? { titulo: evento.title, fecha: evento.date, to: `/familia/calendario?fecha=${evento.date}` } : null
  const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-MX', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <div className="mx-4 mb-4 flex flex-col gap-2 sm:mx-5 lg:flex-row lg:items-center" data-resumen-hijo>
      <Link to={`/familia/hijo/${studentId}?vista=asistencia`} data-tarjeta="asistencia" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm no-underline transition hover:brightness-95">
        <Icon name="asistencia" size={18} className="text-muted" />
        <span className="text-muted">{tx.asistenciaHoy}:</span>
        <span className={`font-bold ${att ? COLOR_ESTADO[att.status] : 'text-muted'}`}>{att ? tx.estados[att.status] : tx.estados.sinRegistro}</span>
        <Icon name="derecha" size={16} className="ml-auto text-muted" />
      </Link>
      {prox ? (
        <Link to={prox.to} data-tarjeta={prox.to} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm no-underline transition hover:brightness-95">
          <Icon name="calendario" size={18} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate">
            <span className="text-muted">{tx.proxima}: </span>
            <span className="font-semibold text-heading">{prox.titulo}</span>
            <span className="text-muted"> · {fecha(prox.fecha)}</span>
          </span>
          <Icon name="derecha" size={16} className="shrink-0 text-muted" />
        </Link>
      ) : (
        <p className="m-0 flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
          <Icon name="calendario" size={18} className="text-muted" />
          <span className="text-muted">{tx.sinProximas}</span>
        </p>
      )}
      <Link to={`/familia/hijo/${studentId}?vista=calificaciones`} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl px-3 text-sm font-bold text-link no-underline hover:bg-info-bg">
        <Icon name="libro" size={18} />
        {tx.infoAcademica}
        <Icon name="derecha" size={16} />
      </Link>
    </div>
  )
}
