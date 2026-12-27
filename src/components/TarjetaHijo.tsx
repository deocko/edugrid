import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { AttendanceStatus, Student } from '../data/types'
import { attendanceOfDay } from '../lib/attendance'
import { chatDeHijo } from '../lib/chat'
import { puedeIr, rutaTarea } from '../lib/destinos'
import { tareasPendientes } from '../lib/entregas'
import { todayISO } from '../lib/format'
import { useIdioma } from '../lib/idioma'
import { checkinsOfDay } from '../lib/presence'
import { avatarOf } from '../lib/profile'
import { LEVEL_LABEL, groupLabel, levelOfGroup, visibleEvents } from '../lib/scope'
import { useApp } from '../state/context'
import { Icon, type IconName } from './Icon'
import { Avatar, Badge } from './ui'

/** Color de cada hija o hijo: solo en la franja del borde (misma paleta accesible de las materias). */
const COLORES = ['subj-azul', 'subj-rosa', 'subj-verde', 'subj-morado', 'subj-naranja']

/** Fondo, texto e ícono de «Asistencia de hoy» según el estado del día. */
const ESTADO: Record<AttendanceStatus | 'sinRegistro', { caja: string; texto: string; icono: IconName }> = {
  presente: { caja: 'border-success/30 bg-success-bg', texto: 'text-success', icono: 'check' },
  retardo: { caja: 'border-warning/30 bg-warning-bg', texto: 'text-warning', icono: 'horario' },
  falta: { caja: 'border-danger/30 bg-danger-bg', texto: 'text-danger', icono: 'cerrar' },
  justificada: { caja: 'border-info/30 bg-info-bg', texto: 'text-info', icono: 'archivo' },
  sinRegistro: { caja: 'border-line bg-surface-2', texto: 'text-heading', icono: 'asistencia' },
}

const INTERIOR = 'flex h-full items-center gap-3 rounded-2xl border p-3 text-ink no-underline transition'
const TOCABLE = 'hover:border-primary hover:shadow-sm'

interface Props {
  alumno: Student
  /** Lugar en la lista: decide el color de la franja. */
  indice: number
  /** Modo sencillo: menos texto, sin accesos rápidos ni panel (están en «Ver todo»). */
  sencilla?: boolean
  abierta?: boolean
  alAlternar?: () => void
  /** Lo que se ve al desplegar la tarjeta. */
  children?: ReactNode
}

/**
 * Mensaje 91: la tarjeta de cada hija o hijo, con tarjetas dentro: asistencia de hoy, próxima actividad, accesos rápidos
 * y «Ver información académica». Todas abren pantallas que ya existían.
 */
