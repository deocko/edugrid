// Mensaje 68 — importación desde Excel de punta a punta en el navegador, con una escuela nueva real:
// plantilla de grupos con validaciones, vista previa con errores y duplicados por fila, casilla de confirmación,
// importación en una transacción del servidor, bitácora sin datos personales y aislamiento entre escuelas.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor   y luego   node scripts/e2e-mensaje-68.mjs
// Capturas en qa-output/mensaje-68/.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = 'qa-output/mensaje-68'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)

const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const registrar = async (nombre, correo) => {
  const r = await api('cuenta/registro', { producto: 'base', escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Importa-2026' }, aceptaTerminos: true })
  if (r.status !== 201) fail(`registro: ${JSON.stringify(r.body)}`)
  return r.body
}
const A = await registrar(`Escuela Piloto ${sufijo} (DEMO)`, `piloto.${sufijo}@demo.edugrid.mx`)
const B = await registrar(`Escuela Vecina ${sufijo} (DEMO)`, `vecina.${sufijo}@demo.edugrid.mx`)

const browser = await chromium.launch()
const errors = []
const pagina = async (sesion, viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 2 })
  await ctx.addInitScript((s) => localStorage.setItem('edugrid.sesion', s), JSON.stringify(sesion))
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  return p
}
const p = await pagina(A)

// 1. Plantilla de grupos: se descarga con validaciones de Excel.
await p.goto(`${BASE}#/admin/escuela`)
await p.getByRole('heading', { name: 'Ciclos y grupos' }).waitFor()
const [descarga] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Descargar plantilla' }).click()])
if (descarga.suggestedFilename() !== 'plantilla-grupos-edugrid.xlsx') fail(`nombre de plantilla: ${descarga.suggestedFilename()}`)
const ruta = await descarga.path()
const plantillaGrupos = XLSX.readFile(ruta)
const cfb = XLSX.CFB.read(require('node:fs').readFileSync(ruta), { type: 'buffer' })
const hojaXml = Buffer.from(cfb.FileIndex[cfb.FullPaths.findIndex((x) => x.endsWith('sheet1.xml'))].content).toString()
if (!/<dataValidations count="4">/.test(hojaXml)) fail('la plantilla de grupos no trae sus 4 validaciones')
step('Plantilla de grupos descargada desde Ciclos y grupos, con 4 validaciones de formato de Excel')

