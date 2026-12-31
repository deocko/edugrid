import { randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { enEscuela, insertarFilas, leerTodo, type Cambio } from './servicio.js'
import { tablaSql } from './tablas.js'
import { ErrorCuenta } from './cuentas.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import type { AuditEntry, Database, TableName } from '../../src/data/types'
import { LIMITE_CELDA, LIMITE_FILAS, limpiarCelda, pareceFormula } from '../../src/lib/celdas.js'

/**
 * Mensaje 68 — importación desde Excel en UNA transacción por escuela.
 *
 * La app revisa el archivo y muestra la vista previa; cuando el administrador confirma, manda aquí los registros ya
 * armados. El servidor NO confía en esa revisión: vuelve a validar forma, límites, referencias y duplicados (CURP y
 * correo) contra la base de la escuela de la sesión, y escribe todo (más la bitácora) en una sola transacción con RLS.
 * Si algo falla a mitad, Postgres deshace todo: no quedan datos a medias.
 */
export const TIPOS_IMPORTACION = ['alumnos', 'docentes', 'familias', 'grupos'] as const
export type TipoServidor = (typeof TIPOS_IMPORTACION)[number]

/** Qué tablas puede tocar cada importación. Lo demás se rechaza (400) aunque el rol lo permitiera. */
const PERMITIDO: Record<TipoServidor, { insert: TableName[]; update: TableName[] }> = {
  alumnos: { insert: ['grades', 'groups', 'guardians', 'students'], update: [] },
  docentes: { insert: ['teachers', 'assignments'], update: ['assignments', 'schedule'] },
  familias: { insert: ['guardians'], update: [] },
  grupos: { insert: ['grades', 'groups'], update: [] },
}
/** Registro principal de cada importación (lo que se cuenta como «importado»). */
const PRINCIPAL: Record<TipoServidor, TableName> = { alumnos: 'students', docentes: 'teachers', familias: 'guardians', grupos: 'groups' }
const NOMBRE: Record<TipoServidor, string> = { alumnos: 'alumnado', docentes: 'docentes', familias: 'familias (personas tutoras)', grupos: 'grupos' }
const EXTRA: Partial<Record<TableName, [string, string]>> = {
  grades: ['grado nuevo', 'grados nuevos'],
  groups: ['grupo nuevo', 'grupos nuevos'],
  guardians: ['familia nueva', 'familias nuevas'],
  assignments: ['materia asignada', 'materias asignadas'],
}
/** Campos de texto libre que se escriben en pantalla y se exportan: nunca empiezan como fórmula. */
const TEXTO_LIBRE = ['firstName', 'lastName', 'specialty', 'name', 'room', 'taxName']
const ID_RE = /^[A-Za-z0-9._:-]{1,80}$/
const CURP_RE = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** Tope de registros de un envío (alumnos + sus familias + grupos nuevos cabe de sobra). */
const MAX_REGISTROS = LIMITE_FILAS * 4

export interface PeticionImportacion {
  tipo: TipoServidor
  cambios: Cambio[]
  /** Filas con datos del archivo y cuántas tenían errores (solo números, para la bitácora). */
  filasArchivo: number
  filasRechazadas: number
}

export interface ResultadoImportacion {
  importadas: number
  registros: number
  bitacora: string
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const invalida = (m: string) => new ErrorCuenta(400, m)
const entero = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100_000 ? v : 0)

/** Limpia cada texto de un registro (control, invisibles, espacios) y rechaza fórmulas y textos enormes. */
function limpiarRegistro(fila: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(fila)) {
    if (typeof v !== 'string') {
      r[k] = v
      continue
    }
    const t = limpiarCelda(v)
    if (t.length > Math.max(LIMITE_CELDA, 300)) throw invalida('Un registro trae un texto demasiado largo. Revisa el archivo.')
    if (TEXTO_LIBRE.includes(k) && t && pareceFormula(t, k)) throw invalida('Un registro trae un texto que empieza como fórmula (=, +, - o @). Revisa el archivo.')
    r[k] = t
  }
  return r
}

