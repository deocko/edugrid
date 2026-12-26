// Mensaje 52 — «Usuarios del campus»: la lista de usuarios propia de una escuela que contrató solo el campus virtual.
// Grupos, materias, docentes (con qué materias da y en qué grupos), alumnado y familias, sobre las mismas tablas de
// gestión (groups, subjects, teachers, assignments, students, guardians) y con las mismas invitaciones (useInvitar).
// Ruta `/admin/usuarios-campus`: solo con producto «campus» (rutaPermitida); con gestión se usan Alumnado, Docentes,
// Familias y Ciclos y grupos. Las reglas viven en src/lib/usuariosCampus.ts.
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useEstadoPantalla } from '../../lib/regreso'
import { Link } from 'react-router'
import { Badge, Button, Card, EmptyState, Field, Input, LinkButton, Modal, Notice, PageHeader, Select, Switch, Table, Tabs, TD, TH } from '../../components/ui'
import { ColorPicker, SubjectTag } from '../../components/Subject'
import { ListaInvitaciones } from '../../components/ImportarExcel'
import { InvitacionesModulo } from '../../components/Invitaciones'
import type { ResultadoInvitacion, TipoPerfil } from '../../data/cuentaTipos'
import type { Database, SchoolGrade as Grade, Group, Guardian, Level, Student, Subject, SubjectColor, Teacher } from '../../data/types'
import { nowISO, plural, uid } from '../../lib/format'
import { useInvitar } from '../../lib/invitar'
import { newQrCode } from '../../lib/qr'
import { RUTA_CAMPUS } from '../../lib/productos'
import { LEVEL_LABEL, groupLabel, isPreschool, levelOfGroup, schoolLevels, studentName, subjectName, teacherName } from '../../lib/scope'
import { suggestColor } from '../../lib/subjects'
import {
  cambiosAsignaciones,
  clave,
  cicloParaGrupo,
  editaSeccion,
  errorAlumno,
  errorDocente,
  errorFamilia,
  errorGrupo,
  errorMateria,
  invitacionAlumno,
  invitacionesFamilia,
  ocupadaPor,
  usoDeGrupo,
  usoDeMateria,
  type Imparte,
  type SeccionCampus,
} from '../../lib/usuariosCampus'
import { useApp } from '../../state/context'

const NOMBRE_SECCION: Record<SeccionCampus, string> = { grupos: 'Grupos', materias: 'Materias', docentes: 'Docentes', alumnado: 'Alumnado', familias: 'Familias' }
const RELACIONES: Guardian['relation'][] = ['Madre', 'Padre', 'Tutora', 'Tutor']
const TIPO_INVITACION: Partial<Record<SeccionCampus, TipoPerfil>> = { docentes: 'docente', alumnado: 'alumno', familias: 'familia' }

/** Grados de la escuela en orden (nivel y grado), para elegir el de un grupo. */
const gradosOrdenados = (db: Database) => schoolLevels(db).flatMap((l) => db.grades.filter((g) => g.level === l).sort((a, b) => a.order - b.order))
const nombreGrado = (db: Database, g: Grade) => {
  const carrera = g.carreraId ? (db.carreras ?? []).find((c) => c.id === g.carreraId) : undefined
  return carrera ? `${carrera.nombre} · ${g.name}` : g.name
}
const gruposOrdenados = (db: Database) => {
  const orden = new Map(gradosOrdenados(db).map((g, i) => [g.id, i]))
  return [...db.groups].sort((a, b) => (orden.get(a.gradeId) ?? 99) - (orden.get(b.gradeId) ?? 99) || a.name.localeCompare(b.name))
}

/** Lista de grupos agrupada por nivel, para un <Select>. */
function OpcionesGrupo({ db }: { db: Database }) {
  const grupos = gruposOrdenados(db)
  return (
    <>
      {schoolLevels(db).map((l) => {
        const del = grupos.filter((g) => levelOfGroup(db, g.id) === l)
        return del.length ? (
          <optgroup key={l} label={LEVEL_LABEL[l]}>
            {del.map((g) => <option key={g.id} value={g.id}>{groupLabel(db, g)}</option>)}
          </optgroup>
        ) : null
      })}
    </>
  )
}

