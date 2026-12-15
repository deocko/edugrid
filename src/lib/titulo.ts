import { useEffect } from 'react'

/**
 * Título de la pestaña por página (Mensaje 62): «<página> · EDUGRID» (o «· <escuela>» con marca propia).
 * Sin página, el título base, igual al <title> de index.html: «EDUGRID · Administra tu escuela».
 * BrandStyle fija la marca; cada pantalla pone su nombre con useTituloPagina (ya en el idioma elegido).
 */
export const TITULO_BASE = 'EDUGRID · Administra tu escuela'

let base = TITULO_BASE
let marca = 'EDUGRID'
let actual: { id: number; texto: string; completo: boolean } | null = null
let siguiente = 0

function aplicar() {
  if (typeof document === 'undefined') return
  document.title = !actual ? base : actual.completo ? actual.texto : `${actual.texto} · ${marca}`
}

/** Marca de la escuela (o EDUGRID): el título base y lo que va después del nombre de cada página. */
export function fijarMarcaTitulo(nuevaBase: string, nuevaMarca: string) {
  base = nuevaBase
  marca = nuevaMarca
  aplicar()
}

/** Pone el nombre de la página en la pestaña mientras la pantalla está montada. Con `completo`, el texto va tal cual. */
export function useTituloPagina(texto: string | null | undefined, completo = false) {
  useEffect(() => {
    if (!texto) return
    const id = ++siguiente
    actual = { id, texto, completo }
    aplicar()
    return () => {
      if (actual?.id === id) {
        actual = null
        aplicar()
      }
    }
  }, [texto, completo])
}

/**
 * Mensaje 71: <meta name="description"> de una página pública mientras está montada (la misma de su página estática,
 * src/lib/paginasPublicas.ts). Al salir regresa la del inicio.
 */
export function useDescripcionPagina(texto: string | null | undefined) {
  useEffect(() => {
    if (!texto || typeof document === 'undefined') return
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (!meta) return
    const antes = meta.content
    meta.content = texto
    return () => {
      meta.content = antes
    }
  }, [texto])
}
