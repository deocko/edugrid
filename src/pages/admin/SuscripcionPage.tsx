import { useCallback, useEffect, useState } from 'react'
import { FacturasSuscripcion } from '../../components/FacturasSuscripcion'
import { PrecioPlan } from '../../components/PrecioPlan'
import { TarjetaCampus } from '../../components/TarjetaCampus'
import { Badge, Button, Card, LinkButton, LoadingState, Modal, Notice, PageHeader, Table, TD, TH, type Tone } from '../../components/ui'
import { cuentaApi, hayServidor } from '../../data/cuenta'
import { saveFile } from '../../lib/env'
import { formatDate, formatDateTime, formatMoney, todayISO } from '../../lib/format'
import { useIdioma } from '../../lib/idioma'
import { crecimiento, tablaTarifas } from '../../lib/planes'
import type { EstadoSuscripcion, PanelSuscripcion } from '../../lib/suscripcion'
import { descargarAcuerdos, descargarLicencia } from '../../lib/suscripcionCliente'
import { useApp } from '../../state/context'

const TONO: Record<EstadoSuscripcion, Tone> = { activa: 'exito', en_gracia: 'aviso', suspendida: 'peligro', cancelada: 'peligro' }
const msg = (e: unknown, def: string) => (e instanceof Error ? e.message : def)

