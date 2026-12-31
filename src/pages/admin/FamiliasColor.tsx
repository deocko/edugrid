import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { contrast } from '../../lib/color'
import { moverFoco } from '../../lib/moverFoco'
import type { FamiliaTarjetas } from '../../lib/tarjetas'
import { trColor, trCon } from '../../lib/traductor'

/** Opción que no es de una familia: un toque y queda («EDUGRID», «Color de cada sección», «Sin color»). */
export function OpcionSuelta({ nombre, detalle, activa, enfocable, muestra, onElegir }: { nombre: string; detalle?: string; activa: boolean; enfocable: boolean; muestra: ReactNode; onElegir: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activa}
      aria-label={detalle ? `${nombre}, ${detalle}` : undefined}
      tabIndex={enfocable ? 0 : -1}
      onClick={onElegir}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 bg-surface px-3 text-sm font-semibold text-heading transition ${activa ? 'border-heading' : 'border-line hover:border-muted'}`}
    >
      {muestra}
      {nombre}
      {activa && <Icon name="check" size={16} />}
    </button>
  )
}

/**
 * Mensaje 112: familias de color contraídas. Cada una es un renglón con su nombre y sus seis muestras; al tocarla se
 * expande solo ella, con el nombre de cada color, y las demás quedan contraídas. La del color en uso se ve marcada.
 */
export function FamiliasColor({ familias, enUso, abierta, onAbrir, onElegir }: {
  familias: readonly FamiliaTarjetas[]
  enUso: { familia: string; hex: string } | null
  abierta: string
  onAbrir: (id: string) => void
  onElegir: (f: FamiliaTarjetas, indice: number) => void
}) {
  const id = useId()
  const lista = useRef<HTMLUListElement>(null)
  const antes = useRef<number | null>(null)
  // Al cerrarse una familia de más arriba, la que se tocó no se mueve de su lugar; y lo que se abrió queda a la vista.
  useLayoutEffect(() => {
    const li = lista.current?.querySelector<HTMLElement>(`[data-familia="${abierta}"]`)
    if (!li || antes.current === null) return
    window.scrollBy({ top: li.getBoundingClientRect().top - antes.current, behavior: 'instant' })
    antes.current = null
    li.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [abierta])
  return (
    <ul ref={lista} className="grid gap-2 [overflow-anchor:none]">
      {familias.map((f) => {
        const abre = f.id === abierta
        const suya = enUso?.familia === f.id
        const elegido = suya ? f.colores.findIndex(([, hex]) => hex === enUso.hex) : -1
        return (
          <li
            key={f.id}
            data-familia={f.id}
            data-en-uso={suya || undefined}
            className={`min-w-0 scroll-mt-64 scroll-mb-28 rounded-2xl border-2 bg-surface medio:scroll-mt-24 lg:scroll-mb-8 [@media(max-height:35rem)]:scroll-mt-20 ${suya ? 'border-trazo' : 'border-line'}`}
          >
            <button
              type="button"
              aria-expanded={abre}
              aria-controls={abre ? `${id}-${f.id}` : undefined}
              aria-label={suya ? trCon('{0}, en uso: {1}', trColor(f.nombre), trColor(f.colores[elegido]?.[0] ?? '')) : trColor(f.nombre)}
              data-abrir-familia={f.id}
              onClick={(e) => {
                antes.current = e.currentTarget.closest('li')!.getBoundingClientRect().top
                onAbrir(abre ? '' : f.id)
              }}
              className="flex min-h-13 w-full items-center gap-2 rounded-2xl px-3 py-1.5 text-left"
            >
              <span className="min-w-0 flex-1 text-sm leading-tight font-bold text-heading">
                {trColor(f.nombre)}
                {suya && <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-link"><Icon name="check" size={14} className="shrink-0" />En uso</span>}
              </span>
              <span className="flex shrink-0 gap-1" aria-hidden="true">
                {f.colores.map(([nombre, hex], i) => (
                  <span key={hex} title={trColor(nombre)} data-muestra={hex} className={`size-4.5 rounded-full border border-[var(--c-control)] min-[400px]:size-5 ${i === elegido ? 'ring-2 ring-heading ring-offset-1 ring-offset-surface' : ''}`} style={{ background: hex }} />
                ))}
              </span>
              <Icon name="abajo" size={18} className={`shrink-0 text-muted transition ${abre ? 'rotate-180' : ''}`} />
            </button>
            {abre && (
              <div id={`${id}-${f.id}`} role="group" aria-label={trColor(f.nombre)} onKeyDown={moverFoco} className="grid grid-cols-[repeat(auto-fill,minmax(max(6.5em,28%),1fr))] gap-2 px-3 pt-1 pb-3 text-sm">
                {f.colores.map(([nombre, hex], i) => {
                  const on = i === elegido
                  return (
                    <button
                      key={hex}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={trCon('{0}, de {1}', trColor(nombre), trColor(f.nombre))}
                      title={`${trColor(nombre)} ${hex.toUpperCase()}`}
                      tabIndex={i === Math.max(elegido, 0) ? 0 : -1}
                      data-color={hex}
                      onClick={() => onElegir(f, i)}
                      className={`relative flex min-h-14 min-w-0 items-end rounded-xl border p-2 text-left text-xs leading-tight font-bold transition ${on ? 'border-transparent ring-3 ring-heading ring-offset-2 ring-offset-surface' : 'border-[var(--c-control)] hover:border-heading'}`}
                      style={{ background: hex, color: contrast('#ffffff', hex) >= 4.5 ? '#ffffff' : '#101d32' }}
                    >
                      <span className={`min-w-0 break-words ${on ? 'pt-4' : ''}`}>{trColor(nombre)}</span>
                      {on && <Icon name="check" size={16} className="absolute top-1.5 right-1.5" />}
                    </button>
                  )
                })}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
