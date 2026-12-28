// Mensaje 72: plataforma y campus al siguiente nivel. Comprobaciones sin servidor HTTP (Postgres en memoria, PGlite).
// Uso: parte de `npm run prueba:api`.
//   1. La semilla DEMO trae de maternal a universidad, con la docente y estudiantes de universidad marcados DEMO.
//   2. El Colegio Demo del servidor guardado con una semilla anterior se restablece solo a la versión nueva
//      (docente y estudiante de universidad visibles); con la misma versión no se vuelve a cargar.
//   3. Una escuela real (school.demo = false) nunca se toca, aunque su seedVersion sea menor.
//   4. Con EDUGRID_SEMILLA_DEMO=no tampoco se restablece la demo.
//   5. Precios: el Piloto Fundador dice «primeras 5 escuelas» (español e inglés), igual que los términos, sin cambiar cifras.
//   6. Carga inicial: fuentes servidas desde el sitio (sin hoja externa que bloquee) y pantallas internas bajo demanda.
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { cargarSemilla, olvidarPreparacion, prepararBase } from '../api/_lib/servicio'
import seed from '../src/data/seed.json'
import { DESCUENTO_FUNDADOR, MESES_CONGELADO_FUNDADOR } from '../src/lib/planes'
import { preciosEn, preciosEs } from '../src/lib/idiomaPrecios'
import { DOCUMENTOS } from '../src/data/legal'
import type { Database } from '../src/data/types'

let n = 0
const paso = (m: string) => console.log(`✓ M72 ${++n}. ${m}`)
const leer = (ruta: string) => readFileSync(`${process.cwd()}/${ruta}`, 'utf8')
const semilla = () => structuredClone(seed) as unknown as Database
const VERSION = semilla().meta.seedVersion

// 1. Semilla DEMO con todos los niveles y universidad marcada DEMO.
{
  const s = semilla()
  assert.deepEqual([...new Set(s.grades.map((g) => g.level))], ['maternal', 'kinder', 'primaria', 'secundaria', 'preparatoria', 'universidad'])
  assert.equal(s.meta.school.demo, true)
  const t17 = s.teachers.find((t) => t.id === 't17')
  assert.ok(t17 && /@demo\.edugrid\.mx$/.test(t17.email), 'la docente de universidad usa un correo DEMO')
  const grupo = s.groups.find((g) => g.homeroomTeacherId === 't17')
  assert.ok(grupo, 'la docente de universidad es titular de un grupo')
  assert.equal(s.grades.find((g) => g.id === grupo.gradeId)?.level, 'universidad')
  const alumnos = s.students.filter((a) => a.groupId === grupo.id)
  assert.ok(alumnos.length >= 4, 'el grupo de universidad tiene estudiantes')
  for (const a of alumnos) assert.match(a.enrollmentId, /^DEMO-/, `${a.id}: matrícula marcada DEMO`)
  assert.ok(s.schedule.some((h) => h.groupId === grupo.id), 'el grupo de universidad tiene horario')
  paso(`semilla v${VERSION}: maternal a universidad; ${t17.firstName} ${t17.lastName} titular de universidad con ${alumnos.length} estudiantes, todo marcado DEMO`)
}

const db = ejecutorPglite(new PGlite())
const leerEscuela = async (escuela: string) => {
  const r = await db.transaccion([
    { text: `select coalesce((data->>'seedVersion')::int, 0) as version, data->'school'->>'name' as nombre from "escuelas" where school_id = $1`, params: [escuela] },
    { text: `select count(*)::int as n from "teachers" where school_id = $1 and id = 't17'`, params: [escuela] },
    { text: `select count(*)::int as n from "students" where school_id = $1 and id like 'al-uni-%'`, params: [escuela] },
  ])
  return { version: Number(r[0][0]?.version), nombre: String(r[0][0]?.nombre), docenteUni: Number(r[1][0].n), alumnosUni: Number(r[2][0].n) }
}

/** Una semilla «vieja», como la del Colegio Demo publicado antes del Mensaje 71: sin universidad. */
const semillaVieja = (): Database => {
  const s = semilla()
  s.meta.seedVersion = VERSION - 1
  s.teachers = s.teachers.filter((t) => t.id !== 't17')
  s.students = s.students.filter((a) => !a.id.startsWith('al-uni-'))
  return s
}

