// Preguntas frecuentes de edugrid.mx: en el inicio (Mensaje 56/64) y en su propia página /preguntas-frecuentes
// (Mensaje 73). Mensaje 79: la página propia ya no es copia de la sección del inicio: trae una introducción y amplía
// cada respuesta (`completa`). El inicio sigue con la versión corta, palabra por palabra igual a su nodo FAQPage; la
// página lleva su propio FAQPage con la respuesta completa (scripts/prerender-inicio.mjs).
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import { useIdioma, type CategoriaPregunta } from '../../lib/idioma'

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
export function PreguntasFrecuentes({ titulo: Titulo = 'h2', completa = false }: { titulo?: 'h1' | 'h2'; completa?: boolean }) {
  const { t } = useIdioma()
  const I = t.inicio
  const [filtro, setFiltro] = useState<'todos' | CategoriaPregunta>('todos')
  const contacto = (texto: string): { className: string; children: ReactNode } => ({
    className:
      'mt-4 inline-flex min-h-12 max-w-full items-center justify-center self-start rounded-full bg-[#101d32] px-4 py-2 text-[0.9375rem] leading-snug font-bold text-white no-underline shadow-md transition hover:bg-[#1b2d4a] active:scale-[0.98] sm:px-6 sm:text-base dark:bg-[#35c5d9] dark:text-[#101d32] dark:hover:bg-[#5fd3e3]',
    // Mensaje 77: texto centrado y equilibrado; la flecha viaja pegada a la última palabra, así no queda flotando
    // a la derecha cuando el texto se parte en dos líneas en pantallas angostas.
    children: (
      <span className="min-w-0 text-center text-balance">
        {texto.slice(0, texto.lastIndexOf(' ') + 1)}
        <span className="whitespace-nowrap">
          {texto.slice(texto.lastIndexOf(' ') + 1)}
          <Icon name="flecha" size={20} className="ml-2 inline-block align-[-0.25em]" />
        </span>
      </span>
    ),
  })
  return (
    <section className="border-t border-line bg-bg" aria-labelledby="inicio-preguntas" data-inicio-preguntas>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Mensaje 73: en su propia página (/preguntas-frecuentes) el título es el h1. */}
        <Titulo id="inicio-preguntas" className="mb-6 text-center text-3xl font-extrabold text-heading sm:text-4xl">
          {I.preguntasTitulo}
        </Titulo>
        {completa && (
          <p className="mx-auto mb-6 max-w-3xl text-lg leading-relaxed text-pretty text-ink sm:text-center sm:text-balance" data-preguntas-intro>
            {I.preguntasPagina.intro}
          </p>
        )}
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
              {completa && I.preguntasPagina.detalle[i] && (
                <p className="mt-3 leading-relaxed break-words text-ink" data-preguntas-detalle>
                  {I.preguntasPagina.detalle[i]}
                </p>
              )}
            </div>
          ))}
          <div className="flex min-w-0 flex-col rounded-2xl border border-[#b9d6f5] bg-[#e6f1fd] p-5 shadow-sm dark:border-[#2a4a73] dark:bg-[#15294a]" data-inicio-contacto>
            <span aria-hidden="true" className="mb-3 grid size-12 place-items-center rounded-full bg-surface text-[#0f4c9c] dark:bg-[#101d32] dark:text-[#8fc3ff]">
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
