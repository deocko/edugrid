import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, EmptyState, LoadingState, Notice } from '../../components/ui'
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
 * Solicitudes de prueba gratuita que llegan del cotizador público (Mensaje 61). Solo se muestra dentro de /plataforma
 * y el servidor solo las entrega a la administración de la plataforma (EDUGRID_ADMINS_PLATAFORMA). Solo lectura:
 * en esta fase no se envían correos ni se cambia el estado desde aquí.
 */
export function SolicitudesPrueba({ token }: { token: string }) {
  const [datos, setDatos] = useState<{ solicitudes: SolicitudGuardada[]; nuevas: number } | null>(null)
  const [error, setError] = useState('')
  const cargar = useCallback(async () => {
    setError('')
    try {
      setDatos(await cuentaApi.plataformaSolicitudes(token))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes.')
    }
  }, [token])
  useEffect(() => {
    void cargar()
  }, [cargar])

  let cuerpo
  if (error) cuerpo = <div role="alert"><Notice tone="peligro">{error}</Notice></div>
  else if (!datos) cuerpo = <LoadingState label="Cargando solicitudes…" />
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
                <dd><a href={`mailto:${s.correo}`} className="font-semibold break-all text-link underline">{s.correo}</a></dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Teléfono</dt>
                <dd><a href={`tel:${s.telefono.replace(/[^\d+]/g, '')}`} className="font-semibold whitespace-nowrap text-link underline">{s.telefono}</a></dd>
              </div>
            </dl>
            {s.mensaje && <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm whitespace-pre-line break-words text-ink">{s.mensaje}</p>}
          </li>
        ))}
      </ul>
    )

  return (
    <section className="space-y-3" aria-labelledby="plataforma-solicitudes" data-plataforma-solicitudes>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="plataforma-solicitudes" className="text-lg font-bold text-heading">
          Solicitudes de prueba{datos ? ` (${datos.nuevas} ${datos.nuevas === 1 ? 'nueva' : 'nuevas'})` : ''}
        </h2>
        <Button variant="secundario" icon="girar" onClick={() => void cargar()}>Actualizar</Button>
      </div>
      <p className="text-sm text-muted">Llegan del cotizador público. Solo la administración de la plataforma las ve; no se comparten con ninguna escuela.</p>
      {cuerpo}
    </section>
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
