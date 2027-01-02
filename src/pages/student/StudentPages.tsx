import { useState } from 'react'
import { Link } from 'react-router'
import { FilaEnlace } from '../../components/FilaEnlace'
import { nivelDe } from '../../lib/progreso'
import { puedeIr, rutaAviso, rutaTarea } from '../../lib/destinos'
import { ReportCardButton } from '../../components/ReportCardButton'
import { ScheduleView } from '../../components/ScheduleView'
import { AttendanceList, GradesTable } from '../../components/StudentRecords'
import { StatList } from '../../components/StatList'
import { Grupo, Pila } from '../../components/Pila'
import { Badge, Card, EmptyState, Notice, PageHeader, Stat } from '../../components/ui'
import { ATT_LABEL, attendanceSummary } from '../../lib/attendance'
import { DAYS, demoDate, formatDate, formatMoney, todayISO } from '../../lib/format'
import { averageFor, formatAverage, groupLabel, levelOfGroup, subjectName, userKey, visibleAnnouncements } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import { SubjectTag } from '../../components/Subject'
import { subjectCard, subjectStripe } from '../../lib/subjects'
import { AccesosRapidos } from '../../components/AccesosRapidos'
import { useIdioma, type Idioma, type Textos } from '../../lib/idioma'
import { useVista } from '../../lib/modoSencillo'
import { estaEnBarra } from '../../layout/nav'
import type { Database } from '../../data/types'
import { studentBalance } from '../../lib/finance'
import { estadoTarea, tareasEntregadas, tareasPendientes } from '../../lib/entregas'
import { EstadoEntrega, TareaConEntrega } from '../../components/EntregaTarea'

/** El alumno solo ve lo suyo: la sesión apunta a su propio registro. */
function useMe() {
  const { db, session } = useApp()
  const me = db.students.find((s) => s.id === session.personId)
  const level = me ? levelOfGroup(db, me.groupId) : undefined
  // En primaria la vista es más sencilla: textos más grandes y menos datos a la vez.
  const simple = level === 'primaria'
  return { db, session, me, level, simple }
}

