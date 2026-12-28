import type { ReactNode } from 'react'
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
  const alternar = () => {
    setVerTodo(!verTodo)
    cuidarFoco()
  }
  return (
    <VistaContext.Provider value={{ sencillo, esencial, alternar }}>
      <div data-esencial={esencial ? '' : undefined} className="@container/contenido">{children}</div>
    </VistaContext.Provider>
  )
}

/** Salida siempre a la vista, arriba de cada pantalla, sin pasar por los ajustes. */
export function SalirModoSencillo() {
  const { sencillo, cambiar } = useModoSencillo()
  const { t } = useIdioma()
  if (!sencillo) return null
  return (
    <button
      type="button"
      onClick={() => {
        cambiar(false)
        cuidarFoco()
      }}
      className="no-print -mr-2 ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-muted underline underline-offset-4 hover:bg-surface-2 hover:text-heading"
      data-salir-sencillo
    >
      <Icon name="cerrar" size={16} />
      {t.panel.sencillo.salir}
    </button>
  )
}
