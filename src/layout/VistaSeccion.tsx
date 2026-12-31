import { startTransition, useEffect, useRef, type ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { useModoSencillo, VistaContext } from '../lib/modoSencillo'
import { useEstadoPantalla } from '../lib/regreso'

/** Si el botón que se tocó ya no está, el foco pasa al contenido (teclado y lector de pantalla no se pierden). */
const cuidarFoco = () =>
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) document.getElementById('contenido')?.focus({ preventScroll: true })
  })

/**
 * Mensaje 88 — envuelve cada pantalla. En modo sencillo muestra lo esencial (index.css oculta lo marcado con
 * `data-extra`) hasta que se toca «Ver todo». La pantalla no se vuelve a montar al cambiar de modo: los filtros, lo
 * escrito y las ventanas siguen igual.
 */
export function VistaSeccion({ children }: { children: ReactNode }) {
  const { sencillo } = useModoSencillo()
  const [verTodo, setVerTodo] = useEstadoPantalla('ver-todo', false)
  const esencial = sencillo && !verTodo
  // Mensaje 100: en transición, para que la tarjeta principal no desaparezca mientras baja la pantalla completa.
  const alternado = useRef(false)
  const alternar = () => {
    alternado.current = true
    startTransition(() => setVerTodo(!verTodo))
  }
  useEffect(() => {
    if (alternado.current) cuidarFoco()
    alternado.current = false
  }, [verTodo])
  return (
    <VistaContext.Provider value={{ sencillo, esencial, alternar }}>
      <div data-esencial={esencial ? '' : undefined} className="@container/contenido">{children}</div>
    </VistaContext.Provider>
  )
}

/**
 * Salida del modo sencillo desde cualquier pantalla, sin pasar por los ajustes. Mensaje 106: no ocupa un renglón arriba
 * de la tarjeta; va en el menú, en el encabezado de la tableta y, en el celular, al terminar la pantalla.
 */
export function SalirModoSencillo({ className, enMenu = false, alSalir }: { className: string; enMenu?: boolean; alSalir?: () => void }) {
  const { sencillo, cambiar } = useModoSencillo()
  const { t } = useIdioma()
  if (!sencillo) return null
  return (
    <button
      type="button"
      onClick={() => {
        alSalir?.()
        cambiar(false)
        cuidarFoco()
      }}
      className={`no-print min-w-0 items-center gap-1.5 rounded-xl px-2 text-left text-sm leading-tight font-semibold underline underline-offset-4 ${enMenu ? 'text-menu-strong hover:bg-menu-hover' : 'text-muted hover:bg-surface-2 hover:text-heading'} ${className}`}
      data-salir-sencillo
    >
      <Icon name="cerrar" size={16} className="shrink-0" />
      {t.panel.sencillo.salir}
    </button>
  )
}
