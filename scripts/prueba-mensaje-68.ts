/**
 * Mensaje 68 — alta de escuelas e importación desde Excel, con Postgres en memoria (PGlite) y la API real llamada
 * directo. Corre dentro de `npm run prueba:api`, o sola:
 *   npx esbuild scripts/prueba-mensaje-68.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.tmp/prueba-mensaje-68.mjs && node node_modules/.tmp/prueba-mensaje-68.mjs
 *   1. Plantillas válidas: alumnado, docentes, familias y grupos con títulos exactos, ejemplos marcados y validaciones de
 *      formato de Excel (lista, número, largo, fecha, correo, teléfono); una plantilla sin llenar no importa nada.
 *   2. Errores por fila: obligatorios, fecha, CURP, teléfono, fórmulas y celdas enormes, cada uno con su motivo.
 *   3. Duplicados por CURP y por correo: dentro del archivo y contra la escuela.
 *   4. Archivo corrupto, vacío, de otro tipo, de más de 5 MB o de más de 2,000 filas: error claro, nada se lee.
 *   5. Escuela nueva: importa su alumnado completo desde la plantilla por /api/cuenta/importar, en una transacción, con
 *      bitácora sin datos personales.
 *   6. Todo o nada: duplicado contra la base, falla simulada a mitad y referencias inválidas → no se escribe nada.
 *   7. Aislamiento entre escuelas: la otra escuela no ve nada y no puede apuntar a grupos ajenos.
 *   8. Permisos y forma: sin confirmar, sin sesión, docente, tabla no permitida, fórmula en el nombre.
 *   9. Exportar: los textos que empiezan como fórmula salen neutralizados.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as XLSXmod from 'xlsx'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { importarExcel, leerImportacion } from '../api/_lib/importacion'
import { enEscuela } from '../api/_lib/servicio'
import { COLUMNAS, leerExcel, planear, plantillaBytes, revisar, type FilaRevisada, type TipoImportacion } from '../src/lib/importar'
import { libroExcel } from '../src/lib/exportar'
import type { AuditEntry, Database } from '../src/data/types'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'

const XLSX = ((XLSXmod as unknown as { default?: typeof XLSXmod }).default ?? XLSXmod) as typeof XLSXmod
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const variables: Record<string, string | undefined> = { EDUGRID_SIMULAR_PRUEBA: 'si' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date('2026-12-15T16:00:00Z') }
const BASE = 'https://edugrid.test/api'
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = () => undefined
let pasos = 0
const ok = (m: string) => log(`✓ M68 ${++pasos}. ${m}`)

type Resp<T> = { status: number; body: T & { error?: string } }
const cuenta = async <T = Record<string, unknown>,>(accion: string, cuerpo?: unknown, token?: string): Promise<Resp<T>> => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T & { error?: string } }
}
const datos = async (token: string): Promise<Database> => {
  const r = await manejarDatos(new Request(`${BASE}/datos`, { headers: { authorization: `Bearer ${token}` } }), entorno)
  assert.equal(r.status, 200)
  return (await r.json()) as Database
}
const bitacora = async (escuela: string): Promise<AuditEntry[]> =>
  (await enEscuela(ejecutor, escuela, [{ text: `select data from "audit" where school_id = $1`, params: [escuela] }]))[0]!.map((f) => (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as AuditEntry)
const contarTabla = async (escuela: string, tabla: string) =>
  Number((await enEscuela(ejecutor, escuela, [{ text: `select count(*)::int as n from "${tabla}" where school_id = $1`, params: [escuela] }]))[0]![0]!.n)

/** Un .xlsx como lo llenaría la escuela: títulos de la plantilla y filas de datos. */
const libro = (tipo: TipoImportacion, filas: Record<string, string>[], extra: unknown[][] = []): ArrayBuffer => {
  const cols = COLUMNAS[tipo]
  const hoja = XLSX.utils.aoa_to_sheet([cols.map((c) => (c.obligatoria ? `${c.titulo} *` : c.titulo)), ...filas.map((f) => cols.map((c) => f[c.clave] ?? '')), ...extra])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, hoja, 'Datos')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}
