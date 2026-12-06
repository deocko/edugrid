// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Paquete de documentos legales de EDUGRID (Mensaje 40): uno por archivo en esta carpeta. El texto
// canónico de cada documento (lo que se firma con sha-256) sale de aquí, igual en el navegador y en
// el servidor: si alguien cambia una coma, el hash cambia y hay que subir TERMINOS_VERSION.
import { TERMINOS_VERSION } from '../../lib/legal.js'
import { ACUERDO_TRATAMIENTO } from './acuerdoTratamiento.js'
import { AVISO_PRIVACIDAD } from './avisoPrivacidad.js'
import { LICENCIA_USO } from './licenciaUso.js'
import { TERMINOS } from './terminos.js'
import type { DocumentoAceptable, DocumentoId, DocumentoLegalDatos } from './tipos.js'

export type { Bloque, DocumentoAceptable, DocumentoId, DocumentoLegalDatos, SeccionLegal } from './tipos.js'

export const DOCUMENTOS: Record<DocumentoId, DocumentoLegalDatos> = {
  terminos: TERMINOS,
  'aviso-privacidad': AVISO_PRIVACIDAD,
  'acuerdo-tratamiento': ACUERDO_TRATAMIENTO,
  'licencia-uso': LICENCIA_USO,
}

/** Los 3 que se aceptan por separado al contratar, en el orden en que se muestran. */
export const DOCUMENTOS_ACEPTABLES: DocumentoAceptable[] = ['terminos', 'aviso-privacidad', 'acuerdo-tratamiento']

export const esDocumentoAceptable = (v: unknown): v is DocumentoAceptable => typeof v === 'string' && (DOCUMENTOS_ACEPTABLES as string[]).includes(v)

/** Texto plano canónico: título, versión y secciones numeradas. Es exactamente lo que se firma. */
export function textoCanonico(doc: DocumentoLegalDatos, version = TERMINOS_VERSION): string {
  const lineas = [`${doc.titulo} — EDUGRID`, `Versión ${version}`, '']
  doc.secciones.forEach((s, i) => {
    lineas.push(`${i + 1}. ${s.titulo}`)
    for (const b of s.bloques) {
      if (typeof b === 'string') lineas.push(b)
      else for (const x of b.lista) lineas.push(`- ${x}`)
    }
    lineas.push('')
  })
  return lineas.join('\n').trim()
}

/** sha-256 en hexadecimal (Web Crypto: existe en el navegador y en Node 20+). */
export async function sha256(texto: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const hashDocumento = (id: DocumentoId, version = TERMINOS_VERSION) => sha256(textoCanonico(DOCUMENTOS[id], version))
