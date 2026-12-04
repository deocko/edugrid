// BORRADOR — pendiente de revisión de abogado antes de la primera venta real
// Documentos legales de la plataforma EDUGRID (Mensaje 23, ampliado en el Mensaje 40). La versión la
// usan las páginas legales, la casilla simple del registro y de las invitaciones, la contratación con
// scroll (/contratar) y el servidor al guardar cada aceptación. Al cambiar CUALQUIER texto de
// src/lib/legal/*.ts, sube esta versión: así cada aceptación apunta a la versión que la persona leyó
// y la renovación vuelve a pedir la lectura con scroll.
import { AVISO_PRIVACIDAD } from './legal/avisoPrivacidad.js'
import { LICENCIA } from './legal/licencia.js'
import { TERMINOS } from './legal/terminos.js'
import { TRATAMIENTO_DATOS } from './legal/tratamientoDatos.js'
import type { DocumentoDatos, DocumentoId } from './legal/tipos.js'

export type { Bloque, DocumentoDatos, DocumentoId, SeccionLegal } from './legal/tipos.js'
export { AVISO_BORRADOR } from './legal/tipos.js'

export const TERMINOS_VERSION = '2026-12-04-borrador'

export const DOCUMENTOS: Record<DocumentoId, DocumentoDatos> = {
  terminos: TERMINOS,
  'aviso-privacidad': AVISO_PRIVACIDAD,
  'tratamiento-datos': TRATAMIENTO_DATOS,
  licencia: LICENCIA,
}

/** Los 3 documentos que se aceptan por separado al contratar, cada uno con su casilla (la licencia no: se emite tras el pago). */
export const DOCUMENTOS_ACEPTACION = ['terminos', 'aviso-privacidad', 'tratamiento-datos'] as const satisfies readonly DocumentoId[]
export type DocumentoAceptacion = (typeof DOCUMENTOS_ACEPTACION)[number]
export const esDocumentoAceptacion = (v: unknown): v is DocumentoAceptacion => typeof v === 'string' && (DOCUMENTOS_ACEPTACION as readonly string[]).includes(v)

/** Página pública de cada documento. */
export const RUTA_DOCUMENTO: Record<DocumentoId, string> = {
  terminos: '/terminos',
  'aviso-privacidad': '/aviso-privacidad',
  'tratamiento-datos': '/acuerdo-tratamiento-datos',
  licencia: '/licencia-de-uso',
}

/** Llena las marcas {escuela}, {folio}… de la licencia. Las que no se den se quedan como están. */
export const llenar = (texto: string, valores: Record<string, string> = {}) => texto.replace(/\{(\w+)\}/g, (m, k: string) => valores[k] ?? m)

/**
 * Texto canónico de un documento: lo que se hashea (SHA-256) para la evidencia de aceptación y lo que
 * va en el PDF. Incluye el título y la versión, así que cambiar la versión cambia la huella.
 */
export function textoCanonico(doc: DocumentoDatos, version: string, valores: Record<string, string> = {}): string {
  const lineas = [doc.titulo, `Versión ${version}`, '']
  doc.secciones.forEach((s, i) => {
    lineas.push(`${i + 1}. ${s.titulo}`)
    for (const b of s.bloques) {
      if (typeof b === 'string') lineas.push(llenar(b, valores))
      else for (const x of b.lista) lineas.push(`- ${llenar(x, valores)}`)
    }
    lineas.push('')
  })
  return lineas.join('\n').trim()
}