function HomeworkList({ limit }: { limit?: number }) {
  const { db, session, me, simple } = useMe()
  if (!me) return null
  const today = todayISO()
  // Mensaje 41: lo que falta entregar (también lo vencido que aún se puede entregar fuera de tiempo).
  const list = tareasPendientes(db, me.groupId, me.id, today).slice(0, limit)
  if (list.length === 0) return <EmptyState icon="tareas" title="¡No tienes tareas pendientes!">Cuando tus maestras y maestros dejen una tarea, aparecerá aquí con su fecha de entrega.</EmptyState>
  return (
    <ul className={simple ? 'space-y-3' : 'divide-y divide-line'}>
      {list.map((h) => (
        <li key={h.id} className={simple ? `rounded-2xl p-4 ${subjectCard(db, h.subjectId)} border-l-8` : limit ? 'py-1' : 'py-3'}>
          <div className={simple ? '' : subjectStripe(db, h.subjectId)}>
            {limit ? (
              <FilaEnlace to={rutaTarea(session, h)} className={simple ? 'mx-0 px-0 hover:bg-transparent' : ''} abre="Tarea">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className={`font-bold text-heading ${simple ? 'text-lg' : ''}`}>{h.title}</p>
                  <EstadoEntrega estado={estadoTarea(db, h, me.id, today)} />
                </div>
                <p className={`text-muted ${simple ? 'text-base' : 'text-sm'}`}><SubjectTag db={db} id={h.subjectId} /> · entregar el {formatDate(h.dueDate)}</p>
              </FilaEnlace>
            ) : (
              <TareaConEntrega db={db} tarea={h} studentId={me.id} simple={simple} />
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Mensaje 41: tareas ya entregadas, con su estado y el comentario de la maestra o el maestro. */
function DeliveredList() {
  const { db, me, simple } = useMe()
  if (!me) return null
  const list = tareasEntregadas(db, me.groupId, me.id)
  if (list.length === 0) return <EmptyState icon="tareas" title="Aún no entregas tareas en línea">Cuando entregues una tarea, aquí verás si ya la revisaron y su comentario.</EmptyState>
  return (
    <ul className="divide-y divide-line">
      {list.map((h) => (
        <li key={h.id} className="py-3">
          <div className={subjectStripe(db, h.subjectId)}>
            <TareaConEntrega db={db} tarea={h} studentId={me.id} simple={simple} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function StudentHome() {
  const { db, session, me, simple } = useMe()
  const { t, idioma } = useIdioma()
  const { sencillo } = useVista()
  const accesos = useTarjetasAlumno()
  const pagos = usePagosAlumno()
  if (!me) return <EmptyState icon="alerta" title="No encontramos tu información">Pide a la dirección de tu escuela que revise tu inscripción.</EmptyState>
  const wd = demoDate().getDay()
  const day = wd >= 1 && wd <= 5 ? wd : 1
  const classes = db.schedule.filter((s) => s.groupId === me.groupId && s.day === day).sort((a, b) => a.start.localeCompare(b.start))
  const news = visibleAnnouncements(db, session).slice(0, 3)
  const avg = averageFor(db, me.id, 'p1')
  const att = attendanceSummary(db, me.id)
  // Mensaje 101: sin las tarjetas «Mi horario» y «Mis tareas» (ya están en la barra), sus datos se dicen en las listas del día.
  const { sig, titulo } = siguienteClase(db, me.groupId, idioma, t.panel.accesos)
  const conClase = !!sig && estaEnBarra(session, sencillo, '/alumno/horario')
  const pendientes = estaEnBarra(session, sencillo, '/alumno/tareas') ? tareasPendientes(db, me.groupId, me.id, todayISO()).length : 0

  return (
    <>
      <PageHeader title={simple ? `¡Hola, ${me.firstName}!` : `Hola, ${me.firstName}`} subtitle={groupLabel(db, me.groupId)} />
      <Pila nombre="inicio">
      {accesos}
      {!simple && (
        <Grupo titulo="Mi avance" className="mb-4 grid grid-cols-2 gap-3 medio:grid-cols-4">
          <Stat ancha label="Promedio 1er trimestre" value={formatAverage(avg)} icon="calificaciones" tone="info" progress={avg === null ? undefined : avg / 10} to="/alumno/calificaciones" action="Ver boleta" />
          <Stat label="Asistencia" seccion="/docente/asistencia" value={`${att.rate}%`} hint={`${att.list.length} días registrados`} icon="asistencia" tone="exito" progress={att.rate / 100} details={<AttendanceList db={db} studentId={me.id} limit={30} />} />
          <Stat label="Faltas" seccion="/docente/asistencia" value={att.falta} hint={att.retardo ? `y ${att.retardo} ${att.retardo === 1 ? 'retardo' : 'retardos'}` : undefined} icon="alerta" tone="aviso" action="Ver fechas" details={<StatList rows={att.list.filter((a) => a.status !== 'presente').map((a) => ({ key: a.id, label: formatDate(a.date), value: ATT_LABEL[a.status] }))} empty="No tienes faltas ni retardos. ¡Muy bien!" />} />
        </Grupo>
      )}
      <Grupo titulo="Clases, tareas y avisos" className="grid gap-4 medio:grid-cols-2">
        <Card seccion="/alumno/horario" title={`Tus clases del ${DAYS[day]?.toLowerCase()}`}>
          {conClase && <p className="mb-2 text-sm text-muted" data-siguiente-clase>{titulo}: <span className="font-semibold text-heading">{subjectName(db, sig.subjectId)}, {sig.start} – {sig.end}</span></p>}
          {classes.length === 0 && <EmptyState icon="horario" title={`Aún no hay clases registradas para el ${DAYS[day]?.toLowerCase()}`}>Cuando la escuela cargue tu horario, aquí verás tus clases del día.</EmptyState>}
          <ul className={simple ? 'space-y-2' : 'divide-y divide-line'}>
            {classes.map((c) => (
              <li key={c.id} className={simple ? `flex items-center gap-3 rounded-xl p-3 ${subjectCard(db, c.subjectId)}` : 'flex items-center justify-between gap-2 py-2'}>
                <SubjectTag db={db} id={c.subjectId} className={`font-semibold text-heading ${simple ? 'text-lg' : ''}`} />
                <span className="ml-auto text-sm text-muted">{c.start}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Tareas por entregar" seccion="/alumno/tareas" action={<Link to="/alumno/tareas" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">Ver todas</Link>}>
          {pendientes > 0 && <p className="mb-2 text-sm font-semibold text-heading" data-tareas-pendientes>{t.panel.accesos.tareasPendientes(pendientes)}</p>}
          <HomeworkList limit={simple ? 3 : 5} />
        </Card>
        {pagos}
        <Card title="Avisos" seccion="/avisos" className="medio:col-span-2" action={<Link to="/avisos" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">Ver todos</Link>}>
          {news.length === 0 && <p className="py-2 text-sm text-muted">Aún no hay avisos de la escuela.</p>}
          <ul className="divide-y divide-line">
            {news.map((a) => (
              <li key={a.id}><FilaEnlace to={rutaAviso(a.id)} abre="Aviso">
                <p className="font-semibold text-heading">
                  {a.title}
                  {a.requiresAck && !db.receipts.some((r) => r.announcementId === a.id && r.userKey === userKey(session)) && <span className="ml-2 align-middle"><Badge tone="aviso">{t.panel.accesos.importante}</Badge></span>}
                </p>
                <p className="text-xs text-muted">{formatDate(a.createdAt)}</p>
              </FilaEnlace></li>
            ))}
          </ul>
        </Card>
      </Grupo>
      </Pila>
    </>
  )
}

/** Nombre del día (1 = lunes) en el idioma elegido. */
const nombreDia = (d: number, idioma: 'es' | 'en') => new Date(2026, 10, 22 + d, 12).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-MX', { weekday: 'long' })
const horaActual = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Siguiente clase de hoy; si ya no hay, la primera del siguiente día con clases. */
function siguienteClase(db: Database, groupId: string, idioma: Idioma, ac: Textos['panel']['accesos']) {
  const wd = demoDate().getDay()
  const hoy = wd >= 1 && wd <= 5 ? wd : 1
  const delDia = (d: number) => db.schedule.filter((c) => c.groupId === groupId && c.day === d).sort((a, b) => a.start.localeCompare(b.start))
  const ahora = wd >= 1 && wd <= 5 ? horaActual() : '00:00'
  let sig = delDia(hoy).find((c) => c.end > ahora)
  let titulo = ac.siguienteClase
  if (!sig)
    for (let i = 1; i <= 5 && !sig; i++) {
      const d = ((hoy - 1 + i) % 5) + 1
      sig = delDia(d)[0]
      if (sig) titulo = ac.primeraClase(nombreDia(d, idioma))
    }
  return { sig, titulo }
}

/**
 * Mensaje 32: tarjetas grandes del tablero del alumno (paleta accesible de materias): siguiente clase,
 * tareas pendientes con su entrega, promedio del periodo y su credencial QR.
 */
function useTarjetasAlumno() {
  const { db, session, me } = useMe()
  const { t, idioma } = useIdioma()
  const ac = t.panel.accesos
  if (!me) return null
  const { sig, titulo } = siguienteClase(db, me.groupId, idioma, ac)
  const today = todayISO()
  const tareas = tareasPendientes(db, me.groupId, me.id, today)
  const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-MX', { weekday: 'short', day: 'numeric', month: 'short' })
  const avg = averageFor(db, me.id, 'p1')
  const evals = db.gradeRecords.filter((g) => g.studentId === me.id).length
  const grande = 'block text-2xl leading-tight font-extrabold max-[420px]:text-xl'
  return (
    <AccesosRapidos
      grande
      className="mb-4"
      titulo={ac.titulo}
      items={[
        {
          to: '/alumno/horario',
          icon: 'horario',
          label: ac.alumno.horario,
          valor: sig ? (
            <>
              <span className="block text-xs font-bold tracking-wide uppercase">{titulo}</span>
              <span className={`${grande} text-balance`} data-siguiente-clase>{subjectName(db, sig.subjectId)}</span>
              <span className="block text-sm font-semibold">{sig.start} – {sig.end}</span>
            </>
          ) : (
            <span className="block text-sm font-semibold">{ac.sinClases}</span>
          ),
        },
        {
          to: '/alumno/tareas',
          icon: 'tareas',
          cifra: tareas.length,
          label: ac.alumno.tareas,
          valor: (
            <>
              <span className={grande} data-tareas-pendientes>{tareas.length}</span>
              <span className="block text-sm font-semibold">{ac.tareasPendientes(tareas.length)}</span>
            </>
          ),
          description: tareas[0] ? ac.entrega(fecha(tareas[0].dueDate)) : undefined,
        },
        {
          to: '/alumno/calificaciones',
          icon: 'calificaciones',
          cifra: avg === null ? undefined : formatAverage(avg),
          label: ac.alumno.calificaciones,
          valor: (
            <>
              <span className={grande} data-promedio>{avg === null ? '—' : formatAverage(avg)}</span>
              <span className="block text-sm font-semibold">{avg === null ? ac.sinPromedio : ac.promedioPeriodo}</span>
            </>
          ),
          description: evals ? ac.evaluaciones(evals) : undefined,
        },
        // Mensaje 125: solo en deporte, idiomas y talleres.
        ...(puedeIr(session, '/alumno/progreso') ? [{ to: '/alumno/progreso', icon: 'historial' as const, label: ac.progreso.label, valor: <span className="block text-sm font-semibold">{nivelDe(db, me).actual ?? ac.progreso.description}</span> }] : []),
        {
          to: '/alumno/qr',
          icon: 'qr',
          label: ac.alumno.qr,
          valor: <span className="block text-sm font-semibold">{ac.credencial}</span>,
          description: ac.mostrarQr,
        },
      ]}
    />
  )
}

/** Estado de sus pagos: solo cuando el alumno tiene cargos (por ejemplo, en universidad pagan los alumnos). */
function usePagosAlumno() {
  const { db, me } = useMe()
  const { t } = useIdioma()
  const ac = t.panel.accesos
  if (!me || !db.charges.some((c) => c.studentId === me.id)) return null
  const bal = studentBalance(db, me.id)
  return (
    <Card title={ac.pagosTitulo} seccion="/alumno/pagos" className="medio:col-span-2" action={<Link to="/alumno/pagos" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">{t.panel.menu['/alumno/pagos'].label}</Link>}>
      <p className={`m-0 text-sm font-semibold ${bal.overdue > 0 ? 'text-danger' : bal.balance > 0 ? 'text-heading' : 'text-success'}`} data-estado-pagos>
        {bal.balance > 0 ? ac.saldo(formatMoney(bal.balance)) : ac.alCorriente}
      </p>
    </Card>
  )
}

export function StudentSchedule() {
  const { db, me } = useMe()
  if (!me) return null
  return (
    <>
      <PageHeader title="Mi horario" corto="Mis clases" subtitle={groupLabel(db, me.groupId)} />
      <ScheduleView db={db} slots={db.schedule.filter((s) => s.groupId === me.groupId)} show="grupo" />
    </>
  )
}

export function StudentHomework() {
  // Mensaje 41: la revisión y el comentario de la maestra o el maestro llegan sin recargar.
  useDatosAlDia()
  return (
    <>
      <PageHeader title="Mis tareas" subtitle="Entrégalas en el formato que te pidieron." />
      <Card title="Por entregar">
        <HomeworkList />
      </Card>
      <div data-extra=""><Card title="Entregadas" className="mt-4">
        <DeliveredList />
      </Card></div>
    </>
  )
}

export function StudentGrades() {
  const { db, me } = useMe()
  const [fallo, setFallo] = useState('')
  if (!me) return null
  return (
    <>
      <PageHeader title="Mis calificaciones" corto="Calificaciones" subtitle="Ciclo 2026-2027" actions={<ReportCardButton studentId={me.id} alFallar={setFallo} />} />
      {fallo && <div className="mb-4" role="status"><Notice tone="info">{fallo}</Notice></div>}
      <Card>
        <GradesTable db={db} studentId={me.id} />
      </Card>
    </>
  )
}
