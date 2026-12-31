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
 *
 * Mensaje 60 (F7, cerrar el riesgo):
 * - EDUGRID_BASE_PRODUCCION es OBLIGATORIA. Una vista previa sin ella no puede comprobar que no usa
 *   la base real, así que se detiene igual que si apuntara a producción (503, código
 *   «base-sin-comprobar»). En producción NO se detiene (sin cambios de comportamiento), pero
 *   /api/salud lo marca como alerta crítica y el flujo «Salud de producción» se pone en rojo.
 * - /api/salud trae el entorno (production / preview / development), la huella y la separación, también
 *   cuando la guarda lo detuvo. El host y el nombre de la base (sin usuario ni contraseña) solo se
 *   muestran con el token de monitoreo: la ruta es pública (Mensajes 74 y 107).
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
  /** Falta EDUGRID_BASE_PRODUCCION: no se puede comprobar (solo producción o servidor local de desarrollo). */
  | 'sin-comprobar'

/** Códigos del 503 de la guarda (van en la respuesta como `codigo`). */
export const BASE_PRODUCCION_EN_VISTA_PREVIA = 'base-produccion-en-vista-previa'
export const BASE_SIN_COMPROBAR = 'base-sin-comprobar'

export interface BaseElegida {
  url: string
  entorno: string
  /** Host de la base sin usuario, contraseña ni «-pooler» (p. ej. ep-nombre-123456.us-east-2.aws.neon.tech). */
  host: string
  /** Nombre de la base (p. ej. neondb). */
  nombre: string
  /** Endpoint de Neon (o host) y nombre de la base, sin usuario ni contraseña. */
  descripcion: string
  /** sha-256 corto de host + base: sirve para comparar entornos sin mostrar la dirección. */
  huella: string
  separacion: EstadoSeparacion
}

/** Endpoint de Neon (o host) de una cadena de conexión, un host o un id «ep-…». Sin contraseña. */
export function endpointDe(valor: string): { endpoint: string; base: string; host: string } | null {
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
  } else if (/[@:/\s]/.test(v)) return null
  host = host.toLowerCase().replace(/\.$/, '')
  // Neon: ep-nombre-123456-pooler.us-east-2.aws.neon.tech → ep-nombre-123456 (el pooler es la misma base).
  const [primera = host, ...resto] = host.split('.')
  const endpoint = primera.startsWith('ep-') ? primera.replace(/-pooler$/, '') : host
  return { endpoint, base, host: primera.startsWith('ep-') ? [endpoint, ...resto].join('.') : host }
}

/**
 * EDUGRID_BASE_PRODUCCION ya leída. Un texto que no puede ser un endpoint «ep-…» ni un host (p. ej. «production» o
 * «neondb») cuenta como si faltara: nunca coincidiría con nada y dejaría pasar como «separada» una vista previa que sí
 * apunta a producción.
 */
const marcaProduccion = (valor: string) => {
  const m = endpointDe(valor)
  return m && (m.endpoint.startsWith('ep-') || m.endpoint.includes('.')) ? m : null
}

const huellaDe = (endpoint: string, base: string) => createHash('sha256').update(`${endpoint}/${base}`).digest('hex').slice(0, 10)

/** Entorno de este servidor: VERCEL_ENV en Vercel; fuera de Vercel, EDUGRID_ENTORNO (por omisión development). */
export const entornoDe = (v: Record<string, string | undefined>): string =>
  (v.VERCEL_ENV ?? '').trim().toLowerCase() || (v.EDUGRID_ENTORNO ?? '').trim().toLowerCase() || 'development'

/**
 * ¿Este entorno DEBE poder comprobar que no usa producción? Toda vista previa (en Vercel o declarada
 * con EDUGRID_ENTORNO=preview) y el «Development» de Vercel. Un servidor local de desarrollo sin
 * Vercel sigue funcionando sin la variable (solo avisa en el log) para no estorbar las pruebas.
 */
const exigeComprobar = (v: Record<string, string | undefined>, entorno: string) =>
  entorno !== 'production' && (entorno === 'preview' || Boolean((v.VERCEL_ENV ?? '').trim()))

const nombreEntorno = (entorno: string) => (entorno === 'preview' ? 'vista previa' : 'copia de desarrollo')

