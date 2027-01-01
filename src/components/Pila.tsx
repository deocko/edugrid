import { Children, Fragment, isValidElement, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { artFor, rubroDe } from '../layout/headerArt'
import { estaEnBarra } from '../layout/nav'
import { useVista } from '../lib/modoSencillo'
import { alFrente, columnasDe, recientesDe, recordarFrente, repartir, usePestanas } from '../lib/pestanas'
import { userKey } from '../lib/scope'
import { useApp } from '../state/context'
import { AccesosRapidos, TarjetaAcceso } from './AccesosRapidos'
import { IconoCaja, type IconName } from './Icon'
import { Card, Stat } from './ui'
import './Pila.css'

interface PiezaProps {
  /** Distingue la tarjeta en su pila, para recordar cuál está al frente. */
  id: string
  titulo: string
  icono: IconName
  /** Cifra o dato corto de la tarjeta: se sigue leyendo cuando está detrás. */
  dato?: ReactNode
  /** Clase de color de la tarjeta (`rubro-…`); sin ella, el de su pantalla. */
  color?: string
  /** `solida`: siempre en su color; `seccion`: blanca con «Sin color» en Marca; `clara`: tarjeta de superficie clara. */
  tono?: 'solida' | 'seccion' | 'clara'
  /** Mensaje 88: espera a «Ver todo» en modo sencillo. */
  extra?: boolean
  /** Atributos `data-…` del renglón de la tarjeta. */
  datos?: Record<`data-${string}`, string>
  children: ReactNode
}

/** Una tarjeta de la pila con lo que se lee en su pestaña. `Stat` y `Card` con título no la necesitan. */
export function Pieza({ children }: PiezaProps) {
  return <>{children}</>
}

interface GrupoProps {
  className?: string
  /** `ul`: cada tarjeta va en su `li`. */
  as?: 'div' | 'ul'
  id?: string
  etiqueta?: string
  datos?: Record<`data-${string}`, string>
  children: ReactNode
}

/** Las tarjetas que hoy van juntas en una cuadrícula. Sin pestañas se ve exactamente esa cuadrícula. */
export function Grupo({ className, as: As = 'div', id, etiqueta, datos, children }: GrupoProps) {
  return (
    <As id={id} className={className} aria-label={etiqueta} {...datos}>
      {As === 'div'
        ? children
        : Children.map(children, (n) => {
            const p = isValidElement<PiezaProps>(n) && n.type === Pieza ? n.props : undefined
            return <li data-extra={p?.extra ? '' : undefined} {...p?.datos}>{n}</li>
          })}
    </As>
  )
}

interface Tarjeta extends Omit<PiezaProps, 'children'> {
  nodo: ReactElement
}

/** Las tarjetas de una pantalla, en orden. `enBarra`: los accesos que ya están en la barra de abajo (Mensaje 101). */
const piezasDe = (nodo: ReactNode, enBarra: (ruta: string) => boolean): Tarjeta[] =>
  Children.toArray(nodo).flatMap((n): Tarjeta[] => {
    if (!isValidElement(n)) return []
    if (n.type === Fragment || n.type === Grupo) return piezasDe((n.props as { children?: ReactNode }).children, enBarra)
    if (n.type === Pieza) return [{ ...(n.props as PiezaProps), nodo: n }]
    if (n.type === AccesosRapidos) {
      const { items, grande } = n.props as Parameters<typeof AccesosRapidos>[0]
      return items
        .filter((it) => !enBarra(it.to))
        .map((it) => ({ id: `acceso:${it.to}`, titulo: it.label, icono: it.icon, dato: it.cifra ?? (it.contador || undefined), color: rubroDe(it.to), datos: { 'data-accesos-rapidos': '' }, nodo: <TarjetaAcceso acceso={it} grande={grande} /> }))
    }
    if (n.type === Stat) {
      const { label, value, icon, to, seccion = to } = n.props as Parameters<typeof Stat>[0]
      return [{ id: `dato:${label}`, titulo: label, icono: icon ?? 'inicio', dato: typeof value === 'string' || typeof value === 'number' ? value : undefined, color: seccion && rubroDe(seccion), tono: 'seccion', nodo: n }]
    }
    if (n.type === Card) {
      const { title, seccion } = n.props as Parameters<typeof Card>[0]
      const titulo = typeof title === 'string' ? title : ''
      return [{ id: `tarjeta:${titulo}`, titulo, icono: artFor(seccion ?? '').icon, color: seccion && rubroDe(seccion), tono: 'seccion', nodo: n }]
    }
    return []
  })

/** Columnas según el ancho que le queda al contenido, en rem como los cortes del Mensaje 98 (`medio` y `ancho`). */
const columnasPara = (e: HTMLElement) => {
  const rem = e.clientWidth / parseFloat(getComputedStyle(document.documentElement).fontSize)
  return rem >= 76 ? 3 : rem >= 42 ? 2 : 1
}

/**
 * Mensaje 118: las tarjetas de una pantalla como pestañas encimadas. La del frente va completa y las demás se asoman por
 * su borde superior, con su ícono, título y cifra. Con la opción apagada en Marca, los grupos se ven como antes.
 *
 * Las tarjetas siguen todas en la página y en su orden de siempre: con teclado, al llegar el foco a una pasa al frente, y
 * Enter la abre; el lector de pantalla las recorre completas y las abre directo.
 */
export function Pila({ nombre, className = '', children }: { nombre: string; className?: string; children: ReactNode }) {
  const encendida = usePestanas()
  const { session } = useApp()
  const { esencial, sencillo } = useVista()
  const { pathname } = useLocation()
  const clave = `${userKey(session)} ${pathname} ${nombre}`
  const todas = encendida ? piezasDe(children, (ruta) => estaEnBarra(session, sencillo, ruta)) : []
  const visibles = esencial ? todas.filter((t) => !t.extra) : todas
  if (!encendida || visibles.length < 2) return <>{children}</>
  return <Pilas key={clave} clave={clave} className={className} tarjetas={visibles} faltan={visibles.length < todas.length} />
}

function Pilas({ clave, className, tarjetas, faltan }: { clave: string; className: string; tarjetas: Tarjeta[]; faltan: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [columnas, setColumnas] = useState(() => columnasDe.get(clave) ?? 1)
  const [recientes, setRecientes] = useState(() => recientesDe(clave))
  useLayoutEffect(() => {
    const e = ref.current
    if (!e) return
    const medir = () => {
      const n = columnasPara(e)
      columnasDe.set(clave, n)
      setColumnas(n)
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(e)
    return () => observador.disconnect()
  }, [clave])
  const traer = (id: string) => {
    const lista = [id, ...recientes.filter((x) => x !== id)]
    recordarFrente(clave, lista)
    setRecientes(lista)
  }
  const tramos = repartir(tarjetas.length, columnas)
  const inicios = tramos.map((_, i) => tramos.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <div ref={ref} className={`grid items-start gap-5 ${className}`} style={{ gridTemplateColumns: `repeat(${Math.min(columnas, tramos.length)}, minmax(0, 1fr))` }} data-pilas>
      {tramos.map((n, i) => (
        <Mazo key={i} tarjetas={tarjetas.slice(inicios[i], inicios[i]! + n)} recientes={recientes} alTraer={traer} />
      ))}
      {/* Lo que espera a «Ver todo»: la marca mantiene visible ese botón. */}
      {faltan && <span data-extra="" />}
    </div>
  )
}

const TOCABLE = 'a[href], button, input, select, textarea, summary, [tabindex]'
const sinMovimiento = () => document.documentElement.classList.contains('a11y-sin-movimiento') || matchMedia('(prefers-reduced-motion: reduce)').matches
/** El lector de pantalla «toca» sin dedo ni cursor: abre directo, igual que Enter. */
const esVirtual = (e: PointerEvent) => !e.pointerType || (e.width === 0 && e.height === 0) || (e.width === 1 && e.height === 1 && e.pressure === 0)

/** Una pila. La del frente se dibuja al final (encima de todas); en la página, el orden no cambia. */
function Mazo({ tarjetas, recientes, alTraer }: { tarjetas: Tarjeta[]; recientes: string[]; alTraer: (id: string) => void }) {
  const lista = useRef<HTMLUListElement>(null)
  const conPuntero = useRef(false)
  const antes = useRef<{ alturas: Map<Element, DOMRect>; mostrar: boolean } | null>(null)
  const frente = alFrente(tarjetas.map((t) => t.id), recientes)

  const traer = (id: string) => {
    if (id === frente || !lista.current) return
    antes.current = { alturas: new Map([...lista.current.children].map((li) => [li, li.getBoundingClientRect()])), mostrar: true }
    alTraer(id)
  }

  // Cada tarjeta se desliza de donde estaba a su lugar nuevo, y la pantalla la sigue si su contenido queda fuera.
  useLayoutEffect(() => {
    const previo = antes.current
    antes.current = null
    if (!previo || !lista.current) return
    const quieto = sinMovimiento()
    for (const li of quieto ? [] : lista.current.children) {
      const a = previo.alturas.get(li)
      const b = li.getBoundingClientRect()
      if (!a) continue
      const dy = a.top - b.top
      const sube = li.hasAttribute('data-frente')
      if (!dy && !sube) continue
      const recorte = (alto: number) => `inset(-40px -40px ${alto}px -40px round 0 0 1.75rem 1.75rem)`
      li.animate(
        [
          { transform: `translateY(${dy}px)`, ...(sube ? { clipPath: recorte(Math.max(0, b.height - a.height)) } : {}) },
          { transform: 'none', ...(sube ? { clipPath: recorte(-40) } : {}) },
        ],
        { duration: 340, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)' },
      )
    }
    const li = lista.current.querySelector(':scope > [data-frente]')
    if (!li) return
    // Con las transformaciones ya en curso, el lugar final se calcula desde la lista, que no se mueve.
    const caja = lista.current.getBoundingClientRect()
    const arriba = caja.bottom - (li as HTMLElement).offsetHeight
    const techo = 88
    const piso = window.innerHeight - (window.innerWidth < 1024 ? 112 : 24)
    const falta = arriba < techo ? arriba - techo : Math.min(caja.bottom - piso, arriba - techo)
    if (arriba < techo || falta > 0) window.scrollBy({ top: falta, behavior: quieto ? 'instant' : 'smooth' })
  }, [frente])

  // Una tarjeta que solo informa no recibe el foco: se le da, para traerla al frente con el teclado.
  const [informan, setInforman] = useState('')
  const ids = tarjetas.map((t) => t.id).join('\n')
  useLayoutEffect(() => {
    if (lista.current) setInforman([...lista.current.children].map((li) => (li.firstElementChild?.querySelector(TOCABLE) ? '' : '1')).join())
  }, [ids])
  const soloInforma = informan.split(',')

  const alPresionar = (e: PointerEvent) => {
    conPuntero.current = !esVirtual(e)
    const soltar = () => {
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      // El foco y el clic de un toque llegan justo después de soltar.
      window.setTimeout(() => (conPuntero.current = false), 400)
    }
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }
  const alTocar = (t: Tarjeta) => (e: MouseEvent) => {
    const tocada = conPuntero.current && e.detail > 0
    conPuntero.current = false
    if (t.id === frente || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (tocada) {
      e.preventDefault()
      e.stopPropagation()
    }
    traer(t.id)
  }
  const alEnfocar = (t: Tarjeta) => (e: FocusEvent) => {
    // Con el dedo o el cursor, el frente cambia al soltar: si se moviera antes, el toque caería en otra tarjeta.
    if (!conPuntero.current && e.currentTarget.contains(e.target)) traer(t.id)
  }

  return (
    <ul ref={lista} className="pila isolate flex flex-col" data-pila>
      {tarjetas.map((t, i) => {
        const detras = t.id !== frente
        return (
          <li
            key={t.id}
            className="relative min-w-0 shrink-0"
            tabIndex={soloInforma[i] ? 0 : undefined}
            onPointerDownCapture={alPresionar}
            onClickCapture={alTocar(t)}
            onFocus={alEnfocar(t)}
            data-pieza-pila={t.id}
            data-frente={detras ? undefined : ''}
            data-detras={detras ? '' : undefined}
            {...t.datos}
          >
            <div className="pila-cuerpo">{t.nodo}</div>
            {detras && <Pestana tarjeta={t} />}
          </li>
        )
      })}
    </ul>
  )
}

/** Lo que se asoma de una tarjeta de atrás. Repite su título y su cifra, así que el lector de pantalla se la salta. */
function Pestana({ tarjeta: { titulo, icono, dato, color = '', tono = 'solida' } }: { tarjeta: Tarjeta }) {
  return (
    <span aria-hidden="true" className={`pestana pointer-events-none absolute flex items-center gap-3 ${color}`} data-tono={tono} data-pestana>
      <IconoCaja tipo={tono === 'clara' ? 'solida' : 'clara'} name={icono} size={22} medida="size-8" />
      <span className={`pestana-titulo min-w-0 flex-1 leading-tight font-extrabold tracking-tight ${titulo.length > 32 ? 'text-sm' : 'text-base text-balance'}`}>{titulo}</span>
      {dato !== undefined && <span className="pestana-dato shrink-0 text-right text-lg leading-tight font-extrabold tracking-tight tabular-nums">{dato}</span>}
    </span>
  )
}
