import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon, type IconName } from '../../components/Icon'
import { Badge, Card } from '../../components/ui'
import type { Appearance } from '../../data/types'
import { appearanceOf } from '../../lib/appearance'
import { brandingOf, rubrosDeMarca } from '../../lib/branding'
import { superficiesDe, type TemaMenu } from '../../lib/menuColor'
import { moverFoco } from '../../lib/moverFoco'
import type { VistaTarjetas as Vista } from '../../lib/pestanas'
import type { Rubro } from '../../lib/rubros'
import { tonosDeGrupo } from '../../lib/coloresGrupo'
import { useApp } from '../../state/context'

const OPCIONES: { id: Vista; nombre: string; detalle: string }[] = [
  { id: 'normales', nombre: 'Normales', detalle: 'Todas completas y a la vista, como antes: una debajo de otra o en cuadrícula, según la pantalla. Un toque abre la sección.' },
  { id: 'encimadas', nombre: 'Encimadas', detalle: 'Una completa y las demás asomadas con su título. El primer toque la trae al frente y el segundo la abre.' },
  { id: 'deslizables', nombre: 'Deslizables', detalle: 'Una al frente y la siguiente asomada. Se pasan de derecha a izquierda con el dedo, las flechas o el teclado.' },
  { id: 'mixta', nombre: 'Mixta', detalle: 'Encimadas en el inicio y deslizables en los listados.' },
]

/** Mensaje 120: cómo se acomodan las tarjetas en toda la escuela. Sustituye el encendido y apagado del Mensaje 118. */
export function VistaTarjetas() {
  const { db, act } = useApp()
  const look = appearanceOf(db.meta)
  const [pendiente, setPendiente] = useState<Vista | null>(null)
  const [aviso, setAviso] = useState('')
  const enUso = pendiente ?? look.vistaTarjetas
  const elegir = async (id: Vista, nombre: string) => {
    if (pendiente || id === look.vistaTarjetas) return
    setPendiente(id)
    setAviso('')
    try {
      await act((repo) => repo.updateMeta({ appearance: { ...look, vistaTarjetas: id } }), { action: 'Cambió la vista de tarjetas', detail: nombre })
      setAviso(nombre)
    } finally {
      setPendiente(null)
    }
  }
  return (
    <Card title="Vista de tarjetas">
      <div data-vista-tarjetas>
        <p className="mb-4 max-w-prose text-sm text-muted">
          Elige cómo se acomodan las tarjetas de los inicios y los listados. Se aplica al momento para toda la escuela, en todos los perfiles y también en modo sencillo. Cada tarjeta conserva su contenido y abre lo mismo.
        </p>
        <div role="radiogroup" aria-label="Vista de tarjetas" aria-busy={!!pendiente} className="grid gap-3 medio:grid-cols-2" onKeyDown={moverFoco}>
          {OPCIONES.map(({ id, nombre, detalle }) => {
            const activa = id === enUso
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={activa}
                aria-label={nombre}
                aria-describedby={`vista-${id}`}
                tabIndex={activa ? 0 : -1}
                onClick={() => void elegir(id, nombre)}
                className={`flex min-w-0 flex-col rounded-3xl border-2 bg-surface p-3 text-left transition-colors ${activa ? 'border-heading' : 'border-line hover:border-muted'}`}
                data-vista={id}
              >
                <span className="flex w-full items-center gap-2 font-bold text-heading">
                  <span className="min-w-0 flex-1">{nombre}</span>
                  {activa && <span className="inline-flex items-center gap-1 text-sm"><Icon name="check" size={16} /> En uso</span>}
                </span>
                <span id={`vista-${id}`} className="mt-0.5 mb-3 text-sm text-muted">{detalle}</span>
                <span className="mt-auto grid w-full grid-cols-2 gap-3">
                  {(['claro', 'oscuro'] as const).map((tema) => <Previa key={tema} tema={tema} look={look} vista={id} />)}
                </span>
              </button>
            )
          })}
        </div>
        <p role="status" aria-live="polite" className="mt-3">{aviso && <Badge tone="exito">Guardado: {aviso}</Badge>}</p>
      </div>
    </Card>
  )
}