/** Elige la base del entorno y aplica la guarda. Lanza FaltaConfiguracion si no es seguro conectarse. */
export function elegirBase(v: Record<string, string | undefined>): BaseElegida {
  const url = (v.DATABASE_URL ?? '').trim()
  if (!url) throw new FaltaConfiguracion('Falta configurar DATABASE_URL en Vercel.')
  const entorno = entornoDe(v)
  const actual = endpointDe(url)
  if (!actual || !/^[a-z]+:\/\//i.test(url)) throw new FaltaConfiguracion('DATABASE_URL no es una cadena de conexión válida.')
  const nombre = actual.base || '(base por omisión)'
  const descripcion = `${actual.endpoint}/${nombre}`
  const huella = huellaDe(actual.endpoint, actual.base)
  const prod = marcaProduccion(v.EDUGRID_BASE_PRODUCCION ?? '')
  const enVercel = Boolean((v.VERCEL_ENV ?? '').trim())
  let separacion: EstadoSeparacion
  if (!prod) {
    if (exigeComprobar(v, entorno))
      throw new FaltaConfiguracion(
        `Esta ${nombreEntorno(entorno)} se detuvo para no tocar datos reales: falta EDUGRID_BASE_PRODUCCION (o no es un endpoint ep-…) y sin ella no se puede comprobar que no usa la base de PRODUCCIÓN. ` +
          (enVercel
            ? 'En Vercel agrega EDUGRID_BASE_PRODUCCION (el endpoint ep-… de producción, sin contraseña) para Production y Preview, y vuelve a desplegar.'
            : 'Arráncalo con EDUGRID_BASE_PRODUCCION (el endpoint ep-… de producción, sin contraseña).'),
        BASE_SIN_COMPROBAR,
      )
    separacion = 'sin-comprobar'
  } else {
    // Si EDUGRID_BASE_PRODUCCION trae nombre de base, también se compara; si solo trae el endpoint, basta el endpoint.
    const misma = prod.endpoint === actual.endpoint && (!prod.base || prod.base === actual.base)
    if (entorno === 'production') separacion = misma ? 'produccion' : 'produccion-no-coincide'
    else if (misma)
      throw new FaltaConfiguracion(
        `Esta ${nombreEntorno(entorno)} apunta a la base de PRODUCCIÓN y se detuvo para no tocar datos reales. ` +
          (enVercel
            ? 'En Vercel pon en DATABASE_URL (entorno Preview) la cadena de la base de pruebas.'
            : 'Usa en DATABASE_URL la cadena de la base de pruebas; si este servidor ES producción, arráncalo con EDUGRID_ENTORNO=production.'),
        BASE_PRODUCCION_EN_VISTA_PREVIA,
      )
    else separacion = 'separada'
  }
  return { url, entorno, host: actual.host, nombre, descripcion, huella, separacion }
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

/** Lo que /api/salud muestra de la base: nunca usuario, contraseña ni la cadena. */
export interface DiagnosticoBase {
  entorno: string
  /** Solo se entrega con el token de monitoreo (ver sinDireccion). */
  host: string
  nombre: string
  huella: string
  separacion: EstadoSeparacion | 'bloqueada'
  /** Solo si la guarda detuvo este entorno: su código y el motivo. */
  codigo?: string
  motivo?: string
}

/**
 * Para /api/salud: entorno, host sin credenciales, nombre de la base, huella y separación. Si la
 * guarda detuvo el entorno, lo dice («bloqueada») con el host para ver a dónde apunta. null si no hay
 * DATABASE_URL (Postgres en memoria) o la cadena no se puede leer.
 */
export function baseParaSalud(v: Record<string, string | undefined>): DiagnosticoBase | null {
  try {
    const b = elegirBase(v)
    return { entorno: b.entorno, host: b.host, nombre: b.nombre, huella: b.huella, separacion: b.separacion }
  } catch (e) {
    const actual = /^[a-z]+:\/\//i.test((v.DATABASE_URL ?? '').trim()) ? endpointDe(v.DATABASE_URL ?? '') : null
    if (!actual || !(e instanceof FaltaConfiguracion) || !e.codigo) return null
    return {
      entorno: entornoDe(v),
      host: actual.host,
      nombre: actual.base || '(base por omisión)',
      huella: huellaDe(actual.endpoint, actual.base),
      separacion: 'bloqueada',
      codigo: e.codigo,
      motivo: e.message,
    }
  }
}

/** Versión pública (sin token): sin host ni nombre de la base. La huella y el código bastan para comprobar la separación. */
export function sinDireccion(d: DiagnosticoBase | null): Omit<DiagnosticoBase, 'host' | 'nombre'> | null {
  if (!d) return null
  const { host: _h, nombre: _n, ...publico } = d
  return (void _h, void _n, publico)
}

/** Alerta crítica de /api/salud cuando producción no puede comprobar (o no coincide con) su base. */
export function alertaBase(d: DiagnosticoBase | null): string | null {
  if (!d || d.entorno !== 'production') return null
  if (d.separacion === 'sin-comprobar')
    return 'Falta EDUGRID_BASE_PRODUCCION en producción (o no es un endpoint ep-…): las vistas previas no pueden comprobar que no usan la base real. Agrégala en Vercel (Production y Preview).'
  if (d.separacion === 'produccion-no-coincide')
    return 'Producción usa una base distinta de la que dice EDUGRID_BASE_PRODUCCION: revisa DATABASE_URL y EDUGRID_BASE_PRODUCCION en Vercel.'
  return null
}