/** Revisa la forma de la petición (antes de tocar la base). */
export function leerImportacion(c: Record<string, unknown>): PeticionImportacion {
  if (c.confirmado !== true) throw invalida('Confirma la importación después de revisar la vista previa.')
  const tipo = c.tipo
  if (typeof tipo !== 'string' || !(TIPOS_IMPORTACION as readonly string[]).includes(tipo)) throw invalida('Tipo de importación desconocido.')
  const t = tipo as TipoServidor
  if (!Array.isArray(c.cambios) || c.cambios.length === 0) throw invalida('No hay registros para importar.')
  if (c.cambios.length > MAX_REGISTROS) throw invalida(`Demasiados cambios en una importación (máximo ${MAX_REGISTROS}).`)
  let registros = 0
  const cambios: Cambio[] = c.cambios.map((x): Cambio => {
    if (!esObjeto(x)) throw invalida('Cambio no válido.')
    if (x.op === 'insert') {
      const tabla = x.tabla as TableName
      if (!PERMITIDO[t].insert.includes(tabla)) throw invalida(`Esta importación no puede escribir en «${String(x.tabla)}».`)
      if (!Array.isArray(x.filas) || x.filas.length === 0) throw invalida('Cambio sin registros.')
      registros += x.filas.length
      const filas = x.filas.map((f) => {
        if (!esObjeto(f) || typeof f.id !== 'string' || !ID_RE.test(f.id)) throw invalida('Cada registro necesita un «id» válido.')
        // school_id nunca viaja en el registro: la escuela sale de la sesión.
        if ('school_id' in f || 'schoolId' in f) throw invalida('Los registros no llevan escuela: se toma de tu sesión.')
        return limpiarRegistro(f) as { id: string }
      })
      return { op: 'insert', tabla, filas }
    }
    if (x.op === 'update') {
      const tabla = x.tabla as TableName
      if (!PERMITIDO[t].update.includes(tabla)) throw invalida(`Esta importación no puede cambiar «${String(x.tabla)}».`)
      if (typeof x.id !== 'string' || !ID_RE.test(x.id)) throw invalida('Falta el «id».')
      const cambios = x.cambios
      // Solo cambia la persona docente de una asignación o de su horario; nada más.
      if (!esObjeto(cambios) || Object.keys(cambios).join() !== 'teacherId' || typeof cambios.teacherId !== 'string') throw invalida('Solo se puede cambiar la persona docente asignada.')
      registros++
      return { op: 'update', tabla, id: x.id, cambios: { teacherId: cambios.teacherId } }
    }
    throw invalida('Operación no permitida en una importación.')
  })
  if (registros > MAX_REGISTROS) throw invalida(`Demasiados registros en una importación (máximo ${MAX_REGISTROS}).`)
  const principales = cambios.filter((x) => x.op === 'insert' && x.tabla === PRINCIPAL[t]).reduce((n, x) => n + (x.op === 'insert' ? x.filas.length : 0), 0)
  if (principales > LIMITE_FILAS) throw invalida(`Hasta ${LIMITE_FILAS.toLocaleString('es-MX')} ${NOMBRE[t]} por archivo. Divide la lista.`)
  return { tipo: t, cambios, filasArchivo: entero(c.filasArchivo), filasRechazadas: entero(c.filasRechazadas) }
}

const correo = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '')
const curp = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, '').toUpperCase() : '')
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/**
 * Referencias y duplicados contra la escuela de la sesión. Los mensajes no llevan nombres, CURP ni correos (se
 * cuentan): la vista previa ya los mostró fila por fila; esto solo detiene lo que cambió desde entonces o lo que no
 * pasó por la vista previa.
 */
