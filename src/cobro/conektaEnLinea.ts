/**
 * Adaptador real de Conekta para las colegiaturas (Mensaje 29). No guarda ni ve llaves: le pide al servidor
 * de EDUGRID cada orden, y el servidor la crea con la llave privada de la ESCUELA. El dinero llega a la
 * cuenta Conekta de la escuela. La tarjeta se escribe en la página segura de Conekta (nunca en EDUGRID).
 */
import { cuentaApi } from '../data/cuenta'
import type { OrdenCobro, PasarelaCobro, ResultadoCobro } from './pasarela'

export class ConektaEnLinea implements PasarelaCobro {
  readonly nombre = 'Conekta (cuenta de la escuela)'
  readonly demo = false
  private readonly token: string | undefined
  constructor(token: string | undefined) {
    this.token = token
  }
  async crearOrden(o: OrdenCobro): Promise<ResultadoCobro> {
    if (!o.cargoId) throw new Error('Falta el cargo que se paga.')
    return cuentaApi.conektaOrden(this.token, { cargoId: o.cargoId, monto: o.monto, metodo: o.metodo })
  }
  async simularConfirmacion(r: ResultadoCobro): Promise<ResultadoCobro> {
    const c = await cuentaApi.conektaConfirmar(this.token, r.id)
    return { ...r, estado: c.estado, ...(c.pago ? { pagoId: c.pago.id } : {}) }
  }
}