// 2. Grupos: 2 nuevos y 1 que ya existe (la escuela nueva trae el grupo A de cada grado).
const hojaG = plantillaGrupos.Sheets[plantillaGrupos.SheetNames[0]]
XLSX.utils.sheet_add_aoa(hojaG, [['Primaria', '1', 'B', '', 'Salón 2 (DEMO)', ''], ['Primaria', '2', 'B', '', '', ''], ['Primaria', '1', 'A', '', '', '']], { origin: 'A4' })
const subir = async (nombre, buffer) => {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByText('Importar Excel', { exact: true }).click()])
  await chooser.setFiles({ name: nombre, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
  return p.getByRole('dialog')
}
let dlg = await subir('grupos.xlsx', XLSX.write(plantillaGrupos, { type: 'buffer', bookType: 'xlsx' }))
await dlg.getByText('2 filas listas para importar').waitFor()
await dlg.locator('[data-fila="6"][data-estado="error"]').getByText(/ya existe en el ciclo actual: no se duplica/).waitFor()
const botonG = dlg.getByRole('button', { name: 'Importar 2 filas válidas' })
if (await botonG.isEnabled()) fail('sin la casilla de confirmación el botón debe estar desactivado')
await p.screenshot({ path: `${SALIDA}/01-grupos-vista-previa.png` })
await dlg.locator('[data-confirmar-importacion] input').check()
await botonG.click()
await dlg.locator('[data-reporte-importacion]').getByText('Entraron 2 grupos. Se rechazó 1 fila.').waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()
step('Grupos: vista previa con el duplicado marcado, confirmación explícita obligatoria, 2 grupos importados')

// 3. Alumnado desde la plantilla oficial, con errores, duplicados y una fórmula.
await p.goto(`${BASE}#/admin/alumnos`)
await p.getByRole('heading', { name: 'Alumnado' }).waitFor()
const [dA] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Descargar plantilla' }).click()])
const plantillaA = XLSX.readFile(await dA.path())
const hojaA = plantillaA.Sheets[plantillaA.SheetNames[0]]
// Nombre(s), Apellidos, Fecha, Nivel, Grado, Grupo, Carrera, CURP, Correo, Tutor nombre, Tutor apellidos, Parentesco, Tutor correo, Tutor tel.
const filas = [
  ['Ximena', 'Prueba Uno (DEMO)', '2019-03-14', 'Primaria', '1', 'A', '', 'PRUX190314MDFRRN01', '', 'Laura', 'Prueba (DEMO)', 'Madre', `laura.${sufijo}@demo.edugrid.mx`, '5500000001'],
  ['Mateo', 'Prueba Uno (DEMO)', '2018-07-02', 'Primaria', '2', 'B', '', 'PRUM180702HDFRRN02', '', 'Laura', 'Prueba (DEMO)', 'Madre', `laura.${sufijo}@demo.edugrid.mx`, '5500000001'],
  ['Regina', 'Prueba Dos (DEMO)', '2019-01-20', 'Primaria', '1', 'B', '', 'PRUX190314MDFRRN01', '', '', '', '', '', ''], // CURP repetida
  ['=HYPERLINK("http://malo.example","clic")', 'Prueba (DEMO)', '2019-01-20', 'Primaria', '1', 'A', '', '', '', '', '', '', '', ''], // fórmula
  ['Leo', 'Prueba Tres (DEMO)', '31/02/2019', 'Primaria', '1', 'A', '', 'ABC', '', '', '', '', '', '123'], // fecha, CURP y teléfono
  ['Sofía', 'Prueba Cuatro (DEMO)', '2018-11-11', 'Primaria', '2', 'A', '', 'PRUS181111MDFRRN04', '', 'Ana', 'Prueba (DEMO)', 'Tutora', `ana.${sufijo}@demo.edugrid.mx`, '+52 55 0000 0004'],
]
XLSX.utils.sheet_add_aoa(hojaA, filas, { origin: 'A4' })
dlg = await subir('alumnado.xlsx', XLSX.write(plantillaA, { type: 'buffer', bookType: 'xlsx' }))
await dlg.getByText('3 filas listas para importar').waitFor()
if ((await dlg.locator('[data-estado="ejemplo"]').count()) !== 2) fail('las 2 filas EJEMPLO deben omitirse')
await dlg.locator('[data-fila="6"]').getByText(/CURP PRUX190314MDFRRN01 se repite \(ya está en la fila 4\)/).waitFor()
await dlg.locator('[data-fila="7"]').getByText(/empieza con «=»: no se aceptan fórmulas/).waitFor()
await dlg.locator('[data-fila="8"]').getByText(/fecha de nacimiento no es válida/).waitFor()
await dlg.locator('[data-fila="8"]').getByText(/18 caracteres/).waitFor()
await dlg.locator('[data-fila="8"]').getByText(/10 dígitos/).waitFor()
await p.screenshot({ path: `${SALIDA}/02-alumnado-vista-previa-errores.png` })
await dlg.locator('[data-fila="8"]').scrollIntoViewIfNeeded()
await p.screenshot({ path: `${SALIDA}/03-alumnado-vista-previa-errores-abajo.png` })
await dlg.locator('[data-confirmar-importacion] input').check()
await dlg.getByLabel(/consentimiento/).check()
await dlg.getByRole('button', { name: 'Importar 3 filas válidas' }).click()
const rep = dlg.locator('[data-reporte-importacion]')
await rep.getByText(/Entraron 3 alumnas y alumnos\. Se rechazaron 3 filas\./).waitFor()
await p.screenshot({ path: `${SALIDA}/04-alumnado-reporte.png` })
step('Alumnado: plantilla oficial, errores por fila (CURP repetida, fórmula, fecha, CURP, teléfono), 3 importados')

// 4. Lo guardado: en el servidor (no solo en la pantalla), con bitácora sin datos personales.
const datosA = (await api('datos', null, A.token)).body
if (datosA.students.length !== 3) fail(`alumnos en la base: ${datosA.students.length}`)
if (datosA.guardians.length !== 2) fail(`familias en la base: ${datosA.guardians.length} (hermanos comparten familia)`)
const imp = datosA.audit.filter((e) => e.action === 'Importación desde Excel')
if (imp.length !== 2) fail(`renglones de importación: ${imp.length}`)
const det = imp.map((e) => e.detail).join(' | ')
if (!/Alumnado: 3 registros importados \(2 familias nuevas\)\. Archivo con 6 filas, 3 con errores \(no se importaron\)\./.test(det)) fail(`detalle: ${det}`)
for (const f of filas) for (const v of [f[0], f[7], f[12], f[13]]) if (v && det.includes(v)) fail(`la bitácora trae un dato personal: ${v}`)
step('Servidor: 3 alumnos y 2 familias guardados; bitácora «Alumnado: 3 registros importados…» sin nombres, CURP ni correos')

await p.goto(`${BASE}#/admin/bitacora`)
await p.getByText(/Alumnado: 3 registros importados/).first().waitFor({ timeout: 8000 }).then(
  () => p.screenshot({ path: `${SALIDA}/05-bitacora.png` }),
  () => console.log('  (sin pantalla de bitácora en esa ruta; se verificó por la API)'),
)

// 5. Volver a subir el mismo archivo: todo sale como duplicado y no se puede importar nada.
await p.goto(`${BASE}#/admin/alumnos`)
await p.getByRole('heading', { name: 'Alumnado' }).waitFor()
dlg = await subir('alumnado.xlsx', XLSX.write(plantillaA, { type: 'buffer', bookType: 'xlsx' }))
await dlg.getByText(/0 filas listas para importar/).waitFor()
await dlg.locator('[data-fila="4"]').getByText(/ya está registrada en esta escuela/).waitFor()
await p.screenshot({ path: `${SALIDA}/06-reimportar-duplicados.png` })
await dlg.getByRole('button', { name: 'Cancelar' }).click()
step('Reimportar el mismo archivo: cada fila sale como duplicado por CURP o persona; nada se puede importar')

// 6. Archivo corrupto.
dlg = await subir('alumnado.xlsx', Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(300, 7)]))
await dlg.getByText(/parece dañado/).waitFor()
await p.screenshot({ path: `${SALIDA}/07-archivo-corrupto.png` })
await p.keyboard.press('Escape')
step('Archivo corrupto: aviso claro, sin vista previa')

// 7. Aislamiento: la escuela vecina no ve nada.
const datosB = (await api('datos', null, B.token)).body
if (datosB.students.length !== 0 || JSON.stringify(datosB).includes('PRUX190314')) fail('la escuela B ve datos de la A')
const pb = await pagina(B, { width: 390, height: 844 })
await pb.goto(`${BASE}#/admin/alumnos`)
await pb.getByRole('heading', { name: 'Alumnado' }).waitFor()
if (await pb.getByText('Ximena').count()) fail('la escuela B ve a una alumna de la A')
await pb.screenshot({ path: `${SALIDA}/08-escuela-vecina-vacia-movil.png` })
step('Aislamiento: la escuela vecina no ve a nadie de la escuela piloto')

if (errors.length) fail(`Errores de página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 68 (navegador): todo en verde.')
