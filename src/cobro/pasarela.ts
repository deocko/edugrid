/**
 * Pasarela de cobro de las COLEGIATURAS (familia → escuela). Es distinta de la que cobre la suscripción de
 * EDUGRID a la escuela: nunca se mezclan. El dinero va a la cuenta de la escuela (su Conekta y su CLABE).
 *
 * La forma sigue a Conekta (una orden con su cargo por tarjeta, SPEI o efectivo en OXXO). `ConektaDemo` no
 * llama a Conekta, no mueve dinero y no usa llaves. Mensaje 29: cuando la escuela conectó su cuenta (sus
 * llaves, cifradas en el servidor), `pasarelaDeEscuela` usa `ConektaEnLinea`, que pide al servidor cada
 * orden; la llave privada nunca llega al navegador. Sin llaves (o sin servidor), sigue la demo.
 */
import type { Meta } from '../data/types'
import { conektaConectada, referenciaOxxo, referenciaUnica } from '../lib/cobro'
import { ConektaEnLinea } from './conektaEnLinea'

export type MetodoEnLinea = 'tarjeta' | 'spei' | 'oxxo'

export interface OrdenCobro {
  /** Monto en pesos (Conekta lo recibe en centavos: el adaptador real lo convierte). */
  monto: number
  moneda: 'MXN'
  metodo: MetodoEnLinea
  descripcion: string
  /** Fecha del cobro (la del día simulado en la demo). */
  fecha: string
  cliente: { nombre: string; correo: string }
  /** Tarjeta guardada: solo marca y últimos 4 (nunca el número completo ni el CVC). */
  tarjeta?: { marca: string; ultimos4: string; consecutivo: number }
  /** CLABE de la ESCUELA para SPEI (la de Configuración → Datos bancarios). */
  clabeEscuela?: string
  /** Cargo que se paga (el adaptador real lo manda al servidor, que toma el saldo de ahí). */
  cargoId?: string
}

export interface ResultadoCobro {
  /** Id de la orden en la pasarela. */
  id: string
  estado: 'pagado' | 'pendiente' | 'rechazado'
  referencia: string
  /** SPEI: CLABE a la que se transfiere. */
  clabe?: string
  /** OXXO: código para pagar en tienda. */
  codigoOxxo?: string
  /** Tarjeta con Conekta real: página segura de Conekta donde la familia escribe su tarjeta. */
  urlPago?: string
  /** Conekta real: el servidor ya registró el pago (y su recibo) al confirmar. */
  pagoId?: string
  demo: boolean
}

export interface PasarelaCobro {
  readonly nombre: string
  readonly demo: boolean
  crearOrden(orden: OrdenCobro): Promise<ResultadoCobro>
  /**
   * Demo: simula que el banco u OXXO confirmó el pago. Real: pregunta al servidor si Conekta ya lo cobró
   * (en producción además lo aplica solo el aviso de pagos de Conekta).
   */
  simularConfirmacion(r: ResultadoCobro): Promise<ResultadoCobro>
}

export class ConektaDemo implements PasarelaCobro {
  readonly nombre = 'Conekta (demo, sin cargo real)'
  readonly demo = true
  async crearOrden(o: OrdenCobro): Promise<ResultadoCobro> {
    const id = `ord_demo_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
    if (o.metodo === 'tarjeta') {
      if (!o.tarjeta) return { id, estado: 'rechazado', referencia: '', demo: true }
      return { id, estado: 'pagado', referencia: `DEMO-TAR-${String(o.tarjeta.consecutivo).padStart(4, '0')}`, demo: true }
    }
    if (o.metodo === 'spei') {
      if (!o.clabeEscuela) return { id, estado: 'rechazado', referencia: '', demo: true }
      return { id, estado: 'pendiente', referencia: referenciaUnica('DEMO-SPEI', o.fecha), clabe: o.clabeEscuela, demo: true }
    }
    return { id, estado: 'pendiente', referencia: referenciaUnica('DEMO-OXXO', o.fecha), codigoOxxo: referenciaOxxo(), demo: true }
  }
  async simularConfirmacion(r: ResultadoCobro): Promise<ResultadoCobro> {
    return { ...r, estado: 'pagado' }
  }
}

/**
 * Pasarela de colegiaturas de la escuela: la cuenta Conekta de la escuela si ya la conectó (y hay servidor);
 * si no, la demo. Si la escuela borra sus llaves, vuelve sola a la demo.
 */
export const pasarelaDeEscuela = (meta?: Partial<Meta>, token?: string, hayServidor = false): PasarelaCobro =>
  meta && hayServidor && conektaConectada(meta) ? new ConektaEnLinea(token) : new ConektaDemo()
