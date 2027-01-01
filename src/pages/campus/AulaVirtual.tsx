// Mensaje 47 — Campus virtual, Fase 1: el aula virtual de la escuela (cursos, materiales, tareas y calificaciones).
// Ocupa la pestaña Campus (`#/modulo/campus`) que prepara el Mensaje 48, sin cambiar la pestaña ni las rutas.
// Acceso cerrado: solo con la cuenta de EDUGRID de la escuela; en la demo pública no hay campus.
import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Cabeza, ConEsquina, FueraDePila } from '../../components/Cabeza'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { useColorGrupo } from '../../lib/coloresGrupo'
import { rubroDe } from '../../layout/headerArt'
import { Badge, Button, Card, EmptyState, Field, FilePickButton, Input, LinkButton, Notice, PageHeader, Select, Tabs, Textarea, type Tone, TituloCompleto } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { SubjectTag } from '../../components/Subject'
import { DateInput } from '../../components/DateInput'
import { TareaConEntrega } from '../../components/EntregaTarea'
import { TituloEnlace } from '../../components/FilaEnlace'
import { hubFor } from '../../layout/nav'
import { useIdioma } from '../../lib/idioma'
import { rutaTarea } from '../../lib/destinos'
import { useEstadoPantalla } from '../../lib/regreso'
import { EstadoTareaCampus } from './EstadoTareaCampus'
import { FormatosEntrega } from '../academy/HomeworkPage'
import type { Course, CourseMaterial, CourseMaterialKind, Database, FormatoEntrega, Homework, Session, Student } from '../../data/types'
import {
  ACEPTAR_MATERIAL,
  alumnosDeLaSesion,
  cursosVisibles,
  docenteDelCurso,
  enlaceSeguro,
  estadoCampus,
  materialesDe,
  MAX_NOMBRE_CURSO,
  MAX_TEXTO_MATERIAL,
  MAX_TITULO_MATERIAL,
  proveedorVideo,
  revisarMaterial,
  rutaCurso,
  tareasDelCurso,
} from '../../lib/campus'
import { useCampus } from '../../lib/campusCliente'
import { entregasDe, FORMATOS, NOMBRE_FORMATO } from '../../lib/entregas'
import { formatoTamano } from '../../lib/entregasCliente'
import { formatDate, nowISO, plural, todayISO, uid } from '../../lib/format'
import { formatScore, groupLabel, levelOfGroup, studentName, subjectName, teacherName } from '../../lib/scope'
import { useApp, useStore } from '../../state/context'
import { BannerIA } from '../../components/BannerIA'
import { perezosa } from '../../lib/perezosa'
import { useIA } from '../../state/useIA'
import { AvisoCampusSoloLectura } from '../../components/BannerCampusPrueba'
import { useCampusSoloLectura } from '../../state/useCampusSoloLectura'
import { RUTA_USUARIOS_CAMPUS } from '../../lib/productos'
import { puedeAbrir } from '../../lib/roles'
import { useDatosAlDia } from '../../state/useAlDia'

/** Mensaje 99: el panel de borradores con IA se descarga solo si la escuela la tiene encendida. */
const PanelIA = perezosa(() => import('./PanelIA'), 'PanelIA')

const SUBTITULO: Record<Session['role'], string> = {
  admin: 'Cursos en línea con materiales, tareas y calificaciones.',
  docente: 'Comparte materiales, deja tareas y califícalas.',
  familia: 'Los cursos de tus hijas e hijos. Solo consulta.',
  alumno: 'Abre los materiales de tus cursos y entrega tus tareas.',
}

/** ¿Puede esta sesión crear o cambiar el curso? La dirección (con «Tareas» si tiene rol) o su docente. */
const editaCurso = (db: Database, session: Session, c: Pick<Course, 'teacherId' | 'groupId' | 'subjectId'>) =>
  (session.role === 'admin' && (!session.permisos || session.permisos.tareas === 'total')) || (session.role === 'docente' && docenteDelCurso(db, c, session.personId))

/** Mensaje 52: con solo el campus, la dirección da de alta a su gente en «Usuarios del campus». */
const usuariosCampus = (session: Session) => session.role === 'admin' && session.producto === 'campus' && puedeAbrir(session.permisos, RUTA_USUARIOS_CAMPUS)

