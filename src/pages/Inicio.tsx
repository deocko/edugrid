import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Isotipo } from '../brand/Logo'
import { Icon } from '../components/Icon'
import { useIdioma, type CategoriaPregunta } from '../lib/idioma'
import { ANCHOS_HEROE, BOTON_PUBLICO, MODULOS_PUBLICOS, rutaModulo, srcsetWebp } from '../lib/modulosPublicos'
import { EncabezadoPublico, PiePublico } from './publico/MarcoPublico'
import { useTituloPagina } from '../lib/titulo'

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
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-inicio-tarjetas>
              {TARJETAS.map((c) => (
                <li key={c.id} className="flex min-w-0">
                  <Link
                    to={rutaModulo(c.id)}
                    aria-label={I.verModulo(I.tarjetas[c.id])}
                    className={`${c.color} card-tint flex min-w-0 flex-1 cursor-pointer items-start gap-4 rounded-2xl border p-5 text-inherit no-underline shadow-md transition hover:-translate-y-0.5 hover:shadow-lg`}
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
                    <Icon name="derecha" size={28} className="shrink-0 self-center text-[var(--s-ink)]" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <PreguntasFrecuentes />
      </main>

      <PiePublico />
    </div>
  )
}

/**
 * Correo de contacto de EDUGRID. Mensaje 64: vacío hasta que Diego lo entregue. Mensaje 71: mientras tanto la tarjeta
 * no dice «Contáctanos» ni abre el registro: lleva a /precios (precios y prueba gratuita). No inventar correo ni teléfono.
 */
const CORREO_CONTACTO = ''

/** Orden de los botones del filtro (Mensaje 64). */
const FILTROS: ('todos' | CategoriaPregunta)[] = ['todos', 'general', 'niveles', 'soporte', 'marca']

/** Pastilla de cada categoría: fondo pastel con texto oscuro en claro y al revés en oscuro (≥ 4.5:1 en ambos). */
const PASTILLA: Record<CategoriaPregunta, string> = {
  general: 'bg-[#e3eefc] text-[#0f4c9c] dark:bg-[#1c3a63] dark:text-[#cfe2ff]',
  niveles: 'bg-[#dff3e7] text-[#176334] dark:bg-[#17432b] dark:text-[#c8f0d6]',
  soporte: 'bg-[#fdeed6] text-[#7a3f00] dark:bg-[#4a3210] dark:text-[#ffe2b8]',
  marca: 'bg-[#eee6fb] text-[#5a2aa0] dark:bg-[#3a2763] dark:text-[#e5d8ff]',
}

/**
 * Mensaje 64 (sobre el Mensaje 56): preguntas frecuentes con filtro por categoría y tarjetas en dos columnas
 * (una en celular) y una tarjeta de contacto al final. El filtro solo oculta tarjetas con `hidden`: el HTML
 * prerenderizado trae todas, y el nodo FAQPage de index.html siempre lleva las cinco (texto palabra por palabra).
 */
function PreguntasFrecuentes() {
  const { t } = useIdioma()
  const I = t.inicio
  const [filtro, setFiltro] = useState<'todos' | CategoriaPregunta>('todos')
  const visibles = I.preguntas.filter((p) => filtro === 'todos' || p.categoria === filtro).length
  const contacto = (texto: string): { className: string; children: ReactNode } => ({
    className:
      'mt-4 inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-full bg-[#101d32] px-6 text-base font-bold text-white no-underline shadow-md transition hover:bg-[#1b2d4a] active:scale-[0.98] dark:bg-[#35c5d9] dark:text-[#101d32] dark:hover:bg-[#5fd3e3]',
    children: (
      <>
        {texto}
        <Icon name="flecha" size={20} />
      </>
    ),
  })
  return (
    <section className="border-t border-line bg-bg" aria-labelledby="inicio-preguntas" data-inicio-preguntas>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <h2 id="inicio-preguntas" className="mb-6 text-center text-3xl font-extrabold text-heading sm:text-4xl">
          {I.preguntasTitulo}
        </h2>
        <div role="group" aria-label={I.preguntasFiltro} className="mb-6 flex flex-wrap justify-center gap-2" data-inicio-filtros>
          {FILTROS.map((f) => {
            const activo = filtro === f
            return (
              <button
                key={f}
                type="button"
                aria-pressed={activo}
                onClick={() => setFiltro(f)}
                className={`min-h-11 cursor-pointer rounded-full border-2 px-4 text-sm font-bold transition sm:px-5 sm:text-base ${
                  activo
                    ? 'border-[#101d32] bg-[#101d32] text-white dark:border-[#35c5d9] dark:bg-[#35c5d9] dark:text-[#101d32]'
                    : 'border-[#c3cedc] bg-surface text-heading hover:border-[#101d32] dark:border-[#3a5070] dark:hover:border-[#35c5d9]'
                }`}
                data-inicio-filtro={f}
              >
                {I.preguntasCategorias[f]}
              </button>
            )
          })}
        </div>
        <p className="sr-only" aria-live="polite" data-inicio-mostrando>
          {I.preguntasMostrando(visibles)}
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {I.preguntas.map((p, i) => (
            <div
              key={i}
              hidden={filtro !== 'todos' && p.categoria !== filtro}
              className="flex min-w-0 flex-col items-start rounded-2xl border border-line bg-surface p-5 shadow-sm"
              data-inicio-pregunta={p.categoria}
            >
              <span className={`mb-3 inline-block rounded-full px-3 py-1 text-xs font-bold ${PASTILLA[p.categoria]}`} data-inicio-categoria>
                {I.preguntasCategorias[p.categoria]}
              </span>
              <h3 className="text-lg leading-snug font-bold text-balance break-words text-heading">{p.pregunta}</h3>
              <p className="mt-2 leading-relaxed break-words text-ink">{p.respuesta}</p>
            </div>
          ))}
          <div className="flex min-w-0 flex-col rounded-2xl border border-[#b9d6f5] bg-[#e6f1fd] p-5 shadow-sm dark:border-[#2a4a73] dark:bg-[#15294a]" data-inicio-contacto>
            <span aria-hidden="true" className="mb-3 grid size-12 place-items-center rounded-full bg-white text-[#0f4c9c] dark:bg-[#101d32] dark:text-[#8fc3ff]">
              <Icon name="correo" size={24} />
            </span>
            <h3 className="text-lg leading-snug font-bold text-balance text-[#101d32] dark:text-white">{I.contactoTitulo}</h3>
            <p className="mt-2 leading-relaxed text-[#243247] dark:text-[#e3e9f2]">{I.contactoTexto}</p>
            {CORREO_CONTACTO ? (
              <a href={`mailto:${CORREO_CONTACTO}`} {...contacto(I.contactoBotonCorreo)} data-inicio-contacto-boton="correo" />
            ) : (
              <Link to="/precios" {...contacto(I.contactoBoton)} data-inicio-contacto-boton="precios" />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
