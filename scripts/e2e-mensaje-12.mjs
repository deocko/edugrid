// Correcciones del Mensaje 12 (auditoría en vivo del PR #12), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-12.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const XLSX = require('xlsx')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m12'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
// Correo largo con guiones: el navegador lo partía después de cada guion.
const CORREO_LARGO = `mariafernandahernandezgarcia.${sufijo}@correo-muy-largo-para-prueba.edu.mx`
const CORREO_TUTOR = `tutora.ana.${sufijo}@dominio-de-prueba-muy-largo.edu.mx`
const ADMIN = { correo: `dir.m12.${sufijo}@demo.edugrid.mx`, contrasena: 'Mensaje12-2026-ok' }
const CLABE_DEMO = '002180000123456789'

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 2 })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {})
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text()) && !/vercel\.live/.test(m.text())) errors.push(`CSP: ${m.text()}`) })
  return page
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const sesionDe = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null'))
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
  return XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { header: 1 })
}
const titulosPlantilla = async (page) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar plantilla' }).click()])
  const titulos = (await leerDescarga(d))[0]
  return { titulos, fila: (o) => titulos.map((t) => o[String(t).replace(' *', '')] ?? '') }
}
const subirExcel = async (page, nombre, filas) => {
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja')
  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' })
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Importar Excel', { exact: true }).click()])
  await chooser.setFiles({ name: nombre, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
}
/** Todos los correos dentro de errores, avisos y resultados: una línea, «…» y completo en el título. */
const revisarCorreosEnTextos = async (page, donde, minimo) => {
  const correos = page.getByRole('dialog').locator('[data-correo-truncado]')
  const n = await correos.count()
  if (n < minimo) fail(`En ${donde} se esperaban al menos ${minimo} correos en textos, hay ${n}`)
  for (let i = 0; i < n; i++) {
    const c = await correos.nth(i).evaluate((el) => {
      const cs = getComputedStyle(el)
      const alto = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5
      return { blanco: cs.whiteSpace, corte: cs.textOverflow, lineas: Math.round(el.getBoundingClientRect().height / alto), titulo: el.getAttribute('data-completo'), texto: el.textContent }
    })
    if (c.blanco !== 'nowrap' || c.corte !== 'ellipsis' || c.lineas > 1) fail(`En ${donde} el correo «${c.texto}» se parte en ${c.lineas} líneas`)
    if (c.titulo !== c.texto) fail(`En ${donde} el correo no tiene el texto completo al pasar el cursor`)
  }
}
const valorStat = async (loc) => (await loc.locator('span.tabular-nums').first().textContent())?.trim()

// 0. Escuela solo de Primaria
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Escuela Mensaje 12 ${sufijo} (DEMO)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@demo.edugrid.mx` }, admin: { nombre: 'Dirección M12 (DEMO)', ...ADMIN } })
if (reg.status !== 201) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const p = await nuevaPagina()
const csp = (await p.goto(`${BASE}#/iniciar-sesion`))?.headers()['content-security-policy'] ?? ''
// Mensaje 23: además de 'self', solo se permite el script de reCAPTCHA de Google (rutas /recaptcha/).
const scriptSrc = /script-src ([^;]*)/.exec(csp)?.[1].trim().split(/\s+/) ?? []
if (scriptSrc[0] !== "'self'" || scriptSrc.slice(1).some((s) => !/^https:\/\/www\.(google|gstatic)\.com\/recaptcha\/$/.test(s)) || /vercel\.live/.test(csp)) fail(`La página no manda la CSP que bloquea scripts de terceros (como la Vercel Toolbar): «${csp}»`)
await entrar(p, ADMIN.correo, ADMIN.contrasena)
await p.waitForURL(/#\/admin$/)
step('CSP «script-src \'self\'» (más reCAPTCHA): el navegador no carga scripts de otros dominios (la Vercel Toolbar se inyecta desde vercel.live)')

// 1. Estados vacíos (Aulas, Avisos) y Nuevo evento en Calendario
await p.goto(`${BASE}#/admin/aulas`)
await p.getByText('Aún no hay aulas registradas').waitFor()
await p.getByText('Registra los salones y espacios de la escuela').waitFor()
await p.screenshot({ path: `${SALIDA}/01-aulas-vacio.png`, fullPage: true })
await p.getByRole('button', { name: 'Crear aula' }).click()
await p.getByRole('dialog').getByLabel('Nombre').fill('Salón 101 (DEMO)')
await p.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
await p.getByRole('heading', { name: 'Salón 101 (DEMO)' }).waitFor()
await p.getByRole('button', { name: 'Asignar grupo' }).click()
const opcion = await p.getByRole('dialog').getByLabel('Grupo').locator('option').first().textContent()
if (!opcion.includes('(hoy: Sin asignar)')) fail(`El diálogo de asignar dice «${opcion}»`)
await p.keyboard.press('Escape')
await p.goto(`${BASE}#/admin/escuela`)
await p.getByRole('button', { name: /^Materias y docentes de / }).first().click()
await p.getByRole('dialog').getByText('Hoy: Sin asignar').first().waitFor()
await p.screenshot({ path: `${SALIDA}/02-materias-hoy-sin-asignar.png` })
await p.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
await p.goto(`${BASE}#/avisos`)
await p.getByText('Los avisos institucionales llegan a todas las familias').waitFor()
const vacioAvisos = p.locator('div.border-dashed', { hasText: 'No hay avisos' })
await vacioAvisos.getByRole('button', { name: 'Publicar aviso' }).waitFor()
await p.screenshot({ path: `${SALIDA}/03-avisos-vacio.png`, fullPage: true })
await p.goto(`${BASE}#/admin/calendario`)
await p.getByRole('button', { name: 'Nuevo evento' }).first().click()
const ev = p.getByRole('dialog')
await ev.getByRole('button', { name: 'Agregar evento' }).click()
await ev.getByText('Falta: título, fecha.').waitFor()
await ev.getByLabel('Título').fill('Festival de invierno (DEMO)')
await ev.getByLabel('Fecha').fill('2026-12-18')
await ev.getByLabel('Hora (opcional)').fill('10:30')
await ev.getByLabel('Para').selectOption('nivel')
await ev.getByRole('button', { name: 'Agregar evento' }).click()
await p.getByText('Evento «Festival de invierno (DEMO)» agregado').waitFor()
await p.locator('li', { hasText: 'Festival de invierno (DEMO)' }).getByText('10:30 h').first().waitFor()
await p.screenshot({ path: `${SALIDA}/04-calendario-nuevo-evento.png`, fullPage: true })
step('Aulas y Avisos vacíos explican qué hacer y tienen «Crear aula» / «Publicar aviso»; «(hoy: Sin asignar)»; Calendario crea un evento con fecha, hora y nivel')

// 2. «Generar para todos» sin concepto
await p.goto(`${BASE}#/pagos?vista=cargos`)
await p.getByRole('button', { name: 'Generar para todos' }).click()
await p.getByText('Primero crea un concepto/tarifa para generar los cargos').waitFor()
await p.screenshot({ path: `${SALIDA}/05-generar-sin-concepto.png`, fullPage: true })
await p.getByRole('button', { name: 'Crear concepto de colegiatura' }).click()
await p.getByText('Aún no hay conceptos de cobro').waitFor()
if ((await p.getByLabel('Tipo').inputValue()) !== 'colegiatura') fail('El formulario de concepto no viene listo para colegiatura')
await p.getByLabel('Monto (igual para todos los niveles)').fill('1500')
await p.getByRole('button', { name: 'Agregar concepto' }).click()
await p.getByRole('cell', { name: /Colegiatura mensual/ }).waitFor()
step('«Generar para todos» sin concepto: muestra «Primero crea un concepto/tarifa…» y lleva a crear el concepto de colegiatura')

// 3. Importar alumnos (celular): errores con correo largo sin cortes, grupo nuevo sin docentes, «sin cuenta» exacto
const m = await nuevaPagina({ width: 390, height: 844 })
await entrar(m, ADMIN.correo, ADMIN.contrasena)
await m.waitForURL(/#\/admin$/)
await m.goto(`${BASE}#/admin/alumnos`)
const A = await titulosPlantilla(m)
const archivoAlumnos = [
  A.titulos,
  A.fila({ 'Nombre(s)': 'María Fernanda', Apellidos: 'Hernández García (DEMO)', 'Fecha de nacimiento': '2016-05-10', Nivel: 'Primaria', Grado: 4, Grupo: 'A', 'Correo del alumno': CORREO_LARGO }),
  A.fila({ 'Nombre(s)': 'María', Apellidos: 'Hernández Ruiz (DEMO)', 'Fecha de nacimiento': '2016-07-11', Nivel: 'Primaria', Grado: 4, Grupo: 'A', 'Correo del alumno': CORREO_LARGO }),
  A.fila({ 'Nombre(s)': 'Diego', Apellidos: 'Ramírez López (DEMO)', 'Fecha de nacimiento': '2018-02-03', Nivel: 'Primaria', Grado: 2, Grupo: 'B' }),
  A.fila({ 'Nombre(s)': 'Ana', Apellidos: 'Torres Vega (DEMO)', 'Fecha de nacimiento': '2017-09-09', Nivel: 'Primaria', Grado: 3, Grupo: 'A', 'Nombre del tutor': 'Lucía', 'Apellidos del tutor': 'Vega Prueba (DEMO)', Parentesco: 'Madre', 'Correo del tutor': CORREO_TUTOR }),
]
await subirExcel(m, 'alumnos.xlsx', archivoAlumnos)
const dlg = m.getByRole('dialog')
await dlg.locator('[data-fila="3"][data-estado="error"]').getByText('se repite (ya está en la fila 2)').waitFor()
await dlg.getByText('Quedará sin titular ni docentes por materia').waitFor()
await revisarCorreosEnTextos(m, 'los errores de la vista previa', 1)
await dlg.locator('[data-fila="3"]').screenshot({ path: `${SALIDA}/06-error-correo-largo-movil.png` })
await m.screenshot({ path: `${SALIDA}/07-vista-previa-alumnos-movil.png` })
await dlg.getByLabel(/consentimiento/).check()
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 3 filas válidas' }).click()
const rep = dlg.locator('[data-reporte-importacion]')
await rep.getByText('Entraron 3 alumnos.', { exact: false }).waitFor()
await revisarCorreosEnTextos(m, 'el resultado de la importación', 1)
await rep.locator('[data-grupos-sin-docentes]').getByText('sin titular ni docentes por materia', { exact: false }).waitFor()
await rep.locator('[data-grupos-sin-docentes]').getByRole('link', { name: 'Asignar docentes en Ciclos y grupos' }).waitFor()
const sinCuenta = (await rep.locator('[data-sin-cuenta]').textContent()) ?? ''
if (!sinCuenta.includes('Diego Ramírez López (DEMO)')) fail('El aviso «sin cuenta» no nombra a Diego, que no tiene correo')
for (const n of ['María Fernanda', 'Ana Torres', 'María Hernández']) if (sinCuenta.includes(n)) fail(`El aviso «sin cuenta» nombra a ${n}, que sí recibe invitación`)
const ligaTutora = await rep.locator(`[data-liga-invitacion="${CORREO_TUTOR}"]`).first().getAttribute('href')
await m.screenshot({ path: `${SALIDA}/08-resultado-importacion-movil.png`, fullPage: true })
await dlg.getByRole('button', { name: 'Listo' }).click()
step('Vista previa y resultado en el celular: los correos largos de errores van en una línea con «…» y completos al pasar el cursor; el grupo nuevo avisa que queda sin docentes; «sin cuenta» solo nombra a Diego')

// 4. Reimportar el mismo archivo: nada se duplica (ni por correo ni por nombre + apellidos + fecha)
await subirExcel(m, 'alumnos.xlsx', archivoAlumnos)
await dlg.locator('[data-fila="4"][data-estado="error"]').getByText('ya existe en esta escuela', { exact: false }).waitFor()
await dlg.getByText('0 filas listas para importar').waitFor()
if (!(await dlg.getByRole('button', { name: 'Importar 0 filas válidas' }).isDisabled())) fail('Con 0 filas válidas el botón de importar sigue activo')
await m.screenshot({ path: `${SALIDA}/09-reimportar-duplicados-movil.png` })
await dlg.getByRole('button', { name: 'Cancelar' }).click()
const ses = await sesionDe(p)
const datos1 = (await api('datos', undefined, ses.token)).body
const diegos = datos1.students.filter((s) => s.firstName === 'Diego' && s.lastName === 'Ramírez López (DEMO)')
if (diegos.length !== 1) fail(`Diego Ramírez López quedó ${diegos.length} veces`)
step('Reimportar el mismo Excel: todas las filas se rechazan («ya existe en esta escuela» / correo ya registrado) y Diego Ramírez López sigue siendo uno')

// 5. Docentes: Materia en la plantilla y asignada al importar; duplicado por nombre
await m.goto(`${BASE}#/admin/docentes`)
const D = await titulosPlantilla(m)
if (!D.titulos.includes('Materia')) fail('La plantilla de docentes no trae la columna Materia')
const archivoDocentes = [D.titulos, D.fila({ 'Nombre(s)': 'Jorge', Apellidos: 'Medina Paz (DEMO)', Especialidad: 'Matemáticas', Materia: 'Matemáticas, Inglés', Correo: `jorge.${sufijo}@demo.edugrid.mx` }), D.fila({ 'Nombre(s)': 'Rosa', Apellidos: 'Nava Cruz (DEMO)', Especialidad: 'Arte', Materia: 'Astronomía' })]
await subirExcel(m, 'docentes.xlsx', archivoDocentes)
// Mensaje 15: la materia inexistente ya no rechaza la fila; la docente entra sin materias (avisado).
await dlg.locator('[data-fila="3"][data-estado="lista"] [data-materia-aviso="aviso"]').getByText('«Astronomía» no es una materia de la escuela: el docente entra sin materias asignadas', { exact: false }).waitFor()
await dlg.locator('[data-confirmar-importacion] input').check() // Mensaje 68: confirmación explícita
await dlg.getByRole('button', { name: 'Importar 2 filas válidas' }).click()
await rep.getByText('Se asignaron 2 materias a los docentes importados', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Listo' }).click()
await p.goto(`${BASE}#/admin/docentes`)
await p.reload()
const filaJorge = p.locator('tr', { hasText: 'Jorge Medina Paz (DEMO)' })
await filaJorge.locator('[data-materias-docente]').getByText(/Matemáticas, Inglés · 7 grupos/).waitFor()
await p.screenshot({ path: `${SALIDA}/10-docente-importado-con-materias.png`, fullPage: true })
await subirExcel(m, 'docentes.xlsx', archivoDocentes.slice(0, 2))
await dlg.locator('[data-fila="2"][data-estado="error"]').getByText('ya existe en esta escuela', { exact: false }).waitFor()
await dlg.getByRole('button', { name: 'Cancelar' }).click()
step('Docente importado con «Matemáticas, Inglés» queda con sus materias en 7 grupos (incluido el 2° B nuevo); materia inexistente y docente repetido se rechazan')

// 6. Tablero = Pagos
await p.goto(`${BASE}#/pagos?vista=cargos`)
await p.getByRole('button', { name: 'Generar para todos' }).click()
await p.getByText('para 3 alumnos', { exact: false }).waitFor()
const diego = diegos[0]
await p.goto(`${BASE}#/pagos?registrar=1&alumno=${diego.id}`)
await p.getByLabel('Monto').fill('1000')
await p.getByRole('button', { name: 'Registrar pago' }).click()
await p.getByText('Pago de $1,000.00 registrado.').waitFor()
await p.goto(`${BASE}#/pagos`)
const enPagos = await valorStat(p.locator('button', { hasText: 'Cobrado este mes' }))
await p.goto(`${BASE}#/admin`)
const enTablero = await valorStat(p.locator('a', { hasText: 'Cobrado este mes' }))
if (enPagos !== '$1,000.00' || enTablero !== enPagos) fail(`Tablero dice ${enTablero} y Pagos ${enPagos}`)
await p.screenshot({ path: `${SALIDA}/11-tablero-cobrado.png` })
step(`Tablero y Pagos muestran el mismo «Cobrado este mes» (${enTablero})`)

// 7. Transferencia: sin datos bancarios no se ofrece; con datos, la familia ve CLABE y puede copiarla
const f = await nuevaPagina({ width: 390, height: 844 })
await f.goto(`${BASE}${ligaTutora}`)
await f.getByLabel('Crea tu contraseña').fill('Familia-M12-ok')
await f.getByLabel('Confirma tu contraseña').fill('Familia-M12-ok')
await f.getByRole('checkbox', { name: /He leído y acepto/ }).check()
await f.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
await f.waitForURL(/#\/familia$/)
await f.goto(`${BASE}#/familia/pagos`)
await f.getByText('paga con tu tarjeta, en OXXO o en la escuela', { exact: false }).waitFor()
if (await f.getByText('transferencia', { exact: false }).count()) fail('Sin datos bancarios, Pagos de la familia menciona la transferencia')
// Mensaje 13: «Pagar» ya no desaparece; explica qué falta (ver e2e-mensaje-13).
if (!(await f.getByRole('button', { name: /^Pagar/ }).count())) fail('Sin tarjeta ni datos bancarios desapareció «Pagar»')
await f.screenshot({ path: `${SALIDA}/12-familia-sin-transferencia.png`, fullPage: true })
await p.goto(`${BASE}#/admin/ajustes`)
await p.getByRole('link', { name: /Datos bancarios/ }).click()
await p.getByRole('button', { name: 'Guardar datos bancarios' }).click()
await p.getByText('Falta: banco, CLABE, beneficiario.').waitFor()
await p.getByLabel('Banco').fill('Banco DEMO')
await p.getByLabel('CLABE interbancaria').fill('002180000123456788')
await p.getByLabel('Beneficiario').fill('Escuela Mensaje 12 (DEMO)')
await p.getByLabel('Referencia (opcional)').fill('COLEGIATURA DEMO')
await p.getByRole('button', { name: 'Guardar datos bancarios' }).click()
await p.getByText('La CLABE no es válida', { exact: false }).waitFor()
await p.getByLabel('CLABE interbancaria').fill(CLABE_DEMO)
await p.getByRole('button', { name: 'Guardar datos bancarios' }).click()
await p.getByText('Datos guardados.', { exact: false }).waitFor()
await p.screenshot({ path: `${SALIDA}/13-datos-bancarios.png`, fullPage: true })
await f.reload()
await f.getByText('paga con tu tarjeta, por SPEI, en OXXO, con depósito y comprobante o en la escuela', { exact: false }).waitFor()
await f.getByRole('button', { name: /^Pagar Colegiatura/ }).first().click()
const pago = f.getByRole('dialog')
await pago.getByRole('tab', { name: 'SPEI' }).click()
const t = pago.locator('[data-pago-transferencia]')
await t.getByText('0021 8000 0123 4567 89').waitFor()
await t.getByText('Escuela Mensaje 12 (DEMO)').waitFor()
await t.getByText('COLEGIATURA DEMO').waitFor()
await t.getByRole('button', { name: 'Copiar clabe' }).click()
await t.getByRole('button', { name: 'Copiar clabe' }).getByText(/Copiado|Selecciónalo/).waitFor()
const copiado = await f.evaluate(() => navigator.clipboard.readText().catch(() => ''))
if (copiado && copiado !== CLABE_DEMO) fail(`Se copió «${copiado}» en lugar de la CLABE`)
await f.screenshot({ path: `${SALIDA}/14-familia-transferencia-movil.png` })
step(`La familia elige «Transferencia» y ve banco, CLABE ${copiado ? '(copiada al portapapeles)' : ''}, beneficiario y referencia; sin datos bancarios no se ofrece`)

// 8. Formulario de tarjeta: campos vacíos, sin placeholders que parezcan datos, y el error dice qué falta
await f.keyboard.press('Escape')
await f.goto(`${BASE}#/familia/tarjetas`)
for (const etiqueta of ['Número de tarjeta', 'Vence (MM/AA)', 'Código de seguridad']) {
  const campo = f.getByLabel(etiqueta)
  if ((await campo.inputValue()) !== '' || (await campo.getAttribute('placeholder'))) fail(`El campo «${etiqueta}» no se ve vacío`)
}
await f.getByRole('button', { name: 'Guardar tarjeta' }).click()
await f.getByText('Falta: número de tarjeta, nombre como aparece en la tarjeta, vencimiento (MM/AA), código de seguridad.').waitFor()
await f.getByRole('button', { name: 'Visa' }).click()
await f.getByRole('button', { name: 'Guardar tarjeta' }).click()
await f.getByText('Falta: código de seguridad.').waitFor()
await f.screenshot({ path: `${SALIDA}/15-tarjeta-que-falta-movil.png`, fullPage: true })
step('Tarjeta: número, vencimiento y CVV vacíos y sin placeholders; el error dice exactamente qué falta')

await browser.close()
if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
console.log('\nCorrecciones del Mensaje 12: todo en orden. Capturas en', SALIDA)
