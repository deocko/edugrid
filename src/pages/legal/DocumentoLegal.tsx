import { Link } from 'react-router'
import { Notice } from '../../components/ui'
import { useIdioma } from '../../lib/idioma'
import { TERMINOS_VERSION, type DocumentoDatos } from '../../lib/legal'
import { AuthLayout } from '../cuenta/AuthLayout'

/**
 * Secciones de un documento legal (Mensaje 40): el texto sale de src/lib/legal/*.ts, el mismo que el
 * servidor hashea y pone en el PDF. Lo usan la página pública y las cajas con scroll de /contratar.
 */
export function CuerpoDocumento({ documento }: { documento: DocumentoDatos }) {
  return (
    <>
      {documento.secciones.map((s, i) => (
        <section key={s.titulo} className="grid gap-2">
          <h3 className="font-bold text-heading">
            {i + 1}. {s.titulo}
          </h3>
          <div className="grid gap-2 text-sm leading-relaxed">
            {s.bloques.map((b, j) =>
              typeof b === 'string' ? (
                <p key={j}>{b}</p>
              ) : (
                <ul key={j} className="list-disc space-y-1 pl-5">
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
 */
export function DocumentoLegal({ titulo, subtitulo, documento }: { titulo: string; subtitulo: string; documento: DocumentoDatos }) {
  const { t } = useIdioma()
  const L = t.legal
  return (
    <AuthLayout title={titulo} subtitle={subtitulo} wide>
      <article className="grid gap-5 rounded-2xl border border-line bg-surface p-5 text-ink shadow-sm" lang="es-MX" data-documento-legal={documento.id}>
        <div data-borrador-legal className="grid gap-2">
          {documento.borrador && (
            <p className="rounded-xl bg-warning-bg px-3 py-2 text-sm font-bold text-heading" data-borrador-abogado>
              {documento.borrador}
            </p>
          )}
          <Notice tone="aviso">{L.borrador}</Notice>
        </div>
        {L.soloEspanol && <p className="text-sm text-muted" lang="en">{L.soloEspanol}</p>}
        <p className="text-sm text-muted" data-version-terminos={TERMINOS_VERSION}>{L.version(TERMINOS_VERSION)}</p>
        <div className="grid gap-5 [&_h3]:text-base">
          <CuerpoDocumento documento={documento} />
        </div>
        <Link to="/" className="inline-flex min-h-11 w-fit items-center font-semibold text-link underline">{L.volver}</Link>
      </article>
    </AuthLayout>
  )
}
