import { useIdioma } from '../lib/idioma'
import { Switch } from './ui'

/**
 * Interruptor ES | EN de las pantallas de acceso y del menú lateral (Mensaje 117), del mismo tamaño que el de tema. Apagado = español
 * (por defecto); encendido = inglés. Se guarda en edugrid.idioma.
 */
export function IdiomaSwitch({ className = '', label, conNombre = false }: { className?: string; label?: string; conNombre?: boolean }) {
  const { idioma, cambiar, t } = useIdioma()
  return <Switch checked={idioma === 'en'} onChange={(en) => cambiar(en ? 'en' : 'es')} label={label ?? t.layout.ingles} hideLabel={!conNombre} knob={{ off: 'ES', on: 'EN' }} className={className} />
}
