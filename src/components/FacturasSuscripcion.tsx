import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Badge, Button, Card, Field, Input, LoadingState, Notice, Select, TD, TH, Table } from './ui'
import { cuentaApi } from '../data/cuenta'
import { saveFile } from '../lib/env'
import { formatDateTime, formatMoney } from '../lib/format'
import {
  blobDeArchivo,
  ETIQUETA_ESTADO_CFDI,
  REGIMENES_RECEPTOR,
  TONO_ESTADO_CFDI,
  USOS_CFDI_SUSCRIPCION,
  validarDatosFiscales,
  type CampoFiscal,
  type DatosFiscales,
  type PanelFacturacion,
} from '../lib/facturacion'
import type { PagoSuscripcion } from '../lib/suscripcion'

const VACIOS: DatosFiscales = { rfc: '', razonSocial: '', codigoPostal: '', regimen: '', usoCfdi: 'G03' }
const msg = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar. Intenta de nuevo.')

/**
 * Mensaje 67 — Configuración → Suscripción → Facturación: datos fiscales de la escuela (receptora del CFDI de
 * su suscripción a EDUGRID) y sus comprobantes. Solo un comprobante TIMBRADO se descarga como factura; los
 * demás estados dicen por qué todavía no hay factura.
 */
export function FacturasSuscripcion({ token, pagos }: { token: string; pagos: PagoSuscripcion[] }) {
  const [panel, setPanel] = useState<PanelFacturacion | null>(null)
  const [form, setForm] = useState<DatosFiscales>(VACIOS)
  const [errores, setErrores] = useState<Partial<Record<CampoFiscal, string>>>({})
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const p = await cuentaApi.facturacion(token)
      setPanel(p)
      if (p.datos) setForm(p.datos)
    } catch (e) {
      setError(msg(e))
    }
  }, [token])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    setAviso('')
    setError('')
    const v = validarDatosFiscales(form)
    setErrores(v.errores)
    if (!v.datos) return
    setOcupado(true)
    try {
      const p = await cuentaApi.facturacionDatos(token, v.datos)
      setPanel(p)
      if (p.datos) setForm(p.datos)
      setAviso('Datos fiscales guardados.')
    } catch (e) {
      setError(msg(e))
    } finally {
      setOcupado(false)
    }
  }

  const solicitar = async (pagoId: string) => {
    setAviso('')
    setError('')
    setOcupado(true)
    try {
      const c = await cuentaApi.facturacionSolicitar(token, pagoId)
      setAviso(c.estado === 'timbrado' ? 'Factura timbrada. Ya puedes descargar el XML y el PDF.' : `La factura quedó en «${ETIQUETA_ESTADO_CFDI[c.estado]}».`)
      await cargar()
    } catch (e) {
      setError(msg(e))
    } finally {
      setOcupado(false)
    }
  }

  const descargar = async (id: string, formato: 'xml' | 'pdf') => {
    setError('')
    try {
      const a = await cuentaApi.facturacionDescargar(token, id, formato)
      await saveFile(blobDeArchivo(a), a.nombre)
    } catch (e) {
      setError(msg(e))
    }
  }

  if (!panel) return <Card title="Facturación (CFDI)">{error ? <Notice tone="peligro">{error}</Notice> : <LoadingState />}</Card>
  const folio = new Map(pagos.map((p) => [p.id, p]))
  const campo = (k: CampoFiscal) => ({ value: form[k], onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }), 'aria-invalid': Boolean(errores[k]) })
  return (
    <Card title="Facturación (CFDI)">
      <div className="grid gap-4" data-facturacion data-estado={panel.estado.lista ? panel.estado.modo : 'no-lista'}>
        {panel.estado.modo === 'sandbox' && panel.estado.lista && (
          <Notice tone="aviso">Facturación en modo de pruebas (sandbox): los comprobantes no tienen validez fiscal.</Notice>
        )}
        {!panel.estado.lista && <Notice tone="info">La facturación todavía no está activa. Puedes guardar tus datos fiscales y te facturamos en cuanto se active.</Notice>}
        {aviso && <div role="status"><Notice tone="exito" icon="check">{aviso}</Notice></div>}
        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}

        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => void guardar(e)} noValidate data-datos-fiscales>
          <p className="text-sm text-muted sm:col-span-2">Tal como aparecen en la Constancia de Situación Fiscal de la escuela. La razón social va sin el régimen societario (sin «S.A. de C.V.»).</p>
          <Field label="RFC" hint={errores.rfc}>{(id) => <Input id={id} autoComplete="off" maxLength={13} {...campo('rfc')} />}</Field>
          <Field label="Código postal del domicilio fiscal" hint={errores.codigoPostal}>{(id) => <Input id={id} inputMode="numeric" maxLength={5} {...campo('codigoPostal')} />}</Field>
          <div className="sm:col-span-2">
            <Field label="Nombre o razón social" hint={errores.razonSocial}>{(id) => <Input id={id} maxLength={254} {...campo('razonSocial')} />}</Field>
          </div>
          <Field label="Régimen fiscal" hint={errores.regimen}>
            {(id) => (
              <Select id={id} {...campo('regimen')}>
                <option value="">Elige…</option>
                {Object.entries(REGIMENES_RECEPTOR).map(([k, r]) => (
                  <option key={k} value={k}>{k} · {r.nombre}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Uso del CFDI" hint={errores.usoCfdi}>
            {(id) => (
              <Select id={id} {...campo('usoCfdi')}>
                {Object.entries(USOS_CFDI_SUSCRIPCION).map(([k, n]) => (
                  <option key={k} value={k}>{k} · {n}</option>
                ))}
              </Select>
            )}
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={ocupado} data-guardar-fiscales>{ocupado ? 'Guardando…' : 'Guardar datos fiscales'}</Button>
          </div>
        </form>

        {panel.comprobantes.length > 0 && (
          <Table caption="Comprobantes de la suscripción">
            <thead>
              <tr>
                <th className={TH}>Licencia</th>
                <th className={TH}>Estado</th>
                <th className={TH}>Folio fiscal (UUID)</th>
                <th className={TH}>Total</th>
                <th className={TH}>Archivos</th>
              </tr>
            </thead>
            <tbody>
              {panel.comprobantes.map((c) => (
                <tr key={c.id} data-cfdi={c.estado}>
                  <td className={TD}>{c.licenciaFolio}</td>
                  <td className={TD}>
                    <Badge tone={TONO_ESTADO_CFDI[c.estado]}>{ETIQUETA_ESTADO_CFDI[c.estado]}</Badge> {c.modo === 'sandbox' && c.uuid && <Badge tone="info">Sandbox</Badge>}
                    {c.timbradoAt && <span className="block text-xs text-muted">{formatDateTime(c.timbradoAt)}</span>}
                  </td>
                  <td className={`${TD} font-mono text-xs`}>{c.uuid ?? '—'}</td>
                  <td className={TD}>{formatMoney(c.total)}</td>
                  <td className={TD}>
                    {c.descargable ? (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secundario" icon="descargar" onClick={() => void descargar(c.id, 'pdf')} data-descargar-cfdi="pdf">PDF</Button>
                        <Button variant="secundario" icon="descargar" onClick={() => void descargar(c.id, 'xml')} data-descargar-cfdi="xml">XML</Button>
                      </div>
                    ) : c.estado === 'sin-datos' && panel.datos && panel.estado.lista && folio.has(c.pagoId) ? (
                      <Button variant="secundario" disabled={ocupado} onClick={() => void solicitar(c.pagoId)} data-solicitar-cfdi>Solicitar factura</Button>
                    ) : (
                      <span className="text-xs text-muted">{c.estado === 'error' ? 'EDUGRID lo está revisando.' : 'Sin factura todavía.'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </Card>
  )
}
