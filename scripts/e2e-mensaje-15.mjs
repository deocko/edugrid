// Correcciones del Mensaje 15 (docente sin materias cuando la Materia no existe), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-15.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m15'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
// El correo exacto de la re-auditoría (con un sufijo para poder repetir la prueba).
const CORREO_LARGO = `mariafernandahernandezgarcialopez.deloscampos.${sufijo}@ejemplo-muy-largo-para-prueba.edu.mx`
const CORREO_TUTOR = `tutor.${sufijo}@ejemplo-muy-largo-para-prueba-de-familias.edu.mx`
const ADMIN = { correo: `dir.m15.${sufijo}@demo.edugrid.mx`, contrasena: 'Mensaje15-2026-ok' }
const CLABE_DEMO = '002180000123456789'

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const entrar = async (page, correo, contrasena) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
}
const leerDescarga = async (d) => {
  const t = []
  for await (const c of await d.createReadStream()) t.push(c)
  const libro = XLSX.read(Buffer.concat(t))
  return { filas: XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { header: 1 }), bytes: Buffer.concat(t).length }
}
const titulosPlantilla = async (page) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar plantilla' }).click()])
  const titulos = (await leerDescarga(d)).filas[0]
  return { titulos, fila: (o) => titulos.map((t) => o[String(t).replace(' *', '')] ?? '') }
}
const subirExcel = async (page, nombre, filas) => {
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja')
  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' })
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Importar Excel', { exact: true }).click()])
  await chooser.setFiles({ name: nombre, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
}



const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Escuela Mensaje 15 ${sufijo} (DEMO)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@demo.edugrid.mx` }, admin: { nombre: 'Dirección M15 (DEMO)', ...ADMIN } })
if (reg.status !== 201) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const p = await nuevaPagina()
await entrar(p, ADMIN.correo, ADMIN.contrasena)
await p.waitForURL(/#\/admin$/)
await p.goto(`${BASE}#/admin/docentes`)
const D = await titulosPlantilla(p)
const archivo = [
  D.titulos,
  D.fila({ 'Nombre(s)': 'Jorge', Apellidos: 'Medina Paz', Materia: 'Inglés' }),
  D.fila({ 'Nombre(s)': 'Carmen', Apellidos: 'Salinas Ruiz', Materia: 'Titular de primaria', Especialidad: 'Titular de primaria' }),
  D.fila({ 'Nombre(s)': 'Pablo', Apellidos: 'Ríos Luna', Materia: 'Matemáticas, Astronomía' }),
]
await subirExcel(p, 'docentes-prueba.xlsx', archivo)
const dlg = p.getByRole('dialog')
await dlg.getByText('3 filas listas para importar').waitFor()
await dlg.locator('[data-fila="2"] [data-materia-aviso="exito"]').getByText('Se le asigna: Inglés en los 6 grupos de Primaria', { exact: false }).waitFor()
await dlg.locator('[data-fila="3"][data-estado="lista"] [data-materia-aviso="aviso"]').getByText('«Titular de primaria» no es una materia de la escuela: el docente entra sin materias asignadas', { exact: false }).waitFor()
await dlg.locator('[data-fila="4"] [data-materia-aviso="aviso"]').getByText('Se le asigna: Matemáticas en los 6 grupos de Primaria. «Astronomía» no es una materia de la escuela: no se asigna.', { exact: false }).waitFor()
await p.screenshot({ path: `${SALIDA}/01-vista-previa.png`, fullPage: true })
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 3 filas válidas' }).click()
const rep = dlg.locator('[data-reporte-importacion]')
await rep.getByText('Entraron 3 docentes.', { exact: false }).waitFor()
await rep.locator('[data-docentes-sin-materia]').getByText('1 docente entró sin materias asignadas', { exact: false }).waitFor()
await p.screenshot({ path: `${SALIDA}/02-resumen.png` })
await dlg.getByRole('button', { name: 'Listo' }).click()
await p.reload()
const fila = (n) => p.locator('tr', { hasText: n })
await fila('Jorge Medina Paz').locator('[data-materias-docente]').getByText('Inglés · 6 grupos').waitFor()
await fila('Carmen Salinas Ruiz').locator('[data-materias-docente]').getByText('Sin materias asignadas').waitFor()
await fila('Carmen Salinas Ruiz').getByText('Titular de primaria').waitFor()
await fila('Pablo Ríos Luna').locator('[data-materias-docente]').getByText('Matemáticas · 6 grupos').waitFor()
await p.screenshot({ path: `${SALIDA}/03-docentes.png`, fullPage: true })
await p.goto(`${BASE}#/admin/escuela`)
await p.getByRole('button', { name: 'Materias y docentes de 1° de primaria A' }).click()
await p.getByRole('dialog').getByText('Hoy: Jorge Medina Paz').waitFor()
await p.keyboard.press('Escape')
step('Materia inexistente: Carmen entra sin materias (Especialidad como texto), avisado y contado; Jorge con Inglés en 6 grupos; Pablo con Matemáticas y aviso por Astronomía')

await p.goto(`${BASE}#/admin/docentes`)
await subirExcel(p, 'docentes-prueba.xlsx', archivo)
await dlg.getByText('0 filas listas para importar').waitFor()
for (const n of [2, 3, 4]) await dlg.locator(`[data-fila="${n}"][data-estado="error"]`).getByText('ya existe en esta escuela', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Cancelar' }).click()
step('Reimportar el mismo archivo no duplica a nadie')

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\nMensaje 15: todo en orden. Capturas en', SALIDA)
