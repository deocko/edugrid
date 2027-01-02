import type { Ejecutor } from './db.js'
import { enEscuela } from './servicio.js'
import { giroDe } from '../../src/lib/giro.js'
import { creaVocabulario } from '../../src/lib/vocabulario.js'

/** Mensaje 125: pasa un texto de un correo o aviso a las palabras del giro de la escuela (igual si es escolar). */
export type EnGiro = (texto: string) => string
const igual: EnGiro = (t) => t

/** `propios`: nombres y textos que escribió la escuela o una persona; no cambian. */
export const palabrasDe = (meta: { giro?: unknown } | null | undefined, propios: string[] = []): EnGiro => creaVocabulario(giroDe(meta), propios)?.es ?? igual

export async function palabrasDeEscuela(db: Ejecutor, escuela: string, propios: string[] = []): Promise<EnGiro> {
  const [f] = await enEscuela(db, escuela, [{ text: `select data->'giro' as giro from "escuelas" where school_id = $1`, params: [escuela] }])
  const g = f?.[0]?.giro
  return palabrasDe({ giro: typeof g === 'string' ? JSON.parse(g) : g }, propios)
}
