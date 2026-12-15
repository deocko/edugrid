import type { EdugridRepository } from '../data/repository'
import type { PersonaInvitada } from '../data/cuentaTipos'
import { GRADOS_POR_NIVEL } from '../data/escuelaNueva'
import { carreraPorTexto, carrerasDe, gradosUniversidadSinCarrera } from './carreras'
import type { Carrera, Database, Group, Guardian, Level, SchoolGrade, Student, Subject, TableName, Teacher, TeachingAssignment } from '../data/types'
import { LIMITE_BYTES, LIMITE_CELDA, LIMITE_FILAS, limpiarCelda, pareceFormula } from './celdas'
import { nowISO, uid } from './format'
import { EMAIL_RE } from './profile'
import { newQrCode } from './qr'
import { groupLabel, isPreschool, LEVEL_LABEL, schoolLevels, teacherName } from './scope'

/**
 * Importar desde Excel: alumnos, docentes y familias. Las columnas se definen UNA
 * sola vez aquí y las usan tanto la plantilla que se descarga como el importador.
 */
export type TipoImportacion = 'alumnos' | 'docentes' | 'familias' | 'grupos'

/**
 * Mensaje 68: validación de formato que la plantilla lleva dentro de Excel (lista desplegable, número entero, largo
 * exacto, fecha, correo o teléfono). Excel avisa al capturar; el importador vuelve a revisar todo de cualquier forma.
 */
export type Validacion =
  | { tipo: 'lista'; valores: string[] }
  | { tipo: 'entero'; min: number; max: number }
  | { tipo: 'largo'; min: number; max: number }
  | { tipo: 'fecha' }
  | { tipo: 'correo' }
  | { tipo: 'telefono' }

export interface Columna {
  clave: string
  titulo: string
  obligatoria: boolean
  /** Otros títulos que también se aceptan al leer (por ejemplo «Materias» en lugar de «Materia»). */
  alias?: string[]
  ayuda: string
  /** Valores de las 2 filas de ejemplo de la plantilla. */
  ejemplo: [string, string]
  /** Mensaje 68: validación de formato dentro de la plantilla de Excel. */
  validacion?: Validacion
}

const PARENTESCOS: Guardian['relation'][] = ['Madre', 'Padre', 'Tutor', 'Tutora']
const NIVELES: Level[] = ['maternal', 'kinder', 'primaria', 'secundaria', 'preparatoria', 'universidad']

export const COLUMNAS: Record<TipoImportacion, Columna[]> = {
  alumnos: [
    { clave: 'nombre', titulo: 'Nombre(s)', obligatoria: true, ayuda: 'Nombre o nombres de la alumna o el alumno.', ejemplo: ['EJEMPLO Sofía', 'EJEMPLO Diego'] },
    { clave: 'apellidos', titulo: 'Apellidos', obligatoria: true, ayuda: 'Apellido paterno y materno.', ejemplo: ['Ramírez López (DEMO)', 'Ramírez López (DEMO)'] },
    { clave: 'fechaNacimiento', titulo: 'Fecha de nacimiento', obligatoria: true, ayuda: 'AAAA-MM-DD o DD/MM/AAAA.', ejemplo: ['2017-03-14', '2019-09-02'], validacion: { tipo: 'fecha' } },
    { clave: 'nivel', titulo: 'Nivel', obligatoria: true, ayuda: 'Maternal, Kínder, Primaria, Secundaria, Preparatoria o Universidad (también se entiende «Licenciatura»).', ejemplo: ['Primaria', 'Primaria'], validacion: { tipo: 'lista', valores: ['Maternal', 'Kínder', 'Primaria', 'Secundaria', 'Preparatoria', 'Universidad'] } },
    { clave: 'grado', titulo: 'Grado', obligatoria: true, ayuda: 'Número del grado: 1 a 6 en primaria, 1 a 3 en kínder, secundaria y preparatoria, 1 a 10 en universidad (semestres), 1 en maternal. Con carrera, hasta su duración.', ejemplo: ['3', '1'], validacion: { tipo: 'entero', min: 1, max: 10 } },
    { clave: 'grupo', titulo: 'Grupo', obligatoria: true, ayuda: 'Letra del grupo, por ejemplo A. Si no existe, se crea.', ejemplo: ['A', 'B'], validacion: { tipo: 'largo', min: 1, max: 3 } },
    { clave: 'carrera', titulo: 'Carrera', obligatoria: false, ayuda: 'Solo universidad: nombre o clave de la carrera (por ejemplo ISC), como aparece en Ciclos y grupos → Carreras. Déjala vacía en los demás niveles.', ejemplo: ['', ''] },
    { clave: 'curp', titulo: 'CURP', obligatoria: false, ayuda: '18 caracteres. Se puede capturar después. Si la CURP ya está en la escuela o se repite en el archivo, esa fila no se importa.', ejemplo: ['', ''], validacion: { tipo: 'largo', min: 18, max: 18 } },
    { clave: 'correo', titulo: 'Correo de la alumna o alumno', alias: ['Correo del alumno'], obligatoria: false, ayuda: 'Si tiene correo propio, ahí le llega su invitación. Si no, le llega a su familia.', ejemplo: ['', ''], validacion: { tipo: 'correo' } },
    { clave: 'tutorNombre', titulo: 'Nombre de la persona tutora', alias: ['Nombre del tutor'], obligatoria: false, ayuda: 'Madre, padre, tutora o tutor. Hermanas y hermanos con el mismo correo quedan con la misma familia.', ejemplo: ['EJEMPLO Laura', 'EJEMPLO Laura'] },
    { clave: 'tutorApellidos', titulo: 'Apellidos de la persona tutora', alias: ['Apellidos del tutor'], obligatoria: false, ayuda: 'Obligatorio si escribiste el nombre de la persona tutora.', ejemplo: ['López Ortega (DEMO)', 'López Ortega (DEMO)'] },
    { clave: 'tutorParentesco', titulo: 'Parentesco', obligatoria: false, ayuda: 'Madre, Padre, Tutor o Tutora. Si se deja vacío: Tutor.', ejemplo: ['Madre', 'Madre'], validacion: { tipo: 'lista', valores: ['Madre', 'Padre', 'Tutor', 'Tutora'] } },
    { clave: 'tutorCorreo', titulo: 'Correo de la persona tutora', alias: ['Correo del tutor'], obligatoria: false, ayuda: 'Ahí le llega la invitación a la familia.', ejemplo: ['laura.ejemplo@demo.edugrid.mx', 'laura.ejemplo@demo.edugrid.mx'], validacion: { tipo: 'correo' } },
    { clave: 'tutorTelefono', titulo: 'Teléfono de la persona tutora', alias: ['Teléfono del tutor'], obligatoria: false, ayuda: '10 dígitos.', ejemplo: ['5500000000', '5500000000'], validacion: { tipo: 'telefono' } },
  ],
  docentes: [
    { clave: 'nombre', titulo: 'Nombre(s)', obligatoria: true, ayuda: 'Nombre o nombres.', ejemplo: ['EJEMPLO Carmen', 'EJEMPLO Jorge'] },
    { clave: 'apellidos', titulo: 'Apellidos', obligatoria: true, ayuda: 'Apellido paterno y materno.', ejemplo: ['Salinas Ruiz (DEMO)', 'Medina Paz (DEMO)'] },
    {
      clave: 'materias', titulo: 'Materia', alias: ['Materias', 'Materia(s)', 'Asignatura', 'Asignaturas'], obligatoria: false,
      ayuda: 'Una o varias materias separadas por coma, escritas como aparecen en Ciclos y grupos → Materias. Se le ASIGNAN a esa persona docente: aparecen en su ficha, en Docentes y en Materias y docentes de cada grupo.',
      ejemplo: ['Español, Matemáticas', 'Inglés'],
    },
    {
      clave: 'grupos', titulo: 'Grupos', alias: ['Grupo'], obligatoria: false,
      ayuda: 'Opcional. Grupos donde imparte esas materias, separados por coma: 3° A, 4° B (o 3° de primaria A). Vacío: se le asignan los grupos que todavía no tienen docente para esa materia. Si el grupo ya tiene docente para esa materia, pasa a esta persona docente (la vista previa lo avisa antes).',
      ejemplo: ['3° A', ''],
    },
    { clave: 'especialidad', titulo: 'Especialidad', obligatoria: false, ayuda: 'Opcional. Dato complementario, por ejemplo: Licenciada en Educación Primaria. No asigna materias: para eso está la columna Materia.', ejemplo: ['Titular de primaria', 'Idiomas'] },
    { clave: 'correo', titulo: 'Correo', obligatoria: false, ayuda: 'Ahí le llega su invitación para crear su contraseña.', ejemplo: ['carmen.ejemplo@demo.edugrid.mx', 'jorge.ejemplo@demo.edugrid.mx'], validacion: { tipo: 'correo' } },
    { clave: 'telefono', titulo: 'Teléfono', obligatoria: false, ayuda: '10 dígitos.', ejemplo: ['5500000001', '5500000002'], validacion: { tipo: 'telefono' } },
  ],
  familias: [
    { clave: 'nombre', titulo: 'Nombre(s)', obligatoria: true, ayuda: 'Nombre de la madre, padre, tutora o tutor.', ejemplo: ['EJEMPLO Laura', 'EJEMPLO Ricardo'] },
    { clave: 'apellidos', titulo: 'Apellidos', obligatoria: true, ayuda: 'Apellido paterno y materno.', ejemplo: ['López Ortega (DEMO)', 'Ramírez Soto (DEMO)'] },
    { clave: 'parentesco', titulo: 'Parentesco', obligatoria: true, ayuda: 'Madre, Padre, Tutor o Tutora.', ejemplo: ['Madre', 'Padre'], validacion: { tipo: 'lista', valores: ['Madre', 'Padre', 'Tutor', 'Tutora'] } },
    { clave: 'correo', titulo: 'Correo', obligatoria: false, ayuda: 'Ahí le llega su invitación.', ejemplo: ['laura.ejemplo@demo.edugrid.mx', 'ricardo.ejemplo@demo.edugrid.mx'], validacion: { tipo: 'correo' } },
    { clave: 'telefono', titulo: 'Teléfono', obligatoria: false, ayuda: '10 dígitos.', ejemplo: ['5500000003', '5500000004'], validacion: { tipo: 'telefono' } },
  ],
  // Mensaje 68: grupos del ciclo actual (antes de importar alumnado, o para dejar listos los grupos vacíos).
  grupos: [
    { clave: 'nivel', titulo: 'Nivel', obligatoria: true, ayuda: 'Maternal, Kínder, Primaria, Secundaria, Preparatoria o Universidad (también se entiende «Licenciatura»).', ejemplo: ['EJEMPLO Primaria', 'EJEMPLO Secundaria'], validacion: { tipo: 'lista', valores: ['Maternal', 'Kínder', 'Primaria', 'Secundaria', 'Preparatoria', 'Universidad'] } },
    { clave: 'grado', titulo: 'Grado', obligatoria: true, ayuda: 'Número del grado: 1 a 6 en primaria, 1 a 3 en kínder, secundaria y preparatoria, 1 a 10 en universidad (semestres), 1 en maternal.', ejemplo: ['3', '1'], validacion: { tipo: 'entero', min: 1, max: 10 } },
    { clave: 'grupo', titulo: 'Grupo', obligatoria: true, ayuda: 'Letra del grupo, por ejemplo A. Si el grupo ya existe en el ciclo actual, esa fila no se importa.', ejemplo: ['A', 'B'], validacion: { tipo: 'largo', min: 1, max: 3 } },
    { clave: 'carrera', titulo: 'Carrera', obligatoria: false, ayuda: 'Solo universidad: nombre o clave de la carrera, como aparece en Ciclos y grupos → Carreras.', ejemplo: ['', ''] },
    { clave: 'salon', titulo: 'Salón', obligatoria: false, ayuda: 'Opcional. Nombre del salón, por ejemplo «Salón 3».', ejemplo: ['Salón 3 (DEMO)', 'Laboratorio (DEMO)'] },
    { clave: 'titularCorreo', titulo: 'Correo de la persona titular', alias: ['Correo del titular', 'Titular'], obligatoria: false, ayuda: 'Opcional. Correo de una persona docente que ya está registrada en Docentes. Vacío: el grupo queda sin titular.', ejemplo: ['', ''], validacion: { tipo: 'correo' } },
  ],
}

