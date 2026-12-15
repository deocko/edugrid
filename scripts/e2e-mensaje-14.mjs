// Correcciones del Mensaje 14 (re-auditoría en vivo del PR #14), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-14.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m14'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
// El correo exacto de la re-auditoría (con un sufijo para poder repetir la prueba).
const CORREO_LARGO = `mariafernandahernandezgarcialopez.deloscampos.${sufijo}@ejemplo-muy-largo-para-prueba.edu.mx`
const CORREO_TUTOR = `tutor.${sufijo}@ejemplo-muy-largo-para-prueba-de-familias.edu.mx`
const ADMIN = { correo: `dir.m14.${sufijo}@demo.edugrid.mx`, contrasena: 'Mensaje14-2026-ok' }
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


/** Pasa el cursor sobre un texto truncado y comprueba que aparece el globo con el valor completo. */
const globoCon = async (page, loc, donde) => {
  await loc.scrollIntoViewIfNeeded()
  await loc.hover()
  const completo = await loc.getAttribute('data-completo')
  const globo = page.locator('[data-globo]')
  await globo.waitFor({ timeout: 3000 }).catch(() => fail(`En ${donde} no aparece el globo al pasar el cursor`))
  const visto = await globo.textContent()
  if (visto !== completo) fail(`En ${donde} el globo dice «${visto}» y el valor completo es «${completo}»`)
  return visto
}

const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Escuela Mensaje 14 ${sufijo} (DEMO)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@demo.edugrid.mx` }, admin: { nombre: 'Dirección M14 (DEMO)', ...ADMIN } })
if (reg.status !== 201) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)

// 1. Globo con el valor completo en todo texto truncado de la importación (vista previa y resultado)
const p = await nuevaPagina({ width: 390, height: 844 })
await entrar(p, ADMIN.correo, ADMIN.contrasena)
await p.waitForURL(/#\/admin$/)
await p.goto(`${BASE}#/admin/alumnos`)
const A = await titulosPlantilla(p)
await subirExcel(p, 'alumnos.xlsx', [
  A.titulos,
  A.fila({ 'Nombre(s)': 'María Fernanda Guadalupe', Apellidos: 'Hernández García López de los Campos (DEMO)', 'Fecha de nacimiento': '2016-05-10', Nivel: 'Primaria', Grado: 4, Grupo: 'A', 'Correo del alumno': CORREO_LARGO }),
  A.fila({ 'Nombre(s)': 'Ana', Apellidos: 'Torres Vega (DEMO)', 'Fecha de nacimiento': '2017-09-09', Nivel: 'Primaria', Grado: 3, Grupo: 'A', 'Nombre del tutor': 'Lucía', 'Apellidos del tutor': 'Vega Prueba (DEMO)', Parentesco: 'Madre', 'Correo del tutor': CORREO_TUTOR }),
])
const dlg = p.getByRole('dialog')
await globoCon(p, dlg.locator('[data-fila="2"] [data-nombre-vista-previa]'), 'el nombre de la vista previa')
const g1 = await globoCon(p, dlg.locator('[data-fila="2"] [data-correo-vista-previa]'), 'el correo de la vista previa')
await p.screenshot({ path: `${SALIDA}/01-globo-vista-previa-movil.png` })
await dlg.getByLabel(/consentimiento/).check()
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 2 filas válidas' }).click()
const rep = dlg.locator('[data-reporte-importacion]')
await rep.locator('[data-liga-invitacion]').first().waitFor()
await globoCon(p, rep.locator('[data-invitacion]').first().locator('strong'), 'el nombre de la invitación')
await globoCon(p, rep.locator('[data-correo-truncado]', { hasText: CORREO_LARGO.slice(0, 20) }).first(), 'el correo de la invitación')
const g2 = await globoCon(p, rep.locator(`[data-liga-invitacion="${CORREO_TUTOR}"]`), 'la liga de invitación')
await p.screenshot({ path: `${SALIDA}/02-globo-liga-importacion-terminada-movil.png` })
const ligaTutora = await rep.locator(`[data-liga-invitacion="${CORREO_TUTOR}"]`).getAttribute('href')
await dlg.getByRole('button', { name: 'Listo' }).click()
step(`Globo con el valor completo al pasar el cursor: nombre, correo («${g1.slice(0, 30)}…») y liga («${g2.slice(0, 30)}…») en vista previa e «Importación terminada»`)

