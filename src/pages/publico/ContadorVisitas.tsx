import { hayServidor } from '../../data/cuenta'
import { hayEscuelaEnDireccion } from '../../lib/direccion'
import { useIdioma } from '../../lib/idioma'
import { useVisitas } from '../../lib/visitas'
import { useStore } from '../../state/context'

/**
 * Mensaje 84: «Visitas: 1,234» al final del pie público. El renglón siempre ocupa su lugar, así el pie no se mueve
 * cuando llega el total. No aparece (ni cuenta) con sesión, con la dirección de una escuela o sin servidor.
 */
export function ContadorVisitas({ className = '' }: { className?: string }) {
  const { t } = useIdioma()
  const { session } = useStore()
  const activo = !session && hayServidor() && !hayEscuelaEnDireccion()
  const total = useVisitas(activo)
  if (!activo) return null
  return (
    <p className={`min-h-4 text-center text-xs text-muted tabular-nums ${className}`} data-visitas>
      {total !== null && t.inicio.visitas(total)}
    </p>
  )
}
