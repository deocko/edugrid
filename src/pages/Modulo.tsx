import { useCallback, useEffect, useRef, useState, type KeyboardEvent as KeyboardEventReact, type PointerEvent as PointerEventReact } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { MODULOS_PUBLICOS, capturaFuncion, rutaFuncion, rutaModulo } from '../lib/modulosPublicos'
import { AccionesPublicas, EncabezadoPublico, PiePublico } from './publico/MarcoPublico'

const BASE = import.meta.env.BASE_URL

/**
 * Imagen con respaldo: mismo patrón que IlustracionHeroe del inicio. Si el archivo falta o no carga, panel
 * provisional en el color del módulo con el isotipo, con la proporción indicada.
 */
function ImagenConRespaldo({ src, alt, proporcion, className, dato }: { src: string; alt: string; proporcion: string; className?: string; dato: string }) {
  const [falla, setFalla] = useState(false)
  if (falla)
    return (
      <div aria-hidden="true" className={`grid w-full place-items-center bg-[linear-gradient(135deg,#101d32_0%,var(--s)_100%)] ${proporcion}`} {...{ [dato]: 'provisional' }}>
        <Isotipo size={96} tone="invertida" />
      </div>
    )
  return <img src={src} alt={alt} onError={() => setFalla(true)} className={`block h-auto w-full ${className ?? ''}`} {...{ [dato]: 'imagen' }} />
}

type ModuloDatos = (typeof MODULOS_PUBLICOS)[number]

/**
 * Barra de las 4 funciones de un módulo (Mensaje 37): un solo renglón en forma de píldora, con divisores
 * delgados y cada función (ícono + nombre) como enlace a /modulo/:id/:funcion. La función actual va
 * destacada dentro de la barra. Si no caben en pantallas angostas, la barra se desplaza a lo ancho por dentro;
 * nunca se parte en botones sueltos.
 */
