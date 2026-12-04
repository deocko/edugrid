import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Card, LinkButton, LoadingState, Modal, Notice, PageHeader, Table, TD, TH, type Tone } from '../../components/ui'
import { cuentaApi } from '../../data/cuenta'
import type { PanelSuscripcion } from '../../data/suscripcionTipos'
import { formatDate, formatMoney } from '../../lib/format'
import { useIdioma } from '../../lib/idioma'
import type { EstadoSuscripcion } from '../../lib/planes'
import { descargarPdf, exportarTodo } from '../../lib/suscripcionCliente'
import { useStore } from '../../state/context'

const TONO: Record<EstadoSuscripcion, Tone> = { 'sin-suscripcion': 'neutro', activa: 'exito', en_gracia: 'aviso', suspendida: 'peligro', cancelada: 'aviso' }

/**
 * Configuración → Suscripción (Mensaje 40): estado y vigencia, licencia con su folio, documentos aceptados
 * (versión y fecha) con su PDF, historial de pagos, renovar, cancelar, exportar todos los datos y los
 * correos que no salieron para reenviarlos.
 */
export function SuscripcionPage() {
  const { cuenta, actualizarCuenta } = useStore()
  const { t } = useIdioma()
  const S = t.suscripcion
  const token = cuenta?.token ?? ''
  const [panel, setPanel] = useState<PanelSuscripcion | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)

  const cargar = useCallback(() => cuentaApi.suscripcion(token).then(setPanel, (e: unknown) => setError(e instanceof Error ? e.message : S.errCargar)), [token, S.errCargar])
  useEffect(() => {
    if (token) void cargar()
  }, [token, cargar])

  const accion = async (clave: string, fn: () => Promise<unknown>) => {
    setOcupado(clave)
    setError('')
    setAviso('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setOcupado(null)
    }
  }
  const refrescarSesion = async (p: PanelSuscripcion) => {
    setPanel(p)
    actualizarCuenta(await cuentaApi.sesion(token))
  }

  if (!cuenta) return <Notice tone="aviso">{S.sinSesion}</Notice>
  if (!panel) return error ? <Notice tone="peligro">{error}</Notice> : <LoadingState label={S.cargando} />
  const s = panel.suscripcion
  const estado: EstadoSuscripcion = s?.estado ?? 'sin-suscripcion'
  const licencia = panel.historial[0]

  return (
    <>
      <PageHeader title={S.panelTitulo} subtitle={S.panelSubtitulo} />
      <div className="grid gap-4" data-panel-suscripcion data-estado={estado}>
        {error && <Notice tone="peligro">{error}</Notice>}
        {aviso && <Notice tone="exito">{aviso}</Notice>}

        <Card title={S.panelTitulo} action={<Badge tone={TONO[estado]}>{S.estado[estado]}</Badge>}>
          {s ? (
            <div className="grid gap-2 text-sm">
              <p className="font-semibold text-heading">
                {S.planNombre[s.plan]} · {S.vigencia(formatDate(s.inicioAt), formatDate(s.finAt))}
              </p>
              {estado === 'cancelada' && <Notice tone="aviso">{S.canceladaAviso(formatDate(s.finAt))}</Notice>}
              {estado === 'en_gracia' && <Notice tone="aviso">{S.graciaTitulo(formatDate(s.suspensionAt))}</Notice>}
              {estado === 'suspendida' && (
                <Notice tone="peligro">
                  {S.suspendidaNo} {S.eliminacion(formatDate(s.eliminacionAt))}
                </Notice>
              )}
            </div>
          ) : (
            <p className="text-sm">{S.sinSuscripcion}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <LinkButton to="/contratar" icon="tarjeta">
              {!s ? S.contratar : estado === 'suspendida' ? S.reactivar : S.renovar}
            </LinkButton>
            {s && (estado === 'activa' || estado === 'en_gracia') && (
              <Button variant="fantasma" onClick={() => setConfirmarCancelar(true)} data-cancelar-suscripcion>
                {S.cancelar}
              </Button>
            )}
          </div>
        </Card>

        {licencia && (
          <Card title={S.licencia}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                <span className="block font-bold text-heading" data-folio-licencia={licencia.folio}>{licencia.folio}</span>
                {S.planNombre[licencia.plan]} · {S.plazoAlumnos(licencia.alumnos)} · {S.vigencia(formatDate(licencia.inicioAt), formatDate(licencia.finAt))}
              </p>
              <Button variant="secundario" icon="descargar" disabled={ocupado === 'lic'} onClick={() => void accion('lic', () => descargarPdf(token, 'licencia', licencia.folio))}>
                {S.descargar}
              </Button>
            </div>
          </Card>
        )}

        <Card title={S.acuerdos}>
          {panel.aceptaciones.length === 0 ? (
            <p className="text-sm text-muted">{S.sinAcuerdos}</p>
          ) : (
            <ul className="grid gap-3">
              {panel.aceptaciones.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3 last:border-0" data-aceptacion={a.documento}>
                  <div className="min-w-0 text-sm">
                    <p className="font-bold text-heading">{a.titulo}</p>
                    <p>
                      {S.version(a.version)} · {S.aceptadoPor(formatDate(a.aceptadaAt), a.nombre)}
                    </p>
                    <p className="truncate text-xs text-muted" title={a.hash}>
                      {S.huella}: <span className="font-mono" data-hash>{a.hash}</span>
                    </p>
                  </div>
                  <Button variant="secundario" icon="descargar" disabled={ocupado === a.id} onClick={() => void accion(a.id, () => descargarPdf(token, a.documento))}>
                    {S.descargar}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={S.historial}>
          {panel.historial.length === 0 ? (
            <p className="text-sm text-muted">{S.sinPagos}</p>
          ) : (
            <Table caption={S.historial}>
              <thead>
                <tr>
                  <th className={TH}>{S.colFolio}</th>
                  <th className={TH}>{S.colPlan}</th>
                  <th className={TH}>{S.colPeriodo}</th>
                  <th className={`${TH} text-right`}>{S.colTotal}</th>
                  <th className={TH}>{S.colPagado}</th>
                </tr>
              </thead>
              <tbody>
                {panel.historial.map((p) => (
                  <tr key={p.id} data-pago-suscripcion={p.folio}>
                    <td className={`${TD} font-semibold whitespace-nowrap`}>{p.folio}</td>
                    <td className={TD}>{S.planNombre[p.plan]}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {formatDate(p.inicioAt)} – {formatDate(p.finAt)}
                    </td>
                    <td className={`${TD} text-right whitespace-nowrap tabular-nums`}>{formatMoney(p.total)}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(p.pagadaAt)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        {panel.pendientes.length > 0 && (
          <Card title={S.pendientes}>
            <p className="mb-3 text-sm text-muted">{S.pendientesAyuda}</p>
            <ul className="grid gap-2">
              {panel.pendientes.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm" data-pendiente={p.tipo}>
                  <span>
                    <span className="font-semibold text-heading">{S.tipoAviso(p.tipo, p.folio)}</span> · {p.para ?? ''} · {formatDate(p.at)}
                    {p.motivo && <span className="block text-xs text-muted">{p.motivo}</span>}
                  </span>
                  {p.tipo === 'licencia' && p.folio && (
                    <Button
                      variant="secundario"
                      icon="enviar"
                      disabled={ocupado === p.id}
                      onClick={() =>
                        void accion(p.id, async () => {
                          const r = await cuentaApi.suscripcionReenviar(token, p.folio!)
                          if (!r.enviado) throw new Error(r.motivo ?? 'No se envió.')
                          setAviso(S.reenviado)
                          await cargar()
                        })
                      }
                    >
                      {S.reenviar}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title={S.exportar}>
          <p className="mb-3 text-sm">{S.exportarAyuda}</p>
          <Button variant="secundario" icon="descargar" disabled={ocupado === 'exportar'} onClick={() => void accion('exportar', () => exportarTodo(token, cuenta.escuela.subdominio || cuenta.escuela.id))} data-exportar-todo>
            {ocupado === 'exportar' ? S.exportando : S.exportar}
          </Button>
        </Card>

        {panel.puedeSimular && (
          <Card title={S.simularTitulo}>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(S.simular) as (keyof typeof S.simular)[]).map((k) => (
                <Button key={k} variant="fantasma" disabled={!!ocupado || (!s && k !== 'nueva-version')} onClick={() => void accion(`sim-${k}`, async () => refrescarSesion(await cuentaApi.suscripcionSimular(token, k)))} data-simular={k}>
                  {S.simular[k]}
                </Button>
              ))}
            </div>
          </Card>
        )}
      </div>

      <Modal open={confirmarCancelar} onClose={() => setConfirmarCancelar(false)} title={S.cancelarPregunta}>
        <p className="mb-4 text-sm">{s ? S.cancelarDetalle(formatDate(s.finAt)) : ''}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secundario" onClick={() => setConfirmarCancelar(false)}>
            {S.noCancelar}
          </Button>
          <Button
            variant="peligro"
            disabled={ocupado === 'cancelar'}
            onClick={() =>
              void accion('cancelar', async () => {
                await refrescarSesion(await cuentaApi.suscripcionCancelar(token))
                setConfirmarCancelar(false)
              })
            }
            data-confirmar-cancelar
          >
            {S.siCancelar}
          </Button>
        </div>
      </Modal>
    </>
  )
}
