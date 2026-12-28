import { useState, type FormEvent } from 'react'
import { cuentaApi } from '../data/cuenta'
import { formatDateTime, formatMoney, plural } from '../lib/format'
import { NOMBRE_TIPO_IA, TOPE_IA, type EstadoIA, type RegistroIA } from '../lib/ia'
import { useIdioma } from '../lib/idioma'
import { useIA } from '../state/useIA'
import { useStore } from '../state/context'
import { BannerIA } from './BannerIA'
import { Badge, Button, Card, DemoBadge, Field, Input, Switch, type Tone } from './ui'

/**
 * Mensaje 99: «IA del campus» en «Configuración» de la dirección, junto a «Modo sencillo» y «Campus virtual». Apagada
 * por omisión. Si el servidor no tiene proveedor configurado, no se dibuja nada.
 */
export function InterruptorIA() {
  return useStore().session?.role === 'admin' ? <Interruptor /> : null
}

function Interruptor() {
  const { cuenta } = useStore()
  const { t } = useIdioma()
  const { estado, cambiar } = useIA()
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  if (!estado.disponible) return null
  const guardar = async (c: { activa?: boolean; tope?: number }) => {
    setError('')
    setGuardando(true)
    try {
      await cambiar(c)
    } catch (x) {
      setError(x instanceof Error ? x.message : 'No se pudo guardar el cambio.')
    } finally {
      setGuardando(false)
    }
  }
  return (
    <div className="mb-4" data-interruptor-ia={estado.activa ? 'activado' : 'desactivado'}>
      <BannerIA enlace={false} />
      <Card as="div">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Switch
            checked={estado.activa}
            onChange={(activa) => !guardando && void guardar({ activa })}
            label={<span className="text-base font-bold text-heading">{t.panel.ia.nombre}</span>}
            description={<span className="text-sm">{t.panel.ia.explica}</span>}
          />
          {!cuenta && <DemoBadge />}
        </div>
        {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
        {estado.admin && <UsoIA key={estado.admin.tope} admin={estado.admin} guardando={guardando} guardar={(tope) => guardar({ tope })} />}
        {cuenta && <Registro token={cuenta.token} />}
      </Card>
    </div>
  )
}

function UsoIA({ admin, guardando, guardar }: { admin: NonNullable<EstadoIA['admin']>; guardando: boolean; guardar: (tope: number) => Promise<void> }) {
  const [tope, setTope] = useState(String(admin.tope))
  const parte = Math.min(1, admin.gasto / admin.tope)
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    void guardar(Number(tope))
  }
  return (
    <div className="mt-4 grid gap-4 border-t border-line pt-4 medio:grid-cols-2" data-uso-ia>
      <div>
        <p className="text-sm font-semibold text-heading">Uso de este mes</p>
        <p className="text-heading"><span className="text-xl font-bold" data-gasto-ia>{formatMoney(admin.gasto)}</span> de {formatMoney(admin.tope)}</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <div className={`h-full rounded-full ${parte >= 0.9 ? 'bg-warning' : 'bg-primary'}`} style={{ width: `${parte * 100}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted">{plural(admin.peticiones, 'petición', 'peticiones')}. Es un costo estimado: EDUGRID no te cobra nada por esto.</p>
      </div>
      <form className="flex flex-wrap items-start gap-2" onSubmit={enviar} noValidate>
        <div className="min-w-0 flex-1 basis-40">
          <Field label="Tope mensual (pesos)" hint="Al llegar al tope, la IA se apaga sola.">
            {(id) => <Input id={id} type="number" inputMode="decimal" min={TOPE_IA.minimo} max={TOPE_IA.maximo} value={tope} onChange={(e) => setTope(e.target.value)} data-tope-ia />}
          </Field>
        </div>
        <Button type="submit" variant="secundario" className="medio:mt-6" disabled={guardando || Number(tope) === admin.tope}>Guardar tope</Button>
      </form>
    </div>
  )
}

const ESTADO: Record<RegistroIA['estado'], [Tone, string]> = { propuesta: ['info', 'Propuesta'], aprobada: ['exito', 'Aprobada'], descartada: ['neutro', 'Descartada'] }

/** Quién generó, editó y aprobó cada borrador (sin su contenido). En modo sencillo queda en «Ver todo». */
function Registro({ token }: { token: string }) {
  const [registro, setRegistro] = useState<RegistroIA[] | null>(null)
  const [error, setError] = useState('')
  const ver = () => {
    if (registro) return setRegistro(null)
    setError('')
    cuentaApi.iaRegistro(token).then((r) => setRegistro(r.registro), (x: unknown) => setError(x instanceof Error ? x.message : 'No se pudo abrir el registro.'))
  }
  return (
    <div className="mt-3" data-extra="">
      <Button variant="fantasma" icon="historial" onClick={ver} aria-expanded={!!registro} data-ver-registro-ia>{registro ? 'Ocultar registro' : 'Ver registro de borradores'}</Button>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      {registro?.length === 0 && <p className="text-sm text-muted">Todavía no hay borradores.</p>}
      {!!registro?.length && (
        <ul className="divide-y divide-line" data-registro-ia>
          {registro.map((r) => (
            <li key={r.id} className="py-2 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-heading">{NOMBRE_TIPO_IA[r.tipo]} <Badge tone={ESTADO[r.estado][0]}>{ESTADO[r.estado][1]}</Badge></p>
              <p className="text-muted">
                Pidió: {r.generadoPor}, {formatDateTime(r.generadoAt)}
                {r.editadoPor && ` · Editó: ${r.editadoPor}, ${formatDateTime(r.editadoAt!)}`}
                {r.aprobadoPor && ` · Aprobó: ${r.aprobadoPor}, ${formatDateTime(r.aprobadoAt!)}`}
                {r.descartadoPor && ` · Descartó: ${r.descartadoPor}, ${formatDateTime(r.descartadoAt!)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