const errores = (filas: FilaRevisada[], numero: number) => filas.find((f) => f.numero === numero)?.errores.join(' ') ?? ''

log('Mensaje 68: alta de escuelas e importación desde Excel')

// ───────────── 1. Plantillas ─────────────
for (const tipo of ['alumnos', 'docentes', 'familias', 'grupos'] as TipoImportacion[]) {
  const bytes = await plantillaBytes(tipo)
  const wb = XLSX.read(bytes, { type: 'array' })
  assert.deepEqual(wb.SheetNames.length, 2, `${tipo}: hoja de datos + Instrucciones`)
  assert.equal(wb.SheetNames[1], 'Instrucciones')
  const filas = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]!]!, { header: 1 })
  assert.deepEqual(filas[0], COLUMNAS[tipo].map((c) => (c.obligatoria ? `${c.titulo} *` : c.titulo)), `${tipo}: títulos exactos`)
  assert.equal(filas.length, 3, `${tipo}: 2 filas de ejemplo`)
  // Validaciones de formato dentro del .xlsx (Excel las muestra al capturar).
  const zip = (XLSX as unknown as { CFB: { read: (d: Uint8Array, o: object) => { FullPaths: string[]; FileIndex: { content: Uint8Array }[] } } }).CFB.read(bytes, { type: 'array' })
  const i = zip.FullPaths.findIndex((p) => p.endsWith('/xl/worksheets/sheet1.xml'))
  const xml = new TextDecoder().decode(zip.FileIndex[i]!.content)
  const reglas = COLUMNAS[tipo].filter((c) => c.validacion).length
  assert.ok(reglas > 0)
  assert.match(xml, new RegExp(`<dataValidations count="${reglas}">`), `${tipo}: ${reglas} validaciones`)
  assert.ok(xml.indexOf('</sheetData>') < xml.indexOf('<dataValidations'), 'las validaciones van después de sheetData')
  // La plantilla tal cual: solo ejemplos, no se importa nada.
  const lectura = await leerExcel(tipo, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  assert.deepEqual(lectura.errores, [])
  const revisadas = revisar(semilla, tipo, lectura)
  assert.equal(revisadas.length, 2)
  assert.ok(revisadas.every((f) => f.ejemplo), `${tipo}: las filas EJEMPLO se omiten`)
  assert.equal(planear(semilla, tipo, revisadas, { demo: true }).cambios.length, 0)
}
ok('plantillas de alumnado, docentes, familias y grupos: títulos exactos, 2 ejemplos que se omiten, hoja de instrucciones y validaciones de Excel')

