import { Share, SquarePlus, X } from 'lucide-react'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { alCambiar, cerrar, CONSULTA_MOVIL, esIos, eventoInstalar, instalar, puedeMostrarse } from '../lib/instalar'

const RETRASO_MS = 1500

const suscribirMovil = (fn: () => void) => {
  const m = window.matchMedia(CONSULTA_MOVIL)
  m.addEventListener('change', fn)
  return () => m.removeEventListener('change', fn)
}
const esMovil = () => window.matchMedia(CONSULTA_MOVIL).matches

/** Mensaje 113: el alto real de la burbuja (cambia con el texto y el tamaño de letra), para que el botón del chat quede encima. */
const medirAlto = (el: HTMLElement) => {
  const raiz = document.documentElement.style
  const o = new ResizeObserver(() => raiz.setProperty('--burbuja-alto', `${el.offsetHeight}px`))
  o.observe(el)
  return () => {
    o.disconnect()
    raiz.removeProperty('--burbuja-alto')
  }
}

/**
 * Mensaje 25: burbuja «Instala EDUGRID en tu celular». Va dentro del shell con sesión (cualquier perfil),
 * solo en móvil, si la app no está instalada y si no la cerraron en los últimos 7 días.
 * - Chrome/Android con el aviso del navegador: botón «Instalar» que abre el diálogo del sistema.
 * - iOS: los pasos «Compartir → Agregar a inicio» (Safari no deja instalar desde la página).
 * - Otro navegador sin el aviso: cómo instalarla desde su menú.
 * Aparece 1.5 s después de entrar y queda arriba de la barra de abajo, sin taparla.
 */
export function InstalarApp() {
  const movil = useSyncExternalStore(suscribirMovil, esMovil, () => false)
  const [lista, setLista] = useState(false)
  const [, setVersion] = useState(0)
  const [instalando, setInstalando] = useState(false)
  const tituloId = useId()

  useEffect(() => {
    const t = window.setTimeout(() => setLista(true), RETRASO_MS)
    const quitar = alCambiar(() => setVersion((v) => v + 1))
    return () => {
      window.clearTimeout(t)
      quitar()
    }
  }, [])

  if (!movil || !lista || !puedeMostrarse()) return null

  const evento = eventoInstalar()
  const ios = !evento && esIos()

  const tocarInstalar = async () => {
    setInstalando(true)
    try {
      await instalar()
    } finally {
      setInstalando(false)
    }
  }

  return (
    <section
      ref={medirAlto}
      role="dialog"
      aria-labelledby={tituloId}
      data-instalar-app={evento ? 'evento' : ios ? 'ios' : 'manual'}
      className="no-print fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] left-3 z-50 mx-auto max-w-sm rounded-2xl border border-line bg-surface p-3 text-ink shadow-[0_8px_30px_rgb(16_29_50/0.22)] min-[440px]:left-auto min-[440px]:w-80 dark:shadow-[0_8px_30px_rgb(0_0_0/0.55)] lg:hidden"
    >
      <div className="flex items-start gap-3">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h2 id={tituloId} className="text-base leading-snug font-bold text-heading">Instala EDUGRID en tu celular</h2>
          {evento ? (
            <p className="mt-0.5 text-sm text-muted">Ábrela desde tu pantalla de inicio, como cualquier app.</p>
          ) : ios ? (
            <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm text-ink" data-pasos-ios>
              Toca <span className="inline-flex items-center gap-0.5 font-semibold text-heading"><Share size={16} aria-hidden className="text-link" />Compartir</span>
              <span aria-hidden>→</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-heading"><SquarePlus size={16} aria-hidden className="text-link" />Agregar a inicio</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-ink" data-pasos-manual>
              Abre el menú de tu navegador (⋮) y elige <strong className="text-heading">Instalar app</strong> o <strong className="text-heading">Agregar a la pantalla principal</strong>.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => cerrar()}
          aria-label="Cerrar: no mostrar en 7 días"
          className="-mt-1 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-bg hover:text-heading focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-trazo"
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      {evento && (
        <button
          type="button"
          onClick={() => void tocarInstalar()}
          disabled={instalando}
          aria-label="Instalar EDUGRID"
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-trazo disabled:opacity-60"
        >
          {instalando ? 'Abriendo…' : 'Instalar'}
        </button>
      )}
    </section>
  )
}