export const NOMBRE_TIPO: Record<TipoImportacion, { plural: string; singular: string }> = {
  alumnos: { plural: 'alumnas y alumnos', singular: 'alumna o alumno' },
  docentes: { plural: 'docentes', singular: 'docente' },
  familias: { plural: 'familias', singular: 'familia' },
  grupos: { plural: 'grupos', singular: 'grupo' },
}

const titulo = (c: Columna) => (c.obligatoria ? `${c.titulo} *` : c.titulo)
const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
/** Las filas de ejemplo de la plantilla empiezan con EJEMPLO y no se importan. */
export const esEjemplo = (fila: Record<string, string>) => /^ejemplo\b/i.test((fila.nombre ?? fila.nivel ?? '').trim())

const cargarXlsx = () => import('xlsx')

export { LIMITE_BYTES, LIMITE_CELDA, LIMITE_FILAS, limpiarCelda, pareceFormula }

/** Hasta esta fila de Excel llegan las validaciones de la plantilla (títulos + LIMITE_FILAS). */
const ULTIMA_FILA_PLANTILLA = LIMITE_FILAS + 1

const columnaExcel = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : columnaExcel(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)))
const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Días de Excel (serie 1900) de una fecha, para la validación de «Fecha de nacimiento». */
const serieExcel = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse('1899-12-30T00:00:00Z')) / 86_400_000)

/** Una regla <dataValidation> de Excel para la columna i (de la fila 2 a la última de la plantilla). */
function reglaExcel(c: Columna, i: number): string {
  const v = c.validacion
  if (!v) return ''
  const col = columnaExcel(i)
  const celda = `${col}2`
  const rango = `${col}2:${col}${ULTIMA_FILA_PLANTILLA}`
  const msg = (titulo: string, texto: string) => `showErrorMessage="1" showInputMessage="1" errorTitle="${xml(titulo)}" error="${xml(texto)}" promptTitle="${xml(c.titulo.slice(0, 32))}" prompt="${xml(c.ayuda.slice(0, 250))}"`
  const f = (uno: string, dos?: string) => `<formula1>${xml(uno)}</formula1>${dos === undefined ? '' : `<formula2>${xml(dos)}</formula2>`}`
  switch (v.tipo) {
    case 'lista':
      return `<dataValidation type="list" allowBlank="1" ${msg('Valor no válido', `Elige uno de la lista: ${v.valores.join(', ')}.`)} sqref="${rango}">${f(`"${v.valores.join(',')}"`)}</dataValidation>`
    case 'entero':
      return `<dataValidation type="whole" operator="between" allowBlank="1" ${msg('Número no válido', `Escribe un número entero de ${v.min} a ${v.max}.`)} sqref="${rango}">${f(String(v.min), String(v.max))}</dataValidation>`
    case 'largo':
      return v.min === v.max
        ? `<dataValidation type="textLength" operator="equal" allowBlank="1" ${msg('Largo no válido', `Lleva exactamente ${v.min} caracteres.`)} sqref="${rango}">${f(String(v.min))}</dataValidation>`
        : `<dataValidation type="textLength" operator="between" allowBlank="1" ${msg('Largo no válido', `Lleva de ${v.min} a ${v.max} caracteres.`)} sqref="${rango}">${f(String(v.min), String(v.max))}</dataValidation>`
    case 'fecha':
      return `<dataValidation type="date" operator="between" allowBlank="1" ${msg('Fecha no válida', 'Escribe una fecha entre 1950 y hoy, por ejemplo 2017-03-14.')} sqref="${rango}">${f(String(serieExcel('1950-01-01')), 'TODAY()')}</dataValidation>`
    case 'correo':
      return `<dataValidation type="custom" allowBlank="1" ${msg('Correo no válido', 'Escribe un correo como nombre@dominio.mx, sin espacios.')} sqref="${rango}">${f(`AND(ISNUMBER(SEARCH("@",${celda})),ISNUMBER(SEARCH(".",${celda})),ISERROR(SEARCH(" ",${celda})))`)}</dataValidation>`
    case 'telefono':
      return `<dataValidation type="custom" allowBlank="1" ${msg('Teléfono no válido', 'Escribe 10 dígitos, sin espacios ni guiones.')} sqref="${rango}">${f(`AND(LEN(${celda})=10,ISNUMBER(VALUE(${celda})))`)}</dataValidation>`
  }
}

/**
 * Mete las validaciones de formato en la primera hoja del .xlsx. La versión libre de SheetJS no las escribe, así que se
 * agregan al XML de la hoja (van justo después de <sheetData>, como pide el formato de Excel).
 */
