// Llaves de Conekta (Mensaje 29): reglas que comparten la pantalla y el servidor.
// La llave PRIVADA nunca vuelve al navegador: aquí solo hay formatos, estados y textos.

export type EstadoConekta = 'sin-configurar' | 'conectada' | 'error'
export type ModoConekta = 'pruebas' | 'real' | 'desconocido'
/** Resultado de «Probar conexión». */
export type PruebaConekta = 'conectada' | 'llaves-invalidas' | 'sin-conexion'

/** Lo que la API devuelve de una cuenta Conekta (de una escuela o de EDUGRID). Nunca la llave privada. */
export interface ConektaEstado {
  estado: EstadoConekta
  modo: ModoConekta
  /** Llave pública completa (es pública: Conekta la usa en el navegador). */
  llavePublica: string
  /** Solo los últimos 4 caracteres de la llave privada. */
  privadaUltimos4: string
  probadoAt: string | null
  prueba: PruebaConekta | null
  /** Texto del último resultado de la prueba («Conectada», «Llaves inválidas»…). */
  mensaje: string
  actualizadoAt: string | null
  /** Aviso de pagos (webhook) que el servidor registró en Conekta para aplicar SPEI y OXXO solos. */
  aviso?: { estado: 'registrado' | 'pendiente' | 'no-disponible'; url: string; mensaje: string }
}

/** Cuenta de EDUGRID (parte C): además dice de dónde salen las llaves que mandan. */
export interface ConektaPlataforma extends ConektaEstado {
  fuente: 'app' | 'entorno' | 'ninguna'
  /** ¿Hay variables de entorno de respaldo (CONEKTA_PRIVATE_KEY / VITE_CONEKTA_PUBLIC_KEY)? */
  hayEntorno: boolean
}

export const SIN_CONFIGURAR: ConektaEstado = {
  estado: 'sin-configurar',
  modo: 'desconocido',
  llavePublica: '',
  privadaUltimos4: '',
  probadoAt: null,
  prueba: null,
  mensaje: '',
  actualizadoAt: null,
}

/**
 * Formato de las llaves. Conekta entrega llaves que empiezan con «key_»; también se aceptan las que
 * empiezan con «pk_» (pública) y «sk_» (privada). Nunca se acepta una llave privada en el campo público.
 */
const CUERPO = /^[A-Za-z0-9_-]{8,200}$/
export function errorLlavePublica(v: string): string | null {
  const k = v.trim()
  if (!k) return 'Pega la llave pública de Conekta.'
  if (/^sk_/.test(k)) return 'Esa es una llave privada (sk_…). En este campo va la llave pública (pk_… o key_…).'
  if (!/^(pk|key)_/.test(k) || !CUERPO.test(k.slice(k.indexOf('_') + 1))) return 'La llave pública no tiene el formato de Conekta: empieza con «pk_» o «key_», sin espacios.'
  return null
}
export function errorLlavePrivada(v: string): string | null {
  const k = v.trim()
  if (!k) return 'Pega la llave privada de Conekta.'
  if (/^pk_/.test(k)) return 'Esa es una llave pública (pk_…). En este campo va la llave privada (sk_… o key_…).'
  if (!/^(sk|key)_/.test(k) || !CUERPO.test(k.slice(k.indexOf('_') + 1))) return 'La llave privada no tiene el formato de Conekta: empieza con «sk_» o «key_», sin espacios.'
  return null
}
/** Errores de las dos llaves juntas (o null si se pueden guardar). */
export function errorLlaves(publica: string, privada: string): string | null {
  const e = errorLlavePublica(publica) ?? errorLlavePrivada(privada)
  if (e) return e
  if (publica.trim() === privada.trim()) return 'La llave pública y la privada no pueden ser la misma.'
  return null
}

/** Modo que se deduce del texto de la llave (si lo dice). Si no, lo resuelve la prueba con Conekta. */
export function modoDeLlave(k: string): ModoConekta {
  if (/(^|_)test(_|$)/i.test(k) || /_test_/i.test(k)) return 'pruebas'
  if (/(^|_)live(_|$)/i.test(k) || /_live_/i.test(k)) return 'real'
  return 'desconocido'
}

export const TEXTO_PRUEBA: Record<PruebaConekta, string> = {
  conectada: 'Conectada',
  'llaves-invalidas': 'Llaves inválidas',
  'sin-conexion': 'No se pudo conectar',
}

export const TEXTO_MODO: Record<ModoConekta, string> = {
  pruebas: 'Modo de pruebas: no se hacen cargos reales.',
  real: 'Llaves reales: los cobros en línea ya hacen cargos de verdad.',
  desconocido: 'Conekta no dijo si son de pruebas o reales: revísalo en tu tablero. Trátalas como reales: los cobros pueden ser de verdad.',
}

export const ultimos4 = (k: string) => k.trim().slice(-4)
