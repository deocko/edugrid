import { Link } from 'react-router'
import { Notice } from '../../components/ui'
import type { DocumentoLegalDatos } from '../../data/legal'
import { useIdioma } from '../../lib/idioma'
import { TERMINOS_VERSION } from '../../lib/legal'
import { AuthLayout } from '../cuenta/AuthLayout'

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
  return (
    <AuthLayout title={titulo} subtitle={subtitulo} wide>
      <article className="grid gap-5 rounded-2xl border border-line bg-surface p-5 text-ink shadow-sm" lang="es-MX" data-documento-legal={doc.id}>
        <div data-borrador-legal>
          <Notice tone="aviso">{L.borrador}</Notice>
        </div>
        {L.soloEspanol && <p className="text-sm text-muted" lang="en">{L.soloEspanol}</p>}
        <p className="text-sm text-muted" data-version-terminos={TERMINOS_VERSION}>{L.version(TERMINOS_VERSION)}</p>
        <CuerpoLegal doc={doc} />
        <Link to="/" className="inline-flex min-h-11 w-fit items-center font-semibold text-link underline">{L.volver}</Link>
      </article>
    </AuthLayout>
  )
}
