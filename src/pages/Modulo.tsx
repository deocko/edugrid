import { useCallback, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { useDescripcionPagina, useTituloPagina } from '../lib/titulo'
import { ANCHOS_MODULO, MODULOS_PUBLICOS, capturaFuncion, rutaFuncion, rutaModulo, srcsetWebp } from '../lib/modulosPublicos'
import { PistaCarrusel } from './publico/Carrusel'
import { FLECHA_CELULAR, FLECHA_LADO, useCarrusel } from './publico/useCarrusel'
import { AccionesPublicas, EncabezadoPublico, PiePublico } from './publico/MarcoPublico'
import { descripcionPublica } from '../lib/paginasPublicas'

const BASE = import.meta.env.BASE_URL

/** Versiones WebP de una imagen (Mensaje 39) y qué tan ancha se muestra, para que el navegador elija. */
type Fuente = { srcSet: string; sizes: string }

/**
 * Imagen con respaldo: mismo patrón que IlustracionHeroe del inicio. Con `fuente`, sirve WebP en varios anchos
 * y deja el JPG como respaldo (`<picture>`). Si el archivo falta o no carga, panel provisional en el color del
 * módulo con el isotipo, con la proporción indicada.
 */
function ImagenConRespaldo({ src, alt, proporcion, className, dato, fuente }: { src: string; alt: string; proporcion: string; className?: string; dato: string; fuente?: Fuente }) {
  const [falla, setFalla] = useState(false)
  if (falla)
    return (
      <div aria-hidden="true" className={`grid w-full place-items-center bg-[linear-gradient(135deg,#101d32_0%,var(--s)_100%)] ${proporcion}`} {...{ [dato]: 'provisional' }}>
        <Isotipo size={96} tone="invertida" />
      </div>
    )
  const img = <img src={src} alt={alt} onError={() => setFalla(true)} draggable={false} className={`block h-auto w-full ${className ?? ''}`} {...{ [dato]: 'imagen' }} />
  if (!fuente) return img
  return (
    <picture className="contents">
      <source type="image/webp" srcSet={fuente.srcSet} sizes={fuente.sizes} />
      {img}
    </picture>
  )
}

/** Ancho con el que se ve la imagen del módulo: toda la pantalla en celular, hasta 1024 px (max-w-5xl) en escritorio. */
const SIZES_MODULO = '(min-width: 1072px) 1024px, (min-width: 640px) calc(100vw - 48px), 100vw'

type ModuloDatos = (typeof MODULOS_PUBLICOS)[number]

/**
 * Barra de las 4 funciones de un módulo (Mensaje 37): un solo renglón en forma de píldora, con divisores
 * delgados y cada función (ícono + nombre) como enlace a /modulo/:id/:funcion. La función actual va
 * destacada dentro de la barra. Si no caben en pantallas angostas, la barra se desplaza a lo ancho por dentro;
 * nunca se parte en botones sueltos. Modo claro: píldora blanca con texto oscuro (Mensaje 39).
 */
function BarraFunciones({ m, actual, etiqueta }: { m: ModuloDatos; actual?: string; etiqueta: string }) {
  const { t } = useIdioma()
  const T = t.inicio.modulos[m.id]
  return (
    <nav aria-label={etiqueta} className="min-w-0" data-barra-funciones>
      <ul className="flex w-full flex-nowrap items-stretch divide-x divide-line overflow-x-auto rounded-3xl border border-line bg-surface p-1 shadow-lg [scrollbar-width:none] sm:rounded-full dark:divide-white/20 dark:border-white/25 dark:bg-white/[0.06] [&::-webkit-scrollbar]:hidden">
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
                  esActual ? 'bg-[#101d32] text-white dark:bg-white dark:text-[#101d32]' : 'text-heading hover:bg-surface-2 dark:text-white dark:hover:bg-white/10'
                }`}
                data-barra-funcion={f.slug}
              >
                <Icon name={f.icon} size={20} className={esActual ? 'text-white dark:text-[#101d32]' : 'text-[var(--s-ink)] dark:text-[var(--s-dk)]'} />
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
  const [anuncio, setAnuncio] = useState('')

  const alLlegar = useCallback(
    (i: number) => {
      const sig = MODULOS_PUBLICOS[i]
      if (!sig) return
      setAnuncio(I.modulos.posicion(I.tarjetas[sig.id], i + 1, TOTAL))
      navigate(rutaModulo(sig.id), { state: { carrusel: true } })
    },
    [I, navigate],
  )
  const c = useCarrusel({ total: TOTAL, indice, alLlegar })
  useTituloPagina(indice >= 0 ? I.tarjetas[MODULOS_PUBLICOS[indice]!.id] : null)
  useDescripcionPagina(indice >= 0 ? descripcionPublica(rutaModulo(MODULOS_PUBLICOS[indice]!.id)) : null)

  if (indice < 0) return <Navigate to="/" replace />
  const m = MODULOS_PUBLICOS[indice]!
  const T = I.modulos[m.id]
  const nombre = I.tarjetas[m.id]

  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={`${m.color} acceso flex min-h-dvh flex-col bg-bg`} data-modulo-publico={m.id}>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1 bg-bg dark:bg-nav">
        <h1 className="sr-only">{nombre}</h1>
        <p className="sr-only">{T.descripcion}</p>
        <section
          className="pb-2 sm:px-6 sm:pt-8"
          aria-roledescription="carrusel"
          aria-label={I.modulos.carrusel}
          aria-describedby="carrusel-ayuda"
          onKeyDown={c.alTeclaRegion}
          data-carrusel
        >
          <p id="carrusel-ayuda" className="sr-only">{I.modulos.carruselAyuda}</p>
          <p className="sr-only" aria-live="polite" aria-atomic="true" data-carrusel-anuncio>{anuncio}</p>
          <div className="relative mx-auto max-w-5xl">
            <PistaCarrusel
              c={c}
              className="sm:rounded-2xl sm:shadow-xl"
              clave={(i) => MODULOS_PUBLICOS[i]!.id}
              diapositiva={(i, actual) => {
                const x = MODULOS_PUBLICOS[i]!
                return (
                  <div
                    className={`${x.color} w-full shrink-0`}
                    role="group"
                    aria-roledescription="diapositiva"
                    aria-label={I.modulos.posicion(I.tarjetas[x.id], i + 1, TOTAL)}
                    aria-hidden={actual ? undefined : true}
                    data-carrusel-diapositiva={actual ? x.id : undefined}
                  >
                    <div className="aspect-[1.93] w-full overflow-hidden" onDragStart={(e) => e.preventDefault()}>
                      <ImagenConRespaldo
                        key={x.id}
                        src={`${BASE}${x.imagen}`}
                        fuente={{ srcSet: srcsetWebp(x.imagen, ANCHOS_MODULO), sizes: SIZES_MODULO }}
                        alt={actual ? I.modulos[x.id].imagen : ''}
                        proporcion="h-full"
                        className="pointer-events-none h-full object-cover"
                        dato={actual ? 'data-modulo-imagen' : 'data-carrusel-imagen'}
                      />
                    </div>
                  </div>
                )
              }}
            />
            <button type="button" onClick={c.anterior} aria-label={I.modulos.anterior} className={`${FLECHA_LADO} -left-6`} data-carrusel-anterior>
              <Icon name="izquierda" size={20} />
            </button>
            <button type="button" onClick={c.siguiente} aria-label={I.modulos.siguiente} className={`${FLECHA_LADO} -right-6`} data-carrusel-siguiente>
              <Icon name="derecha" size={20} />
            </button>
          </div>

          {/* Puntos: uno por módulo, el actual marcado. En celular, las flechas van junto a ellos. */}
          <div className="mt-3 flex items-center justify-center gap-3 px-4">
            <button type="button" onClick={c.anterior} aria-label={I.modulos.anterior} className={FLECHA_CELULAR} data-carrusel-anterior-celular>
              <Icon name="izquierda" size={18} />
            </button>
            <ul className="flex justify-center gap-1" data-carrusel-puntos>
              {MODULOS_PUBLICOS.map((x, i) => {
                const esActual = i === indice
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => c.ir(i, i > indice ? 1 : -1)}
                      aria-label={I.modulos.irA(I.tarjetas[x.id])}
                      aria-current={esActual ? 'true' : undefined}
                      className="grid size-7 place-items-center rounded-full focus-visible:outline-heading dark:focus-visible:outline-white"
                      data-carrusel-punto={x.id}
                    >
                      <span
                        aria-hidden="true"
                        className={`block h-2.5 rounded-full transition-all ${
                          esActual ? 'w-7 bg-[var(--s-ink)] dark:bg-[var(--s-dk)]' : 'w-2.5 bg-[#7b8798] hover:bg-heading dark:bg-white/55 dark:hover:bg-white'
                        }`}
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
            <button type="button" onClick={c.siguiente} aria-label={I.modulos.siguiente} className={FLECHA_CELULAR} data-carrusel-siguiente-celular>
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
 * La captura se desliza (Mensaje 39, mismo carrusel que los módulos) a la función anterior o siguiente del
 * mismo módulo, en el orden de la barra y en círculo; con flechas y con las del teclado, sin puntos.
 * Una función que no existe regresa a la página del módulo.
 */
export function FuncionModulo() {
  const { id, funcion } = useParams()
  const navigate = useNavigate()
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const m = MODULOS_PUBLICOS.find((x) => x.id === id)
  const i = m ? m.funciones.findIndex((f) => f.slug === funcion) : -1
  const [anuncio, setAnuncio] = useState('')

  const alLlegar = useCallback(
    (n: number) => {
      const sig = m?.funciones[n]
      if (!m || !sig) return
      setAnuncio(I.modulos.posicionFuncion(I.modulos[m.id].funciones[n]?.nombre ?? sig.slug, n + 1, m.funciones.length))
      navigate(rutaFuncion(m.id, sig.slug), { state: { carrusel: true } })
    },
    [I, m, navigate],
  )
  const c = useCarrusel({ total: m?.funciones.length ?? 1, indice: i, alLlegar })
  const nombreFuncion = m && i >= 0 ? I.modulos[m.id].funciones[i]?.nombre : undefined
  useTituloPagina(m && nombreFuncion ? `${nombreFuncion} · ${I.tarjetas[m.id]}` : null)

  if (!m) return <Navigate to="/" replace />
  const f = m.funciones[i]
  const T = I.modulos[m.id]
  const texto = T.funciones[i]
  if (!f || !texto) return <Navigate to={rutaModulo(m.id)} replace />
  const nombreModulo = I.tarjetas[m.id]
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={`${m.color} acceso flex min-h-dvh flex-col bg-bg`} data-funcion-publica={`${m.id}/${f.slug}`}>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1 bg-bg dark:bg-nav">
        <section className="relative overflow-hidden text-ink dark:text-white" aria-labelledby="funcion-titulo">
          {/* Resplandor en el color del módulo detrás de la pantalla. */}
          <div aria-hidden="true" className="pointer-events-none absolute -top-24 right-[-10%] h-[36rem] w-[36rem] rounded-full bg-[var(--s)] opacity-20 blur-3xl dark:bg-[var(--s-dk)] dark:opacity-25" />
          <div className="relative mx-auto max-w-7xl px-4 pt-3 sm:px-6">
            <Link
              to={rutaModulo(m.id)}
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-xs font-semibold text-ink no-underline hover:bg-surface-2 hover:text-heading dark:text-white/85 dark:hover:bg-white/10 dark:hover:text-white"
              data-funcion-volver
            >
              <Icon name="izquierda" size={14} />
              {I.modulos.volverModulo(nombreModulo)}
            </Link>
          </div>
          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pt-3 pb-6 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-12 lg:pt-6 lg:pb-10">
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-wide text-[var(--s-ink)] uppercase dark:text-[var(--s-dk)]">{nombreModulo}</p>
              <h1 id="funcion-titulo" className="mt-1 text-4xl font-extrabold break-words text-heading sm:text-5xl dark:text-white">{texto.nombre}</h1>
              <span aria-hidden="true" className="mt-3 block h-1.5 w-24 rounded-full bg-[var(--s)] dark:bg-[var(--s-dk)]" />
              <p className="mt-5 text-lg leading-relaxed text-ink sm:text-xl dark:text-white/90" data-funcion-texto>{texto.texto}</p>
            </div>

            {/* Captura real de la demo en una pantalla en perspectiva; se desliza a la función anterior o siguiente. */}
            <figure
              className="min-w-0"
              aria-roledescription="carrusel"
              aria-label={I.modulos.carruselFunciones(nombreModulo)}
              aria-describedby="carrusel-ayuda"
              onKeyDown={c.alTeclaRegion}
              data-carrusel
            >
              <p id="carrusel-ayuda" className="sr-only">{I.modulos.carruselFuncionesAyuda}</p>
              <p className="sr-only" aria-live="polite" aria-atomic="true" data-carrusel-anuncio>{anuncio}</p>
              <div className="relative [perspective:1800px]">
                <div className="rounded-2xl border border-white/20 bg-[#0b1526] p-2 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] transition-transform duration-500 [transform:rotateY(-7deg)_rotateX(4deg)] hover:[transform:rotateY(0deg)_rotateX(0deg)] sm:p-3 lg:[transform:rotateY(-14deg)_rotateX(6deg)]">
                  <div aria-hidden="true" className="flex gap-1.5 px-1 pb-2">
                    <span className="size-2.5 rounded-full bg-[#35c5d9]" />
                    <span className="size-2.5 rounded-full bg-[#5fcf8f]" />
                    <span className="size-2.5 rounded-full bg-[#1769d2]" />
                  </div>
                  <PistaCarrusel
                    c={c}
                    className="rounded-lg"
                    clave={(n) => m.funciones[n]!.slug}
                    diapositiva={(n, actual) => {
                      const x = m.funciones[n]!
                      const tx = T.funciones[n]
                      return (
                        <div
                          className="aspect-[16/10] w-full shrink-0 overflow-hidden"
                          role="group"
                          aria-roledescription="diapositiva"
                          aria-label={I.modulos.posicionFuncion(tx?.nombre ?? x.slug, n + 1, m.funciones.length)}
                          aria-hidden={actual ? undefined : true}
                          data-carrusel-diapositiva={actual ? x.slug : undefined}
                          onDragStart={(e) => e.preventDefault()}
                        >
                          <ImagenConRespaldo
                            key={x.slug}
                            src={`${BASE}${capturaFuncion(m.id, x.slug)}`}
                            alt={actual && tx ? I.modulos.capturaDe(tx.captura) : ''}
                            proporcion="h-full"
                            className="pointer-events-none h-full object-cover"
                            dato={actual ? 'data-funcion-captura' : 'data-carrusel-imagen'}
                          />
                        </div>
                      )
                    }}
                  />
                </div>
                <button type="button" onClick={c.anterior} aria-label={I.modulos.funcionAnterior} className={`${FLECHA_LADO} -left-4 lg:-left-6`} data-carrusel-anterior>
                  <Icon name="izquierda" size={20} />
                </button>
                <button type="button" onClick={c.siguiente} aria-label={I.modulos.funcionSiguiente} className={`${FLECHA_LADO} -right-3`} data-carrusel-siguiente>
                  <Icon name="derecha" size={20} />
                </button>
              </div>
              <div aria-hidden="true" className="mx-auto mt-4 h-4 w-3/4 rounded-[50%] bg-black/20 blur-md dark:bg-black/40" />
              {/* Celular: flechas discretas a los lados de la nota. */}
              <div className="mt-2 flex items-center justify-center gap-3">
                <button type="button" onClick={c.anterior} aria-label={I.modulos.funcionAnterior} className={FLECHA_CELULAR} data-carrusel-anterior-celular>
                  <Icon name="izquierda" size={18} />
                </button>
                <figcaption className="text-center text-sm text-muted dark:text-white/80">{I.modulos.capturaNota}</figcaption>
                <button type="button" onClick={c.siguiente} aria-label={I.modulos.funcionSiguiente} className={FLECHA_CELULAR} data-carrusel-siguiente-celular>
                  <Icon name="derecha" size={18} />
                </button>
              </div>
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
