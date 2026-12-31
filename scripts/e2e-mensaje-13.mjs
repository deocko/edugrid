// Correcciones del Mensaje 13 (re-auditoría en vivo del PR #13), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-13.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m13'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
// El correo exacto de la re-auditoría (con un sufijo para poder repetir la prueba).
const CORREO_LARGO = `mariafernandahernandezgarcialopez.deloscampos.${sufijo}@ejemplo-muy-largo-para-prueba.edu.mx`
const CORREO_TUTOR = `tutor.${sufijo}@ejemplo-muy-largo-para-prueba-de-familias.edu.mx`
const ADMIN = { correo: `dir.m13.${sufijo}@demo.edugrid.mx`, contrasena: 'Mensaje13-2026-ok' }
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

const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Escuela Mensaje 13 ${sufijo} (DEMO)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@demo.edugrid.mx` }, admin: { nombre: 'Dirección M13 (DEMO)', ...ADMIN } })
if (reg.status !== 201) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)

// 1. «Importación terminada» en el celular: correo largo y ligas con «…», sin scroll horizontal, completos al pasar el cursor
const m = await nuevaPagina({ width: 390, height: 844 })
await entrar(m, ADMIN.correo, ADMIN.contrasena)
await m.waitForURL(/#\/admin$/)
await m.goto(`${BASE}#/admin/alumnos`)
const A = await titulosPlantilla(m)
await subirExcel(m, 'alumnos.xlsx', [
  A.titulos,
  A.fila({ 'Nombre(s)': 'María Fernanda', Apellidos: 'Hernández García López (DEMO)', 'Fecha de nacimiento': '2016-05-10', Nivel: 'Primaria', Grado: 4, Grupo: 'A', 'Correo del alumno': CORREO_LARGO }),
  A.fila({ 'Nombre(s)': 'Otra', Apellidos: 'Persona (DEMO)', 'Fecha de nacimiento': '2016-07-11', Nivel: 'Primaria', Grado: 4, Grupo: 'A', 'Correo del alumno': CORREO_LARGO }),
  A.fila({ 'Nombre(s)': 'Ana', Apellidos: 'Torres Vega (DEMO)', 'Fecha de nacimiento': '2017-09-09', Nivel: 'Primaria', Grado: 3, Grupo: 'A', 'Nombre del tutor': 'Lucía', 'Apellidos del tutor': 'Vega Prueba (DEMO)', Parentesco: 'Madre', 'Correo del tutor': CORREO_TUTOR }),
])
const dlg = m.getByRole('dialog')
await dlg.getByLabel(/consentimiento/).check()
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 2 filas válidas' }).click()
await dlg.getByRole('heading', { name: 'Importación terminada' }).waitFor()
const rep = dlg.locator('[data-reporte-importacion]')
await rep.locator('[data-liga-invitacion]').first().waitFor()
const medida = await dlg.evaluate((d, largo) => {
  const cuerpo = d.lastElementChild
  const largos = [...d.querySelectorAll('[data-correo-truncado], [data-liga-invitacion]')].map((el) => {
    const cs = getComputedStyle(el)
    return { texto: el.textContent, title: el.getAttribute('data-completo'), corte: cs.textOverflow, blanco: cs.whiteSpace, recortado: el.scrollWidth > el.clientWidth, dentro: el.getBoundingClientRect().right <= d.getBoundingClientRect().right }
  })
  return { scrollH: cuerpo.scrollWidth - cuerpo.clientWidth, dialogo: d.scrollWidth - d.clientWidth, pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth, largos, conCorreo: largos.filter((l) => l.texto === largo).length }
}, CORREO_LARGO)
if (medida.scrollH > 0 || medida.dialogo > 0 || medida.pagina > 0) fail(`Hay desplazamiento horizontal: ${JSON.stringify(medida)}`)
if (medida.conCorreo < 2) fail(`El correo largo debería verse en el error y en la invitación; aparece ${medida.conCorreo} veces`)
for (const l of medida.largos) {
  if (l.corte !== 'ellipsis' || l.blanco !== 'nowrap') fail(`«${l.texto}» no se trunca con «…»`)
  if (l.title !== l.texto) fail(`«${l.texto}» no muestra el valor completo al pasar el cursor`)
  if (!l.dentro) fail(`«${l.texto}» se sale de la tarjeta`)
}
if (!medida.largos.some((l) => l.texto === CORREO_LARGO && l.recortado)) fail('El correo largo no quedó truncado en el celular')
if (!medida.largos.some((l) => l.texto.startsWith('http') && l.recortado)) fail('Las ligas de invitación no quedaron truncadas')
await m.screenshot({ path: `${SALIDA}/01-importacion-terminada-movil.png` })
const ligaTutora = await rep.locator(`[data-liga-invitacion="${CORREO_TUTOR}"]`).first().getAttribute('href')
await dlg.getByRole('button', { name: 'Listo' }).click()
step(`«Importación terminada» a 390 px: ${medida.largos.length} correos y ligas en una línea con «…», completos al pasar el cursor, sin scroll horizontal`)

