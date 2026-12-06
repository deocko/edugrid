import { DOCUMENTOS } from '../data/legal'
import { useIdioma } from '../lib/idioma'
import { DocumentoLegal } from './legal/DocumentoLegal'

// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Aviso de privacidad de la PLATAFORMA (LFPDPPP), distinto del aviso de cada escuela (/privacidad).
// El texto vive en src/data/legal/avisoPrivacidad.ts (Mensaje 40); al cambiarlo, sube TERMINOS_VERSION.

/** /aviso-privacidad: aviso de privacidad de la plataforma (borrador). */
export function AvisoPrivacidad() {
  const { t } = useIdioma()
  return <DocumentoLegal titulo={t.legal.avisoTitulo} subtitulo={t.legal.avisoSub} doc={DOCUMENTOS['aviso-privacidad']} />
}
