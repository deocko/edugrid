import type { SemillaDemo } from '../lib/demoCampus'

let pedida: Promise<SemillaDemo> | null = null

/**
 * Datos de ejemplo del Colegio Demo (src/data/seed.json, 400 KB). Mensaje 96: se descargan aparte y solo donde hacen
 * falta (la copia sin servidor y el campus de muestra de la demo); antes viajaban en el código de todas las pantallas.
 */
export function cargarSemillaDemo(): Promise<SemillaDemo> {
  pedida ??= import('./seed.json').then(
    (m) => m.default as unknown as SemillaDemo,
    (e: unknown) => {
      pedida = null
      throw e
    },
  )
  return pedida
}
