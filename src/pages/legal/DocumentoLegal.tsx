import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Notice } from '../../components/ui'
import { useIdioma } from '../../lib/idioma'
import { TERMINOS_VERSION } from '../../lib/legal'
import { AuthLayout } from '../cuenta/AuthLayout'

export interface Seccion { titulo: string; cuerpo: ReactNode }

/**
 * Marco de las páginas legales de la plataforma (Mensaje 23): mismo diseño que el acceso,
 * aviso de borrador visible y versión. El texto legal va en español; solo el marco sigue el idioma.
 */
export function DocumentoLegal({ titulo, subtitulo, secciones, id }: { titulo: string; subtitulo: string; secciones: Seccion[]; id: string }) {
  const { t } = useIdioma()
  const L = t.legal
  return (
    <AuthLayout title={titulo} subtitle={subtitulo} wide>
      <article className="grid gap-5 rounded-2xl border border-line bg-surface p-5 text-ink shadow-sm" lang="es-MX" data-documento-legal={id}>
        <div data-borrador-legal>
          <Notice tone="aviso">{L.borrador}</Notice>
        </div>
        {L.soloEspanol && <p className="text-sm text-muted" lang="en">{L.soloEspanol}</p>}
        <p className="text-sm text-muted" data-version-terminos={TERMINOS_VERSION}>{L.version(TERMINOS_VERSION)}</p>
        {secciones.map((s, i) => (
          <section key={s.titulo} className="grid gap-2">
            <h2 className="font-bold text-heading">{i + 1}. {s.titulo}</h2>
            <div className="grid gap-2 text-sm leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{s.cuerpo}</div>
          </section>
        ))}
        <Link to="/" className="inline-flex min-h-11 w-fit items-center font-semibold text-link underline">{L.volver}</Link>
      </article>
    </AuthLayout>
  )
}