// ───────────── 2 y 3. Errores por fila y duplicados (contra la semilla del Colegio Demo) ─────────────
const curpDemo = semilla.students.find((s) => /^[A-Z]{4}\d{6}/.test(s.curp))!.curp
const correoDocenteDemo = semilla.teachers.find((t) => t.email)!.email
const base = { nivel: 'Primaria', grado: '2', grupo: 'A', fechaNacimiento: '2018-05-01' }
const filasAlumnos: Record<string, string>[] = [
  { ...base, nombre: 'Valeria', apellidos: 'Prueba Uno', curp: 'PRUV180501MDFRNL01', tutorNombre: 'Rosa', tutorApellidos: 'Prueba', tutorCorreo: 'rosa.prueba@example.com' }, // 2 bien
  { ...base, nombre: '', apellidos: 'Sin Nombre' }, // 3 falta nombre
  { ...base, nombre: 'Fecha', apellidos: 'Mala', fechaNacimiento: '31/02/2018' }, // 4 fecha
  { ...base, nombre: 'Curp', apellidos: 'Corta', curp: 'ABC' }, // 5 CURP corta
  { ...base, nombre: '=HYPERLINK("http://malo.example","clic")', apellidos: 'Formula' }, // 6 fórmula
  { ...base, nombre: 'Telefono', apellidos: 'Malo', tutorNombre: 'Ana', tutorApellidos: 'Prueba', tutorTelefono: '12345' }, // 7 teléfono
  { ...base, nombre: 'Larga', apellidos: 'x'.repeat(250) }, // 8 celda enorme
  { ...base, nombre: 'Repetida', apellidos: 'Curp', curp: 'PRUV180501MDFRNL01' }, // 9 CURP repetida en el archivo
  { ...base, nombre: 'Ya', apellidos: 'Existe', curp: curpDemo }, // 10 CURP ya en la escuela
  { ...base, nombre: 'Correo', apellidos: 'Uno', correo: 'mismo@example.com' }, // 11 bien
  { ...base, nombre: 'Correo', apellidos: 'Dos', correo: 'MISMO@example.com' }, // 12 correo repetido
  { ...base, nombre: 'Nivel', apellidos: 'Malo', nivel: 'Doctorado' }, // 13 nivel
  { ...base, nombre: 'Mas', apellidos: '+cmd|calc', telefono: '' }, // 14 fórmula con +
  { ...base, nombre: 'Tel', apellidos: 'Internacional', tutorNombre: 'Luz', tutorApellidos: 'Prueba', tutorTelefono: '+52 55 1234 5678' }, // 15 bien
]
const lecturaA = await leerExcel('alumnos', libro('alumnos', filasAlumnos))
const revA = revisar(semilla, 'alumnos', lecturaA)
assert.equal(errores(revA, 2), '')
assert.match(errores(revA, 3), /Falta «Nombre\(s\)»/)
assert.match(errores(revA, 4), /fecha de nacimiento no es válida/)
assert.match(errores(revA, 5), /18 caracteres/)
assert.match(errores(revA, 6), /empieza con «=»: no se aceptan fórmulas/)
assert.doesNotMatch(errores(revA, 6), /Falta «Nombre/, 'la fórmula no se cuenta además como «Falta»')
assert.equal(revA.find((f) => f.numero === 6)!.datos.nombre, '', 'la fórmula nunca llega a los datos')
assert.match(errores(revA, 7), /10 dígitos/)
assert.match(errores(revA, 8), /más de 200 caracteres/)
assert.match(errores(revA, 13), /nivel «Doctorado» no existe/)
assert.match(errores(revA, 14), /empieza con «\+»/)
assert.equal(errores(revA, 15), '', '+52 y espacios se aceptan en el teléfono')
ok('errores por fila con su motivo: obligatorio, fecha, CURP, fórmula (=, +), teléfono, celda enorme y nivel')

assert.match(errores(revA, 9), /CURP PRUV180501MDFRNL01 se repite \(ya está en la fila 2\)/)
assert.match(errores(revA, 10), /ya está registrada en esta escuela/)
assert.equal(errores(revA, 11), '')
assert.match(errores(revA, 12), /se repite \(ya está en la fila 11\)/, 'correo repetido sin importar mayúsculas')
const revD = revisar(semilla, 'docentes', await leerExcel('docentes', libro('docentes', [{ nombre: 'Doc', apellidos: 'Repetida', correo: correoDocenteDemo }])))
assert.match(errores(revD, 2), /ya está registrado en la escuela/)
ok('duplicados por CURP y por correo: dentro del archivo y contra la escuela')

