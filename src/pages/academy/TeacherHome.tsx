import { Link } from 'react-router'
import { FilaEnlace } from '../../components/FilaEnlace'
import { puedeIr, rutaAviso, rutaGrupo, rutaTarea } from '../../lib/destinos'
import { Grupo, Pila } from '../../components/Pila'
import { Badge, Card, EmptyState, LinkButton, PageHeader, Stat } from '../../components/ui'
import { DAYS, demoDate, formatDate, todayISO } from '../../lib/format'
import { groupLabel, studentName, subjectName, teacherGroupIds, teacherName, userKey, visibleAnnouncements } from '../../lib/scope'
import { StatList } from '../../components/StatList'
import { useApp } from '../../state/context'
import { SubjectTag } from '../../components/Subject'
import { subjectStripe } from '../../lib/subjects'
import { AccesosRapidos } from '../../components/AccesosRapidos'
import { useIdioma } from '../../lib/idioma'
import { myThreads, unreadIn } from '../../lib/chat'

export function TeacherHome() {
  const { db, session } = useApp()
  const groupIds = teacherGroupIds(db, session.personId)
  const groups = db.groups.filter((g) => groupIds.has(g.id))
  const wd = demoDate().getDay()
  const day = wd >= 1 && wd <= 5 ? wd : 1
  // Las clases del día de sus grupos como titular (todas, las imparta ella o no) y las que imparte en otros grupos.
  const homeroom = new Set(db.groups.filter((g) => g.homeroomTeacherId === session.personId).map((g) => g.id))
  const classes = db.schedule.filter((s) => s.day === day && (s.teacherId === session.personId || homeroom.has(s.groupId))).sort((a, b) => a.start.localeCompare(b.start) || a.groupId.localeCompare(b.groupId))
  const mine = classes.filter((c) => c.teacherId === session.personId).length
  const today = todayISO()
  const homework = db.homework.filter((h) => h.teacherId === session.personId && h.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  // Un grupo tiene lista cuando todos sus alumnos activos tienen asistencia de hoy (por QR o por la docente).
  const takenToday = groups.filter((g) => { const ids = db.students.filter((s) => s.groupId === g.id && s.status === 'activo').map((s) => s.id); return ids.length > 0 && ids.every((id) => db.attendance.some((a) => a.studentId === id && a.date === today)) }).length
  const openGrades = db.assignments.filter((a) => a.teacherId === session.personId && !db.closures.some((c) => c.groupId === a.groupId && c.subjectId === a.subjectId && c.periodId === 'p2')).length
  const news = visibleAnnouncements(db, session).slice(0, 3)
  // Mensaje 32: accesos rápidos del tablero (textos del diccionario ES/EN).
  const { t } = useIdioma()
  const ac = t.panel.accesos
  const chatSinLeer = myThreads(db, session).reduce((n, th) => n + unreadIn(db, th.id, userKey(session)), 0)
  const myStudents = db.students.filter((s) => groupIds.has(s.groupId) && s.status === 'activo').sort((a, b) => a.groupId.localeCompare(b.groupId) || a.lastName.localeCompare(b.lastName))

  return (
    <>
      <PageHeader title={`Hola, ${session.name.split(' ')[0]}`} subtitle="Esto es lo que tienes para hoy." actions={<><LinkButton to="/docente/entradas" icon="qr">Escanear QR</LinkButton><LinkButton to="/docente/novedades" variant="secundario" icon="camara">Enviar novedad</LinkButton></>} />
      {/* Mensaje 108: lo que falta por hacer hoy va primero y en piezas anchas; después, sus grupos y los accesos. */}
      <Pila nombre="inicio">
      <Grupo titulo="Resumen de tus grupos" className="piezas grid grid-cols-2 gap-3">
        <Stat ancha label="Listas de hoy" value={`${takenToday}/${groups.length}`} hint={takenToday === groups.length ? 'Asistencia completa' : 'Grupos con asistencia'} icon="asistencia" tone="exito" progress={groups.length ? takenToday / groups.length : 0} to="/docente/asistencia" action="Pasar lista" />
        <Stat ancha label="Calificaciones abiertas" value={openGrades} hint="2º trimestre · por capturar" icon="calificaciones" tone="aviso" to="/docente/calificaciones" action="Capturar" />
        <Stat label="Mis grupos" seccion="/grupos" value={groups.length} hint="Grupos asignados" icon="alumnos" tone="info" action="Ver grupos" details={<StatList rows={groups.map((g) => ({ key: g.id, label: groupLabel(db, g), value: `${g.homeroomTeacherId === session.personId ? 'Titular · ' : ''}${db.students.filter((s) => s.groupId === g.id && s.status === 'activo').length} estudiantes`, to: rutaGrupo(g.id) }))} />} />
        <Stat label="Alumnado" seccion="/alumnos" value={myStudents.length} hint="Estudiantes activos" icon="hijo" tone="info" action="Ver alumnado" details={<StatList rows={myStudents.map((s) => ({ key: s.id, label: studentName(s), value: groupLabel(db, s.groupId), to: `/alumnos/${s.id}` }))} />} />
      </Grupo>
      <AccesosRapidos
        className="mt-6"
        titulo={ac.titulo}
        items={[
          { to: '/docente/horario', icon: 'horario', ...ac.docente.horario },
          { to: '/docente/asistencia', icon: 'asistencia', ...ac.docente.asistencia },
          { to: '/docente/calificaciones', icon: 'calificaciones', ...ac.docente.calificaciones },
          ...(puedeIr(session, '/docente/progreso') ? [{ to: '/docente/progreso', icon: 'historial' as const, ...ac.progreso }] : []),
          { to: '/docente/chat', icon: 'chat', ...ac.docente.mensajes, contador: chatSinLeer, contadorLabel: t.panel.menuUi.mensajesSinLeer(chatSinLeer) },
        ]}
      />
      <Grupo titulo="Clases, tareas y avisos" className="grid gap-4 medio:grid-cols-3">
        <Card seccion="/docente/horario" title={`Clases del ${DAYS[day]?.toLowerCase()}`} action={classes.length > 0 && <span className="text-sm text-muted">{mine} de {classes.length} las impartes tú</span>} className="medio:col-span-2">
          {classes.length === 0 ? (
            <EmptyState icon="horario" title={`Aún no hay clases registradas para el ${DAYS[day]?.toLowerCase()}`}>Cuando la dirección cargue el horario de tus grupos, aquí verás las clases del día.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {classes.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className={subjectStripe(db, c.subjectId)}>
                    <p className="font-semibold text-heading">{subjectName(db, c.subjectId)}</p>
                    <p className="text-sm text-muted">{c.start} – {c.end} · {groupLabel(db, c.groupId)}{c.teacherId === session.personId ? ' · La impartes tú' : ` · La imparte ${teacherName(db, c.teacherId)}`}</p>
                  </div>
                  <LinkButton to={`/docente/asistencia?grupo=${c.groupId}`} variant="secundario" icon="asistencia">Pasar lista</LinkButton>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Mis grupos" seccion="/grupos">
          {groups.length === 0 && <p className="text-sm text-muted">Aún no tienes grupos asignados. La dirección te los asigna en Ciclos y grupos.</p>}
          <ul className="space-y-2">
            {groups.map((g) => (
              <li key={g.id}>
                <FilaEnlace to={rutaGrupo(g.id)} className="mx-0 bg-surface-2 px-3 text-sm" abre="Grupo">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-heading">{groupLabel(db, g)}</span>
                    {g.homeroomTeacherId === session.personId && <Badge tone="info">Titular</Badge>}
                  </span>
                </FilaEnlace>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Tareas por entregar" seccion="/docente/tareas" className="medio:col-span-2">
          {homework.length === 0 ? (
            <EmptyState icon="tareas" title="No hay tareas pendientes" action={<LinkButton to="/docente/tareas" variant="secundario">Dejar una tarea</LinkButton>}>Las tareas que dejes a tus grupos aparecerán aquí hasta su fecha de entrega.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {homework.slice(0, 5).map((h) => (
                <li key={h.id}><FilaEnlace to={rutaTarea(session, h)} abre="Tarea">
                  <div className={subjectStripe(db, h.subjectId)}>
                    <p className="font-semibold text-heading">{h.title}</p>
                    <p className="text-sm text-muted">{groupLabel(db, h.groupId)} · <SubjectTag db={db} id={h.subjectId} /> · entrega {formatDate(h.dueDate)}</p>
                  </div>
                </FilaEnlace></li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Avisos recientes" seccion="/avisos" action={<Link to="/avisos" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">Ver todos</Link>}>
          {news.length === 0 && <p className="py-2 text-sm text-muted">Aún no hay avisos de la escuela.</p>}
          <ul className="divide-y divide-line">
            {news.map((a) => (
              <li key={a.id}><FilaEnlace to={rutaAviso(a.id)} abre="Aviso">
                <p className="font-semibold text-heading">{a.title}</p>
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