export function TarjetaHijo({ alumno, indice, sencilla = false, abierta = false, alAlternar, children }: Props) {
  const { db, session } = useApp()
  const { t, idioma } = useIdioma()
  const tx = t.panel.accesos.hijo
  const { id, firstName, lastName, groupId } = alumno
  const hoy = todayISO()
  const nivel = levelOfGroup(db, groupId)
  const ficha = `/familia/hijo/${id}`
  const panel = `expediente-${id}`
  const de = <span className="sr-only"> {tx.de(firstName)}</span>

  // Asistencia de hoy: lo que registró su docente o el QR, con las horas de entrada y salida.
  const estado = attendanceOfDay(db, id, hoy)?.status ?? 'sinRegistro'
  const tono = ESTADO[estado]
  const registros = checkinsOfDay(db, id)
  const entrada = registros.find((c) => c.type === 'entrada')
  const salida = registros.findLast((c) => c.type === 'salida')
  const horas = [entrada && tx.entrada(entrada.at.slice(11, 16)), salida && tx.salida(salida.at.slice(11, 16))].filter(Boolean).join(' · ') || (estado === 'sinRegistro' ? tx.sinEntrada : '')

  // Próxima actividad: la tarea por entregar o el evento de su grupo, lo que llegue primero.
  const tarea = db.homework.filter((h) => h.groupId === groupId && h.dueDate >= hoy).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  const evento = visibleEvents(db, session).filter((e) => (e.endDate ?? e.date) >= hoy).sort((a, b) => a.date.localeCompare(b.date))[0]
  const prox = tarea && (!evento || tarea.dueDate <= evento.date) ? { titulo: tarea.title, fecha: tarea.dueDate, to: rutaTarea(session, tarea, id) } : evento ? { titulo: evento.title, fecha: evento.date, to: `/familia/calendario?fecha=${evento.date}` } : null
  const dia = prox && new Date(`${prox.fecha}T12:00:00`)
  const fecha = (o: Intl.DateTimeFormatOptions) => {
    const f = dia?.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-MX', o) ?? ''
    return f.charAt(0).toUpperCase() + f.slice(1)
  }

  const pendientes = tareasPendientes(db, groupId, id, hoy).length
  const chat = chatDeHijo(db, session, id)
  const accesos: { icon: IconName; label: string; to: string; n?: number; nLabel?: string }[] = [
    { icon: 'calificaciones' as const, label: tx.accesos.calificaciones, to: `${ficha}?vista=calificaciones` },
    { icon: 'tareas' as const, label: tx.accesos.tareas, to: `${ficha}?vista=tareas`, n: pendientes, nLabel: t.panel.accesos.tareasPendientes(pendientes) },
    { icon: 'horario' as const, label: tx.accesos.horario, to: `${ficha}?vista=horario` },
    { icon: 'chat' as const, label: tx.accesos.mensajes, to: chat.to, n: chat.sinLeer, nLabel: t.panel.menuUi.mensajesSinLeer(chat.sinLeer) },
  ].filter((a) => puedeIr(session, a.to))

  const identidad = (
    <>
      <Avatar name={`${firstName} ${lastName}`} src={avatarOf(alumno)} size={64} />
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-extrabold text-heading sm:text-xl">{firstName} {lastName}</span>
        <span className="mt-0.5 block text-sm text-muted">{groupLabel(db, groupId)}</span>
        {!sencilla && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge tone="info">{nivel ? LEVEL_LABEL[nivel] : 'Sin nivel'}</Badge>
            <Badge>Matrícula: {alumno.enrollmentId}</Badge>
          </span>
        )}
      </span>
    </>
  )
  const actividad = prox && (
    <>
      <span aria-hidden="true" className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-surface py-1.5 text-link ring-1 ring-line">
        <span className="text-xs font-bold uppercase">{fecha({ month: 'short' }).replace('.', '')}</span>
        <span className="text-xl leading-none font-extrabold tabular-nums">{dia?.getDate()}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">{tx.proxima}{de}<span className="sr-only">: </span></span>
        <span className="line-clamp-3 leading-snug font-bold text-heading">{prox.titulo}</span>
        <span className="sr-only">, {fecha({ weekday: 'long', day: 'numeric', month: 'long' })}</span>
        {/* En modo sencillo basta el día de la semana: el número y el mes están en el recuadro. */}
        <span aria-hidden="true" className="mt-0.5 block text-sm text-muted">{fecha(sencilla ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </span>
    </>
  )

  return (
    <article data-tarjeta-hijo={id} className={`${COLORES[indice % COLORES.length]} overflow-hidden rounded-3xl border border-l-[6px] border-line border-l-[var(--s)] bg-surface shadow-sm transition ${abierta ? 'shadow-md' : ''}`}>
      <h2 className="m-0">
        {alAlternar ? (
          <button type="button" onClick={alAlternar} aria-expanded={abierta} aria-controls={abierta ? panel : undefined} className="flex w-full items-center gap-3 rounded-3xl p-4 text-left focus-visible:-outline-offset-4! sm:gap-4 sm:p-5">
            {identidad}
            <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 transition ${abierta ? 'rotate-180 text-link' : 'text-heading'}`}>
              <Icon name="abajo" size={22} />
            </span>
            <span className="sr-only">{abierta ? 'Contraer expediente' : 'Abrir expediente'}</span>
          </button>
        ) : (
          <span className="flex items-center gap-3 p-4 sm:gap-4 sm:p-5">{identidad}</span>
        )}
      </h2>
      <div className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5" data-resumen-hijo>
        <div className="grid gap-3 lg:grid-cols-2">
          <Link to={`${ficha}?vista=asistencia`} data-tarjeta="asistencia" data-estado={estado} className={`${INTERIOR} ${TOCABLE} ${tono.caja}`}>
            <span className={`inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface ${tono.texto}`}>
              <Icon name={tono.icono} size={26} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted">{tx.asistenciaHoy}{de}<span className="sr-only">: </span></span>
              <span className={`block text-lg leading-snug font-extrabold ${tono.texto}`}>{tx.estados[estado]}</span>
              {!sencilla && horas && <span className="mt-0.5 block text-sm text-muted"><span className="sr-only">, </span>{horas}</span>}
            </span>
            <Icon name="derecha" size={20} className="shrink-0 text-muted" />
          </Link>
          {prox ? (
            <Link to={prox.to} data-tarjeta={prox.to} data-proxima="" className={`${INTERIOR} ${TOCABLE} border-line bg-surface-2`}>
              {actividad}
              <Icon name="derecha" size={20} className="shrink-0 text-muted" />
            </Link>
          ) : (
            <p className={`${INTERIOR} m-0 border-line bg-surface-2 text-sm text-muted`} data-proxima="">
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface"><Icon name="calendario" size={24} /></span>
              {tx.sinProximas}
            </p>
          )}
        </div>
        {abierta && children && (
          <div id={panel} className="space-y-3 border-y border-line py-4">
            {children}
          </div>
        )}
        {!sencilla && (
          // Dos por renglón en el celular (en los más angostos, el ícono arriba del nombre); con la letra grande, uno por renglón para que el nombre quepa completo.
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.7rem),1fr))] gap-2 sm:grid-cols-2 md:grid-cols-4 md:gap-3" data-accesos-hijo>
            {accesos.map((a) => (
              <li key={a.label}>
                <Link to={a.to} className="relative flex h-full min-h-12 items-center gap-2 rounded-2xl border border-line px-2.5 py-2 text-sm font-bold text-heading no-underline transition hover:border-primary hover:bg-info-bg max-[379px]:flex-col max-[379px]:justify-center max-[379px]:gap-1 md:flex-col md:justify-center md:gap-1.5 md:py-3">
                  <Icon name={a.icon} size={20} className="shrink-0 text-link" />
                  <span className="min-w-0">{a.label}{de}</span>
                  {!!a.n && (
                    <span className="ml-auto inline-flex min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs leading-6 font-bold text-on-primary max-[379px]:absolute max-[379px]:top-1.5 max-[379px]:right-1.5 md:absolute md:top-2 md:right-2">
                      <span aria-hidden="true">{a.n}</span>
                      <span className="sr-only">, {a.nLabel}</span>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link to={`${ficha}?vista=calificaciones`} data-info-academica className={`flex items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-center font-bold text-on-primary no-underline transition hover:bg-primary-hover ${sencilla ? 'min-h-16 py-3 text-lg leading-tight' : 'min-h-13 py-2 text-base'}`}>
          <Icon name="libro" size={22} className="shrink-0" />
          <span>{tx.infoAcademica}{de}</span>
          <Icon name="flecha" size={20} className="shrink-0" />
        </Link>
      </div>
    </article>
  )
}
