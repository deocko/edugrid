import { useState } from 'react'
import { Link } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { ANCHOS_HEROE, BOTON_PUBLICO, MODULOS_PUBLICOS, rutaModulo, srcsetWebp } from '../lib/modulosPublicos'
import { EncabezadoPublico, PiePublico } from './publico/MarcoPublico'
import { PreguntasFrecuentes } from './publico/PreguntasFrecuentes'
import { useTituloPagina } from '../lib/titulo'

/** Las 4 tarjetas de «En 1 plataforma» (ícono y color de cada una); cada una abre su página de información (Mensaje 36). */
const TARJETAS = MODULOS_PUBLICOS

const HEROE = `${import.meta.env.BASE_URL}inicio-hero.png`
/** Mensaje 96: en celular, la misma ilustración a 1536 px en AVIF (2 píxeles por punto): 98 KB en lugar de 440. */
const HEROE_MOVIL = `${import.meta.env.BASE_URL}inicio-hero-movil.avif`

/**
 * Ilustración del héroe (public/inicio-hero.png, ilustración original de Diego). Mensaje 39: WebP en alta
 * calidad en varios anchos (el navegador elige según la pantalla) y el PNG como respaldo.
 * Mensaje 96: loading="lazy" porque el HTML de la portada viaja en todas las direcciones con «#»: así, oculta, no se
 * descarga. En la portada public/tema.js la pide por adelantado.
 * Si el archivo falta o no carga, queda un panel provisional con el degradado de la marca y el isotipo.
 */
function IlustracionHeroe({ alt }: { alt: string }) {
  const [falla, setFalla] = useState(false)
  if (falla)
    return (
      <div aria-hidden="true" className="grid h-full w-full place-items-center bg-[linear-gradient(135deg,#101d32_0%,#1769d2_58%,#35c5d9_100%)]" data-heroe-ilustracion="provisional">
        <Isotipo size={110} tone="invertida" />
      </div>
    )
  return (
    <picture className="contents">
      <source type="image/avif" media="(max-width: 639px)" srcSet={HEROE_MOVIL} />
      <source type="image/webp" srcSet={srcsetWebp('inicio-hero.png', ANCHOS_HEROE)} sizes="(max-width: 639px) 768px, 100vw" />
      <img src={HEROE} alt={alt} loading="lazy" fetchPriority="high" onError={() => setFalla(true)} className="h-full w-full object-cover object-[50%_40%]" data-heroe-ilustracion="imagen" />
    </picture>
  )
}

/**
 * Página de inicio pública de edugrid.mx (Mensaje 35; rediseño del Mensaje 44: titular visible, tarjetas con
 * descripción de una línea y flecha). Solo en el dominio sin escuela y sin sesión; «Iniciar sesión» → /iniciar-sesion, «Prueba 30 días gratis» → /registro-escuela y
 * «Acceder a la demostración» → /demo (Mensaje 62).
 */
