// BORRADOR — pendiente de revisión de abogado antes de la primera venta real
/**
 * Forma de los documentos legales de EDUGRID (Mensaje 40). Los textos viven en archivos de datos
 * (esta carpeta), nunca regados en los componentes: la página, la caja con scroll de /contratar,
 * el PDF y la huella (hash) que guarda el servidor salen del MISMO texto.
 */
export type DocumentoId = 'terminos' | 'aviso-privacidad' | 'tratamiento-datos' | 'licencia'

/** Un párrafo, o una lista con viñetas. */
export type Bloque = string | { lista: string[] }

export interface SeccionLegal {
  titulo: string
  bloques: Bloque[]
}

export interface DocumentoDatos {
  id: DocumentoId
  /** Título oficial (español). */
  titulo: string
  /** Aviso visible en el encabezado mientras el texto no tenga revisión legal. */
  borrador: string | null
  secciones: SeccionLegal[]
}

export const AVISO_BORRADOR = 'BORRADOR — pendiente de revisión de abogado antes de la primera venta real'
