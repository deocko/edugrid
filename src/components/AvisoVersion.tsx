import { RefreshCw } from 'lucide-react'
import { useIdioma } from '../lib/idioma'
import { useVersionNueva } from '../lib/version'

/**
 * «Hay una versión nueva» (Mensaje 30). Desde el Mensaje 70 la app se actualiza sola; este aviso solo
 * aparece mientras hay algo a medio capturar, y se aplica solo al terminar. Arriba y al centro.
 */
export function AvisoVersion() {
  const nueva = useVersionNueva()
  const { idioma } = useIdioma()
  if (!nueva) return null
  const en = idioma === 'en'
  return (
    <div
      role="status"
      data-aviso-version
      className="no-print fixed top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 left-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-ink shadow-[0_8px_30px_rgb(16_29_50/0.22)] dark:shadow-[0_8px_30px_rgb(0_0_0/0.55)]"
    >
      <RefreshCw size={22} aria-hidden className="shrink-0 text-link" />
      <p className="min-w-0 flex-1 text-sm leading-snug">
        <strong className="text-heading">{en ? 'A new version is available.' : 'Hay una versión nueva.'}</strong> {en ? 'It will apply when you finish, or reload now.' : 'Se aplica sola al terminar, o recarga ahora.'}
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="shrink-0 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {en ? 'Reload' : 'Recargar'}
      </button>
    </div>
  )
}
