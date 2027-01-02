import { GIROS, giroDe, nombreGiro, SUBTIPOS, type Giro } from '../lib/giro'
import { useStore } from '../state/context'
import { Card, Field, Select } from './ui'

const OPCIONES: Giro[] = GIROS.flatMap((tipo) => [{ tipo }, ...SUBTIPOS[tipo].map((subtipo) => ({ tipo, subtipo }))])
const clave = (g: Giro) => `${g.tipo}:${g.subtipo ?? ''}`

/** Mensaje 125: solo en la demo pública, ver la app con otro giro desde cualquier perfil. Con una cuenta real no existe: se cambia en Marca. */
export function GiroDemo() {
  const { esDemo, session, db, cambiarGiroDemo } = useStore()
  if (!esDemo || !session || !db) return null
  return (
    <div className="mb-4" data-giro-demo>
      <Card as="div">
        <Field label="Giro de la escuela" hint="Mira la demo como escuela de deporte, idiomas o talleres. Solo cambia en este navegador.">
          {(id) => (
            <Select id={id} value={clave(giroDe(db.meta))} onChange={(e) => cambiarGiroDemo(OPCIONES.find((g) => clave(g) === e.target.value)!)}>
              {OPCIONES.map((g) => <option key={clave(g)} value={clave(g)}>{nombreGiro(g)}</option>)}
            </Select>
          )}
        </Field>
      </Card>
    </div>
  )
}
