// Mensaje 26 (carreras en el nivel Universidad + tarifas por nivel), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-26.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
// Todo con escuelas de prueba nuevas y correos @example.com. Nada se cobra.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m26'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const ISC = 'Ingeniería en Sistemas Computacionales'

const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1440, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page, correo, contrasena) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
}
const etiqueta = (db, groupId) => {
  const g = db.groups.find((x) => x.id === groupId)
  const grado = g && db.grades.find((x) => x.id === g.gradeId)
  const c = grado?.carreraId && db.carreras.find((x) => x.id === grado.carreraId)
  return g ? `${c ? `${c.nombre} · ` : ''}${grado?.name ?? ''} ${g.name}`.trim() : 'no inscrito'
}

// ── Escuela de prueba: primaria + universidad (arranca SIN carreras)
const ADMIN = { nombre: 'Dirección Carreras (prueba)', correo: `dir.carreras.${sufijo}@example.com`, contrasena: 'Carreras-2026-ok' }
let r = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Universidad Carreras ${sufijo} (prueba)`, niveles: ['primaria', 'universidad'], correoContacto: `contacto.car.${sufijo}@example.com` }, admin: ADMIN })
if (r.status !== 201) fail(`No se registró la escuela: ${JSON.stringify(r.body)}`)
const tok = r.body.token
let db = (await api('datos', undefined, tok)).body
if (!Array.isArray(db.carreras) || db.carreras.length !== 0) fail(`La escuela nueva debería arrancar sin carreras: ${JSON.stringify(db.carreras)}`)
step('Escuela nueva con primaria y universidad: arranca sin carreras (tabla «carreras» vacía)')

// ── 1. Estructura → Carreras: crear Derecho (DER, 10) e ISC (10)
const p = await nuevaPagina()
await entrar(p, ADMIN.correo, ADMIN.contrasena)
await p.waitForURL(/#\/admin$/)
await p.goto(`${BASE}#/admin/escuela`)
await p.getByRole('tab', { name: 'Carreras' }).click()
await p.getByText('Aún no hay carreras.', { exact: false }).waitFor()
const crearCarrera = async (nombre, clave, semestres) => {
  await p.getByLabel('Nombre', { exact: true }).fill(nombre)
  await p.getByLabel('Clave (opcional)').fill(clave)
  await p.getByLabel('Duración').selectOption(String(semestres))
  await p.getByRole('button', { name: 'Crear carrera' }).click()
  await p.getByText(`Carrera «${nombre}» creada con ${semestres} semestres`, { exact: false }).waitFor()
}
await crearCarrera('Derecho', 'DER', 10)
await crearCarrera(ISC, 'ISC', 10)
await crearCarrera('Arquitectura (prueba)', 'ARQ', 8)
db = (await api('datos', undefined, tok)).body
for (const [clave, n] of [['DER', 10], ['ISC', 10], ['ARQ', 8]]) {
  const c = db.carreras.find((x) => x.clave === clave)
  if (!c || !c.activa || c.duracionSemestres !== n) fail(`Carrera ${clave}: ${JSON.stringify(c)}`)
  const grados = db.grades.filter((g) => g.carreraId === c.id).sort((a, b) => a.order - b.order)
  if (grados.length !== n || grados.some((g, i) => g.level !== 'universidad' || g.name !== `${i + 1}° semestre`)) fail(`${clave}: grados ${JSON.stringify(grados)}`)
  for (const g of grados) if (db.groups.filter((x) => x.gradeId === g.id).map((x) => x.name).join() !== 'A') fail(`${clave} ${g.name} sin su grupo A`)
}
await p.locator('[data-carrera="DER"]').getByText('10 semestres', { exact: false }).waitFor()
await p.screenshot({ path: `${SALIDA}/01-carreras.png`, fullPage: true })
step('Estructura → Carreras: «Derecho» (DER, 10) e ISC (10) generan 10 semestres cada una con su grupo A; Arquitectura (8) genera 8')

