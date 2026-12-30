import { useState, type CSSProperties } from 'react'
import { Icon } from '../../components/Icon'
import { Badge, Card, Notice } from '../../components/ui'
import type { Appearance, Branding } from '../../data/types'
import { appearanceOf, sinColoresDeMenu } from '../../lib/appearance'
import { brandingOf, brandTokens, DEFAULT_BRANDING, isDefaultBranding } from '../../lib/branding'
import { superficiesDe, tonosBarra, tonosMenu, varsBarra, type TemaMenu } from '../../lib/menuColor'
import { coloresDeMarca, paletaDe, PALETAS, rubrosDePaleta, tonosPaleta } from '../../lib/paletas'
import { tonosDeRubros } from '../../lib/rubros'
import { colorDeTarjeta, tonoDeTarjetas } from '../../lib/tarjetas'
import { useApp } from '../../state/context'

interface Opcion {
  id: string
  nombre: string
  colores: readonly (readonly [string, string])[]
  marca: Pick<Branding, 'primary' | 'accent'>
}

/** La predeterminada: los tres colores del manual y los tonos que ya salen de ellos en las tarjetas. */
const RUBROS = tonosDeRubros()
const EDUGRID: Opcion = {
  id: 'edugrid',
  nombre: 'EDUGRID',
  colores: [['Azul eléctrico', RUBROS.inicio.solido], ['Marino', RUBROS.pagos.solido], ['Azul profundo', RUBROS.personas.solido], ['Petróleo', RUBROS.academico.solido], ['Cielo', RUBROS.agenda.solido], ['Cian', RUBROS.comunicacion.solido]],
  marca: { primary: DEFAULT_BRANDING.primary, accent: DEFAULT_BRANDING.accent },
}
const OPCIONES: Opcion[] = [EDUGRID, ...PALETAS.map((p) => ({ id: p.id, nombre: p.nombre, colores: p.colores, marca: coloresDeMarca(p) }))]

