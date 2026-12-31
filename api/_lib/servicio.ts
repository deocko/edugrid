import type { Database, TableName } from '../../src/data/types'
import type { Consulta, Ejecutor } from './db.js'
import { prepararEsquema, ROL_APP } from './esquema.js'
import { NOMBRES_TABLAS, tablaSql } from './tablas.js'

/** Cambio de datos que la app pide guardar. Es el mismo contrato que `EdugridRepository`. */
export type Cambio =
  | { op: 'insert' | 'upsert'; tabla: TableName; filas: { id: string }[] }
  | { op: 'update'; tabla: TableName; id: string; cambios: Record<string, unknown>; quitar?: string[] }
  | { op: 'remove'; tabla: TableName; id: string }
  | { op: 'meta'; cambios: Record<string, unknown>; quitar?: string[] }

/** Un cambio, varios cambios juntos en una sola transacción (lote), o restablecer la demo. */
export type Operacion = Cambio | { op: 'lote'; operaciones: Cambio[] } | { op: 'reiniciar' }

export class NoEncontrado extends Error {}

const json = (v: unknown) => JSON.stringify(v)

/** Por cada conexión: ¿las consultas pueden correr con el rol edugrid_app (RLS efectivo)? */
const conRol = new WeakMap<Ejecutor, boolean>()

/**
 * Corre consultas de datos de UNA escuela: dentro de una transacción que fija
 * `edugrid.escuela` (lo que usan las políticas RLS) y, si se puede, cambia al rol
 * edugrid_app. Además, cada consulta filtra por school_id por su cuenta.
 */
export async function enEscuela(db: Ejecutor, escuela: string, consultas: Consulta[]): Promise<Record<string, unknown>[][]> {
  return enContexto(db, { 'edugrid.escuela': escuela }, consultas)
}

/**
 * Igual que enEscuela, pero con los ajustes que se pidan. Para iniciar sesión se fija
 * `edugrid.correo` (sin escuela): las políticas RLS solo dejan ver las cuentas con ese correo.
 */
export async function enContexto(db: Ejecutor, ajustes: Record<string, string>, consultas: Consulta[]): Promise<Record<string, unknown>[][]> {
  const previas: Consulta[] = Object.entries(ajustes).map(([k, v]) => ({ text: `select set_config($1, $2, true)`, params: [k, v] }))
  if (conRol.get(db)) previas.push({ text: `set local role ${ROL_APP}` })
  const r = await db.transaccion([...previas, ...consultas])
  return r.slice(previas.length)
}

const una = async (db: Ejecutor, escuela: string, c: Consulta) => (await enEscuela(db, escuela, [c]))[0] ?? []

/** Cómo queda protegido el aislamiento entre escuelas en esta base (para /api/salud). */
export const aislamiento = (db: Ejecutor): 'rls' | 'filtro' => (conRol.get(db) ? 'rls' : 'filtro')

/**
 * Todas las consultas reciben la escuela (`school_id`) como primer parámetro y
 * filtran por ella: así una escuela nunca lee ni cambia datos de otra.
 */
export function insertarFilas(escuela: string, tabla: TableName, filas: unknown[], soloAgrega = false): Consulta {
  return {
    text: `insert into ${tablaSql(tabla)} (school_id, id, data)
select $1, f->>'id', f from jsonb_array_elements($2::jsonb) with ordinality as e(f, n) order by n
on conflict (school_id, id) do ${soloAgrega ? 'nothing' : 'update set data = excluded.data, actualizado = now()'}`,
    params: [escuela, json(filas)],
  }
}

/** Borra los datos de esa escuela y vuelve a cargar la semilla DEMO, en una sola transacción. */
export async function cargarSemilla(db: Ejecutor, escuela: string, semilla: Database): Promise<void> {
  const consultas: Consulta[] = [
    // Al borrar la escuela se borran en cascada sus filas de todas las tablas (y de ninguna otra escuela).
    { text: 'delete from "escuelas" where school_id = $1', params: [escuela] },
    // La escuela demo conserva su subdominio «demo» (el mismo que su school_id).
    { text: 'insert into "escuelas" (school_id, data, subdominio) values ($1, $2::jsonb, $1)', params: [escuela, json(semilla.meta)] },
  ]
  for (const t of NOMBRES_TABLAS) {
    const filas = semilla[t] as unknown[]
    if (filas.length) consultas.push(insertarFilas(escuela, t, filas))
  }
  await enEscuela(db, escuela, consultas)
}

