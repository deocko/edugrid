import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { rutaAviso } from '../../lib/destinos'
import { Icon, IconoCaja, type IconName } from '../../components/Icon'
import { Badge, EmptyState, PageHeader } from '../../components/ui'
import { attendanceSummary } from '../../lib/attendance'
import { formatDate, formatMoney, todayISO } from '../../lib/format'
import { studentBalance } from '../../lib/finance'
import { averageFor, formatAverage, isPreschool, levelOfGroup, userKey, visibleAnnouncements, visibleEvents, visibleStudents } from '../../lib/scope'
import { rubroDe } from '../../layout/headerArt'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import type { Database } from '../../data/types'
import { ConsentimientoFamilia } from '../../components/ConsentimientoFamilia'
import { TarjetaHijo } from '../../components/TarjetaHijo'

export function FamilyHome() {
  const { db, session } = useApp()
  // E3: saldos y avisos al día sin recargar (por ejemplo, después de que la escuela aprueba un depósito).
  useDatosAlDia()
  const kids = visibleStudents(db, session)
  const unread = visibleAnnouncements(db, session).filter((a) => !db.receipts.some((r) => r.announcementId === a.id && r.userKey === userKey(session)))
  const upcoming = visibleEvents(db, session).filter((e) => (e.endDate ?? e.date) >= todayISO()).slice(0, 4)

  return (
    <>
      {/* Mensaje 101: Credencial QR y Chat están en la barra de abajo y en el menú; el encabezado no los repite. */}
      <PageHeader title={`Hola, ${session.name.split(' ')[0]}`} subtitle="Aquí ves todo lo de tus hijas e hijos en la escuela." />
      <ConsentimientoFamilia />
      {kids.length === 0 ? (
        <EmptyState icon="hijo" title="No hay estudiantes vinculados a tu cuenta">Si crees que es un error, comunícate con la escuela.</EmptyState>
      ) : (
        <ul id="expedientes-hijos" className={`grid grid-cols-1 gap-3 ${kids.length > 1 ? 'items-start medio:grid-cols-2' : ''} ${kids.length > 2 ? 'ancho:grid-cols-3' : ''}`} aria-label="Expedientes de tus hijas e hijos">
          {kids.map((k, idx) => {
            const level = levelOfGroup(db, k.groupId)
            const att = attendanceSummary(db, k.id)
            const avg = averageFor(db, k.id, 'p1')
            const bal = studentBalance(db, k.id)
            const de = <span className="sr-only"> de {k.firstName}</span>
            return (
              <li key={k.id}>
                <TarjetaHijo alumno={k} indice={idx}>
                  <LastNote db={db} studentId={k.id} nombre={k.firstName} />
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <Link to={`/familia/hijo/${k.id}?vista=asistencia`} className="rubro-agenda solido tarjeta-viva flex flex-col items-center rounded-2xl px-1.5 py-3 text-center no-underline">
                      <IconoCaja tipo="clara" name="asistencia" size={28} medida="size-11" />
                      <span className="mt-1 text-xl font-extrabold tabular-nums text-heading min-[400px]:text-2xl">{att.rate}%</span>
                      <span className="text-xs text-heading min-[400px]:text-sm">Asistencia{de}</span>
                      <span aria-hidden="true" className="mt-1.5 block h-1.5 w-4/5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-current" style={{ width: `${att.rate}%` }} /></span>
                    </Link>
                    <Link to={`/familia/hijo/${k.id}?vista=calificaciones`} className="rubro-academico solido tarjeta-viva flex flex-col items-center rounded-2xl px-1.5 py-3 text-center no-underline">
                      <IconoCaja tipo="clara" name="calificaciones" size={28} medida="size-11" />
                      <span className="mt-1 text-xl font-extrabold tabular-nums text-heading min-[400px]:text-2xl">{isPreschool(level) ? 'Ver' : formatAverage(avg)}</span>
                      <span className="text-xs text-heading min-[400px]:text-sm">{isPreschool(level) ? 'Evaluación' : 'Promedio'}{de}</span>
                    </Link>
                    <Link to={`/familia/hijo/${k.id}?vista=pagos`} className="rubro-pagos solido tarjeta-viva flex flex-col items-center rounded-2xl px-1.5 py-3 text-center no-underline">
                      <IconoCaja tipo="clara" name="pagos" size={28} medida="size-11" />
                      <span className={`mt-1 text-base font-extrabold tabular-nums min-[360px]:text-lg min-[400px]:text-xl text-heading`}>{formatMoney(bal.balance).replace(/\.00$/, '')}</span>
                      <span className="text-xs text-heading min-[400px]:text-sm">Saldo{de}</span>
                    </Link>
                  </div>
                  {bal.overdue > 0 && <p className="text-sm font-semibold text-danger">Tienes {formatMoney(bal.overdue)} vencido.</p>}
                </TarjetaHijo>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-4 grid gap-4 medio:grid-cols-2">
        <HomeCard icon="avisos" title="Avisos sin leer" count={unread.length} link={{ to: '/avisos', label: 'Ir a avisos' }}>
          {unread.length === 0 ? (
            <p className="flex items-center gap-2 rounded-2xl bg-success-bg px-4 py-3 text-sm font-semibold text-success">
              <Icon name="check" size={18} /> Estás al día. No tienes avisos pendientes.
            </p>
          ) : (
            <ul className="space-y-2">
              {unread.slice(0, 4).map((a) => (
                <li key={a.id}>
                  <Link to={rutaAviso(a.id)} data-tarjeta={rutaAviso(a.id)} className="group flex items-center gap-3 rounded-2xl border border-transparent bg-surface p-3 no-underline transition hover:border-[var(--r-on)]">
                    <IconoCaja name={a.kind === 'mensaje' ? 'mensajes' : 'avisos'} size={28} medida="size-11" />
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
        <HomeCard icon="calendario" title="Próximas fechas" link={{ to: '/familia/calendario', label: 'Ver calendario' }}>
          {upcoming.length === 0 ? (
            <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">No hay fechas próximas.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((e) => {
                const d = new Date(`${e.date}T12:00:00`)
                const days = Math.round((d.getTime() - new Date(`${todayISO()}T12:00:00`).getTime()) / 86400000)
                const when = days <= 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`
                return (
                  <li key={e.id}>
                    <Link to={`/familia/calendario?fecha=${e.date}`} data-tarjeta={`/familia/calendario?fecha=${e.date}`} className="group flex items-center gap-3 rounded-2xl border border-transparent bg-surface p-3 no-underline transition hover:border-[var(--r-on)]">
                      <span className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-[var(--r)] py-1.5 text-[var(--r-on)]">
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

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Tarjeta del inicio en el color sólido de su sección: ícono, título, contador opcional, enlace y renglones claros. */
function HomeCard({ icon, title, count, link, children }: { icon: IconName; title: string; count?: number; link: { to: string; label: string }; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${rubroDe(link.to)} sombra-tarjeta relative isolate h-full overflow-hidden rounded-3xl bg-[var(--r)] p-4 sm:p-5`}>
      <div aria-hidden="true" className="pointer-events-none absolute -top-6 -right-6 -z-10 rotate-12 marca-agua">
        <Icon name={icon} size={150} />
      </div>
      <div className="solido mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 bg-transparent!">
        <IconoCaja tipo="clara" name={icon} size={32} medida="size-12" />
        <h2 className="min-w-0 flex-1 basis-24 text-base font-bold text-heading sm:text-lg">
          {title}
          {count !== undefined && count > 0 && <span className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--r-on)] px-1.5 align-middle text-xs font-bold text-[var(--r)]">{count}</span>}
        </h2>
        <Link to={link.to} className="-mr-1 ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-link no-underline liga-solida">
          {link.label}
          <Icon name="derecha" size={16} />
        </Link>
      </div>
      {children}
    </section>
  )
}

/** Última observación que escribió su docente (la más reciente, de cualquier día). */
function LastNote({ db, studentId, nombre }: { db: Database; studentId: string; nombre: string }) {
  const last = db.studentUpdates.filter((u) => u.studentId === studentId).sort((a, b) => b.at.localeCompare(a.at))[0]
  return (
    <Link to={`/familia/hijo/${studentId}?vista=dia`} data-tarjeta="dia" className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-ink no-underline transition hover:brightness-95 sm:p-4">
      <IconoCaja name="observacion" size={32} medida="size-12" className="rubro-comunicacion" />
      <div className="min-w-0 flex-1 border-l border-line pl-3">
        <p className="font-bold text-heading">Última observación docente<span className="sr-only"> de {nombre}:</span></p>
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
