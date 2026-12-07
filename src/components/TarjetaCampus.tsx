import { useState } from 'react'
import { Badge, Button, Card, Modal, Notice } from './ui'
import { cuentaApi } from '../data/cuenta'
import { formatDate, formatMoney } from '../lib/format'
import { centavosCampusMensual, NOMBRE_PRODUCTO } from '../lib/productos'
import type { PanelSuscripcion } from '../lib/suscripcion'
import { CLAVE_ORDEN } from '../lib/suscripcionCliente'

/**
 * Mensaje 48 (T5): el campus virtual en Configuración → Suscripción. Una escuela con solo gestión lo añade
 * (pasa a gestión + campus, prorrateado al ciclo vigente y con el mismo pago de Conekta) y una con ambos lo
 * quita (vuelve a solo gestión al final del ciclo pagado, no a la mitad).
 */
export function TarjetaCampus({ panel, token, alCambiar, avisar }: { panel: PanelSuscripcion; token: string; alCambiar: () => Promise<void>; avisar: (ok: string, error: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [quitando, setQuitando] = useState(false)
  const alumnos = Math.max(1, panel.alumnosRegistrados || panel.suscripcion?.alumnos || 1)
  const campusMes = centavosCampusMensual(alumnos, { version: panel.versionTarifas }) / 100
  const contratado = panel.productoContratado
  const pr = panel.prorrateoCampus

  const cambiar = async (accion: 'agregar' | 'quitar') => {
    setOcupado(true)
    try {
      const r = await cuentaApi.suscripcionCampus(token, accion)
      if (r.estado === 'pago' && r.urlPago && r.ordenId) {
        // Mismo flujo de pago que la contratación: al volver, /contratar confirma la orden.
        sessionStorage.setItem(CLAVE_ORDEN, r.ordenId)
        location.assign(r.urlPago)
        return
      }
      const ok =
        r.estado === 'programado' && r.campusBajaAt
          ? `Listo. El campus virtual sigue activo hasta el ${formatDate(r.campusBajaAt)}, cuando termina tu ciclo pagado; la renovación ya no lo cobrará.`
          : r.estado === 'al-renovar'
            ? 'Listo. El campus virtual quedó en tu plan y se cobra a partir de la siguiente renovación.'
            : accion === 'agregar'
              ? 'Listo. El campus virtual ya está activo: aparece la pestaña Campus en todos los perfiles.'
              : 'Listo. Quitaste el campus virtual.'
      await alCambiar()
      avisar(ok, '')
    } catch (e) {
      avisar('', e instanceof Error ? e.message : 'No se pudo cambiar el campus virtual.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Card title="Campus virtual">
      <div className="grid gap-3" data-tarjeta-campus data-producto={panel.producto} data-producto-contratado={contratado}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Producto contratado:</span>
          <Badge tone={contratado === 'base' ? 'info' : 'exito'}>{NOMBRE_PRODUCTO[contratado]}</Badge>
        </div>
        <p className="text-sm">
          El campus virtual cuesta <strong className="whitespace-nowrap">$3.50 por alumno al mes, IVA incluido</strong>, el mismo precio solo o junto con la gestión escolar. Es opcional: se puede añadir o quitar cuando quieras.
        </p>
        <p className="text-sm" data-campus-mensual={campusMes}>
          Con {alumnos.toLocaleString('es-MX')} {alumnos === 1 ? 'alumno' : 'alumnos'}: <strong className="whitespace-nowrap">{formatMoney(campusMes)} al mes</strong>, IVA incluido.
        </p>

        {contratado === 'base' && (
          <>
            {pr && pr.total > 0 && (
              <div data-prorrateo-campus={pr.total}>
                <Notice tone="info">
                  Hoy pagarías {formatMoney(pr.total)}, IVA incluido, por los {pr.dias} de {pr.diasPeriodo} días que faltan de tu ciclo. Desde la renovación se suma al precio de tu plan.
                </Notice>
              </div>
            )}
            <Button icon="mas" className="w-fit" disabled={ocupado} onClick={() => void cambiar('agregar')} data-agregar-campus>
              {pr && pr.total > 0 ? `Añadir campus y pagar ${formatMoney(pr.total)}` : 'Añadir campus virtual'}
            </Button>
          </>
        )}

        {contratado === 'ambos' && (
          <Button variant="fantasma" className="w-fit" disabled={ocupado} onClick={() => setQuitando(true)} data-quitar-campus>
            Quitar campus virtual
          </Button>
        )}

        {contratado === 'base' && panel.producto === 'ambos' && panel.campusBajaAt && (
          <div className="grid gap-2" data-campus-baja={panel.campusBajaAt}>
            <Notice tone="aviso">El campus virtual sigue activo hasta el {formatDate(panel.campusBajaAt)}, cuando termina tu ciclo pagado. La renovación ya no lo cobra.</Notice>
          </div>
        )}

        {contratado === 'campus' && <p className="text-sm text-muted">Tu escuela contrató solo el campus virtual. Para sumar la gestión escolar, escríbenos.</p>}
      </div>

      <Modal open={quitando} onClose={() => setQuitando(false)} title="Quitar campus virtual">
        <p className="mb-4">
          {panel.suscripcion?.estado === 'activa'
            ? `El campus seguirá activo hasta el ${formatDate(panel.suscripcion.finAt)}, cuando termina tu ciclo pagado. Desde la renovación solo se cobrará la gestión escolar.`
            : 'El campus virtual se quita ahora. Tu gestión escolar no cambia.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="peligro"
            onClick={() => {
              setQuitando(false)
              void cambiar('quitar')
            }}
            data-confirmar-quitar-campus
          >
            Sí, quitar el campus
          </Button>
          <Button variant="secundario" onClick={() => setQuitando(false)}>No, conservarlo</Button>
        </div>
      </Modal>
    </Card>
  )
}