// 2. Demo guardada con la semilla anterior → se pone al día una vez.
{
  await prepararBase(db, 'demo', semilla, true) // crea el esquema y la demo
  await cargarSemilla(db, 'demo', semillaVieja())
  // Un cambio de la demo con la versión vieja (no debe sobrevivir a la actualización).
  await db.transaccion([{ text: `update "escuelas" set data = jsonb_set(data, '{school,name}', '"Demo vieja"') where school_id = 'demo'`, params: [] }])
  let e = await leerEscuela('demo')
  assert.deepEqual([e.version, e.docenteUni, e.alumnosUni], [VERSION - 1, 0, 0])
  olvidarPreparacion()
  await prepararBase(db, 'demo', semilla, true)
  e = await leerEscuela('demo')
  assert.deepEqual([e.version, e.docenteUni, e.alumnosUni, e.nombre], [VERSION, 1, 4, 'Colegio Demo EDUGRID'])
  // Misma versión: no se vuelve a cargar (un cambio hecho después queda).
  await db.transaccion([{ text: `update "escuelas" set data = jsonb_set(data, '{school,name}', '"Sin recargar"') where school_id = 'demo'`, params: [] }])
  olvidarPreparacion()
  await prepararBase(db, 'demo', semilla, true)
  assert.equal((await leerEscuela('demo')).nombre, 'Sin recargar')
  paso(`demo del servidor con semilla v${VERSION - 1} → restablecida a v${VERSION} con docente y 4 estudiantes de universidad; con la misma versión no se recarga`)
}

// 3. Escuela real con seedVersion menor: intacta.
{
  const real = semillaVieja()
  real.meta.seedVersion = 1
  real.meta.school = { ...real.meta.school, name: 'Escuela Real (prueba)', demo: false }
  await cargarSemilla(db, 'escuela-real', real)
  olvidarPreparacion()
  await prepararBase(db, 'escuela-real', semilla, true)
  const e = await leerEscuela('escuela-real')
  assert.deepEqual([e.version, e.nombre, e.docenteUni, e.alumnosUni], [1, 'Escuela Real (prueba)', 0, 0])
  paso('una escuela real (demo = false, seedVersion 1) no se toca')
}

// 4. Semilla demo apagada (EDUGRID_SEMILLA_DEMO=no): la demo vieja se queda como está.
{
  await cargarSemilla(db, 'demo', semillaVieja())
  olvidarPreparacion()
  await prepararBase(db, 'demo', semilla, false)
  assert.equal((await leerEscuela('demo')).version, VERSION - 1)
  paso('con la semilla demo apagada no se restablece nada')
}

// 5. Piloto Fundador: «primeras 5 escuelas», mismas cifras, igual que los términos.
{
  const pct = Math.round(DESCUENTO_FUNDADOR * 100)
  assert.equal(preciosEs.fundadorTexto(pct, MESES_CONGELADO_FUNDADOR), 'Para las primeras 5 escuelas: 50\u00a0% de descuento el primer año y su precio queda congelado 24 meses.')
  assert.equal(preciosEn.fundadorTexto(pct, MESES_CONGELADO_FUNDADOR), 'For the first 5 schools: 50% off the first year, and their price is frozen for 24 months.')
  const terminos = JSON.stringify(DOCUMENTOS)
  assert.ok(terminos.includes('las primeras 5 escuelas'), 'los términos hablan de las primeras 5 escuelas')
  paso('Piloto Fundador: «Para las primeras 5 escuelas: 50 % … 24 meses» (ES y EN), coherente con los términos')
}

// 6. Carga inicial.
{
  const html = leer('index.html')
  assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html), 'index.html ya no pide la hoja de Google Fonts')
  const fuentes = leer('src/fuentes.ts')
  for (const f of ['inter/400', 'inter/500', 'inter/600', 'sora/600', 'sora/700', 'sora/800']) assert.ok(fuentes.includes(`@fontsource/${f}.css`), `fuente ${f}`)
  assert.ok(leer('src/main.tsx').includes("import './fuentes'"))
  // Mensaje 96: las pantallas públicas también van aparte (src/pantallas.ts); main.tsx espera la de la dirección abierta
  // antes de montar, así el HTML ya escrito sigue a la vista. El peso de cada una lo cuida prueba-mensaje-96.mjs.
  const pantallas = leer('src/pantallas.ts')
  for (const p of ['AdminHome', 'TeacherHome', 'StudentHome', 'FamilyHome', 'InvoicesPage', 'PlataformaPage', 'Inicio', 'Precios', 'RegistroEscuela', 'DemoLogin', 'Login'])
    assert.match(pantallas, new RegExp(`const ${p} = perezosa\\(`), `${p} se carga bajo demanda`)
  assert.match(leer('src/main.tsx'), /precargarPantallaInicial\(\)/, 'la primera pantalla se pide antes de montar')
  assert.ok(leer('src/layout/AppShell.tsx').includes('<Suspense fallback={<LoadingState />}>'), 'el marco de la app se queda mientras llega la pantalla')
  paso('fuentes propias (sin hoja externa bloqueante) y cada pantalla bajo demanda, con la primera pedida antes de montar')
}

console.log(`\nMensaje 72: ${n} comprobaciones en verde.`)
