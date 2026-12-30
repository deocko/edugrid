// Mensaje 41: página /accesibilidad (con o sin sesión). Explica las opciones del botón de accesibilidad,
// cómo navegar con teclado, el compromiso (objetivo WCAG 2.2 AA), las limitaciones conocidas y el contacto.
import { Link } from 'react-router'
import { Card, PageHeader } from '../components/ui'
import { Icon } from '../components/Icon'
import { useStore } from '../state/context'
import { SchoolLogo } from '../brand/SchoolBrand'
import { useIdioma } from '../lib/idioma'
import { useDescripcionPagina, useTituloPagina } from '../lib/titulo'
import { descripcionPublica } from '../lib/paginasPublicas'

export function Accesibilidad() {
  const { session } = useStore()
  const { t, idioma } = useIdioma()
  const P = t.accesibilidad.pagina
  useTituloPagina(t.accesibilidad.titulo)
  useDescripcionPagina(descripcionPublica('/accesibilidad'))
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className={session ? '' : 'min-h-dvh bg-bg px-4 py-6 pb-24'}>
      <div className={session ? '' : 'mx-auto max-w-3xl'}>
        {!session && (
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link to="/" aria-label={t.layout.irAlInicio(null)} className="inline-flex no-underline" data-logo-inicio><SchoolLogo height={30} /></Link>
            <Link to="/" className="liga-solida -mr-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-link no-underline hover:bg-info-bg">
              {P.volver}
            </Link>
          </div>
        )}
        {session ? (
          <PageHeader title={P.titulo} />
        ) : (
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-heading sm:text-3xl" data-titulo-accesibilidad>
            <Icon name="accesibilidad" size={30} /> {P.titulo}
          </h1>
        )}
        <p className="mt-2 max-w-prose text-ink">{P.intro}</p>
        <Card className={`mt-5 space-y-5 text-ink ${session ? 'amplio:columns-2 amplio:gap-10 [&>section]:break-inside-avoid' : ''}`}>
          <section>
            <h2 className="font-bold text-heading">{P.opcionesTitulo}</h2>
            <p className="mt-1">{P.opcionesIntro}</p>
            <dl className="mt-2 space-y-2">
              {P.opciones.map(([nombre, texto]) => (
                <div key={nombre}>
                  <dt className="font-semibold text-heading">{nombre}</dt>
                  <dd>{texto}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h2 className="font-bold text-heading">{P.tecladoTitulo}</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {P.teclado.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
          <section data-compromiso-accesibilidad>
            <h2 className="font-bold text-heading">{P.compromisoTitulo}</h2>
            <p className="mt-1">{P.compromiso}</p>
          </section>
          <section>
            <h2 className="font-bold text-heading">{P.limitacionesTitulo}</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {P.limitaciones.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
          <section data-contacto-accesibilidad>
            <h2 className="font-bold text-heading">{P.contactoTitulo}</h2>
            <p className="mt-1">{P.contacto}</p>
          </section>
          <p className="text-sm text-muted">{P.actualizado}</p>
        </Card>
      </div>
    </div>
  )
}
