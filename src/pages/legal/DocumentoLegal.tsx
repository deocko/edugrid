/** @jsxImportSource react */
// Mensaje 117: los textos legales no se traducen; van solo en español.
import { Link } from 'react-router'
import { Notice } from '../../components/ui'
import { DOCUMENTOS, type DocumentoLegalDatos } from '../../data/legal'
import { useIdioma } from '../../lib/idioma'
import { TERMINOS_VERSION } from '../../lib/legal'
import { AuthLayout } from '../cuenta/AuthLayout'
import { useDescripcionPagina } from '../../lib/titulo'
import { descripcionPublica } from '../../lib/paginasPublicas'

/** Secciones de un documento legal (src/data/legal): en su página y en la caja de lectura de /contratar. */
export function CuerpoLegal({ doc, nivel = 2 }: { doc: DocumentoLegalDatos; nivel?: 2 | 3 }) {
  const H = nivel === 2 ? 'h2' : 'h3'
  return (
    <>
      {doc.secciones.map((s, i) => (
        <section key={s.titulo} className="grid gap-2">
          <H className="font-bold text-heading">{i + 1}. {s.titulo}</H>
          <div className="grid gap-2 text-sm leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
            {s.bloques.map((b, j) =>
              typeof b === 'string' ? (
                <p key={j}>{b}</p>
              ) : (
                <ul key={j}>
                  {b.lista.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              ),
            )}
          </div>
        </section>
      ))}
    </>
  )
}

/**
 * Marco de las páginas legales de la plataforma (Mensaje 23): mismo diseño que el acceso,
 * aviso de borrador visible y versión. El texto legal va en español; solo el marco sigue el idioma.
 * Mensaje 40: el texto sale de los archivos de datos de src/data/legal.
 */
export function DocumentoLegal({ titulo, subtitulo, doc }: { titulo: string; subtitulo: string; doc: DocumentoLegalDatos }) {
  const { t } = useIdioma()
  const L = t.legal
  useDescripcionPagina(descripcionPublica(doc.ruta))
  return (
    <AuthLayout title={titulo} subtitle={subtitulo} wide contador>
      <article className="grid gap-5 rounded-2xl border border-line bg-surface p-5 text-ink shadow-sm" lang="es-MX" data-documento-legal={doc.id}>
        <div data-borrador-legal>
          <Notice tone="aviso">{L.borrador}</Notice>
        </div>
        {L.soloEspanol && <p className="text-sm text-muted" lang="en">{L.soloEspanol}</p>}
        <p className="text-sm text-muted" data-version-terminos={TERMINOS_VERSION}>{L.version(TERMINOS_VERSION)}</p>
        <CuerpoLegal doc={doc} />
        {/* Mensaje 71: los documentos que se citan entre sí, enlazados. Va fuera del texto canónico (que se firma con
            su hash), así que la versión aceptada no cambia. */}
        <nav aria-labelledby={`relacionados-${doc.id}`} className="grid gap-2 border-t border-line pt-4" data-documentos-relacionados>
          <h2 id={`relacionados-${doc.id}`} className="font-bold text-heading">{L.relacionados}</h2>
          <ul className="grid gap-1">
            {Object.values(DOCUMENTOS)
              .filter((d) => d.id !== doc.id)
              .map((d) => (
                <li key={d.id}>
                  <Link to={d.ruta} className="inline-flex min-h-11 items-center font-semibold text-link underline" data-documento-relacionado={d.id}>{d.titulo}</Link>
                </li>
              ))}
          </ul>
        </nav>
        <Link to="/" className="inline-flex min-h-11 w-fit items-center font-semibold text-link underline">{L.volver}</Link>
      </article>
    </AuthLayout>
  )
}