/** Mensaje 53: aviso del aula de muestra en la demo (de consulta: la demo no guarda nada del campus). */
function AvisoCampusDemo() {
  const { esDemo } = useStore()
  if (!esDemo) return null
  return (
    <div className="mb-4" data-aviso-campus-demo>
      <Notice tone="info" icon="ojo">
        Campus de muestra: recorre los cursos, materiales, tareas y calificaciones de ejemplo. En la demo el campus es de consulta; crear cursos, entregar y calificar se hace con la cuenta de tu escuela.
      </Notice>
    </div>
  )
}

/** Pantalla para quien entra sin la cuenta de su escuela (demo pública): el campus no está abierto. */
function CampusCerrado() {
  const { session, esDemo } = useStore()
  const { t } = useIdioma()
  // Mensaje 89: en la demo, el campus se activa en «Más»/«Configuración».
  const opciones = esDemo && session ? hubFor(session, t.panel) : null
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center" data-campus-cerrado>
      <span className="rounded-full bg-surface-2 p-4 text-muted"><Icon name="candado" size={28} /></span>
      <h1 className="text-xl font-bold text-heading">El campus virtual es solo para tu escuela</h1>
      <p className="text-muted">Para ver cursos, materiales y tareas entra con la cuenta que te dio tu escuela.{opciones && ` En la demo puedes ver un campus de muestra: activa «${t.panel.campusDemo.nombre}» en «${opciones.label}».`}</p>
      {opciones ? <LinkButton to={opciones.to} variant="secundario">Ir a «{opciones.label}»</LinkButton> : <LinkButton to="/" variant="secundario">Ir a mi inicio</LinkButton>}
    </div>
  )
}

/** Pestaña Campus: lista de cursos según el perfil, y alta de cursos para docentes y dirección. */
export function AulaVirtual() {
  const { cuenta, campusDemo } = useStore()
  // Mensaje 53: en la demo pública el aula solo se abre con el interruptor «Campus virtual» prendido.
  if (!cuenta && !campusDemo) return <CampusCerrado />
  return <ListaCursos />
}

function ListaCursos() {
  const { db, session, esDemo } = useApp()
  useDatosAlDia(20_000)
  const cursos = cursosVisibles(db, session)
  const hijos = session.role === 'familia' ? alumnosDeLaSesion(db, session) : []
  const [hijoId, setHijoId] = useEstadoPantalla('hijo', hijos[0]?.id ?? '')
  const hijo = hijos.find((h) => h.id === hijoId) ?? hijos[0]
  const alumno = session.role === 'alumno' ? alumnosDeLaSesion(db, session)[0] : session.role === 'familia' ? hijo : undefined
  const lista = alumno ? cursos.filter((c) => c.groupId === alumno.groupId) : cursos
  // Mensaje 54: con la prueba del campus vencida, nadie crea cursos (solo lectura).
  const soloLectura = useCampusSoloLectura()
  const puedeCrear = !esDemo && !soloLectura && (session.role === 'docente' || (session.role === 'admin' && (!session.permisos || session.permisos.tareas === 'total')))
  return (
    <div data-campus data-aula-virtual>
      <PageHeader
        title="Campus virtual"
        subtitle={SUBTITULO[session.role]}
        actions={usuariosCampus(session) ? <LinkButton to={RUTA_USUARIOS_CAMPUS} variant="secundario" icon="alumnos">Usuarios del campus</LinkButton> : undefined}
      />
      <AvisoCampusDemo />
      <BannerIA />
      <div className="grid gap-4 medio:grid-cols-3">
        <div className={`grid h-fit gap-4 ${puedeCrear ? 'medio:col-span-2' : 'medio:col-span-3'}`}>
          {hijos.length > 1 && (
            <Tabs label="Hija o hijo" value={hijo?.id ?? ''} onChange={setHijoId} options={hijos.map((h) => ({ value: h.id, label: h.firstName }))} />
          )}
          {lista.length === 0 ? (
            <EmptyState icon="campus" title={session.role === 'docente' || session.role === 'admin' ? 'Aún no hay cursos' : 'Todavía no hay cursos'}>
              {session.role === 'docente'
                ? 'Crea un curso para cada materia y grupo que impartes. Ahí compartes materiales y dejas tareas.'
                : session.role === 'admin'
                  ? usuariosCampus(session)
                    ? 'Da de alta grupos, materias, docentes, alumnado y familias en Usuarios del campus; después cada docente crea los cursos de sus materias. También puedes crearlos tú.'
                    : 'Cada docente crea los cursos de sus materias. También puedes crearlos tú.'
                  : 'Cuando tu maestra o maestro abra el curso de una materia, aparecerá aquí.'}
            </EmptyState>
          ) : (
            <Pila nombre="cursos" titulo="Cursos">
            <Grupo as="ul" className="grid gap-3 sm:grid-cols-2" datos={{ 'data-lista-cursos': '' }}>
              {lista.map((c) => (
                <Pieza key={c.id} id={c.id} titulo={c.name} icono="campus" color={rubroDe('/modulo/campus')}>
                  <TarjetaCurso db={db} curso={c} alumno={alumno} />
                </Pieza>
              ))}
            </Grupo>
            </Pila>
          )}
        </div>
        {puedeCrear && <NuevoCurso />}
      </div>
    </div>
  )
}