export function UsuariosCampus() {
  const { db, session } = useApp()
  const [seccion, setSeccion] = useEstadoPantalla<SeccionCampus>('seccion', 'grupos')
  const [invitadas, setInvitadas] = useState<ResultadoInvitacion[]>([])
  const [aviso, setAviso] = useState('')
  const cuenta: Record<SeccionCampus, number> = {
    grupos: db.groups.length,
    materias: db.subjects.length,
    docentes: db.teachers.filter((t) => t.active).length,
    alumnado: db.students.filter((s) => s.status === 'activo').length,
    familias: db.guardians.length,
  }
  const listo = (texto: string, r: ResultadoInvitacion[] = []) => {
    setAviso(texto)
    setInvitadas(r)
  }
  const edita = editaSeccion(session.permisos, seccion)
  const tipo = TIPO_INVITACION[seccion]
  return (
    <div data-usuarios-campus>
      <PageHeader
        title="Usuarios del campus"
        subtitle="Da de alta a tu gente para usar el aula virtual: grupos, materias, docentes, alumnado y familias. Cada persona recibe una invitación por correo para entrar."
        actions={<LinkButton to={RUTA_CAMPUS} variant="secundario" icon="campus">Ir al Campus</LinkButton>}
      />
      <ol className="mb-4 flex flex-wrap gap-2 text-sm text-muted" aria-label="Pasos para abrir el aula" data-pasos-campus>
        {(['grupos', 'materias', 'docentes', 'alumnado', 'familias'] as SeccionCampus[]).map((s, i) => (
          <li key={s}>
            <Badge tone={cuenta[s] > 0 ? 'exito' : 'neutro'}>{i + 1}. {NOMBRE_SECCION[s]} ({cuenta[s]})</Badge>
          </li>
        ))}
        <li><Badge tone="info">6. Cada docente abre su curso en Campus</Badge></li>
      </ol>
      <Tabs label="Secciones de usuarios del campus" value={seccion} onChange={(s) => { setSeccion(s); listo('') }} options={(Object.keys(NOMBRE_SECCION) as SeccionCampus[]).map((s) => ({ value: s, label: NOMBRE_SECCION[s] }))} />
      {aviso && <div className="mb-4" role="status" data-aviso-usuarios><Notice tone="exito" icon="check">{aviso}</Notice></div>}
      {invitadas.length > 0 && <div data-resultado-invitaciones><Card className="mb-4"><ListaInvitaciones resultados={invitadas} /></Card></div>}
      {!edita && (
        <div className="mb-4">
          <Notice tone="info" icon="candado">Tu rol solo permite consultar esta sección. Para hacer cambios pide a la dirección el área «{seccion === 'grupos' || seccion === 'materias' ? 'Estructura' : seccion === 'docentes' ? 'Docentes' : 'Alumnado'}» con «Todo».</Notice>
        </div>
      )}
      <div data-seccion-campus={seccion}>
        {seccion === 'grupos' && <SeccionGrupos edita={edita} listo={listo} />}
        {seccion === 'materias' && <SeccionMaterias edita={edita} listo={listo} />}
        {seccion === 'docentes' && <SeccionDocentes edita={edita} listo={listo} />}
        {seccion === 'alumnado' && <SeccionAlumnado edita={edita} listo={listo} />}
        {seccion === 'familias' && <SeccionFamilias edita={edita} listo={listo} />}
      </div>
      {tipo && !session.permisos && <InvitacionesModulo tipo={tipo} />}
    </div>
  )
}

type Listo = (texto: string, invitadas?: ResultadoInvitacion[]) => void
interface PropsSeccion {
  edita: boolean
  listo: Listo
}

/** Encabezado de cada sección: título, botón de alta y la lista. */
function Seccion({ titulo, alta, onAlta, children }: { titulo: string; alta?: string; onAlta?: () => void; children: ReactNode }) {
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-heading">{titulo}</h2>
        {alta && onAlta && <Button icon="mas" onClick={onAlta}>{alta}</Button>}
      </div>
      {children}
    </Card>
  )
}

function MensajeError({ texto }: { texto: string }) {
  return texto ? <Notice tone="peligro">{texto}</Notice> : null
}

const fallo = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar. Vuelve a intentarlo.')

// ───────────────────────── Grupos ─────────────────────────