// Desactivar una carrera sin alumnos: se oculta de la inscripción
await p.locator('[data-carrera="ARQ"]').getByRole('button', { name: 'Desactivar' }).click()
await p.locator('[data-carrera="ARQ"]').getByText('Desactivada').waitFor()
db = (await api('datos', undefined, tok)).body
if (db.carreras.find((x) => x.clave === 'ARQ').activa !== false) fail('ARQ no quedó desactivada')
step('Desactivar Arquitectura (sin alumnos) funciona')

// ── 2. Inscribir un universitario: carrera ISC → 3° semestre → grupo A
await p.goto(`${BASE}#/admin/alumnos?alta=1`)
const dlg = p.getByRole('dialog')
await dlg.getByLabel('Nombre(s)').first().fill('Iván')
await dlg.getByLabel('Apellidos').first().fill('Sistemas Prueba')
await dlg.getByLabel('Fecha de nacimiento').fill('2005-04-10')
await dlg.getByLabel('Grupo', { exact: true }).first().selectOption('__universidad')
const uni = dlg.locator('[data-inscribir-universidad]')
const carrerasOfrecidas = (await uni.getByLabel('Carrera').locator('option').allInnerTexts()).map((t) => t.trim())
if (carrerasOfrecidas.some((t) => t.includes('Arquitectura'))) fail(`La carrera desactivada aparece al inscribir: ${carrerasOfrecidas}`)
if (!carrerasOfrecidas.includes(`${ISC} (ISC)`) || !carrerasOfrecidas.includes('Derecho (DER)')) fail(`Carreras ofrecidas: ${carrerasOfrecidas}`)
const iscId = db.carreras.find((x) => x.clave === 'ISC').id
await uni.getByLabel('Carrera').selectOption(iscId)
await uni.getByLabel('Semestre').selectOption({ label: '3° semestre' })
await uni.getByLabel('Grupo').selectOption({ label: 'A' })
await dlg.getByLabel('Nombre(s)').nth(1).fill('Elena')
await dlg.getByLabel('Apellidos').nth(1).fill('Sistemas Tutora')
await dlg.getByLabel('Teléfono').fill('55 0000 2626')
await dlg.getByRole('checkbox').check()
await p.screenshot({ path: `${SALIDA}/02-inscribir-universidad.png`, fullPage: true })
await dlg.getByRole('button', { name: 'Inscribir alumna o alumno' }).click()
await p.getByText(`quedó con inscripción en ${ISC} · 3° semestre A`).waitFor()
db = (await api('datos', undefined, tok)).body
const ivan = db.students.find((s) => s.lastName === 'Sistemas Prueba')
if (etiqueta(db, ivan?.groupId) !== `${ISC} · 3° semestre A`) fail(`Iván quedó en ${etiqueta(db, ivan?.groupId)}`)
await p.goto(`${BASE}#/alumnos/${ivan.id}`)
await p.getByText(`${ISC} · 3° semestre`, { exact: false }).first().waitFor()
await p.screenshot({ path: `${SALIDA}/03-ficha-alumno-isc.png`, fullPage: true })
step(`Inscripción: ISC → 3° semestre → grupo A; la ficha muestra «${ISC} · 3° semestre»`)

// Con alumnos, ISC no se puede desactivar ni borrar
await p.goto(`${BASE}#/admin/escuela`)
await p.getByRole('tab', { name: 'Carreras' }).click()
await p.locator('[data-carrera="ISC"]').getByRole('button', { name: 'Desactivar' }).click()
await p.locator('[data-carrera="ISC"]').getByRole('alert').getByText('No se puede desactivar', { exact: false }).waitFor()
await p.locator('[data-carrera="ISC"]').getByRole('button', { name: `Borrar ${ISC}` }).click()
await p.locator('[data-carrera="ISC"]').getByRole('alert').getByText('No se puede borrar', { exact: false }).waitFor()
db = (await api('datos', undefined, tok)).body
if (db.carreras.find((x) => x.clave === 'ISC')?.activa !== true) fail('ISC con alumnos se desactivó')
await p.screenshot({ path: `${SALIDA}/04-isc-con-alumnos-no-se-desactiva.png`, fullPage: true })
// Borrar una carrera sin alumnos (ARQ) quita sus semestres y grupos
await p.locator('[data-carrera="ARQ"]').getByRole('button', { name: 'Borrar Arquitectura (prueba)' }).click()
await p.getByRole('dialog').getByRole('button', { name: 'Borrar carrera' }).click()
await p.locator('[data-carrera="ARQ"]').waitFor({ state: 'detached' })
db = (await api('datos', undefined, tok)).body
if (db.carreras.some((x) => x.clave === 'ARQ') || db.grades.some((g) => g.carreraId && !db.carreras.some((c) => c.id === g.carreraId))) fail('Borrar ARQ dejó restos')
step('Con alumnos, ISC no se deja desactivar ni borrar; Arquitectura (sin alumnos) se borra con sus semestres y grupos')

