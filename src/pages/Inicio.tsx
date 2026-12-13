import { useState } from 'react'
import { Link } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { ANCHOS_HEROE, BOTON_PUBLICO, MODULOS_PUBLICOS, rutaModulo, srcsetWebp } from '../lib/modulosPublicos'
import { EncabezadoPublico, PiePublico } from './publico/MarcoPublico'

/** Las 4 tarjetas de «En 1 plataforma» (ícono y color de cada una); cada una abre su página de información (Mensaje 36). */
const TARJETAS = MODULOS_PUBLICOS

const HEROE = `${import.meta.env.BASE_URL}inicio-hero.png`

/**
 * Ilustración del héroe (public/inicio-hero.png, ilustración original de Diego). Mensaje 39: WebP en alta
 * calidad en varios anchos (el navegador elige según la pantalla) y el PNG como respaldo.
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
      <source type="image/webp" srcSet={srcsetWebp('inicio-hero.png', ANCHOS_HEROE)} sizes="(max-width: 639px) 768px, 100vw" />
      <img src={HEROE} alt={alt} onError={() => setFalla(true)} className="h-full w-full object-cover object-[50%_40%]" data-heroe-ilustracion="imagen" />
    </picture>
  )
}

/**
 * Página de inicio pública de edugrid.mx (Mensaje 35; rediseño del Mensaje 44: titular visible, tarjetas con
 * descripción de una línea y flecha). Solo en el dominio sin escuela y sin sesión; «Iniciar sesión» → /iniciar-sesion, «Explorar Plataforma» → /registro-escuela y
 * «Acceder a Demostración» → /demo.
 */
export function Inicio() {
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const boton = BOTON_PUBLICO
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
              {I.titulo}
            </h1>
            <span aria-hidden="true" className="mx-auto mt-3 block h-1.5 w-20 rounded-full bg-[#0e8fa0] dark:bg-[#35c5d9]" data-inicio-acento />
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
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-inicio-tarjetas>
              {TARJETAS.map((c) => (
                <li key={c.id} className="flex min-w-0">
                  <Link
                    to={rutaModulo(c.id)}
                    aria-label={I.verModulo(I.tarjetas[c.id])}
                    className={`${c.color} card-tint flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-2xl border p-5 text-inherit no-underline shadow-md transition hover:-translate-y-0.5 hover:shadow-lg`}
                    data-inicio-tarjeta={c.id}
                  >
                    {/* Ícono de línea en el color del módulo, sin pastilla (Mensaje 44). */}
                    <Icon name={c.icon} size={44} className="text-[var(--s-ink)]" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xl font-bold text-heading">{I.tarjetas[c.id]}</h3>
                      <p className="mt-1 text-sm leading-snug text-ink" data-inicio-descripcion>{I.tarjetasDescripcion[c.id]}</p>
                      <span aria-hidden="true" className="mt-3 block h-1.5 w-full max-w-24 rounded-full bg-[var(--s)]" />
                    </div>
                    <Icon name="derecha" size={28} className="text-[var(--s-ink)]" />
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

        {/* Mensaje 56: preguntas frecuentes siempre visibles (sin acordeón: cada pregunta es un h3 real y todo queda en el
            HTML prerenderizado). El texto en español coincide con el nodo FAQPage del JSON-LD de index.html. */}
        <section className="border-t border-line bg-bg" aria-labelledby="inicio-preguntas" data-inicio-preguntas>
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
            <h2 id="inicio-preguntas" className="mb-6 text-center text-3xl font-extrabold text-heading sm:text-4xl">
              {I.preguntasTitulo}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {I.preguntas.map((p, i) => (
                <div
                  key={i}
                  className={`min-w-0 rounded-2xl border border-line border-l-4 border-l-[#0e8fa0] bg-surface p-5 shadow-sm dark:border-l-[#35c5d9]${i === I.preguntas.length - 1 && I.preguntas.length % 2 ? ' md:col-span-2' : ''}`}
                  data-inicio-pregunta
                >
                  <h3 className="text-lg leading-snug font-bold text-balance break-words text-heading">{p.pregunta}</h3>
                  <p className="mt-2 leading-relaxed break-words text-ink">{p.respuesta}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PiePublico />
    </div>
  )
}
