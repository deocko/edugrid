import { useState } from 'react'
import { Badge, Card, Notice } from '../../components/ui'
import type { Branding } from '../../data/types'
import { appearanceOf, sinColoresDeMenu } from '../../lib/appearance'
import { brandingOf, DEFAULT_BRANDING, isDefaultBranding, rubrosDeMarca } from '../../lib/branding'
import { coloresDeMarca, paletaDe, PALETAS } from '../../lib/paletas'
import { colorDeTarjeta } from '../../lib/tarjetas'
import { useApp } from '../../state/context'
import { FamiliasColor, OpcionSuelta } from './FamiliasColor'
import { PreviaEscuela } from './PreviaEscuela'
import { trColor } from '../../lib/traductor'

type Colores = Pick<Branding, 'primary' | 'accent'>

/** La predeterminada: los colores del manual. */
const EDUGRID: Colores = { primary: DEFAULT_BRANDING.primary, accent: DEFAULT_BRANDING.accent }
const RUBROS = rubrosDeMarca(DEFAULT_BRANDING)
const DE_EDUGRID = [RUBROS.inicio.solido, RUBROS.pagos.solido, RUBROS.comunicacion.solido]

/**
 * Mensaje 110: paletas de color para toda la escuela. Se eligen con un toque y quedan en la bitácora.
 * Mensaje 112: contraídas por familia; dentro de cada una se elige qué color va al frente, y la vista previa cambia al tocar.
 */
export function PaletasMarca() {
  const { db, act } = useApp()
  const guardada = brandingOf(db.meta)
  const look = appearanceOf(db.meta)
  const [abierta, setAbierta] = useState('')
  const [pendiente, setPendiente] = useState<Colores | null>(null)
  const [aviso, setAviso] = useState('')
  // Lo que se acaba de tocar se ve elegido desde ese momento, sin esperar a que el servidor confirme.
  const marca: Branding = { ...guardada, ...pendiente }
  const actual = paletaDe(marca)
  const deFabrica = isDefaultBranding(marca)
  const fijo = colorDeTarjeta(look.cards)
  const elegir = async (colores: Colores, nombre: string) => {
    if (pendiente) return
    setPendiente(colores)
    setAviso('')
    try {
      await act((repo) => repo.updateMeta({ branding: { ...guardada, ...colores }, appearance: sinColoresDeMenu(look) }), {
        action: 'Cambió la paleta de colores',
        detail: `Paleta: ${nombre}`,
      })
      setAviso(nombre)
    } finally {
      setPendiente(null)
    }
  }
  // Al expandir una familia que no está en uso se ve cómo quedaría, sin guardar nada.
  const prueba = abierta && abierta !== actual?.id ? PALETAS.find((p) => p.id === abierta) : undefined
  const vista: Branding = prueba ? { ...guardada, ...coloresDeMarca(prueba) } : marca
  const alFrente = actual?.colores[actual.principal ?? 0]?.[0]
  return (
    <Card title="Paletas de color" className="overflow-clip!">
      <p className="mb-3 max-w-prose text-sm text-muted">
        Toca una familia para verla y elige el color que va al frente. Toda la app cambia al momento, en modo claro y oscuro. Tu logo no cambia.
      </p>
      {(fijo || (!actual && !deFabrica)) && (
        <div className="mb-3 space-y-3">
          {!actual && !deFabrica && (
            <Notice tone="info">
              Ahora usas colores propios ({marca.primary.toUpperCase()} y {marca.accent.toUpperCase()}). Si eliges una paleta, los sustituye.
            </Notice>
          )}
          {fijo && (
            <Notice tone="info">
              Las tarjetas conservan el color que elegiste para ellas ({trColor(fijo.nombre)}). Para que sigan la paleta, elige «Color de cada sección» en «Colores de tarjetas».
            </Notice>
          )}
        </div>
      )}
      <div className="medio:grid medio:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] medio:gap-6">
        <PreviaEscuela marca={vista} look={prueba || pendiente ? sinColoresDeMenu(look) : look} muestras={[vista.primary]} estado={prueba ? 'prueba' : 'uso'}>
          {prueba ? <>Así se vería: <strong className="text-heading">{trColor(prueba.nombre)}</strong></> : <>En uso: <strong className="text-heading">{actual ? `${trColor(actual.nombre)}, ${trColor(alFrente ?? '')}` : deFabrica ? 'EDUGRID' : 'Colores propios'}</strong></>}
        </PreviaEscuela>
        <div className="min-w-0" role="radiogroup" aria-label="Paleta de la escuela" aria-busy={!!pendiente} data-paletas>
          <div className="mb-3">
            <OpcionSuelta
              nombre="EDUGRID"
              detalle="la predeterminada"
              activa={deFabrica}
              enfocable
              onElegir={() => {
                setAbierta('')
                void elegir(EDUGRID, 'EDUGRID')
              }}
              muestra={<span className="flex gap-1" aria-hidden="true">{DE_EDUGRID.map((c) => <span key={c} data-muestra={c} className="size-5 rounded-full border border-[var(--c-control)]" style={{ background: c }} />)}</span>}
            />
          </div>
          <FamiliasColor
            familias={PALETAS}
            enUso={actual && { familia: actual.id, hex: marca.primary.toLowerCase() }}
            abierta={abierta}
            onAbrir={setAbierta}
            onElegir={(f, i) => {
              const p = PALETAS.find((x) => x.id === f.id)
              if (p) void elegir(coloresDeMarca(p, i), i ? `${p.nombre}, ${p.colores[i]![0]}` : p.nombre)
            }}
          />
          <p role="status" aria-live="polite" className="mt-3">{aviso && <Badge tone="exito">Guardada: {aviso.split(', ').map(trColor).join(', ')}</Badge>}</p>
        </div>
      </div>
    </Card>
  )
}