/** Configuración → Suscripción (Mensaje 40): estado, licencia, acuerdos aceptados, pagos, renovar, cancelar y exportar. */
export function SuscripcionPage() {
  const { cuenta, esDemo, repo, actualizarCuenta } = useApp()
  const { t } = useIdioma()
  const C = t.contratacion
  const [panel, setPanel] = useState<PanelSuscripcion | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [cancelando, setCancelando] = useState(false)
  const token = cuenta?.token ?? ''

  const cargar = useCallback(async () => {
    if (!token) return
    try {
      setPanel(await cuentaApi.suscripcion(token))
      setError('')
    } catch (e) {
      setError(msg(e, C.error))
    }
  }, [token, C.error])

  useEffect(() => {
    void cargar()
  }, [cargar])

  /** Después de cambiar algo, la sesión trae el estado nuevo (banner) y el panel se vuelve a leer. */
  const refrescar = async () => {
    await cargar()
    if (token) actualizarCuenta(await cuentaApi.sesion(token))
  }

  const exportar = async () => {
    // Todo lo de la escuela en un archivo: funciona aunque la suscripción esté suspendida (solo lectura).
    const datos = await repo.snapshot()
    const blob = new Blob([JSON.stringify({ exportadoAt: new Date().toISOString(), escuela: cuenta?.escuela.nombre ?? datos.meta.school.name, datos }, null, 2)], { type: 'application/json' })
    await saveFile(blob, `edugrid-${cuenta?.escuela.subdominio || 'escuela'}-datos-${todayISO()}.json`)
  }

  const accion = async (fn: () => Promise<unknown>, ok?: string) => {
    setAviso('')
    setError('')
    try {
      await fn()
      if (ok) setAviso(ok)
      await refrescar()
    } catch (e) {
      setError(msg(e, C.error))
    }
  }

  const botonExportar = (
    <Button variant="secundario" icon="descargar" onClick={() => void exportar()} data-exportar-todo>
      {C.exportar}
    </Button>
  )

  if (esDemo || !hayServidor() || !cuenta)
    return (
      <>
        <PageHeader title={C.panelTitulo} subtitle={C.panelSub} />
        <Notice tone="info">{C.sinServidor}</Notice>
      </>
    )
  if (!panel)
    return (
      <>
        <PageHeader title={C.panelTitulo} subtitle={C.panelSub} />
        {error ? <Notice tone="peligro">{error}</Notice> : <LoadingState />}
      </>
    )

  const s = panel.suscripcion
  const vigente = s ? panel.pagos.find((p) => p.licenciaFolio === s.licenciaFolio) ?? panel.pagos[0] : null
  const pendientes = panel.pagos.filter((p) => p.correoEstado === 'pendiente')
  const nombreDoc = C.nombreDoc
  // Mensaje 43: el precio se adecua solo al conteo REAL de alumnos; si la escuela creció, se explica.
  const hoy = panel.alumnosRegistrados
  const creci = s && hoy > s.alumnos ? crecimiento(s.alumnos, hoy, tablaTarifas(panel.versionTarifas)) : null
  return (
    <>
      <PageHeader title={C.panelTitulo} subtitle={C.panelSub} />
      <div className="grid gap-4" data-panel-suscripcion data-estado={s?.estado ?? 'sin'}>
        {aviso && <Notice tone="exito">{aviso}</Notice>}
        {error && <Notice tone="peligro">{error}</Notice>}

        <Card title={C.estado}>
          {s ? (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={TONO[s.estado]}>{C.estados[s.estado]}</Badge>
                <span className="font-semibold text-heading">{C.plan(s.plan, s.alumnos)}</span>
              </div>
              <p>{C.vigenteHasta(formatDate(s.finAt), s.diasRestantes)}</p>
              {s.canceladaAt && s.estado === 'activa' && (
                <div className="flex flex-wrap items-center gap-2">
                  <Notice tone="aviso">{C.canceladaHasta(formatDate(s.finAt))}</Notice>
                  <Button variant="secundario" onClick={() => void accion(() => cuentaApi.suscripcionReanudar(token))}>{C.quitarCancelacion}</Button>
                </div>
              )}
              {s.bloqueada && (
                <Notice tone="peligro">
                  {C.bannerSuspendida} {C.bannerSigue} {C.bannerPausa} {s.estado === 'cancelada' ? C.bannerEliminar : C.bannerConserva(formatDate(s.eliminacionAt))}
                </Notice>
              )}
              <p className="text-sm text-muted">{C.renovarAyuda(panel.aceptoVersionVigente)}</p>
              <div className="flex flex-wrap gap-2">
                <LinkButton to="/contratar" icon="tarjeta">{s.bloqueada ? C.bannerReactivar : C.renovar}</LinkButton>
                {!s.canceladaAt && !s.bloqueada && (
                  <Button variant="fantasma" onClick={() => setCancelando(true)} data-cancelar>{C.cancelar}</Button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              <p>{C.sinSuscripcion}</p>
              <LinkButton to="/contratar" icon="tarjeta" className="w-fit">{C.contratar}</LinkButton>
            </div>
          )}
        </Card>

        <TarjetaCampus panel={panel} token={token} alCambiar={refrescar} avisar={(ok, err) => { setAviso(ok); setError(err) }} />

        <Card title={C.hoyTitulo}>
          <div className="grid gap-3" data-plan-hoy data-alumnos-hoy={hoy}>
            {hoy > 0 ? (
              <>
                <p>{C.alumnosHoy(hoy)}</p>
                {creci && s && (
                  <div data-crecimiento={creci.bajo ? 'bajo' : 'igual'}>
                    <Notice tone="exito">{creci.bajo ? C.creciste(s.alumnos, hoy, creci.porAlumnoAntes, creci.porAlumnoAhora) : C.crecisteIgual(s.alumnos, hoy)}</Notice>
                  </div>
                )}
                {panel.productoContratado !== 'campus' && <PrecioPlan alumnos={hoy} plan={s?.plan ?? null} fundadora={panel.fundadora} tarifas={tablaTarifas(panel.versionTarifas)} conEscala />}
                {s && <p className="text-sm text-muted">{C.siguientePago}</p>}
              </>
            ) : (
              <p className="text-sm text-muted">{C.sinAlumnosHoy}</p>
            )}
          </div>
        </Card>

        {pendientes.map((p) => (
          <div key={p.id} className="grid gap-2" data-correo-pendiente={p.licenciaFolio}>
            <Notice tone="aviso">{C.correoPendiente(p.licenciaFolio)}</Notice>
            <Button
              variant="secundario"
              className="w-fit"
              icon="correo"
              onClick={() =>
                void accion(async () => {
                  const r = await cuentaApi.suscripcionReenviar(token, p.id)
                  if (!r.enviado) throw new Error(C.noReenviado(r.motivo ?? ''))
                }, C.reenviado)
              }
            >
              {C.reenviar}
            </Button>
          </div>
        ))}

        {panel.avisos.length > 0 && (
          <Card title={C.avisosPanel}>
            <ul className="grid gap-1" data-avisos-panel>
              {panel.avisos.map((a) => (
                <li key={a.clave} className="text-sm">
                  <span className="font-semibold">{formatDate(a.at)}:</span> {C.aviso[a.tipo]}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title={C.licencia}>
          {vigente ? (
            <div className="grid gap-3">
              <p className="text-lg font-bold text-heading" data-folio-licencia={vigente.licenciaFolio}>
                {vigente.licenciaFolio} {vigente.modo === 'pruebas' && <Badge tone="info">{C.prueba}</Badge>}
              </p>
              <p className="text-sm">{C.vigencia(formatDate(vigente.inicioAt), formatDate(vigente.finAt))}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secundario" icon="descargar" onClick={() => void descargarLicencia(vigente, panel.escuela)} data-descargar-licencia>{C.descargarLicencia}</Button>
                <Button
                  variant="secundario"
                  icon="descargar"
                  onClick={() => void descargarAcuerdos(panel.aceptaciones.filter((a) => a.version === vigente.versionTerminos), panel.escuela, vigente.versionTerminos)}
                  data-descargar-terminos
                >
                  {C.descargarTerminos}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">{C.sinSuscripcion}</p>
          )}
        </Card>

        <Card title={C.acuerdos}>
          {panel.aceptaciones.length ? (
            <Table caption={C.acuerdos}>
              <thead>
                <tr>
                  <th className={TH}>{C.documento}</th>
                  <th className={TH}>{C.version}</th>
                  <th className={TH}>{C.aceptadoEl}</th>
                  <th className={TH}>{C.porQuien}</th>
                  <th className={TH}>{C.huella}</th>
                </tr>
              </thead>
              <tbody>
                {panel.aceptaciones.map((a) => (
                  <tr key={a.id} data-aceptacion={a.documento}>
                    <td className={TD}>{nombreDoc[a.documento]}</td>
                    <td className={TD}>{a.version}</td>
                    <td className={TD}>{formatDateTime(a.aceptadaAt)}</td>
                    <td className={TD}>{a.nombre}</td>
                    <td className={`${TD} font-mono text-xs`} title={a.hash}>{a.hash.slice(0, 12)}…</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-muted">—</p>
          )}
        </Card>

        <Card title={C.pagos}>
          {panel.pagos.length ? (
            <Table caption={C.pagos}>
              <thead>
                <tr>
                  <th className={TH}>{C.fecha}</th>
                  <th className={TH}>{C.folio}</th>
                  <th className={TH}>{C.periodo}</th>
                  <th className={TH}>{C.subtotal}</th>
                  <th className={TH}>{C.iva}</th>
                  <th className={TH}>{C.monto}</th>
                  <th className={TH}>{C.referencia}</th>
                </tr>
              </thead>
              <tbody>
                {panel.pagos.map((p) => (
                  <tr key={p.id} data-pago={p.licenciaFolio}>
                    <td className={TD}>{formatDate(p.pagadoAt)}</td>
                    <td className={TD}>
                      {p.licenciaFolio} {p.modo === 'pruebas' && <Badge tone="info">{C.prueba}</Badge>}
                    </td>
                    <td className={TD}>{formatDate(p.inicioAt)} – {formatDate(p.finAt)}</td>
                    <td className={TD}>{formatMoney(p.subtotal)}</td>
                    <td className={TD}>{formatMoney(p.iva)}</td>
                    <td className={`${TD} font-semibold`}>{formatMoney(p.total)}</td>
                    <td className={`${TD} font-mono text-xs`}>{p.ordenId}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-muted">—</p>
          )}
        </Card>

        <FacturasSuscripcion token={token} pagos={panel.pagos} />

        <Card title={C.exportar}>
          <p className="mb-3 text-sm text-muted">{C.exportarAyuda}</p>
          {botonExportar}
        </Card>

        {panel.puedeSimular && s && (
          <Card title={C.simular}>
            <div className="flex flex-wrap gap-2" data-simular>
              {Object.entries(C.simularAcciones).map(([k, label]) => (
                <Button key={k} variant="fantasma" onClick={() => void accion(() => cuentaApi.suscripcionSimular(token, k))} data-simular-accion={k}>
                  {label}
                </Button>
              ))}
            </div>
          </Card>
        )}
      </div>

      <Modal open={cancelando} onClose={() => setCancelando(false)} title={C.cancelar}>
        <p className="mb-4">{C.cancelarConfirmar}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="peligro"
            onClick={() => {
              setCancelando(false)
              void accion(() => cuentaApi.suscripcionCancelar(token))
            }}
            data-confirmar-cancelar
          >
            {C.cancelarSi}
          </Button>
          <Button variant="secundario" onClick={() => setCancelando(false)}>{C.cancelarNo}</Button>
        </div>
      </Modal>
    </>
  )
}
