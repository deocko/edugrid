import { useIdioma } from '../lib/idioma'
import { DOCUMENTOS } from '../lib/legal'
import { DocumentoLegal } from './legal/DocumentoLegal'

// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// El texto vive en src/lib/legal/terminos.ts (Mensaje 40): al cambiarlo, sube TERMINOS_VERSION en src/lib/legal.ts.

/** /terminos: términos y condiciones de la plataforma (borrador). */
export function Terminos() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.terminosTitulo} subtitulo={t.legal.terminosSub} documento={DOCUMENTOS.terminos} />
}
