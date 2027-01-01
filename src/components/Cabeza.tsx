// Mensaje 122: lo que una tarjeta lleva igual al frente y asomada. Con encimadas, deslizables o mixta, su ícono en la pastilla
// y su título van arriba, en el mismo lugar que en la pestaña, y el ícono grande, abajo a la derecha. Estilos en Pila.css.
import type { ReactNode } from 'react'
import { useEnPila } from '../lib/enPila'
import type { Tarjeta } from '../lib/pestanas'
import { IconoCaja, IconoGigante } from './Icon'

/** Ícono, título y cifra de la tarjeta: los dibujan igual la pestaña (Pila.tsx) y la cabeza de la tarjeta. */
export function Renglon({ tarjeta: { titulo, icono, dato }, as: As = 'span', clase, children = titulo }: { tarjeta: Tarjeta; as?: 'span' | 'h2'; clase: 'pestana' | 'cabeza'; children?: ReactNode }) {
  return (
    <>
      <IconoCaja tipo="clara" name={icono} size={22} medida="size-8" className="mt-1 self-start" />
      <As className={`${clase}-titulo min-w-0 flex-1 leading-tight font-extrabold tracking-tight ${titulo.length > 32 ? 'text-sm' : 'text-base text-balance'}`}>{children}</As>
      {/* Al frente, la cifra va completa debajo; aquí solo guarda su lugar para que el título no cambie de renglones. */}
      {dato !== undefined && <span aria-hidden="true" className={`${clase}-dato shrink-0 text-right text-lg leading-tight font-extrabold tracking-tight tabular-nums`}>{dato}</span>}
    </>
  )
}

/** Lo primero de una tarjeta al frente. Fuera de una pila no dibuja nada. `children`: el título, si lleva su enlace. */
export function Cabeza({ as, children }: { as?: 'h2'; children?: ReactNode }) {
  const tarjeta = useEnPila()
  const As = as ? 'div' : 'span'
  return tarjeta && <As className="cabeza" data-cabeza><Renglon tarjeta={tarjeta} as={as} clase="cabeza">{children}</Renglon></As>
}

/** Lo que la cabeza ya dice: solo se dibuja en cuadrícula. */
export const FueraDePila = ({ children }: { children: ReactNode }) => (useEnPila() ? null : children)

/** El ícono grande de la esquina. `tono`: lo urgente se tiñe de su color de estado. */
function Esquina({ tono }: { tono?: 'aviso' | 'peligro' }) {
  const tarjeta = useEnPila()
  return tarjeta && <IconoGigante name={tarjeta.icono} size={132} tono={tono} className="esquina" />
}

/** Contenido de una tarjeta lisa en una pila: a la izquierda lo de siempre y, en la esquina, el ícono grande. */
export function ConEsquina({ tono, children }: { tono?: 'aviso' | 'peligro'; children?: ReactNode }) {
  return useEnPila() && (
    <span className="flex flex-1 items-end gap-2">
      <span className="flex min-w-0 flex-1 flex-col items-start self-stretch">{children}</span>
      <Esquina tono={tono} />
    </span>
  )
}

/** Franja de color al pie de una tarjeta con panel, para que el ícono grande no tape su contenido. */
export const PieDePila = () => useEnPila() && <div className="pie-pila"><Esquina /></div>
