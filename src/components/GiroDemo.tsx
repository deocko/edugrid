import { categoria, nombreGiro } from '../lib/catalogoGiros'
import { GIROS, giroDe, type Giro } from '../lib/giro'
import { useStore } from '../state/context'
import { Card, Field, Select } from './ui'

/** Los que cambian palabras o módulos dentro de su categoría. */
const CON_SUBGIRO: Partial<Record<Giro['tipo'], string[]>> = { escolar: ['universidad'], deporte: ['futbol', 'basquetbol', 'americano', 'natacion'], idiomas: ['ingles'] }
const OPCIONES: Giro[] = GIROS.flatMap((tipo): Giro[] => [{ tipo, v: 2 }, ...(CON_SUBGIRO[tipo] ?? []).map((subtipo): Giro => ({ tipo, subtipo, v: 2 }))])
const clave = (g: Giro) => `${g.tipo}:${g.subtipo ?? ''}`

/** Mensaje 125: solo en la demo pública, ver la app con otro giro desde cualquier perfil. Con una cuenta real no existe: se cambia en Configuración → Giro. */
export function GiroDemo() {
  const { esDemo, session, db, cambiarGiroDemo } = useStore()
  if (!esDemo || !session || !db) return null
  const actual = giroDe(db.meta)
  const opciones = OPCIONES.some((g) => clave(g) === clave(actual)) ? OPCIONES : [...OPCIONES, actual]
  return (
    <div className="mb-4" data-giro-demo>
      <Card as="div">
        <Field label="Giro de la institución" hint="Mira la demo con otro giro. Solo cambia en este navegador.">
          {(id) => (
            <Select id={id} value={clave(actual)} onChange={(e) => cambiarGiroDemo(opciones.find((g) => clave(g) === e.target.value)!)}>
              {opciones.map((g) => <option key={clave(g)} value={clave(g)}>{g.subtipo ? nombreGiro(g) : categoria(g.tipo).nombre}</option>)}
            </Select>
          )}
        </Field>
      </Card>
    </div>
  )
}
