// Mensaje 21 (nivel Universidad en el catálogo), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-21.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
// Todo con escuelas de prueba nuevas y correos @example.com. Nada se cobra: Conekta está en modo demo.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m21'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const SEMESTRES = Array.from({ length: 10 }, (_, i) => `${i + 1}° semestre`)
const MATERIAS_UNI = [['Matemáticas', 'azul'], ['Lectura y Redacción', 'rojo'], ['Inglés', 'morado'], ['Ética Profesional', 'verde'], ['Metodología de la Investigación', 'indigo']]

const hoyMx = (d = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(Date.now() + d * 86_400_000))
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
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
const nivelDeGrupo = (db, g) => db.grades.find((x) => x.id === g.gradeId)?.level
const etiquetaGrupo = (db, g) => `${db.grades.find((x) => x.id === g.gradeId)?.name ?? ''} ${g.name}`.trim()

/** Wizard completo en el navegador con los niveles dados (etiquetas como aparecen en el paso 1). */
const registrarEnWizard = async (page, nombre, niveles, admin) => {
  await page.goto(`${BASE}#/registro-escuela`)
  await page.getByLabel('Nombre de la escuela').fill(nombre)
  await page.locator('[data-subdominio-libre]').waitFor()
  for (const n of niveles) await page.getByLabel(n, { exact: true }).check()
  await page.getByLabel('Correo de contacto de la escuela').fill(`contacto.${sufijo}@example.com`)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByText('Paso 2 de 4 · Administrador').waitFor()
  await page.getByLabel('Tu nombre').fill(admin.nombre)
  await page.getByLabel('Tu correo').fill(admin.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(admin.contrasena)
  await page.getByLabel('Confirma la contraseña').fill(admin.contrasena)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('button', { name: 'Lo hago después' }).click()
  await page.getByText('Paso 4 de 4 · Resumen').waitFor()
  await page.getByText(niveles.join(', '), { exact: true }).waitFor()
  await page.getByRole('checkbox', { name: /He leído y acepto/ }).check()
  await page.getByRole('button', { name: 'Crear mi escuela' }).click()
  await page.locator('[data-escuela-creada]').waitFor()
}
const tokenDe = async (admin) => {
  const r = await api('cuenta/iniciar', { correo: admin.correo, contrasena: admin.contrasena })
  if (r.status !== 200 || !r.body.sesion?.token) fail(`No se pudo entrar como ${admin.correo}: ${JSON.stringify(r.body)}`)
  return r.body.sesion.token
}

// ── 1. Paso 1 del registro: «Universidad» aparece al final, después de Preparatoria
const w = await nuevaPagina({ width: 390, height: 844 })
await w.goto(`${BASE}#/registro-escuela`)
const opciones = (await w.locator('fieldset', { has: w.getByText('Niveles que atiende') }).locator('label').allInnerTexts()).map((t) => t.trim())
if (JSON.stringify(opciones) !== JSON.stringify(['Maternal', 'Kinder', 'Primaria', 'Secundaria', 'Preparatoria', 'Universidad'])) fail(`Niveles del paso 1: ${opciones}`)
await w.screenshot({ path: `${SALIDA}/01-paso1-universidad-movil.png`, fullPage: true })
await w.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' }).click()
await w.getByLabel('University', { exact: true }).waitFor()
await w.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' }).click()
await w.getByLabel('Universidad', { exact: true }).waitFor()
step('Paso 1 del registro: Maternal, Kinder, Primaria, Secundaria, Preparatoria y Universidad (al final); en inglés dice «University»')

// ── 2. Escuela solo de universidad: 10 semestres con su grupo A y las 5 materias semilla
const ADMIN_U = { nombre: 'Rectoría (prueba)', correo: `rectoria.${sufijo}@example.com`, contrasena: 'Universidad-2026-ok' }
await registrarEnWizard(w, `Universidad Mensaje 21 ${sufijo} (prueba)`, ['Universidad'], ADMIN_U)
const tokU = await tokenDe(ADMIN_U)
const dbU = (await api('datos', undefined, tokU)).body
const gradosU = dbU.grades.slice().sort((a, b) => a.order - b.order)
if (gradosU.some((g) => g.level !== 'universidad')) fail(`Grados de otro nivel: ${JSON.stringify(gradosU)}`)
if (JSON.stringify(gradosU.map((g) => g.name)) !== JSON.stringify(SEMESTRES)) fail(`Grados: ${gradosU.map((g) => g.name)}`)
for (const g of gradosU) if (dbU.groups.filter((x) => x.gradeId === g.id).map((x) => x.name).join() !== 'A') fail(`${g.name} no tiene exactamente un grupo A`)
const materiasU = dbU.subjects.map((s) => [s.name, s.color])
if (JSON.stringify(materiasU) !== JSON.stringify(MATERIAS_UNI) || dbU.subjects.some((s) => s.level !== 'universidad')) fail(`Materias: ${JSON.stringify(dbU.subjects)}`)
if (dbU.periods.length !== 3) fail(`El ciclo debería seguir con 3 trimestres: ${dbU.periods.length}`)
const pU = await nuevaPagina()
await entrar(pU, ADMIN_U.correo, ADMIN_U.contrasena)
await pU.waitForURL(/#\/admin$/)
await pU.getByText('10 grupos en Universidad').waitFor()
await pU.goto(`${BASE}#/admin/escuela`)
await pU.getByRole('heading', { name: 'Universidad', exact: true }).first().waitFor()
for (const n of ['Maternal', 'Kinder', 'Primaria', 'Secundaria', 'Preparatoria']) if (await pU.getByRole('heading', { name: n, exact: true }).count()) fail(`Ciclos y grupos muestra ${n} en una escuela solo de universidad`)
await pU.getByText('10° semestre A').first().waitFor()
await pU.screenshot({ path: `${SALIDA}/02-ciclos-grupos-universidad.png`, fullPage: true })
step('Escuela solo de universidad: 1° a 10° semestre, cada uno con su grupo A, 5 materias semilla con sus colores y el ciclo con 3 trimestres; el tablero dice «10 grupos en Universidad»')

// ── 3. Preparatoria + universidad: ambos niveles y sus grados sin mezclarse
const ADMIN_PU = { nombre: 'Dirección Prepa y Uni (prueba)', correo: `dir.prepauni.${sufijo}@example.com`, contrasena: 'PrepaUni-2026-ok' }
let r = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Instituto Prepa y Uni ${sufijo} (prueba)`, niveles: ['universidad', 'preparatoria'], correoContacto: `contacto.pu.${sufijo}@example.com` }, admin: ADMIN_PU })
if (r.status !== 201) fail(`No se registró la escuela prepa + uni: ${JSON.stringify(r.body)}`)
const tokPU = r.body.token
let dbPU = (await api('datos', undefined, tokPU)).body
const nombresDe = (db, nivel) => db.grades.filter((g) => g.level === nivel).sort((a, b) => a.order - b.order).map((g) => g.name)
if (JSON.stringify(nombresDe(dbPU, 'preparatoria')) !== JSON.stringify(['1° de preparatoria', '2° de preparatoria', '3° de preparatoria'])) fail(`Grados de prepa: ${nombresDe(dbPU, 'preparatoria')}`)
if (JSON.stringify(nombresDe(dbPU, 'universidad')) !== JSON.stringify(SEMESTRES)) fail(`Grados de universidad: ${nombresDe(dbPU, 'universidad')}`)
if (dbPU.groups.length !== 13) fail(`Se esperaban 13 grupos, hay ${dbPU.groups.length}`)
if (dbPU.subjects.filter((s) => s.level === 'preparatoria').length !== 5 || dbPU.subjects.filter((s) => s.level === 'universidad').length !== 5) fail('Materias de prepa o universidad incompletas')
const pPU = await nuevaPagina()
await entrar(pPU, ADMIN_PU.correo, ADMIN_PU.contrasena)
await pPU.waitForURL(/#\/admin$/)
await pPU.goto(`${BASE}#/admin/escuela`)
await pPU.getByRole('heading', { name: 'Universidad', exact: true }).first().waitFor()
const titulos = (await pPU.getByRole('heading', { level: 2 }).allInnerTexts()).map((t) => t.trim()).filter((t) => ['Preparatoria', 'Universidad'].includes(t))
if (titulos.slice(0, 2).join() !== 'Preparatoria,Universidad') fail(`Ciclos y grupos: secciones ${titulos}`)
const seccion = (n) => pPU.locator('section', { has: pPU.getByRole('heading', { name: n, exact: true }) }).first()
if (await seccion('Preparatoria').getByText('semestre', { exact: false }).count()) fail('Un semestre quedó en la sección de Preparatoria')
if (await seccion('Universidad').getByText('de preparatoria', { exact: false }).count()) fail('Un grado de prepa quedó en la sección de Universidad')
await pPU.screenshot({ path: `${SALIDA}/03-prepa-y-universidad.png`, fullPage: true })
await pPU.goto(`${BASE}#/admin/alumnos`)
const filtro = (await pPU.getByLabel('Nivel', { exact: true }).locator('option').allInnerTexts()).map((t) => t.trim())
if (JSON.stringify(filtro) !== JSON.stringify(['Todos los niveles', 'Preparatoria', 'Universidad'])) fail(`Filtro de nivel en Alumnos: ${filtro}`)
step('Preparatoria + universidad: 3 grados de prepa y 10 semestres (13 grupos A), cada nivel en su sección; el filtro de Alumnos ofrece Preparatoria y Universidad')

// ── 4. Importación desde Excel: «Universidad» y «Licenciatura» grado 3 van a 3° semestre A; grado 11 da error claro
const subirExcel = async (page, nombre, filas) => {
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja')
  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' })
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Importar Excel', { exact: true }).click()])
  await chooser.setFiles({ name: nombre, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
}
const [descarga] = await Promise.all([pPU.waitForEvent('download'), pPU.getByRole('button', { name: 'Descargar plantilla' }).click()])
const trozos = []
for await (const c of await descarga.createReadStream()) trozos.push(c)
const plantilla = XLSX.read(Buffer.concat(trozos))
const encabezados = XLSX.utils.sheet_to_json(plantilla.Sheets[plantilla.SheetNames[0]], { header: 1 })[0]
const textoPlantilla = plantilla.SheetNames.map((n) => XLSX.utils.sheet_to_csv(plantilla.Sheets[n])).join('\n')
if (!textoPlantilla.includes('Universidad') || !textoPlantilla.includes('Licenciatura') || !textoPlantilla.includes('1 a 10 en universidad (semestres)')) fail('La plantilla no explica Universidad, Licenciatura y los semestres')
const fila = (o) => encabezados.map((t) => o[String(t).replace(' *', '')] ?? '')
const ALU_U = `ana.uni.${sufijo}@example.com`
await subirExcel(pPU, 'alumnos-universidad.xlsx', [
  encabezados,
  fila({ 'Nombre(s)': 'Ana', Apellidos: 'Universidad Prueba', 'Fecha de nacimiento': '2004-03-14', Nivel: 'Universidad', Grado: 3, Grupo: 'A', 'Correo del alumno': ALU_U }),
  fila({ 'Nombre(s)': 'Luis', Apellidos: 'Licenciatura Prueba', 'Fecha de nacimiento': '2003-07-02', Nivel: 'Licenciatura', Grado: 3, Grupo: 'A' }),
  fila({ 'Nombre(s)': 'Pedro', Apellidos: 'Semestre Once Prueba', 'Fecha de nacimiento': '2002-01-20', Nivel: 'Universidad', Grado: 11, Grupo: 'A' }),
  fila({ 'Nombre(s)': 'Carla', Apellidos: 'Prepa Prueba', 'Fecha de nacimiento': '2009-05-05', Nivel: 'Bachillerato', Grado: 3, Grupo: 'A' }),
])
const dlg = pPU.getByRole('dialog')
await dlg.locator('[data-fila="4"][data-estado="error"]').getByText('El grado «11» no existe en universidad (de 1 a 10).', { exact: false }).waitFor()
for (const n of [2, 3, 5]) await dlg.locator(`[data-fila="${n}"][data-estado="lista"]`).waitFor()
await pPU.screenshot({ path: `${SALIDA}/04-vista-previa-importacion.png`, fullPage: true })
await dlg.getByLabel(/consentimiento/).check()
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 3 filas válidas' }).click()
await dlg.getByRole('heading', { name: 'Importación terminada' }).waitFor()
await pPU.keyboard.press('Escape')
dbPU = (await api('datos', undefined, tokPU)).body
const grupoDeAlumno = (apellidos) => {
  const s = dbPU.students.find((x) => x.lastName === apellidos)
  const g = s && dbPU.groups.find((x) => x.id === s.groupId)
  return g ? etiquetaGrupo(dbPU, g) : 'no importado'
}
if (grupoDeAlumno('Universidad Prueba') !== '3° semestre A') fail(`Ana quedó en ${grupoDeAlumno('Universidad Prueba')}`)
if (grupoDeAlumno('Licenciatura Prueba') !== '3° semestre A') fail(`Luis quedó en ${grupoDeAlumno('Licenciatura Prueba')}`)
if (grupoDeAlumno('Prepa Prueba') !== '3° de preparatoria A') fail(`Carla quedó en ${grupoDeAlumno('Prepa Prueba')}`)
if (dbPU.students.some((x) => x.lastName === 'Semestre Once Prueba')) fail('Se importó el grado 11')
if (dbPU.groups.length !== 13) fail(`La importación creó grupos de más: ${dbPU.groups.length}`)
await pPU.getByLabel('Nivel', { exact: true }).selectOption('universidad')
await pPU.getByText('Ana Universidad Prueba').first().waitFor()
if (await pPU.getByText('Carla Prepa Prueba').count()) fail('El filtro Universidad muestra a una alumna de prepa')
step('Importación: «Universidad» y «Licenciatura» grado 3 entran a 3° semestre A, «Bachillerato» 3 a 3° de preparatoria A; grado 11 da «El grado «11» no existe en universidad (de 1 a 10).»')

// ── 5. Cobro: con «alumnos pagan» activo, el alumno de universidad paga su cargo; el de primaria no
const ADMIN_C = { nombre: 'Dirección Cobro Uni (prueba)', correo: `dir.cobrouni.${sufijo}@example.com`, contrasena: 'CobroUni-2026-ok' }
r = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Cobro Uni ${sufijo} (prueba)`, niveles: ['primaria', 'universidad'], correoContacto: `contacto.cu.${sufijo}@example.com` }, admin: ADMIN_C })
if (r.status !== 201) fail(`No se registró la escuela de cobro: ${JSON.stringify(r.body)}`)
const tokC = r.body.token
const dbC = (await api('datos', undefined, tokC)).body
const grupoDe = (nivel) => dbC.groups.find((g) => nivelDeGrupo(dbC, g) === nivel)
const UNI = { correo: `marco.uni.${sufijo}@example.com`, contrasena: 'Alumno-Uni-ok' }
const PRI = { correo: `nina.pri.${sufijo}@example.com`, contrasena: 'Alumno-Pri-ok' }
const tutor = { id: 'gu-m21', firstName: 'Rosa', lastName: 'Cobro Uni', relation: 'Madre', email: `rosa.${sufijo}@example.com`, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-11-01' }
const alumno = (id, nombre, nivel, email, nacimiento) => ({ id, firstName: nombre, lastName: 'Cobro Uni', birthDate: nacimiento, curp: '', groupId: grupoDe(nivel).id, guardianIds: [tutor.id], enrollmentId: `M21-${id}`, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${id}`, email })
const marco = alumno('st-m21-marco', 'Marco', 'universidad', UNI.correo, '2004-02-02')
const nina = alumno('st-m21-nina', 'Nina', 'primaria', PRI.correo, '2016-02-02')
const cargo = (id, studentId, description, amount) => ({ id, studentId, conceptId: 'k-m21', description, amount, dueDate: hoyMx(20), createdAt: '2026-11-01' })
r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [tutor] },
  { op: 'insert', tabla: 'students', filas: [marco, nina] },
  { op: 'insert', tabla: 'charges', filas: [cargo('ch-uni', marco.id, 'Colegiatura semestre', 4500), cargo('ch-pri', nina.id, 'Colegiatura primaria', 1500)] },
] }, tokC)
if (r.status !== 200) fail(`No se cargaron los datos de cobro: ${JSON.stringify(r.body)}`)
r = await api('cuenta/invitar', { personas: [{ tipo: 'alumno', referencia: marco.id, correo: UNI.correo, nombre: 'Marco' }, { tipo: 'alumno', referencia: nina.id, correo: PRI.correo, nombre: 'Nina' }] }, tokC)
for (const [i, cred] of [[0, UNI], [1, PRI]]) {
  const liga = r.body.resultados?.[i]?.liga
  if (!liga) fail(`Sin liga de invitación: ${JSON.stringify(r.body)}`)
  const a = await api('cuenta/aceptar', { aceptaTerminos: true, token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: cred.contrasena })
  if (a.status !== 200) fail(`No se aceptó la invitación: ${JSON.stringify(a.body)}`)
}
const adminC = await nuevaPagina()
await entrar(adminC, ADMIN_C.correo, ADMIN_C.contrasena)
await adminC.waitForURL(/#\/admin$/)
await adminC.goto(`${BASE}#/admin/cobro`)
await adminC.getByRole('heading', { name: 'Alumnos de secundaria, preparatoria y universidad', exact: true }).waitFor()
await adminC.getByRole('switch', { name: 'Los alumnos de secundaria, preparatoria y universidad pueden pagar sus cargos' }).click()
await adminC.getByText('Guardado.', { exact: false }).waitFor()

const uni = await nuevaPagina({ width: 390, height: 844 })
await entrar(uni, UNI.correo, UNI.contrasena)
await uni.waitForURL(/#\/alumno$/)
await uni.goto(`${BASE}#/perfil`)
await uni.getByLabel('Correo personal (opcional)').waitFor()
await uni.goto(`${BASE}#/alumno/pagos`)
await uni.locator('[data-cargo="ch-uni"]').waitFor()
if (await uni.locator('[data-cargo="ch-pri"]').count()) fail('El alumno de universidad ve cargos de otro alumno')
await uni.getByRole('button', { name: 'Pagar Colegiatura semestre de Marco' }).click()
const pago = uni.getByRole('dialog')
await pago.getByRole('tab', { name: 'OXXO' }).click()
await pago.getByRole('button', { name: 'Generar referencia OXXO' }).click()
await pago.getByRole('button', { name: 'Simular pago en OXXO (DEMO)' }).click()
const folio = await uni.locator('[data-pago-hecho]').getByRole('link').innerText()
await uni.screenshot({ path: `${SALIDA}/05-alumno-universidad-paga-movil.png`, fullPage: true })

const pri = await nuevaPagina({ width: 390, height: 844 })
await entrar(pri, PRI.correo, PRI.contrasena)
await pri.waitForURL(/#\/alumno$/)
await pri.goto(`${BASE}#/alumno/pagos`)
await pri.locator('[data-cargo="ch-pri"]').waitFor()
if (await pri.getByRole('button', { name: /^Pagar/ }).count()) fail('El alumno de primaria tiene «Pagar»')
await pri.screenshot({ path: `${SALIDA}/06-alumno-primaria-sin-pagar-movil.png`, fullPage: true })
step(`Cobro con la opción encendida: Marco (universidad) tiene correo personal, ve solo su cargo y lo paga (recibo ${folio}); Nina (primaria) ve su cargo sin «Pagar»`)

// ── 6. Regresión: una escuela de primaria se registra igual que antes
const ADMIN_P = { nombre: 'Dirección Primaria (prueba)', correo: `dir.primaria21.${sufijo}@example.com`, contrasena: 'Primaria-2026-ok' }
const wp = await nuevaPagina()
await registrarEnWizard(wp, `Primaria Mensaje 21 ${sufijo} (prueba)`, ['Primaria'], ADMIN_P)
const dbP = (await api('datos', undefined, await tokenDe(ADMIN_P))).body
if (JSON.stringify(nombresDe(dbP, 'primaria')) !== JSON.stringify(['1° de primaria', '2° de primaria', '3° de primaria', '4° de primaria', '5° de primaria', '6° de primaria'])) fail(`Grados de primaria: ${nombresDe(dbP, 'primaria')}`)
if (dbP.grades.length !== 6 || dbP.groups.length !== 6) fail(`Primaria: ${dbP.grades.length} grados, ${dbP.groups.length} grupos`)
if (JSON.stringify(dbP.subjects.map((s) => [s.name, s.color])) !== JSON.stringify([['Español', 'rojo'], ['Matemáticas', 'azul'], ['Ciencias Naturales', 'verde'], ['Historia', 'naranja'], ['Inglés', 'morado'], ['Educación Física', 'turquesa']])) fail(`Materias de primaria: ${JSON.stringify(dbP.subjects)}`)
const pp = await nuevaPagina()
await entrar(pp, ADMIN_P.correo, ADMIN_P.contrasena)
await pp.waitForURL(/#\/admin$/)
await pp.getByText('6 grupos en Primaria').waitFor()
await pp.goto(`${BASE}#/admin/escuela`)
if (await pp.getByRole('heading', { name: 'Universidad', exact: true }).count()) fail('Una escuela de primaria muestra Universidad')
await pp.goto(`${BASE}#/admin/cobro`)
await pp.getByRole('switch', { name: 'Los alumnos de secundaria y preparatoria pueden pagar sus cargos' }).waitFor()
step('Regresión: una escuela de primaria sigue con sus 6 grados, 6 grupos A y 6 materias; no ve Universidad y Cobro dice lo mismo que antes')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log(`\nMensaje 21: todo correcto. Capturas en ${SALIDA}`)
