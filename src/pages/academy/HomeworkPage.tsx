import { useState, type FormEvent } from 'react'
import { useEstadoPantalla } from '../../lib/regreso'
import { useVista } from '../../lib/modoSencillo'
import { Badge, Button, Card, EmptyState, Field, Input, LinkButton, Notice, PageHeader, Select, Textarea } from '../../components/ui'
import { formatDate, formatDateTime, todayISO, uid } from '../../lib/format'
import { formatScore, groupLabel, isPreschool, levelOfGroup, PRESCHOOL_SCALE, studentName, subjectName } from '../../lib/scope'
import { revisarCalificacion } from '../../lib/campus'
import { useApp } from '../../state/context'
import { useCampusSoloLectura } from '../../state/useCampusSoloLectura'
import { useManagedGroups } from './useTeacherGroups'
import { TituloEnlace } from '../../components/FilaEnlace'
import { rutaTarea } from '../../lib/destinos'
import { SubjectTag } from '../../components/Subject'
import { subjectStripe } from '../../lib/subjects'
import { DateInput } from '../../components/DateInput'
import { Icon } from '../../components/Icon'
import { ArchivoEntrega } from '../../components/EntregaTarea'
import { entregasDe, FORMATOS, formatosDe, NOMBRE_FORMATO } from '../../lib/entregas'
import { useEntregas } from '../../lib/entregasCliente'
import { useRetroalimentacionIA } from '../../state/useIA'
import type { BorradorIA } from '../../lib/ia'
import { useDatosAlDia } from '../../state/useAlDia'
import type { FormatoEntrega, Homework, HomeworkSubmission, Level } from '../../data/types'

