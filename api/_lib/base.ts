/**
 * Qué base de datos usa cada entorno (Mensaje 30, hallazgo F7).
 *
 * En Vercel, la variable DATABASE_URL tiene un valor por entorno (Production, Preview, Development).
 * La separación real la hace Diego en Vercel y Neon (ver docs/GUIA-VERCEL-NEON.md); este módulo la
 * vuelve SEGURA y VERIFICABLE:
 *
 * - Guarda: si el servidor corre como vista previa (o desarrollo) y DATABASE_URL apunta a la base de
 *   producción, se niega a conectarse (503 en toda la API). Para comparar se usa
 *   EDUGRID_BASE_PRODUCCION: el identificador del endpoint de Neon de producción (ep-…), su host o la
 *   cadena completa (de la cadena solo se lee el host; la contraseña nunca se usa ni se escribe).
 * - Fuera de Vercel (servidor propio, `npm run servidor`) aplica la MISMA guarda: el entorno sale de
 *   EDUGRID_ENTORNO y, si no se dice, es «development». Un servidor propio de producción (VPS) debe
 *   declarar EDUGRID_ENTORNO=production para poder usar la base de producción.
 * - Registro: en cada arranque se escribe en el log qué base se usa (host sin «-pooler» y nombre de
 *   la base) y una huella corta. Nunca la cadena completa ni la contraseña.
 * - /api/salud muestra la huella y el estado de la separación: la de la vista previa y la de
 *   producción deben ser distintas.
 */
import { createHash } from 'node:crypto'
import { FaltaConfiguracion } from './db.js'

export type EstadoSeparacion =
  /** Vista previa con base distinta de la de producción (comprobado). */
  | 'separada'
  /** Producción con la base que dice EDUGRID_BASE_PRODUCCION. */
  | 'produccion'
  /** Producción con OTRA base que la indicada en EDUGRID_BASE_PRODUCCION (revisar la configuración). */
  | 'produccion-no-coincide'
  /** Falta EDUGRID_BASE_PRODUCCION: no se puede comprobar. */
  | 'sin-comprobar'

export interface BaseElegida {
  url: string
  entorno: string
  /** Endpoint de Neon (o host) y nombre de la base, sin usuario ni contraseña. */
  descripcion: string
  /** sha-256 corto de host + base: sirve para comparar entornos sin mostrar la dirección. */
  huella: string
  separacion: EstadoSeparacion
}

/** Endpoint de Neon (o host) de una cadena de conexión, un host o un id «ep-…». Sin contraseña. */
export function endpointDe(valor: string): { endpoint: string; base: string } | null {
  const v = valor.trim()
  if (!v) return null
  let host = v
  let base = ''
  if (/^[a-z]+:\/\//i.test(v)) {
    try {
      const u = new URL(v)
      host = u.hostname
      base = decodeURIComponent(u.pathname.replace(/^\/+/, ''))
    } catch {
      return null
    }
  }
  host = host.toLowerCase().replace(/\.$/, '')
  // Neon: ep-nombre-123456-pooler.us-east-2.aws.neon.tech → ep-nombre-123456 (el pooler es la misma base).
  const primera = host.split('.')[0] ?? host
  const endpoint = primera.startsWith('ep-') ? primera.replace(/-pooler$/, '') : host
  return { endpoint, base }
}

const huellaDe = (endpoint: string, base: string) => createHash('sha256').update(`${endpoint}/${base}`).digest('hex').slice(0, 10)

/** Elige la base del entorno y aplica la guarda. Lanza FaltaConfiguracion si no es seguro conectarse. */
export function elegirBase(v: Record<string, string | undefined>): BaseElegida {
  const url = (v.DATABASE_URL ?? '').trim()
  if (!url) throw new FaltaConfiguracion('Falta configurar DATABASE_URL en Vercel.')
  const entorno = (v.VERCEL_ENV ?? '').trim() || (v.EDUGRID_ENTORNO ?? '').trim().toLowerCase() || 'development'
  const actual = endpointDe(url)
  if (!actual) throw new FaltaConfiguracion('DATABASE_URL no es una cadena de conexión válida.')
  const descripcion = `${actual.endpoint}/${actual.base || '(base por omisión)'}`
  const huella = huellaDe(actual.endpoint, actual.base)
  const prod = endpointDe(v.EDUGRID_BASE_PRODUCCION ?? '')
  let separacion: EstadoSeparacion
  if (!prod) separacion = 'sin-comprobar'
  else {
    // Si EDUGRID_BASE_PRODUCCION trae nombre de base, también se compara; si solo trae el endpoint, basta el endpoint.
    const misma = prod.endpoint === actual.endpoint && (!prod.base || prod.base === actual.base)
    if (entorno === 'production') separacion = misma ? 'produccion' : 'produccion-no-coincide'
    else if (misma)
      throw new FaltaConfiguracion(
        `Esta ${entorno === 'preview' ? 'vista previa' : 'copia de desarrollo'} apunta a la base de PRODUCCIÓN y se detuvo para no tocar datos reales. ` +
          (v.VERCEL_ENV
            ? 'En Vercel pon en DATABASE_URL (entorno Preview) la cadena de la base de pruebas.'
            : 'Usa en DATABASE_URL la cadena de la base de pruebas; si este servidor ES producción, arráncalo con EDUGRID_ENTORNO=production.'),
      )
    else separacion = 'separada'
  }
  return { url, entorno, descripcion, huella, separacion }
}

let registrada = ''

/** Escribe en el log, una vez por arranque, qué base usa este entorno (sin la cadena). */
export function registrarBase(b: BaseElegida): void {
  const clave = `${b.entorno}|${b.huella}|${b.separacion}`
  if (registrada === clave) return
  registrada = clave
  const texto = `[edugrid-base] entorno=${b.entorno} base=${b.descripcion} huella=${b.huella} separacion=${b.separacion}`
  if (b.separacion === 'sin-comprobar' || b.separacion === 'produccion-no-coincide') console.warn(`${texto} · Configura EDUGRID_BASE_PRODUCCION para comprobar que la vista previa no usa la base de producción.`)
  else console.log(texto)
}

/** Para /api/salud: lo que se puede mostrar de la base (sin direcciones ni contraseñas). */
export function baseParaSalud(v: Record<string, string | undefined>): { entorno: string; huella: string; separacion: EstadoSeparacion } | null {
  try {
    const b = elegirBase(v)
    return { entorno: b.entorno, huella: b.huella, separacion: b.separacion }
  } catch {
    return null
  }
}