function BarraFunciones({ m, actual, etiqueta }: { m: ModuloDatos; actual?: string; etiqueta: string }) {
  const { t } = useIdioma()
  const T = t.inicio.modulos[m.id]
  return (
    <nav aria-label={etiqueta} className="min-w-0" data-barra-funciones>
      <ul className="flex w-full flex-nowrap items-stretch divide-x divide-white/20 overflow-x-auto rounded-3xl border border-white/25 bg-white/[0.06] p-1 sm:rounded-full shadow-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {m.funciones.map((f, i) => {
          const nombre = T.funciones[i]?.nombre ?? f.slug
          const esActual = f.slug === actual
          return (
            <li key={f.slug} className="flex flex-1 shrink-0 px-0.5">
              <Link
                to={rutaFuncion(m.id, f.slug)}
                aria-label={esActual ? undefined : t.inicio.modulos.verFuncion(nombre)}
                aria-current={esActual ? 'page' : undefined}
                className={`inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-[1.25rem] px-2 text-xs font-bold whitespace-nowrap no-underline transition sm:min-h-12 sm:flex-row sm:gap-2 sm:rounded-full sm:px-5 sm:text-base ${
                  esActual ? 'bg-white text-[#101d32]' : 'text-white hover:bg-white/10'
                }`}
                data-barra-funcion={f.slug}
              >
                <Icon name={f.icon} size={20} className={esActual ? 'text-[#101d32]' : 'text-[var(--s-dk)]'} />
                {nombre}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

const TOTAL = MODULOS_PUBLICOS.length
const UMBRAL_PX = 50
const DURACION_MS = 380
const circular = (i: number) => (i + TOTAL) % TOTAL
const sinMovimiento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Destino de una animación: a qué módulo va y por qué lado entra (1 = desde la derecha, -1 = desde la izquierda). */
type Destino = { indice: number; lado: 1 | -1 }

/**
 * Página pública de un módulo (Mensajes 36–38): /modulo/academico, /alumnos, /asistencia y /administracion.
 * La imagen es un carrusel circular (Académico → Alumnos → Asistencia → Administración): se desliza con el
 * dedo o arrastrando con el mouse (solo el gesto horizontal; el desplazamiento vertical sigue siendo de la
 * página), con flechas, puntos y las flechas del teclado. Al cambiar, navega a /modulo/:id (historial normal)
 * y la barra de funciones, el título y la descripción siguen al módulo. Sin avance automático.
 * Sin sesión ni AppShell. Un módulo que no existe regresa al inicio.
 */
export function Modulo() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const indice = MODULOS_PUBLICOS.findIndex((x) => x.id === id)

  // Arrastre en px (mientras el dedo o el mouse se mueve) y animación en curso.
  const [arrastre, setArrastre] = useState(0)
  const [destino, setDestino] = useState<Destino | null>(null)
  const [regresando, setRegresando] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const vista = useRef<HTMLDivElement>(null)
  const gesto = useRef<{ x: number; y: number; id: number; eje: 'h' | 'v' | null } | null>(null)
  const temporizador = useRef<number | undefined>(undefined)

  const terminar = useCallback(
    (d: Destino) => {
      window.clearTimeout(temporizador.current)
      const sig = MODULOS_PUBLICOS[d.indice]
      if (!sig) return
      setDestino(null)
      setArrastre(0)
      setAnuncio(I.modulos.posicion(I.tarjetas[sig.id], d.indice + 1, TOTAL))
      navigate(rutaModulo(sig.id))
    },
    [I, navigate],
  )

  /** Cambia al módulo `nuevo` animando desde el lado indicado (o sin animación si se pidió menos movimiento). */
  const ir = useCallback(
    (nuevo: number, lado: 1 | -1) => {
      if (indice < 0 || destino) return
      const d: Destino = { indice: circular(nuevo), lado }
      if (d.indice === indice) return
      if (sinMovimiento()) return terminar(d)
      setRegresando(false)
      setDestino(d)
      // Por si el navegador no dispara transitionend (pestaña oculta, etc.).
      temporizador.current = window.setTimeout(() => terminar(d), DURACION_MS + 200)
    },
    [indice, destino, terminar],
  )
  const anterior = useCallback(() => ir(indice - 1, -1), [ir, indice])
  const siguiente = useCallback(() => ir(indice + 1, 1), [ir, indice])

  useEffect(() => () => window.clearTimeout(temporizador.current), [])

  // Flechas del teclado en cualquier parte de la página (salvo dentro de un campo de texto).
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); anterior() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); siguiente() }
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [anterior, siguiente])

  if (indice < 0) return <Navigate to="/" replace />
  const m = MODULOS_PUBLICOS[indice]!
  const T = I.modulos[m.id]
  const nombre = I.tarjetas[m.id]

  // Tres casillas: izquierda, actual y derecha. Durante una animación, la casilla del lado de entrada
  // muestra el módulo destino (así funcionan igual los puntos que saltan a un módulo no contiguo).
  const izq = destino?.lado === -1 ? destino.indice : circular(indice - 1)
  const der = destino?.lado === 1 ? destino.indice : circular(indice + 1)
  const casillas = [izq, indice, der]
  const posicion = destino ? (destino.lado === 1 ? '-200%' : '0%') : `calc(-100% + ${arrastre}px)`
  const animando = destino !== null || regresando

  const alBajar = (e: PointerEventReact<HTMLDivElement>) => {
    if (destino || (e.pointerType === 'mouse' && e.button !== 0)) return
    gesto.current = { x: e.clientX, y: e.clientY, id: e.pointerId, eje: null }
    setRegresando(false)
  }
  const alMover = (e: PointerEventReact<HTMLDivElement>) => {
    const g = gesto.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.eje) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      g.eje = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'
      if (g.eje === 'h') e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (g.eje === 'h') setArrastre(dx)
  }
  const alSoltar = (e: PointerEventReact<HTMLDivElement>) => {
    const g = gesto.current
    gesto.current = null
    if (!g || g.id !== e.pointerId || g.eje !== 'h') return
    const dx = e.clientX - g.x
    const ancho = vista.current?.clientWidth ?? 1
    if (Math.abs(dx) >= Math.min(UMBRAL_PX, ancho * 0.2)) {
      if (dx < 0) siguiente()
      else anterior()
    } else {
      // No llegó al mínimo: la imagen regresa a su lugar.
      setRegresando(true)
      setArrastre(0)
    }
  }
  const alTeclaRegion = (e: KeyboardEventReact<HTMLElement>) => {
    if (e.key === 'Home') { e.preventDefault(); ir(0, -1) }
    if (e.key === 'End') { e.preventDefault(); ir(TOTAL - 1, 1) }
  }

  // Escritorio: flechas a los lados de la imagen, a media altura. Celular: pequeñas, junto a los puntos
  // (debajo de la imagen) para no tapar el texto de la ilustración.
  const flecha = 'absolute top-1/2 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-white/60 bg-[#101d32]/70 text-white shadow-lg backdrop-blur-sm transition hover:bg-[#101d32]/90 focus-visible:outline-white sm:grid'
  const flechaCelular = 'grid size-9 place-items-center rounded-full border border-white/40 text-white/90 transition hover:bg-white/10 focus-visible:outline-white sm:hidden'

  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={`${m.color} acceso flex min-h-dvh flex-col bg-bg`} data-modulo-publico={m.id}>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1 bg-nav">
        <h1 className="sr-only">{nombre}</h1>
        <p className="sr-only">{T.descripcion}</p>
        <section
          className="pb-2 sm:px-6 sm:pt-8"
          aria-roledescription="carrusel"
          aria-label={I.modulos.carrusel}
          aria-describedby="carrusel-ayuda"
          onKeyDown={alTeclaRegion}
          data-carrusel
        >
          <p id="carrusel-ayuda" className="sr-only">{I.modulos.carruselAyuda}</p>
          <p className="sr-only" aria-live="polite" aria-atomic="true" data-carrusel-anuncio>{anuncio}</p>
          <div className="relative mx-auto max-w-5xl">
            <div
              ref={vista}
              className="cursor-grab touch-pan-y overflow-hidden select-none active:cursor-grabbing sm:rounded-2xl sm:shadow-xl"
              onPointerDown={alBajar}
              onPointerMove={alMover}
              onPointerUp={alSoltar}
              onPointerCancel={alSoltar}
              data-carrusel-vista
            >
              <div
                className="flex"
                style={{
                  transform: `translateX(${posicion})`,
                  transition: animando ? `transform ${DURACION_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)` : 'none',
                }}
                onTransitionEnd={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (destino) terminar(destino)
                  else setRegresando(false)
                }}
                data-carrusel-pista
              >
                {casillas.map((i, k) => {
                  const x = MODULOS_PUBLICOS[i]!
                  const actual = k === 1
                  return (
                    <div
                      key={x.id}
                      className={`${x.color} w-full shrink-0`}
                      role="group"
                      aria-roledescription="diapositiva"
                      aria-label={I.modulos.posicion(I.tarjetas[x.id], i + 1, TOTAL)}
                      aria-hidden={actual ? undefined : true}
                      data-carrusel-diapositiva={actual ? x.id : undefined}
                    >
                      <div className="aspect-[1.93] w-full overflow-hidden" draggable={false} onDragStart={(e) => e.preventDefault()}>
                        <ImagenConRespaldo
                          key={x.id}
                          src={`${BASE}${x.imagen}`}
                          alt={actual ? I.modulos[x.id].imagen : ''}
                          proporcion="h-full"
                          className="pointer-events-none h-full object-cover"
                          dato={actual ? 'data-modulo-imagen' : 'data-carrusel-imagen'}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
            <button type="button" onClick={anterior} aria-label={I.modulos.anterior} className={`${flecha} -left-6`} data-carrusel-anterior>
              <Icon name="izquierda" size={20} />
            </button>
            <button type="button" onClick={siguiente} aria-label={I.modulos.siguiente} className={`${flecha} -right-6`} data-carrusel-siguiente>
              <Icon name="derecha" size={20} />
            </button>
          </div>

          {/* Puntos: uno por módulo, el actual marcado. */}
          <div className="mt-3 flex items-center justify-center gap-3 px-4">
            <button type="button" onClick={anterior} aria-label={I.modulos.anterior} className={flechaCelular} data-carrusel-anterior-celular>
              <Icon name="izquierda" size={18} />
            </button>
            <ul className="flex justify-center gap-1" data-carrusel-puntos>
              {MODULOS_PUBLICOS.map((x, i) => {
                const esActual = i === indice
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => ir(i, i > indice ? 1 : -1)}
                      aria-label={I.modulos.irA(I.tarjetas[x.id])}
                      aria-current={esActual ? 'true' : undefined}
                      className="grid size-7 place-items-center rounded-full focus-visible:outline-white"
                      data-carrusel-punto={x.id}
                    >
                      <span aria-hidden="true" className={`block h-2.5 rounded-full transition-all ${esActual ? 'w-7 bg-[var(--s-dk)]' : 'w-2.5 bg-white/55 hover:bg-white'}`} />
                    </button>
                  </li>
                )
              })}
            </ul>
            <button type="button" onClick={siguiente} aria-label={I.modulos.siguiente} className={flechaCelular} data-carrusel-siguiente-celular>
              <Icon name="derecha" size={18} />
            </button>
          </div>

          {/* Las 4 funciones del módulo actual, en una barra real debajo de la imagen. */}
          <div className="mx-auto mt-3 max-w-5xl px-4 sm:px-0">
            <BarraFunciones m={m} etiqueta={nombre} />
          </div>
        </section>
        <AccionesPublicas />
      </main>

      <PiePublico />
    </div>
  )
}

