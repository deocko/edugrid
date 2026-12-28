import { useParams, useSearchParams } from 'react-router'
import { TareaConEntrega } from '../../components/EntregaTarea'
import { SubjectTag } from '../../components/Subject'
import { Badge, Card, EmptyState, LinkButton, PageHeader } from '../../components/ui'
import type { Homework, Student } from '../../data/types'
import { alumnosDeLaSesion, cursosVisibles, docenteDelCurso, estadoCampus, rutaCurso } from '../../lib/campus'
import { rutaSuperior } from '../../lib/destinos'
import { entregasDe, formatosDe, NOMBRE_FORMATO } from '../../lib/entregas'
import { tituloLargo, formatDate, todayISO } from '../../lib/format'
import { puedeVer } from '../../lib/roles'
import { formatScore, groupLabel, levelOfGroup, teacherName } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'
import { ListaEntregas } from '../academy/HomeworkPage'
import { EstadoTareaCampus } from '../campus/EstadoTareaCampus'

/**
 * Mensaje 86: la pantalla de una tarea. Es la misma para la tarea de clase y la del campus, y cada perfil ve su
 * parte: la alumna o el alumno la entrega, la familia la consulta (o entrega la de clase en su nombre), la persona
 * docente revisa y califica, y la dirección ve de qué trata y cómo va. Quién ve qué son las reglas de siempre.
 */
export function TareaPage() {
  const { cursoId, tareaId = '', id: hijoId } = useParams()
  const [params] = useSearchParams()
  const { db, session } = useApp()
  useDatosAlDia()
  const tarea = db.homework.find((h) => h.id === tareaId)
  const curso = tarea && cursoId ? cursosVisibles(db, session).find((c) => c.id === cursoId && c.id === tarea.courseId) : undefined
  const alumnado = tarea ? alumnosDeLaSesion(db, session).filter((s) => s.groupId === tarea.groupId) : []
  const pedido = hijoId ?? params.get('alumno')
  const alumno = pedido ? alumnado.find((s) => s.id === pedido) : alumnado[0]

  const { role, personId, permisos } = session
  const permitida =
    !!tarea &&
    (cursoId ? !!curso : true) &&
    (role === 'admin' || (role === 'docente' ? tarea.teacherId === personId || (!!curso && docenteDelCurso(db, curso, personId)) : !!alumno))
  if (!tarea || !permitida)
    return (
      <EmptyState icon="tareas" title="No encontramos esta tarea" action={<LinkButton to={rutaSuperior(session, cursoId ? rutaCurso(cursoId) : `/${role}/tareas/x`)}>{cursoId ? 'Ver mis cursos' : role === 'alumno' || role === 'docente' ? 'Ver mis tareas' : 'Ir a mi inicio'}</LinkButton>}>
        Puede que ya no exista o que sea de otro grupo.
      </EmptyState>
    )
  // En el campus revisa la dirección con «Tareas» completo; en las tareas de clase, solo su docente (como siempre).
  const revisa = role === 'docente' || (role === 'admin' && !!curso && (!permisos || permisos.tareas === 'total'))
  const personal = role === 'docente' || role === 'admin'
  const hermanos = role === 'familia' && alumnado.length > 1 && !!alumno
  return (
    <div data-tarea-detalle={tarea.id}>
      <PageHeader title={tarea.title} subtitle={`${hermanos ? `Tarea de ${alumno.firstName} · ` : ''}Entregar el ${formatDate(tarea.dueDate)}`} dato />
      <div className="space-y-4">
        {tituloLargo(tarea.title) && <p className="font-bold text-heading">{tarea.title}</p>}
        <Card title={personal ? 'De qué trata' : undefined}>
          {personal || !alumno ? <DatosDeLaTarea tarea={tarea} conEntregas={!permisos || puedeVer(permisos, 'tareas')} /> : <TareaDelAlumno tarea={tarea} alumno={alumno} />}
          {curso && (
            <LinkButton to={role === 'familia' && alumno ? `${rutaCurso(curso.id)}?alumno=${encodeURIComponent(alumno.id)}` : rutaCurso(curso.id)} variant="fantasma" icon="campus" className="mt-3 -ml-4">
              Ver el curso y sus materiales
            </LinkButton>
          )}
        </Card>
        {revisa && formatosDe(tarea).length > 0 && (
          <Card title="Entregas">
            <ListaEntregas tarea={tarea} />
          </Card>
        )}
      </div>
    </div>
  )
}

/** Para docentes y dirección: grupo, materia, instrucciones y cuántas entregas hay. */
function DatosDeLaTarea({ tarea, conEntregas }: { tarea: Homework; conEntregas: boolean }) {
  const { db, session } = useApp()
  const formatos = formatosDe(tarea)
  const alumnado = db.students.filter((s) => s.groupId === tarea.groupId && s.status === 'activo')
  const ultimas = alumnado.map((s) => entregasDe(db, tarea.id, s.id)[0]).filter((e) => !!e)
  const faltan = ultimas.filter((e) => (tarea.courseId ? typeof e.score !== 'number' : e.status !== 'revisada')).length
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">
        {groupLabel(db, tarea.groupId)} · <SubjectTag db={db} id={tarea.subjectId} />
        {session.role === 'admin' ? ` · ${teacherName(db, tarea.teacherId)}` : ''}
      </p>
      <p className="whitespace-pre-wrap">{tarea.description || 'Esta tarea no tiene instrucciones escritas.'}</p>
      <p className="text-sm text-muted">
        {formatos.length ? `Se entrega como: ${formatos.map((f) => NOMBRE_FORMATO[f].toLowerCase()).join(', ')}` : 'Se entrega en clase.'}
        {tarea.closed ? ' Las entregas están cerradas.' : ''}
      </p>
      {formatos.length > 0 && conEntregas && (
        <p className="flex flex-wrap gap-2">
          <Badge tone="info">{ultimas.length} de {alumnado.length} entregaron</Badge>
          {faltan > 0 ? <Badge tone="aviso">{faltan} por {tarea.courseId ? 'calificar' : 'revisar'}</Badge> : ultimas.length > 0 ? <Badge tone="exito">Todo {tarea.courseId ? 'calificado' : 'revisado'}</Badge> : null}
        </p>
      )}
    </div>
  )
}

/** Para la alumna, el alumno y su familia: estado, calificación, instrucciones y la entrega. */
function TareaDelAlumno({ tarea, alumno }: { tarea: Homework; alumno: Student }) {
  const { db, session } = useApp()
  const e = tarea.courseId ? estadoCampus(db, tarea, alumno.id, todayISO()) : null
  return (
    <div className="space-y-3">
      {e && e.estado !== 'pendiente' && (
        <div className="flex flex-wrap items-center gap-2">
          <EstadoTareaCampus estado={e.estado} />
          {e.calificacion !== undefined && <span data-calificacion-familia={session.role === 'familia' ? '' : undefined}><Badge tone="exito">Calificación: {formatScore(levelOfGroup(db, tarea.groupId), e.calificacion)}</Badge></span>}
        </div>
      )}
      <TareaConEntrega db={db} tarea={tarea} studentId={alumno.id} nombreAlumno={session.role === 'familia' ? alumno.firstName : undefined} enPagina />
    </div>
  )
}
