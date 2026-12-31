import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, EmptyState, LoadingState } from '../../components/ui'
import { cuentaApi } from '../../data/cuenta'
import { cotizadorEs } from '../../lib/idiomaCotizador'
import type { EstadoSolicitud, SolicitudGuardada } from '../../lib/solicitudPrueba'

const ESTADO: Record<EstadoSolicitud, { texto: string; tono: 'info' | 'exito' | 'neutro' }> = {
  nueva: { texto: 'Nueva', tono: 'info' },
  contactada: { texto: 'Contactada', tono: 'exito' },
  cerrada: { texto: 'Cerrada', tono: 'neutro' },
}

const fecha = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(new Date(iso))

/**
 * Solicitudes de prueba gratuita que llegan del cotizador público (Mensaje 61), junto a los contactos del chat de ayuda.
 * El servidor solo las entrega con el pase del segundo factor. Solo lectura: en esta fase no se envían correos ni se
 * cambia el estado desde aquí.
 */
export function SolicitudesPrueba({ token, pase, onFallo }: { token: string; pase: string; onFallo: (e: unknown) => void }) {
  const [datos, setDatos] = useState<{ solicitudes: SolicitudGuardada[]; nuevas: number } | null>(null)
  const cargar = useCallback(() => cuentaApi.plataformaSolicitudes(token, pase).then(setDatos, onFallo), [token, pase, onFallo])
  useEffect(() => void cargar(), [cargar])

  let cuerpo
  if (!datos) cuerpo = <LoadingState label="Cargando solicitudes…" />
  else if (datos.solicitudes.length === 0) cuerpo = <EmptyState icon="correo" title="Todavía no hay solicitudes">Las solicitudes del cotizador público aparecerán aquí.</EmptyState>
  else
    cuerpo = (
      <ul className="grid gap-3" data-solicitudes-lista>
        {datos.solicitudes.map((s) => (
          <li key={s.id} className="min-w-0 rounded-xl border border-line bg-surface p-4" data-solicitud-id={s.id} data-solicitud-estado={s.estado}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 font-bold break-words text-heading">{s.escuela}</h3>
              <Badge tone={ESTADO[s.estado].tono}>{ESTADO[s.estado].texto}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">{fecha(s.creada)}</p>
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
              <Dato etiqueta="Nivel" valor={cotizadorEs.niveles[s.nivel] ?? s.nivel} />
              <Dato etiqueta="Alumnos" valor={s.alumnos.toLocaleString('es-MX')} />
              <Dato etiqueta="Interés" valor={cotizadorEs.escenarios[s.escenario]?.nombre ?? s.escenario} />
              <Dato etiqueta="Contacto" valor={s.nombre} />
              <div className="min-w-0">
                <dt className="text-muted">Correo</dt>
                <dd><a href={`mailto:${s.correo}`} className="inline-flex min-h-11 items-center font-semibold break-all text-link underline">{s.correo}</a></dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Teléfono</dt>
                <dd><a href={`tel:${s.telefono.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-11 items-center font-semibold whitespace-nowrap text-link underline">{s.telefono}</a></dd>
              </div>
            </dl>
            {s.mensaje && <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm whitespace-pre-line break-words text-ink">{s.mensaje}</p>}
          </li>
        ))}
      </ul>
    )

  return (
    <Card title={`Solicitudes de prueba del cotizador${datos ? ` (${datos.nuevas} ${datos.nuevas === 1 ? 'nueva' : 'nuevas'})` : ''}`}>
      <div data-plataforma-solicitudes>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 basis-60 text-xs text-muted">Escuelas que pidieron su prueba de 30 días desde el cotizador público. Usa sus datos solo para contactarlas.</p>
          <Button variant="secundario" icon="girar" onClick={() => void cargar()}>Actualizar</Button>
        </div>
        {cuerpo}
      </div>
    </Card>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{etiqueta}</dt>
      <dd className="font-semibold break-words text-heading">{valor}</dd>
    </div>
  )
}
