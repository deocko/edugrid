import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Etiqueta = 'span' | 'strong' | 'a'

interface Props {
  /** Valor completo: se ve en el globo al pasar el cursor (o al enfocar) cuando el texto no cabe. */
  texto: string
  as?: Etiqueta
  className?: string
  href?: string
  children?: ReactNode
  [dato: `data-${string}`]: string | boolean | undefined
}

/**
 * Texto en una sola línea con «…» si no cabe. Al pasar el cursor, al enfocarlo con el teclado o al tocarlo
 * aparece un globo propio con el valor completo (el `title` nativo no siempre se muestra, por ejemplo en
 * algunos navegadores y herramientas de prueba). El globo se dibuja dentro del diálogo abierto para quedar encima.
 */
export function Recortado({ texto, as = 'span', className = '', href, children, ...datos }: Props) {
  const [globo, setGlobo] = useState<{ x: number; y: number; arriba: boolean; host: Element } | null>(null)
  const mostrar = (el: HTMLElement) => {
    if (el.scrollWidth <= el.clientWidth + 1) return
    const r = el.getBoundingClientRect()
    const ancho = Math.min(448, window.innerWidth - 16)
    const arriba = r.bottom + 96 > window.innerHeight
    setGlobo({ x: Math.max(8, Math.min(r.left, window.innerWidth - 8 - ancho)), y: arriba ? r.top - 6 : r.bottom + 6, arriba, host: el.closest('dialog') ?? document.body })
  }
  const ocultar = () => setGlobo(null)
  const Tag = as
  return (
    <>
      <Tag
        {...datos}
        {...(as === 'a' ? { href } : { tabIndex: 0 })}
        className={`truncate ${className}`}
        data-completo={texto}
        aria-label={as === 'a' ? undefined : texto}
        onMouseEnter={(e) => mostrar(e.currentTarget)}
        onMouseLeave={ocultar}
        onFocus={(e) => mostrar(e.currentTarget)}
        onBlur={ocultar}
      >
        {children ?? texto}
      </Tag>
      {globo &&
        createPortal(
          <span
            role="tooltip"
            data-globo
            style={{ position: 'fixed', left: globo.x, top: globo.y, maxWidth: 'min(28rem, calc(100vw - 16px))', transform: globo.arriba ? 'translateY(-100%)' : undefined }}
            className="pointer-events-none z-[100] rounded-lg bg-navy px-3 py-2 text-xs font-medium break-all whitespace-normal text-white shadow-lg"
          >
            {texto}
          </span>,
          globo.host,
        )}
    </>
  )
}