let esquemas = new WeakMap<Ejecutor, Promise<void>>()

/** Crea las tablas que falten (una vez por conexión) y averigua si se puede usar el rol edugrid_app. */
export function asegurarEsquema(db: Ejecutor): Promise<void> {
  let listo = esquemas.get(db)
  if (!listo) {
    listo = prepararEsquema(db)
      .then((r) => void conRol.set(db, r.puedeUsarRol))
      .catch((e: unknown) => {
        esquemas.delete(db)
        throw e
      })
    esquemas.set(db, listo)
  }
  return listo
}

const listas = new Map<string, Promise<void>>()

/**
 * La primera vez que se usa la API crea las tablas que falten y, si la escuela
 * no tiene datos, carga la semilla DEMO (salvo que EDUGRID_SEMILLA_DEMO=no).
 */
export function prepararBase(db: Ejecutor, escuela: string, semilla: () => Database, cargarDemo: boolean): Promise<void> {
  let listo = listas.get(escuela)
  if (!listo) {
    listo = (async () => {
      await asegurarEsquema(db)
      const existe = await una(db, escuela, {
        text: `select (data->'school'->>'demo') = 'true' as demo, coalesce((data->>'seedVersion')::int, 0) as version from "escuelas" where school_id = $1`,
        params: [escuela],
      })
      if (existe.length === 0 && cargarDemo) await cargarSemilla(db, escuela, semilla())
      // Mensaje 72: el Colegio Demo (solo lectura desde el Mensaje 62) se pone al día solo cuando la semilla trae una
      // versión nueva (p. ej. la universidad del Mensaje 71). Únicamente escuelas marcadas DEMO: una escuela real
      // (school.demo = false) nunca se toca, aunque su seedVersion sea menor.
      else if (cargarDemo && existe[0]?.demo === true && Number(existe[0].version) < semilla().meta.seedVersion) await cargarSemilla(db, escuela, semilla())
    })().catch((e: unknown) => {
      listas.delete(escuela)
      throw e
    })
    listas.set(escuela, listo)
  }
  return listo
}

/** Solo para pruebas: olvida que la base ya se preparó. */
export const olvidarPreparacion = () => {
  listas.clear()
  esquemas = new WeakMap()
}

/**
 * Clave en «escuelas».data con la aceptación de los términos de cada cuenta (Mensaje 23):
 * { [usuarioId]: { at, version, correo, origen } }. La escribe solo el servidor al registrar o al
 * aceptar una invitación; nunca viaja al navegador ni se puede cambiar con una operación «meta».
 */
export const CLAVE_ACEPTACIONES = 'aceptacionesTerminos'

/** Consulta que guarda la aceptación de los términos de una cuenta (sin tocar las demás). */
export function guardarAceptacion(escuela: string, usuarioId: string, aceptacion: AceptacionTerminos): Consulta {
  return {
    text: `update "escuelas" set data = data || jsonb_build_object('${CLAVE_ACEPTACIONES}', coalesce(data->'${CLAVE_ACEPTACIONES}', '{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb)) where school_id = $1`,
    params: [escuela, usuarioId, JSON.stringify(aceptacion)],
  }
}
export interface AceptacionTerminos { at: string; version: string; correo: string; origen: 'registro' | 'invitacion' }

/**
 * Archivo de ciclos cerrados (Mensaje 30, primera pieza). El «campo» es el ciclo activo de la
 * escuela (cycles.active). Con `soloCicloActivo`, las tablas que crecen con cada ciclo solo traen
 * lo del ciclo activo: asistencia y tareas desde su fecha de inicio; calificaciones y cierres de
 * los periodos de ese ciclo. Si la escuela no tiene ciclo activo, se trae todo (nunca se pierde nada).
 * Hoy lo pide solo `/api/datos?ciclo=activo`; la app sigue descargando todo hasta que las pantallas
 * de historial pidan lo archivado por separado (siguiente paso, documentado en el PR).
 */
// Si hubiera más de un ciclo marcado activo, cuentan todos (desde el que empezó primero).
const INICIO_ACTIVO = `(select min(c.data->>'startDate') from "cycles" c where c.school_id = $1 and c.data->>'active' = 'true')`
const POR_FECHA = (campo: string) => ` and ($2::boolean is not true or ${INICIO_ACTIVO} is null or data->>'${campo}' >= ${INICIO_ACTIVO})`
const POR_PERIODO = ` and ($2::boolean is not true or ${INICIO_ACTIVO} is null or data->>'periodId' in (select p.id from "periods" p join "cycles" c on c.school_id = p.school_id and c.id = p.data->>'cycleId' where p.school_id = $1 and c.data->>'active' = 'true'))`
export const FILTRO_CICLO: Partial<Record<TableName, string>> = {
  attendance: POR_FECHA('date'),
  homework: POR_FECHA('dueDate'),
  gradeRecords: POR_PERIODO,
  closures: POR_PERIODO,
}