function revisarContraEscuela(db: Database, p: PeticionImportacion): string[] {
  const problemas: string[] = []
  const lote = new Map<TableName, Record<string, unknown>[]>()
  for (const c of p.cambios) if (c.op === 'insert') lote.set(c.tabla, [...(lote.get(c.tabla) ?? []), ...(c.filas as Record<string, unknown>[])])
  const ids = (t: TableName) => new Set([...(db[t] as { id: string }[]).map((r) => r.id), ...(lote.get(t) ?? []).map((r) => r.id as string)])
  // 1. Ningún id nuevo choca con uno que ya existe (ni se repite dentro del envío).
  for (const [t, filas] of lote) {
    const existentes = new Set((db[t] as { id: string }[]).map((r) => r.id))
    const vistos = new Set<string>()
    let choques = 0
    for (const f of filas) {
      if (existentes.has(f.id as string) || vistos.has(f.id as string)) choques++
      vistos.add(f.id as string)
    }
    if (choques) problemas.push(`${plural(choques, 'registro ya existe', 'registros ya existen')} en la escuela.`)
  }
  // 2. Referencias: todo apunta a algo de ESTA escuela (o de este mismo envío). Un id de otra escuela no existe aquí.
  const grupos = ids('groups')
  const grados = ids('grades')
  const tutores = ids('guardians')
  const docentes = ids('teachers')
  const ciclos = new Set(db.cycles.map((c) => c.id))
  const materias = new Set(db.subjects.map((s) => s.id))
  const malas = (n: number, que: string) => n && problemas.push(`${plural(n, 'registro apunta', 'registros apuntan')} a ${que} que no existe en esta escuela.`)
  malas((lote.get('students') ?? []).filter((s) => !grupos.has(s.groupId as string)).length, 'un grupo')
  malas((lote.get('students') ?? []).filter((s) => !Array.isArray(s.guardianIds) || s.guardianIds.some((g) => !tutores.has(g as string))).length, 'una familia')
  malas((lote.get('groups') ?? []).filter((g) => !grados.has(g.gradeId as string)).length, 'un grado')
  malas((lote.get('groups') ?? []).filter((g) => g.cycleId && !ciclos.has(g.cycleId as string)).length, 'un ciclo')
  malas((lote.get('groups') ?? []).filter((g) => g.homeroomTeacherId && !docentes.has(g.homeroomTeacherId as string)).length, 'una persona docente')
  malas((lote.get('assignments') ?? []).filter((a) => !grupos.has(a.groupId as string) || !materias.has(a.subjectId as string) || !docentes.has(a.teacherId as string)).length, 'un grupo, materia o docente')
  const docentesNuevos = new Set((lote.get('teachers') ?? []).map((t) => t.id as string))
  for (const c of p.cambios) {
    if (c.op !== 'update') continue
    const existe = (db[c.tabla] as { id: string }[]).some((r) => r.id === c.id)
    if (!existe || !docentesNuevos.has((c.cambios as { teacherId: string }).teacherId)) malas(1, 'una asignación o docente')
  }
  // 3. Duplicados por CURP y por correo (contra la escuela y dentro del envío).
  const repetidos = (valores: string[], existentes: Set<string>) => {
    const vistos = new Set<string>()
    let n = 0
    for (const v of valores) {
      if (!v) continue
      if (existentes.has(v) || vistos.has(v)) n++
      vistos.add(v)
    }
    return n
  }
  const alumnos = lote.get('students') ?? []
  const curpsEscuela = new Set(db.students.map((s) => curp(s.curp)).filter((c) => CURP_RE.test(c)))
  const curpsNuevas = alumnos.map((s) => curp(s.curp)).filter((c) => c !== 'PENDIENTE')
  if (curpsNuevas.some((c) => c && !CURP_RE.test(c))) problemas.push('Hay CURP con formato no válido.')
  const dupCurp = repetidos(curpsNuevas, curpsEscuela)
  if (dupCurp) problemas.push(`${plural(dupCurp, 'CURP ya está registrada', 'CURP ya están registradas')} en la escuela o se repite${dupCurp === 1 ? '' : 'n'} en el archivo.`)
  const correos = (filas: Record<string, unknown>[]) => filas.map((f) => correo(f.email))
  const malFormados = [...alumnos, ...(lote.get('teachers') ?? []), ...(lote.get('guardians') ?? [])].filter((f) => correo(f.email) && !EMAIL_RE.test(correo(f.email))).length
  if (malFormados) problemas.push(`${plural(malFormados, 'correo no tiene', 'correos no tienen')} un formato válido.`)
  const dupCorreo =
    repetidos(correos(alumnos), new Set(db.students.map((s) => correo(s.email)).filter(Boolean))) +
    repetidos(correos(lote.get('teachers') ?? []), new Set(db.teachers.map((t) => correo(t.email)).filter(Boolean))) +
    repetidos(correos(lote.get('guardians') ?? []), new Set(db.guardians.map((g) => correo(g.email)).filter(Boolean)))
  if (dupCorreo) problemas.push(`${plural(dupCorreo, 'correo ya está registrado', 'correos ya están registrados')} en la escuela o se repite${dupCorreo === 1 ? '' : 'n'} en el archivo.`)
  // 4. Grupos: no se duplica uno que ya existe en el mismo grado, ciclo y letra.
  const clave = (g: Record<string, unknown>) => `${g.gradeId}|${g.cycleId}|${String(g.name).toUpperCase()}`
  const dupGrupo = repetidos((lote.get('groups') ?? []).map(clave), new Set((db.groups as unknown as Record<string, unknown>[]).map(clave)))
  if (dupGrupo) problemas.push(`${plural(dupGrupo, 'grupo ya existe', 'grupos ya existen')} en el ciclo actual.`)
  return problemas
}