function TarjetaCurso({ db, curso, alumno }: { db: Database; curso: Course; alumno?: Student }) {
  const color = useColorGrupo(curso.id) ?? ''
  const hoy = todayISO()
  const materiales = materialesDe(db, curso.id).length
  const tareas = tareasDelCurso(db, curso.id)
  const pendientes = alumno ? tareas.filter((t) => estadoCampus(db, t, alumno.id, hoy).estado === 'pendiente').length : 0
  const destino = alumno ? `${rutaCurso(curso.id)}?alumno=${encodeURIComponent(alumno.id)}` : rutaCurso(curso.id)
  return (
    <Link to={destino} className={`${color} solido sombra-tarjeta tarjeta-viva block h-full rounded-[1.75rem] p-4 no-underline`} data-curso={curso.id}>
      <Cabeza />
      <FueraDePila>
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold text-heading">{curso.name}</p>
          <Icon name="derecha" size={18} />
        </div>
      </FueraDePila>
      <p className="mt-1 text-sm text-muted"><SubjectTag db={db} id={curso.subjectId} /> · {groupLabel(db, curso.groupId)}</p>
      <p className="text-sm text-muted">{teacherName(db, curso.teacherId)}</p>
      <p className="mt-2 flex flex-wrap gap-2">
        <Badge tone="neutro">{plural(materiales, 'material', 'materiales')}</Badge>
        <Badge tone="neutro">{plural(tareas.length, 'tarea', 'tareas')}</Badge>
        {alumno && pendientes > 0 && <Badge tone="aviso">{plural(pendientes, 'pendiente', 'pendientes')}</Badge>}
      </p>
      <ConEsquina>
        <Icon name="derecha" size={18} className="mt-auto" />
      </ConEsquina>
    </Link>
  )
}

