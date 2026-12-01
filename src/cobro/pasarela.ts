/**
 * Pasarela de cobro de las COLEGIATURAS (familia → escuela). Es distinta de la que cobre la suscripción de
 * EDUGRID a la escuela: nunca se mezclan. El dinero va a la cuenta de la escuela (su Conekta y su CLABE).
 *
 * La forma sigue a Conekta (una orden con su cargo por tarjeta, SPEI o efectivo en OXXO). En este mensaje
 * solo existe `ConektaDemo`: no llama a Conekta, no mueve dinero y no usa llaves. La integración real va en
 * el servidor (cada escuela con su llave privada de Conekta, guardada como variable de entorno o en su
 * configuración cifrada), nunca en el navegador.
 */
import { referenciaOxxo, referenciaUnica } from '../lib/cobro'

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
  demo: boolean
}

export interface PasarelaCobro {
  readonly nombre: string
  readonly demo: boolean
  crearOrden(orden: OrdenCobro): Promise<ResultadoCobro>
  /** Solo demo: simula que el banco u OXXO confirmó el pago (en producción lo avisa el webhook de Conekta). */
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

/** Pasarela de colegiaturas de la escuela. Mientras no haya llaves de Conekta por escuela, siempre la demo. */
export const pasarelaDeEscuela = (): PasarelaCobro => new ConektaDemo()
