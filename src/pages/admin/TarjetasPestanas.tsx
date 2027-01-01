import { useState, type CSSProperties } from 'react'
import { Icon, type IconName } from '../../components/Icon'
import { Badge, Card, Switch } from '../../components/ui'
import type { Appearance } from '../../data/types'
import { appearanceOf } from '../../lib/appearance'
import { brandingOf, rubrosDeMarca } from '../../lib/branding'
import { superficiesDe, type TemaMenu } from '../../lib/menuColor'
import type { Rubro } from '../../lib/rubros'
import { tonoDeTarjetas } from '../../lib/tarjetas'
import { useApp } from '../../state/context'

/** Mensaje 118: «Tarjetas como pestañas» para toda la escuela, con su vista previa. Apagada, las tarjetas van en cuadrícula. */
export function TarjetasPestanas() {
  const { db, act } = useApp()
  const look = appearanceOf(db.meta)
  const [pendiente, setPendiente] = useState<boolean | null>(null)
  const [aviso, setAviso] = useState('')
  const encendidas = pendiente ?? look.pestanas
  const cambiar = async (valor: boolean) => {
    if (pendiente !== null) return
    setPendiente(valor)
    setAviso('')
    const estado = valor ? 'Encendidas' : 'Apagadas'
    try {
      await act((repo) => repo.updateMeta({ appearance: { ...look, pestanas: valor } }), { action: 'Cambió las tarjetas como pestañas', detail: estado })
      setAviso(estado)
    } finally {
      setPendiente(null)
    }
  }
  return (
    <Card title="Tarjetas como pestañas">
      <div className="grid gap-6 medio:grid-cols-2" data-tarjetas-pestanas>
        <div className="space-y-4">
          <p className="max-w-prose text-sm text-muted">
            Las tarjetas de los inicios y los listados van encimadas: una completa al frente y las demás asomadas con su título. El primer toque trae la tarjeta al frente y el segundo abre su sección. Se aplica al momento para toda la escuela, también en modo sencillo.
          </p>
          <Switch checked={encendidas} onChange={(v) => void cambiar(v)} label="Tarjetas como pestañas" description={encendidas ? 'Encendidas: se ven encimadas.' : 'Apagadas: se ven una junto a otra, como antes.'} />
          <p role="status" aria-live="polite">{aviso && <Badge tone="exito">Guardado: {aviso}</Badge>}</p>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-heading">Vista previa</p>
          <div className="grid grid-cols-2 gap-3">
            {(['claro', 'oscuro'] as const).map((tema) => <Previa key={tema} tema={tema} look={look} encendidas={encendidas} />)}
          </div>
        </div>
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

/** Cuatro tarjetas en pequeño, encimadas o en cuadrícula, con los colores en uso. */
function Previa({ tema, look, encendidas }: { tema: TemaMenu; look: Appearance; encendidas: boolean }) {
  const { db } = useApp()
  const marca = brandingOf(db.meta)
  const s = superficiesDe(marca, tema)
  const fijo = tonoDeTarjetas(look, marca)
  const rubros = rubrosDeMarca(marca)
  const estilo = (r: Rubro): CSSProperties => {
    const t = fijo ?? rubros[r]
    return look.cards === 'blanco'
      ? { background: tema === 'claro' ? '#ffffff' : s.superficie, color: s.titulo, boxShadow: `0 0 0 1.5px ${s.linea}` }
      : { background: tema === 'claro' ? t.solido : t.oscuro, color: t.texto, boxShadow: `0 0 0 1.5px ${s.fondo}` }
  }
  return (
    <figure className="m-0 min-w-0">
      <div role="img" aria-label={encendidas ? `Tarjetas encimadas en modo ${tema}` : `Tarjetas en cuadrícula en modo ${tema}`} className="h-46 overflow-hidden rounded-2xl border border-line p-2 text-[0.6875rem] leading-tight font-bold" style={{ background: s.fondo }} data-previa-pestanas={encendidas ? 'pila' : 'cuadricula'}>
        {encendidas ? (
          <span className="flex flex-col">
            {MUESTRA.map(([r, icono, nombre], i) => (
              <span key={r} className={`flex items-start gap-1.5 rounded-t-xl px-2.5 pt-1.5 ${i === MUESTRA.length - 1 ? 'h-21 rounded-b-xl' : '-mb-3 h-10'}`} style={estilo(r)}>
                <Icon name={icono} size={13} />
                <span className="truncate">{nombre}</span>
              </span>
            ))}
          </span>
        ) : (
          <span className="grid grid-cols-2 gap-1.5">
            {MUESTRA.map(([r, icono, nombre]) => (
              <span key={r} className="flex h-20 min-w-0 flex-col justify-between rounded-xl p-2" style={estilo(r)}>
                <span className="truncate">{nombre}</span>
                <span className="self-end"><Icon name={icono} size={16} /></span>
              </span>
            ))}
          </span>
        )}
      </div>
      <figcaption className="mt-1 text-center text-xs text-muted">Modo {tema}</figcaption>
    </figure>
  )
}
