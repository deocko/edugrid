import { Card, Notice, PageHeader, Table, TD, TH } from '../../components/ui'
import type { Role } from '../../data/types'
import { ACCESS_LABEL, PERMISSION_MATRIX, ROLE_LABEL, type Access } from '../../lib/permissions'
import { AREA_INFO, AREAS, limpiarPermisos, nivelDe } from '../../lib/roles'
import { useApp } from '../../state/context'
import { NivelChip, RolesPersonal } from './RolesPersonal'

const ROLES: Role[] = ['admin', 'docente', 'familia', 'alumno']
const TONE: Record<Access, string> = {
  total: 'bg-success-bg text-success',
  grupos: 'bg-info-bg text-info',
  hijos: 'bg-info-bg text-info',
  propio: 'bg-info-bg text-info',
  lectura: 'bg-warning-bg text-warning',
  ninguno: 'bg-surface-2 text-muted',
}

/** Configuración → Roles y permisos: los 4 perfiles fijos (matriz base) y los roles del personal de la escuela. */
export function Permissions() {
  const { db } = useApp()
  const roles = db.staffRoles
  return (
    <>
      <PageHeader title="Roles y permisos" subtitle="Quién puede ver qué dentro de EDUGRID: los 4 perfiles fijos y los roles de tu personal." />
      <div className="mb-6">
        <RolesPersonal />
      </div>
      <h2 className="mb-2 text-lg font-bold text-heading">Permisos por perfil</h2>
      <div className="mb-4">
        <Notice tone="info" icon="escudo">
          Nunca se muestran datos de un menor a quien no le corresponde. Cada consulta se filtra según el perfil y los intentos de acceso no permitidos quedan en la bitácora.
        </Notice>
      </div>
      <ul className="space-y-3 sm:hidden" aria-label="Matriz de permisos">
        {PERMISSION_MATRIX.map((row) => (
          <li key={row.area} className="card-tint rounded-2xl border p-4 shadow-sm">
            <p className="font-semibold text-heading">{row.area}</p>
            <p className="text-xs text-muted">{row.description}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              {ROLES.map((r) => (
                <div key={r} className="min-w-0">
                  <dt className="text-xs text-muted">{ROLE_LABEL[r]}</dt>
                  <dd><span className={`inline-block rounded-lg px-2 py-1 text-xs font-semibold ${TONE[row.access[r]]}`}>{ACCESS_LABEL[row.access[r]]}</span></dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <Card className="hidden sm:block">
        <Table caption="Matriz de permisos">
          <thead>
            <tr>
              <th className={TH}>Área</th>
              {ROLES.map((r) => (
                <th key={r} className={`${TH} text-center`}>{ROLE_LABEL[r]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_MATRIX.map((row) => (
              <tr key={row.area}>
                <td className={TD}>
                  <p className="font-semibold text-heading">{row.area}</p>
                  <p className="text-xs text-muted">{row.description}</p>
                </td>
                {ROLES.map((r) => (
                  <td key={r} className={`${TD} text-center`}>
                    <span className={`inline-block rounded-lg px-2 py-1 text-xs font-semibold ${TONE[row.access[r]]}`}>{ACCESS_LABEL[row.access[r]]}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {roles.length > 0 && (
        <>
          <h2 className="mt-6 mb-2 text-lg font-bold text-heading">Roles del personal</h2>
          <Card>
            <Table caption="Permisos de los roles del personal">
              <thead>
                <tr>
                  <th className={TH}>Área</th>
                  {roles.map((r) => (
                    <th key={r.id} className={`${TH} text-center`}>{r.nombre}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {AREAS.map((a) => (
                  <tr key={a}>
                    <td className={TD}>
                      <p className="font-semibold text-heading">{AREA_INFO[a].nombre}</p>
                      <p className="text-xs text-muted">{AREA_INFO[a].descripcion}</p>
                    </td>
                    {roles.map((r) => (
                      <td key={r.id} className={`${TD} text-center`}>
                        <NivelChip n={nivelDe(limpiarPermisos(r.permisos), a)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </>
      )}
    </>
  )
}
