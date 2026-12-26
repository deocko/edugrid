// Mensaje 47 — Campus virtual, Fase 1 (aula virtual), de punta a punta en el navegador con cuentas reales:
//   (a) la docente crea un curso, agrega un video (enlace), un PDF y una tarea con fecha de entrega (solo foto);
//   (b) la alumna ve su curso, abre el material y entrega la tarea con una foto;
//   (c) la docente califica la entrega y la calificación aparece en Calificaciones (control escolar);
//   (d) la familia ve el curso, la tarea y la calificación, sin botón para entregar ni formularios;
//   (e) otra escuela no ve el curso y la demo pública no tiene campus (ni pestaña ni contenido).
// Uso:
//   npm run build:servidor
//   PORT=3047 EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//   QA_URL=http://localhost:3047/ node scripts/e2e-mensaje-47.mjs
// Todo con datos de prueba: dos escuelas nuevas por corrida, correos example.com y contraseñas inventadas.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3047/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m47'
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

// ── Preparación por la API (lo que la dirección hace en Alumnado y Docentes): dos escuelas de prueba.
const sufijo = Date.now().toString(36)
const CLAVE = 'Campus-2026-ok'
const registrar = async (nombre, correo) => {
  // Mensaje 48: el campus se contrata; estas escuelas de prueba eligen gestión + campus («ambos»).
  const r = await api('cuenta/registro', { aceptaTerminos: true, producto: 'ambos', escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: 'Dirección (prueba)', correo, contrasena: CLAVE } })
  if (r.status !== 201) fail(`registro ${nombre}: ${JSON.stringify(r.body)}`)
  return r.body
}
const correo = (q) => `${q}.m47.${sufijo}@example.com`
const A = await registrar(`Colegio Campus A ${sufijo} (prueba)`, correo('dir-a'))
const B = await registrar(`Colegio Campus B ${sufijo} (prueba)`, correo('dir-b'))
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
const r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'teachers', filas: [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba Campus', email: correo('ana'), phone: '', specialty: 'Español', active: true }] },
  { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }] },
  { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba Campus', relation: 'Madre', email: correo('marta'), phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
  { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba Campus', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${sufijo}` }] },
] }, A.token)
if (r.status !== 200) fail(`datos: ${JSON.stringify(r.body)}`)
for (const [tipo, referencia, q] of [['docente', 't-ana', 'ana'], ['alumno', 'al-1', 'regina'], ['familia', 'tu-1', 'marta']]) {
  const inv = await api('cuenta/invitar', { personas: [{ tipo, referencia, correo: correo(q), nombre: q }] }, A.token)
  const liga = inv.body.resultados?.[0]?.liga
  if (!liga) fail(`invitación ${q}: ${JSON.stringify(inv.body)}`)
  const ac = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: CLAVE, aceptaTerminos: true })
  if (ac.status !== 200) fail(`aceptar ${q}: ${JSON.stringify(ac.body)}`)
}
step('Dos escuelas de prueba; en la A, una docente, una alumna y su mamá con cuenta (invitación aceptada)')

