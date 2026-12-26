// Mensaje 51 — escuela con SOLO el campus virtual, de punta a punta en el navegador con cuentas reales:
//   (a) lo que el navegador recibe de /api/datos: gestión vacía, campus y referencia del aula completos;
//   (b) la docente crea curso, material (video y PDF) y tarea; la alumna entrega; la docente califica;
//   (c) la familia ve el curso y la calificación, sin entregar ni editar;
//   (d) las rutas de gestión siguen bloqueadas y un cambio de gestión desde la sesión de la dirección da 403.
// Uso:
//   npm run build:servidor
//   PORT=3051 EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//   QA_URL=http://localhost:3051/ node scripts/e2e-mensaje-51.mjs
// Todo con datos de prueba: una escuela nueva por corrida, correos example.com y contraseñas inventadas.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3051/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m51'
mkdirSync(SALIDA, { recursive: true })

// Fecha de entrega siempre futura (dd/mm/aaaa).
const enUnaSemana = new Date(Date.now() + 7 * 864e5).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}

// ── Preparación por la API: escuela «solo campus» con su docente, alumna y familia (cuentas por invitación).
const sufijo = Date.now().toString(36)
const CLAVE = 'Campus-2026-ok'
const correo = (q) => `${q}.m51.${sufijo}@example.com`
const reg = await api('cuenta/registro', { aceptaTerminos: true, producto: 'campus', escuela: { nombre: `Colegio Solo Campus ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: correo('contacto') }, admin: { nombre: 'Dirección (prueba)', correo: correo('dir'), contrasena: CLAVE } })
if (reg.status !== 201 || reg.body.escuela?.producto !== 'campus') fail(`registro: ${JSON.stringify(reg.body)}`)
const DIR = reg.body.token
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
// Referencia del aula (lista permitida): se sigue pudiendo escribir con solo el campus.
const r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'teachers', filas: [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba Campus', email: correo('ana'), phone: '', specialty: 'Español', active: true }] },
  { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }] },
  { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba Campus', relation: 'Madre', email: correo('marta'), phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
  { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba Campus', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${sufijo}` }] },
] }, DIR)
if (r.status !== 200) fail(`datos: ${JSON.stringify(r.body)}`)
for (const [tipo, referencia, q] of [['docente', 't-ana', 'ana'], ['alumno', 'al-1', 'regina'], ['familia', 'tu-1', 'marta']]) {
  const inv = await api('cuenta/invitar', { personas: [{ tipo, referencia, correo: correo(q), nombre: q }] }, DIR)
  const liga = inv.body.resultados?.[0]?.liga
  if (!liga) fail(`invitación ${q}: ${JSON.stringify(inv.body)}`)
  const ac = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: CLAVE, aceptaTerminos: true })
  if (ac.status !== 200) fail(`aceptar ${q}: ${JSON.stringify(ac.body)}`)
}
step('Escuela «solo campus» con una docente, una alumna y su mamá con cuenta; la referencia del aula se escribe con 200')