// 2. Docentes: la columna Materia ASIGNA la materia (ficha, Docentes y Ciclos y grupos); «Grupos» opcional
await m.goto(`${BASE}#/admin/docentes`)
const D = await titulosPlantilla(m)
for (const t of ['Materia', 'Grupos']) if (!D.titulos.includes(t)) fail(`La plantilla de docentes no trae la columna ${t}`)
if (D.titulos.indexOf('Materia') > D.titulos.indexOf('Especialidad')) fail('Materia debería ir antes de Especialidad en la plantilla')
await subirExcel(m, 'docentes.xlsx', [
  D.titulos,
  D.fila({ 'Nombre(s)': 'Jorge', Apellidos: 'Medina Paz (DEMO)', Materia: 'Matemáticas, Inglés', Especialidad: 'Licenciado en Matemáticas' }),
  D.fila({ 'Nombre(s)': 'Rosa', Apellidos: 'Nava Cruz (DEMO)', Materia: 'Astronomía' }),
  D.fila({ 'Nombre(s)': 'Pablo', Apellidos: 'Ríos Luna (DEMO)', Materia: 'Inglés' }),
])
await dlg.locator('[data-fila="3"][data-estado="lista"] [data-materia-aviso="aviso"]').getByText('«Astronomía» no es una materia de la escuela: el docente entra sin materias asignadas', { exact: false }).waitFor()
await dlg.locator('[data-fila="2"]').getByText('Se le asigna: Matemáticas en los 6 grupos de Primaria; Inglés en los 6 grupos de Primaria.', { exact: false }).waitFor()
await dlg.locator('[data-fila="4"]').getByText('Inglés: todos sus grupos ya tienen docente, queda en su ficha sin grupo', { exact: false }).waitFor()
await m.screenshot({ path: `${SALIDA}/02-vista-previa-docentes-movil.png` })
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 3 filas válidas' }).click()
await rep.locator('[data-docentes-sin-materia]').getByText('1 docente entró sin materias asignadas', { exact: false }).waitFor()
await rep.locator('[data-materias-asignadas]').getByText('Se asignaron 2 materias a los docentes importados, en 6 grupos', { exact: false }).waitFor()
await rep.locator('[data-materias-sin-grupo]').getByText('1 materia quedó en la ficha del docente sin grupo', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()

// Segundo archivo: «Grupos» explícito cambia el docente de esa materia en ese grupo (avisado antes)
await subirExcel(m, 'docentes-2.xlsx', [D.titulos, D.fila({ 'Nombre(s)': 'Carmen', Apellidos: 'Salinas Ruiz (DEMO)', Materia: 'Matemáticas', Grupos: '3° A' })])
await dlg.locator('[data-fila="2"]').getByText('Matemáticas en 3° de primaria A (en lugar de Jorge Medina Paz (DEMO))', { exact: false }).waitFor()
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 1 fila válida' }).click()
await rep.locator('[data-materias-asignadas]').getByText('Se asignó 1 materia a los docentes importados, en 1 grupo', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()

const p = await nuevaPagina()
await entrar(p, ADMIN.correo, ADMIN.contrasena)
await p.waitForURL(/#\/admin$/)
await p.goto(`${BASE}#/admin/docentes`)
const fila = (n) => p.locator('tr', { hasText: n }).locator('[data-materias-docente]')
await fila('Jorge Medina Paz (DEMO)').getByText('Matemáticas, Inglés · 6 grupos').waitFor()
await fila('Carmen Salinas Ruiz (DEMO)').getByText('Matemáticas · 1 grupo').waitFor()
await fila('Pablo Ríos Luna (DEMO)').getByText('Inglés (sin grupo) · 0 grupos').waitFor()
await p.screenshot({ path: `${SALIDA}/03-docentes-con-materias.png`, fullPage: true })
await p.getByRole('button', { name: 'Editar a Jorge Medina Paz (DEMO)' }).click()
await p.getByRole('dialog').getByText('Materias (2)').waitFor()
for (const n of ['Matemáticas', 'Inglés']) if (!(await p.getByRole('dialog').getByRole('checkbox', { name: n, exact: true }).isChecked())) fail(`La casilla ${n} no está marcada en la ficha de Jorge`)
await p.getByRole('dialog').screenshot({ path: `${SALIDA}/04-ficha-jorge-casillas.png` })
await p.keyboard.press('Escape')
await p.goto(`${BASE}#/admin/escuela`)
await p.getByRole('button', { name: 'Materias y docentes de 3° de primaria A' }).click()
const g = p.getByRole('dialog')
await g.getByText('Hoy: Carmen Salinas Ruiz (DEMO)').waitFor()
await g.getByText('Hoy: Jorge Medina Paz (DEMO)').waitFor()
await g.screenshot({ path: `${SALIDA}/05-ciclos-grupos-3A.png` })
await p.keyboard.press('Escape')
step('Docente importado con Materia: aparece en su ficha (casillas marcadas), en Docentes y en Ciclos y grupos → Materias y docentes; «Grupos» reasigna con aviso; materia inexistente marca la fila con su motivo')

// 5. Exportar Calificaciones: botón a la vista y descarga .xlsx con Alumno y Calificación
await p.goto(`${BASE}#/admin/calificaciones`)
await p.getByLabel('Grupo').selectOption({ label: '4° de primaria A' })
const [dc] = await Promise.all([p.waitForEvent('download'), p.locator('[data-exportar-calificaciones]').getByRole('button', { name: 'Exportar' }).click()])
const xc = await leerDescarga(dc)
if (String(xc.filas[0]) !== 'Alumno,Calificación' || !xc.filas.some((r) => String(r[0]).includes('María Fernanda'))) fail(`El Excel de calificaciones no trae Alumno y Calificación: ${JSON.stringify(xc.filas.slice(0, 3))}`)
await p.screenshot({ path: `${SALIDA}/06-calificaciones-exportar.png` })
step(`Calificaciones → Exportar descarga ${dc.suggestedFilename()} (${xc.bytes} bytes) con columnas Alumno y Calificación`)

// 4. Familia sin tarjeta y escuela sin datos bancarios: «Pagar» sigue y explica qué falta
await p.goto(`${BASE}#/pagos?vista=cargos`)
await p.getByRole('button', { name: 'Generar para todos' }).click()
await p.getByRole('button', { name: 'Crear concepto de colegiatura' }).click()
await p.getByLabel('Monto (igual para todos los niveles)').fill('1500')
await p.getByRole('button', { name: 'Agregar concepto' }).click()
await p.getByRole('cell', { name: /Colegiatura mensual/ }).waitFor()
await p.goto(`${BASE}#/pagos?vista=cargos`)
await p.getByRole('button', { name: 'Generar para todos' }).click()
await p.getByText('para 2 estudiantes', { exact: false }).waitFor()
const f = await nuevaPagina({ width: 390, height: 844 })
await f.goto(`${BASE}${ligaTutora}`)
await f.getByLabel('Crea tu contraseña').fill('Familia-M13-ok')
await f.getByLabel('Confirma tu contraseña').fill('Familia-M13-ok')
await f.getByRole('checkbox', { name: /He leído y acepto/ }).check()
await f.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
await f.waitForURL(/#\/familia$/)
await f.goto(`${BASE}#/familia/pagos`)
await f.getByRole('button', { name: /^Pagar Colegiatura/ }).first().click()
const falta = f.getByRole('dialog').locator('[data-pagar-falta]')
await falta.getByText('Agrega una tarjeta en Mis tarjetas o paga en la escuela.', { exact: false }).waitFor()
await f.screenshot({ path: `${SALIDA}/07-pagar-sin-tarjeta-ni-banco-movil.png` })
await falta.getByRole('link', { name: 'Ir a Mis tarjetas' }).click()
await f.waitForURL(/#\/familia\/tarjetas$/)
step('Familia sin tarjeta y escuela sin datos bancarios: «Pagar» sigue visible, explica qué falta y lleva a Mis tarjetas')

// 3. CLABE en grupos de 4 en Configuración y en el diálogo de pago
await p.goto(`${BASE}#/admin/datos-bancarios`)
await p.getByLabel('Banco').fill('Banco DEMO')
await p.getByLabel('CLABE interbancaria').fill(CLABE_DEMO)
await p.getByLabel('Beneficiario').fill('Escuela Mensaje 13 (DEMO)')
await p.getByRole('button', { name: 'Guardar datos bancarios' }).click()
await p.getByText('Datos guardados.', { exact: false }).waitFor()
if ((await p.getByLabel('CLABE interbancaria').inputValue()) !== '0021 8000 0123 4567 89') fail('El campo CLABE no se ve en grupos de 4')
await p.locator('[data-clabe-formato]').getByText('0021 8000 0123 4567 89').waitFor()
await p.reload()
if ((await p.getByLabel('CLABE interbancaria').inputValue()) !== '0021 8000 0123 4567 89') fail('Al volver a entrar, el campo CLABE no se ve en grupos de 4')
await p.screenshot({ path: `${SALIDA}/08-clabe-configuracion.png`, fullPage: true })
const guardada = (await api('datos', undefined, (await p.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null'))).token)).body.meta.bank.clabe
if (guardada !== CLABE_DEMO) fail(`El valor guardado cambió: ${guardada}`)
await f.goto(`${BASE}#/familia/pagos`)
await f.reload()
await f.getByRole('button', { name: /^Pagar Colegiatura/ }).first().click()
await f.getByRole('dialog').getByRole('tab', { name: 'SPEI' }).click()
await f.getByRole('dialog').locator('[data-pago-transferencia]').getByText('0021 8000 0123 4567 89').waitFor()
await f.screenshot({ path: `${SALIDA}/09-clabe-familia-movil.png` })
step('CLABE en grupos de 4 (0021 8000 0123 4567 89) en Datos bancarios y en el pago de la familia; se guarda sin espacios')

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\nCorrecciones del Mensaje 13: todo en orden. Capturas en', SALIDA)
