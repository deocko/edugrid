import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { rubroDe } from '../layout/headerArt'
import { estaEnBarra } from '../layout/nav'
import { useColorGrupo } from '../lib/coloresGrupo'
import { useEnPila } from '../lib/enPila'
import { useVista } from '../lib/modoSencillo'
import { useApp } from '../state/context'
import { TituloSeccion } from './TituloSeccion'
import { Cabeza, ConEsquina } from './Cabeza'
import { IconoGigante, type IconName } from './Icon'

export interface AccesoRapido {
  /** Ruta que abre. */
  to: string
  icon: IconName
  label: string
  description?: ReactNode
  /** Dato destacado de la tarjeta grande (siguiente clase, pendientes, promedio…). */
  valor?: ReactNode
  /** Contador (sin leer, pendientes) junto al nombre. */
  contador?: number
  contadorLabel?: string
  /** Mensaje 118: la cifra que se lee en su pestaña cuando la tarjeta está detrás. Sin ella, el contador. */
  cifra?: ReactNode
}

/**
 * Mensaje 32: accesos rápidos de los tableros de docente y alumno. Cada tarjeta enlaza a una ruta que ya existe.
 * Familia no los lleva (Mensaje 93): los mismos destinos ya están en la barra de abajo y en el menú.
 * Mensaje 101: lo que ya está en la barra de abajo de la vista actual (completa o sencilla) no se repite aquí.
 * `grande`: tarjetas grandes del alumno, con un dato destacado.
 * Mensaje 108: cada una es una pieza del mosaico en el color de su sección, con su ícono enorme.
 */
export function AccesosRapidos({ titulo, items: todos, grande = false, className = '' }: { titulo: string; items: AccesoRapido[]; grande?: boolean; className?: string }) {
  const { session } = useApp()
  const { sencillo } = useVista()
  const items = todos.filter((it) => !estaEnBarra(session, sencillo, it.to))
  if (items.length === 0) return null
  return (
    <section aria-label={titulo} className={className} data-accesos-rapidos>
      <TituloSeccion className="mb-3">{titulo}</TituloSeccion>
      <ul className={`grid gap-3 ${items.length > 1 ? 'grid-cols-2' : ''} ${items.length > 2 ? 'amplio:grid-cols-4' : ''}`}>
        {items.map((it) => (
          <li key={it.label}>
            <TarjetaAcceso acceso={it} grande={grande} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TarjetaAcceso({ acceso: it, grande = false }: { acceso: AccesoRapido; grande?: boolean }) {
  const color = useColorGrupo(`acceso:${it.to}`) ?? rubroDe(it.to)
  const enPila = useEnPila()
  const clase = `${color} solido sombra-tarjeta tarjeta-viva group flex h-full overflow-hidden rounded-[1.75rem] p-4 text-left no-underline sm:p-5 ${enPila ? 'flex-col' : ''} ${grande ? 'min-h-44' : 'min-h-28'}`
  const contador = !!it.contador && it.contador > 0 && (
    <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--r-on)] px-1.5 text-xs font-bold text-[var(--r)]">
      <span aria-hidden="true">{it.contador}</span>
      {it.contadorLabel && <span className="sr-only">{it.contadorLabel}</span>}
    </span>
  )
  const contenido = enPila ? (
    <>
      <Cabeza />
      <ConEsquina>
        {contador}
        {it.valor !== undefined && <span className="mt-1 block max-w-full">{it.valor}</span>}
        {it.description && <span className="mt-1 block text-sm text-muted">{it.description}</span>}
      </ConEsquina>
    </>
  ) : (
    <span className="flex w-full min-w-0 flex-col">
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-lg leading-tight font-extrabold tracking-tight text-heading max-[420px]:text-base max-[375px]:text-[0.9375rem] sencillo:max-[375px]:text-[0.8125rem]">
          <span className="min-w-0">{it.label}</span>
          {contador}
        </span>
        {it.valor !== undefined && <span className="mt-1 block">{it.valor}</span>}
      </span>
      {it.description && <span className="mt-1 block text-sm text-muted">{it.description}</span>}
      <span className="mt-auto flex justify-end">
        <IconoGigante name={it.icon} size={88} className={`-mr-7 -mb-7 sm:-mr-8 sm:-mb-8 ${grande ? 'size-20 sm:size-28' : 'size-18 sm:size-24'}`} />
      </span>
    </span>
  )
  return (
    <Link to={it.to} className={clase}>
      {contenido}
    </Link>
  )
}
