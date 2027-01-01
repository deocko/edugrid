import { Grupo, Pieza, Pila } from '../../components/Pila'
import { useState, type FormEvent } from 'react'
import { TituloEnlace } from '../../components/FilaEnlace'
import { rutaGrupo } from '../../lib/destinos'
import { useEstadoPantalla } from '../../lib/regreso'
import { Badge, Button, Card, Field, Input, Modal, Notice, PageHeader, Select, Switch, Tabs } from '../../components/ui'
import { ColorPicker, SubjectDot } from '../../components/Subject'
import { subjectCard } from '../../lib/subjects'
import type { Carrera, Level, Subject, SubjectColor } from '../../data/types'
import { formatDate, uid, plural } from '../../lib/format'
import { LEVEL_LABEL, groupLabel, homeroomName, levelOfGroup, schoolLevels, subjectName, teacherName } from '../../lib/scope'
import { SUBJECT_COLORS, suggestColor } from '../../lib/subjects'
import { useApp } from '../../state/context'
import { DateInput } from '../../components/DateInput'
import { ImportarExcel } from '../../components/ImportarExcel'
import { MAX_SEMESTRES, alumnosDeCarrera, carrerasDe, estructuraDeCarrera, gradosDeCarrera, validarCarrera } from '../../lib/carreras'

type View = 'grupos' | 'ciclos' | 'materias' | 'carreras'

export function SchoolStructure() {
  const { db } = useApp()
  const [view, setView] = useEstadoPantalla<View>('vista', 'grupos')
  // Carreras: solo en escuelas que atienden el nivel Universidad (Mensaje 26).
  const conUniversidad = schoolLevels(db).includes('universidad')
  const actual = view === 'carreras' && !conUniversidad ? 'grupos' : view
  return (
    <>
      <PageHeader title="Ciclos y grupos" corto="Grupos" subtitle="Ciclos escolares, grados, grupos y materias." masAcciones={<ImportarExcel tipo="grupos" />} />
      <div data-extra={actual === 'grupos' ? '' : undefined}><Tabs
        label="Secciones"
        value={actual}
        onChange={setView}
        options={[{ value: 'grupos', label: 'Grados y grupos' }, { value: 'ciclos', label: 'Ciclos y trimestres' }, { value: 'materias', label: 'Materias' }, ...(conUniversidad ? [{ value: 'carreras' as const, label: 'Carreras' }] : [])]}
      /></div>
      {actual === 'grupos' && <GroupsView />}
      {actual === 'ciclos' && <CyclesView />}
      {actual === 'materias' && <SubjectsView />}
      {actual === 'carreras' && <CarrerasView />}
    </>
  )
}