const browser = await chromium.launch()
const errors = []
const nueva = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (q, inicio, viewport) => {
  const page = await nueva(viewport)
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo(q))
  await page.getByLabel('Contraseña').fill(CLAVE)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(inicio)
  return page
}
const menu = async (page) => {
  await page.locator('aside nav').first().waitFor()
  return page.locator('aside nav a[href^="#/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
}

// ── (a) Docente
const doc = await entrar('ana', /#\/docente$/)
if (!(await menu(doc)).includes('/modulo/campus')) fail('(a) la docente no ve la pestaña Campus')
await doc.locator('aside nav a[href="#/modulo/campus"]').first().click()
await doc.locator('[data-aula-virtual]').waitFor()
const nuevo = doc.locator('[data-nuevo-curso]')
await nuevo.getByLabel('Nombre del curso').fill('Español 1° A — lecturas')
await nuevo.getByRole('button', { name: 'Crear curso' }).click()
await doc.locator('[data-curso]').first().waitFor()
await doc.locator('[data-curso]').first().click()
await doc.locator('[data-curso-detalle]').waitFor()
const mat = doc.locator('[data-nuevo-material]')
await mat.getByLabel('Título').fill('Video: los sustantivos')
await mat.getByLabel('Enlace del video').fill('http://ejemplo.invalid/video')
await mat.getByRole('button', { name: 'Agregar material' }).click()
await mat.getByText('Pega el enlace del video').waitFor()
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
await doc.screenshot({ path: `${SALIDA}/a-docente-curso.png`, fullPage: true })
step('(a) La docente crea el curso, agrega un video por enlace (rechaza http), un PDF y una tarea solo con foto y fecha')

// ── (b) Alumna
const al = await entrar('regina', /#\/alumno$/)
if (!(await menu(al)).includes('/modulo/campus')) fail('(b) la alumna no ve la pestaña Campus')
await al.goto(`${BASE}#/modulo/campus`)
await al.locator('[data-curso]').first().click()
await al.locator('[data-curso-detalle]').waitFor()
const enlace = al.locator('[data-abrir-video]')
if ((await enlace.getAttribute('href')) !== 'https://www.youtube.com/watch?v=DEMO0000000' || (await enlace.getAttribute('target')) !== '_blank') fail('(b) el video no abre su enlace externo')
await al.locator('[data-ver-material]').click()
await al.locator('[data-vista-material]').waitFor()
if ((await al.locator('[data-nuevo-material], [data-nueva-tarea-curso]').count()) !== 0) fail('(b) la alumna ve formularios de docente')
const tareaAl = al.locator('[data-tarea]').first()
if ((await al.locator('[data-estado-campus]').first().getAttribute('data-estado-campus')) !== 'pendiente') fail('(b) la tarea no aparece pendiente')
await tareaAl.locator('[data-entregar-tarea]').click()
const dlg = al.getByRole('dialog', { name: 'Entregar tarea' })
await dlg.waitFor()
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
await dlg.locator('input[type=file]:not([capture])').setInputFiles({ name: 'cuaderno.png', mimeType: 'image/png', buffer: PNG })
await dlg.locator('[data-vista-previa="foto"] img').waitFor()
await dlg.locator('[data-enviar-entrega]').click()
await al.locator('[data-entrega-lista]').waitFor()
await al.getByRole('button', { name: 'Listo' }).click()
await al.locator('[data-estado-campus="entregada"]').waitFor()
await al.screenshot({ path: `${SALIDA}/b-alumna-entrego.png`, fullPage: true })
// La misma tarea está en «Mis tareas» (no hay dos sistemas de tareas).
await al.goto(`${BASE}#/alumno/tareas`)
await al.getByText('Escribe 5 sustantivos').first().waitFor()
step('(b) La alumna ve su curso, abre el PDF, el video enlaza afuera y entrega con foto; la tarea también está en «Mis tareas»')

// ── (c) Docente califica → control escolar
await doc.goto(cursoUrl)
await doc.locator('[data-calificar-tarea] a').click()
// Mensaje 86: se califica en la pantalla de la tarea.
const modal = doc.locator('[data-tarea-detalle]')
await modal.locator('[data-calificacion-tarea]').fill('12')
await modal.getByRole('button', { name: 'Guardar calificación' }).click()
await modal.getByText('entre 5 y 10').waitFor()
await modal.locator('[data-calificacion-tarea]').fill('9.5')
await modal.getByLabel('Comentario (opcional)').fill('Muy bien, buena letra.')
await modal.getByRole('button', { name: 'Guardar calificación' }).click()
await modal.getByText('Calificada: 9.5').waitFor()
await doc.screenshot({ path: `${SALIDA}/c-docente-califica.png` })
await doc.goto(`${BASE}#/docente/calificaciones`)
await doc.locator('[data-promedio-campus="al-1"]').filter({ hasText: '9.5' }).waitFor()
await doc.locator('[data-usar-campus]').click()
if ((await doc.locator('#cal-al-1').inputValue()) !== '9.5') fail('(c) «Usar promedio del campus» no puso 9.5')
await doc.screenshot({ path: `${SALIDA}/c-control-escolar.png` })
step('(c) La docente califica 9.5 (rechaza 12) y en Calificaciones aparece «Campus: 9.5 · 1 tarea calificada» y se puede usar')

// ── (d) Familia: solo lectura
const fam = await entrar('marta', /#\/familia$/, { width: 390, height: 844 })
await fam.goto(`${BASE}#/modulo/campus`)
await fam.locator('[data-curso]').first().click()
await fam.locator('[data-tarea-familia]').waitFor()
await fam.locator('[data-calificacion-familia]').filter({ hasText: '9.5' }).waitFor()
if ((await fam.locator('[data-entregar-tarea], [data-nuevo-material], [data-nueva-tarea-curso], [data-calificar-tarea]').count()) !== 0) fail('(d) la familia puede entregar o editar')
await fam.screenshot({ path: `${SALIDA}/d-familia-390.png`, fullPage: true })
step('(d) La familia ve el curso, la tarea calificada con 9.5 y el comentario; sin entregar ni editar')

// ── (e) Otra escuela y la demo pública
const pB = await nueva()
await pB.goto(`${BASE}#/iniciar-sesion`)
await pB.getByLabel('Correo electrónico').fill(correo('dir-b'))
await pB.getByLabel('Contraseña').fill(CLAVE)
await pB.getByRole('button', { name: 'Entrar' }).click()
await pB.waitForURL(/#\/admin$/)
await pB.goto(`${BASE}#/modulo/campus`)
await pB.locator('[data-aula-virtual]').waitFor()
if ((await pB.locator('[data-curso]').count()) !== 0) fail('(e) la escuela B ve cursos de la A')
await pB.goto(cursoUrl.replace(/^.*#/, `${BASE}#`))
await pB.getByText('No encontramos este curso').waitFor()
const demo = await nueva()
await demo.addInitScript(() => sessionStorage.getItem('m47') || (localStorage.setItem('edugrid.demo.sesion', JSON.stringify({ role: 'docente', personId: 't14', name: 'Carmen Escobedo Salinas' })), sessionStorage.setItem('m47', '1')))
await demo.goto(`${BASE}#/docente`)
if ((await menu(demo)).includes('/modulo/campus')) fail('(e) la demo pública muestra la pestaña Campus')
await demo.goto(`${BASE}#/modulo/campus`)
await demo.locator('[data-campus-cerrado]').waitFor()
await demo.screenshot({ path: `${SALIDA}/e-demo-cerrado.png` })
step('(e) La escuela B no ve el curso (ni por su dirección); la demo pública no tiene pestaña Campus y el aula dice que es solo para la escuela')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 47: aula virtual de punta a punta en verde.')
