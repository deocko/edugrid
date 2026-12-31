/**
 * Mensaje 68: reglas de celdas que comparten el importador (navegador) y /api/cuenta/importar (servidor), sin depender
 * de xlsx ni de la interfaz.
 */

/** Límites del archivo que se importa. */
export const LIMITE_BYTES = 5 * 1024 * 1024
export const LIMITE_FILAS = 2000
/** Ninguna celda de texto de una persona lleva más de esto (un nombre, un correo o una lista de materias). */
export const LIMITE_CELDA = 200

/**
 * Caracteres de control, invisibles (espacios de ancho cero, marcas de dirección) y saltos de línea fuera; espacios
 * repetidos en uno. Lo que queda es exactamente lo que se ve en la celda.
 */
// eslint-disable-next-line no-control-regex
const INVISIBLES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g
export const limpiarCelda = (t: string) => t.replace(INVISIBLES, '').replace(/\s+/g, ' ').trim()

/** Columnas donde un «+» o «-» al inicio es normal (teléfono con lada internacional, grado, fecha). */
const SIN_REVISAR_SIGNO = new Set(['telefono', 'tutorTelefono', 'grado', 'fechaNacimiento', 'phone'])

/** Texto que Excel u otra hoja de cálculo ejecutaría como fórmula (inyección de fórmulas / CSV injection). */
export const pareceFormula = (t: string, clave = '') => /^[=@\t\r]/.test(t) || (!SIN_REVISAR_SIGNO.has(clave) && /^[+-]/.test(t))

/**
 * Al exportar: un texto que empieza como fórmula se guarda con un apóstrofo delante, así Excel, LibreOffice y Google
 * Sheets lo muestran como texto y nunca lo ejecutan. Los números (y las cantidades escritas como texto) se quedan igual.
 */
export const neutralizarFormula = <T,>(v: T): T => (typeof v === 'string' && esFormulaAlExportar(v) ? (`'${v}` as T) : v)
/** «=», «@», tabulador o retorno al inicio; «+» o «-» solo si no sigue una cantidad («-$1,200.00» o «+52 55…» no se tocan). */
export const esFormulaAlExportar = (v: string) => /^[=@\t\r]/.test(v) || /^[+-](?![\d$.,\s]*$)/.test(v)

