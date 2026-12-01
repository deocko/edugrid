import type { Database, Meta, TableName, Tables } from './types'

/** Aviso de un adaptador que trabaja en segundo plano (el adaptador en línea). */
export type EventoRepositorio =
  | { tipo: 'datos' }
  | { tipo: 'error'; mensaje: string }
  /** La sesión ya no sirve (401): hay que volver a iniciar sesión. */
  | { tipo: 'sesion' }
  /** La prueba gratis de la escuela terminó (402). */
  | { tipo: 'prueba' }

/**
 * Contrato de acceso a datos. La interfaz de usuario solo conoce este contrato,
 * así que para conectar Supabase (u otro backend) basta con escribir un nuevo
 * adaptador que lo implemente, sin tocar las pantallas.
 */
export interface EdugridRepository {
  /** Nombre legible del adaptador, por ejemplo "Local (demo)". */
  readonly name: string
  /** Devuelve una copia completa de los datos. */
  snapshot(): Promise<Database>
  list<K extends TableName>(table: K): Promise<Tables[K][]>
  insert<K extends TableName>(table: K, rows: Tables[K][]): Promise<void>
  update<K extends TableName>(table: K, id: string, patch: Partial<Tables[K]>): Promise<void>
  /** Inserta o reemplaza filas por `id`. */
  upsert<K extends TableName>(table: K, rows: Tables[K][]): Promise<void>
  remove<K extends TableName>(table: K, id: string): Promise<void>
  updateMeta(patch: Partial<Meta>): Promise<void>
  /** Vuelve a cargar los datos de ejemplo. */
  reset(): Promise<void>
  /** Espera a que lo pendiente quede guardado en el servidor (solo adaptadores en línea). */
  confirmar?(): Promise<void>
  /** Trae ya los datos del servidor (sin esperar a que la copia local caduque) y avisa si llegaron. */
  actualizar?(): Promise<void>
  /** Avisa cuando llegan datos nuevos del servidor o falla un guardado en segundo plano. */
  suscribir?(fn: (e: EventoRepositorio) => void): () => void
}
