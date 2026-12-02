import { Link } from 'react-router'
import { useIdioma } from '../lib/idioma'

/**
 * Casilla «He leído y acepto los términos y condiciones y el aviso de privacidad» (Mensaje 23).
 * Va en el registro de escuela y al crear una cuenta desde una invitación. Las ligas abren las páginas
 * en otra pestaña para no perder lo que la persona ya escribió.
 */
export function AceptarTerminos({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useIdioma()
  const T = t.terminos
  return (
    <label className="flex min-h-11 items-start gap-2 text-sm" data-aceptar-terminos>
      <input type="checkbox" className="mt-1 size-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {T.antes}
        <Link to="/terminos" target="_blank" rel="noopener" className="font-semibold text-link underline">{T.terminos}</Link>
        {T.medio}
        <Link to="/aviso-privacidad" target="_blank" rel="noopener" className="font-semibold text-link underline">{T.aviso}</Link>
        {T.despues}
      </span>
    </label>
  )
}
