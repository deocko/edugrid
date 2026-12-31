import { useEffect, useRef } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { DayLog } from '../../components/DayLog'
import { ReportCardButton } from '../../components/ReportCardButton'
import { AccessDenied } from '../../components/guards'
import { ScheduleView } from '../../components/ScheduleView'
import { AttendanceList, GradesTable } from '../../components/StudentRecords'
import { Card, EmptyState, LinkButton, PageHeader, Tabs, TituloCompleto } from '../../components/ui'
import { formatMoney } from '../../lib/format'
import { studentBalance } from '../../lib/finance'
import { canSeeStudent, groupLabel, studentName } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import { subjectStripe } from '../../lib/subjects'
import { TareaConEntrega } from '../../components/EntregaTarea'

type View = 'dia' | 'calificaciones' | 'asistencia' | 'tareas' | 'horario' | 'pagos'
const VIEWS: View[] = ['dia', 'calificaciones', 'asistencia', 'tareas', 'horario', 'pagos']

export function ChildPage() {
  const { id = '' } = useParams()
  const { db, session, log } = useApp()
  // E3: el saldo «Por pagar» y lo demás de la ficha se ven al día sin recargar.
  useDatosAlDia()
  // Mensaje 86: la pestaña vive en la dirección: al volver (o al llegar desde otra tarjeta) se abre la que toca.
  const [params, setParams] = useSearchParams()
  const view: View = VIEWS.includes(params.get('vista') as View) ? (params.get('vista') as View) : 'calificaciones'
  const setView = (vista: View) => setParams({ vista }, { replace: true })
  const student = db.students.find((s) => s.id === id)
  const allowed = canSeeStudent(db, session, id)
  const logged = useRef('')
  useEffect(() => {
    if (!allowed || !student || logged.current === id) return
    logged.current = id
    void log({ action: 'Consultó información de su hija o hijo', detail: studentName(student), kind: 'acceso' })
  }, [allowed, student, id, log])

  // Un papá nunca ve alumnos que no sean sus hijos.
  if (!student || !allowed) return <AccessDenied detail={`Portal familiar: expediente ${id}`} />
  const homework = db.homework.filter((h) => h.groupId === student.groupId).sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  const bal = studentBalance(db, student.id)

  return (
    <>
      <PageHeader title={studentName(student)} subtitle={groupLabel(db, student.groupId)} dato />
      <TituloCompleto>{studentName(student)}</TituloCompleto>
      <div data-extra=""><Tabs label="Información escolar" value={view} onChange={setView} options={[{ value: 'dia', label: 'Día a día' }, { value: 'calificaciones', label: 'Calificaciones' }, { value: 'asistencia', label: 'Asistencia' }, { value: 'tareas', label: 'Tareas' }, { value: 'horario', label: 'Horario' }, { value: 'pagos', label: 'Pagos' }]} /></div>
      {view === 'dia' && <Card title={`Día a día de ${student.firstName}`} action={<LinkButton to="/familia/qr" variant="secundario" icon="qr">Ver su QR</LinkButton>}><DayLog db={db} studentId={student.id} /></Card>}
      {view === 'calificaciones' && <Card title="Boleta del ciclo 2026-2027" action={<ReportCardButton studentId={student.id} />}><GradesTable db={db} studentId={student.id} /></Card>}
      {view === 'asistencia' && <Card title={`Asistencia de ${student.firstName}`}><AttendanceList db={db} studentId={student.id} limit={20} /></Card>}
      {view === 'tareas' && (
        <Card title="Tareas">
          {homework.length === 0 ? (
            <EmptyState icon="tareas" title="No hay tareas registradas">Las tareas que dejen sus maestras y maestros aparecerán aquí con su fecha de entrega.</EmptyState>
          ) : (
            <>
              {/* Mensaje 41: la familia entrega en nombre de su hija o hijo; queda registrado quién entregó. */}
              <p className="mb-2 text-sm text-muted" data-extra="">Puedes entregar en nombre de {student.firstName} cuando la tarea se entrega en línea. Quedará registrado que la entregó su familia.</p>
              <ul className="divide-y divide-line">
                {homework.map((h) => (
                  <li key={h.id} className="py-3">
                    <div className={subjectStripe(db, h.subjectId)}>
                      <TareaConEntrega db={db} tarea={h} studentId={student.id} nombreAlumno={student.firstName} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
      {view === 'horario' && <ScheduleView db={db} slots={db.schedule.filter((s) => s.groupId === student.groupId)} show="grupo" />}
      {view === 'pagos' && (
        <Card title="Resumen de pagos">
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
            <div className="flex flex-col rounded-xl bg-surface-2 p-3"><dt className="flex-1 text-muted">Total del ciclo</dt><dd className="text-lg font-bold text-heading">{formatMoney(bal.total)}</dd></div>
            <div className="flex flex-col rounded-xl bg-surface-2 p-3"><dt className="flex-1 text-muted">Pagado</dt><dd className="text-lg font-bold text-heading">{formatMoney(bal.paid)}</dd></div>
            <div className="flex flex-col rounded-xl bg-surface-2 p-3"><dt className="flex-1 text-muted">Por pagar</dt><dd className={`text-lg font-bold ${bal.overdue ? 'text-danger' : 'text-heading'}`}>{formatMoney(bal.balance)}</dd></div>
          </dl>
          <LinkButton to={`/pagos/estado/${student.id}`} className="mt-4" icon="pagos">Ver estado de cuenta</LinkButton>
        </Card>
      )}
    </>
  )
}
