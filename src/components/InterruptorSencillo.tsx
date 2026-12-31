import { useIdioma } from '../lib/idioma'
import { useModoSencillo } from '../lib/modoSencillo'
import { Card, Switch } from './ui'

/** Mensaje 88: «Modo sencillo» en las opciones de cada perfil («Configuración»/«Más») y en «Mi perfil». */
export function InterruptorSencillo() {
  const { sencillo, cambiar } = useModoSencillo()
  const { t } = useIdioma()
  const tx = t.panel.sencillo
  return (
    <div className="mb-4" data-interruptor-sencillo>
      <Card as="div">
        <Switch checked={sencillo} onChange={cambiar} label={<span className="text-base font-bold text-heading">{tx.nombre}</span>} description={<span className="text-sm">{tx.explica}</span>} />
      </Card>
    </div>
  )
}
