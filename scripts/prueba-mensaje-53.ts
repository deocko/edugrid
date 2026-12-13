/**
 * Mensaje 53 — interruptor «Campus virtual» de la demo pública. Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-53.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-53.mjs && node node_modules/.tmp/prueba-mensaje-53.mjs
 *   1. Campus apagado = la demo de hoy: sin pestaña Campus en los 4 perfiles, la ruta directa no está permitida
 *      (pantalla del candado) y los datos no traen nada del campus.
 *   2. Campus prendido = producto «ambos» de la sesión: pestaña Campus en los 4 perfiles y el aula con los cursos de
 *      muestra de la semilla (materiales, tarea y calificación); la calificación llega al control escolar (Mensaje 47).
 *   3. Nada se escribe: el interruptor es de la sesión; la escuela demo sigue con producto «base» en la base, /api/datos
 *      de la demo sigue sin campus (Mensaje 47) y sigue rechazando escribir el campus.
 *   4. Una escuela real «base» no cambia: sin Campus, sin interruptor (campusDemo nunca existe con cuenta).
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { enEscuela } from '../api/_lib/servicio'
import { barFor, hubFor, navFor } from '../src/layout/nav'
import { NOMBRE_PRODUCTO, RUTA_CAMPUS, rutaPermitida } from '../src/lib/productos'
import { cursosVisibles, estadoCampus, materialesDe, promedioCampus, rutaCurso, tareasDelCurso } from '../src/lib/campus'
import { datosDemo, demoSinCampus, muestraCampus, productoDemo, sinMuestra, type SemillaDemo } from '../src/lib/demoCampus'
import { panelEn, panelEs } from '../src/lib/idiomaPanel'
import type { Database, Role } from '../src/data/types'
import type { SesionPublica } from '../src/data/cuentaTipos'

const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M53 ${++pasos}. ${m}`)
log('Mensaje 53: interruptor «Campus virtual» de la demo')

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as SemillaDemo
const copia = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const ROLES: Role[] = ['admin', 'docente', 'familia', 'alumno']
const DEMO = { admin: 'adm1', docente: 't14', familia: 'tu0', alumno: 'al1' } as const

// ───────────── 0. La semilla trae el campus de muestra ─────────────
const m = muestraCampus(semilla)
assert.ok(m.courses.length >= 2 && m.courses.length <= 3, 'la semilla trae 2 o 3 cursos de muestra')
for (const c of m.courses) {
  assert.equal(c.teacherId, 't14', 'los cursos son de la maestra Carmen')
  assert.equal(c.groupId, 'gr-primaria-4A', 'los cursos son de 4° de primaria A (Regina Méndez Ortega)')
  assert.ok(semilla.assignments.some((a) => a.groupId === c.groupId && a.subjectId === c.subjectId && a.teacherId === c.teacherId), `${c.name}: materia y grupo que la maestra imparte`)
  assert.ok(materialesDe({ ...semilla, ...m } as Database, c.id).length >= 1, `${c.name}: con materiales`)
  assert.equal(tareasDelCurso({ ...semilla, ...m } as Database, c.id).length, 1, `${c.name}: una tarea`)
}
assert.ok(semilla.students.some((s) => s.id === 'al1' && s.firstName === 'Regina' && s.groupId === 'gr-primaria-4A'))
// Las tablas de la semilla siguen sin campus: el servidor no carga la muestra en la base de la demo.
assert.deepEqual([semilla.courses.length, semilla.courseMaterials.length, semilla.homeworkSubmissions.length], [0, 0, 0])
assert.ok(!semilla.homework.some((h) => h.courseId))
ok(`la semilla trae ${m.courses.length} cursos de muestra (4° A, maestra Carmen) con materiales y una tarea cada uno`)

// ───────────── 1. Campus apagado = la demo de hoy ─────────────
const apagado = datosDemo(copia(semilla), false, semilla)
assert.deepEqual([apagado.courses.length, apagado.courseMaterials.length], [0, 0])
assert.ok(!apagado.homework.some((h) => h.courseId), 'sin tareas de curso')
assert.equal(apagado.homeworkSubmissions.length, 0, 'sin entregas del campus (la demo de hoy no tiene entregas)')
assert.deepEqual(apagado.homework, semilla.homework, 'las tareas de gestión, intactas')
assert.ok(!('muestraCampus' in apagado), 'el bloque de muestra no se vuelve parte de los datos')
assert.equal(productoDemo(false), 'base')
for (const role of ROLES) {
  const sesion = { role, producto: productoDemo(false) }
  const menu = navFor(sesion).map((i) => i.to)
  assert.ok(!menu.includes(RUTA_CAMPUS), `${role}: sin pestaña Campus`)
  assert.deepEqual(menu, navFor({ role }).map((i) => i.to), `${role}: el menú de hoy, sin cambios`)
  assert.deepEqual(barFor(sesion).map((i) => i.to), barFor({ role }).map((i) => i.to), `${role}: la barra de hoy`)
  assert.deepEqual(hubFor(sesion).items.map((i) => i.to), hubFor({ role }).items.map((i) => i.to), `${role}: Configuración/Más de hoy`)
  assert.equal(cursosVisibles(apagado, { role, personId: DEMO[role] }).length, 0)
}
assert.equal(rutaPermitida(productoDemo(false), RUTA_CAMPUS), false, 'la ruta directa no se permite: pantalla del candado')
assert.equal(rutaPermitida(productoDemo(false), rutaCurso('cur-demo-espanol')), false)
ok('campus apagado: la demo de hoy (sin Campus en menú, barra ni Configuración/Más; la ruta directa con candado; sin cursos)')

// ───────────── 2. Campus prendido = «ambos» de la sesión, con aula de muestra ─────────────
const original = copia(semilla)
const prendido = datosDemo(original, true, semilla)
assert.deepEqual(original, copia(semilla), 'datosDemo no cambia los datos que recibe')
assert.equal(productoDemo(true), 'ambos')
for (const role of ROLES) {
  const sesion = { role, producto: productoDemo(true), campusDemo: true }
  const menu = navFor(sesion).map((i) => i.to)
  assert.ok(menu.includes(RUTA_CAMPUS), `${role}: con pestaña Campus`)
  assert.deepEqual(menu.filter((r) => r !== RUTA_CAMPUS), navFor({ role }).map((i) => i.to), `${role}: la demo de hoy + Campus`)
  // Sin el interruptor (demo con «ambos» pero sin campusDemo) sigue la regla del Mensaje 47: sin Campus.
  assert.ok(!navFor({ role, producto: 'ambos' }).some((i) => i.to === RUTA_CAMPUS), `${role}: sin el interruptor, sin Campus`)
  const cursos = cursosVisibles(prendido, { role, personId: DEMO[role] })
  assert.equal(cursos.length, m.courses.length, `${role}: ve los ${m.courses.length} cursos de muestra`)
}
assert.equal(rutaPermitida(productoDemo(true), RUTA_CAMPUS), true)
assert.equal(rutaPermitida(productoDemo(true), rutaCurso('cur-demo-espanol')), true)
const espanol = prendido.homework.find((h) => h.courseId === 'cur-demo-espanol')!
const ciencias = prendido.homework.find((h) => h.courseId === 'cur-demo-ciencias')!
const regina = estadoCampus(prendido, espanol, 'al1', '2026-11-24')
assert.equal(regina.estado, 'calificada')
assert.equal(regina.calificacion, 9.5)
assert.equal(estadoCampus(prendido, ciencias, 'al1', '2026-11-24').estado, 'pendiente', 'una tarea abierta, pendiente para Regina')
const p2 = prendido.periods.find((p) => p.id === 'p2')!
assert.deepEqual(promedioCampus(prendido, { studentId: 'al1', groupId: 'gr-primaria-4A', subjectId: espanol.subjectId, period: p2 }), { promedio: 9.5, tareas: 1 }, 'la calificación llega al borrador de Calificaciones (2º trimestre)')
assert.ok(prendido.homeworkSubmissions.every((e) => prendido.students.some((s) => s.id === e.studentId)))
// La muestra no se duplica aunque los datos ya traigan el campus (demo sin servidor: la semilla entera en el navegador).
assert.equal(datosDemo(prendido, true, semilla).courses.length, m.courses.length)
assert.equal(datosDemo(prendido, true, semilla).homework.length, prendido.homework.length)
// Y si alguien borró el grupo en la demo, sus cursos de muestra no aparecen huérfanos.
const sinGrupo = { ...copia(semilla), groups: semilla.groups.filter((g) => g.id !== 'gr-primaria-4A') }
assert.equal(datosDemo(sinGrupo, true, semilla).courses.length, 0)
assert.deepEqual(demoSinCampus(prendido), apagado, 'apagarlo devuelve exactamente la demo de hoy')
assert.deepEqual(apagado, sinMuestra(semilla), 'campus apagado = los datos de la demo de hoy, idénticos')
ok('campus prendido: Campus en los 4 perfiles, aula con cursos, materiales, tarea y calificación (9.5 de Regina en Español, al control escolar)')

// Textos del botón: nombres oficiales del derecho.
assert.equal(panelEs.campusDemo.etiqueta(true), 'Campus virtual: activado')
assert.equal(panelEs.campusDemo.etiqueta(false), 'Campus virtual: desactivado')
assert.ok(panelEs.campusDemo.explica.includes(`«${NOMBRE_PRODUCTO.base}»`) && panelEs.campusDemo.explica.includes(`«${NOMBRE_PRODUCTO.ambos}»`))
assert.deepEqual(Object.keys(panelEn.campusDemo), Object.keys(panelEs.campusDemo))
ok('el botón dice «Campus virtual: activado / desactivado» y explica «Gestión escolar» ↔ «Gestión escolar + campus virtual»')

// ───────────── 3–4. API: nada se escribe; la escuela real no cambia ─────────────
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => copia(semilla) as Database, variables: { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_SIMULAR_PRUEBA: 'si' }, ahora: () => new Date('2026-12-07T21:00:00Z') }
const BASE = 'https://edugrid.test/api'
const datos = async (token?: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}
const productoGuardado = async (escuela: string) => {
  const [f] = await enEscuela(ejecutor, escuela, [{ text: `select producto from "suscripcion_estado" where school_id = $1`, params: [escuela] }])
  return (f?.[0] as { producto?: string } | undefined)?.producto ?? null
}

const demo1 = await datos()
assert.equal(demo1.status, 200)
assert.deepEqual([demo1.body.courses.length, demo1.body.courseMaterials.length], [0, 0], 'la demo sigue sin recibir el campus del servidor (Mensaje 47)')
assert.ok(!demo1.body.homework.some((h) => h.courseId))
const antes = await productoGuardado('demo')
assert.ok(antes === null || antes === 'base', `la escuela demo: producto guardado «base» (o sin fila = base), hay ${antes}`)
// Lo que hace la app al prender y apagar el interruptor: solo transformar en el navegador lo que llegó.
const vista = datosDemo(demo1.body, true, semilla)
assert.equal(vista.courses.length, m.courses.length)
datosDemo(vista, false, semilla)
const demo2 = await datos()
assert.deepEqual(copia(demo2.body), copia(demo1.body), 'después de prender y apagar, la base de la demo es la misma')
assert.equal(await productoGuardado('demo'), antes, 'el producto guardado de la demo no cambió')
// Y el servidor sigue rechazando escribir el campus sin sesión (el aula de muestra es de consulta).
const escribir = await datos(undefined, { op: 'insert', tabla: 'courses', filas: [{ ...m.courses[0], id: 'cur-intento' }] })
assert.equal(escribir.status, 403)
ok('nada se escribe: /api/datos de la demo igual antes y después, producto guardado sigue en «base», escribir el campus sin sesión = 403')

const reg = await manejarCuenta(
  new Request(`${BASE}/cuenta/registro`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ producto: 'base', escuela: { nombre: 'Colegio Base M53 (prueba)', niveles: ['primaria'], correoContacto: 'contacto.m53@example.com' }, admin: { nombre: 'Dirección M53', correo: 'dir.m53@example.com', contrasena: 'Campus-2026' }, aceptaTerminos: true }),
  }),
  entorno,
)
assert.equal(reg.status, 201)
const s = (await reg.json()) as SesionPublica
// Mensaje 54: una escuela nueva con solo gestión tiene el campus en prueba de 30 días (se ve la pestaña Campus);
// su derecho contratado sigue en «base» y no hay interruptor de la demo.
assert.equal(s.escuela.producto, 'ambos')
assert.equal(s.escuela.campus?.estado, 'prueba')
assert.ok(!('campusDemo' in s) && !('campusDemo' in s.escuela), 'la sesión de una escuela real no trae el interruptor')
assert.ok(navFor({ role: 'admin', producto: s.escuela.producto, conCuenta: true }).some((i) => i.to === RUTA_CAMPUS), 'escuela real base en prueba del campus: con Campus')
assert.equal(rutaPermitida(s.escuela.producto, RUTA_CAMPUS), true)
assert.equal(await productoGuardado(s.escuela.id), 'base')
const real = await datos(s.token)
assert.equal(real.status, 200)
assert.equal((real.body.courses ?? []).length, 0)
assert.equal(await productoGuardado(s.escuela.id), 'base')
ok('escuela real «base»: sin interruptor, con el campus en prueba (Mensaje 54) y su producto guardado sigue en «base»')

log(`Mensaje 53: ${pasos} pasos en verde`)
await pg.close()
