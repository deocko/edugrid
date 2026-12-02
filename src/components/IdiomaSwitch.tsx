import { useIdioma } from '../lib/idioma'
import { Switch } from './ui'

/**
 * Interruptor ES | EN de las pantallas de acceso, del mismo tamaño que el de tema. Apagado = español
 * (por defecto); encendido = inglés. Se guarda en edugrid.idioma.
 */
export function IdiomaSwitch({ className = '' }: { className?: string }) {
  const { idioma, cambiar, t } = useIdioma()
  return <Switch checked={idioma === 'en'} onChange={(en) => cambiar(en ? 'en' : 'es')} label={t.layout.ingles} hideLabel knob={{ off: 'ES', on: 'EN' }} className={className} />
}
