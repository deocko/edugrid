// Mensaje 113 — botón del chat de ayuda: la insignia de EDUGRID asomada a la mitad en la orilla derecha, abajo. Está en el
// sitio público y en la app con los cuatro perfiles. El panel (PanelAyuda) se baja aparte la primera vez que se pide y
// queda montado al cerrarlo, para no perder la conversación. Cuando haya mascota, solo cambia `FiguraAyuda`.
import { Suspense, useCallback, useRef, useState } from 'react'
import { Isotipo } from '../brand/Logo'
import { useIdioma } from '../lib/idioma'
import { perezosa } from '../lib/perezosa'
import { useAtrasCierra } from '../lib/regreso'
import { useStore } from '../state/context'

const PanelAyuda = perezosa(() => import('./PanelAyuda'), 'PanelAyuda')

/** La imagen del chat: hoy, la insignia oficial (a color en claro, invertida en oscuro). */
export const FiguraAyuda = ({ size }: { size: number }) => <Isotipo size={size} />

export function ChatAyuda() {
  const { session } = useStore()
  // Cada quien con su conversación: al entrar, salir o cambiar de perfil empieza otra.
  return <Chat key={session ? `${session.role}:${session.personId}` : 'publico'} rol={session?.role ?? null} />
}

function Chat({ rol }: { rol: Parameters<typeof PanelAyuda>[0]['rol'] }) {
  const { t } = useIdioma()
  const [abierto, setAbierto] = useState(false)
  const [pedido, setPedido] = useState(false)
  // Al cerrar, el foco regresa al botón sin que se asome completo: vuelve a la mitad.
  const [reposo, setReposo] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false)
    setReposo(true)
    if (devolverFoco) requestAnimationFrame(() => boton.current?.focus({ preventScroll: true }))
  }, [])
  useAtrasCierra(abierto, cerrar)

  return (
    <div className="chat-ayuda no-print pointer-events-none fixed right-0 z-[45] data-abierto:z-[51]" data-chat-ayuda data-abierto={abierto ? '' : undefined} data-reposo={reposo ? '' : undefined}>
      <div className="chat-asoma flex justify-end" hidden={abierto}>
        <button
          ref={boton}
          type="button"
          onClick={() => {
            setPedido(true)
            setAbierto(true)
          }}
          onPointerEnter={() => void PanelAyuda.precargar().catch(() => undefined)}
          onBlur={() => setReposo(false)}
          aria-haspopup="dialog"
          aria-expanded={abierto}
          aria-label={t.chatAyuda}
          title={t.chatAyuda}
          className="chat-boton pointer-events-auto flex shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-trazo bg-surface shadow-[0_6px_20px_rgb(16_29_50/0.3)]"
          data-boton-chat
        >
          <FiguraAyuda size={34} />
        </button>
      </div>
      {pedido && (
        <Suspense fallback={null}>
          <PanelAyuda abierto={abierto} rol={rol} alCerrar={cerrar} />
        </Suspense>
      )}
    </div>
  )
}