/** Mensaje 41: casillas de «Formatos de entrega permitidos» (al menos uno). */
export function FormatosEntrega({ value, onChange }: { value: FormatoEntrega[]; onChange: (v: FormatoEntrega[]) => void }) {
  return (
    <fieldset data-formatos-entrega>
      <legend className="mb-1 text-sm font-semibold text-heading">Formatos de entrega permitidos</legend>
      <p className="mb-2 text-xs text-muted">El alumnado y sus familias solo podrán entregar en los formatos que marques.</p>
      <div className="grid grid-cols-2 gap-1">
        {FORMATOS.map((f) => (
          <label key={f} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5 accent-primary" checked={value.includes(f)} onChange={(e) => onChange(e.target.checked ? [...value, f] : value.filter((x) => x !== f))} />
            {NOMBRE_FORMATO[f]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Una entrega en la revisión: quién entregó, cuándo, el archivo y el formulario para marcarla revisada.
 * Mensaje 47: en una tarea del campus (`level` definido) la revisión lleva calificación, que es la que ve el control escolar.
 */
function EntregaParaRevisar({ e, nombre, campus, frases = [] }: { e: HomeworkSubmission; nombre: string; campus?: { level: Level | undefined }; frases?: BorradorIA[] }) {
  const { revisar } = useEntregas()
  // Mensaje 53: en la demo pública el campus es de muestra: la calificación se ve, pero no se cambia.
  const { esDemo } = useApp()
  // Mensaje 54: con la prueba del campus vencida, la calificación del campus también se ve pero no se cambia.
  const campusVencido = useCampusSoloLectura()
  const soloVer = !!campus && (esDemo || campusVencido)
  const [comentario, setComentario] = useState(e.reviewComment ?? '')
  const [calificacion, setCalificacion] = useState(e.score === undefined ? '' : String(e.score))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const preescolar = isPreschool(campus?.level)
  return (
    <div className="space-y-1" data-entrega-revision={e.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-heading">{nombre}</p>
        {campus && typeof e.score === 'number' ? (
          <Badge tone="exito">Calificada: {formatScore(campus.level, e.score)}</Badge>
        ) : (
          <Badge tone={e.status === 'revisada' ? 'exito' : 'info'}>{e.status === 'revisada' ? 'Revisada' : 'Entregada'}</Badge>
        )}
      </div>
      <p className="text-sm text-muted">
        {NOMBRE_FORMATO[e.kind]} · {formatDateTime(e.at)} · entregó {e.submittedBy.role === 'familia' ? `su familia (${e.submittedBy.name})` : e.submittedBy.name}
        {e.version > 1 ? ` · versión ${e.version}` : ''}{e.late ? ' · fuera de tiempo' : ''}
      </p>
      <ArchivoEntrega entrega={e} />
      {soloVer ? (
        <p className="mt-1 text-sm text-muted" data-revision-campus-demo>
          {e.reviewComment ? `Comentario: «${e.reviewComment}». ` : ''}{campusVencido ? 'El campus está en solo lectura: la prueba de 30 días terminó.' : 'En la demo, las calificaciones del campus son de muestra y no se cambian.'}
        </p>
      ) : (
      <form
        className="mt-2 space-y-2"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault()
          let valor: number | undefined
          if (campus) {
            valor = Number(calificacion)
            const motivo = calificacion.trim() === '' ? 'Escribe la calificación de la tarea.' : revisarCalificacion(campus.level, valor)
            if (motivo) return setError(motivo)
          }
          setGuardando(true)
          setError('')
          revisar(e, comentario, valor).catch((x: unknown) => setError(x instanceof Error ? x.message : 'No se pudo guardar.')).finally(() => setGuardando(false))
        }}
      >
        {campus && (
          <>
            <label htmlFor={`calif-${e.id}`} className="block text-sm font-semibold text-heading">{preescolar ? 'Nivel de logro' : 'Calificación (5 a 10)'}</label>
            {preescolar ? (
              <Select id={`calif-${e.id}`} className="w-44" value={calificacion} onChange={(ev) => setCalificacion(ev.target.value)} data-calificacion-tarea>
                <option value="">Sin calificar</option>
                {Object.entries(PRESCHOOL_SCALE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            ) : (
              <Input id={`calif-${e.id}`} className="w-24 text-center" type="number" inputMode="decimal" min={5} max={10} step={0.1} value={calificacion} onChange={(ev) => setCalificacion(ev.target.value)} data-calificacion-tarea />
            )}
          </>
        )}
        {/* Mensaje 99: retroalimentación que esta persona docente ya aprobó; se copia al comentario y se guarda como siempre. */}
        {frases.length > 0 && (
          <div data-usar-retroalimentacion>
            <label htmlFor={`retro-${e.id}`} className="block text-sm font-semibold text-heading">Agregar una retroalimentación aprobada</label>
            <Select id={`retro-${e.id}`} value="" onChange={(ev) => {
              const f = frases.find((x) => x.id === ev.target.value)
              if (f) setComentario((c) => [c.trim(), f.contenido].filter(Boolean).join('\n\n').slice(0, 1000))
            }}>
              <option value="">Elegir…</option>
              {frases.map((f) => <option key={f.id} value={f.id}>{f.titulo}</option>)}
            </Select>
          </div>
        )}
        <label htmlFor={`com-${e.id}`} className="block text-sm font-semibold text-heading">Comentario (opcional)</label>
        <Textarea id={`com-${e.id}`} rows={2} maxLength={1000} value={comentario} onChange={(ev) => setComentario(ev.target.value)} />
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <Button type="submit" variant={e.status === 'revisada' ? 'secundario' : 'primario'} icon="check" disabled={guardando} data-marcar-revisada>
          {campus ? (typeof e.score === 'number' ? 'Cambiar calificación' : 'Guardar calificación') : e.status === 'revisada' ? 'Guardar comentario' : 'Marcar como revisada'}
        </Button>
      </form>
      )}
    </div>
  )
}

/** Entregas de una tarea: todo el grupo, con la última entrega de cada quien. (Mensaje 86: va en la pantalla de la tarea.) */
export function ListaEntregas({ tarea }: { tarea: Homework }) {
  const { db } = useApp()
  const campus = tarea.courseId ? { level: levelOfGroup(db, tarea.groupId) } : undefined
  const frases = useRetroalimentacionIA(tarea.courseId)
  const alumnos = db.students.filter((s) => s.groupId === tarea.groupId && s.status !== 'baja').sort((a, b) => studentName(a).localeCompare(studentName(b)))
  return (
      <ul className="divide-y divide-line" data-lista-entregas>
        {alumnos.map((s) => {
          const ultima = entregasDe(db, tarea.id, s.id)[0]
          return (
            <li key={s.id} className="py-3">
              {ultima ? (
                <EntregaParaRevisar e={ultima} nombre={studentName(s)} campus={campus} frases={frases} />
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-heading">{studentName(s)}</p>
                  <Badge tone="neutro">Sin entrega</Badge>
                </div>
              )}
            </li>
          )
        })}
      </ul>
  )
}

export function HomeworkPage() {
  const { db, session, act, esDemo } = useApp()
  // Mensaje 41: las entregas nuevas aparecen sin recargar.
  useDatosAlDia()
  const groups = useManagedGroups()
  const mine = db.assignments.filter((a) => a.teacherId === session.personId)
  const [form, setForm] = useState({ assignmentId: mine[0]?.id ?? '', title: '', description: '', dueDate: '', formats: ['texto', 'foto'] as FormatoEntrega[] })
  const [error, setError] = useState('')
  // Mensaje 88: en modo sencillo primero se ven las tareas; el formulario se abre con «Nueva tarea».
  const { sencillo } = useVista()
  const [creando, setCreando] = useEstadoPantalla('nueva-tarea', false)
  const list = db.homework.filter((h) => h.teacherId === session.personId).sort((a, b) => b.dueDate.localeCompare(a.dueDate))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const a = mine.find((x) => x.id === form.assignmentId)
    if (!a || !form.title.trim() || !form.dueDate) return setError('Elige grupo y materia, escribe un título y la fecha de entrega.')
    if (form.formats.length === 0) return setError('Marca al menos un formato de entrega.')
    const formats = FORMATOS.filter((f) => form.formats.includes(f))
    await act(
      (repo) => repo.insert('homework', [{ id: uid('ta'), groupId: a.groupId, subjectId: a.subjectId, title: form.title.trim(), description: form.description.trim(), assignedDate: todayISO(), dueDate: form.dueDate, teacherId: session.personId, formats }]),
      { action: 'Dejó tarea', detail: `${form.title} · ${groupLabel(db, a.groupId)} · ${formats.map((f) => NOMBRE_FORMATO[f].toLowerCase()).join(', ')}` },
    )
    setForm({ ...form, title: '', description: '', dueDate: '' })
    setError('')
    setCreando(false)
  }

  if (groups.length === 0) return <EmptyState icon="alumnos" title="No tienes grupos asignados">La dirección te asigna grupos en Ciclos y grupos → Materias y docentes. Cuando lo haga, podrás dejar tareas.</EmptyState>
  return (
    <>
      <PageHeader title="Tareas" subtitle="Lo que dejes aquí lo ven el alumnado y sus familias. Aquí también revisas sus entregas." actions={sencillo && !creando ? <Button icon="mas" onClick={() => setCreando(true)}>Nueva tarea</Button> : undefined} />
      <div className="grid gap-4 medio:grid-cols-3">
        <div data-extra={creando ? undefined : ''} className="medio:order-2"><Card title="Nueva tarea" className="h-fit">
          <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
            <Field label="Grupo y materia">
              {(id) => (
                <Select id={id} value={form.assignmentId} onChange={(e) => setForm({ ...form, assignmentId: e.target.value })}>
                  {mine.map((a) => <option key={a.id} value={a.id}>{groupLabel(db, a.groupId)} · {subjectName(db, a.subjectId)}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Título">{(id) => <Input id={id} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
            <Field label="Instrucciones">{(id) => <Textarea id={id} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}</Field>
            <Field label="Fecha de entrega">{(id) => <DateInput id={id} min={todayISO()} value={form.dueDate} onChange={(v) => setForm({ ...form, dueDate: v })} />}</Field>
            <FormatosEntrega value={form.formats} onChange={(formats) => setForm({ ...form, formats })} />
            {error && <Notice tone="peligro">{error}</Notice>}
            <Button type="submit" icon="mas" className="w-full">Publicar tarea</Button>
          </form>
        </Card></div>
        <Card title="Tareas publicadas" className="medio:col-span-2 medio:order-1">
          {list.length === 0 ? (
            <EmptyState icon="tareas" title="Aún no dejas tareas">Las tareas que dejes a este grupo aparecerán aquí con su fecha de entrega.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((h) => {
                const formatos = formatosDe(h)
                const entregas = db.homeworkSubmissions.filter((e) => e.homeworkId === h.id)
                const alumnas = new Set(entregas.map((e) => e.studentId))
                // Mensaje 53: la tarea de muestra del campus en la demo se consulta, no se cierra ni se borra.
                const muestraCampus = esDemo && !!h.courseId
                const porRevisar = [...alumnas].filter((s) => entregasDe(db, h.id, s)[0]?.status !== 'revisada').length
                const enGrupo = db.students.filter((s) => s.groupId === h.groupId && s.status !== 'baja').length
                return (
                  <li key={h.id} className="tarjeta-tocable py-3" data-tarea-docente={h.id}><div className={`flex flex-wrap items-start justify-between gap-2 ${subjectStripe(db, h.subjectId)}`}>
                    <div className="min-w-0">
                      <p className="font-semibold text-heading"><TituloEnlace to={rutaTarea(session, h)}>{h.title}</TituloEnlace></p>
                      <p className="text-sm text-muted">{groupLabel(db, h.groupId)} · <SubjectTag db={db} id={h.subjectId} /> · entrega {formatDate(h.dueDate)}</p>
                      {h.description && <p className="mt-1 text-sm" data-extra="">{h.description}</p>}
                      <p className="mt-1 text-xs text-muted" data-extra="">
                        {formatos.length ? `Se entrega como: ${formatos.map((f) => NOMBRE_FORMATO[f].toLowerCase()).join(', ')}` : 'Se entrega en clase (sin entrega en línea)'}
                        {h.closed ? ' · entregas cerradas' : ''}
                      </p>
                      {formatos.length > 0 && (
                        <p className="mt-1 flex flex-wrap gap-2" data-conteo-entregas>
                          <Badge tone="info">{alumnas.size} de {enGrupo} entregaron</Badge>
                          {porRevisar > 0 ? <Badge tone="aviso">{porRevisar} por revisar</Badge> : alumnas.size > 0 ? <Badge tone="exito">Todo revisado</Badge> : null}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {formatos.length > 0 && (
                        <span data-ver-entregas={h.id}><LinkButton to={rutaTarea(session, h)} variant="secundario" icon="ojo">{porRevisar > 0 ? 'Revisar entregas' : 'Ver entregas'}</LinkButton></span>
                      )}
                      {formatos.length > 0 && !muestraCampus && (
                        <Button data-extra="" variant="fantasma" icon={h.closed ? 'girar' : 'candado'} onClick={() => void act((repo) => repo.update('homework', h.id, { closed: !h.closed }), { action: h.closed ? 'Reabrió entregas' : 'Cerró entregas', detail: h.title })}>
                          {h.closed ? 'Reabrir entregas' : 'Cerrar entregas'}
                        </Button>
                      )}
                      {muestraCampus ? null : entregas.length === 0 ? (
                        <Button data-extra="" variant="fantasma" onClick={() => void act((repo) => repo.remove('homework', h.id), { action: 'Eliminó tarea', detail: h.title })}>Eliminar</Button>
                      ) : (
                        <span data-extra="" className="inline-flex min-h-11 items-center gap-1 px-2 text-xs text-muted" title="Las tareas con entregas no se eliminan: las entregas quedan en el historial.">
                          <Icon name="candado" size={14} /> Con entregas
                        </span>
                      )}
                    </div>
                  </div></li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