async function conValidaciones(datos: ArrayBuffer, cols: Columna[]): Promise<Uint8Array> {
  const XLSX = await cargarXlsx()
  const CFB = (XLSX as unknown as { CFB?: XlsxCfb }).CFB ?? (XLSX as unknown as { default: { CFB: XlsxCfb } }).default.CFB
  const zip = CFB.read(new Uint8Array(datos), { type: 'array' })
  const i = zip.FullPaths.findIndex((p) => p.endsWith('/xl/worksheets/sheet1.xml'))
  const reglas = cols.map(reglaExcel).filter(Boolean)
  if (i < 0 || !reglas.length) return new Uint8Array(datos)
  const hoja = new TextDecoder().decode(zip.FileIndex[i]!.content)
  const bloque = `<dataValidations count="${reglas.length}">${reglas.join('')}</dataValidations>`
  zip.FileIndex[i]!.content = new TextEncoder().encode(hoja.replace('</sheetData>', `</sheetData>${bloque}`))
  return CFB.write(zip, { fileType: 'zip', type: 'array' }) as Uint8Array
}
interface XlsxCfb {
  read: (d: Uint8Array, o: { type: 'array' }) => { FullPaths: string[]; FileIndex: { content: Uint8Array }[] }
  write: (z: unknown, o: { fileType: 'zip'; type: 'array' }) => Uint8Array | number[]
}

/** Plantilla .xlsx: columnas exactas, 2 filas de ejemplo, validaciones de formato y una hoja con instrucciones. */
export async function plantillaBytes(tipo: TipoImportacion): Promise<Uint8Array> {
  const XLSX = await cargarXlsx()
  const cols = COLUMNAS[tipo]
  const hoja = XLSX.utils.aoa_to_sheet([cols.map(titulo), cols.map((c) => c.ejemplo[0]), cols.map((c) => c.ejemplo[1])])
  hoja['!cols'] = cols.map((c) => ({ wch: Math.max(14, titulo(c).length + 4) }))
  const instrucciones = XLSX.utils.aoa_to_sheet([
    [`Plantilla de ${NOMBRE_TIPO[tipo].plural} para EDUGRID`],
    [''],
    ['Las columnas con * son obligatorias. No cambies los títulos de la primera fila.'],
    [`Las 2 filas que empiezan con EJEMPLO son de muestra (datos DEMO): no se importan, puedes borrarlas.`],
    [tipo === 'grupos' ? 'Los grupos se crean en el ciclo escolar actual. Un grupo que ya existe no se duplica.' : 'Cada persona con correo recibe una invitación para crear su contraseña. Sin correo, se registra sin cuenta y la invitas después.'],
    ['Excel te avisa si un valor no tiene el formato correcto (lista, número, fecha, correo o teléfono). EDUGRID vuelve a revisar todo y te muestra los errores por fila ANTES de guardar.'],
    [`Hasta ${LIMITE_FILAS.toLocaleString('es-MX')} filas y 5 MB por archivo. No escribas fórmulas: una celda que empieza con =, +, - o @ no se importa.`],
    [''],
    ['Columna', '¿Obligatoria?', 'Qué escribir'],
    ...cols.map((c) => [c.titulo, c.obligatoria ? 'Sí' : 'No', c.ayuda]),
  ])
  instrucciones['!cols'] = [{ wch: 26 }, { wch: 14 }, { wch: 90 }]
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, hoja, NOMBRE_TIPO[tipo].plural[0]!.toUpperCase() + NOMBRE_TIPO[tipo].plural.slice(1))
  XLSX.utils.book_append_sheet(libro, instrucciones, 'Instrucciones')
  const datos = XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return conValidaciones(datos, cols)
}

export async function plantilla(tipo: TipoImportacion): Promise<Blob> {
  const bytes = await plantillaBytes(tipo)
  return new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const p2 = (n: number) => String(n).padStart(2, '0')
const celda = (v: unknown): string => {
  if (v instanceof Date) return `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`
  return v === null || v === undefined ? '' : limpiarCelda(String(v))
}

/** Mensaje 68: qué clase de archivo es por sus primeros bytes (no por la extensión, que se puede cambiar). */
export function tipoDeArchivo(buf: ArrayBuffer, nombre = ''): 'xlsx' | 'xls' | 'csv' | null {
  const b = new Uint8Array(buf.slice(0, 4096))
  const ext = /\.([a-z0-9]+)$/i.exec(nombre)?.[1]?.toLowerCase() ?? ''
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return !ext || ext === 'xlsx' ? 'xlsx' : null
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return !ext || ext === 'xls' ? 'xls' : null
  // CSV: texto sin bytes nulos y con la extensión .csv (o sin nombre, en las pruebas).
  if ((!ext || ext === 'csv') && b.length > 0 && !b.includes(0)) return 'csv'
  return null
}

export interface Lectura {
  filas: { numero: number; datos: Record<string, string>; problemas?: string[] }[]
  /** Problemas de todo el archivo (por ejemplo, falta una columna obligatoria). */
  errores: string[]
  /** Claves de las columnas que sí trae el archivo (para avisar si falta una opcional importante, como Materia). */
  columnas?: string[]
}

/** Lee la primera hoja del Excel (o CSV) y la convierte a filas con las claves de COLUMNAS. */
export async function leerExcel(tipo: TipoImportacion, archivo: File | ArrayBuffer): Promise<Lectura> {
  const XLSX = await cargarXlsx()
  const nombre = archivo instanceof ArrayBuffer ? '' : archivo.name
  if (!(archivo instanceof ArrayBuffer) && archivo.size > LIMITE_BYTES) return { filas: [], errores: ['El archivo pesa más de 5 MB. Divide la lista en varios archivos.'] }
  const buf = archivo instanceof ArrayBuffer ? archivo : await archivo.arrayBuffer()
  if (buf.byteLength > LIMITE_BYTES) return { filas: [], errores: ['El archivo pesa más de 5 MB. Divide la lista en varios archivos.'] }
  if (buf.byteLength === 0) return { filas: [], errores: ['El archivo está vacío.'] }
  if (!tipoDeArchivo(buf, nombre)) return { filas: [], errores: ['Ese archivo no es un Excel (.xlsx o .xls) ni un CSV. Descarga la plantilla y copia ahí tus datos.'] }
  let libro
  try {
    // Sin fórmulas, HTML ni macros: solo el valor que muestra cada celda. sheetRows corta archivos enormes antes de procesarlos.
    libro = XLSX.read(buf, { type: 'array', cellDates: true, cellFormula: false, cellHTML: false, bookVBA: false, sheetRows: LIMITE_FILAS + 2 })
  } catch {
    return { filas: [], errores: ['No se pudo leer el archivo: parece dañado o no es un Excel. Ábrelo en Excel, guárdalo como .xlsx e intenta de nuevo.'] }
  }
  const hoja = libro.Sheets[libro.SheetNames[0] ?? '']
  if (!hoja) return { filas: [], errores: ['El archivo no tiene hojas.'] }
  let matriz: unknown[][]
  try {
    matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: true, defval: '', blankrows: false })
  } catch {
    return { filas: [], errores: ['No se pudo leer el archivo: parece dañado o no es un Excel. Ábrelo en Excel, guárdalo como .xlsx e intenta de nuevo.'] }
  }
  const encabezados = (matriz[0] ?? []).map((h) => normal(celda(h)))
  const cols = COLUMNAS[tipo]
  const indice = new Map<string, number>()
  for (const c of cols) {
    let i = encabezados.findIndex((h) => [c.titulo, ...(c.alias ?? [])].some((t) => normal(t) === h))
    // Títulos con algo de más («Materia que imparte», «Materias asignadas»): se aceptan si empiezan igual.
    const alias = c.alias
    if (i < 0 && alias) i = encabezados.findIndex((h, k) => ![...indice.values()].includes(k) && [c.titulo, ...alias].some((t) => h.startsWith(normal(t))))
    if (i >= 0) indice.set(c.clave, i)
  }
  const faltan = cols.filter((c) => c.obligatoria && !indice.has(c.clave)).map((c) => `«${c.titulo}»`)
  if (faltan.length) return { filas: [], errores: [`Faltan columnas obligatorias: ${faltan.join(', ')}. Descarga la plantilla y copia ahí tus datos.`] }
  if (matriz.length - 1 > LIMITE_FILAS) return { filas: [], errores: [`El archivo tiene más de ${LIMITE_FILAS.toLocaleString('es-MX')} filas. Divide la lista en varios archivos.`] }
  const filas: Lectura['filas'] = []
  matriz.slice(1).forEach((r, k) => {
    const datos: Record<string, string> = {}
    const problemas: string[] = []
    for (const c of cols) {
      const v = celda(indice.has(c.clave) ? r[indice.get(c.clave)!] : '')
      // Una fórmula o un texto que lo parece no se guarda: al exportar la lista otra vez se ejecutaría en Excel.
      if (v && pareceFormula(v, c.clave)) {
        problemas.push(`La celda «${c.titulo}» empieza con «${v[0]}»: no se aceptan fórmulas ni textos que empiecen con =, +, - o @.`)
        datos[c.clave] = ''
      } else if (v.length > LIMITE_CELDA) {
        problemas.push(`La celda «${c.titulo}» tiene más de ${LIMITE_CELDA} caracteres.`)
        datos[c.clave] = v.slice(0, LIMITE_CELDA)
      } else datos[c.clave] = v
    }
    if (Object.values(datos).some((v) => v !== '') || problemas.length) filas.push({ numero: k + 2, datos, ...(problemas.length ? { problemas } : {}) })
  })
  return { filas, errores: [], columnas: [...indice.keys()] }
}

