// Descargas de la licencia y de los acuerdos (Mensaje 40) en el navegador, con el mismo PDF que va por correo.
import { saveFile } from './env'
import type { AceptacionGuardada, PagoSuscripcion } from './suscripcion'

export async function descargarLicencia(p: PagoSuscripcion, escuela: { id: string; nombre: string }) {
  const { pdfLicencia } = await import('./licenciaPdf')
  const doc = await pdfLicencia(p, escuela)
  return saveFile(doc.output('blob'), `licencia-${p.licenciaFolio}.pdf`)
}

export async function descargarAcuerdos(aceptaciones: AceptacionGuardada[], escuela: { nombre: string }, version: string) {
  const { pdfAcuerdos } = await import('./licenciaPdf')
  const doc = await pdfAcuerdos(aceptaciones, escuela, {}, version)
  return saveFile(doc.output('blob'), `terminos-edugrid-${version}.pdf`)
}

/** Orden de Conekta pendiente de confirmar al volver de la página de pago. */
export const CLAVE_ORDEN = 'edugrid.contratar.orden'