/** Todos los datos en una sola consulta, en el orden en que se guardaron. */
export async function leerTodo(db: Ejecutor, escuela: string, opciones: { soloCicloActivo?: boolean } = {}): Promise<Database> {
  const partes = NOMBRES_TABLAS.map(
    (t) => `'${t}', (select coalesce(json_agg(data order by orden), '[]'::json) from ${tablaSql(t)} where school_id = $1${FILTRO_CICLO[t] ?? ''})`,
  )
  // json_build_object acepta hasta 100 argumentos: se arma por bloques y se unen.
  const bloques: string[] = []
  for (let i = 0; i < partes.length; i += 40) bloques.push(`jsonb_build_object(${partes.slice(i, i + 40).join(', ')})`)
  const filas = await una(db, escuela, {
    text: `select jsonb_build_object('meta', (select data - '${CLAVE_ACEPTACIONES}' from "escuelas" where school_id = $1)) || ${bloques.join(' || ')} as db`,
    params: [escuela, opciones.soloCicloActivo === true],
  })
  const db0 = filas[0]?.db
  const datos = (typeof db0 === 'string' ? JSON.parse(db0) : db0) as Database
  if (!datos.meta) throw new NoEncontrado('Esta escuela todavía no tiene datos. Usa «Restablecer datos demo» para cargar los datos de ejemplo.')
  return datos
}

/** Las consultas de un cambio. Si el registro no existe, `edugrid_exigir` cancela toda la transacción. */
/** Claves de «escuelas».data que solo escribe el servidor (aceptaciones de términos y estado de Conekta). */
export const CLAVES_DEL_SERVIDOR = [CLAVE_ACEPTACIONES, 'conekta']
function sinAceptaciones(cambios: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(cambios).filter(([k]) => !CLAVES_DEL_SERVIDOR.includes(k)))
}

function consultasDe(escuela: string, o: Cambio): Consulta[] {
  switch (o.op) {
    case 'insert':
    case 'upsert':
      return o.filas.length ? [insertarFilas(escuela, o.tabla, o.filas, o.tabla === 'audit')] : []
    case 'update':
      return [
        {
          text: `with u as (
  update ${tablaSql(o.tabla)} set data = (data - $4::text[]) || $3::jsonb, actualizado = now()
  where school_id = $1 and id = $2 returning 1
) select edugrid_exigir(count(*), $5) from u`,
          params: [escuela, o.id, json(o.cambios), o.quitar ?? [], `No se encontró el registro ${o.id}`],
        },
      ]
    case 'remove':
      return [{ text: `delete from ${tablaSql(o.tabla)} where school_id = $1 and id = $2`, params: [escuela, o.id] }]
    case 'meta':
      return [
        {
          text: `with u as (
  update "escuelas" set data = (data - $3::text[]) || $2::jsonb, actualizado = now() where school_id = $1 returning 1
) select edugrid_exigir(count(*), $4) from u`,
          params: [escuela, json(sinAceptaciones(o.cambios)), (o.quitar ?? []).filter((k) => !CLAVES_DEL_SERVIDOR.includes(k)), 'Esta escuela todavía no tiene datos.'],
        },
      ]
  }
}

export async function aplicar(db: Ejecutor, escuela: string, o: Operacion, semilla: () => Database): Promise<void> {
  if (o.op === 'reiniciar') return cargarSemilla(db, escuela, semilla())
  const cambios = o.op === 'lote' ? o.operaciones : [o]
  const consultas = cambios.flatMap((c) => consultasDe(escuela, c))
  if (consultas.length) await enEscuela(db, escuela, consultas)
}

/** Conteos rápidos para la página de salud. */
export async function contar(db: Ejecutor, escuela: string): Promise<Record<string, number>> {
  const sql = NOMBRES_TABLAS.map((t) => `select '${t}' as tabla, count(*)::int as n from ${tablaSql(t)} where school_id = $1`).join(' union all ')
  const filas = await una(db, escuela, { text: sql, params: [escuela] })
  return Object.fromEntries(filas.map((f) => [String(f.tabla), Number(f.n)]))
}

