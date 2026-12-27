import { useIdioma } from '../lib/idioma'
import { RUTA_CAMPUS } from '../lib/productos'
import { useStore } from '../state/context'
import { Card, LinkButton, Switch } from './ui'

/**
 * «Campus virtual» en las opciones de cada perfil («Configuración»/«Más») y en «Mi perfil», junto a «Modo sencillo»
 * (Mensaje 89; antes, Mensaje 53, era una franja del encabezado). Solo en la demo pública: cambia el producto de la
 * sesión demo entre «Gestión escolar» y «Gestión escolar + campus virtual». Con una cuenta real no existe.
 */
export function InterruptorCampusDemo() {
  const { esDemo, session, campusDemo, cambiarCampusDemo } = useStore()
  const { t } = useIdioma()
  const tx = t.panel.campusDemo
  if (!esDemo || !session) return null
  return (
    <div className="mb-4" data-interruptor-campus-demo={campusDemo ? 'activado' : 'desactivado'}>
      <Card as="div">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Switch checked={campusDemo} onChange={cambiarCampusDemo} label={<span className="text-base font-bold text-heading">{tx.nombre}</span>} description={<span className="text-sm">{tx.explica}</span>} />
          {campusDemo && (
            <span className="flex w-full sm:w-auto" data-abrir-campus-demo>
              <LinkButton to={RUTA_CAMPUS} variant="secundario" icon="campus" className="w-full sm:w-auto">{tx.abrir}</LinkButton>
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}
