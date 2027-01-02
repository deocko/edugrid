import { useState } from 'react'
import { GiroGuiado } from '../../components/GiroGuiado'
import { Card, LinkButton, Notice, PageHeader } from '../../components/ui'
import { EDAD } from '../../data/escuelaNueva'
import { cambiosDeGiro } from '../../lib/catalogoGiros'
import { conGrados, giroDe, type Giro } from '../../lib/giro'
import { LEVEL_LABEL, schoolLevels } from '../../lib/scope'
import { useApp } from '../../state/context'

/** Mensaje 126 — Configuración → Giro: cambiarlo cambia palabras y módulos para los cuatro perfiles; los datos se quedan como están. */
export function GiroInstitucion() {
  const { db, act, esDemo, cambiarGiroDemo } = useApp()
  const actual = giroDe(db.meta)
  const [vuelta, setVuelta] = useState(0)
  const [ok, setOk] = useState('')
  const guardar = async (g: Giro) => {
    setOk('')
    try {
      if (esDemo) cambiarGiroDemo(g)
      else await act((repo) => repo.updateMeta({ giro: g }), { action: 'Cambió el giro de la escuela', detail: cambiosDeGiro(actual, g) })
    } catch {
      // El aviso de que no se guardó lo muestra la app; aquí se conserva lo elegido.
      return
    }
    setVuelta(vuelta + 1)
    setOk(esDemo ? 'Listo: así se ve la demo con ese giro. Solo cambia en este navegador.' : 'Listo: el giro ya cambió para toda la escuela.')
    scrollTo({ top: 0 })
  }
  const niveles = schoolLevels(db)
  return (
    <>
      <PageHeader title="Giro de la institución" corto="Giro" subtitle="A qué se dedica: de aquí salen las palabras y los módulos de la app." />
      <div className="grid gap-4">
        {ok && <div role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
        <Card>
          <GiroGuiado
            key={`${vuelta}${JSON.stringify(actual)}`}
            inicial={actual}
            onGuardar={guardar}
            guardar="Guardar giro"
            niveles={
              <div className="grid gap-2" data-niveles-hoy>
                <p className="text-sm font-semibold text-heading">Niveles educativos</p>
                <ul className="flex flex-wrap gap-2">
                  {niveles.map((n) => <li key={n} className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-heading">{conGrados(actual) ? LEVEL_LABEL[n] : EDAD[n]}</li>)}
                </ul>
                <p className="text-sm text-muted">Son los que tu escuela ya atiende. Se agregan o cambian con sus grupos.</p>
                <div><LinkButton to="/admin/escuela" variant="secundario">Ir a Ciclos y grupos</LinkButton></div>
              </div>
            }
          />
        </Card>
      </div>
    </>
  )
}