export interface FilaRevisada {
  /** Número de fila en el Excel (la 1 son los títulos). */
  numero: number
  datos: Record<string, string>
  nombre: string
  ejemplo: boolean
  errores: string[]
  /** Aviso que no impide importar (por ejemplo, «sin correo: invítalo después»). */
  aviso?: string
  /** Alumnos: grupo que la importación va a crear porque no existe (por ejemplo «2° de primaria B»). */
  grupoNuevo?: string
  /** Alumnos de universidad: carrera de la columna Carrera (Mensaje 26). */
  carreraId?: string
  /** Familias: id de la familia que ya tiene este correo (se reutiliza en lugar de duplicarla). */
  familiaExistente?: string
  /** Docentes: qué pasa con la columna Materia de esta fila (se asigna, no coincide, viene vacía…). */
  materiaAviso?: { tono: 'exito' | 'aviso'; texto: string }
  /** Docentes: el archivo no trae la columna Materia. */
  sinColumnaMateria?: boolean
  /** Docentes: materias que quedan en su ficha (las de la columna Materia). */
  materiaIds?: string[]
  /** Docentes: materia + grupo que se le asignan (y a quién reemplaza, si el grupo ya tenía docente). */
  asignaciones?: AsignacionImportada[]
}

export interface AsignacionImportada {
  groupId: string
  subjectId: string
  /** Asignación que ya existía para esa materia en ese grupo (pasa a este docente). */
  reemplaza?: { assignmentId: string; teacherId: string }
}

const fechaISO = (t: string): string | null => {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  let y: number, mo: number, d: number
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  else {
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t)
    if (!m) return null
    ;[d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (y < 100) y += y > 50 ? 1900 : 2000
  }
  const f = new Date(y, mo - 1, d)
  if (f.getFullYear() !== y || f.getMonth() !== mo - 1 || f.getDate() !== d || y < 1950) return null
  return `${y}-${p2(mo)}-${p2(d)}`
}
export const CURP_RE = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/
/** CURP como se guarda: mayúsculas y sin espacios. */
export const normalizarCurp = (v: string) => v.replace(/\s+/g, '').toUpperCase()
/**
 * Error de la CURP o «» si está bien o vacía (es opcional). Se vuelve a evaluar con cada tecla,
 * así el aviso desaparece en cuanto la CURP queda correcta.
 */
export const errorCurp = (v: string) => {
  const c = normalizarCurp(v)
  if (!c || CURP_RE.test(c)) return ''
  return c.length !== 18 ? `La CURP lleva 18 caracteres (llevas ${c.length}).` : 'La CURP no tiene el formato correcto: 4 letras, 6 números de la fecha, H o M, 5 letras, 1 letra o número y 1 número.'
}
/** Grado de ese nivel y número; en universidad, el de la carrera (o el semestre general si no tiene). */
const gradoDe = (db: Database, nivel: Level, orden: number, carreraId?: string, extra: SchoolGrade[] = []) =>
  [...db.grades, ...extra].find((g) => g.level === nivel && g.order === orden && (g.carreraId ?? '') === (carreraId ?? ''))
const levelDeGrupo = (db: Database, g: Group): Level | undefined => db.grades.find((x) => x.id === g.gradeId)?.level
const ALIAS_NIVEL: Partial<Record<Level, string[]>> = { preparatoria: ['prepa', 'bachillerato'], universidad: ['licenciatura'] }
const nivelDe = (t: string): Level | null => NIVELES.find((n) => normal(n) === normal(t) || (ALIAS_NIVEL[n] ?? []).includes(normal(t))) ?? null
const parentescoDe = (t: string): Guardian['relation'] | null => PARENTESCOS.find((p) => normal(p) === normal(t)) ?? null
const correoDe = (t: string) => t.trim().toLowerCase()
/** Misma persona: nombre + apellidos (+ fecha de nacimiento en alumnos), sin acentos, mayúsculas ni espacios extra. */
const clavePersona = (nombre: string, apellidos: string, fecha = '') => `${normal(nombre)}|${normal(apellidos)}|${fecha}`
const nombresMateria = (t: string) => t.split(/[,;]/).map((m) => m.trim()).filter(Boolean)
/** Materias de la escuela (de los niveles que atiende) que se llaman así; puede haber una por nivel. */
const materiasPorNombre = (db: Database, nombre: string): Subject[] => {
  const niveles = schoolLevels(db)
  return db.subjects.filter((s) => niveles.includes(s.level) && normal(s.name) === normal(nombre))
}

/** «3° de primaria A», «3° A», «3A» o «3 A» → misma clave sin acentos, «°», «de» ni espacios. */
const claveGrupo = (t: string) => normal(t).replace(/[°º]/g, '').replace(/\bde\b/g, '').replace(/[\s.\-_]/g, '')
/** Nombre de la materia con su nivel cuando la escuela la tiene en varios niveles: «Inglés (Primaria)». */
const nombreMateria = (db: Database, s: Subject) => (db.subjects.some((x) => x.id !== s.id && normal(x.name) === normal(s.name) && schoolLevels(db).includes(x.level)) ? `${s.name} (${LEVEL_LABEL[s.level]})` : s.name)

/**
 * Columna Materia (y Grupos) de un docente: qué materias quedan en su ficha y en qué grupos se le asignan.
 * La materia que no existe no se crea ni rechaza la fila: el docente entra sin ella y se avisa. Sin «Grupos», se le asignan los
 * grupos del ciclo actual que no tienen docente para esa materia; si no queda ninguno libre, se avisa.
 */