const browser = await chromium.launch()
const errors = []
const nueva = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (q, viewport) => {
  const page = await nueva(viewport)
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo(q))
  await page.getByLabel('Contraseña').fill(CLAVE)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(/#\/modulo\/campus$/)
  await page.locator('[data-campus-producto="campus"] [data-aula-virtual]').waitFor()
  return page
}
/** /api/datos tal como lo pide el navegador, con la sesión guardada en la página. */
const datosDesde = (page, cuerpo) =>
  page.evaluate(async (cuerpo) => {
    const s = JSON.parse(localStorage.getItem('edugrid.sesion') || 'null')
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${s?.token}` }
    const r = await fetch('api/datos', cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
    return { status: r.status, body: await r.json() }
  }, cuerpo)
const GESTION = ['gradeRecords', 'closures', 'attendance', 'concepts', 'charges', 'payments', 'reminders', 'paymentReceipts', 'paymentReviews', 'cards', 'invoices', 'announcements', 'receipts', 'events', 'notifications', 'checkins', 'studentUpdates', 'chatThreads', 'chatMessages', 'audit', 'schedule', 'rooms', 'cycles', 'periods']

// ── (a) + (b) Docente
const doc = await entrar('ana')
const nuevo = doc.locator('[data-nuevo-curso]')
await nuevo.getByLabel('Nombre del curso').fill('Español 1° A — solo campus')
await nuevo.getByRole('button', { name: 'Crear curso' }).click()
await doc.locator('[data-curso]').first().waitFor()
await doc.locator('[data-curso]').first().click()
await doc.locator('[data-curso-detalle]').waitFor()
const mat = doc.locator('[data-nuevo-material]')
await mat.getByLabel('Título').fill('Video: los sustantivos')
await mat.getByLabel('Enlace del video').fill('https://www.youtube.com/watch?v=DEMO0000000')
await mat.getByRole('button', { name: 'Agregar material' }).click()
await doc.locator('[data-material][data-tipo-material="video"]').waitFor()
await mat.getByRole('tab', { name: 'PDF o imagen' }).or(mat.getByRole('button', { name: 'PDF o imagen' })).first().click()
await mat.getByLabel('Título').fill('Lectura en PDF')
await mat.locator('input[type=file]').setInputFiles({ name: 'lectura.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% Material de prueba EDUGRID\n%%EOF\n') })
await mat.getByRole('button', { name: 'Agregar material' }).click()
await doc.locator('[data-material][data-tipo-material="archivo"]').waitFor()
const nt = doc.locator('[data-nueva-tarea-curso]')
await nt.getByLabel('Título de la tarea').fill('Escribe 5 sustantivos')
await nt.getByLabel('Instrucciones').fill('Toma una foto de tu cuaderno con los 5 sustantivos.')
await nt.getByLabel('Fecha de entrega').fill(enUnaSemana)
await nt.locator('[data-formatos-entrega]').getByLabel('Archivo').uncheck()
await nt.getByRole('button', { name: 'Publicar tarea' }).click()
await doc.locator('[data-tarea-curso]').waitFor()
const cursoUrl = doc.url()
await doc.screenshot({ path: `${SALIDA}/b-docente-curso.png`, fullPage: true })
step('(b) La docente (solo campus) crea el curso, agrega un video, un PDF y una tarea')

// Alumna entrega
const al = await entrar('regina')
await al.locator('[data-curso]').first().click()
await al.locator('[data-curso-detalle]').waitFor()
await al.locator('[data-ver-material]').click()
await al.locator('[data-vista-material]').waitFor()
await al.locator('[data-tarea]').first().locator('[data-entregar-tarea]').click()
const dlg = al.getByRole('dialog', { name: 'Entregar tarea' })
await dlg.waitFor()
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
await dlg.locator('input[type=file]:not([capture])').setInputFiles({ name: 'cuaderno.png', mimeType: 'image/png', buffer: PNG })
await dlg.locator('[data-vista-previa="foto"] img').waitFor()
await dlg.locator('[data-enviar-entrega]').click()
await al.locator('[data-entrega-lista]').waitFor()
await al.getByRole('button', { name: 'Listo' }).click()
await al.locator('[data-estado-campus="entregada"]').waitFor()
step('(b) La alumna abre el PDF y entrega la tarea con foto')

// Docente califica
await doc.goto(cursoUrl)
await doc.locator('[data-calificar-tarea] a').click()
const modal = doc.locator('[data-tarea-detalle]')
await modal.locator('[data-calificacion-tarea]').fill('9.5')
await modal.getByLabel('Comentario (opcional)').fill('Muy bien.')
await modal.getByRole('button', { name: 'Guardar calificación' }).click()
await modal.getByText('Calificada: 9.5').waitFor()
await doc.screenshot({ path: `${SALIDA}/b-docente-califica.png` })
await doc.keyboard.press('Escape')
step('(b) La docente califica 9.5')

// (a) Lo que recibe el navegador
for (const [quien, page] of [['docente', doc], ['alumna', al]]) {
  const { status, body } = await datosDesde(page)
  if (status !== 200) fail(`(a) ${quien}: GET ${status}`)
  for (const t of GESTION) if (!Array.isArray(body[t]) || body[t].length) fail(`(a) ${quien}: ${t} no llegó vacío (${JSON.stringify(body[t])?.slice(0, 80)})`)
  if (body.courses.length !== 1 || body.courseMaterials.length !== 2) fail(`(a) ${quien}: faltan curso o materiales`)
  if (body.homework.length !== 1 || !body.homework[0].courseId) fail(`(a) ${quien}: tareas ${JSON.stringify(body.homework)}`)
  if (body.homeworkSubmissions[0]?.score !== 9.5) fail(`(a) ${quien}: la entrega calificada no llegó`)
  for (const t of ['groups', 'grades', 'subjects', 'teachers', 'assignments', 'students']) if (!body[t].length) fail(`(a) ${quien}: falta ${t}`)
  if (body.meta.bank || body.meta.cobro) fail(`(a) ${quien}: llegó banco o cobro`)
}
step(`(a) /api/datos en el navegador (docente y alumna): ${GESTION.length} tablas de gestión vacías; curso, 2 materiales, la tarea de curso con su entrega 9.5 y la referencia del aula`)

// ── (c) Familia: solo lectura
const fam = await entrar('marta', { width: 390, height: 844 })
await fam.locator('[data-curso]').first().click()
await fam.locator('[data-tarea-familia]').waitFor()
await fam.locator('[data-calificacion-familia]').filter({ hasText: '9.5' }).waitFor()
if ((await fam.locator('[data-entregar-tarea], [data-nuevo-material], [data-nueva-tarea-curso], [data-calificar-tarea]').count()) !== 0) fail('(c) la familia puede entregar o editar')
await fam.screenshot({ path: `${SALIDA}/c-familia-390.png`, fullPage: true })
step('(c) La familia ve el curso y la calificación 9.5, sin entregar ni editar')

// ── (d) Dirección: rutas de gestión bloqueadas y la API rechaza la gestión
const dir = await entrar('dir')
for (const ruta of ['/admin/alumnos', '/admin/calificaciones', '/docente/asistencia', '/pagos', '/facturacion', '/admin/bitacora', '/avisos', '/admin']) {
  await dir.goto(`${BASE}#${ruta}`)
  await dir.waitForURL(/#\/modulo\/campus$/)
  await dir.locator('[data-aviso-solo-campus]').waitFor()
}
await dir.screenshot({ path: `${SALIDA}/d-ruta-bloqueada.png` })
const cargo = await datosDesde(dir, { op: 'insert', tabla: 'charges', filas: [{ id: `ch-${sufijo}`, studentId: 'al-1', conceptId: 'x', amount: 100, dueDate: '2026-12-10', status: 'pendiente' }] })
if (cargo.status !== 403 || !/solo el campus/.test(cargo.body.error ?? '')) fail(`(d) cargo desde solo campus: ${cargo.status} ${JSON.stringify(cargo.body)}`)
const asis = await datosDesde(dir, { op: 'insert', tabla: 'attendance', filas: [{ id: `at-${sufijo}`, studentId: 'al-1', date: '2026-12-07', status: 'presente' }] })
if (asis.status !== 403) fail(`(d) asistencia desde solo campus: ${asis.status}`)
const dirDb = await datosDesde(dir)
if (dirDb.body.courses.length !== 1 || dirDb.body.charges.length || dirDb.body.attendance.length || dirDb.body.audit.length) fail('(d) la dirección recibe gestión')
step('(d) Dirección solo campus: 8 rutas de gestión → Campus con aviso; un cargo y una asistencia por la API → 403 (quedan en la bitácora); su GET trae el curso y nada de gestión')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 51: solo campus de punta a punta en verde.')
