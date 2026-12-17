// Mensaje 75: página pública /quienes-somos. Da a Google y a su Visión general con IA una definición única y citable
// de EDUGRID (DEFINICION_EDUGRID en src/lib/idioma.ts), la misma palabra por palabra que la respuesta a «¿Qué es
// EDUGRID?» y que la descripción de Organization y WebSite en los datos estructurados. Sin símbolo de marca registrada (trámite IMPI), sin datos de contacto
// y sin promesas de seguridad absoluta ni de validez oficial.
import { Link } from 'react-router'
import { Card } from '../components/ui'
import { useIdioma } from '../lib/idioma'
import { descripcionPublica } from '../lib/paginasPublicas'
import { useDescripcionPagina, useTituloPagina } from '../lib/titulo'
import { AccionesPublicas, EncabezadoPublico, PiePublico } from './publico/MarcoPublico'

export function QuienesSomos() {
  const { t, idioma } = useIdioma()
  const Q = t.quienes
  useTituloPagina(Q.titulo)
  useDescripcionPagina(descripcionPublica('/quienes-somos'))
  const secciones: [string, string, string][] = [
    ['que-hace', Q.queHaceTitulo, Q.queHace],
    ['para-quien', Q.paraQuienTitulo, Q.paraQuien],
    ['sitio', Q.sitioTitulo, Q.sitio],
    ['distincion', Q.distincionTitulo, Q.distincion],
  ]
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="flex min-h-dvh flex-col bg-bg" data-pagina-quienes>
      <EncabezadoPublico />
      <main id="contenido" className="flex-1">
        <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <h1 className="text-3xl font-extrabold text-heading sm:text-4xl">{Q.titulo}</h1>
          {/* La definición única: primer párrafo de la página, tal cual, para que se pueda citar completa. */}
          <p className="mt-4 text-lg leading-relaxed font-semibold text-heading sm:text-xl" data-definicion-unica>
            {Q.definicion}
          </p>
          <p className="mt-4 text-ink">
            <span className="font-semibold text-heading">{Q.lemaEtiqueta}: </span>
            <span data-lema>{idioma === 'en' ? `“${t.layout.esloganAcceso}”` : `«${t.layout.esloganAcceso}»`}</span>
          </p>
          <div className="mt-8 space-y-6 text-ink">
            {secciones.map(([id, titulo, texto]) => (
              <section key={id} aria-labelledby={`quienes-${id}`} data-quienes-seccion={id}>
                <h2 id={`quienes-${id}`} className="text-xl font-bold text-heading">{titulo}</h2>
                <p className="mt-1 leading-relaxed">{texto}</p>
              </section>
            ))}
          </div>
          <div className="mt-8" data-quienes-ficha>
          <Card className="text-ink">
            <h2 className="text-lg font-bold text-heading">{Q.fichaTitulo}</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              {Q.ficha.map(([nombre, valor]) => (
                <div key={nombre} className="contents">
                  <dt className="font-semibold text-heading">{nombre}</dt>
                  <dd className="mb-2 sm:mb-0">{valor}</dd>
                </div>
              ))}
              <div className="contents">
                <dt className="font-semibold text-heading">{Q.fichaLema}</dt>
                <dd>{t.layout.esloganAcceso}</dd>
              </div>
            </dl>
          </Card>
          </div>
          <p className="mt-6 text-sm">
            <Link to="/preguntas-frecuentes" className="font-semibold text-link underline">{t.inicio.preguntasTitulo}</Link>
            {' · '}
            <Link to="/precios" className="font-semibold text-link underline">{t.precios.enlace}</Link>
          </p>
        </section>
        <AccionesPublicas />
      </main>
      <PiePublico />
    </div>
  )
}