/** Alta de curso: una materia y un grupo que imparte la persona docente (la dirección elige cualquiera). */
function NuevoCurso() {
  const { db, session, act } = useApp()
  const opciones = db.assignments.filter((a) => (session.role === 'admin' ? true : a.teacherId === session.personId) && db.groups.some((g) => g.id === a.groupId))
  const [asignacion, setAsignacion] = useState(opciones[0]?.id ?? '')
  const [nombre, setNombre] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null)
  const a = opciones.find((x) => x.id === asignacion)
  const sugerido = a ? `${subjectName(db, a.subjectId)} · ${groupLabel(db, a.groupId)}` : ''
  const existente = a ? (db.courses ?? []).find((c) => c.groupId === a.groupId && c.subjectId === a.subjectId) : undefined
  const crear = async (e: FormEvent) => {
    e.preventDefault()
    if (!a) return setMsg({ tone: 'peligro', text: 'Elige la materia y el grupo del curso.' })
    if (existente) return setMsg({ tone: 'aviso', text: `Esta materia y este grupo ya tienen su curso: «${existente.name}».` })
    const grupo = db.groups.find((g) => g.id === a.groupId)!
    const curso: Course = {
      id: uid('cur'),
      name: (nombre.trim() || sugerido).slice(0, MAX_NOMBRE_CURSO),
      groupId: a.groupId,
      subjectId: a.subjectId,
      teacherId: session.role === 'docente' ? session.personId : a.teacherId,
      cycleId: grupo.cycleId,
      ...(descripcion.trim() ? { description: descripcion.trim().slice(0, 1000) } : {}),
      createdAt: nowISO(),
    }
    try {
      await act((repo) => repo.insert('courses', [curso]), { action: 'Creó un curso del campus', detail: `${curso.name}` })
      setNombre('')
      setDescripcion('')
      setMsg({ tone: 'exito', text: `Curso «${curso.name}» creado.` })
    } catch (x) {
      setMsg({ tone: 'peligro', text: x instanceof Error ? x.message : 'No se pudo crear el curso.' })
    }
  }
  return (
    <Card title="Nuevo curso" className="h-fit">
      {opciones.length === 0 ? (
        <p className="text-sm text-muted">{session.role === 'admin' ? (usuariosCampus(session) ? <>Primero registra docentes con sus materias y grupos en <Link to={RUTA_USUARIOS_CAMPUS} className="font-semibold text-link underline">Usuarios del campus</Link>.</> : 'Primero asigna materias y docentes a los grupos en Ciclos y grupos.') : 'Cuando la dirección te asigne una materia en un grupo, podrás abrir su curso.'}</p>
      ) : (
        <form className="space-y-3" onSubmit={(e) => void crear(e)} noValidate data-nuevo-curso>
          <Field label="Materia y grupo">
            {(id) => (
              <Select id={id} value={asignacion} onChange={(e) => { setAsignacion(e.target.value); setMsg(null) }}>
                {opciones.map((o) => (
                  <option key={o.id} value={o.id}>{subjectName(db, o.subjectId)} · {groupLabel(db, o.groupId)}{session.role === 'admin' ? ` · ${teacherName(db, o.teacherId)}` : ''}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Nombre del curso" hint={sugerido ? `Si lo dejas vacío: ${sugerido}` : undefined}>
            {(id) => <Input id={id} maxLength={MAX_NOMBRE_CURSO} value={nombre} onChange={(e) => setNombre(e.target.value)} />}
          </Field>
          <Field label="Descripción (opcional)">{(id) => <Textarea id={id} rows={2} maxLength={1000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />}</Field>
          {msg && <Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice>}
          <Button type="submit" icon="mas" className="w-full">Crear curso</Button>
        </form>
      )}
    </Card>
  )
}

// ───────────── Página del curso ─────────────

export function CursoPage() {
  const { cuenta, campusDemo } = useStore()
  if (!cuenta && !campusDemo) return <CampusCerrado />
  return <DetalleCurso />
}

function DetalleCurso() {
  const { db, session, esDemo } = useApp()
  const soloLectura = useCampusSoloLectura()
  const { cursoId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  useDatosAlDia()
  const curso = cursosVisibles(db, session).find((c) => c.id === cursoId)
  if (!curso)
    return (
      <EmptyState icon="campus" title="No encontramos este curso" action={<LinkButton to="/modulo/campus" variant="secundario">Ver mis cursos</LinkButton>}>
        Puede que ya no exista o que no sea de tus materias.
      </EmptyState>
    )
  // Mensaje 53: en la demo, quien da el curso lo ve como docente, pero sin agregar ni quitar nada.
  const docente = editaCurso(db, session, curso)
  // Mensaje 54: con la prueba del campus vencida, se consulta pero no se agrega ni se quita nada.
  const editor = docente && !esDemo && !soloLectura
  const enCurso = alumnosDeLaSesion(db, session).filter((s) => s.groupId === curso.groupId)
  const alumno = enCurso.find((s) => s.id === params.get('alumno')) ?? enCurso[0]
  const materiales = materialesDe(db, curso.id)
  const tareas = tareasDelCurso(db, curso.id)
  return (
    <div data-campus data-curso-detalle={curso.id}>
      <PageHeader
        title={curso.name}
        subtitle={`${groupLabel(db, curso.groupId)} · ${teacherName(db, curso.teacherId)}`}
      />
      <AvisoCampusDemo />
      <AvisoCampusSoloLectura />
      {!curso.name.includes(subjectName(db, curso.subjectId)) && <p className="mb-2 text-sm font-semibold text-muted">Materia: {subjectName(db, curso.subjectId)}</p>}
      <TituloCompleto>{curso.name}</TituloCompleto>
      {curso.description && <p className="mb-4 whitespace-pre-wrap text-ink">{curso.description}</p>}
      {session.role === 'familia' && (
        <div className="mb-4 grid gap-3">
          {enCurso.length > 1 && (
            <Tabs label="Hija o hijo" value={alumno?.id ?? ''} onChange={(v) => setParams({ alumno: v }, { replace: true })} options={enCurso.map((h) => ({ value: h.id, label: h.firstName }))} />
          )}
          <Notice tone="info" icon="ojo">Vista de consulta para la familia{alumno ? ` de ${studentName(alumno)}` : ''}: las tareas las entrega la alumna o el alumno con su cuenta.</Notice>
        </div>
      )}
      <div className={`grid gap-4 ${editor ? 'medio:grid-cols-3' : ''}`}>
        <div className={`grid h-fit gap-4 ${editor ? 'medio:col-span-2' : ''}`}>
          <Card title={`Materiales (${materiales.length})`}>
            {materiales.length === 0 ? (
              <p className="text-sm text-muted">{editor ? 'Agrega el primer material: un enlace de video, un PDF o una imagen, o un texto.' : 'Tu maestra o maestro todavía no comparte materiales.'}</p>
            ) : (
              <ol className="divide-y divide-line" data-materiales>
                {materiales.map((m) => (
                  <li key={m.id} className="py-3"><Material m={m} editor={editor} /></li>
                ))}
              </ol>
            )}
          </Card>
          <Card title={`Tareas (${tareas.length})`}>
            {tareas.length === 0 ? (
              <p className="text-sm text-muted">{editor ? 'Deja la primera tarea del curso con su fecha de entrega.' : 'Todavía no hay tareas en este curso.'}</p>
            ) : (
              <ol className="divide-y divide-line" data-tareas-curso>
                {tareas.map((t) => (
                  <li key={t.id} className="py-3">
                    {docente ? <TareaDocente tarea={t} /> : session.role === 'admin' ? <TareaConsulta tarea={t} /> : session.role === 'alumno' && alumno ? <TareaAlumno tarea={t} alumno={alumno} /> : alumno ? <TareaFamilia tarea={t} alumno={alumno} /> : null}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
        {editor && (
          <div className="grid h-fit gap-4">
            <NuevoMaterial curso={curso} />
            <NuevaTarea curso={curso} />
          </div>
        )}
      </div>
      {docente && session.role === 'docente' && !soloLectura && <IAdelCurso curso={curso} />}
    </div>
  )
}

/** Sin llave en el servidor o con la IA apagada no se dibuja nada. */
function IAdelCurso({ curso }: { curso: Course }) {
  const { estado } = useIA()
  if (!estado.disponible || !estado.activa) return null
  return (
    <Suspense fallback={null}>
      <PanelIA key={curso.id} curso={curso} />
    </Suspense>
  )
}

function Material({ m, editor }: { m: CourseMaterial; editor: boolean }) {
  const { act } = useApp()
  const { borrarMaterialArchivo } = useCampus()
  const [error, setError] = useState('')
  const proveedor = m.kind === 'video' && m.url ? proveedorVideo(m.url) : null
  const borrar = async () => {
    setError('')
    try {
      if (m.file) await borrarMaterialArchivo(m)
      else await act((repo) => repo.remove('courseMaterials', m.id), { action: 'Quitó un material del campus', detail: m.title })
    } catch (x) {
      setError(x instanceof Error ? x.message : 'No se pudo quitar el material.')
    }
  }
  return (
    <div data-material={m.id} data-tipo-material={m.kind}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-heading">
          <Icon name={m.kind === 'video' ? 'video' : m.kind === 'archivo' ? 'archivo' : 'texto'} size={18} />
          {m.title}
        </p>
        {editor && <Button variant="fantasma" icon="borrar" onClick={() => void borrar()}>Quitar</Button>}
      </div>
      {m.kind === 'video' && m.url && (
        <a href={m.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-2 font-semibold text-link underline" data-abrir-video>
          <Icon name="reproducir" size={18} /> Abrir video{proveedor ? ` en ${proveedor}` : ''}
        </a>
      )}
      {m.kind === 'texto' && (
        <>
          {m.text && <p className="mt-1 whitespace-pre-wrap text-sm">{m.text}</p>}
          {m.url && enlaceSeguro(m.url) && (
            <a href={m.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold break-all text-link underline">
              {m.url}
            </a>
          )}
        </>
      )}
      {m.kind === 'archivo' && m.file && <ArchivoMaterial m={m} />}
      {error && <p className="mt-1 text-sm text-danger" role="alert">{error}</p>}
    </div>
  )
}

function ArchivoMaterial({ m }: { m: CourseMaterial }) {
  const { abrirMaterial } = useCampus()
  const [url, setUrl] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
  const f = m.file!
  if (!url)
    return (
      <div className="mt-1">
        <Button variant="secundario" icon="ojo" disabled={cargando} data-ver-material onClick={() => {
          setCargando(true)
          setError('')
          abrirMaterial(m).then((b) => setUrl(URL.createObjectURL(b))).catch((x: unknown) => setError(x instanceof Error ? x.message : 'No se pudo abrir el archivo.')).finally(() => setCargando(false))
        }}>
          {cargando ? 'Abriendo…' : `Ver ${f.mimeType === 'application/pdf' ? 'PDF' : 'imagen'} (${formatoTamano(f.size)})`}
        </Button>
        {error && <p className="mt-1 text-sm text-danger" role="alert">{error}</p>}
      </div>
    )
  return (
    <div className="mt-2 space-y-2" data-vista-material>
      {f.mimeType.startsWith('image/') && <img src={url} alt={m.title} className="max-h-96 rounded-xl border border-line object-contain" />}
      <div className="flex flex-wrap gap-3">
        {f.mimeType === 'application/pdf' && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-link underline">
            <Icon name="ojo" size={18} /> Abrir PDF
          </a>
        )}
        <a href={url} download={f.name} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-link underline">
          <Icon name="descargar" size={18} /> Descargar {f.name}
        </a>
      </div>
    </div>
  )
}

const TIPOS_MATERIAL: { value: CourseMaterialKind; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'archivo', label: 'PDF o imagen' },
  { value: 'texto', label: 'Texto' },
]

function NuevoMaterial({ curso }: { curso: Course }) {
  const { act, session } = useApp()
  const { subirMaterial } = useCampus()
  const [tipo, setTipo] = useState<CourseMaterialKind>('video')
  const [titulo, setTitulo] = useState('')
  const [url, setUrl] = useState('')
  const [texto, setTexto] = useState('')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [progreso, setProgreso] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null)
  const limpiar = () => {
    setTitulo('')
    setUrl('')
    setTexto('')
    setArchivo(null)
  }
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      if (tipo === 'archivo') {
        if (!titulo.trim()) return setMsg({ tone: 'peligro', text: 'Escribe el título del material.' })
        if (!archivo) return setMsg({ tone: 'peligro', text: 'Elige el PDF o la imagen.' })
        setProgreso(0)
        await subirMaterial(curso, titulo.trim(), archivo, setProgreso)
      } else {
        const m: CourseMaterial = {
          id: uid('mat'),
          courseId: curso.id,
          title: titulo.trim().slice(0, MAX_TITULO_MATERIAL),
          kind: tipo,
          ...(url.trim() ? { url: enlaceSeguro(url) ?? url.trim() } : {}),
          ...(tipo === 'texto' && texto.trim() ? { text: texto.trim() } : {}),
          createdAt: nowISO(),
          createdBy: session.personId,
        }
        const motivo = revisarMaterial(m)
        if (motivo) return setMsg({ tone: 'peligro', text: motivo })
        await act((repo) => repo.insert('courseMaterials', [m]), { action: 'Agregó un material al campus', detail: `${m.title} · ${curso.name}` })
      }
      limpiar()
      setMsg({ tone: 'exito', text: 'Material agregado al curso.' })
    } catch (x) {
      setMsg({ tone: 'peligro', text: x instanceof Error ? x.message : 'No se pudo agregar el material.' })
    } finally {
      setProgreso(null)
    }
  }
  return (
    <Card title="Agregar material" className="h-fit">
      <form className="space-y-3" onSubmit={(e) => void guardar(e)} noValidate data-nuevo-material>
        <Tabs label="Tipo de material" value={tipo} onChange={(v) => { setTipo(v); setMsg(null) }} options={TIPOS_MATERIAL} />
        <Field label="Título">{(id) => <Input id={id} maxLength={MAX_TITULO_MATERIAL} value={titulo} onChange={(e) => setTitulo(e.target.value)} />}</Field>
        {tipo === 'video' && (
          <Field label="Enlace del video" hint="YouTube, Google Drive, Google Meet o Zoom. El video no se sube a EDUGRID.">
            {(id) => <Input id={id} type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}
          </Field>
        )}
        {tipo === 'texto' && (
          <>
            <Field label="Texto">{(id) => <Textarea id={id} rows={4} maxLength={MAX_TEXTO_MATERIAL} value={texto} onChange={(e) => setTexto(e.target.value)} />}</Field>
            <Field label="Enlace (opcional)">{(id) => <Input id={id} type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>
          </>
        )}
        {tipo === 'archivo' && (
          <div className="space-y-1">
            <FilePickButton icon="subir" accept={ACEPTAR_MATERIAL} onFile={setArchivo}>{archivo ? 'Cambiar archivo' : 'Elegir PDF o imagen'}</FilePickButton>
            <p className="text-xs text-muted">{archivo ? `${archivo.name} · ${formatoTamano(archivo.size)}` : 'PDF, JPG, PNG o WebP, hasta 10 MB.'}</p>
          </div>
        )}
        {progreso !== null && <p role="status" className="text-sm text-muted">Subiendo… {Math.round(progreso * 100)}%</p>}
        {msg && <Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice>}
        <Button type="submit" icon="mas" className="w-full" disabled={progreso !== null}>Agregar material</Button>
      </form>
    </Card>
  )
}

function NuevaTarea({ curso }: { curso: Course }) {
  const { db, act } = useApp()
  const [titulo, setTitulo] = useState('')
  const [instrucciones, setInstrucciones] = useState('')
  const [fecha, setFecha] = useState('')
  const [formatos, setFormatos] = useState<FormatoEntrega[]>(['archivo', 'foto'])
  const [msg, setMsg] = useState<{ tone: Tone; text: string } | null>(null)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim() || !fecha) return setMsg({ tone: 'peligro', text: 'Escribe el título y la fecha de entrega.' })
    if (formatos.length === 0) return setMsg({ tone: 'peligro', text: 'Marca al menos un formato de entrega.' })
    // La tarea del curso es una tarea de «Tareas» (Mensaje 41) con su curso: misma entrega y misma revisión.
    const tarea: Homework = {
      id: uid('ta'),
      groupId: curso.groupId,
      subjectId: curso.subjectId,
      title: titulo.trim(),
      description: instrucciones.trim(),
      assignedDate: todayISO(),
      dueDate: fecha,
      teacherId: curso.teacherId,
      formats: FORMATOS.filter((f) => formatos.includes(f)),
      courseId: curso.id,
    }
    try {
      await act((repo) => repo.insert('homework', [tarea]), { action: 'Dejó tarea en el campus', detail: `${tarea.title} · ${curso.name} · ${groupLabel(db, curso.groupId)}` })
      setTitulo('')
      setInstrucciones('')
      setFecha('')
      setMsg({ tone: 'exito', text: 'Tarea publicada. El alumnado la ve en el curso y en «Mis tareas».' })
    } catch (x) {
      setMsg({ tone: 'peligro', text: x instanceof Error ? x.message : 'No se pudo publicar la tarea.' })
    }
  }
  return (
    <Card title="Nueva tarea" className="h-fit">
      <form className="space-y-3" onSubmit={(e) => void guardar(e)} noValidate data-nueva-tarea-curso>
        <Field label="Título de la tarea">{(id) => <Input id={id} value={titulo} onChange={(e) => setTitulo(e.target.value)} />}</Field>
        <Field label="Instrucciones">{(id) => <Textarea id={id} rows={3} value={instrucciones} onChange={(e) => setInstrucciones(e.target.value)} />}</Field>
        <Field label="Fecha de entrega">{(id) => <DateInput id={id} min={todayISO()} value={fecha} onChange={setFecha} />}</Field>
        <FormatosEntrega value={formatos} onChange={setFormatos} />
        {msg && <Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice>}
        <Button type="submit" icon="mas" className="w-full">Publicar tarea</Button>
      </form>
    </Card>
  )
}

/** Tarea para la persona docente: cuántas entregas hay, cuántas faltan por calificar y la revisión con calificación. */
function TareaDocente({ tarea }: { tarea: Homework }) {
  const { db, act, esDemo, session } = useApp()
  const soloLectura = useCampusSoloLectura()
  const alumnado = db.students.filter((s) => s.groupId === tarea.groupId && s.status === 'activo')
  const ultimas = alumnado.map((s) => entregasDe(db, tarea.id, s.id)[0]).filter((e) => !!e)
  const porCalificar = ultimas.filter((e) => typeof e.score !== 'number').length
  const conEntregas = db.homeworkSubmissions.some((e) => e.homeworkId === tarea.id)
  return (
    <div data-tarea-curso={tarea.id} className="tarjeta-tocable">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-heading" data-calificar-tarea={tarea.id}><TituloEnlace to={rutaTarea(session, tarea)}>{tarea.title}</TituloEnlace></p>
          <p className="text-sm text-muted">Entrega {formatDate(tarea.dueDate)} · se entrega como {(tarea.formats ?? []).map((f) => NOMBRE_FORMATO[f].toLowerCase()).join(', ')}</p>
          {tarea.description && <p className="mt-1 text-sm whitespace-pre-wrap">{tarea.description}</p>}
          <p className="mt-1 flex flex-wrap gap-2">
            <Badge tone="info">{ultimas.length} de {alumnado.length} entregaron</Badge>
            {porCalificar > 0 ? <Badge tone="aviso">{porCalificar} por calificar</Badge> : ultimas.length > 0 ? <Badge tone="exito">Todo calificado</Badge> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {!conEntregas && !esDemo && !soloLectura && <Button variant="fantasma" icon="borrar" onClick={() => void act((repo) => repo.remove('homework', tarea.id), { action: 'Eliminó tarea del campus', detail: tarea.title })}>Eliminar</Button>}
        </div>
      </div>
    </div>
  )
}

/** Tarea para el personal que solo consulta el campus. */
function TareaConsulta({ tarea }: { tarea: Homework }) {
  const { session } = useApp()
  return (
    <div data-tarea-curso={tarea.id} className="tarjeta-tocable">
      <p className="font-semibold text-heading"><TituloEnlace to={rutaTarea(session, tarea)}>{tarea.title}</TituloEnlace></p>
      <p className="text-sm text-muted">Entrega {formatDate(tarea.dueDate)}</p>
    </div>
  )
}

/** Tarea para la alumna o el alumno: su estado en el curso y la entrega de «Mis tareas» (la misma del Mensaje 41). */
function TareaAlumno({ tarea, alumno }: { tarea: Homework; alumno: Student }) {
  const { db } = useApp()
  const e = estadoCampus(db, tarea, alumno.id, todayISO())
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <EstadoTareaCampus estado={e.estado} />
        {e.calificacion !== undefined && <Badge tone="exito">Calificación: {formatScore(levelOfGroup(db, tarea.groupId), e.calificacion)}</Badge>}
      </div>
      <TareaConEntrega db={db} tarea={tarea} studentId={alumno.id} />
    </div>
  )
}

/** Tarea para la familia: solo consulta (estado, fecha y calificación), sin entregar ni calificar. */
function TareaFamilia({ tarea, alumno }: { tarea: Homework; alumno: Student }) {
  const { db, session } = useApp()
  const e = useMemo(() => estadoCampus(db, tarea, alumno.id, todayISO()), [db, tarea, alumno.id])
  const ultima = entregasDe(db, tarea.id, alumno.id)[0]
  return (
    <div data-tarea-familia={tarea.id} className="tarjeta-tocable">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-heading"><TituloEnlace to={rutaTarea(session, tarea, alumno.id)}>{tarea.title}</TituloEnlace></p>
          <p className="text-sm text-muted">Entrega {formatDate(tarea.dueDate)}</p>
          {tarea.description && <p className="mt-1 text-sm whitespace-pre-wrap">{tarea.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EstadoTareaCampus estado={e.estado} />
          {e.calificacion !== undefined && <span data-calificacion-familia><Badge tone="exito">Calificación: {formatScore(levelOfGroup(db, tarea.groupId), e.calificacion)}</Badge></span>}
        </div>
      </div>
      {ultima?.reviewComment && <p className="mt-1 text-sm text-muted">Comentario: «{ultima.reviewComment}»</p>}
    </div>
  )
}
