import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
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

/**
 * Página pública de un módulo (Mensaje 36): /modulo/academico, /alumnos, /asistencia y /administracion.
 * Solo la imagen principal (sin marco blanco) con sus botones dibujados hechos enlaces reales: el «Inicio» de
 * la esquina regresa a / y cada función de la barra abre su página (/modulo/:id/:funcion). Sin sesión ni
 * AppShell, con el encabezado, las acciones y el pie del inicio. Un módulo que no existe regresa al inicio.
 */
export function Modulo() {
  const { id } = useParams()
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const m = MODULOS_PUBLICOS.find((x) => x.id === id)
  if (!m) return <Navigate to="/" replace />
  const T = I.modulos[m.id]
  const nombre = I.tarjetas[m.id]
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={`${m.color} acceso flex min-h-dvh flex-col bg-bg`} data-modulo-publico={m.id}>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1 bg-nav">
        <h1 className="sr-only">{nombre}</h1>
        <p className="sr-only">{T.descripcion}</p>
        <section className="pb-2 sm:px-6 sm:pt-8" aria-label={nombre}>
          <div className="mx-auto max-w-5xl overflow-hidden sm:rounded-2xl sm:shadow-xl">
            <ImagenConRespaldo key={m.id} src={`${BASE}${m.imagen}`} alt={T.imagen} proporcion="aspect-[2/1]" dato="data-modulo-imagen" />
          </div>
          {/* Las 4 funciones del módulo, en una barra real debajo de la imagen. */}
          <div className="mx-auto mt-4 max-w-5xl px-4 sm:mt-5 sm:px-0">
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
