import { Card, LinkButton } from '../../components/ui'
import { partesNombre } from '../../lib/catalogoGiros'
import { giroDe } from '../../lib/giro'
import { useApp } from '../../state/context'

/** Mensaje 126: en Marca queda el giro a la vista y un enlace; se cambia en Configuración → Giro. */
export function GiroEscuela() {
  const { db } = useApp()
  const g = giroDe(db.meta)
  return (
    <Card title="Giro">
      <div className="flex flex-wrap items-center justify-between gap-3" data-giro-escuela={g.tipo}>
        <p className="font-semibold text-heading">{partesNombre(g).map((p, i) => <span key={p}>{i > 0 && ' · '}{p === g.nombre ? <span translate="no">{p}</span> : <span>{p}</span>}</span>)}</p>
        <LinkButton to="/admin/giro" variant="secundario">Cambiar giro</LinkButton>
      </div>
    </Card>
  )
}
