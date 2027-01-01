import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { AttendanceStatus, Student } from '../data/types'
import { attendanceOfDay } from '../lib/attendance'
import { rutaTarea } from '../lib/destinos'
import { tareasPendientes } from '../lib/entregas'
import { todayISO } from '../lib/format'
import { useIdioma } from '../lib/idioma'
import { useColorGrupo } from '../lib/coloresGrupo'
import { useEnPila } from '../lib/enPila'
import { rubroDeHijo } from '../lib/rubros'
import { checkinsOfDay } from '../lib/presence'
import { avatarOf } from '../lib/profile'
import { useEstadoPantalla } from '../lib/regreso'
import { LEVEL_LABEL, groupLabel, levelOfGroup, visibleEvents } from '../lib/scope'
import { useApp } from '../state/context'
import { Cabeza, ConEsquina, FueraDePila, PieDePila } from './Cabeza'
import { Icon, IconoCaja, type IconName } from './Icon'
import { Avatar, Badge } from './ui'

/** Fondo, texto e ícono de «Asistencia de hoy» según el estado del día. */
const ESTADO: Record<AttendanceStatus | 'sinRegistro', { caja: string; texto: string; icono: IconName }> = {
  presente: { caja: 'border-success/30 bg-success-bg', texto: 'text-success', icono: 'check' },
  retardo: { caja: 'border-warning/30 bg-warning-bg', texto: 'text-warning', icono: 'horario' },
  falta: { caja: 'border-danger/30 bg-danger-bg', texto: 'text-danger', icono: 'cerrar' },
  justificada: { caja: 'border-info/30 bg-info-bg', texto: 'text-info', icono: 'archivo' },
  sinRegistro: { caja: 'border-line bg-surface-2', texto: 'text-heading', icono: 'asistencia' },
}

const INTERIOR = 'flex h-full items-center gap-3 rounded-2xl border p-3 text-ink no-underline transition'
const TOCABLE = 'hover:border-trazo hover:shadow-sm'

interface Props {
  alumno: Student
  /** Lugar en la lista: decide el color de la franja. */
  indice: number
  /** Modo sencillo: menos texto y controles más grandes; las observaciones y las cifras están en «Ver todo». */
  sencilla?: boolean
  /** Vista completa: la última observación y las cifras, entre la próxima actividad y el botón. */
  children?: ReactNode
}

/**
 * La tarjeta de cada hija o hijo (Mensajes 91 y 92). Cerrada es solo el encabezado; al tocarlo se despliega ahí mismo
 * con la asistencia de hoy, la próxima actividad y «Ver información académica». Cada tarjeta se abre y se cierra por su
 * cuenta y, al regresar a la pantalla, sigue como estaba.
 */
export function TarjetaHijo({ alumno, indice, sencilla = false, children }: Props) {
  const { db, session } = useApp()
  const color = useColorGrupo(alumno.id) ?? rubroDeHijo(indice)
  const { t, idioma } = useIdioma()
  const enPila = useEnPila()
  const [abierta, setAbierta] = useEstadoPantalla(`expediente-${alumno.id}`, false)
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

  // Mensaje 92: las tareas por entregar son un dato de la próxima actividad, no un acceso aparte.
  const pendientes = sencilla ? 0 : tareasPendientes(db, groupId, id, hoy).length
  const porEntregar = pendientes > 0 && <span data-tareas-pendientes className="mt-0.5 block text-sm font-semibold text-heading"><span className="sr-only">, </span>{t.panel.accesos.tareasPendientes(pendientes)}</span>

  const identidad = (
    <>
      <Avatar name={`${firstName} ${lastName}`} src={avatarOf(alumno)} size={64} />
      <span className="min-w-0 flex-1">
        <FueraDePila><span className="block text-lg leading-tight font-extrabold tracking-tight text-heading sm:text-xl">{firstName} {lastName}</span></FueraDePila>
        <span className="mt-0.5 block text-sm text-muted">{groupLabel(db, groupId)}</span>
        {!sencilla && (
          <span className="mt-1.5 flex flex-wrap gap-1.5" data-etiquetas>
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
        {porEntregar}
      </span>
    </>
  )

  return (
    <article data-tarjeta-hijo={id} className={`${color} sombra-tarjeta overflow-hidden rounded-[1.75rem] bg-surface ${abierta ? '' : 'tarjeta-viva'}`}>
      <h2 className="m-0">
        <button type="button" onClick={() => setAbierta(!abierta)} aria-expanded={abierta} aria-controls={abierta ? panel : undefined} className={`solido flex w-full items-center gap-3 p-4 text-left focus-visible:-outline-offset-4! focus-visible:outline-[var(--r-on)]! sm:gap-4 sm:p-5 ${enPila ? 'flex-wrap' : ''} ${abierta ? '' : 'rounded-[1.75rem]'}`}>
          <Cabeza />
          {identidad}
          <span data-flecha className={`inline-flex shrink-0 items-center justify-center rounded-full bg-surface-2 transition ${sencilla ? 'size-14' : 'size-11'} ${abierta ? 'rotate-180 text-link' : 'text-heading'}`}>
            <Icon name="abajo" size={sencilla ? 28 : 22} />
          </span>
          {/* Abierta, el ícono grande baja al pie, después de lo que se desplegó. */}
          {enPila && !abierta && <span className="flex basis-full"><ConEsquina /></span>}
        </button>
      </h2>
      {abierta && (
        <div id={panel} className="space-y-3 p-4 sm:p-5" data-resumen-hijo>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3">
            <Link to={`${ficha}?vista=asistencia`} data-tarjeta="asistencia" data-estado={estado} className={`${INTERIOR} ${TOCABLE} ${tono.caja}`}>
              <span className={`caja-icono size-12 bg-current ${tono.texto}`}>
                <Icon name={tono.icono} size={28} className="text-surface" />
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
                <IconoCaja name="calendario" size={32} medida="size-12" className="rubro-agenda" />
                <span className="min-w-0 flex-1">{tx.sinProximas}{porEntregar}</span>
              </p>
            )}
          </div>
          {children}
          <Link to={`${ficha}?vista=calificaciones`} data-info-academica className={`flex items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-center font-bold text-on-primary no-underline transition hover:bg-primary-hover ${sencilla ? 'min-h-16 py-3 text-lg leading-tight' : 'min-h-13 py-2 text-base'}`}>
            <Icon name="libro" size={22} className="shrink-0" />
            <span>{tx.infoAcademica}{de}</span>
            <Icon name="flecha" size={20} className="shrink-0" />
          </Link>
        </div>
      )}
      {abierta && <div className="solido"><PieDePila /></div>}
    </article>
  )
}
