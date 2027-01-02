import { Children, Fragment, isValidElement, useContext, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { artFor, rubroDe } from '../layout/headerArt'
import { estaEnBarra } from '../layout/nav'
import { appearanceOf } from '../lib/appearance'
import { brandingOf } from '../lib/branding'
import { ColoresGrupo, coloresDeGrupo, ColorPieza, SIN_REPETIR } from '../lib/coloresGrupo'
import { EnPila } from '../lib/enPila'
import { useVista } from '../lib/modoSencillo'
import { abreDe, alFrente, columnasDe, controlesDe, porSeccion, recientesDe, recordarFrente, repartir, repartirTiras, sinMovimiento, useAcomodo, usePuntero, useSoloInforman, type Abre, type Acomodo, type Tarjeta } from '../lib/pestanas'
import { userKey } from '../lib/scope'
import { useApp } from '../state/context'
import { AccesosRapidos, TarjetaAcceso } from './AccesosRapidos'
import { Renglon } from './Cabeza'
import type { IconName } from './Icon'
import { Tira } from './Tira'
import { TituloSeccion } from './TituloSeccion'
import { Card, Stat } from './ui'
import './Pila.css'

interface PiezaProps {
  /** Distingue la tarjeta en su pila, para recordar cuál está al frente. */
  id: string
  titulo: string
  icono: IconName
  /** Cifra o dato corto de la tarjeta: se sigue leyendo cuando está detrás. */
  dato?: ReactNode
  /** Clase de color de su sección (`rubro-…`); sin ella, el de su pantalla. Si otra del grupo ya lo lleva, recibe uno distinto. */
  color?: string
  /** `solida`: siempre en color; `seccion`: en blanco y grises con «Sin color» en Marca. */
  tono?: 'solida' | 'seccion'
  /** Mensaje 88: espera a «Ver todo» en modo sencillo. */
  extra?: boolean
  /** Atributos `data-…` del renglón de la tarjeta. */
  datos?: Record<`data-${string}`, string>
  /** Como función recibe la clase de color que le tocó en su grupo (Mensaje 121); `Stat`, `Card` y compañía la toman solas. */
  children: ReactNode | ((color: string) => ReactNode)
}

/** Una tarjeta de la pila con lo que se lee en su pestaña. `Stat` y `Card` con título no la necesitan. */
export function Pieza({ id, color, children }: PiezaProps) {
  const suyo = useContext(ColoresGrupo)?.get(id) ?? color
  return <ColorPieza.Provider value={suyo}>{typeof children === 'function' ? children(suyo ?? '') : children}</ColorPieza.Provider>
}

interface GrupoProps {
  className?: string
  /** `ul`: cada tarjeta va en su `li`. */
  as?: 'div' | 'ul'
  id?: string
  etiqueta?: string
  /** Título de la sección: dentro de una `Pila`, estas tarjetas van aparte de las demás. */
  titulo?: string
  datos?: Record<`data-${string}`, string>
  children: ReactNode
}

/** Las tarjetas que hoy van juntas en una cuadrícula. Sin pestañas se ve exactamente esa cuadrícula. */
export function Grupo({ className, as: As = 'div', id, etiqueta, titulo, datos, children }: GrupoProps) {
  const idTitulo = useId()
  // Si en modo sencillo todas esperan a «Ver todo», su título también.
  const extra = (!!datos && 'data-extra' in datos) || Children.toArray(children).every((n) => isValidElement<PiezaProps>(n) && n.type === Pieza && !!n.props.extra)
  return (
    <>
    {titulo && <TituloSeccion id={idTitulo} className="mt-6 mb-3" extra={extra}>{titulo}</TituloSeccion>}
    <As id={id} className={className} aria-label={etiqueta} aria-labelledby={titulo && !etiqueta ? idTitulo : undefined} data-grupo-tarjetas="" {...datos}>
      {As === 'div'
        ? children
        : Children.map(children, (n) => {
            const p = isValidElement<PiezaProps>(n) && n.type === Pieza ? n.props : undefined
            return <li data-extra={p?.extra ? '' : undefined} {...p?.datos}>{n}</li>
          })}
    </As>
    </>
  )
}

/** Las tarjetas de una pantalla, en orden. `enBarra`: los accesos que ya están en la barra de abajo (Mensaje 101). */
const piezasDe = (nodo: ReactNode, enBarra: (ruta: string) => boolean, seccion?: string): Tarjeta[] =>
  Children.toArray(nodo).flatMap((n): Tarjeta[] => tarjetasDe(n, enBarra, seccion).map((t) => ({ seccion, ...t })))

const tarjetasDe = (n: ReactNode, enBarra: (ruta: string) => boolean, seccionActual?: string): Tarjeta[] => {
    if (!isValidElement(n)) return []
    if (n.type === Fragment || n.type === Grupo) {
      const { children, titulo } = n.props as { children?: ReactNode; titulo?: string }
      return piezasDe(children, enBarra, titulo ?? seccionActual)
    }
    if (n.type === Pieza) return [{ ...(n.props as PiezaProps), nodo: n }]
    if (n.type === AccesosRapidos) {
      const { items, grande, titulo } = n.props as Parameters<typeof AccesosRapidos>[0]
      return items
        .filter((it) => !enBarra(it.to))
        .map((it) => ({ seccion: titulo, id: `acceso:${it.to}`, titulo: it.label, icono: it.icon, dato: it.cifra ?? (it.contador || undefined), color: rubroDe(it.to), datos: { 'data-accesos-rapidos': '' }, nodo: <TarjetaAcceso acceso={it} grande={grande} /> }))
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
}

/**
 * Mensaje 121: reparte los colores de un grupo de tarjetas para que ninguna repita el de otra, se vean como se vean (en
 * cuadrícula o en pestañas). Solo por el orden de la pantalla: traer una al frente no cambia ninguno.
 */
function ConColores({ tarjetas, children }: { tarjetas: Tarjeta[]; children: ReactNode }) {
  const { db } = useApp()
  const { pathname } = useLocation()
  const colores = coloresDeGrupo(tarjetas.map((t) => ({ id: t.id, color: t.color || rubroDe(pathname), solida: (t.tono ?? 'solida') === 'solida' })), appearanceOf(db.meta), brandingOf(db.meta))
  return <ColoresGrupo.Provider value={colores}>{children}</ColoresGrupo.Provider>
}

/** Tarjetas que siempre van en cuadrícula (indicadores y sus listas), con los colores repartidos igual que en una pila. */
export function GrupoDeColores({ children }: { children: ReactNode }) {
  return <ConColores tarjetas={piezasDe(children, () => false)}>{children}</ConColores>
}

/** Columnas según el ancho que le queda al contenido, en rem como los cortes del Mensaje 98 (`medio` y `ancho`). */
const columnasPara = (e: HTMLElement, dos: number) => {
  const rem = e.clientWidth / parseFloat(getComputedStyle(document.documentElement).fontSize)
  return rem >= 76 ? 3 : rem >= dos ? 2 : 1
}

/**
 * Mensaje 118: las tarjetas de una pantalla como pestañas encimadas. La del frente va completa y las demás se asoman por
 * su borde superior, con su ícono, título y cifra. Con la opción apagada en Marca, los grupos se ven como antes.
 *
 * Mensaje 119: la primera activación de una tarjeta de atrás (dedo, cursor, teclado o lector de pantalla) solo la trae al
 * frente y lo anuncia; ya al frente, la tarjeta y sus botones abren lo de siempre. Todas siguen en la página y en su orden.
 *
 * Mensaje 122: la pestaña y la tarjeta al frente llevan arriba el mismo ícono y título, en el mismo lugar (Cabeza.tsx).
 *
 * Cada sección de la pantalla lleva su título (`titulo` aquí o en cada `Grupo`) y sus propias pestañas o carruseles.
 *
 * Mensaje 120: la escuela elige la vista. «Deslizables» las pone en un carrusel (Tira.tsx) y «Mixta» combina las dos.
 */
export function Pila({ nombre, titulo, dosColumnas = 42, className = '', children }: { nombre: string; titulo?: string; /** Ancho en rem desde el que caben dos pilas. */ dosColumnas?: number; className?: string; children: ReactNode }) {
  const acomodo = useAcomodo(nombre)
  const { session } = useApp()
  const { esencial, sencillo } = useVista()
  const { pathname } = useLocation()
  const clave = `${userKey(session)} ${pathname} ${nombre}`
  const todas = piezasDe(children, (ruta) => estaEnBarra(session, sencillo, ruta), titulo)
  const visibles = esencial ? todas.filter((t) => !t.extra) : todas
  // Si alcanza un color para cada una, «Ver todo» tampoco cambia ninguno; en listas más largas mandan las que están a la vista.
  return (
    <ConColores tarjetas={todas.length <= SIN_REPETIR ? todas : visibles}>
      {acomodo === 'normales' || visibles.length < 2 ? <>{titulo && visibles.length > 0 && <TituloSeccion className="mb-3">{titulo}</TituloSeccion>}{children}</> : <Pilas key={`${clave} ${acomodo}`} clave={clave} acomodo={acomodo} dosColumnas={dosColumnas} className={className} tarjetas={visibles} faltan={visibles.length < todas.length} />}
    </ConColores>
  )
}

function Pilas({ clave, acomodo, dosColumnas, className, tarjetas, faltan }: { clave: string; acomodo: Acomodo; dosColumnas: number; className: string; tarjetas: Tarjeta[]; faltan: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [columnas, setColumnas] = useState(() => columnasDe.get(clave) ?? 1)
  const [recientes, setRecientes] = useState(() => recientesDe(clave))
  useLayoutEffect(() => {
    const e = ref.current
    if (!e) return
    const medir = () => {
      const n = columnasPara(e, dosColumnas)
      columnasDe.set(clave, n)
      setColumnas(n)
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(e)
    return () => observador.disconnect()
  }, [clave, dosColumnas])
  const [anuncio, setAnuncio] = useState({ texto: '', posicion: '' })
  const traer = (id: string, abre: Abre, posicion = '') => {
    const titulo = tarjetas.find((t) => t.id === id)?.titulo ?? ''
    const texto = abre === 'una' ? `«${titulo}» ya está al frente. Actívala otra vez para abrirla.` : abre === 'varias' ? `«${titulo}» ya está al frente. Ya puedes usar sus enlaces y botones.` : `«${titulo}» ya está al frente.`
    setAnuncio({ texto, posicion })
    const lista = [id, ...recientes.filter((x) => x !== id)]
    recordarFrente(clave, lista)
    setRecientes(lista)
  }
  const enTira = acomodo === 'deslizables'
  const secciones = porSeccion(tarjetas)
  // Una sola sección usa todo el ancho, con una pila por columna; si hay varias, cada una va en su columna.
  const sola = secciones.length === 1
  return (
    <div ref={ref} className={`relative grid items-start gap-x-5 gap-y-7 ${className}`} style={{ gridTemplateColumns: `repeat(${enTira || sola ? 1 : Math.min(columnas, secciones.length)}, minmax(0, 1fr))` }} data-pilas>
      {secciones.map((s, i) => <Seccion key={s.titulo ?? i} titulo={s.titulo} tarjetas={s.tarjetas} enTira={enTira} columnas={sola ? columnas : 1} recientes={recientes} alTraer={traer} />)}
      <p role="status" className="sr-only" data-anuncio-pila>
        <span>{anuncio.texto}</span> <span>{anuncio.posicion}</span>
      </p>
      {/* Lo que espera a «Ver todo»: la marca mantiene visible ese botón. */}
      {faltan && <span data-extra="" />}
    </div>
  )
}

interface SeccionProps {
  titulo?: string
  tarjetas: Tarjeta[]
  enTira: boolean
  columnas: number
  recientes: string[]
  alTraer: (id: string, abre: Abre, posicion?: string) => void
}

/** Las tarjetas de una sección con su título arriba. Una lista larga se reparte en varias pilas o carruseles. */
function Seccion({ titulo, tarjetas, enTira, columnas, recientes, alTraer }: SeccionProps) {
  const id = useId()
  const tramos = enTira ? repartirTiras(tarjetas.length) : repartir(tarjetas.length, columnas)
  const inicios = tramos.map((_, i) => tramos.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <section aria-labelledby={titulo ? id : undefined} className="min-w-0" data-seccion-tarjetas>
      {titulo && <TituloSeccion id={id} className="mb-3">{titulo}</TituloSeccion>}
      <div className="grid items-start gap-5" style={{ gridTemplateColumns: `repeat(${enTira ? 1 : Math.min(columnas, tramos.length)}, minmax(0, 1fr))` }}>
        {tramos.map((n, i) => {
          const suyas = tarjetas.slice(inicios[i], inicios[i]! + n)
          // Una sola tarjeta no tiene a dónde deslizar: va completa y sin controles.
          return enTira && n > 1 ? (
            <Tira key={i} tarjetas={suyas} desde={inicios[i]!} total={tarjetas.length} recientes={recientes} etiqueta={titulo} alTraer={alTraer} />
          ) : (
            <Mazo key={i} tarjetas={suyas} recientes={recientes} alTraer={alTraer} />
          )
        })}
      </div>
    </section>
  )
}

/** La tarjeta entera es un enlace o un botón: es lo que se abre al tocarla. */
const ENTERA = 'a[href], button'

/**
 * Dos toques seguidos son para la misma tarjeta. Al pasar al frente, las pestañas se recorren y bajo el dedo queda otra: el
 * segundo toque traería esa. Aquí abre la que se acaba de traer o, si trae varios botones, no hace nada.
 */
function esperarSegundoToque(li: Element, x: number, y: number) {
  const segundo = (e: globalThis.MouseEvent) => {
    quitar()
    if (!e.detail || Math.hypot(e.clientX - x, e.clientY - y) > 30) return
    e.preventDefault()
    e.stopPropagation()
    const entera = li.querySelector('.pila-cuerpo')?.firstElementChild
    if (li.isConnected && entera instanceof HTMLElement && entera.matches(ENTERA)) entera.click()
  }
  const quitar = () => {
    window.clearTimeout(reloj)
    window.removeEventListener('click', segundo, true)
  }
  const reloj = window.setTimeout(quitar, 400)
  window.addEventListener('click', segundo, true)
}

/**
 * Dónde se ve el ícono de la cabeza de una tarjeta, asomada o al frente, y cuánto mide la tarjeta. El cursor levanta unos
 * pixeles la pestaña o la tarjeta: con el lugar del ícono, el movimiento arranca justo ahí y el título no brinca.
 */
const lugarDe = (li: Element) => ({
  top: ((li.querySelector(':scope > [data-pestana]') ?? li).querySelector('.caja-icono') ?? li).getBoundingClientRect().top,
  height: li.getBoundingClientRect().height,
})

/** Una pila. La del frente se dibuja al final (encima de todas); en la página, el orden no cambia. */
function Mazo({ tarjetas, recientes, alTraer }: { tarjetas: Tarjeta[]; recientes: string[]; alTraer: (id: string, abre: Abre) => void }) {
  const lista = useRef<HTMLUListElement>(null)
  const { conPuntero, alPresionar } = usePuntero()
  const soloInforma = useSoloInforman(lista, tarjetas)
  const antes = useRef<{ alturas: Map<Element, { top: number; height: number }>; mostrar: boolean } | null>(null)
  const frente = alFrente(tarjetas.map((t) => t.id), recientes)

  const traer = (id: string, li: Element) => {
    if (id === frente || !lista.current) return
    const abre = abreDe(li)
    antes.current = { alturas: new Map([...lista.current.children].map((e) => [e, lugarDe(e)])), mostrar: true }
    alTraer(id, abre)
  }

  // Cada tarjeta se desliza de donde estaba a su lugar nuevo, y la pantalla la sigue si su contenido queda fuera.
  useLayoutEffect(() => {
    const previo = antes.current
    antes.current = null
    if (!previo || !lista.current) return
    const quieto = sinMovimiento()
    for (const li of quieto ? [] : lista.current.children) {
      const a = previo.alturas.get(li)
      const b = lugarDe(li)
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

  const alTocar = (t: Tarjeta) => (e: MouseEvent) => {
    conPuntero.current = false
    // Con Ctrl, ⌘ o Mayús se sigue abriendo en otra pestaña del navegador: esta pantalla no cambia.
    if (t.id === frente || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    e.stopPropagation()
    if (e.detail > 0) esperarSegundoToque(e.currentTarget, e.clientX, e.clientY)
    traer(t.id, e.currentTarget)
  }
  const alTeclear = (t: Tarjeta) => (e: KeyboardEvent) => {
    conPuntero.current = false
    if (e.key !== 'Enter' && e.key !== ' ') return
    const enTarjeta = e.target === e.currentTarget
    // Dejar Enter apretado cuenta como una sola activación: no la trae y la abre de corrido.
    if (e.repeat && (enTarjeta || (e.target as Element).matches('a, button, summary'))) e.preventDefault()
    else if (enTarjeta) {
      e.preventDefault()
      traer(t.id, e.currentTarget)
    }
  }
  const alEnfocar = (t: Tarjeta) => (e: FocusEvent) => {
    // Con el dedo o el cursor, el frente cambia al soltar: si se moviera antes, el toque caería en otra tarjeta.
    if (conPuntero.current || t.id === frente || e.target === e.currentTarget) return
    // El foco en la tarjeta se ve en su pestaña y espera a que la activen. Si entra a algo que la pestaña tapa (otro
    // enlace de la tarjeta, un campo), la tarjeta pasa al frente para que se vea dónde está.
    if (e.target !== controlesDe(e.currentTarget)[0] || !e.target.matches('a, button, summary')) traer(t.id, e.currentTarget)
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
            onKeyDownCapture={alTeclear(t)}
            onFocus={alEnfocar(t)}
            data-pieza-pila={t.id}
            data-frente={detras ? undefined : ''}
            data-detras={detras ? '' : undefined}
            {...t.datos}
          >
            <EnPila.Provider value={t}>
              <div className="pila-cuerpo">{t.nodo}</div>
            </EnPila.Provider>
            {detras && <Pestana tarjeta={t} />}
          </li>
        )
      })}
    </ul>
  )
}

/** Lo que se asoma de una tarjeta de atrás. Repite su título y su cifra, así que el lector de pantalla se la salta. */
function Pestana({ tarjeta }: { tarjeta: Tarjeta }) {
  const color = useContext(ColoresGrupo)?.get(tarjeta.id) ?? ''
  return (
    <span aria-hidden="true" className={`pestana pointer-events-none relative flex items-center gap-3 ${color}`} data-pestana>
      <Renglon tarjeta={tarjeta} clase="pestana" />
    </span>
  )
}
