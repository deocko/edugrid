import { GIROS, NOMBRE_GIRO, NOMBRE_SUBTIPO, SUBTIPOS, type Giro, type Subtipo, type TipoGiro } from '../lib/giro'
import { Field, Select } from './ui'

const PARA_QUIEN: Record<TipoGiro, string> = {
  escolar: 'Colegios y universidades',
  deporte: 'Fútbol, básquetbol, natación y más',
  idiomas: 'Inglés y otras lenguas',
  talleres: 'Arte, música, oficios y más',
}

/** Mensaje 125: a qué se dedica la escuela. Lo usan el registro y Configuración → Marca. */
export function ElegirGiro({ valor, onChange }: { valor: Giro; onChange: (g: Giro) => void }) {
  const subtipos: readonly Subtipo[] = SUBTIPOS[valor.tipo]
  return (
    <div className="grid gap-3" data-giro={valor.tipo}>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold text-heading">Giro de la escuela</legend>
        <p className="mb-2 text-xs text-muted">La app usa las palabras de tu giro. Lo puedes cambiar después en Configuración → Marca.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {GIROS.map((g) => (
            <label key={g} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border p-3 ${valor.tipo === g ? 'border-trazo bg-info-bg' : 'border-line'}`}>
              <input type="radio" name="giro" className="mt-1 size-5 accent-trazo" checked={valor.tipo === g} onChange={() => onChange({ tipo: g })} data-giro-opcion={g} />
              <span>
                <span className="block font-semibold text-heading">{NOMBRE_GIRO[g]}</span>
                <span className="block text-sm text-muted">{PARA_QUIEN[g]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {subtipos.length > 0 && (
        <Field label="Especialidad (opcional)">
          {(id) => (
            <Select id={id} value={valor.subtipo ?? ''} onChange={(e) => onChange(e.target.value ? { tipo: valor.tipo, subtipo: e.target.value as Subtipo } : { tipo: valor.tipo })} data-subtipo>
              <option value="">Varias u otra</option>
              {subtipos.map((s) => <option key={s} value={s}>{NOMBRE_SUBTIPO[s]}</option>)}
            </Select>
          )}
        </Field>
      )}
    </div>
  )
}
