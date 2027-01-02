import { useId, useState, type ReactNode } from 'react'
import { buscarGiro, CATALOGO, categoria, nombreRef, type Familia, type Hallazgo } from '../lib/catalogoGiros'
import type { TipoGiro } from '../lib/giro'
import { enPalabrasDe } from '../lib/traductor'
import { Icon } from './Icon'
import { IconoGiro } from './IconoGiro'
import { Field, Input } from './ui'

type Filtro = 'frecuentes' | Familia | 'todos'
const FILTROS: [Filtro, string][] = [['frecuentes', 'Más comunes'], ['escuelas', 'Escuelas'], ['deporte-arte', 'Deporte y arte'], ['cursos', 'Cursos y trabajo'], ['otros', 'Otros'], ['todos', 'Ver los 20']]
const FRECUENTES: TipoGiro[] = ['escolar', 'guarderia', 'idiomas', 'deporte', 'musica', 'talleres']
const soloIdioma = (s: string) => enPalabrasDe({ tipo: 'escolar' }, s)
const clave = (h: Hallazgo) => (h.subtipo ? `${h.tipo}.${h.subtipo}` : h.tipo)

const ELEGIDO = 'border-trazo bg-info-bg'

/** Opción en forma de pastilla. */
export function Ficha({ tipo = 'checkbox', grupo, elegida, onChange, children, dato }: { tipo?: 'checkbox' | 'radio'; grupo?: string; elegida: boolean; onChange: () => void; children: ReactNode; dato: string }) {
  return (
    <label className={`relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold text-heading ${elegida ? ELEGIDO : 'border-line bg-surface'}`}>
      <input type={tipo} name={grupo} className="absolute inset-0 cursor-pointer appearance-none rounded-[inherit]" checked={elegida} onChange={onChange} data-ficha={dato} />
      {elegida && <Icon name="check" size={16} />}
      <span>{children}</span>
    </label>
  )
}

/** Opción en tarjeta: ícono, nombre, descripción y si está elegida. */
export function TarjetaOpcion({ tipo, grupo, elegida, onChange, icono, nombre, descripcion, dato }: { tipo: 'checkbox' | 'radio'; grupo?: string; elegida: boolean; onChange: () => void; icono?: ReactNode; nombre: string; descripcion: string; dato: string }) {
  return (
    <label className={`relative flex h-full min-h-28 cursor-pointer flex-col gap-2 rounded-2xl border-2 p-3 ${elegida ? ELEGIDO : 'border-line bg-surface'}`}>
      <input type={tipo} name={grupo} className="absolute inset-0 cursor-pointer appearance-none rounded-[inherit]" checked={elegida} onChange={onChange} data-opcion={dato} />
      <span className="flex items-start justify-between gap-2">
        {icono}
        <span aria-hidden="true" className={`inline-flex size-7 shrink-0 items-center justify-center border-2 ${tipo === 'radio' ? 'rounded-full' : 'rounded-md'} ${elegida ? 'border-transparent bg-primary text-on-primary' : 'border-muted'}`}>{elegida && <Icon name="check" size={14} />}</span>
      </span>
      <span className="min-w-0">
        <span className="block leading-tight font-bold break-words text-heading">{nombre}</span>
        <span className="mt-1 block text-xs text-muted">{descripcion}</span>
      </span>
    </label>
  )
}

/**
 * Mensaje 126: las 20 categorías en tarjetas, con buscador (también encuentra «natación» o «piano») y filtros. Empieza con
 * las más comunes para que la pantalla no sea larga. Uno solo (giro principal) o varios (complementarios).
 */
export function ElegirGiro({ varios = false, leyenda, elegidos, sin, onElegir }: { varios?: boolean; leyenda: string; elegidos: string[]; sin?: TipoGiro; onElegir: (h: Hallazgo) => void }) {
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('frecuentes')
  const grupo = useId()
  const buscando = texto.trim() !== ''
  const hallados: Hallazgo[] = (buscando ? buscarGiro(texto, soloIdioma) : CATALOGO.filter((c) => filtro === 'todos' || (filtro === 'frecuentes' ? FRECUENTES.includes(c.id) : c.familia === filtro)).map((c): Hallazgo => ({ tipo: c.id }))).filter((h) => h.tipo !== sin || !!h.subtipo)
  const esta = (h: Hallazgo) => (h.subtipo ? elegidos.includes(clave(h)) : elegidos.some((e) => e.split('.')[0] === h.tipo))
  return (
    <div className="grid gap-3">
      <Field label="Buscar giro">{(id) => <Input id={id} type="search" value={texto} placeholder="Por ejemplo, natación o inglés" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} data-buscar-giro />}</Field>
      {!buscando && (
        <div role="group" aria-label="Filtrar giros" className="flex flex-wrap gap-2">
          {FILTROS.map(([f, nombre]) => (
            <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)} data-filtro={f} className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${filtro === f ? 'border-transparent bg-primary text-on-primary' : 'border-line bg-surface text-link'}`}>{nombre}</button>
          ))}
        </div>
      )}
      <fieldset className="min-w-0">
        <legend className="sr-only">{leyenda}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" data-giros={hallados.length}>
          {hallados.map((h) => {
            const c = categoria(h.tipo)
            return <TarjetaOpcion key={clave(h)} tipo={varios ? 'checkbox' : 'radio'} grupo={grupo} elegida={esta(h)} onChange={() => onElegir(h)} icono={<IconoGiro tipo={h.tipo} />} nombre={h.subtipo ? nombreRef(clave(h)) : c.nombre} descripcion={h.subtipo ? c.nombre : c.descripcion} dato={clave(h)} />
          })}
        </div>
      </fieldset>
      <p role="status" className={hallados.length ? 'sr-only' : 'text-sm text-muted'}>{hallados.length ? `${hallados.length} opciones` : 'No lo encontramos. Elige «Otros centros de enseñanza» y escribe el nombre de tu giro.'}</p>
    </div>
  )
}
