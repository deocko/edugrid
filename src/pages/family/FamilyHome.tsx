import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { nivelDe } from '../../lib/progreso'
import { FilaEnlace } from '../../components/FilaEnlace'
import { puedeIr, rutaAviso } from '../../lib/destinos'
import { Icon, IconoCaja, IconoGigante, type IconName } from '../../components/Icon'
import { Badge, EmptyState, PageHeader } from '../../components/ui'
import { attendanceSummary } from '../../lib/attendance'
import { formatDate, formatMoney, todayISO } from '../../lib/format'
import { studentBalance } from '../../lib/finance'
import { averageFor, formatAverage, groupLabel, isPreschool, levelOfGroup, userKey, visibleAnnouncements, visibleEvents, visibleStudents } from '../../lib/scope'
import { useColorGrupo } from '../../lib/coloresGrupo'
import { rubroDe } from '../../layout/headerArt'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import type { SchoolEvent, Database } from '../../data/types'
import { ConsentimientoFamilia } from '../../components/ConsentimientoFamilia'
import { Cabeza, FueraDePila, PieDePila } from '../../components/Cabeza'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { TarjetaHijo } from '../../components/TarjetaHijo'
import { useEnPila } from '../../lib/enPila'
import { rubroDeHijo } from '../../lib/rubros'
import { localeVista } from '../../lib/traductor'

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
      {kids.length === 0 && (
        <EmptyState icon="hijo" title="No hay estudiantes vinculados a tu cuenta">Si crees que es un error, comunícate con la escuela.</EmptyState>
      )}
      {/* Mensaje 118: hijas e hijos, avisos y fechas son una sola pila de pestañas. */}
      <Pila nombre="inicio" titulo="Resumen familiar" className={kids.length === 0 ? 'mt-4' : ''}>
        {kids.length > 0 && <Grupo as="ul" id="expedientes-hijos" className={`grid grid-cols-1 gap-3 ${kids.length > 1 ? 'rejilla-hijos items-start medio:grid-cols-2' : ''} ${kids.length > 2 ? 'ancho:grid-cols-3' : ''}`} etiqueta="Expedientes de tus hijas e hijos">
          {kids.map((k, idx) => {
            const level = levelOfGroup(db, k.groupId)
            const att = attendanceSummary(db, k.id)
            const avg = averageFor(db, k.id, 'p1')
            const bal = studentBalance(db, k.id)
            const de = <span className="sr-only"> de {k.firstName}</span>
            return (
              <Pieza key={k.id} id={k.id} titulo={`${k.firstName} ${k.lastName}`} icono="hijo" dato={<span className="text-sm leading-tight">{groupLabel(db, k.groupId)}</span>} color={rubroDeHijo(idx)}>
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
                  {/* Mensaje 125: solo en deporte, idiomas y talleres. */}
                  {puedeIr(session, '/familia/progreso') && <FilaEnlace to={`/familia/progreso?alumno=${k.id}`} className="mx-0 bg-surface-2 px-3" abre="Abrir"><span className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold text-heading">Progreso</span><span className="text-muted">{nivelDe(db, k).actual ?? 'Aún sin registrar'}</span></span></FilaEnlace>}
                  {bal.overdue > 0 && <p className="text-sm font-semibold text-danger">Tienes {formatMoney(bal.overdue)} vencido.</p>}
                </TarjetaHijo>
              </Pieza>
            )
          })}
        </Grupo>}
      <Grupo className="mt-4 grid gap-4 medio:grid-cols-2">
        <Pieza id="avisos" titulo="Avisos sin leer" icono="avisos" dato={unread.length} color={rubroDe('/avisos')} tono="seccion">
        <HomeCard icon="avisos" title="Avisos sin leer" count={unread.length} link={{ to: '/avisos', label: 'Ir a avisos' }}>
          {unread.length === 0 ? (
            <p className="flex items-center gap-2 rounded-2xl bg-success-bg px-4 py-3 text-sm font-semibold text-success">
              <Icon name="check" size={18} /> Estás al día. No tienes avisos pendientes.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {unread.slice(0, 4).map((a) => (
                <li key={a.id}>
                  <Link to={rutaAviso(a.id)} data-tarjeta={rutaAviso(a.id)} className={FILA}>
                    <IconoCaja name={a.kind === 'mensaje' ? 'mensajes' : 'avisos'} size={28} medida="size-11" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold leading-snug text-heading">{a.title}</span>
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
        </Pieza>
        {/* La fecha más próxima va destacada en la pieza; las que siguen, en su lista. */}
        <Pieza id="fechas" titulo="Próximas fechas" icono="calendario" dato={upcoming[0] && <span className="text-sm leading-tight">{formatDate(upcoming[0].date)}</span>} color={rubroDe('/familia/calendario')} tono="seccion">
        <HomeCard icon="calendario" title="Próximas fechas" link={{ to: '/familia/calendario', label: 'Ver calendario' }} destacado={upcoming[0] && <Fecha evento={upcoming[0]} destacada />}>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted">No hay fechas próximas.</p>
          ) : (
            upcoming.length > 1 && (
              <ul className="divide-y divide-line">
                {upcoming.slice(1).map((e) => (
                  <li key={e.id}>
                    <Fecha evento={e} />
                  </li>
                ))}
              </ul>
            )
          )}
        </HomeCard>
        </Pieza>
      </Grupo>
      </Pila>
    </>
  )
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Renglón que se toca completo dentro del panel claro. */
const FILA = 'group -mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-3 no-underline transition hover:bg-surface-2'

/** Una fecha del calendario: renglón de la lista o, si es la más próxima, destacada sobre el color de la pieza. */
function Fecha({ evento: e, destacada = false }: { evento: SchoolEvent; destacada?: boolean }) {
  const d = new Date(`${e.date}T12:00:00`)
  const days = Math.round((d.getTime() - new Date(`${todayISO()}T12:00:00`).getTime()) / 86400000)
  const when = days <= 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`
  const to = `/familia/calendario?fecha=${e.date}`
  const cuando = `${cap(d.toLocaleDateString('es-MX', { weekday: 'long' }))}${e.endDate ? ` al ${formatDate(e.endDate)}` : ''} · ${when}`
  return (
    <Link to={to} data-tarjeta={to} className={destacada ? 'liga-solida -mx-2 mt-2 flex items-center gap-4 rounded-3xl p-2 no-underline transition' : FILA}>
      <span className={`flex shrink-0 flex-col items-center justify-center bg-[var(--r-on)] text-[var(--r)] ${destacada ? 'size-22 rounded-3xl' : 'w-13 rounded-xl py-1.5'}`}>
        <span className={`font-bold uppercase ${destacada ? 'text-xs' : 'text-[11px]'}`}>{d.toLocaleDateString(localeVista(), { month: 'short' }).replace('.', '')}</span>
        <span className={`leading-none font-extrabold tracking-tight tabular-nums ${destacada ? 'text-[2.625rem]' : 'text-xl'}`}>{d.getDate()}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block leading-snug text-heading ${destacada ? 'text-lg font-extrabold tracking-tight' : 'font-bold'}`}>{e.title}</span>
        <span className={`mt-0.5 block text-muted ${destacada ? 'text-sm' : 'text-xs'}`}>{cuando}</span>
      </span>
      <Icon name="derecha" size={18} className={destacada ? 'text-heading' : 'text-muted group-hover:text-link'} />
    </Link>
  )
}

/** Pieza del inicio en el color de su sección: contador grande, título, enlace, ícono enorme y su lista en un panel claro. */
function HomeCard({ icon, title, count = 0, link, destacado, children }: { icon: IconName; title: string; count?: number; link: { to: string; label: string }; destacado?: ReactNode; children: ReactNode }) {
  const color = useColorGrupo('') ?? rubroDe(link.to)
  const enPila = useEnPila()
  return (
    <section aria-label={title} className={`${color} mosaico sombra-tarjeta flex h-full flex-col`}>
      <div className="banda">
        <Cabeza as="h2">{count > 0 && <span className="sr-only">{count} </span>}{title}</Cabeza>
        <div className={`flex items-center gap-3 ${enPila ? '' : 'overflow-hidden -m-4 p-4 sm:-m-6 sm:p-6'}`}>
          <div className="min-w-0 flex-1">
            {enPila && count > 0 && <p aria-hidden="true" className="mb-1 text-5xl leading-none font-extrabold tracking-tight tabular-nums">{count}</p>}
            <FueraDePila>
              <h2 className="text-lg leading-tight font-extrabold tracking-tight text-heading sm:text-xl">
                {count > 0 && <span className="mb-1 block text-5xl leading-none tabular-nums">{count} </span>}
                {title}
              </h2>
            </FueraDePila>
            <Link to={link.to} className="liga-solida -mb-2 -ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-bold text-link no-underline">
              {link.label}
              <Icon name="derecha" size={16} />
            </Link>
          </div>
          <FueraDePila><IconoGigante name={icon} size={128} className={`-mr-9 ${count > 0 ? '-my-4 size-32' : '-my-8 size-26'}`} /></FueraDePila>
        </div>
        {destacado}
      </div>
      {children && <div className="panel flex-1">{children}</div>}
      <PieDePila />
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