function materiasDeDocente(db: Database, datos: Record<string, string>, tomadas: Map<string, number>, sinColumna: boolean) {
  const errores: string[] = []
  const asignaciones: AsignacionImportada[] = []
  let nombres = nombresMateria(datos.materias ?? '')
  const tokens = nombresMateria(datos.grupos ?? '')
  let deEspecialidad = false
  if (!nombres.length) {
    if (tokens.length) errores.push('Escribe en «Materia» qué imparte en esos grupos.')
    // Sin Materia: si la Especialidad es exactamente una materia de la escuela («Inglés»), se asigna esa materia.
    const esp = nombresMateria(datos.especialidad ?? '')
    if (!errores.length && esp.length && esp.every((m) => materiasPorNombre(db, m).length > 0)) {
      nombres = esp
      deEspecialidad = true
    } else {
      const ejemplo = db.subjects.find((x) => schoolLevels(db).includes(x.level))?.name
      const texto = esp.length
        ? `${sinColumna ? '' : 'Materia vacía. '}«${datos.especialidad}» no es una materia de la escuela: queda solo como Especialidad y la persona docente entra SIN materias asignadas. Escribe la materia en la columna «Materia»${ejemplo ? ` (por ejemplo «${ejemplo}»)` : ''} o asígnala después en su ficha.`
        : `${sinColumna ? 'Sin columna «Materia»' : 'Materia vacía'}: la persona docente entra SIN materias asignadas. Escríbela en la columna «Materia» o asígnala después en su ficha.`
      return { errores, materiaIds: [] as string[], asignaciones, aviso: errores.length ? '' : texto, tono: 'aviso' as const }
    }
  }
  // Materia que no existe: la fila NO se rechaza. El docente entra sin esa materia (con las que sí existan)
  // y la vista previa lo avisa; igual que cuando el archivo no trae la columna Materia.
  const faltan = nombres.filter((m) => materiasPorNombre(db, m).length === 0)
  const noExisten = faltan.length
    ? `${faltan.map((m) => `«${m}»`).join(', ')} no ${faltan.length === 1 ? 'es una materia' : 'son materias'} de la escuela`
    : ''
  nombres = nombres.filter((m) => !faltan.includes(m))
  if (!nombres.length)
    return {
      errores,
      materiaIds: [] as string[],
      asignaciones,
      aviso: `${noExisten}: la persona docente entra sin materias asignadas${datos.especialidad ? ` (su Especialidad «${datos.especialidad}» queda como texto)` : ''}. Asígnalas después en su ficha o agrégalas en Ciclos y grupos → Materias.`,
      tono: 'aviso' as const,
    }
  const materias = [...new Set(nombres.flatMap((m) => materiasPorNombre(db, m)))]
  const ciclo = db.cycles.find((c) => c.active)
  const gruposCiclo = db.groups.filter((g) => !ciclo || g.cycleId === ciclo.id)
  const nivelDeG = (g: Group) => levelDeGrupo(db, g)
  const ocupadaPorArchivo = (groupId: string, subjectId: string) => tomadas.get(`${groupId}|${subjectId}`)
  let materiaIds: string[]
  if (tokens.length) {
    const niveles = new Set(materias.map((m) => m.level))
    const grupos: Group[] = []
    for (const t of tokens) {
      const k = claveGrupo(t)
      const candidatos = gruposCiclo.filter((g) => {
        const grado = db.grades.find((x) => x.id === g.gradeId)
        return niveles.has(nivelDeG(g)!) && (claveGrupo(groupLabel(db, g)) === k || (!!grado && `${grado.order}${normal(g.name)}` === k))
      })
      if (candidatos.length === 0) errores.push(`El grupo «${t}» no existe en el ciclo actual para ${nombres.join(', ')}. Escríbelo como aparece en Ciclos y grupos, por ejemplo «3° de primaria A».`)
      else if (candidatos.length > 1) errores.push(`«${t}» coincide con varios grupos (${candidatos.map((g) => groupLabel(db, g)).join(', ')}): escribe el grado completo, por ejemplo «${groupLabel(db, candidatos[0])}».`)
      else if (!grupos.includes(candidatos[0]!)) grupos.push(candidatos[0]!)
    }
    if (errores.length) return { errores, materiaIds: [], asignaciones, aviso: '' }
    for (const g of grupos) {
      const deEseNivel = materias.filter((m) => m.level === nivelDeG(g))
      for (const m of deEseNivel) {
        const otraFila = ocupadaPorArchivo(g.id, m.id)
        if (otraFila) {
          errores.push(`${nombreMateria(db, m)} en ${groupLabel(db, g)} ya se la asigna la fila ${otraFila} del archivo.`)
          continue
        }
        const actual = db.assignments.find((a) => a.groupId === g.id && a.subjectId === m.id)
        asignaciones.push({ groupId: g.id, subjectId: m.id, ...(actual ? { reemplaza: { assignmentId: actual.id, teacherId: actual.teacherId } } : {}) })
      }
    }
    // Solo las materias que sí se imparten en alguno de esos grupos (Inglés de secundaria no entra si los grupos son de primaria).
    materiaIds = materias.filter((m) => asignaciones.some((a) => a.subjectId === m.id)).map((m) => m.id)
    const sinUso = nombres.filter((n) => !materias.some((m) => normal(m.name) === normal(n) && materiaIds.includes(m.id)))
    if (sinUso.length && !errores.length) errores.push(`${sinUso.map((n) => `«${n}»`).join(', ')} no se imparte en ${tokens.join(', ')}. Revisa la columna «Grupos».`)
  } else {
    for (const m of materias) {
      const libres = gruposCiclo.filter((g) => nivelDeG(g) === m.level && !db.assignments.some((a) => a.groupId === g.id && a.subjectId === m.id) && !ocupadaPorArchivo(g.id, m.id))
      for (const g of libres) asignaciones.push({ groupId: g.id, subjectId: m.id })
    }
    materiaIds = materias.map((m) => m.id)
  }
  if (errores.length) return { errores, materiaIds: [], asignaciones: [], aviso: '' }
  const partes = materias
    .filter((m) => materiaIds.includes(m.id))
    .map((m) => {
      const suyas = asignaciones.filter((a) => a.subjectId === m.id)
      if (!suyas.length) return `${nombreMateria(db, m)}: todos sus grupos ya tienen docente, queda en su ficha sin grupo (escribe la columna «Grupos» o asígnala en Ciclos y grupos → Materias y docentes)`
      const delNivel = gruposCiclo.filter((g) => nivelDeG(g) === m.level)
      // Resumen corto cuando son todos los grupos del nivel y ninguno cambia de docente.
      if (suyas.length > 2 && suyas.length === delNivel.length && !suyas.some((a) => a.reemplaza)) return `${nombreMateria(db, m)} en los ${suyas.length} grupos de ${LEVEL_LABEL[m.level]}`
      return `${nombreMateria(db, m)} en ${suyas.map((a) => `${groupLabel(db, a.groupId)}${a.reemplaza ? ` (en lugar de ${teacherName(db, a.reemplaza.teacherId)})` : ''}`).join(', ')}`
    })
  const origen = deEspecialidad ? 'Materia tomada de Especialidad. ' : ''
  const extra = noExisten ? ` ${noExisten}: no se asigna${faltan.length === 1 ? '' : 'n'}.` : ''
  return { errores, materiaIds, asignaciones, aviso: `${origen}Se le asigna: ${partes.join('; ')}.${extra}`, tono: extra || partes.some((t) => t.includes('sin grupo')) ? ('aviso' as const) : ('exito' as const) }
}

/**
 * Nivel, grado (o semestre), carrera y letra de grupo de una fila (alumnos y grupos). Agrega los errores a `e` y dice si
 * con eso ya se puede ubicar el grupo (`listo`), cuál grado de la base le toca y cómo se llama («3° de primaria A»).
 */
function revisarNivelGrado(db: Database, datos: Record<string, string>, e: string[]) {
  const niveles = schoolLevels(db)
  const nivel = datos.nivel ? nivelDe(datos.nivel) : null
  if (datos.nivel && !nivel) e.push(`El nivel «${datos.nivel}» no existe (Maternal, Kínder, Primaria, Secundaria, Preparatoria o Universidad).`)
  else if (nivel && !niveles.includes(nivel)) e.push(`La escuela no tiene el nivel ${LEVEL_LABEL[nivel]} (atiende: ${niveles.map((l) => LEVEL_LABEL[l]).join(', ') || 'ninguno'}).`)
  // Carrera (solo universidad): por nombre o clave; desactivada o inexistente = la fila no se importa.
  const textoCarrera = (datos.carrera ?? '').trim()
  let carrera: Carrera | undefined
  let sinCarrera = false
  const activas = carrerasDe(db).filter((c) => c.activa)
  const lista = activas.map((c) => (c.clave ? `${c.clave} = ${c.nombre}` : c.nombre)).join(', ')
  if (textoCarrera && nivel && nivel !== 'universidad') e.push(`La columna «Carrera» solo aplica a Universidad: déjala vacía en ${LEVEL_LABEL[nivel]}.`)
  else if (textoCarrera && nivel === 'universidad') {
    carrera = carreraPorTexto(db, textoCarrera)
    if (!carrera) e.push(`La carrera «${textoCarrera}» no existe en la escuela. ${lista ? `Escribe el nombre o la clave de una de estas: ${lista}.` : 'Créala primero en Ciclos y grupos → Carreras.'}`)
    else if (!carrera.activa) {
      e.push(`La carrera ${carrera.nombre} está desactivada. Actívala en Ciclos y grupos → Carreras para inscribir en ella.`)
      carrera = undefined
    }
  } else if (nivel === 'universidad' && activas.length) {
    if (gradosUniversidadSinCarrera(db).length === 0) e.push(`Escribe la carrera en la columna «Carrera» (${lista}).`)
    else sinCarrera = true
  }
  const maxGrado = carrera ? carrera.duracionSemestres : nivel ? GRADOS_POR_NIVEL[nivel].length : 0
  const grado = Number(datos.grado)
  if (nivel && datos.grado && (!Number.isInteger(grado) || grado < 1 || grado > maxGrado))
    e.push(carrera ? `El semestre «${datos.grado}» no existe en ${carrera.nombre} (de 1 a ${maxGrado}).` : `El grado «${datos.grado}» no existe en ${nivel} (de 1 a ${maxGrado}).`)
  const letra = (datos.grupo ?? '').toUpperCase()
  if (datos.grupo && !/^[A-Za-z0-9]{1,3}$/.test(datos.grupo)) e.push('El grupo debe ser una letra o número corto, por ejemplo A.')
  const listo = !!nivel && niveles.includes(nivel) && !!datos.grupo && /^[A-Za-z0-9]{1,3}$/.test(datos.grupo) && Number.isInteger(grado) && grado >= 1 && grado <= maxGrado && (!textoCarrera || !!carrera)
  const gradoDb = listo ? gradoDe(db, nivel!, grado, carrera?.id) : undefined
  const etiqueta = listo ? `${carrera ? `${carrera.nombre} · ` : ''}${gradoDb?.name ?? GRADOS_POR_NIVEL[nivel!][grado - 1]} ${letra}` : ''
  return { nivel, grado, carrera, sinCarrera, listo, gradoDb, letra, etiqueta }
}