/** Mensaje 110: paletas de color para toda la escuela. Se eligen con un toque y quedan en la bitácora. */
export function PaletasMarca() {
  const { db, act } = useApp()
  const marca = brandingOf(db.meta)
  const look = appearanceOf(db.meta)
  const [ocupada, setOcupada] = useState('')
  const [guardada, setGuardada] = useState('')
  const actual = isDefaultBranding(marca) ? EDUGRID.id : paletaDe(marca)?.id
  const fijo = colorDeTarjeta(look.cards)
  const elegir = async (o: Opcion) => {
    setOcupada(o.id)
    setGuardada('')
    try {
      await act((repo) => repo.updateMeta({ branding: { ...marca, ...o.marca }, appearance: sinColoresDeMenu(look) }), {
        action: 'Cambió la paleta de colores',
        detail: `Paleta: ${o.nombre}`,
      })
      setGuardada(o.nombre)
    } finally {
      setOcupada('')
    }
  }
  return (
    <Card title="Paletas de color">
      <div className="mb-4 space-y-3">
        <p className="max-w-prose text-sm text-muted">
          Elige una y toda la app cambia al momento para la comunidad escolar: menús, encabezados, tarjetas, íconos, avisos y botones, en modo claro y oscuro. Tu logo no cambia. Después puedes ajustar los menús, las tarjetas o tus colores propios más abajo.
        </p>
        {!actual && (
          <Notice tone="info">
            Ahora usas colores propios ({marca.primary.toUpperCase()} y {marca.accent.toUpperCase()}). Si eliges una paleta, los sustituye.
          </Notice>
        )}
        {fijo && (
          <Notice tone="info">
            Las tarjetas conservan el color que elegiste para ellas ({fijo.nombre}). Para que sigan la paleta, elige «Color de cada sección» en «Colores de tarjetas».
          </Notice>
        )}
        <p role="status" aria-live="polite">{guardada && <Badge tone="exito">Guardada: {guardada}</Badge>}</p>
      </div>
      <ul className="grid gap-3 medio:grid-cols-2 ancho:grid-cols-3" data-paletas>
        {OPCIONES.map((o) => {
          const activa = actual === o.id
          return (
            <li key={o.id}>
              <button
                type="button"
                data-paleta={o.id}
                aria-pressed={activa}
                aria-label={`Paleta ${o.nombre}${o === EDUGRID ? ', la predeterminada' : ''}: ${o.colores.map(([n]) => n).join(', ')}`}
                disabled={ocupada !== ''}
                onClick={() => void elegir(o)}
                className={`flex h-full w-full flex-col gap-3 rounded-2xl border-2 bg-surface p-3 text-left transition hover:border-link disabled:opacity-60 ${activa ? 'border-trazo' : 'border-line'}`}
              >
                <span className="flex min-h-6 w-full items-center justify-between gap-2">
                  <span className="text-base font-bold text-heading">{o.nombre}</span>
                  {activa ? <Badge tone="exito">En uso</Badge> : <span className="text-sm font-semibold text-link">{ocupada === o.id ? 'Aplicando…' : 'Usar esta'}</span>}
                </span>
                <span className="grid w-full grid-cols-6 gap-1.5" aria-hidden="true">
                  {o.colores.map(([nombre, hex]) => (
                    <span key={hex} title={`${nombre} ${hex.toUpperCase()}`} data-muestra={hex} className="h-9 rounded-lg border border-line" style={{ background: hex }} />
                  ))}
                </span>
                <span className="text-xs text-muted">{o.colores.map(([n]) => n).join(', ')}</span>
                <span className="mt-auto grid w-full grid-cols-2 gap-2" aria-hidden="true">
                  <Previa marca={{ ...marca, ...o.marca }} look={sinColoresDeMenu(look)} tema="claro" />
                  <Previa marca={{ ...marca, ...o.marca }} look={sinColoresDeMenu(look)} tema="oscuro" />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** La app en pequeño con una paleta: menú lateral, encabezado, tarjetas, botón y menú de abajo, con sus tonos de verdad. */
function Previa({ marca, look, tema }: { marca: Branding; look: Appearance; tema: TemaMenu }) {
  const s = superficiesDe(marca, tema)
  const menu = tonosMenu(look, tema, marca)
  const p = paletaDe(marca)
  const rubros = p ? rubrosDePaleta(p) : RUBROS
  const claros = brandTokens(marca)
  const boton = p ? tonosPaleta(p, tema) : { boton: claros.primary, sobreBoton: claros.onPrimary }
  const fijo = tonoDeTarjetas(look, marca)
  const pieza = (r: keyof typeof rubros): CSSProperties => {
    const t = fijo ?? rubros[r]
    return { background: tema === 'claro' ? t.solido : t.oscuro, color: t.texto, boxShadow: `inset 0 0 0 1px ${t.borde ?? 'transparent'}` }
  }
  return (
    <span className="flex min-w-0 overflow-hidden rounded-xl border border-line text-[0.625rem] leading-tight font-bold" style={{ background: s.fondo }} data-previa-paleta={tema}>
      <span className="flex w-6 shrink-0 flex-col items-center gap-1.5 py-2" style={{ background: menu.fondo, color: menu.tinta }}>
        <span className="flex size-4.5 items-center justify-center rounded" style={{ background: boton.boton, color: boton.sobreBoton, boxShadow: `inset 0 0 0 1px ${menu.contorno}` }}><Icon name="inicio" size={12} /></span>
        <Icon name="avisos" size={12} />
        <Icon name="chat" size={12} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 p-1.5">
        <span className="truncate rounded-md px-1.5 py-2" style={pieza('inicio')}>Inicio</span>
        <span className="grid grid-cols-2 gap-1">
          {(['personas', 'academico', 'agenda', 'comunicacion'] as const).map((r) => (
            <span key={r} className="flex h-5 items-center justify-center rounded-md" style={pieza(r)}><Icon name={{ personas: 'alumnos', academico: 'libro', agenda: 'calendario', comunicacion: 'avisos' }[r] as 'libro'} size={12} /></span>
          ))}
        </span>
        <span className="truncate rounded-md px-1.5 py-1 text-center" style={{ background: boton.boton, color: boton.sobreBoton }}>Botón</span>
        <span className="zona-barra mt-0.5 flex items-center justify-around rounded-full bg-surface px-1 py-0.5 text-muted" style={varsBarra(tonosBarra(look, tema, marca)) as CSSProperties}>
          <span className="capsula-activa rounded-full px-1.5 py-0.5"><Icon name="inicio" size={11} /></span>
          <Icon name="avisos" size={11} />
          <Icon name="chat" size={11} />
        </span>
      </span>
    </span>
  )
}
