/**
 * Mensaje 30 — medición de /api/datos (tiempo y tamaño) con Postgres en memoria (PGlite).
 * Corre: npm run medir:datos   (opcional: MEDIR_ESCUELAS=50 para el total de escuelas en la base)
 *
 * Arma una base con la escuela demo (64 alumnos), una escuela de prueba de ~256 alumnos con DOS
 * ciclos (el cerrado 2025-2026 con su historial y el activo 2026-2027) y escuelas de relleno del
 * mismo tamaño, para que las tablas tengan las filas de muchas escuelas como en producción.
 * Mide la descarga completa y la de solo el ciclo activo, sin y con los índices de la migración 13.
 *
 * Los tiempos de PGlite (en proceso, sin red) NO son los de Neon: sirven para comparar antes y
 * después. En Neon, cada respuesta de /api/datos trae «Server-Timing» y /api/salud la última medición.
 */
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { MIGRACIONES } from '../api/_lib/esquema'
import { asegurarEsquema, cargarSemilla, leerTodo } from '../api/_lib/servicio'
import type { Database, TableName } from '../src/data/types'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const ESCUELAS = Math.max(3, Number(process.env.MEDIR_ESCUELAS ?? 20))

/** Copia profunda cambiando ids: cada id clonado lleva su sufijo, y las referencias también. */
function clonar(db: Database, sufijo: string, tablas: TableName[], ids: Set<string>): Partial<Database> {
  const mapa = (v: unknown): unknown => {
    if (typeof v === 'string') return ids.has(v) ? `${v}${sufijo}` : v
    if (Array.isArray(v)) return v.map(mapa)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'photo' || k === 'profilePhoto' ? x : mapa(x)]))
    return v
  }
  return Object.fromEntries(tablas.map((t) => [t, (db[t] as unknown[]).map(mapa)]))
}

const unAnoAntes = (v: unknown): unknown => {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return `${Number(v.slice(0, 4)) - 1}${v.slice(4)}`
  if (Array.isArray(v)) return v.map(unAnoAntes)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unAnoAntes(x)]))
  return v
}

/** ~256 alumnos (la demo ×4) y un ciclo cerrado con historial del mismo tamaño que el activo. */
function escuelaGrande(): Database {
  const porAlumno: TableName[] = ['students', 'guardians', 'attendance', 'gradeRecords', 'charges', 'payments', 'checkins', 'studentUpdates', 'notifications', 'cards']
  const ids = new Set(porAlumno.flatMap((t) => (semilla[t] as { id: string }[]).map((x) => x.id)))
  const db = structuredClone(semilla)
  for (let k = 1; k < 4; k++) {
    const c = clonar(semilla, `~${k}`, porAlumno, ids)
    for (const t of porAlumno) (db[t] as unknown[]).push(...(c[t] as unknown[]))
  }
  // Ciclo 2025-2026 (cerrado): periodos propios y el historial de un año antes.
  const periodosViejos = semilla.periods.map((p) => ({ ...(unAnoAntes(p) as typeof p), id: `${p.id}~2025`, cycleId: 'c2025' }))
  db.periods.push(...periodosViejos)
  const historia: TableName[] = ['attendance', 'gradeRecords', 'closures', 'homework', 'charges', 'payments']
  const actuales = Object.fromEntries(historia.map((t) => [t, structuredClone(db[t])])) as Partial<Database>
  for (const t of historia)
    (db[t] as unknown[]).push(
      ...(actuales[t] as { id: string; periodId?: string }[]).map((x) => ({ ...(unAnoAntes(x) as object), id: `${x.id}~2025`, ...(x.periodId ? { periodId: `${x.periodId}~2025` } : {}) })),
    )
  return db
}

const pg = new PGlite()
const db = ejecutorPglite(pg)
await asegurarEsquema(db)
const grande = escuelaGrande()
const t0 = Date.now()
await cargarSemilla(db, 'demo', semilla)
for (let i = 0; i < ESCUELAS - 1; i++) await cargarSemilla(db, i === 0 ? 'prueba-250' : `relleno-${String(i).padStart(2, '0')}`, grande)
await pg.exec('analyze')
console.log(`Base con ${ESCUELAS} escuelas cargada en ${((Date.now() - t0) / 1000).toFixed(1)} s · alumnos por escuela grande: ${grande.students.length}`)
const filas = await pg.query<{ n: number }>('select count(*)::int as n from "attendance"')
console.log(`Filas de asistencia en la base: ${filas.rows[0]?.n}`)

const indices = MIGRACIONES.find((m) => m.version === 13)!
const nombres = indices.sql.map((q) => /index if not exists "?([\w]+)"?/.exec(q)?.[1]).filter(Boolean) as string[]

async function medir(escuela: string, soloCicloActivo: boolean): Promise<{ ms: number; kb: number }> {
  const tiempos: number[] = []
  let bytes = 0
  for (let i = 0; i < 7; i++) {
    const t = performance.now()
    const d = await leerTodo(db, escuela, { soloCicloActivo })
    bytes = Buffer.byteLength(JSON.stringify(d))
    tiempos.push(performance.now() - t)
  }
  tiempos.sort((a, b) => a - b)
  return { ms: Math.round(tiempos[3]!), kb: Math.round(bytes / 1024) }
}

const resultados: string[] = []
for (const fase of ['sin índices (antes)', 'con índices (migración 13)'] as const) {
  if (fase.startsWith('sin')) for (const n of nombres) await pg.exec(`drop index if exists "${n}"`)
  else for (const q of indices.sql) await pg.exec(q)
  await pg.exec('analyze')
  for (const escuela of ['demo', 'prueba-250'])
    for (const ciclo of [false, true]) {
      const m = await medir(escuela, ciclo)
      resultados.push(`| ${fase} | ${escuela === 'demo' ? 'Colegio Demo (64 alumnos, 1 ciclo)' : 'Prueba (256 alumnos, 2 ciclos)'} | ${ciclo ? 'solo ciclo activo' : 'completa'} | ${m.ms} ms | ${m.kb} KB |`)
    }
}
console.log('\n| Fase | Escuela | Descarga | Tiempo (mediana de 7) | Tamaño JSON |\n| --- | --- | --- | --- | --- |')
for (const r of resultados) console.log(r)
const plan = await pg.query<{ 'QUERY PLAN': string }>(`explain select json_agg(data order by orden) from "attendance" where school_id = 'prueba-250'`)
console.log(`\nPlan de asistencia con índices: ${plan.rows.map((r) => r['QUERY PLAN'].trim()).join(' / ')}`)
await pg.close()
