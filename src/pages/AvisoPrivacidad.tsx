import { useIdioma } from '../lib/idioma'
import { DOCUMENTOS } from '../lib/legal'
import { DocumentoLegal } from './legal/DocumentoLegal'

// Aviso de privacidad de la PLATAFORMA (LFPDPPP), distinto del aviso de cada escuela (/privacidad).
// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// El texto vive en src/lib/legal/avisoPrivacidad.ts (Mensaje 40): al cambiarlo, sube TERMINOS_VERSION.

/** /aviso-privacidad: aviso de privacidad de la plataforma (borrador). */
export function AvisoPrivacidad() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.avisoTitulo} subtitulo={t.legal.avisoSub} documento={DOCUMENTOS['aviso-privacidad']} />
}

/** /acuerdo-tratamiento-datos: Acuerdo de Tratamiento de Datos (Mensaje 40, borrador). */
export function AcuerdoTratamiento() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.tratamientoTitulo} subtitulo={t.legal.tratamientoSub} documento={DOCUMENTOS['tratamiento-datos']} />
}

/** /licencia-de-uso: modelo de la Licencia de Uso que se emite con cada pago (Mensaje 40, borrador). */
export function LicenciaUso() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.licenciaTitulo} subtitulo={t.legal.licenciaSub} documento={DOCUMENTOS.licencia} />
}
