/**
 * Subdominio propio de cada escuela: https://<subdominio>.edugrid.mx
 * Lo usan la API (alta, cambio, búsqueda) y la app (wizard, Configuración, inicio de sesión).
 * El school_id interno (con sufijo hex) no cambia ni se muestra: el subdominio es solo la dirección.
 */
export const DOMINIO = 'edugrid.mx'

/** Palabras que ninguna escuela puede usar como subdominio. */
export const RESERVADOS = ['www', 'api', 'app', 'admin', 'soporte', 'ayuda', 'demo', 'mail', 'static', 'ftp'] as const

export const MENSAJE_OCUPADO = 'Ese subdominio ya está en uso, elige otro.'

/** Misma regla que el slug del school_id: sin acentos, minúsculas, guiones, máximo 40. */
export const slug = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '') || 'escuela'

/** Palabras genéricas al inicio del nombre que no aportan a la dirección («Colegio San Ángel» → san-angel). */
const GENERICAS = new Set(['colegio', 'escuela', 'instituto', 'liceo', 'academia', 'centro', 'educativo', 'escolar', 'jardin', 'de', 'del', 'la', 'el', 'los', 'las', 'ninos'])

/** Subdominio que se propone en el wizard a partir del nombre de la escuela. */
export function proponerSubdominio(nombre: string): string {
  const base = slug(nombre)
  const partes = base.split('-')
  let i = 0
  while (i < partes.length - 1 && GENERICAS.has(partes[i]!)) i++
  const corto = partes.slice(i).join('-')
  const propuesto = corto.length >= 3 ? corto : base
  if (propuesto.length < 3) return `${propuesto}-escuela`.slice(0, 40)
  return (RESERVADOS as readonly string[]).includes(propuesto) ? `${propuesto}-escuela` : propuesto
}

/** Quita espacios y pasa a minúsculas lo que escribe la persona (no corrige más: valida). */
export const limpiarSubdominio = (t: string) => t.trim().toLowerCase()

/** Motivo por el que el subdominio no es válido, o '' si sí lo es. */
export function errorSubdominio(s: string): string {
  if (s.length < 3 || s.length > 40) return 'El subdominio debe tener de 3 a 40 caracteres.'
  if (!/^[a-z0-9-]+$/.test(s)) return 'Usa solo letras minúsculas sin acentos, números y guiones.'
  if (s.startsWith('-') || s.endsWith('-')) return 'El subdominio no puede empezar ni terminar con guion.'
  if ((RESERVADOS as readonly string[]).includes(s)) return `«${s}» es una palabra reservada; elige otro subdominio.`
  return ''
}

/** Siguientes opciones si el subdominio está ocupado: base-2, base-3… (sin pasar de 40 caracteres). */
export function variantes(base: string, n = 20): string[] {
  const raiz = base.replace(/-\d+$/, '')
  return Array.from({ length: n }, (_, i) => {
    const sufijo = `-${i + 2}`
    return `${raiz.slice(0, 40 - sufijo.length).replace(/-+$/, '')}${sufijo}`
  })
}

export const direccionDe = (subdominio: string) => `https://${subdominio}.${DOMINIO}`

/**
 * ¿Esta dirección web es la de una escuela? En *.edugrid.mx se lee el subdominio (www, el ápice y las
 * palabras reservadas no son escuelas). En otros dominios (localhost, vistas previas de Vercel) se acepta
 * el parámetro ?escuela=<subdominio> para probar sin DNS; en *.edugrid.mx ese parámetro se ignora.
 */
export function subdominioDeDireccion(hostname: string, search: string, hash = ''): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (host === DOMINIO || host.endsWith(`.${DOMINIO}`)) {
    if (host === DOMINIO) return null
    const sub = host.slice(0, -(DOMINIO.length + 1))
    if (sub.includes('.') || sub === 'www' || (RESERVADOS as readonly string[]).includes(sub)) return null
    return sub
  }
  const deHash = hash.includes('?') ? hash.slice(hash.indexOf('?')) : ''
  const valor = new URLSearchParams(search).get('escuela') ?? new URLSearchParams(deHash).get('escuela')
  return valor ? limpiarSubdominio(valor) : null
}
