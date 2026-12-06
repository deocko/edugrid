import { errorCurp } from '../lib/importar'
import { Field, Input } from './ui'

/**
 * Campo de CURP. El aviso de error se vuelve a evaluar con cada tecla en cuanto la persona
 * sale del campo o intenta guardar (`revisar`), así desaparece en cuanto la CURP queda bien.
 */
export function CurpField({ label, hint, value, onChange, revisar, onBlur }: { label: string; hint?: string; value: string; onChange: (v: string) => void; revisar: boolean; onBlur: () => void }) {
  const error = revisar ? errorCurp(value) : ''
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <>
          <Input id={id} value={value} maxLength={18} autoComplete="off" onChange={(e) => onChange(e.target.value.replace(/\s+/g, '').toUpperCase())} onBlur={onBlur} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} data-curp />
          <p id={`${id}-err`} role="status" aria-live="polite" className="mt-1 text-sm font-semibold text-danger empty:hidden">{error}</p>
        </>
      )}
    </Field>
  )
}