/** Insert SIN «on conflict»: si el id ya existiera, Postgres falla y deshace TODO el envío. */
function insertarNuevas(escuela: string, tabla: TableName, filas: unknown[]): Consulta {
  return {
    text: `insert into ${tablaSql(tabla)} (school_id, id, data)
select $1, f->>'id', f from jsonb_array_elements($2::jsonb) with ordinality as e(f, n) order by n`,
    params: [escuela, JSON.stringify(filas)],
  }
}

/**
 * Candados dentro de la misma transacción: si entre la revisión y la escritura otra persona registró la misma CURP o
 * el mismo correo, edugrid_exigir cancela y Postgres deshace todo.
 */
function candado(escuela: string, tabla: TableName, sql: string, valores: string[], mensaje: string): Consulta[] {
  if (!valores.length) return []
  return [{ text: `select edugrid_exigir(case when exists (select 1 from ${tablaSql(tabla)} where school_id = $1 and ${sql} = any($2::text[])) then 0 else 1 end, $3)`, params: [escuela, valores, mensaje] }]
}

/** Escribe la importación y su renglón de bitácora en UNA transacción. */
export async function importarExcel(db: Ejecutor, s: SesionPublica, p: PeticionImportacion, ahora: Date, opciones: { fallarAntesDeBitacora?: boolean } = {}): Promise<ResultadoImportacion> {
  const escuela = s.escuela.id
  const actual = await leerTodo(db, escuela)
  const problemas = revisarContraEscuela(actual, p)
  if (problemas.length) throw new ErrorCuenta(409, `No se importó nada: ${problemas.join(' ')} Vuelve a cargar el archivo para ver la vista previa actualizada.`, { problemas })

  const nuevas = (t: TableName) => p.cambios.flatMap((c) => (c.op === 'insert' && c.tabla === t ? (c.filas as Record<string, unknown>[]) : []))
  const consultas: Consulta[] = [
    ...candado(escuela, 'students', `upper(data->>'curp')`, nuevas('students').map((a) => curp(a.curp)).filter((c) => CURP_RE.test(c)), 'Otra persona registró una de estas CURP mientras revisabas. No se importó nada.'),
    ...candado(escuela, 'students', `lower(data->>'email')`, nuevas('students').map((a) => correo(a.email)).filter(Boolean), 'Otra persona registró uno de estos correos mientras revisabas. No se importó nada.'),
    ...candado(escuela, 'teachers', `lower(data->>'email')`, nuevas('teachers').map((a) => correo(a.email)).filter(Boolean), 'Otra persona registró uno de estos correos mientras revisabas. No se importó nada.'),
    ...candado(escuela, 'guardians', `lower(data->>'email')`, nuevas('guardians').map((a) => correo(a.email)).filter(Boolean), 'Otra persona registró uno de estos correos mientras revisabas. No se importó nada.'),
  ]
  const conteo = new Map<TableName, number>()
  for (const c of p.cambios) {
    if (c.op === 'insert') {
      consultas.push(insertarNuevas(escuela, c.tabla, c.filas))
      conteo.set(c.tabla, (conteo.get(c.tabla) ?? 0) + c.filas.length)
    } else if (c.op === 'update') {
      consultas.push({
        text: `with u as (update ${tablaSql(c.tabla)} set data = data || $3::jsonb, actualizado = now() where school_id = $1 and id = $2 returning 1) select edugrid_exigir(count(*), $4) from u`,
        params: [escuela, c.id, JSON.stringify(c.cambios), 'Una asignación cambió mientras revisabas. No se importó nada.'],
      })
      if (c.tabla === 'assignments') conteo.set('assignments', (conteo.get('assignments') ?? 0) + 1)
    }
  }
  // Solo pruebas: una falla a mitad de la transacción, después de escribir los registros.
  if (opciones.fallarAntesDeBitacora) consultas.push({ text: `select edugrid_exigir(0, 'Falla simulada a mitad de la importación.')` })

  // Bitácora: quién, cuándo, qué tipo y cuántos. Sin nombres, CURP, correos ni teléfonos de nadie importado.
  const importadas = conteo.get(PRINCIPAL[p.tipo]) ?? 0
  const registros = [...conteo.values()].reduce((a, b) => a + b, 0)
  const extras = [...conteo.entries()].filter(([t]) => t !== PRINCIPAL[p.tipo] && EXTRA[t]).map(([t, n]) => plural(n, EXTRA[t]![0], EXTRA[t]![1]))
  const archivo = p.filasArchivo ? ` Archivo con ${plural(p.filasArchivo, 'fila', 'filas')}${p.filasRechazadas ? `, ${p.filasRechazadas} con errores (no se importaron)` : ''}.` : ''
  const rol = s.perfil ? ({ administrador: 'admin', docente: 'docente', familia: 'familia', alumno: 'alumno' } as const)[s.perfil.tipo] : 'admin'
  const fila: AuditEntry = {
    id: `lg-${randomBytes(6).toString('hex')}`,
    at: ahora.toISOString(),
    actorKey: `${rol}:${s.perfil?.referencia ?? s.usuario.id}`,
    actorName: s.perfil?.nombre || s.usuario.nombre,
    role: rol,
    action: 'Importación desde Excel',
    detail: `${NOMBRE[p.tipo][0]!.toUpperCase()}${NOMBRE[p.tipo].slice(1)}: ${plural(importadas, 'registro importado', 'registros importados')}${extras.length ? ` (${extras.join(', ')})` : ''}.${archivo}`,
    kind: 'cambio',
  }
  consultas.push(insertarFilas(escuela, 'audit', [fila]))
  try {
    await enEscuela(db, escuela, consultas)
  } catch (e) {
    const code = typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined
    // P0002: un candado (o la falla simulada) canceló; 23505: un id ya existía. En los dos casos Postgres ya deshizo todo.
    if (code === 'P0002') throw new ErrorCuenta(409, (e as Error).message)
    if (code === '23505') throw new ErrorCuenta(409, 'Algunos registros ya existían en la escuela. No se importó nada: vuelve a cargar el archivo.')
    throw e
  }
  return { importadas, registros, bitacora: fila.id }
}