function SeccionGrupos({ edita, listo }: PropsSeccion) {
  const { db } = useApp()
  const [editando, setEditando] = useState<Group | 'nuevo' | null>(null)
  const grupos = gruposOrdenados(db)
  return (
    <Seccion titulo="Grupos" alta={edita ? 'Crear grupo' : undefined} onAlta={() => setEditando('nuevo')}>
      {grupos.length === 0 ? (
        <EmptyState icon="alumnos" title="Aún no hay grupos">Crea el primer grupo (por ejemplo, 1° de primaria A) para inscribir a tu alumnado.</EmptyState>
      ) : (
        <Table caption="Grupos de la escuela">
          <thead>
            <tr>
              <th className={TH}>Grupo</th>
              <th className={TH}>Alumnado</th>
              <th className={`${TH} hidden sm:table-cell`}>Materias con docente</th>
              {edita && <th className={`${TH} text-right`}>Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {grupos.map((g) => (
              <tr key={g.id} data-grupo={g.id}>
                <td className={`${TD} font-semibold text-heading`}>{groupLabel(db, g)}</td>
                <td className={TD}>{db.students.filter((s) => s.groupId === g.id && s.status === 'activo').length}</td>
                <td className={`${TD} hidden sm:table-cell`}>{db.assignments.filter((a) => a.groupId === g.id).length}</td>
                {edita && (
                  <td className={`${TD} text-right`}>
                    <Button variant="fantasma" onClick={() => setEditando(g)} aria-label={`Editar el grupo ${groupLabel(db, g)}`}>Editar</Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Modal open={editando !== null} onClose={() => setEditando(null)} title={editando === 'nuevo' ? 'Crear grupo' : 'Editar grupo'}>
        {editando !== null && <FormGrupo grupo={editando === 'nuevo' ? null : editando} onDone={(t) => { setEditando(null); if (t) listo(t) }} />}
      </Modal>
    </Seccion>
  )
}

function FormGrupo({ grupo, onDone }: { grupo: Group | null; onDone: (texto?: string) => void }) {
  const { db, act } = useApp()
  const grados = gradosOrdenados(db)
  const [gradeId, setGradeId] = useState(grupo?.gradeId ?? grados[0]?.id ?? '')
  const [nombre, setNombre] = useState(grupo?.name ?? '')
  const [error, setError] = useState('')
  const uso = grupo ? usoDeGrupo(db, grupo.id) : 0
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const motivo = errorGrupo(db, { name: nombre, gradeId }, grupo?.id)
    if (motivo) return setError(motivo)
    const name = nombre.trim()
    try {
      if (grupo) {
        await act((repo) => repo.update('groups', grupo.id, { name, gradeId }), { action: 'Editó grupo del campus', detail: name })
      } else {
        // El ciclo lo fija el servidor (el activo de la escuela): aquí va el que anuncia, para que la copia local coincida.
        const nuevo: Group = { id: uid('gr'), gradeId, cycleId: cicloParaGrupo(db), name, homeroomTeacherId: '', room: '' }
        await act((repo) => repo.insert('groups', [nuevo]), { action: 'Creó grupo del campus', detail: name })
      }
      const g = db.grades.find((x) => x.id === gradeId)
      onDone(`Grupo ${g ? nombreGrado(db, g) : ''} ${name} ${grupo ? 'actualizado' : 'creado'}.`)
    } catch (x) {
      setError(fallo(x))
    }
  }
  const borrar = async () => {
    if (!grupo) return
    try {
      await act((repo) => repo.remove('groups', grupo.id), { action: 'Borró grupo del campus', detail: groupLabel(db, grupo) })
      onDone(`Grupo ${groupLabel(db, grupo)} borrado.`)
    } catch (x) {
      setError(fallo(x))
    }
  }
  return (
    <form onSubmit={(e) => void guardar(e)} className="space-y-3" noValidate data-form-grupo>
      <Field label="Grado">
        {(id) => (
          <Select id={id} value={gradeId} onChange={(e) => setGradeId(e.target.value)}>
            {schoolLevels(db).map((l) => (
              <optgroup key={l} label={LEVEL_LABEL[l]}>
                {grados.filter((g) => g.level === l).map((g) => <option key={g.id} value={g.id}>{nombreGrado(db, g)}</option>)}
              </optgroup>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Nombre del grupo" hint="Por ejemplo: A, B o Matutino">{(id) => <Input id={id} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} autoComplete="off" />}</Field>
      <MensajeError texto={error} />
      {grupo && uso > 0 && <Notice tone="info">Para borrar este grupo primero cambia de grupo a su alumnado, y quita sus docentes y cursos ({uso}).</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        {grupo && <Button variant="peligro" disabled={uso > 0} onClick={() => void borrar()}>Borrar grupo</Button>}
        <Button type="submit" icon="check">{grupo ? 'Guardar' : 'Crear grupo'}</Button>
      </div>
    </form>
  )
}

// ───────────────────────── Materias ─────────────────────────

function SeccionMaterias({ edita, listo }: PropsSeccion) {
  const { db } = useApp()
  const [editando, setEditando] = useState<Subject | 'nuevo' | null>(null)
  return (
    <Seccion titulo="Materias" alta={edita ? 'Crear materia' : undefined} onAlta={() => setEditando('nuevo')}>
      {db.subjects.length === 0 ? (
        <EmptyState icon="libro" title="Aún no hay materias">Crea las materias que se darán en el campus.</EmptyState>
      ) : (
        <div className="space-y-4">
          {schoolLevels(db).map((l) => {
            const del = db.subjects.filter((s) => s.level === l)
            return del.length ? (
              <div key={l}>
                <p className="mb-1 text-xs font-bold tracking-wide text-muted uppercase">{LEVEL_LABEL[l]}</p>
                <ul className="divide-y divide-line">
                  {del.map((m) => (
                    <li key={m.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-1" data-materia={m.id}>
                      <span className="min-w-0"><SubjectTag db={db} id={m.id} /> <span className="text-sm text-muted">· {plural(new Set(db.assignments.filter((a) => a.subjectId === m.id).map((a) => a.groupId)).size, 'grupo', 'grupos')}</span></span>
                      {edita && <Button variant="fantasma" onClick={() => setEditando(m)} aria-label={`Editar la materia ${m.name}`}>Editar</Button>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null
          })}
        </div>
      )}
      <Modal open={editando !== null} onClose={() => setEditando(null)} title={editando === 'nuevo' ? 'Crear materia' : 'Editar materia'}>
        {editando !== null && <FormMateria materia={editando === 'nuevo' ? null : editando} onDone={(t) => { setEditando(null); if (t) listo(t) }} />}
      </Modal>
    </Seccion>
  )
}

function FormMateria({ materia, onDone }: { materia: Subject | null; onDone: (texto?: string) => void }) {
  const { db, act } = useApp()
  const niveles = schoolLevels(db)
  const [nombre, setNombre] = useState(materia?.name ?? '')
  const [nivel, setNivel] = useState<Level | ''>(materia?.level ?? niveles[0] ?? '')
  const [color, setColor] = useState<SubjectColor | null>(materia?.color ?? null)
  const [error, setError] = useState('')
  const uso = materia ? usoDeMateria(db, materia.id) : 0
  const elegido = color ?? (nivel ? suggestColor(db, nombre, nivel) : 'gris')
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const motivo = errorMateria(db, { name: nombre, level: nivel }, materia?.id)
    if (motivo || !nivel) return setError(motivo ?? 'Elige el nivel de la materia.')
    const name = nombre.trim()
    try {
      if (materia) await act((repo) => repo.update('subjects', materia.id, { name, level: nivel, color: elegido }), { action: 'Editó materia del campus', detail: name })
      else await act((repo) => repo.insert('subjects', [{ id: uid('s'), name, level: nivel, color: elegido }]), { action: 'Creó materia del campus', detail: name })
      onDone(`Materia ${name} ${materia ? 'actualizada' : 'creada'}.`)
    } catch (x) {
      setError(fallo(x))
    }
  }
  const borrar = async () => {
    if (!materia) return
    try {
      await act((repo) => repo.remove('subjects', materia.id), { action: 'Borró materia del campus', detail: materia.name })
      onDone(`Materia ${materia.name} borrada.`)
    } catch (x) {
      setError(fallo(x))
    }
  }
  return (
    <form onSubmit={(e) => void guardar(e)} className="space-y-3" noValidate data-form-materia>
      <Field label="Nombre de la materia">{(id) => <Input id={id} value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} autoComplete="off" />}</Field>
      <Field label="Nivel">
        {(id) => (
          <Select id={id} value={nivel} disabled={!!materia && uso > 0} onChange={(e) => setNivel(e.target.value as Level)}>
            {niveles.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </Select>
        )}
      </Field>
      <ColorPicker legend="Color" value={elegido} onChange={setColor} />
      <MensajeError texto={error} />
      {materia && uso > 0 && <Notice tone="info">Esta materia ya tiene docentes o cursos ({uso}): puedes cambiarle el nombre o el color, pero no el nivel ni borrarla.</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        {materia && <Button variant="peligro" disabled={uso > 0} onClick={() => void borrar()}>Borrar materia</Button>}
        <Button type="submit" icon="check">{materia ? 'Guardar' : 'Crear materia'}</Button>
      </div>
    </form>
  )
}

// ───────────────────────── Docentes ─────────────────────────

function SeccionDocentes({ edita, listo }: PropsSeccion) {
  const { db } = useApp()
  const [editando, setEditando] = useState<Teacher | 'nuevo' | null>(null)
  const [bajas, setBajas] = useState(false)
  const lista = db.teachers.filter((t) => (bajas ? !t.active : t.active)).sort((a, b) => a.lastName.localeCompare(b.lastName))
  return (
    <Seccion titulo="Docentes" alta={edita ? 'Registrar docente' : undefined} onAlta={() => setEditando('nuevo')}>
      <Switch className="mb-3" checked={bajas} onChange={setBajas} label={`Mostrar docentes dados de baja (${db.teachers.filter((t) => !t.active).length})`} />
      {lista.length === 0 ? (
        <EmptyState icon="docente" title={bajas ? 'No hay docentes dados de baja' : 'Aún no hay docentes'}>{bajas ? 'Cuando des de baja a una persona docente, aparecerá aquí.' : 'Registra a tus docentes con su correo y elige qué materias dan y en qué grupos.'}</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {lista.map((t) => {
            const da = db.assignments.filter((a) => a.teacherId === t.id)
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-3" data-docente={t.id}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-heading">{t.firstName} {t.lastName} {!t.active && <Badge tone="aviso">Baja</Badge>}</p>
                  <p className="text-sm break-all text-muted">{t.email}{t.phone ? ` · ${t.phone}` : ''}</p>
                  <p className="text-xs text-muted" data-imparte>{da.length ? da.map((a) => `${subjectName(db, a.subjectId)} · ${groupLabel(db, a.groupId)}`).join(', ') : 'Sin materias ni grupos'}</p>
                </div>
                {edita && <Button variant="secundario" onClick={() => setEditando(t)} aria-label={`Editar a ${t.firstName} ${t.lastName}`}>Editar</Button>}
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={editando !== null} onClose={() => setEditando(null)} title={editando === 'nuevo' ? 'Registrar docente' : 'Editar docente'}>
        {editando !== null && <FormDocente docente={editando === 'nuevo' ? null : editando} onDone={(t, r) => { setEditando(null); if (t) listo(t, r) }} />}
      </Modal>
    </Seccion>
  )
}

function FormDocente({ docente, onDone }: { docente: Teacher | null; onDone: Listo }) {
  const { db, act, esDemo } = useApp()
  const invitar = useInvitar()
  const [form, setForm] = useState({ firstName: docente?.firstName ?? '', lastName: docente?.lastName ?? '', email: docente?.email ?? '', phone: docente?.phone ?? '', specialty: docente?.specialty ?? '' })
  const id = docente?.id ?? ''
  const [elegidas, setElegidas] = useState<Imparte[]>(() => (docente ? db.assignments.filter((a) => a.teacherId === docente.id).map((a) => ({ subjectId: a.subjectId, groupId: a.groupId })) : []))
  const [error, setError] = useState('')
  const set = <K extends keyof typeof form>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const marcada = (x: Imparte) => elegidas.some((e) => clave(e) === clave(x))
  const alternar = (x: Imparte) => setElegidas((l) => (marcada(x) ? l.filter((e) => clave(e) !== clave(x)) : [...l, x]))
  const grupos = gruposOrdenados(db)
  const nombre = `${form.firstName.trim()} ${form.lastName.trim()}`

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const motivo = errorDocente(db, form, docente?.id)
    if (motivo) return setError(motivo)
    const teacherId = docente?.id ?? uid('t')
    const { inserts, removes } = cambiosAsignaciones(db, teacherId, elegidas, () => uid('a'))
    const subjectIds = [...new Set(elegidas.map((x) => x.subjectId))]
    const datos = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), specialty: form.specialty.trim(), subjectIds }
    const detalle = `${nombre} · ${plural(inserts.length + db.assignments.filter((a) => a.teacherId === teacherId).length - removes.length, 'materia en grupo', 'materias en grupos')}`
    try {
      await act(
        async (repo) => {
          if (docente) await repo.update('teachers', docente.id, datos)
          else await repo.insert('teachers', [{ id: teacherId, ...datos, active: true }])
          if (inserts.length) await repo.insert('assignments', inserts)
          for (const a of removes) await repo.remove('assignments', a.id)
        },
        { action: docente ? 'Editó docente del campus' : 'Registró docente del campus', detail: detalle },
      )
    } catch (x) {
      return setError(fallo(x))
    }
    // Con correo recibe su invitación (si ya tiene cuenta, el servidor le agrega el perfil; no duplica).
    const r = docente ? [] : await invitar([{ tipo: 'docente', referencia: teacherId, correo: datos.email.toLowerCase(), nombre }])
    onDone(`${nombre} quedó ${docente ? 'actualizado' : 'registrado'} como docente.`, r)
  }
  const ocupado = docente ? db.assignments.filter((a) => a.teacherId === docente.id).length : 0
  const baja = async () => {
    if (!docente) return
    try {
      await act((repo) => repo.update('teachers', docente.id, { active: !docente.active }), { action: docente.active ? 'Dio de baja docente del campus' : 'Reactivó docente del campus', detail: `${docente.firstName} ${docente.lastName}` })
      onDone(`${docente.firstName} ${docente.lastName} ${docente.active ? 'quedó de baja' : 'volvió a estar activo'}.`)
    } catch (x) {
      setError(fallo(x))
    }
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="grid gap-3 sm:grid-cols-2" noValidate data-form-docente>
      <Field label="Nombre(s)">{(i) => <Input id={i} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="off" />}</Field>
      <Field label="Apellidos">{(i) => <Input id={i} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="off" />}</Field>
      <Field label="Correo" hint="Ahí recibe su invitación para entrar">{(i) => <Input id={i} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="off" />}</Field>
      <Field label="Teléfono (opcional)">{(i) => <Input id={i} type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="off" />}</Field>
      <div className="sm:col-span-2">
        <Field label="Especialidad (opcional)">{(i) => <Input id={i} value={form.specialty} onChange={(e) => set('specialty', e.target.value)} autoComplete="off" />}</Field>
      </div>
      <fieldset className="sm:col-span-2" data-campo-imparte>
        <legend className="mb-1 text-sm font-semibold text-heading">Qué materias da y en qué grupos ({elegidas.length})</legend>
        {db.subjects.length === 0 || grupos.length === 0 ? (
          <p className="text-sm text-muted">Primero crea grupos y materias en sus pestañas.</p>
        ) : (
          <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-line p-2">
            {schoolLevels(db).flatMap((l) => db.subjects.filter((m) => m.level === l)).map((m) => {
              const delNivel = grupos.filter((g) => levelOfGroup(db, g.id) === m.level)
              if (delNivel.length === 0) return null
              return (
                <div key={m.id} data-imparte-materia={m.id}>
                  <p className="px-2 text-sm font-semibold text-heading">{m.name} <span className="text-xs font-normal text-muted">· {LEVEL_LABEL[m.level]}</span></p>
                  <ul className="flex flex-wrap gap-x-4">
                    {delNivel.map((g) => {
                      const x = { subjectId: m.id, groupId: g.id }
                      const otra = ocupadaPor(db, g.id, m.id, id)
                      return (
                        <li key={g.id}>
                          <label className={`flex min-h-11 items-center gap-2 rounded-xl px-2 ${otra ? 'text-muted' : 'cursor-pointer hover:bg-surface-2'}`}>
                            <input type="checkbox" checked={marcada(x)} disabled={!!otra} onChange={() => alternar(x)} className="size-5 shrink-0 accent-[var(--c-primary)]" />
                            <span>{groupLabel(db, g)}{otra ? ` (la da ${teacherName(db, otra.teacherId)})` : ''}</span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </fieldset>
      <div className="sm:col-span-2"><MensajeError texto={error} /></div>
      {docente?.active && ocupado > 0 && <div className="sm:col-span-2"><Notice tone="info">Para darle de baja, primero quita sus materias y grupos ({ocupado}).</Notice></div>}
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        {docente && <Button variant={docente.active ? 'peligro' : 'secundario'} disabled={docente.active && ocupado > 0} onClick={() => void baja()}>{docente.active ? 'Dar de baja' : 'Reactivar'}</Button>}
        {docente && !esDemo && docente.email && (
          <Button variant="secundario" icon="enviar" onClick={() => void invitar([{ tipo: 'docente', referencia: docente.id, correo: docente.email.toLowerCase(), nombre: `${docente.firstName} ${docente.lastName}` }]).then((r) => onDone(`Invitación para ${docente.firstName} ${docente.lastName}.`, r))}>
            Enviar invitación
          </Button>
        )}
        <Button type="submit" icon="check">{docente ? 'Guardar' : 'Registrar docente'}</Button>
      </div>
    </form>
  )
}

// ───────────────────────── Alumnado ─────────────────────────

function SeccionAlumnado({ edita, listo }: PropsSeccion) {
  const { db } = useApp()
  const [editando, setEditando] = useState<Student | 'nuevo' | null>(null)
  const [bajas, setBajas] = useState(false)
  const [grupo, setGrupo] = useState('')
  const lista = useMemo(
    () => db.students.filter((s) => (bajas ? s.status === 'baja' : s.status === 'activo') && (!grupo || s.groupId === grupo)).sort((a, b) => a.lastName.localeCompare(b.lastName)),
    [db, bajas, grupo],
  )
  return (
    <Seccion titulo="Alumnado" alta={edita ? 'Inscribir alumna o alumno' : undefined} onAlta={() => setEditando('nuevo')}>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <Field label="Grupo">
          {(id) => (
            <Select id={id} value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              <option value="">Todos los grupos</option>
              <OpcionesGrupo db={db} />
            </Select>
          )}
        </Field>
        <div className="flex items-end"><Switch checked={bajas} onChange={setBajas} label={`Mostrar bajas (${db.students.filter((s) => s.status === 'baja').length})`} /></div>
      </div>
      {lista.length === 0 ? (
        <EmptyState icon="alumnos" title={bajas ? 'No hay bajas en el alumnado' : 'Aún no hay alumnado'}>{bajas ? 'Cuando des de baja a una alumna o un alumno, aparecerá aquí.' : db.groups.length ? 'Inscribe a tu alumnado en su grupo. Desde primaria recibe su cuenta en el correo de su familia.' : 'Primero crea un grupo en la pestaña Grupos.'}</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {lista.map((s) => {
            const tutores = s.guardianIds.map((g) => db.guardians.find((x) => x.id === g)).filter((g): g is Guardian => !!g)
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3" data-alumno={s.id}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-heading">{studentName(s)} {s.status === 'baja' && <Badge tone="aviso">Baja</Badge>}</p>
                  <p className="text-sm text-muted">{groupLabel(db, s.groupId)} · {tutores.length ? tutores.map((g) => `${g.firstName} ${g.lastName}`).join(', ') : 'Sin familia vinculada'}</p>
                </div>
                {edita && <Button variant="secundario" onClick={() => setEditando(s)} aria-label={`Editar a ${studentName(s)}`}>Editar</Button>}
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={editando !== null} onClose={() => setEditando(null)} title={editando === 'nuevo' ? 'Inscribir alumna o alumno' : 'Editar alumna o alumno'}>
        {editando !== null && <FormAlumno alumno={editando === 'nuevo' ? null : editando} onDone={(t, r) => { setEditando(null); if (t) listo(t, r) }} />}
      </Modal>
    </Seccion>
  )
}

function FormAlumno({ alumno, onDone }: { alumno: Student | null; onDone: Listo }) {
  const { db, act, esDemo } = useApp()
  const invitar = useInvitar()
  const [form, setForm] = useState({ firstName: alumno?.firstName ?? '', lastName: alumno?.lastName ?? '', groupId: alumno?.groupId ?? '', guardianId: '', activo: alumno ? alumno.status === 'activo' : true })
  const [error, setError] = useState('')
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const tutores = alumno ? alumno.guardianIds.map((g) => db.guardians.find((x) => x.id === g)).filter((g): g is Guardian => !!g) : []
  const preescolar = form.groupId ? isPreschool(levelOfGroup(db, form.groupId)) : false

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const motivo = errorAlumno(db, form)
    if (motivo) return setError(motivo)
    const datos = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), groupId: form.groupId }
    const nuevoTutor = form.guardianId && !alumno?.guardianIds.includes(form.guardianId) ? form.guardianId : ''
    let s: Student
    try {
      if (alumno) {
        s = { ...alumno, ...datos, status: form.activo ? 'activo' : 'baja', guardianIds: nuevoTutor ? [...alumno.guardianIds, nuevoTutor] : alumno.guardianIds }
        await act((repo) => repo.update('students', alumno.id, { ...datos, status: s.status, guardianIds: s.guardianIds }), { action: 'Editó alumna o alumno del campus', detail: `${studentName(s)} en ${groupLabel(db, s.groupId)}` })
      } else {
        s = {
          id: uid('al'),
          ...datos,
          birthDate: '',
          curp: 'PENDIENTE',
          guardianIds: nuevoTutor ? [nuevoTutor] : [],
          enrollmentId: `${esDemo ? 'DEMO' : 'MAT'}-${String(db.students.length + 1).padStart(4, '0')}`,
          status: 'activo',
          createdAt: nowISO(),
          qrCode: newQrCode(db.students.map((x) => x.qrCode)),
        }
        const nuevo = s
        await act((repo) => repo.insert('students', [nuevo]), { action: 'Inscribió a estudiante en el campus', detail: `${studentName(nuevo)} en ${groupLabel(db, nuevo.groupId)}` })
      }
    } catch (x) {
      return setError(fallo(x))
    }
    // Igual que Alumnado: desde primaria, invitación al correo de su familia (al darle de alta o al vincularla).
    const r = !alumno || nuevoTutor ? await invitar(invitacionAlumno(db, s)) : []
    onDone(`${studentName(s)} quedó ${alumno ? 'actualizado' : 'inscrito'} en ${groupLabel(db, s.groupId)}.${!alumno && !nuevoTutor ? ' Vincula a su familia en la pestaña Familias para que reciba su invitación.' : ''}`, r)
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="grid gap-3 sm:grid-cols-2" noValidate data-form-alumno>
      <Field label="Nombre(s)">{(i) => <Input id={i} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="off" />}</Field>
      <Field label="Apellidos">{(i) => <Input id={i} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="off" />}</Field>
      <div className="sm:col-span-2">
        <Field label="Grupo">
          {(i) => (
            <Select id={i} value={form.groupId} onChange={(e) => set('groupId', e.target.value)}>
              <option value="">Elige un grupo</option>
              <OpcionesGrupo db={db} />
            </Select>
          )}
        </Field>
        {db.groups.length === 0 && <p className="mt-2 text-sm text-warning" role="status">Tu escuela todavía no tiene grupos. Créalos en la pestaña Grupos.</p>}
      </div>
      <div className="sm:col-span-2">
        <Field label={alumno ? 'Agregar familia (opcional)' : 'Familia (opcional)'} hint={preescolar ? 'En preescolar no hay cuenta de estudiante: la familia ve el campus.' : 'Desde primaria, su invitación llega al correo de su familia.'}>
          {(i) => (
            <Select id={i} value={form.guardianId} onChange={(e) => set('guardianId', e.target.value)}>
              <option value="">{db.guardians.length ? 'Sin elegir (la vinculas después en Familias)' : 'Aún no hay familias: regístrala en Familias'}</option>
              {db.guardians.filter((g) => !alumno?.guardianIds.includes(g.id)).map((g) => <option key={g.id} value={g.id}>{g.firstName} {g.lastName}{g.email ? ` · ${g.email}` : ''}</option>)}
            </Select>
          )}
        </Field>
        {tutores.length > 0 && <p className="mt-1 text-sm text-muted">Familia: {tutores.map((g) => `${g.firstName} ${g.lastName}`).join(', ')}</p>}
      </div>
      {alumno && <div className="sm:col-span-2"><Switch checked={form.activo} onChange={(v) => set('activo', v)} label="Activo en el campus" /></div>}
      <div className="sm:col-span-2"><MensajeError texto={error} /></div>
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        {alumno && !esDemo && !preescolar && tutores.some((g) => g.email) && (
          <Button variant="secundario" icon="enviar" onClick={() => void invitar(invitacionAlumno(db, alumno)).then((r) => onDone(`Invitación para ${studentName(alumno)}.`, r))}>Enviar invitación</Button>
        )}
        <Button type="submit" icon="check">{alumno ? 'Guardar' : 'Inscribir alumna o alumno'}</Button>
      </div>
    </form>
  )
}

// ───────────────────────── Familias ─────────────────────────

function SeccionFamilias({ edita, listo }: PropsSeccion) {
  const { db } = useApp()
  const [editando, setEditando] = useState<Guardian | 'nuevo' | null>(null)
  const lista = [...db.guardians].sort((a, b) => a.lastName.localeCompare(b.lastName))
  return (
    <Seccion titulo="Familias" alta={edita ? 'Dar de alta familia' : undefined} onAlta={() => setEditando('nuevo')}>
      <p className="mb-2 text-sm text-muted">Madres, padres, tutoras y tutores. En el campus solo consultan los cursos, tareas y calificaciones de sus hijas e hijos.</p>
      {lista.length === 0 ? (
        <EmptyState icon="hijo" title="Aún no hay familias">{db.students.length ? 'Da de alta a la madre, padre, tutora o tutor y vincúlalo con sus hijas e hijos.' : 'Primero inscribe al alumnado en la pestaña Alumnado.'}</EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {lista.map((g) => {
            const hijos = db.students.filter((s) => s.guardianIds.includes(g.id))
            return (
              <li key={g.id} className="flex flex-wrap items-center gap-3 py-3" data-familia={g.id}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-heading">{g.firstName} {g.lastName} <span className="font-normal text-muted">· {g.relation}</span></p>
                  <p className="text-sm break-all text-muted">{g.phone}{g.email ? ` · ${g.email}` : ''}</p>
                  <p className="mt-1 flex flex-wrap gap-1">{hijos.length ? hijos.map((k) => <Badge key={k.id} tone="info">{k.firstName} · {groupLabel(db, k.groupId)}</Badge>) : <Badge tone="aviso">Sin hijas ni hijos vinculados</Badge>}</p>
                </div>
                {edita && <Button variant="secundario" onClick={() => setEditando(g)} aria-label={`Editar a ${g.firstName} ${g.lastName}`}>Editar</Button>}
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={editando !== null} onClose={() => setEditando(null)} title={editando === 'nuevo' ? 'Dar de alta familia' : 'Editar familia'}>
        {editando !== null && <FormFamilia familia={editando === 'nuevo' ? null : editando} onDone={(t, r) => { setEditando(null); if (t) listo(t, r) }} />}
      </Modal>
    </Seccion>
  )
}

function FormFamilia({ familia, onDone }: { familia: Guardian | null; onDone: Listo }) {
  const { db, act, esDemo } = useApp()
  const invitar = useInvitar()
  const [form, setForm] = useState({ firstName: familia?.firstName ?? '', lastName: familia?.lastName ?? '', relation: familia?.relation ?? ('Madre' as Guardian['relation']), phone: familia?.phone ?? '', email: familia?.email ?? '', consent: !!familia?.consentAt })
  const antes = familia ? db.students.filter((s) => s.guardianIds.includes(familia.id)).map((s) => s.id) : []
  const [hijos, setHijos] = useState<string[]>(antes)
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const termino = q.trim().toLowerCase()
  // Con poco alumnado se muestra todo; con más, se busca por nombre (como en Familias).
  const activos = db.students.filter((s) => s.status === 'activo')
  const opciones = activos
    .filter((s) => hijos.includes(s.id) || activos.length <= 12 || (termino.length >= 2 && studentName(s).toLowerCase().includes(termino)))
    .sort((a, b) => Number(hijos.includes(b.id)) - Number(hijos.includes(a.id)) || a.lastName.localeCompare(b.lastName))
    .slice(0, 24)
  const alternar = (id: string) => setHijos((k) => (k.includes(id) ? k.filter((x) => x !== id) : [...k, id]))

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const motivo = errorFamilia(db, form, hijos, antes, familia?.id)
    if (motivo) return setError(motivo)
    const id = familia?.id ?? uid('tu')
    const datos = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), relation: form.relation, phone: form.phone.trim(), email: form.email.trim(), consentAt: familia?.consentAt ?? nowISO() }
    const nuevos = hijos.filter((x) => !antes.includes(x))
    const quitados = antes.filter((x) => !hijos.includes(x))
    try {
      await act(
        async (repo) => {
          if (familia) await repo.update('guardians', id, datos)
          else await repo.insert('guardians', [{ id, ...datos, rfc: 'XAXX010101000', taxName: 'PUBLICO EN GENERAL', taxZip: db.meta.cfdiConfig?.codigoPostal ?? '', taxRegime: '616' }])
          for (const sid of nuevos) {
            const s = db.students.find((x) => x.id === sid)
            if (s) await repo.update('students', sid, { guardianIds: [...s.guardianIds, id] })
          }
          for (const sid of quitados) {
            const s = db.students.find((x) => x.id === sid)
            if (s) await repo.update('students', sid, { guardianIds: s.guardianIds.filter((g) => g !== id) })
          }
        },
        { action: familia ? 'Actualizó familia del campus' : 'Dio de alta familia del campus', detail: `${datos.firstName} ${datos.lastName} · ${plural(hijos.length, 'hija o hijo', 'hijas e hijos')}` },
      )
    } catch (x) {
      return setError(fallo(x))
    }
    // Familia nueva: su invitación y, desde primaria, la de cada hija o hijo al mismo correo (una sola invitación).
    // Familia existente: solo las hijas e hijos que se acaban de vincular.
    const todas = invitacionesFamilia(db, { id, ...datos }, familia ? nuevos : hijos)
    const r = await invitar(familia ? todas.filter((p) => p.tipo === 'alumno') : todas)
    onDone(`${datos.firstName} ${datos.lastName} quedó ${familia ? 'actualizada' : 'registrada'} con ${plural(hijos.length, 'hija o hijo', 'hijas e hijos')}.`, r)
  }

  return (
    <form onSubmit={(e) => void guardar(e)} className="space-y-4" noValidate data-form-familia>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre(s)">{(i) => <Input id={i} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="off" />}</Field>
        <Field label="Apellidos">{(i) => <Input id={i} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="off" />}</Field>
        <Field label="Parentesco">{(i) => <Select id={i} value={form.relation} onChange={(e) => set('relation', e.target.value as Guardian['relation'])}>{RELACIONES.map((r) => <option key={r}>{r}</option>)}</Select>}</Field>
        <Field label="Teléfono celular">{(i) => <Input id={i} type="tel" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="off" />}</Field>
        <div className="sm:col-span-2">
          <Field label="Correo" hint="Ahí recibe la invitación para entrar al campus">{(i) => <Input id={i} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="off" />}</Field>
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-heading">Hijas e hijos ({hijos.length})</legend>
        {activos.length > 12 && <Field label="Buscar alumna o alumno">{(i) => <Input id={i} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribe al menos 2 letras" />}</Field>}
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
          {opciones.map((s) => (
            <li key={s.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-surface-2">
                <input type="checkbox" checked={hijos.includes(s.id)} onChange={() => alternar(s.id)} className="size-5 accent-[var(--c-primary)]" />
                <span className="min-w-0"><span className="font-semibold text-heading">{studentName(s)}</span> <span className="text-sm text-muted">· {groupLabel(db, s.groupId)}</span></span>
              </label>
            </li>
          ))}
          {opciones.length === 0 && <li className="px-2 text-sm text-muted">{activos.length ? 'Busca al alumnado por nombre para vincularlo.' : 'Primero inscribe al alumnado en la pestaña Alumnado.'}</li>}
        </ul>
      </fieldset>
      <label className="flex items-start gap-3 rounded-xl bg-surface-2 p-3 text-sm">
        <input type="checkbox" checked={form.consent} disabled={!!familia?.consentAt} onChange={(e) => set('consent', e.target.checked)} className="mt-0.5 size-5 accent-[var(--c-primary)]" />
        <span>La madre, padre, tutora o tutor leyó el <Link to="/privacidad" className="font-semibold text-link underline" target="_blank">aviso de privacidad</Link> y da su consentimiento.</span>
      </label>
      <MensajeError texto={error} />
      <div className="flex flex-wrap justify-end gap-2">
        {familia && !esDemo && familia.email && (
          <Button variant="secundario" icon="enviar" onClick={() => void invitar(invitacionesFamilia(db, familia, antes)).then((r) => onDone(`Invitación para ${familia.firstName} ${familia.lastName}.`, r))}>Enviar invitación</Button>
        )}
        <Button type="submit" icon="check">{familia ? 'Guardar cambios' : 'Dar de alta'}</Button>
      </div>
    </form>
  )
}