function CarrerasView() {
  const { db, act } = useApp()
  const [nombre, setNombre] = useState('')
  const [clave, setClave] = useState('')
  const [duracion, setDuracion] = useState(String(MAX_SEMESTRES))
  const [msg, setMsg] = useState<{ tone: 'exito' | 'peligro'; text: string } | null>(null)
  const [aviso, setAviso] = useState<{ id: string; text: string } | null>(null)
  const [borrar, setBorrar] = useState<Carrera | null>(null)
  const carreras = carrerasDe(db)
  const ciclo = db.cycles.find((c) => c.active) ?? db.cycles[0]

  const crear = async (e: FormEvent) => {
    e.preventDefault()
    const d = Number(duracion)
    const error = validarCarrera(db, { nombre, clave, duracion: d })
    if (error) return setMsg({ tone: 'peligro', text: error })
    if (!ciclo) return setMsg({ tone: 'peligro', text: 'Primero crea el ciclo escolar en «Ciclos y trimestres».' })
    const c: Carrera = { id: uid('car'), nombre: nombre.trim(), ...(clave.trim() ? { clave: clave.trim().toUpperCase() } : {}), duracionSemestres: d, activa: true }
    const { grados, grupos } = estructuraDeCarrera(c, ciclo.id)
    await act(
      async (repo) => {
        await repo.insert('carreras', [c])
        await repo.insert('grades', grados)
        await repo.insert('groups', grupos)
      },
      { action: 'Creó carrera', detail: `${c.nombre}${c.clave ? ` (${c.clave})` : ''} · ${plural(d, 'semestre', 'semestres')}` },
    )
    setMsg({ tone: 'exito', text: `Carrera «${c.nombre}» creada con ${plural(d, 'semestre', 'semestres')}, cada uno con su grupo A.` })
    setNombre('')
    setClave('')
    setDuracion(String(MAX_SEMESTRES))
  }

  const cambiarActiva = async (c: Carrera) => {
    setAviso(null)
    const conAlumnos = alumnosDeCarrera(db, c.id, true).length
    if (c.activa && conAlumnos) return setAviso({ id: c.id, text: `No se puede desactivar: tiene ${plural(conAlumnos, 'inscripción activa', 'inscripciones activas')}. Cámbialos de grupo o dalos de baja primero.` })
    await act((repo) => repo.update('carreras', c.id, { activa: !c.activa }), { action: c.activa ? 'Desactivó carrera' : 'Activó carrera', detail: c.nombre })
  }

  const pedirBorrar = (c: Carrera) => {
    setAviso(null)
    const conAlumnos = alumnosDeCarrera(db, c.id).length
    if (conAlumnos) return setAviso({ id: c.id, text: `No se puede borrar: tiene ${plural(conAlumnos, 'estudiante', 'estudiantes')} (incluye bajas, para conservar su historial).` })
    setBorrar(c)
  }

  const confirmarBorrar = async () => {
    if (!borrar) return
    const grados = gradosDeCarrera(db, borrar.id).map((g) => g.id)
    const grupos = db.groups.filter((g) => grados.includes(g.gradeId)).map((g) => g.id)
    await act(
      async (repo) => {
        for (const a of db.assignments.filter((x) => grupos.includes(x.groupId))) await repo.remove('assignments', a.id)
        for (const h of db.schedule.filter((x) => grupos.includes(x.groupId))) await repo.remove('schedule', h.id)
        for (const id of grupos) await repo.remove('groups', id)
        for (const id of grados) await repo.remove('grades', id)
        await repo.remove('carreras', borrar.id)
      },
      { action: 'Borró carrera', detail: borrar.nombre },
    )
    setBorrar(null)
  }

  return (
    <div className="grid gap-4 medio:grid-cols-3">
      <Card title="Carreras de universidad" className="medio:col-span-2">
        {carreras.length === 0 && <p className="text-sm text-muted">Aún no hay carreras. Crea la primera con «Nueva carrera»: se generan sus semestres, cada uno con su grupo A.</p>}
        <ul className="divide-y divide-line" data-carreras>
          {carreras.map((c) => {
            const semestres = gradosDeCarrera(db, c.id).length
            const alumnos = alumnosDeCarrera(db, c.id, true).length
            return (
              <li key={c.id} className="py-3" data-carrera={c.clave ?? c.nombre}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-heading">{c.nombre}{c.clave ? <span className="text-muted"> · {c.clave}</span> : null}</p>
                    <p className="text-sm text-muted">{plural(semestres, 'semestre', 'semestres')} · {plural(alumnos, 'estudiante', 'estudiantes')}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {c.activa ? <Badge tone="exito">Activa</Badge> : <Badge>Desactivada</Badge>}
                    <Button variant="fantasma" onClick={() => void cambiarActiva(c)}>{c.activa ? 'Desactivar' : 'Activar'}</Button>
                    <Button variant="fantasma" onClick={() => pedirBorrar(c)} aria-label={`Borrar ${c.nombre}`}>Borrar</Button>
                  </div>
                </div>
                {aviso?.id === c.id && <div className="mt-2" role="alert"><Notice tone="peligro">{aviso.text}</Notice></div>}
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-xs text-muted">Una carrera desactivada no aparece al inscribir ni al importar. Las materias son las del nivel Universidad (pestaña Materias).</p>
      </Card>
      <Card title="Nueva carrera" className="h-fit">
        <form onSubmit={(e) => void crear(e)} className="space-y-3" noValidate>
          <Field label="Nombre">{(id) => <Input id={id} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Derecho" />}</Field>
          <Field label="Clave (opcional)" hint="Corta, por ejemplo DER o ISC">{(id) => <Input id={id} value={clave} maxLength={10} onChange={(e) => setClave(e.target.value.toUpperCase())} />}</Field>
          <Field label="Duración">
            {(id) => (
              <Select id={id} value={duracion} onChange={(e) => setDuracion(e.target.value)}>
                {Array.from({ length: MAX_SEMESTRES }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{plural(n, 'semestre', 'semestres')}</option>)}
              </Select>
            )}
          </Field>
          {msg && <Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice>}
          <Button type="submit" icon="mas" className="w-full">Crear carrera</Button>
        </form>
      </Card>
      <Modal open={!!borrar} onClose={() => setBorrar(null)} title={borrar ? `Borrar ${borrar.nombre}` : ''}>
        <div className="space-y-4">
          <p className="text-sm">Se borran la carrera, sus semestres y sus grupos (no tiene alumnado). Esta acción no se puede deshacer.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secundario" onClick={() => setBorrar(null)}>Cancelar</Button>
            <Button variant="peligro" onClick={() => void confirmarBorrar()}>Borrar carrera</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function GroupsView() {
  const { db, act } = useApp()
  const [gradeId, setGradeId] = useState('')
  const [name, setName] = useState('B')
  const [teacherId, setTeacherId] = useState('')
  const [msg, setMsg] = useState('')
  const [editGroup, setEditGroup] = useState<string | null>(null)
  const active = db.cycles.find((c) => c.active)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!gradeId || !name.trim() || !active) return setMsg('Elige grado y nombre del grupo.')
    if (db.groups.some((g) => g.gradeId === gradeId && g.name === name.trim().toUpperCase())) return setMsg('Ese grupo ya existe.')
    const id = uid('gr')
    const level = db.grades.find((g) => g.id === gradeId)?.level
    const subjects = db.subjects.filter((s) => s.level === level)
    await act(
      async (repo) => {
        await repo.insert('groups', [{ id, gradeId, cycleId: active.id, name: name.trim().toUpperCase(), homeroomTeacherId: teacherId, room: `Salón ${100 + db.groups.length + 1}` }])
        if (teacherId) await repo.insert('assignments', subjects.map((s) => ({ id: uid('a'), groupId: id, subjectId: s.id, teacherId })))
      },
      { action: 'Creó grupo', detail: `${db.grades.find((g) => g.id === gradeId)?.name} ${name.toUpperCase()}` },
    )
    setMsg(teacherId ? 'Grupo creado. Las materias del nivel se asignaron a la persona titular; puedes cambiarlas después.' : 'Grupo creado sin titular. Cuando registres al personal docente, asígnalo desde el grupo.')
  }

  return (
    <div className="grid gap-4 medio:grid-cols-3">
      <div className="space-y-4 medio:col-span-2">
        {/* Solo los niveles que atiende la escuela: sin secciones vacías de niveles que no contrató. */}
        {schoolLevels(db).length === 0 && <Card><p className="text-sm text-muted">La escuela todavía no tiene grados ni grupos.</p></Card>}
        <Pila nombre="grupos" titulo="Grupos por nivel">
        <Grupo className="space-y-4">
        {schoolLevels(db).map((l) => (
          <Pieza key={l} id={l} titulo={LEVEL_LABEL[l]} icono="estructura" tono="seccion" dato={db.groups.filter((g) => levelOfGroup(db, g.id) === l).length}>
          <Card title={LEVEL_LABEL[l]}>
            {db.groups.every((g) => levelOfGroup(db, g.id) !== l) && <p className="text-sm text-muted">Aún no hay grupos en {LEVEL_LABEL[l]}. Créalos con «Nuevo grupo».</p>}
            <ul className="divide-y divide-line">
              {db.groups.filter((g) => levelOfGroup(db, g.id) === l).map((g) => (
                <li key={g.id} className="tarjeta-tocable flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div>
                    <p className="font-semibold text-heading"><TituloEnlace to={rutaGrupo(g.id)}>{groupLabel(db, g)}</TituloEnlace></p>
                    <p className="text-muted" data-extra="">Titular: {homeroomName(db, g)}{g.room ? ` · ${g.room}` : ''}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">{plural(db.students.filter((s) => s.groupId === g.id && s.status === 'activo').length, 'estudiante', 'estudiantes')}</Badge>
                    <Button data-extra="" variant="fantasma" onClick={() => setEditGroup(g.id)} aria-label={`Materias y docentes de ${groupLabel(db, g)}`}>Materias y docentes</Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          </Pieza>
        ))}
        </Grupo>
        </Pila>
      </div>
      <Modal open={editGroup !== null} onClose={() => setEditGroup(null)} title={editGroup ? `Materias y docentes · ${groupLabel(db, editGroup)}` : 'Materias y docentes'}>
        {editGroup && <GroupAssignments groupId={editGroup} onDone={() => setEditGroup(null)} />}
      </Modal>
      <div data-extra=""><Card title="Nuevo grupo" className="h-fit">
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <Field label="Grado">
            {(id) => (
              <Select id={id} value={gradeId} onChange={(e) => setGradeId(e.target.value)}>
                <option value="">Elige un grado</option>
                {db.grades.map((g) => {
                  const carrera = g.carreraId ? carrerasDe(db).find((c) => c.id === g.carreraId) : undefined
                  return <option key={g.id} value={g.id}>{carrera ? `${carrera.nombre} · ` : ''}{g.name}</option>
                })}
              </Select>
            )}
          </Field>
          <Field label="Nombre del grupo">{(id) => <Input id={id} value={name} maxLength={2} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Titular">
            {(id) => (
              <Select id={id} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                <option value="">Sin titular por ahora</option>
                {db.teachers.filter((t) => t.active).map((t) => (
                  <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>
                ))}
              </Select>
            )}
          </Field>
          {msg && <Notice>{msg}</Notice>}
          <Button type="submit" icon="mas" className="w-full">Crear grupo</Button>
        </form>
      </Card></div>
    </div>
  )
}

function CyclesView() {
  const { db, act } = useApp()
  const [name, setName] = useState('Ciclo 2027-2028')
  const [start, setStart] = useState('2027-08-23')
  const [end, setEnd] = useState('2028-07-07')
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !start || !end) return
    await act((repo) => repo.insert('cycles', [{ id: uid('c'), name: name.trim(), startDate: start, endDate: end, active: false }]), { action: 'Creó ciclo escolar', detail: name })
  }
  return (
    <div className="grid gap-4 medio:grid-cols-3">
      <Card title="Ciclos escolares" className="medio:col-span-2">
        <ul className="divide-y divide-line">
          {db.cycles.map((c) => (
            <li key={c.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-heading">{c.name}</p>
                {c.active ? <Badge tone="exito">Ciclo actual</Badge> : <Badge>{c.startDate > '2027' ? 'Próximo' : 'Concluido'}</Badge>}
              </div>
              <p className="text-sm text-muted">{formatDate(c.startDate)} al {formatDate(c.endDate)}</p>
              {c.active && (
                <ul className="mt-2 grid gap-2 sm:grid-cols-3">
                  {db.periods.filter((p) => p.cycleId === c.id).map((p) => (
                    <li key={p.id} className="rounded-xl bg-surface-2 px-3 py-2 text-sm">
                      <p className="font-semibold text-heading">{p.name}</p>
                      <p className="text-xs text-muted">{formatDate(p.startDate)} – {formatDate(p.endDate)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Nuevo ciclo" className="h-fit">
        <form onSubmit={(e) => void add(e)} className="space-y-3">
          <Field label="Nombre">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Inicio">{(id) => <DateInput id={id} value={start} onChange={(v) => setStart(v)} />}</Field>
          <Field label="Fin">{(id) => <DateInput id={id} value={end} onChange={(v) => setEnd(v)} />}</Field>
          <Button type="submit" icon="mas" className="w-full">Crear ciclo</Button>
        </form>
      </Card>
    </div>
  )
}

function SubjectsView() {
  const { db, act } = useApp()
  const [level, setLevel] = useState<Level>(schoolLevels(db)[0] ?? 'primaria')
  const [name, setName] = useState('')
  const [color, setColor] = useState<SubjectColor | null>(null)
  const [editing, setEditing] = useState<Subject | null>(null)
  const chosen = color ?? suggestColor(db, name, level)
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    await act((repo) => repo.insert('subjects', [{ id: uid('s'), name: name.trim(), level, color: chosen }]), { action: 'Agregó materia', detail: `${name} (${LEVEL_LABEL[level]})` })
    setName('')
    setColor(null)
  }
  return (
    <div className="grid gap-4 medio:grid-cols-3">
      <div className="space-y-4 medio:col-span-2">
        <Pila nombre="materias" titulo="Materias por nivel">
        <Grupo className="grid gap-4 sm:grid-cols-2">
        {schoolLevels(db).map((l) => (
          <Pieza key={l} id={l} titulo={LEVEL_LABEL[l]} icono="libro" tono="seccion" dato={db.subjects.filter((s) => s.level === l).length}>
          <Card title={LEVEL_LABEL[l]}>
            {!db.subjects.some((s) => s.level === l) && <p className="text-sm text-muted">Aún no hay materias en {LEVEL_LABEL[l]}.</p>}
            <ul className="flex flex-wrap gap-2">
              {db.subjects.filter((s) => s.level === l).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(s)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--s-ink)] ${subjectCard(db, s.id)} hover:brightness-95`}
                    aria-label={`${s.name}: cambiar color`}
                  >
                    <SubjectDot db={db} id={s.id} />
                    {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          </Pieza>
        ))}
        </Grupo>
        </Pila>
        <p className="text-sm text-muted">Toca una materia para cambiar su color. Ese color se usa en horarios, tareas, calificaciones, calendario y boleta.</p>
      </div>
      <Card title="Nueva materia" className="h-fit">
        <form onSubmit={(e) => void add(e)} className="space-y-3">
          <Field label="Nivel">
            {(id) => (
              <Select id={id} value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                {schoolLevels(db).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Nombre de la materia">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <ColorPicker legend="Color" value={chosen} onChange={setColor} />
          <Button type="submit" icon="mas" className="w-full">Agregar materia</Button>
        </form>
      </Card>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing ? `Color de ${editing.name}` : ''}>
        {editing && <SubjectColorForm subject={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  )
}

function SubjectColorForm({ subject, onDone }: { subject: Subject; onDone: () => void }) {
  const { db, act } = useApp()
  const [color, setColor] = useState<SubjectColor>(subject.color)
  const twins = db.subjects.filter((s) => s.id !== subject.id && s.name.trim().toLowerCase() === subject.name.trim().toLowerCase())
  const [all, setAll] = useState(true)
  const save = async () => {
    const ids = [subject.id, ...(all ? twins.map((t) => t.id) : [])]
    await act(
      async (repo) => {
        for (const id of ids) await repo.update('subjects', id, { color })
      },
      { action: 'Cambió color de materia', detail: `${subject.name}: ${SUBJECT_COLORS.find((c) => c.value === color)?.label ?? color}` },
    )
    onDone()
  }
  return (
    <div className="space-y-4">
      <ColorPicker legend="Elige un color" value={color} onChange={setColor} />
      {twins.length > 0 && <Switch checked={all} onChange={setAll} label={`Usar el mismo color en ${plural(twins.length, 'otro nivel', 'otros niveles')}`} description={twins.map((t) => LEVEL_LABEL[t.level]).join(', ')} />}
      <div className="flex justify-end gap-2">
        <Button variant="secundario" onClick={onDone}>Cancelar</Button>
        <Button icon="check" onClick={() => void save()}>Guardar color</Button>
      </div>
    </div>
  )
}

export function GroupAssignments({ groupId, onDone }: { groupId: string; onDone: () => void }) {
  const { db, act } = useApp()
  const group = db.groups.find((g) => g.id === groupId)
  const level = levelOfGroup(db, groupId)
  const current = db.assignments.filter((a) => a.groupId === groupId)
  const subjects = db.subjects.filter((s) => s.level === level)
  const teachers = db.teachers.filter((t) => t.active)
  const [homeroom, setHomeroom] = useState(group?.homeroomTeacherId ?? '')
  const [map, setMap] = useState<Record<string, string>>(Object.fromEntries(subjects.map((s) => [s.id, current.find((a) => a.subjectId === s.id)?.teacherId ?? ''])))
  if (!group) return null

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const changes: string[] = []
    if (homeroom && homeroom !== group.homeroomTeacherId) changes.push(`titular: ${teacherName(db, homeroom)}`)
    for (const s of subjects) {
      const before = current.find((a) => a.subjectId === s.id)?.teacherId ?? ''
      const after = map[s.id] ?? ''
      if (before !== after) changes.push(`${s.name}: ${after ? teacherName(db, after) : 'sin docente'}`)
    }
    await act(
      async (repo) => {
        if (homeroom && homeroom !== group.homeroomTeacherId) {
          await repo.update('groups', groupId, { homeroomTeacherId: homeroom })
        }
        for (const s of subjects) {
          const existing = current.find((a) => a.subjectId === s.id)
          const teacherId = map[s.id] ?? ''
          if (existing && !teacherId) {
            await repo.remove('assignments', existing.id)
          } else if (existing && existing.teacherId !== teacherId) {
            await repo.update('assignments', existing.id, { teacherId })
          } else if (!existing && teacherId) {
            await repo.insert('assignments', [{ id: uid('a'), groupId, subjectId: s.id, teacherId }])
          }
        }
        // El horario sigue al docente asignado a cada materia
        for (const slot of db.schedule.filter((x) => x.groupId === groupId)) {
          const teacherId = map[slot.subjectId]
          if (teacherId && teacherId !== slot.teacherId) await repo.update('schedule', slot.id, { teacherId })
        }
      },
      { action: 'Cambió materias y docentes', detail: `${groupLabel(db, groupId)}${changes.length ? ` · ${changes.join(', ')}` : ' · sin cambios'}` },
    )
    onDone()
  }

  return (
    <form onSubmit={(e) => void save(e)} className="space-y-3">
      <Field label="Titular del grupo">
        {(id) => (
          <Select id={id} value={homeroom} onChange={(e) => setHomeroom(e.target.value)}>
            {!group?.homeroomTeacherId && <option value="">Sin asignar</option>}
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>)}
          </Select>
        )}
      </Field>
      {teachers.length === 0 && <Notice tone="info">Aún no hay docentes activos. Regístralos en Docentes para asignarles grupo y materias.</Notice>}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-bold text-heading">Docente por materia</legend>
        {subjects.length === 0 && <p className="text-sm text-muted">Este nivel todavía no tiene materias. Agrégalas en la pestaña Materias.</p>}
        {subjects.map((s) => (
          <Field key={s.id} label={subjectName(db, s.id)} hint={`Hoy: ${(() => { const t = current.find((a) => a.subjectId === s.id)?.teacherId; return t ? teacherName(db, t) : 'Sin asignar' })()}`}>
            {(id) => (
              <Select id={id} value={map[s.id] ?? ''} onChange={(e) => setMap({ ...map, [s.id]: e.target.value })}>
                <option value="">Sin docente (no se imparte)</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.firstName} {t.lastName} · {t.specialty}</option>)}
              </Select>
            )}
          </Field>
        ))}
      </fieldset>
      <p className="text-xs text-muted">Cada docente solo ve a los grupos donde es titular o imparte alguna materia.</p>
      <div className="flex justify-end gap-2">
        <Button variant="secundario" onClick={onDone}>Cancelar</Button>
        <Button type="submit" icon="check">Guardar</Button>
      </div>
    </form>
  )
}
