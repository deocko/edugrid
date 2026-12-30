import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { Badge, Button, Card } from '../../components/ui'
import type { Appearance } from '../../data/types'
import { appearanceOf, DEFAULT_APPEARANCE } from '../../lib/appearance'
import { contrast } from '../../lib/color'
import { colorDeTarjeta, FAMILIAS_TARJETAS } from '../../lib/tarjetas'
import { useApp } from '../../state/context'

const FLECHAS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** Las flechas recorren las muestras sin elegirlas (se elige con Enter, espacio o un toque): cada elección se guarda al momento. */
function moverFoco(e: KeyboardEvent<HTMLElement>) {
  const paso = FLECHAS[e.key]
  if (!paso) return
  const todos = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')]
  const i = todos.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  e.preventDefault()
  todos[(i + paso + todos.length) % todos.length]?.focus()
}

/** Mensaje 111: color de las tarjetas para toda la escuela, de cualquiera de las familias. Aparte de la paleta y de los menús. */
export function ColoresTarjetas() {
  const { db, act } = useApp()
  const look = appearanceOf(db.meta)
  const [guardado, setGuardado] = useState('')
  const elegir = async (cards: Appearance['cards'], etiqueta: string) => {
    await act((repo) => repo.updateMeta({ appearance: { ...look, cards } }), { action: 'Cambió los colores de tarjetas', detail: etiqueta })
    setGuardado(etiqueta)
  }
  const enUso = colorDeTarjeta(look.cards)
  const especial = (value: 'seccion' | 'blanco', nombre: string, muestra: ReactNode) => {
    const on = look.cards === value
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        tabIndex={on ? 0 : -1}
        onClick={() => void elegir(value, `Tarjetas: ${nombre.toLowerCase()}`)}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 bg-surface px-3 text-sm font-semibold text-heading transition ${on ? 'border-heading' : 'border-line hover:border-muted'}`}
      >
        {muestra}
        {nombre}
        {on && <Icon name="check" size={16} />}
      </button>
    )
  }
  return (
    <Card title="Colores de tarjetas">
      <p className="mb-2 max-w-prose text-sm text-muted">
        Elige el color de las tarjetas. Se aplica al momento para toda la escuela, en modo claro y oscuro. No cambia tu paleta, tus colores propios ni los menús.
      </p>
      <p className="mb-4 text-sm text-ink" data-color-en-uso>
        En uso: <strong className="text-heading">{enUso ? `${enUso.nombre} (${enUso.familia})` : look.cards === 'blanco' ? 'Sin color' : 'Color de cada sección'}</strong>
      </p>
      <div role="radiogroup" aria-label="Fondo de las tarjetas" onKeyDown={moverFoco} data-colores-tarjetas>
        <div className="flex flex-wrap gap-2">
          {especial('seccion', 'Color de cada sección', <span aria-hidden="true" className="size-5 rounded-full bg-[conic-gradient(var(--c-primary)_0_25%,var(--c-brand-accent,#35c5d9)_0_50%,var(--c-brand-navy,#101d32)_0_75%,var(--c-link)_0)]" />)}
          {especial('blanco', 'Sin color', <span aria-hidden="true" className="size-5 rounded-full border border-line bg-white dark:bg-surface" />)}
        </div>
        <div className="mt-5 grid gap-x-6 gap-y-5 medio:grid-cols-2">
          {FAMILIAS_TARJETAS.map((f) => (
            <div key={f.id} role="group" aria-labelledby={`tarjetas-${f.id}`} className="min-w-0" data-familia={f.id}>
              <h3 id={`tarjetas-${f.id}`} className="mb-2 text-sm font-bold text-heading">{f.nombre}</h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(max(8em,28%),1fr))] gap-2 text-xs">
                {f.colores.map(([nombre, hex]) => {
                  const on = look.cards === hex
                  return (
                    <button
                      key={hex}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`${nombre}, de ${f.nombre}`}
                      title={`${nombre} ${hex.toUpperCase()}`}
                      tabIndex={on ? 0 : -1}
                      data-color-tarjeta={hex}
                      onClick={() => void elegir(hex as `#${string}`, `Tarjetas: ${nombre} (${f.nombre})`)}
                      className={`relative flex min-h-14 min-w-0 items-end rounded-xl border p-2 text-left text-xs leading-tight font-bold transition ${on ? 'border-transparent ring-3 ring-heading ring-offset-2 ring-offset-surface' : 'border-line hover:border-heading'}`}
                      style={{ background: hex, color: contrast('#ffffff', hex) >= 4.5 ? '#ffffff' : '#101d32' }}
                    >
                      <span className={`min-w-0 break-words ${on ? 'pt-4' : ''}`}>{nombre}</span>
                      {on && <Icon name="check" size={16} className="absolute top-1.5 right-1.5" />}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button variant="secundario" onClick={() => void elegir(DEFAULT_APPEARANCE.cards, 'Colores originales')}>Volver a los colores originales</Button>
        <span role="status" aria-live="polite">{guardado && <Badge tone="exito">Guardado: {guardado}</Badge>}</span>
      </div>
    </Card>
  )
}
