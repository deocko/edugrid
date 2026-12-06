import { DOCUMENTOS } from '../data/legal'
import { useIdioma } from '../lib/idioma'
import { DocumentoLegal } from './legal/DocumentoLegal'

// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// El texto vive en src/data/legal/terminos.ts (Mensaje 40); al cambiarlo, sube TERMINOS_VERSION.

/** /terminos: términos y condiciones de la plataforma (borrador). */
export function Terminos() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.terminosTitulo} subtitulo={t.legal.terminosSub} doc={DOCUMENTOS.terminos} />
}

/** /acuerdo-tratamiento-datos: Acuerdo de Tratamiento de Datos (Escuela responsable, EDUGRID encargado). */
export function AcuerdoTratamiento() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.acuerdoTitulo} subtitulo={t.legal.acuerdoSub} doc={DOCUMENTOS['acuerdo-tratamiento']} />
}

/** /licencia-uso: texto de la Licencia de Uso que se emite con cada pago. */
export function LicenciaUso() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.licenciaTitulo} subtitulo={t.legal.licenciaSub} doc={DOCUMENTOS['licencia-uso']} />
}