// 2. Docentes: la vista previa dice qué pasa con la Materia y el docente queda con la materia ASIGNADA
await p.goto(`${BASE}#/admin/docentes`)
// 2a. Archivo SIN columna Materia (solo Especialidad), como el de la re-auditoría
await subirExcel(p, 'docentes-sin-materia.xlsx', [
  ['Nombre(s) *', 'Apellidos *', 'Especialidad', 'Correo'],
  ['Laura', 'Inglés Prueba (DEMO)', 'Inglés', ''],
  ['Carmen', 'Titular Prueba (DEMO)', 'Titular de primaria', ''],
])
await dlg.locator('[data-sin-columna-materia]').getByText('El archivo no trae la columna', { exact: false }).waitFor()
await dlg.locator('[data-fila="2"] [data-materia-aviso="exito"]').getByText('Materia tomada de Especialidad. Se le asigna: Inglés en los 6 grupos de Primaria', { exact: false }).waitFor()
await dlg.locator('[data-fila="3"] [data-materia-aviso="aviso"]').getByText('«Titular de primaria» no es una materia de la escuela: queda solo como Especialidad y el docente entra SIN materias asignadas', { exact: false }).waitFor()
await p.screenshot({ path: `${SALIDA}/03-vista-previa-sin-columna-materia-movil.png` })
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 2 filas válidas' }).click()
await rep.locator('[data-docentes-sin-materia]').getByText('1 docente entró sin materias asignadas', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()
// 2b. Plantilla con Materia: un valor que no coincide marca la fila; uno que sí, se asigna
const D = await titulosPlantilla(p)
await subirExcel(p, 'docentes.xlsx', [
  D.titulos,
  D.fila({ 'Nombre(s)': 'Jorge', Apellidos: 'Medina Paz (DEMO)', Materia: 'Matemáticas', Especialidad: 'Titular de primaria' }),
  D.fila({ 'Nombre(s)': 'Rosa', Apellidos: 'Nava Cruz (DEMO)', Materia: 'Titular de primaria' }),
])
await dlg.locator('[data-fila="3"][data-estado="lista"] [data-materia-aviso="aviso"]').getByText('«Titular de primaria» no es una materia de la escuela: el docente entra sin materias asignadas', { exact: false }).waitFor()
await dlg.locator('[data-fila="2"] [data-materia-aviso="exito"]').getByText('Se le asigna: Matemáticas en los 6 grupos de Primaria', { exact: false }).waitFor()
await p.screenshot({ path: `${SALIDA}/04-vista-previa-materia-no-coincide-movil.png` })
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 2 filas válidas' }).click()
await rep.locator('[data-materias-asignadas]').waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()

const w = await nuevaPagina()
await entrar(w, ADMIN.correo, ADMIN.contrasena)
await w.waitForURL(/#\/admin$/)
await w.goto(`${BASE}#/admin/docentes`)
const fila = (n) => w.locator('tr', { hasText: n }).locator('[data-materias-docente]')
await fila('Laura Inglés Prueba (DEMO)').getByText('Inglés · 6 grupos').waitFor()
await fila('Jorge Medina Paz (DEMO)').getByText('Matemáticas · 6 grupos').waitFor()
await fila('Carmen Titular Prueba (DEMO)').getByText('Sin materias asignadas').waitFor()
await w.screenshot({ path: `${SALIDA}/05-docentes-materias.png`, fullPage: true })
await w.getByRole('button', { name: 'Editar a Laura Inglés Prueba (DEMO)' }).click()
await w.getByRole('dialog').getByText('Materias (1)').waitFor()
if (!(await w.getByRole('dialog').getByRole('checkbox', { name: 'Inglés', exact: true }).isChecked())) fail('La casilla Inglés no está marcada en la ficha')
await w.getByRole('dialog').screenshot({ path: `${SALIDA}/06-ficha-casilla-ingles.png` })
await w.keyboard.press('Escape')
await w.goto(`${BASE}#/admin/escuela`)
await w.getByRole('button', { name: 'Materias y docentes de 2° de primaria A' }).click()
await w.getByRole('dialog').getByText('Hoy: Laura Inglés Prueba (DEMO)').waitFor()
await w.getByRole('dialog').getByText('Hoy: Jorge Medina Paz (DEMO)').waitFor()
await w.getByRole('dialog').screenshot({ path: `${SALIDA}/07-ciclos-grupos-2A.png` })
await w.keyboard.press('Escape')
step('Docentes: la vista previa avisa qué pasa con cada Materia (asigna, no coincide, falta la columna); Inglés queda asignado en ficha (casilla marcada), Docentes y Ciclos y grupos')

// 4. Crear concepto: aviso de éxito, sin «Escribe el nombre y el monto»
await w.goto(`${BASE}#/pagos?vista=cargos`)
await w.getByRole('button', { name: 'Generar para todos' }).click()
await w.getByRole('button', { name: 'Crear concepto de colegiatura' }).click()
await w.getByLabel('Monto (igual para todos los niveles)').fill('1500')
await w.getByRole('button', { name: 'Agregar concepto' }).click()
await w.locator('[data-concepto-creado]').getByText('Concepto «Colegiatura mensual» creado', { exact: false }).waitFor()
await w.getByRole('button', { name: 'Agregar concepto' }).click()
await w.waitForTimeout(500)
if (await w.getByText('Escribe el nombre y un monto', { exact: false }).count()) fail('Tras crear el concepto aparece el aviso de que falta nombre y monto')
await w.screenshot({ path: `${SALIDA}/08-concepto-creado.png`, fullPage: true })
await w.locator('[data-concepto-creado]').getByRole('button', { name: 'Generar los cargos' }).click()
await w.getByRole('button', { name: 'Generar para todos' }).click()
await w.getByText('para 2 alumnos', { exact: false }).waitFor()
step('Crear concepto: aparece «Concepto … creado» y ningún aviso de nombre y monto, ni con un segundo clic')

// 3. Diálogo de pago abierto: al quitar los datos bancarios deja de mostrar la CLABE sin recargar
await w.goto(`${BASE}#/admin/datos-bancarios`)
await w.getByLabel('Banco').fill('Banco DEMO')
await w.getByLabel('CLABE interbancaria').fill(CLABE_DEMO)
await w.getByLabel('Beneficiario').fill('Escuela Mensaje 14 (DEMO)')
await w.getByRole('button', { name: 'Guardar datos bancarios' }).click()
await w.getByText('Datos guardados.', { exact: false }).waitFor()
const f = await nuevaPagina({ width: 390, height: 844 })
await f.goto(`${BASE}${ligaTutora}`)
await f.getByLabel('Crea tu contraseña').fill('Familia-M14-ok')
await f.getByLabel('Confirma tu contraseña').fill('Familia-M14-ok')
await f.getByRole('checkbox', { name: /He leído y acepto/ }).check()
await f.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
await f.waitForURL(/#\/familia$/)
await f.goto(`${BASE}#/familia/pagos`)
await f.getByRole('button', { name: /^Pagar Colegiatura/ }).first().click()
const pago = f.getByRole('dialog')
await pago.getByRole('tab', { name: 'SPEI' }).click()
await pago.getByText('0021 8000 0123 4567 89').waitFor()
await w.getByRole('button', { name: 'Quitar datos' }).click()
await w.getByText('Datos bancarios quitados.', { exact: false }).waitFor()
const t0 = Date.now()
await pago.locator('[data-banco-retirado]').waitFor({ timeout: 15000 })
if (await pago.getByText('0021 8000 0123 4567 89').count()) fail('El diálogo sigue mostrando la CLABE quitada')
await f.screenshot({ path: `${SALIDA}/09-pago-sin-datos-viejos-movil.png` })
step(`Con el diálogo de pago abierto, al quitar los datos bancarios desaparece la CLABE y avisa (en ${Math.round((Date.now() - t0) / 1000)} s, sin recargar)`)

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\nCorrecciones del Mensaje 14: todo en orden. Capturas en', SALIDA)
