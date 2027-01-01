import { useState } from 'react'
import { Badge, Button, Card } from '../../components/ui'
import type { Appearance } from '../../data/types'
import { appearanceOf, DEFAULT_APPEARANCE } from '../../lib/appearance'
import { brandingOf, rubrosDeMarca } from '../../lib/branding'
import { moverFoco } from '../../lib/moverFoco'
import { colorDeTarjeta, FAMILIAS_TARJETAS } from '../../lib/tarjetas'
import { useApp } from '../../state/context'
import { FamiliasColor, OpcionSuelta } from './FamiliasColor'
import { PreviaEscuela } from './PreviaEscuela'
import { trColor } from '../../lib/traductor'

type Cards = Appearance['cards']

/**
 * Mensaje 111: color de las tarjetas para toda la escuela, de cualquiera de las familias. Aparte de la paleta y de los menús.
 * Mensaje 112: contraídas por familia, con la vista previa que cambia al tocar.
 */
export function ColoresTarjetas() {
  const { db, act } = useApp()
  const look = appearanceOf(db.meta)
  const marca = brandingOf(db.meta)
  const [abierta, setAbierta] = useState('')
  const [pendiente, setPendiente] = useState<Cards | null>(null)
  const [guardado, setGuardado] = useState('')
  const cards = pendiente ?? look.cards
  const elegir = async (nuevas: Cards, etiqueta: string) => {
    if (pendiente) return
    setPendiente(nuevas)
    setGuardado('')
    try {
      await act((repo) => repo.updateMeta({ appearance: { ...look, cards: nuevas } }), { action: 'Cambió los colores de tarjetas', detail: etiqueta })
      setGuardado(etiqueta)
    } finally {
      setPendiente(null)
    }
  }
  const sueltas = (nuevas: 'seccion' | 'blanco', etiqueta: string) => {
    setAbierta('')
    void elegir(nuevas, etiqueta)
  }
  const color = colorDeTarjeta(cards)
  const suya = color && FAMILIAS_TARJETAS.find((f) => f.nombre === color.familia)
  // Al expandir una familia que no está en uso se ve cómo quedaría, sin guardar nada.
  const prueba = abierta && abierta !== suya?.id ? FAMILIAS_TARJETAS.find((f) => f.id === abierta) : undefined
  const vista = prueba ? (prueba.colores[0]![1] as Cards) : cards
  const rubros = rubrosDeMarca(marca)
  const muestras = vista === 'seccion' ? [rubros.inicio.solido, rubros.personas.solido, rubros.comunicacion.solido] : [vista === 'blanco' ? '#ffffff' : vista]
  return (
    <Card title="Colores de tarjetas" className="overflow-clip!">
      <p className="mb-3 max-w-prose text-sm text-muted">
        Toca una familia y elige el color de las tarjetas. Se aplica al momento para toda la escuela, en modo claro y oscuro. No cambia tu paleta, tus colores propios ni los menús.
      </p>
      <div className="medio:grid medio:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] medio:gap-6">
        <PreviaEscuela marca={marca} look={{ ...look, cards: vista }} muestras={muestras} estado={prueba ? 'prueba' : 'uso'}>
          {prueba ? (
            <>Así se vería: <strong className="text-heading">{trColor(prueba.colores[0]![0])} ({trColor(prueba.nombre)})</strong></>
          ) : (
            <span data-color-en-uso>En uso: <strong className="text-heading">{color ? `${trColor(color.nombre)} (${trColor(color.familia)})` : cards === 'blanco' ? 'Sin color' : 'Color de cada sección'}</strong></span>
          )}
        </PreviaEscuela>
        <div className="min-w-0" role="radiogroup" aria-label="Fondo de las tarjetas" aria-busy={!!pendiente} data-colores-tarjetas>
          <div role="presentation" className="mb-3 flex flex-wrap gap-2" onKeyDown={moverFoco}>
            <OpcionSuelta
              nombre="Color de cada sección"
              activa={cards === 'seccion'}
              enfocable={cards !== 'blanco'}
              onElegir={() => sueltas('seccion', 'Tarjetas: color de cada sección')}
              muestra={<span aria-hidden="true" className="size-5 rounded-full bg-[conic-gradient(var(--c-primary)_0_25%,var(--c-brand-accent,#35c5d9)_0_50%,var(--c-brand-navy,#101d32)_0_75%,var(--c-link)_0)]" />}
            />
            <OpcionSuelta
              nombre="Sin color"
              activa={cards === 'blanco'}
              enfocable={cards === 'blanco'}
              onElegir={() => sueltas('blanco', 'Tarjetas: sin color')}
              muestra={<span aria-hidden="true" className="size-5 rounded-full border border-line bg-white dark:bg-surface" />}
            />
          </div>
          <FamiliasColor
            familias={FAMILIAS_TARJETAS}
            enUso={color && suya ? { familia: suya.id, hex: color.hex } : null}
            abierta={abierta}
            onAbrir={setAbierta}
            onElegir={(f, i) => {
              const [nombre, hex] = f.colores[i]!
              void elegir(hex as Cards, `Tarjetas: ${nombre} (${f.nombre})`)
            }}
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="secundario"
              onClick={() => {
                setAbierta('')
                void elegir(DEFAULT_APPEARANCE.cards, 'Colores originales')
              }}
            >
              Volver a los colores originales
            </Button>
            <span role="status" aria-live="polite">{guardado && <Badge tone="exito">Guardado: {guardado}</Badge>}</span>
          </div>
        </div>
      </div>
    </Card>
  )
}