/** Mensaje 68: revisión de la plantilla de grupos (nivel, grado, letra, carrera, salón y titular). */
function revisarGrupos(db: Database, lectura: Lectura): FilaRevisada[] {
  const ciclo = db.cycles.find((c) => c.active) ?? db.cycles[0]
  const docentePorCorreo = new Map(db.teachers.filter((t) => t.email).map((t) => [correoDe(t.email), t]))
  const enArchivo = new Map<string, number>()
  return lectura.filas.map(({ numero, datos, problemas }) => {
    const fila: FilaRevisada = { numero, datos, nombre: '', ejemplo: esEjemplo(datos), errores: [] }
    if (fila.ejemplo) return fila
    const e = fila.errores
    e.push(...(problemas ?? []))
    for (const c of COLUMNAS.grupos) if (c.obligatoria && !datos[c.clave] && !(problemas ?? []).some((p) => p.includes(`«${c.titulo}»`))) e.push(`Falta «${c.titulo}».`)
    const g = revisarNivelGrado(db, datos, e)
    if (g.carrera) fila.carreraId = g.carrera.id
    if (g.listo) {
      fila.nombre = g.etiqueta
      const clave = `${g.nivel}|${g.carrera?.id ?? ''}|${g.grado}|${g.letra}`
      if (g.gradoDb && db.groups.some((x) => x.gradeId === g.gradoDb!.id && x.name.toUpperCase() === g.letra && (!ciclo || x.cycleId === ciclo.id))) e.push(`El grupo ${g.etiqueta} ya existe en el ciclo actual: no se duplica.`)
      else if (enArchivo.has(clave)) e.push(`El grupo ${g.etiqueta} se repite (ya está en la fila ${enArchivo.get(clave)}).`)
      else enArchivo.set(clave, numero)
    }
    const tc = correoDe(datos.titularCorreo ?? '')
    if (tc) {
      if (!EMAIL_RE.test(tc)) e.push(`El correo de la persona titular «${datos.titularCorreo}» no tiene un formato válido.`)
      else if (!docentePorCorreo.has(tc)) e.push(`No hay una persona docente con el correo ${tc}. Regístrala primero en Docentes o deja vacía la columna.`)
    }
    const avisos = [g.sinCarrera ? 'Sin carrera: queda en los semestres generales de universidad.' : '', !tc && !e.length ? 'Sin titular: asígnalo después en Ciclos y grupos.' : ''].filter(Boolean)
    if (avisos.length) fila.aviso = avisos.join(' ')
    return fila
  })
}

/** Mensaje 68: 10 dígitos (se quitan espacios, guiones, paréntesis y la lada +52). Vacío si no es un teléfono válido. */
export const telefonoDe = (t: string): string => {
  const d = t.replace(/[\s().-]/g, '').replace(/^\+?52(?=\d{10}$)/, '')
  return /^\d{10}$/.test(d) ? d : ''
}

/** Por qué una fila válida queda sin cuenta (sin correo a dónde invitarla). Vacío si sí recibe invitación. */
export function motivoSinCuenta(tipo: TipoImportacion, f: FilaRevisada): string {
  if (tipo === 'alumnos') return !correoDe(f.datos.correo ?? '') && !correoDe(f.datos.tutorCorreo ?? '') ? 'sin correo propio ni de su familia' : ''
  return correoDe(f.datos.correo ?? '') ? '' : 'sin correo'
}

/**
 * Revisa cada fila ANTES de importar: obligatorios, formato de correo, fechas,
 * y correos repetidos (dentro del archivo y contra lo que ya tiene la escuela).
 */
export function revisar(db: Database, tipo: TipoImportacion, lectura: Lectura): FilaRevisada[] {
  if (tipo === 'grupos') return revisarGrupos(db, lectura)
  const cols = COLUMNAS[tipo]
  // Mensaje 68: la CURP identifica a cada alumna o alumno; una que ya está en la escuela (o dos veces en el archivo) es duplicado.
  const curpsEscuela = new Map(db.students.filter((s) => s.curp && CURP_RE.test(normalizarCurp(s.curp))).map((s) => [normalizarCurp(s.curp), s.enrollmentId ?? '']))
  const curpsArchivo = new Map<string, number>()
  // Familias: un correo que ya es de una familia (por ejemplo, la creó la importación de alumnos)
  // no es un error: se reutiliza esa familia y su misma invitación.
  const existentes = new Set(
    (tipo === 'alumnos' ? db.students.map((s) => s.email ?? '') : tipo === 'docentes' ? db.teachers.map((t) => t.email) : [])
      .map(correoDe)
      .filter(Boolean),
  )
  const familiaPorCorreo = new Map(db.guardians.filter((g) => g.email).map((g) => [correoDe(g.email), g]))
  const ciclo = db.cycles.find((c) => c.active) ?? db.cycles[0]
  const enArchivo = new Map<string, number>()
  // Duplicados por persona (no solo por correo): alumnos por nombre + apellidos + fecha de nacimiento;
  // docentes y familias por nombre + apellidos.
  const personas = new Map<string, string>(
    tipo === 'alumnos'
      ? db.students.map((s) => [clavePersona(s.firstName, s.lastName, s.birthDate), s.enrollmentId ? `matrícula ${s.enrollmentId}` : ''])
      : (tipo === 'docentes' ? db.teachers : db.guardians).map((p) => [clavePersona(p.firstName, p.lastName), ''] as [string, string]),
  )
  const personasEnArchivo = new Map<string, number>()
  // Docentes: materia+grupo que ya tomó una fila anterior del mismo archivo.
  const tomadas = new Map<string, number>()
  return lectura.filas.map(({ numero, datos, problemas }) => {
    const nombre = `${datos.nombre ?? ''} ${datos.apellidos ?? ''}`.trim()
    const fila: FilaRevisada = { numero, datos, nombre, ejemplo: esEjemplo(datos), errores: [] }
    if (fila.ejemplo) return fila
    const e = fila.errores
    // Mensaje 68: celdas con fórmula o demasiado largas (ya vienen vacías o recortadas desde leerExcel).
    e.push(...(problemas ?? []))
    for (const c of cols) if (c.obligatoria && !datos[c.clave] && !(problemas ?? []).some((p) => p.includes(`«${c.titulo}»`))) e.push(`Falta «${c.titulo}».`)
    for (const c of cols)
      if (c.validacion?.tipo === 'telefono' && datos[c.clave] && !telefonoDe(datos[c.clave]!)) e.push(`El teléfono «${datos[c.clave]}» debe tener 10 dígitos.`)
    const correo = correoDe(datos.correo ?? '')
    if (correo) {
      if (!EMAIL_RE.test(correo)) e.push(`El correo «${datos.correo}» no tiene un formato válido.`)
      else if (existentes.has(correo)) e.push(`El correo ${correo} ya está registrado en la escuela.`)
      else if (enArchivo.has(correo)) e.push(`El correo ${correo} se repite (ya está en la fila ${enArchivo.get(correo)}).`)
      else enArchivo.set(correo, numero)
    }
    if (datos.nombre && datos.apellidos) {
      const fecha = tipo === 'alumnos' ? fechaISO(datos.fechaNacimiento ?? '') : ''
      const reutiliza = tipo === 'familias' && !!correo && familiaPorCorreo.has(correo)
      if (fecha !== null && !reutiliza) {
        const clave = clavePersona(datos.nombre, datos.apellidos, fecha)
        const quien = tipo === 'alumnos' ? `${nombre} (nacimiento ${fecha})` : nombre
        if (personas.has(clave)) {
          const extra = personas.get(clave)
          e.push(`${quien} ya existe en esta escuela${extra ? ` (${extra})` : ''}: no se duplica.`)
        } else if (personasEnArchivo.has(clave)) e.push(`${quien} se repite (ya está en la fila ${personasEnArchivo.get(clave)}).`)
        else personasEnArchivo.set(clave, numero)
      }
    }
    if (tipo === 'alumnos') {
      if (datos.fechaNacimiento && !fechaISO(datos.fechaNacimiento)) e.push('La fecha de nacimiento no es válida (usa AAAA-MM-DD o DD/MM/AAAA).')
      const g = revisarNivelGrado(db, datos, e)
      if (g.carrera) fila.carreraId = g.carrera.id
      const { sinCarrera } = g
      if (g.listo) {
        const existe = !!g.gradoDb && db.groups.some((x) => x.gradeId === g.gradoDb!.id && x.name.toUpperCase() === g.letra && (!ciclo || x.cycleId === ciclo.id))
        if (!existe) fila.grupoNuevo = g.etiqueta
      }
      const eCurp = errorCurp(datos.curp ?? '')
      if (eCurp) e.push(eCurp)
      else if (datos.curp) {
        const curp = normalizarCurp(datos.curp)
        if (curpsEscuela.has(curp)) {
          const mat = curpsEscuela.get(curp)
          e.push(`La CURP ${curp} ya está registrada en esta escuela${mat ? ` (matrícula ${mat})` : ''}: no se duplica.`)
        } else if (curpsArchivo.has(curp)) e.push(`La CURP ${curp} se repite (ya está en la fila ${curpsArchivo.get(curp)}).`)
        else curpsArchivo.set(curp, numero)
      }
      const conTutor = !!(datos.tutorNombre || datos.tutorApellidos || datos.tutorCorreo)
      if (conTutor && (!datos.tutorNombre || !datos.tutorApellidos)) e.push('Escribe nombre y apellidos de la persona tutora.')
      if (datos.tutorParentesco && !parentescoDe(datos.tutorParentesco)) e.push('El parentesco debe ser Madre, Padre, Tutor o Tutora.')
      const tc = correoDe(datos.tutorCorreo ?? '')
      if (tc && !EMAIL_RE.test(tc)) e.push(`El correo de la persona tutora «${datos.tutorCorreo}» no tiene un formato válido.`)
      const avisos = [sinCarrera ? 'Sin carrera: queda en los semestres generales de universidad.' : '', fila.grupoNuevo ? `Se creará el grupo ${fila.grupoNuevo}.` : '', !correo && !tc ? 'Sin correo: invítalo después.' : ''].filter(Boolean)
      if (avisos.length) fila.aviso = avisos.join(' ')
    } else {
      if (tipo === 'familias' && datos.parentesco && !parentescoDe(datos.parentesco)) e.push('El parentesco debe ser Madre, Padre, Tutor o Tutora.')
      if (tipo === 'familias' && correo && familiaPorCorreo.has(correo) && !e.length) {
        const g = familiaPorCorreo.get(correo)!
        fila.familiaExistente = g.id
        fila.aviso = `Ya existe la familia de ${g.firstName} ${g.lastName} con este correo: se reutiliza (no se duplica) y conserva su misma invitación.`
      }
      if (!correo) fila.aviso = 'Sin correo: invítalo después.'
      if (tipo === 'docentes') {
        const sinColumna = !!lectura.columnas && !lectura.columnas.includes('materias')
        if (sinColumna) fila.sinColumnaMateria = true
        const r = materiasDeDocente(db, datos, tomadas, sinColumna)
        e.push(...r.errores)
        if (!e.length) {
          fila.materiaIds = r.materiaIds
          fila.asignaciones = r.asignaciones
          for (const a of r.asignaciones) tomadas.set(`${a.groupId}|${a.subjectId}`, numero)
          if (r.aviso) fila.materiaAviso = { tono: r.tono ?? 'aviso', texto: r.aviso }
        }
      }
    }
    return fila
  })
}