const MUESTRA: [Rubro, IconName, string][] = [
  ['personas', 'alumnos', 'Alumnado'],
  ['agenda', 'calendario', 'Calendario'],
  ['pagos', 'pagos', 'Pagos'],
  ['comunicacion', 'avisos', 'Avisos'],
]

/** Las tarjetas en pequeño, en una de las vistas y con los colores en uso. */
function Previa({ tema, look, vista }: { tema: TemaMenu; look: Appearance; vista: Vista }) {
  const { db } = useApp()
  const marca = brandingOf(db.meta)
  const s = superficiesDe(marca, tema)
  // Mensaje 121: con un solo color, los tonos que separan a las de un mismo grupo.
  const tonos = tonosDeGrupo(look, marca)
  const rubros = rubrosDeMarca(marca)
  const estilo = (r: Rubro): CSSProperties => {
    const fijo = tonos?.[MUESTRA.findIndex(([x]) => x === r)]
    const t = fijo ?? rubros[r]
    return { background: tema === 'claro' ? t.solido : t.oscuro, color: tema === 'oscuro' && fijo ? fijo.textoOscuro : t.texto, boxShadow: `0 0 0 1.5px ${look.cards === 'blanco' ? s.linea : s.fondo}` }
  }
  const pila = (muestra: typeof MUESTRA, alto: string) => (
    <span className="flex flex-col">
      {muestra.map(([r, icono, nombre], i) => (
        <span key={r} className={`flex items-start gap-1.5 rounded-t-xl px-2.5 pt-1.5 ${i === muestra.length - 1 ? `relative overflow-hidden ${alto} rounded-b-xl` : '-mb-3 h-9'}`} style={estilo(r)}>
          <Icon name={icono} size={13} />
          <span className="truncate">{nombre}</span>
          {i === muestra.length - 1 && <span className="absolute right-2 -bottom-1"><Icon name={icono} size={26} /></span>}
        </span>
      ))}
    </span>
  )
  const tira = (muestra: typeof MUESTRA, alto: string) => (
    <span className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1">
        {muestra.map(([r], i) => <span key={r} className="h-1 rounded-full" style={{ background: s.titulo, width: i ? 4 : 12 }} />)}
      </span>
      <span className="-mr-2 flex gap-1.5 overflow-hidden">
        {muestra.slice(0, 2).map(([r, icono, nombre]) => (
          <span key={r} className={`flex w-4/5 shrink-0 flex-col justify-between rounded-xl p-2 ${alto}`} style={estilo(r)}>
            <span className="flex gap-1.5"><Icon name={icono} size={13} /><span className="truncate">{nombre}</span></span>
            <span className="-mb-3 self-end"><Icon name={icono} size={26} /></span>
          </span>
        ))}
      </span>
    </span>
  )
  const dibujos: Record<Vista, ReactNode> = {
    normales: (
      <span className="grid gap-1.5">
        {MUESTRA.slice(0, 3).map(([r, icono, nombre]) => (
          <span key={r} className="flex h-12 min-w-0 items-start justify-between gap-1 rounded-xl p-2" style={estilo(r)}>
            <span className="truncate">{nombre}</span>
            <span className="self-end"><Icon name={icono} size={16} /></span>
          </span>
        ))}
      </span>
    ),
    encimadas: pila(MUESTRA, 'h-21'),
    deslizables: tira(MUESTRA, 'min-h-28'),
    mixta: (
      <span className="grid gap-2">
        {pila(MUESTRA.slice(0, 2), 'h-10')}
        {tira(MUESTRA.slice(2), 'h-16')}
      </span>
    ),
  }
  return (
    <span className="block min-w-0" aria-hidden="true">
      <span className="block h-46 overflow-hidden rounded-2xl border border-line p-2 text-[0.6875rem] leading-tight font-bold" style={{ background: s.fondo }} data-previa-pestanas={vista}>
        {dibujos[vista]}
      </span>
      <span className="mt-1 block text-center text-xs text-muted">Modo {tema}</span>
    </span>
  )
}