// ── 3. Importación con columna Carrera
const subirExcel = async (page, nombre, filas) => {
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja')
  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' })
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Importar Excel', { exact: true }).click()])
  await chooser.setFiles({ name: nombre, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
}
await p.goto(`${BASE}#/admin/alumnos`)
await p.getByText('Importar Excel', { exact: true }).click()
const [descarga] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Descargar plantilla' }).click()])
const trozos = []
for await (const c of await descarga.createReadStream()) trozos.push(c)
const plantilla = XLSX.read(Buffer.concat(trozos))
const encabezados = XLSX.utils.sheet_to_json(plantilla.Sheets[plantilla.SheetNames[0]], { header: 1 })[0]
if (!encabezados.includes('Carrera')) fail(`La plantilla no trae la columna Carrera: ${encabezados}`)
await p.keyboard.press('Escape')
const fila = (o) => encabezados.map((t) => o[String(t).replace(' *', '')] ?? '')
await subirExcel(p, 'alumnos-carreras.xlsx', [
  encabezados,
  fila({ 'Nombre(s)': 'Sara', Apellidos: 'Clave ISC Prueba', 'Fecha de nacimiento': '2006-02-11', Nivel: 'Universidad', Grado: 2, Grupo: 'A', Carrera: 'ISC' }),
  fila({ 'Nombre(s)': 'Tomás', Apellidos: 'Nombre Derecho Prueba', 'Fecha de nacimiento': '2005-08-21', Nivel: 'Licenciatura', Grado: 1, Grupo: 'A', Carrera: 'derecho' }),
  fila({ 'Nombre(s)': 'Olga', Apellidos: 'Carrera Falsa Prueba', 'Fecha de nacimiento': '2004-12-01', Nivel: 'Universidad', Grado: 2, Grupo: 'A', Carrera: 'Medicina' }),
  fila({ 'Nombre(s)': 'Pía', Apellidos: 'Primaria Tarifa Prueba', 'Fecha de nacimiento': '2017-06-06', Nivel: 'Primaria', Grado: 3, Grupo: 'A' }),
])
const imp = p.getByRole('dialog')
await imp.locator('[data-fila="4"][data-estado="error"]').getByText('La carrera «Medicina» no existe en la escuela', { exact: false }).waitFor()
for (const n of [2, 3, 5]) await imp.locator(`[data-fila="${n}"][data-estado="lista"]`).waitFor()
await p.screenshot({ path: `${SALIDA}/05-importar-con-carrera.png`, fullPage: true })
await imp.getByLabel(/consentimiento/).check()
await imp.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await imp.getByRole('button', { name: 'Importar 3 filas válidas' }).click()
await imp.getByRole('heading', { name: 'Importación terminada' }).waitFor()
await p.keyboard.press('Escape')
db = (await api('datos', undefined, tok)).body
const de = (apellidos) => etiqueta(db, db.students.find((s) => s.lastName === apellidos)?.groupId)
if (de('Clave ISC Prueba') !== `${ISC} · 2° semestre A`) fail(`Sara quedó en ${de('Clave ISC Prueba')}`)
if (de('Nombre Derecho Prueba') !== 'Derecho · 1° semestre A') fail(`Tomás quedó en ${de('Nombre Derecho Prueba')}`)
if (de('Primaria Tarifa Prueba') !== '3° de primaria A') fail(`Pía quedó en ${de('Primaria Tarifa Prueba')}`)
if (db.students.some((s) => s.lastName === 'Carrera Falsa Prueba')) fail('Se importó la fila con carrera inexistente')
step('Importación: «ISC» semestre 2 y «derecho» semestre 1 entran a su carrera; «Medicina» da error claro y no se importa')

// ── 4. Conceptos: colegiatura con tarifa distinta para universidad
await p.goto(`${BASE}#/pagos?vista=conceptos`)
await p.getByLabel('Nombre', { exact: true }).fill('Colegiatura mensual')
await p.getByLabel('Tipo').selectOption('colegiatura')
await p.getByLabel('Monto (igual para todos los niveles)').fill('5000')
await p.getByRole('button', { name: 'Agregar concepto' }).click()
await p.locator('[data-concepto-creado]').waitFor()
db = (await api('datos', undefined, tok)).body
const col = db.concepts.find((c) => c.name === 'Colegiatura mensual')
if (col.amounts.universidad !== 5000 || col.amounts.primaria !== 5000) fail(`Monto inicial: ${JSON.stringify(col.amounts)}`)
await p.locator(`[data-tarifa="${col.id}:universidad"]`).click()
const tf = p.locator('[data-tarifas-form]')
await tf.locator('[data-nivel="universidad"]').fill('7200')
await tf.getByRole('button', { name: 'Guardar tarifas' }).click()
await p.locator(`[data-tarifa="${col.id}:universidad"]`).getByText('7,200', { exact: false }).waitFor()
db = (await api('datos', undefined, tok)).body
const col2 = db.concepts.find((c) => c.id === col.id)
if (col2.amounts.universidad !== 7200 || col2.amounts.primaria !== 5000) fail(`Tarifas guardadas: ${JSON.stringify(col2.amounts)}`)
await p.screenshot({ path: `${SALIDA}/06-conceptos-tarifa-universidad.png`, fullPage: true })
step('Conceptos: la colegiatura de universidad cambia a $7,200 (primaria sigue en $5,000) y se guarda')

// Nuevo cargo sugiere la tarifa de universidad para Iván
await p.goto(`${BASE}#/pagos?vista=cargos&alumno=${ivan.id}`)
await p.getByLabel('Concepto').selectOption(col.id)
await p.getByText('Tarifa del nivel: $7,200', { exact: false }).waitFor()
step('«Nuevo cargo» sugiere $7,200 para el universitario')

// Colegiatura del mes con la tarifa de cada nivel
await p.getByRole('button', { name: 'Generar para todos' }).click()
await p.getByText('Se generó la colegiatura de', { exact: false }).waitFor()
db = (await api('datos', undefined, tok)).body
const cargoDe = (apellidos) => db.charges.find((c) => c.conceptId === col.id && c.studentId === db.students.find((s) => s.lastName === apellidos)?.id)?.amount
for (const a of ['Sistemas Prueba', 'Clave ISC Prueba', 'Nombre Derecho Prueba']) if (cargoDe(a) !== 7200) fail(`${a}: colegiatura ${cargoDe(a)}`)
if (cargoDe('Primaria Tarifa Prueba') !== 5000) fail(`Primaria: colegiatura ${cargoDe('Primaria Tarifa Prueba')}`)
await p.screenshot({ path: `${SALIDA}/07-colegiatura-del-mes.png`, fullPage: true })
step('«Generar para todos»: universitarios con $7,200 y primaria con $5,000')

// ── 5. Escuela demo: la carrera ISC de ejemplo con sus 10 semestres y tarifa de universidad = preparatoria
const d = await nuevaPagina({ width: 390, height: 844 })
await d.goto(`${BASE}#/demo`)
await d.getByRole('button', { name: 'Ingresar como administrador.' }).click()
await d.waitForURL(/#\/admin$/)
await d.goto(`${BASE}#/admin/escuela`)
await d.getByRole('tab', { name: 'Carreras' }).click()
await d.locator('[data-carrera="ISC"]').getByText(ISC).waitFor()
await d.locator('[data-carrera="ISC"]').getByText('10 semestres · 0 alumnos').waitFor()
await d.screenshot({ path: `${SALIDA}/08-demo-carrera-isc-movil.png`, fullPage: true })
step('La escuela demo muestra la carrera ISC de ejemplo con sus 10 semestres y sin alumnos')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log(`\nMensaje 26: todo correcto. Capturas en ${SALIDA}`)
