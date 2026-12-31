/**
 * Mensaje 107 — revisión de lo que se guarda por /api/datos, igual para todas las tablas. La app escapa todo texto al
 * mostrarlo (React); esto evita que se guarde algo que no debería existir: identificadores raros, caracteres que la base
 * rechaza, y direcciones o imágenes que no son lo que su campo dice.
 */
const ID_VALIDO = /^[^\p{Cc}<>"\\]{1,160}$/u
export const idValido = (id: unknown): id is string => typeof id === 'string' && ID_VALIDO.test(id)

const IMAGEN = /^data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,]/i
const vacio = (v: unknown) => v === null || v === undefined || v === ''
/** Campos que la app usa como imagen o como enlace. El enlace de los materiales («url») lo revisa el campus. */
const CAMPOS: Record<string, (v: unknown) => boolean> = {
  photo: (v) => vacio(v) || (typeof v === 'string' && IMAGEN.test(v)),
  profilePhoto: (v) => vacio(v) || (typeof v === 'string' && IMAGEN.test(v)),
  logo: (v) => vacio(v) || (typeof v === 'string' && IMAGEN.test(v)),
  dataUrl: (v) => vacio(v) || (typeof v === 'string' && (IMAGEN.test(v) || /^data:application\/pdf[;,]/i.test(v))),
  link: (v) => vacio(v) || (typeof v === 'string' && /^\/(?![/\\])/.test(v)),
}
const PROFUNDIDAD = 20

/** Motivo por el que un valor no se puede guardar, o null. */
export function revisarValor(v: unknown, campo = '', nivel = 0): string | null {
  if (nivel > PROFUNDIDAD) return 'Los datos traen demasiados niveles.'
  if (Object.hasOwn(CAMPOS, campo) && !CAMPOS[campo]!(v)) return `El campo «${campo}» no tiene un formato válido.`
  // Postgres no guarda el carácter nulo: sin esto, la petición terminaba en un error interno.
  if (typeof v === 'string') return v.includes('\0') ? 'El texto trae caracteres que no se pueden guardar.' : null
  if (typeof v !== 'object' || v === null) return null
  for (const [k, x] of Array.isArray(v) ? v.map((x) => ['', x] as const) : Object.entries(v)) {
    if (k === '__proto__' || k.includes('\0')) return 'Los datos traen un campo que no se puede guardar.'
    const motivo = revisarValor(x, k, nivel + 1)
    if (motivo) return motivo
  }
  return null
}
