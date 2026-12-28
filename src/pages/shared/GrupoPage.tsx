import { useParams } from 'react-router'
import { FilaEnlace } from '../../components/FilaEnlace'
import { Avatar, Card, EmptyState, LinkButton, PageHeader } from '../../components/ui'
import { homeFor } from '../../layout/nav'
import { plural } from '../../lib/format'
import { avatarOf } from '../../lib/profile'
import { groupLabel, homeroomName, roomName, studentName, visibleGroups } from '../../lib/scope'
import { useApp } from '../../state/context'

/** Mensaje 86: un grupo con su alumnado. Docente: solo los suyos; dirección: todos (con «Ciclos y grupos» si tiene rol). */
export function GrupoPage() {
  const { id = '' } = useParams()
  const { db, session } = useApp()
  const grupo = visibleGroups(db, session).find((g) => g.id === id)
  const docente = session.role === 'docente'
  if (!grupo)
    return (
      <EmptyState icon="alumnos" title="No encontramos este grupo" action={<LinkButton to={docente ? homeFor(session) : '/admin/escuela'}>{docente ? 'Ir a mi inicio' : 'Ver ciclos y grupos'}</LinkButton>}>
        Puede que ya no exista o que no sea de tus grupos.
      </EmptyState>
    )
  const alumnado = db.students.filter((s) => s.groupId === grupo.id && s.status === 'activo').sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
  return (
    <div data-grupo-detalle={grupo.id}>
      <PageHeader
        title={groupLabel(db, grupo)}
        subtitle={`${plural(alumnado.length, 'estudiante', 'estudiantes')} · Titular: ${homeroomName(db, grupo)} · ${grupo.room?.trim() ? roomName(grupo) : 'Salón sin asignar'}`}
        actions={
          <>
            <LinkButton to={`/docente/asistencia?grupo=${grupo.id}`} icon="asistencia">Pasar lista</LinkButton>
            <LinkButton to={`${docente ? '/docente' : '/admin'}/calificaciones?grupo=${grupo.id}`} variant="secundario" icon="calificaciones">Calificaciones</LinkButton>
          </>
        }
      />
      <Card title="Alumnado del grupo">
        {alumnado.length === 0 ? (
          <EmptyState icon="alumnos" title="Este grupo aún no tiene estudiantes">{docente ? 'La dirección los inscribe; en cuanto lo haga aparecerán aquí.' : 'Inscríbelos en Alumnado y elige este grupo.'}</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {alumnado.map((s) => (
              <li key={s.id}>
                <FilaEnlace to={`/alumnos/${s.id}`}>
                  <span className="flex items-center gap-3">
                    <Avatar name={studentName(s)} src={avatarOf(s)} size={36} />
                    <span className="min-w-0">
                      <span className="block font-semibold text-heading">{studentName(s)}</span>
                      <span className="block text-xs text-muted" data-extra="">Matrícula: {s.enrollmentId}</span>
                    </span>
                  </span>
                </FilaEnlace>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