// ───────────── 4. Archivos corruptos o fuera de límites ─────────────
const azar = new Uint8Array(4096).map((_, i) => (i * 37 + 11) % 256)
const zipRoto = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...azar.slice(0, 500)])
const casos: [string, ArrayBuffer, RegExp][] = [
  ['bytes al azar', azar.buffer, /no es un Excel/],
  ['zip roto', zipRoto.buffer, /parece dañado/],
  ['vacío', new ArrayBuffer(0), /vacío/],
  ['más de 5 MB', new ArrayBuffer(5 * 1024 * 1024 + 1), /más de 5 MB/],
]
for (const [que, buf, re] of casos) {
  const l = await leerExcel('alumnos', buf)
  assert.equal(l.filas.length, 0, que)
  assert.match(l.errores.join(' '), re, que)
}
// Extensión cambiada: un PDF renombrado a .xlsx no se lee.
const pdf = new File([new TextEncoder().encode('%PDF-1.4\n\u0000\u0001 no es excel')], 'lista.xlsx')
assert.match((await leerExcel('alumnos', pdf)).errores.join(' '), /no es un Excel/)
const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], 'lista.exe')
assert.match((await leerExcel('alumnos', exe)).errores.join(' '), /no es un Excel/)
// Más de 2,000 filas.
const muchas = Array.from({ length: 2001 }, (_, i) => ({ ...base, nombre: `N${i}`, apellidos: 'Prueba' }))
assert.match((await leerExcel('alumnos', libro('alumnos', muchas))).errores.join(' '), /más de 2,000 filas/)
// Sin columnas obligatorias.
const sinCols = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(sinCols, XLSX.utils.aoa_to_sheet([['Otra cosa'], ['x']]), 'X')
assert.match((await leerExcel('alumnos', XLSX.write(sinCols, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)).errores.join(' '), /Faltan columnas obligatorias/)
// CSV sí se acepta.
const csv = new File([`Nombre(s) *,Apellidos *,Fecha de nacimiento *,Nivel *,Grado *,Grupo *\nCsv,Prueba,2018-01-01,Primaria,1,A\n`], 'lista.csv')
assert.equal((await leerExcel('alumnos', csv)).filas.length, 1)
ok('archivo corrupto, vacío, renombrado, de más de 5 MB o de más de 2,000 filas: error claro y nada se lee; CSV sí')

// ───────────── 5. Escuela nueva importa su alumnado completo ─────────────
const registrar = async (nombre: string, correo: string) => {
  const r = await cuenta<SesionPublica>('registro', { producto: 'base', escuela: { nombre, niveles: ['primaria', 'secundaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Importa-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}
const A = await registrar('Escuela Importa A', 'dir.a@example.com')
const B = await registrar('Escuela Importa B', 'dir.b@example.com')

/** Lo mismo que hace la pantalla: leer, revisar contra la escuela, planear y mandar al servidor. */
const importarArchivo = async (s: SesionPublica, tipo: TipoImportacion, buf: ArrayBuffer) => {
  const db = await datos(s.token)
  const lectura = await leerExcel(tipo, buf)
  assert.deepEqual(lectura.errores, [])
  const rev = revisar(db, tipo, lectura)
  const plan = planear(db, tipo, rev, { demo: false })
  const reales = rev.filter((f) => !f.ejemplo)
  const r = await cuenta<{ importadas: number; registros: number; bitacora: string }>('importar', { tipo, cambios: plan.cambios, confirmado: true, filasArchivo: reales.length, filasRechazadas: reales.filter((f) => f.errores.length).length }, s.token)
  return { r, rev, plan }
}

// La escuela nueva ya trae el grupo A de cada grado; se importan los grupos B (con salón) y luego el alumnado completo desde la plantilla oficial con sus ejemplos.
const g = await importarArchivo(A, 'grupos', libro('grupos', [{ nivel: 'Primaria', grado: '1', grupo: 'B', salon: 'Salón 1' }, { nivel: 'Primaria', grado: '2', grupo: 'B' }, { nivel: 'Secundaria', grado: '3', grupo: 'B' }]))
assert.equal(g.r.status, 200, JSON.stringify(g.r.body))
assert.equal(g.r.body.importadas, 3)
const gruposRep = await importarArchivo(A, 'grupos', libro('grupos', [{ nivel: 'Primaria', grado: '1', grupo: 'A' }]))
assert.match(gruposRep.rev[0]!.errores.join(' '), /ya existe en el ciclo actual/, 'un grupo que ya existe no se duplica')

const plantillaAlumnos = XLSX.read(await plantillaBytes('alumnos'), { type: 'array' })
const hojaP = plantillaAlumnos.Sheets[plantillaAlumnos.SheetNames[0]!]!
const nombres = ['Ximena', 'Mateo', 'Regina', 'Santiago', 'Valentina', 'Leonardo', 'Camila', 'Emiliano', 'Renata', 'Sebastián']
const alumnado = nombres.map((n, i) => {
  const curp = `PRU${String.fromCharCode(65 + i)}1${String(i).padStart(1, '0')}0101${i % 2 ? 'H' : 'M'}DFRRN0${i}`
  return { nombre: n, apellidos: `Prueba ${i}`, fechaNacimiento: `201${i % 6 + 2}-0${(i % 9) + 1}-1${i % 9}`, nivel: i < 7 ? 'Primaria' : 'Secundaria', grado: i < 7 ? '1' : '3', grupo: i % 2 ? 'B' : 'A', curp, tutorNombre: `Tutora ${i}`, tutorApellidos: 'Prueba', tutorParentesco: 'Madre', tutorCorreo: `familia${Math.floor(i / 2)}@example.com`, tutorTelefono: `55000000${String(i).padStart(2, '0')}` }
})
const cols = COLUMNAS.alumnos
XLSX.utils.sheet_add_aoa(hojaP, alumnado.map((f) => cols.map((c) => (f as Record<string, string>)[c.clave] ?? '')), { origin: 'A4' })
const llena = XLSX.write(plantillaAlumnos, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
const imp = await importarArchivo(A, 'alumnos', llena)
assert.deepEqual(imp.rev.filter((f) => !f.ejemplo && f.errores.length).map((f) => f.errores), [], 'el alumnado de prueba es válido')
assert.equal(imp.r.status, 200, JSON.stringify(imp.r.body))
assert.equal(imp.r.body.importadas, 10)
const dbA = await datos(A.token)
assert.equal(dbA.students.length, 10)
assert.equal(dbA.guardians.length, 5, 'hermanas y hermanos con el mismo correo comparten familia')
assert.ok(dbA.students.every((s) => /^PRU/.test(s.curp)))
assert.ok(dbA.students.every((s) => dbA.groups.some((gr) => gr.id === s.groupId)), 'cada alumno quedó en un grupo de su escuela')
assert.equal(dbA.groups.find((gr) => gr.room === 'Salón 1')?.name, 'B')
ok('escuela nueva: grupos y alumnado completo desde la plantilla oficial (ejemplos omitidos), sin tocar la base a mano')

// Bitácora: quién, cuándo, cuántos; sin datos personales de nadie importado.
const regs = (await bitacora(A.escuela.id)).filter((e) => e.action === 'Importación desde Excel')
assert.equal(regs.length, 2)
const deAlumnos = regs.find((e) => e.detail.startsWith('Alumnado'))!
assert.equal(deAlumnos.at, '2026-12-15T16:00:00.000Z')
assert.equal(deAlumnos.actorName, `Dirección Escuela Importa A`)
assert.match(deAlumnos.detail, /^Alumnado: 10 registros importados \(5 familias nuevas\)\. Archivo con 10 filas\.$/)
const texto = JSON.stringify(regs)
for (const f of alumnado) for (const v of [f.nombre, f.curp, f.tutorCorreo, f.tutorTelefono, f.tutorNombre]) assert.ok(!texto.includes(v), `la bitácora no lleva «${v}»`)
ok('bitácora: quién importó, cuándo, qué y cuántos; ningún nombre, CURP, correo ni teléfono importado')

// ───────────── 6. Todo o nada ─────────────
const antes = { alumnos: await contarTabla(A.escuela.id, 'students'), tutores: await contarTabla(A.escuela.id, 'guardians'), bitacora: (await bitacora(A.escuela.id)).length }
const sinCambios = async (que: string, importaciones = 2) => {
  assert.equal(await contarTabla(A.escuela.id, 'students'), antes.alumnos, `${que}: alumnos sin cambios`)
  assert.equal(await contarTabla(A.escuela.id, 'guardians'), antes.tutores, `${que}: familias sin cambios`)
  assert.equal((await bitacora(A.escuela.id)).filter((e) => e.action === 'Importación desde Excel').length, importaciones, `${que}: sin renglón de importación`)
}
// a) Un registro con una CURP que ya está en la base (otra pestaña la registró después de la vista previa).
const grupoA = dbA.groups[0]!.id
const nuevoTutor = { id: 'tu-imp-x', firstName: 'Nueva', lastName: 'Familia', relation: 'Madre', email: 'nueva.familia@example.com', phone: '', rfc: 'XAXX010101000', taxName: 'PUBLICO EN GENERAL', taxZip: '', taxRegime: '616', consentAt: null }
const alumnoDe = (id: string, c: string, extra: Record<string, unknown> = {}) => ({ id, firstName: 'Lote', lastName: 'Prueba', birthDate: '2018-01-01', curp: c, groupId: grupoA, guardianIds: ['tu-imp-x'], enrollmentId: 'MAT-9', status: 'activo', createdAt: '2026-12-15T16:00:00Z', qrCode: `qr-${id}`, ...extra })
const pedir = (cambios: unknown[], token = A.token, extra: Record<string, unknown> = {}) => cuenta('importar', { tipo: 'alumnos', cambios, confirmado: true, filasArchivo: 2, filasRechazadas: 0, ...extra }, token)
const dup = await pedir([{ op: 'insert', tabla: 'guardians', filas: [nuevoTutor] }, { op: 'insert', tabla: 'students', filas: [alumnoDe('al-x1', 'PRUZ180101HDFRRN09'), alumnoDe('al-x2', alumnado[0]!.curp)] }])
assert.equal(dup.status, 409)
assert.match(dup.body.error!, /No se importó nada: 1 CURP ya está registrada/)
assert.ok(!dup.body.error!.includes(alumnado[0]!.curp), 'el mensaje no repite la CURP')
await sinCambios('CURP duplicada')
// b) Falla a mitad de la transacción (después de escribir familias y alumnos, antes de la bitácora).
const peticion = leerImportacion({ tipo: 'alumnos', confirmado: true, cambios: [{ op: 'insert', tabla: 'guardians', filas: [nuevoTutor] }, { op: 'insert', tabla: 'students', filas: [alumnoDe('al-x3', 'PRUZ180101HDFRRN08')] }] })
await assert.rejects(importarExcel(ejecutor, A, peticion, new Date(), { fallarAntesDeBitacora: true }), /Falla simulada/)
await sinCambios('falla a mitad')
// c) Un id que ya existe (se sobrescribiría otro alumno): se rechaza, no se pisa.
const pisar = await pedir([{ op: 'insert', tabla: 'students', filas: [alumnoDe(dbA.students[0]!.id, 'PENDIENTE', { guardianIds: [] })] }])
assert.equal(pisar.status, 409)
assert.match(pisar.body.error!, /ya existe/)
assert.equal((await datos(A.token)).students.find((s) => s.id === dbA.students[0]!.id)!.firstName, dbA.students[0]!.firstName, 'el alumno existente no se pisó')
await sinCambios('id existente')
ok('todo o nada: CURP duplicada, falla simulada a mitad e id existente → no queda ningún dato a medias ni renglón de bitácora')

// ───────────── 7. Aislamiento entre escuelas ─────────────
const dbB = await datos(B.token)
assert.equal(dbB.students.length, 0)
assert.equal(dbB.guardians.length, 0)
assert.ok(!JSON.stringify(dbB).includes('PRUA'), 'nada de la escuela A en la B')
// Un grupo que solo existe en la A (los grupos importados llevan id propio).
const soloDeA = dbA.groups.find((gr) => gr.room === 'Salón 1')!.id
const ajeno = await pedir([{ op: 'insert', tabla: 'students', filas: [alumnoDe('al-b1', 'PENDIENTE', { guardianIds: [], groupId: soloDeA })] }], B.token)
assert.equal(ajeno.status, 409)
assert.match(ajeno.body.error!, /apunta a un grupo que no existe en esta escuela/)
// La misma CURP en otra escuela SÍ se puede (cada escuela es independiente): la B importa a una alumna con CURP de A.
const mismaCurp = await importarArchivo(B, 'alumnos', libro('alumnos', [{ ...base, grado: '1', nombre: 'Otra', apellidos: 'Escuela', curp: alumnado[0]!.curp }]))
assert.equal(mismaCurp.r.status, 200, JSON.stringify(mismaCurp.r.body))
assert.equal((await datos(A.token)).students.length, 10, 'la A sigue con sus 10')
assert.equal((await datos(B.token)).students.length, 1)
assert.equal((await bitacora(B.escuela.id)).filter((e) => e.action === 'Importación desde Excel').length, 1)
ok('aislamiento: la escuela B no ve nada de la A, no puede apuntar a sus grupos y sus importaciones no tocan a la A')

// ───────────── 8. Permisos y forma ─────────────
assert.equal((await pedir([{ op: 'insert', tabla: 'guardians', filas: [nuevoTutor] }], A.token, { confirmado: false })).status, 400, 'sin confirmación')
assert.equal((await cuenta('importar', { tipo: 'alumnos', confirmado: true, cambios: [] })).status, 401, 'sin sesión (demo pública)')
assert.equal((await pedir([{ op: 'insert', tabla: 'charges', filas: [{ id: 'c-1' }] }])).status, 400, 'tabla fuera de la importación')
assert.equal((await pedir([{ op: 'remove', tabla: 'students', id: dbA.students[0]!.id }])).status, 400, 'una importación no borra')
assert.equal((await pedir([{ op: 'insert', tabla: 'guardians', filas: [{ ...nuevoTutor, firstName: '=1+1' }] }])).status, 400, 'fórmula en el nombre')
assert.equal((await pedir([{ op: 'insert', tabla: 'guardians', filas: [{ ...nuevoTutor, school_id: B.escuela.id }] }])).status, 400, 'la escuela no viaja en el registro')
// Una docente con cuenta no importa (403 y queda en la bitácora).
const doc = await importarArchivo(A, 'docentes', libro('docentes', [{ nombre: 'Doc', apellidos: 'Prueba', correo: 'doc.prueba@example.com' }]))
assert.equal(doc.r.status, 200, JSON.stringify(doc.r.body))
const tId = (await datos(A.token)).teachers.find((t) => t.email === 'doc.prueba@example.com')!.id
const inv = await cuenta<{ resultados: ResultadoInvitacion[] }>('invitar', { personas: [{ tipo: 'docente', referencia: tId, correo: 'doc.prueba@example.com', nombre: 'Doc Prueba' }] }, A.token)
const liga = inv.body.resultados?.[0]?.liga
assert.ok(liga, JSON.stringify(inv.body))
const docente = (await cuenta<SesionPublica>('aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Importa-2026', aceptaTerminos: true })).body
const neg = await pedir([{ op: 'insert', tabla: 'guardians', filas: [nuevoTutor] }], docente.token)
assert.equal(neg.status, 403)
assert.ok((await bitacora(A.escuela.id)).some((e) => e.kind === 'denegado' && /importar desde Excel/.test(e.detail)))
await sinCambios('docente', 3) // 3 = las 2 de antes + la de docentes que hizo la dirección
ok('permisos: sin confirmar 400, sin sesión 401, docente 403 con bitácora; solo inserta en sus tablas, no borra, sin fórmulas ni escuela en el registro')

// ───────────── 9. Exportar sin fórmulas ─────────────
const blob = await libroExcel({ archivo: 'prueba', hoja: 'Prueba', columnas: ['Nombre', 'Saldo', 'Teléfono'], filas: [['=HYPERLINK("http://malo")', '-$1,200.00', '+52 55 0000 0000'], ['@SUM(A1)', -5, '-cmd']] }, false)
const ex = XLSX.read(new Uint8Array(await blob.arrayBuffer()), { type: 'array' })
const exFilas = XLSX.utils.sheet_to_json<unknown[]>(ex.Sheets[ex.SheetNames[0]!]!, { header: 1 })
assert.deepEqual(exFilas[1], [`'=HYPERLINK("http://malo")`, '-$1,200.00', '+52 55 0000 0000'])
assert.deepEqual(exFilas[2], [`'@SUM(A1)`, -5, `'-cmd`])
assert.ok(!JSON.stringify(ex.Sheets[ex.SheetNames[0]!]).includes('"f"'), 'ninguna celda exportada es fórmula')
ok('exportar: textos que empiezan con =, @, + o - salen como texto (con apóstrofo); cantidades y números quedan igual')

await pg.close()
log(`\nMensaje 68: ${pasos} comprobaciones en verde.`)