/**
 * Página de una función de un módulo (/modulo/:id/:funcion): nombre, para qué sirve y una captura real de la
 * demo en una pantalla en perspectiva (3D), con enlaces a las otras funciones del módulo y de regreso a él.
 * Una función que no existe regresa a la página del módulo.
 */
export function FuncionModulo() {
  const { id, funcion } = useParams()
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const m = MODULOS_PUBLICOS.find((x) => x.id === id)
  if (!m) return <Navigate to="/" replace />
  const i = m.funciones.findIndex((f) => f.slug === funcion)
  const f = m.funciones[i]
  const T = I.modulos[m.id]
  const texto = T.funciones[i]
  if (!f || !texto) return <Navigate to={rutaModulo(m.id)} replace />
  const nombreModulo = I.tarjetas[m.id]
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={`${m.color} acceso flex min-h-dvh flex-col bg-bg`} data-funcion-publica={`${m.id}/${f.slug}`}>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1 bg-nav">
        <section className="relative overflow-hidden text-white" aria-labelledby="funcion-titulo">
          {/* Resplandor en el color del módulo detrás de la pantalla. */}
          <div aria-hidden="true" className="pointer-events-none absolute -top-24 right-[-10%] h-[36rem] w-[36rem] rounded-full bg-[var(--s-dk)] opacity-25 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 pt-3 sm:px-6">
            <Link
              to={rutaModulo(m.id)}
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold text-white/85 no-underline hover:bg-white/10 hover:text-white"
              data-funcion-volver
            >
              <Icon name="izquierda" size={14} />
              {I.modulos.volverModulo(nombreModulo)}
            </Link>
          </div>
          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pt-3 pb-6 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-12 lg:pt-6 lg:pb-10">
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-wide text-[var(--s-dk)] uppercase">{nombreModulo}</p>
              <h1 id="funcion-titulo" className="mt-1 text-4xl font-extrabold break-words text-white sm:text-5xl">{texto.nombre}</h1>
              <span aria-hidden="true" className="mt-3 block h-1.5 w-24 rounded-full bg-[var(--s-dk)]" />
              <p className="mt-5 text-lg leading-relaxed text-white/90 sm:text-xl" data-funcion-texto>{texto.texto}</p>
            </div>

            {/* Captura real de la demo en una pantalla en perspectiva. */}
            <figure className="min-w-0 [perspective:1800px]">
              <div className="rounded-2xl border border-white/20 bg-[#0b1526] p-2 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] transition-transform duration-500 [transform:rotateY(-7deg)_rotateX(4deg)] hover:[transform:rotateY(0deg)_rotateX(0deg)] sm:p-3 lg:[transform:rotateY(-14deg)_rotateX(6deg)]">
                <div aria-hidden="true" className="flex gap-1.5 px-1 pb-2">
                  <span className="size-2.5 rounded-full bg-[#35c5d9]" />
                  <span className="size-2.5 rounded-full bg-[#5fcf8f]" />
                  <span className="size-2.5 rounded-full bg-[#1769d2]" />
                </div>
                <div className="overflow-hidden rounded-lg">
                  <ImagenConRespaldo
                    key={`${m.id}/${f.slug}`}
                    src={`${BASE}${capturaFuncion(m.id, f.slug)}`}
                    alt={I.modulos.capturaDe(texto.captura)}
                    proporcion="aspect-[16/10]"
                    dato="data-funcion-captura"
                  />
                </div>
              </div>
              <div aria-hidden="true" className="mx-auto mt-4 h-4 w-3/4 rounded-[50%] bg-black/40 blur-md" />
              <figcaption className="mt-2 text-center text-sm text-white/80">{I.modulos.capturaNota}</figcaption>
            </figure>
          </div>
          {/* Las 4 funciones del módulo en una sola barra, con la actual destacada. */}
          <div className="relative mx-auto max-w-5xl px-4 pb-10 sm:px-6">
            <BarraFunciones m={m} actual={f.slug} etiqueta={I.modulos.otrasFunciones} />
          </div>
        </section>
        <AccionesPublicas />
      </main>

      <PiePublico />
    </div>
  )
}
