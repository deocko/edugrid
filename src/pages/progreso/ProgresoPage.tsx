import { useSearchParams } from 'react-router'
import { Card, EmptyState, Field, PageHeader, Select } from '../../components/ui'
import { giroDe, giroPermite } from '../../lib/giro'
import { escalaDe, nivelDe, porCategoria } from '../../lib/progreso'
import { groupLabel, studentName, visibleStudents } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useManagedGroups } from '../academy/useTeacherGroups'
import { Crecimiento } from './Crecimiento'
import { PorValidar } from './PorValidar'
import { RegistrarAvance } from './RegistrarAvance'

/** Mensaje 125 — Progreso: una sola pantalla para los cuatro perfiles, con lo que le toca a cada uno. */
export function ProgresoPage() {
  const { db, session } = useApp()
  const [params, setParams] = useSearchParams()
  const grupos = useManagedGroups()
  const interno = session.role === 'admin' || session.role === 'docente'
  const activos = visibleStudents(db, session).filter((s) => s.status === 'activo')
  const pedido = activos.find((s) => s.id === params.get('alumno'))
  const conAlumnos = grupos.filter((g) => activos.some((s) => s.groupId === g.id))
  const grupo = pedido?.groupId ?? (conAlumnos.find((g) => g.id === params.get('grupo')) ?? conAlumnos[0])?.id
  const lista = interno ? activos.filter((s) => s.groupId === grupo).sort((a, b) => a.lastName.localeCompare(b.lastName)) : activos
  const alumno = pedido ?? lista[0]
  const ir = (clave: 'alumno' | 'grupo', valor: string) => setParams({ [clave]: valor }, { replace: true })

  // En una escuela escolar el módulo no existe: no hay menú que llegue aquí y, por dirección directa, se explica.
  if (!giroPermite(giroDe(db.meta).tipo, '/admin/progreso'))
    return (
      <>
        <PageHeader title="Progreso" />
        <EmptyState icon="historial" title="Progreso no está activo">Es para giros que avanzan por niveles o módulos, como deporte, idiomas o música. La dirección elige el giro en Configuración → Giro.</EmptyState>
      </>
    )

  return (
    <>
      <PageHeader
        title={session.role === 'alumno' ? 'Mi progreso' : 'Progreso'}
        subtitle={session.role === 'docente' ? 'Registra avances. La escuela los valida y la familia los ve.' : session.role === 'admin' ? 'Valida los avances para que la familia los vea.' : 'Avances validados por la escuela.'}
      />
      {!alumno ? (
        <EmptyState icon="historial" title="Aún no hay alumnado">{interno ? 'Cuando haya alumnado inscrito en tus grupos, aquí registras su avance.' : 'Cuando la escuela te vincule, aquí verás su avance.'}</EmptyState>
      ) : (
        <div className="grid gap-4" data-progreso={session.role}>
          {session.role === 'admin' && <div className="grid items-start gap-4 medio:grid-cols-2"><PorValidar /><PorNivel /></div>}
          {(interno || lista.length > 1) && (
            <Card as="div">
              <div className="grid gap-3 sm:grid-cols-2">
                {interno && <Field label="Grupo">{(id) => <Select id={id} value={grupo} onChange={(e) => ir('grupo', e.target.value)}>{conAlumnos.map((g) => <option key={g.id} value={g.id}>{groupLabel(db, g)}</option>)}</Select>}</Field>}
                <Field label={interno ? 'Alumna o alumno' : 'Hija o hijo'}>{(id) => <Select id={id} value={alumno.id} onChange={(e) => ir('alumno', e.target.value)}>{lista.map((s) => <option key={s.id} value={s.id}>{studentName(s)}</option>)}</Select>}</Field>
              </div>
            </Card>
          )}
          {interno && <RegistrarAvance key={alumno.id} alumno={alumno} />}
          <Crecimiento alumno={alumno} />
        </div>
      )}
    </>
  )
}

/** Cómo va la escuela completa: cuántas personas hay en cada nivel o categoría. */
function PorNivel() {
  const { db } = useApp()
  const categoria = porCategoria(giroDe(db.meta))
  const activos = db.students.filter((s) => s.status === 'activo')
  const cuenta = new Map<string, number>()
  for (const s of activos) {
    const n = nivelDe(db, s).actual ?? ''
    cuenta.set(n, (cuenta.get(n) ?? 0) + 1)
  }
  const filas = [...escalaDe(db).filter((x) => cuenta.has(x)), ...(cuenta.has('') ? [''] : [])]
  const max = Math.max(1, ...cuenta.values())
  return (
    <Card title={categoria ? 'Crecimiento por categoría' : 'Crecimiento de la escuela'}>
      <ul className="grid gap-2" data-por-nivel>
        {filas.map((x) => (
          <li key={x} className="grid grid-cols-[minmax(0,8rem)_1fr_2rem] items-center gap-3 text-sm">
            <span className="font-semibold text-heading">{x || 'Aún sin registrar'}</span>
            <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-trazo" style={{ width: `${((cuenta.get(x) ?? 0) / max) * 100}%` }} /></span>
            <span className="text-right font-bold text-heading">{cuenta.get(x)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