export function Inicio() {
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const boton = BOTON_PUBLICO
  useTituloPagina(I.tituloPestana, true)
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso flex min-h-dvh flex-col bg-bg" data-inicio-publico>
      <EncabezadoPublico />

      <main id="contenido" className="flex-1">
        <section className="relative" aria-labelledby="inicio-titulo">
          <div className="h-64 w-full overflow-hidden bg-nav sm:h-auto sm:aspect-[2172/724] sm:max-h-[32rem] sm:min-h-72">
            <IlustracionHeroe alt={I.ilustracion} />
          </div>
          {/* Mensaje 44: propuesta de valor visible con su rayita turquesa; los botones siguen debajo del titular. */}
          <div className="relative z-10 bg-bg px-4 pt-6 pb-2 text-center sm:-mt-10 sm:rounded-t-[50%_2.5rem] sm:px-6 sm:pt-10" data-inicio-heroe>
            <h1 id="inicio-titulo" className="text-3xl leading-tight font-extrabold text-balance text-heading sm:text-5xl">
              <span className="text-[#0a7480] dark:text-[#4fd0e0]" data-inicio-resaltado>{I.tituloResaltado}</span> {I.tituloResto}
            </h1>
            <span aria-hidden="true" className="mx-auto mt-3 block h-1.5 w-20 rounded-full bg-[#0e8fa0] dark:bg-[#35c5d9]" data-inicio-acento />
            <p className="mx-auto mt-4 max-w-2xl text-base leading-snug text-balance text-ink sm:text-xl" data-inicio-subtitulo>{I.subtitulo}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link to="/registro-escuela" className={`${boton} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`}>
                {I.explorar}
                <Icon name="flecha" size={20} />
              </Link>
              <Link to="/demo" className={`${boton} border-2 border-[#101d32] bg-[#101d32] text-white hover:bg-[#1b2d4a] dark:border-white`}>
                <Icon name="reproducir" size={22} />
                {I.demo}
              </Link>
            </div>
            {/* Mensaje 71: precios públicos a la vista desde el inicio. */}
            <Link to="/precios" className="mt-4 inline-flex min-h-11 items-center gap-1.5 font-bold text-link underline" data-inicio-precios>
              {t.precios.enlaceRegistro}
              <Icon name="derecha" size={18} />
            </Link>
          </div>
        </section>

        <section className="bg-bg" aria-labelledby="inicio-franja">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:pt-10 sm:pb-14">
            <h2 id="inicio-franja" className="mb-6 flex items-center justify-center gap-4 text-center text-3xl font-extrabold text-heading sm:text-4xl">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-[#0e8fa0] sm:w-24 dark:bg-[#35c5d9]" />
              <span>
                {I.franjaAntes} <span className="text-[#0a7480] dark:text-[#4fd0e0]">{I.franjaResaltado}</span>
              </span>
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-[#0e8fa0] sm:w-24 dark:bg-[#35c5d9]" />
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-inicio-tarjetas>
              {TARJETAS.map((c) => (
                <li key={c.id} className="flex min-w-0">
                  <Link
                    to={rutaModulo(c.id)}
                    aria-label={I.verModulo(I.tarjetas[c.id])}
                    className={`${c.color} card-tint flex min-w-0 flex-1 cursor-pointer items-start gap-4 rounded-2xl border p-5 xl:gap-3 xl:p-4 text-inherit no-underline shadow-md transition hover:-translate-y-0.5 hover:shadow-lg`}
                    data-inicio-tarjeta={c.id}
                  >
                    {/* Ícono de línea en el color del módulo, sin pastilla (Mensaje 44). Mensaje 62: contenido arriba para que
                        los títulos de las 4 tarjetas queden a la misma altura aunque la descripción ocupe más renglones. */}
                    <Icon name={c.icon} size={44} className="shrink-0 text-[var(--s-ink)]" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xl font-bold text-heading">{I.tarjetas[c.id]}</h3>
                      <p className="mt-1 text-sm leading-snug text-ink" data-inicio-descripcion>{I.modulos[c.id].descripcion}</p>
                      <span aria-hidden="true" className="mt-3 block h-1.5 w-full max-w-24 rounded-full bg-[var(--s)]" />
                    </div>
                    <Icon name="derecha" size={24} className="shrink-0 self-center text-[var(--s-ink)]" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Mensaje 61: enlace al cotizador público (precio con IVA incluido y solicitud de prueba gratuita). */}
        <section className="border-t border-line bg-bg" aria-labelledby="inicio-cotizador" data-inicio-cotizador>
          <div className="mx-auto flex max-w-5xl flex-col items-center gap-4 px-4 py-10 text-center sm:px-6">
            <h2 id="inicio-cotizador" className="text-2xl font-extrabold text-balance text-heading sm:text-3xl">{t.cotizador.enlaceInicioTitulo}</h2>
            <p className="max-w-2xl text-ink">{t.cotizador.enlaceInicioTexto}</p>
            <Link to="/cotizador" className={`${boton} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`} data-enlace-cotizador>
              {t.cotizador.enlaceInicio}
              <Icon name="flecha" size={20} />
            </Link>
          </div>
        </section>

        <PreguntasFrecuentes />
      </main>

      <PiePublico />
    </div>
  )
}
