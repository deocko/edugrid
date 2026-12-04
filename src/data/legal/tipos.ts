// BORRADOR — pendiente de revisión de abogado antes de la primera venta real.
// Forma de los documentos legales de EDUGRID (Mensaje 40). El texto vive en archivos de datos
// (uno por documento en esta carpeta), nunca regado en los componentes: así se corrige por versión
// y el mismo texto se muestra en pantalla, se firma con su hash y se imprime en el PDF.

/** Párrafo (texto) o lista de viñetas. */
export type Bloque = string | { lista: string[] }

export interface SeccionLegal {
  titulo: string
  bloques: Bloque[]
}

/** Documentos que la Escuela acepta con su casilla al contratar, y la licencia (que se emite, no se acepta). */
export type DocumentoAceptable = 'terminos' | 'aviso-privacidad' | 'acuerdo-tratamiento'
export type DocumentoId = DocumentoAceptable | 'licencia-uso'

export interface DocumentoLegalDatos {
  id: DocumentoId
  titulo: string
  /** Página pública donde se puede leer completo. */
  ruta: string
  secciones: SeccionLegal[]
}