/**
 * Mensaje 68: lo que una importación escribe. Con cuenta real viaja completo a /api/cuenta/importar y se guarda en UNA
 * transacción (todo o nada); en la demo se aplica al repositorio local.
 */
export type CambioImportacion =
  | { op: 'insert'; tabla: TableName; filas: { id: string }[] }
  | { op: 'update'; tabla: 'assignments' | 'schedule'; id: string; cambios: { teacherId: string } }

/** Aplica los cambios de una importación a un repositorio (la demo local, sin servidor). */
export async function aplicarCambios(repo: EdugridRepository, cambios: CambioImportacion[]): Promise<void> {
  for (const c of cambios) {
    if (c.op === 'insert') await repo.insert(c.tabla, c.filas as never)
    else await repo.update(c.tabla, c.id, c.cambios)
  }
}

export interface PlanImportacion {
  /** Lo que se escribe, en orden. */
  cambios: CambioImportacion[]
  /** Escribe todo en el repositorio (demo local). Con cuenta real se usa /api/cuenta/importar. */
  aplicar: (repo: EdugridRepository) => Promise<void>
  importadas: number
  /** Familias que ya existían con ese correo y se reutilizaron (no se duplicaron). */
  reutilizadas?: number
  /** Personas a invitar por correo (vacío en la demo). */
  invitaciones: PersonaInvitada[]
  /** Filas que se importaron sin correo y por eso quedaron sin cuenta (solo esas). */
  sinCorreo: FilaRevisada[]
  /** Docentes: materias que quedaron asignadas en algún grupo (para el resumen). */
  materiasAsignadas?: number
  /** Docentes: grupos donde quedó asignada alguna materia. */
  gruposConMateria?: number
  /** Docentes: materias que quedaron en la ficha sin grupo (todos sus grupos ya tenían docente). */
  materiasSinGrupo?: number
  /** Docentes que entraron sin ninguna materia (columna Materia vacía o ausente). */
  docentesSinMateria?: number
}

/**
 * Convierte las filas válidas en registros. Los grupos que falten se crean en el
 * ciclo activo, pero la vista previa lo avisa antes (FilaRevisada.grupoNuevo). Hermanos con el mismo correo de tutor comparten una sola familia
 * (y por eso una sola cuenta).
 */
export function planear(db: Database, tipo: TipoImportacion, filas: FilaRevisada[], o: { demo: boolean }): PlanImportacion {
  const validas = filas.filter((f) => !f.ejemplo && f.errores.length === 0)
  const ahora = nowISO()
  const invitaciones: PersonaInvitada[] = []
  // Solo quienes de verdad no tienen a dónde recibir su invitación (no basta con que la fila tenga un aviso).
  const sinCorreo = validas.filter((f) => motivoSinCuenta(tipo, f))
  if (tipo === 'docentes') {
    const asignaciones: TeachingAssignment[] = []
    const reemplazos: { assignmentId: string; groupId: string; subjectId: string; teacherId: string }[] = []
    const nuevos: Teacher[] = validas.map((f) => {
      const id = uid('t')
      // Asignación real (no texto libre): la ficha guarda sus materias y cada grupo queda con este docente.
      for (const a of f.asignaciones ?? []) {
        if (a.reemplaza) reemplazos.push({ assignmentId: a.reemplaza.assignmentId, groupId: a.groupId, subjectId: a.subjectId, teacherId: id })
        else asignaciones.push({ id: uid('a'), groupId: a.groupId, subjectId: a.subjectId, teacherId: id })
      }
      const materias = f.materiaIds ?? []
      const especialidad = f.datos.especialidad?.trim() || nombresMateria(f.datos.materias ?? '').join(', ') || 'Docente'
      return { id, firstName: f.datos.nombre!, lastName: f.datos.apellidos!, specialty: especialidad, email: correoDe(f.datos.correo ?? ''), phone: telefonoDe(f.datos.telefono ?? ''), active: true, ...(materias.length ? { subjectIds: materias } : {}) }
    })
    for (const t of nuevos) if (t.email) invitaciones.push({ tipo: 'docente', referencia: t.id, correo: t.email, nombre: `${t.firstName} ${t.lastName}` })
    const todas = [...asignaciones, ...reemplazos]
    const cambios: CambioImportacion[] = []
    if (nuevos.length) cambios.push({ op: 'insert', tabla: 'teachers', filas: nuevos })
    if (asignaciones.length) cambios.push({ op: 'insert', tabla: 'assignments', filas: asignaciones })
    for (const x of reemplazos) {
      cambios.push({ op: 'update', tabla: 'assignments', id: x.assignmentId, cambios: { teacherId: x.teacherId } })
      // El horario sigue al docente asignado, igual que en Ciclos y grupos → Materias y docentes.
      for (const slot of db.schedule.filter((s) => s.groupId === x.groupId && s.subjectId === x.subjectId && s.teacherId !== x.teacherId)) cambios.push({ op: 'update', tabla: 'schedule', id: slot.id, cambios: { teacherId: x.teacherId } })
    }
    return {
      cambios,
      aplicar: (r) => aplicarCambios(r, cambios),
      importadas: nuevos.length,
      invitaciones: o.demo ? [] : invitaciones,
      sinCorreo,
      materiasAsignadas: new Set(todas.map((a) => `${a.subjectId}|${a.teacherId}`)).size,
      gruposConMateria: new Set(todas.map((a) => a.groupId)).size,
      docentesSinMateria: nuevos.filter((t) => !t.subjectIds?.length).length,
      materiasSinGrupo: nuevos.reduce((n, t) => n + (t.subjectIds ?? []).filter((sid) => !todas.some((a) => a.teacherId === t.id && a.subjectId === sid)).length, 0),
    }
  }
  const tutorNuevo = (nombre: string, apellidos: string, relacion: Guardian['relation'], correo: string, telefono: string): Guardian => ({
    id: uid('tu'), firstName: nombre, lastName: apellidos, relation: relacion, email: correo, phone: telefono,
    rfc: 'XAXX010101000', taxName: 'PUBLICO EN GENERAL', taxZip: db.meta.cfdiConfig.codigoPostal, taxRegime: '616', consentAt: ahora,
  })
  if (tipo === 'familias') {
    const nuevos = validas.filter((f) => !f.familiaExistente).map((f) => tutorNuevo(f.datos.nombre!, f.datos.apellidos!, parentescoDe(f.datos.parentesco!) ?? 'Tutor', correoDe(f.datos.correo ?? ''), telefonoDe(f.datos.telefono ?? '')))
    for (const g of nuevos) if (g.email) invitaciones.push({ tipo: 'familia', referencia: g.id, correo: g.email, nombre: `${g.firstName} ${g.lastName}` })
    // La familia que ya existía conserva su invitación (la API la reutiliza; no crea otra).
    const reutilizadas = validas.filter((f) => f.familiaExistente).map((f) => db.guardians.find((g) => g.id === f.familiaExistente)!)
    for (const g of reutilizadas) invitaciones.push({ tipo: 'familia', referencia: g.id, correo: correoDe(g.email), nombre: `${g.firstName} ${g.lastName}` })
    const cambios: CambioImportacion[] = nuevos.length ? [{ op: 'insert', tabla: 'guardians', filas: nuevos }] : []
    return { cambios, aplicar: (r) => aplicarCambios(r, cambios), importadas: nuevos.length, reutilizadas: reutilizadas.length, invitaciones: o.demo ? [] : invitaciones, sinCorreo }
  }

  if (tipo === 'grupos') {
    const ciclo = db.cycles.find((c) => c.active) ?? db.cycles[0]
    const grados: SchoolGrade[] = []
    const grupos: Group[] = []
    for (const f of validas) {
      const nivel = nivelDe(f.datos.nivel!)!
      const orden = Number(f.datos.grado)
      const carreraId = nivel === 'universidad' ? f.carreraId : undefined
      let grado = gradoDe(db, nivel, orden, carreraId, grados)
      if (!grado) {
        grado = { id: carreraId ? `g-${carreraId}-${orden}` : `g-${nivel}-${orden}`, level: nivel, name: GRADOS_POR_NIVEL[nivel][orden - 1]!, order: orden, ...(carreraId ? { carreraId } : {}) }
        grados.push(grado)
      }
      const letra = f.datos.grupo!.toUpperCase()
      const titular = db.teachers.find((t) => t.email && correoDe(t.email) === correoDe(f.datos.titularCorreo ?? ''))
      grupos.push({ id: `gr-${nivel}-${orden}${letra}-${uid('x').slice(2, 6)}`, gradeId: grado.id, cycleId: ciclo?.id ?? '', name: letra, homeroomTeacherId: titular?.id ?? '', room: f.datos.salon ?? '' })
    }
    const cambios: CambioImportacion[] = []
    if (grados.length) cambios.push({ op: 'insert', tabla: 'grades', filas: grados })
    if (grupos.length) cambios.push({ op: 'insert', tabla: 'groups', filas: grupos })
    return { cambios, aplicar: (r) => aplicarCambios(r, cambios), importadas: grupos.length, invitaciones: [], sinCorreo: [] }
  }

  // Alumnos
  const ciclo = db.cycles.find((c) => c.active) ?? db.cycles[0]
  const grados: SchoolGrade[] = []
  const grupos: Group[] = []
  const tutores: Guardian[] = []
  const alumnos: Student[] = []
  const tutoresPorCorreo = new Map<string, Guardian>(db.guardians.filter((g) => g.email).map((g) => [correoDe(g.email), g]))
  const invitadosFamilia = new Set<string>()
  const qrs = db.students.map((s) => s.qrCode)
  let seq = db.students.length
  for (const f of validas) {
    const nivel = nivelDe(f.datos.nivel!)!
    const orden = Number(f.datos.grado)
    const carreraId = nivel === 'universidad' ? f.carreraId : undefined
    let grado: SchoolGrade | undefined = gradoDe(db, nivel, orden, carreraId, grados)
    if (!grado) {
      grado = carreraId
        ? { id: `g-${carreraId}-${orden}`, level: nivel, name: GRADOS_POR_NIVEL[nivel][orden - 1]!, order: orden, carreraId }
        : { id: `g-${nivel}-${orden}`, level: nivel, name: GRADOS_POR_NIVEL[nivel][orden - 1]!, order: orden }
      grados.push(grado)
    }
    const letra = f.datos.grupo!.toUpperCase()
    let grupo = [...db.groups, ...grupos].find((g) => g.gradeId === grado!.id && g.name.toUpperCase() === letra && (!ciclo || g.cycleId === ciclo.id))
    if (!grupo) {
      grupo = { id: `gr-${nivel}-${orden}${letra}-${uid('x').slice(2, 6)}`, gradeId: grado.id, cycleId: ciclo?.id ?? '', name: letra, homeroomTeacherId: '', room: '' }
      grupos.push(grupo)
    }
    let tutor: Guardian | undefined
    const tc = correoDe(f.datos.tutorCorreo ?? '')
    if (f.datos.tutorNombre) {
      tutor = tc ? tutoresPorCorreo.get(tc) : undefined
      if (!tutor) {
        tutor = tutorNuevo(f.datos.tutorNombre, f.datos.tutorApellidos!, parentescoDe(f.datos.tutorParentesco ?? '') ?? 'Tutor', tc, telefonoDe(f.datos.tutorTelefono ?? ''))
        tutores.push(tutor)
        if (tc) tutoresPorCorreo.set(tc, tutor)
      }
      if (tc && !invitadosFamilia.has(tutor.id)) {
        invitadosFamilia.add(tutor.id)
        invitaciones.push({ tipo: 'familia', referencia: tutor.id, correo: tc, nombre: `${tutor.firstName} ${tutor.lastName}` })
      }
    }
    const qr = newQrCode(qrs)
    qrs.push(qr)
    seq++
    const correo = correoDe(f.datos.correo ?? '')
    const alumno: Student = {
      id: uid('al'), firstName: f.datos.nombre!, lastName: f.datos.apellidos!, birthDate: fechaISO(f.datos.fechaNacimiento ?? '') ?? '', curp: f.datos.curp ? normalizarCurp(f.datos.curp) : 'PENDIENTE',
      groupId: grupo.id, guardianIds: tutor ? [tutor.id] : [], enrollmentId: `${o.demo ? 'DEMO' : 'MAT'}-${String(seq).padStart(4, '0')}`, status: 'activo', createdAt: ahora, qrCode: qr,
      ...(correo ? { email: correo } : {}),
    }
    alumnos.push(alumno)
    // El alumno recibe su invitación en su correo; si no tiene, en el de su tutor (maternal y kinder no tienen portal de alumno).
    const destino = correo || tc
    if (destino && !isPreschool(nivel)) invitaciones.push({ tipo: 'alumno', referencia: alumno.id, correo: destino, nombre: `${alumno.firstName} ${alumno.lastName}` })
  }
  const cambios: CambioImportacion[] = []
  if (grados.length) cambios.push({ op: 'insert', tabla: 'grades', filas: grados })
  if (grupos.length) cambios.push({ op: 'insert', tabla: 'groups', filas: grupos })
  if (tutores.length) cambios.push({ op: 'insert', tabla: 'guardians', filas: tutores })
  if (alumnos.length) cambios.push({ op: 'insert', tabla: 'students', filas: alumnos })
  return {
    cambios,
    aplicar: (r) => aplicarCambios(r, cambios),
    importadas: alumnos.length,
    invitaciones: o.demo ? [] : invitaciones,
    sinCorreo,
  }
}
