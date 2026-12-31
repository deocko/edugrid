// Mensaje 41, de punta a punta en el navegador (Colegio Demo con servidor y base en memoria):
//   (a) la maestra o el maestro crea una tarea con formatos foto y audio; la alumna entrega una foto y la familia
//       entrega un audio grabado en el navegador; la maestra ve ambas, marca una revisada con comentario y la alumna lo ve.
//   (b) la subida rechaza un archivo mayor al tope y un tipo no permitido, en el navegador y en el servidor.
//   (c) el botón de accesibilidad abre el panel, cambia el tamaño de letra y el contraste alto, recarga y siguen;
//       /accesibilidad carga con la declaración y el contacto; el botón no tapa la barra inferior del celular.
//   (d) ninguna página visible usa las formas no incluyentes de la Parte B.4.
// Uso:
//   npm run build:servidor
//   PORT=3041 npm run servidor
//   QA_URL=http://localhost:3041/ node scripts/e2e-mensaje-41.mjs
// El micrófono es el falso de Chromium (--use-fake-device-for-media-stream): no graba nada real.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3041/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m41'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const api = async (ruta, cuerpo) => {
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) } : {})
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}

// ── Personas del Colegio Demo: una persona docente con grupo, una alumna o alumno de ese grupo y su familia.
const db = (await api('datos')).body
const asignacion = db.assignments.find((a) => db.students.some((s) => s.groupId === a.groupId && s.guardianIds.length > 0 && s.status !== 'baja'))
const docente = db.teachers.find((t) => t.id === asignacion.teacherId)
const alumno = db.students.find((s) => s.groupId === asignacion.groupId && s.guardianIds.length > 0 && s.status !== 'baja')
const tutor = db.guardians.find((g) => g.id === alumno.guardianIds[0])
const S = {
  docente: { role: 'docente', personId: docente.id, name: `${docente.firstName} ${docente.lastName}` },
  alumno: { role: 'alumno', personId: alumno.id, name: `${alumno.firstName} ${alumno.lastName}` },
  familia: { role: 'familia', personId: tutor.id, name: `${tutor.firstName} ${tutor.lastName}` },
}

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
const errors = []
const nueva = async (quien, viewport = { width: 1280, height: 900 }, extra = {}) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, permissions: ['microphone', 'camera'], ...extra })
  await ctx.addInitScript(
    ([s, clave]) => {
      if (location.protocol === 'about:') return
      if (!sessionStorage.getItem(clave)) {
        if (s) localStorage.setItem('edugrid.demo.sesion', s)
        localStorage.setItem('edugrid.idioma', 'es')
        sessionStorage.setItem(clave, '1')
      }
    },
    [quien ? JSON.stringify(S[quien]) : '', `m41.${quien ?? 'publico'}`],
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${quien}: ${e.message}`))
  return page
}
const ir = async (p, ruta) => {
  // Recarga completa: así cada visita trae los datos del servidor (no la copia de la pestaña).
  await p.goto('about:blank')
  await p.goto(`${BASE}#${ruta}`)
  await p.locator('main').first().waitFor()
}

// PNG de 2×2 (válido) y un JPEG «falso» (texto con extensión .png).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
const titulo = `Maqueta del volcán (prueba ${Date.now().toString(36)})`

// ── (a) La persona docente crea la tarea con formatos foto y audio.
const doc = await nueva('docente')
await ir(doc, '/docente/tareas')
await doc.getByLabel('Grupo y materia').selectOption(asignacion.id)
await doc.getByLabel('Título').fill(titulo)
await doc.getByLabel('Instrucciones').fill('Toma una foto de tu maqueta o explica en un audio cómo la hiciste.')
await doc.getByLabel('Fecha de entrega').fill('30/11/2026')
const formatos = doc.locator('[data-formatos-entrega]')
await formatos.getByLabel('Texto').uncheck()
await formatos.getByLabel('Foto').check()
await formatos.getByLabel('Audio').check()
// Sin ningún formato no se publica.
await formatos.getByLabel('Foto').uncheck()
await formatos.getByLabel('Audio').uncheck()
await doc.getByRole('button', { name: 'Publicar tarea' }).click()
await doc.getByText('Marca al menos un formato de entrega.').waitFor()
await formatos.getByLabel('Foto').check()
await formatos.getByLabel('Audio').check()
await doc.getByRole('button', { name: 'Publicar tarea' }).click()
const filaDocente = doc.locator('[data-tarea-docente]', { hasText: titulo })
await filaDocente.waitFor()
const tareaId = await filaDocente.getAttribute('data-tarea-docente')
if (!(await filaDocente.innerText()).includes('Se entrega como: foto, audio')) fail('La tarea no muestra sus formatos')
step(`La persona docente creó «${titulo}» con formatos foto y audio (no se publica sin formato)`)

// ── La alumna o el alumno entrega una foto (con vista previa y «Cambiar»).
const al = await nueva('alumno')
await ir(al, '/alumno/tareas')
const tareaAl = al.locator(`[data-tarea="${tareaId}"]`).first()
await tareaAl.waitFor()
if ((await tareaAl.locator('[data-estado-tarea]').getAttribute('data-estado-tarea')) !== 'pendiente') fail('La tarea nueva no aparece «Por entregar»')
await tareaAl.locator(`[data-entregar-tarea="${tareaId}"]`).click()
const dlg = al.getByRole('dialog', { name: 'Entregar tarea' })
await dlg.waitFor()
const opciones = await dlg.locator('fieldset label').allInnerTexts()
if (opciones.map((x) => x.trim()).join(',') !== 'Foto,Audio') fail(`El diálogo ofrece formatos de más o de menos: ${opciones}`)
await dlg.locator('[data-que-se-pide]').filter({ hasText: 'foto' }).waitFor()
// (b) en el navegador: tipo no permitido y archivo con contenido falso.
const galeria = dlg.locator('input[type=file]:not([capture])')
await galeria.setInputFiles({ name: 'programa.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ-no-es-foto') })
await dlg.locator('[data-error-entrega]').filter({ hasText: 'no se acepta como foto' }).waitFor()
await galeria.setInputFiles({ name: 'falsa.png', mimeType: 'image/png', buffer: Buffer.from('esto no es una imagen') })
await dlg.locator('[data-error-entrega]').filter({ hasText: 'no corresponde a su tipo' }).waitFor()
step('El navegador rechaza un tipo no permitido (.exe) y una «foto» cuyo contenido no es imagen')
await galeria.setInputFiles({ name: 'maqueta.png', mimeType: 'image/png', buffer: PNG })
await dlg.locator('[data-vista-previa="foto"] img').waitFor()
await dlg.locator('[data-cambiar-archivo]').click()
await galeria.setInputFiles({ name: 'maqueta.png', mimeType: 'image/png', buffer: PNG })
await dlg.locator('[data-vista-previa="foto"] img').waitFor()
await al.screenshot({ path: `${SALIDA}/01-alumna-vista-previa-foto.png` })
await dlg.locator('[data-enviar-entrega]').click()
await al.locator('[data-entrega-lista]').waitFor()
await al.getByRole('button', { name: 'Listo' }).click()
step('La alumna o el alumno entregó una foto (vista previa, «Cambiar» y envío)')

// ── (b) Audio mayor al tope (11 MB) en el navegador.
const famAudio = await nueva('familia', { width: 390, height: 844 }, { isMobile: true, hasTouch: true })
await ir(famAudio, `/familia/hijo/${alumno.id}?vista=tareas`)
const tareaFam = famAudio.locator(`[data-tarea="${tareaId}"]`)
await tareaFam.waitFor()
await tareaFam.locator(`[data-entregar-tarea="${tareaId}"]`).click()
const dlgF = famAudio.getByRole('dialog', { name: 'Entregar tarea' })
await dlgF.getByText('Audio', { exact: true }).click()
const grande = Buffer.alloc(11 * 1024 * 1024)
Buffer.from([0x1a, 0x45, 0xdf, 0xa3]).copy(grande)
await dlgF.locator('input[type=file]').setInputFiles({ name: 'audio-largo.webm', mimeType: 'audio/webm', buffer: grande })
await dlgF.locator('[data-error-entrega]').filter({ hasText: 'pesa 11.0 MB y el máximo para audio es 10.0 MB' }).waitFor()
step('El navegador rechaza un audio de 11 MB (tope 10 MB) con mensaje claro')

// ── La familia graba un audio en el navegador y lo entrega por su hija o hijo.
await dlgF.locator('[data-grabar="audio"]').click()
await dlgF.locator('[data-detener-grabacion]').waitFor()
await famAudio.waitForTimeout(2200)
await dlgF.locator('[data-detener-grabacion]').click()
await dlgF.locator('[data-vista-previa="audio"] audio').waitFor({ timeout: 15000 })
await famAudio.screenshot({ path: `${SALIDA}/02-familia-vista-previa-audio-movil.png` })
await dlgF.locator('[data-enviar-entrega]').click()
await famAudio.locator('[data-entrega-lista]').waitFor({ timeout: 20000 })
await famAudio.getByRole('button', { name: 'Listo' }).click()
const ultimaF = tareaFam.locator('[data-ultima-entrega]')
await ultimaF.waitFor()
if (!(await ultimaF.innerText()).includes('(familia)')) fail('No quedó registrado que entregó la familia')
step('La familia grabó un audio y lo entregó en nombre de su hija o hijo (queda «(familia)»)')

// ── (b) En el servidor: tope y tipo, aunque alguien se salte el navegador.
const como = { rol: 'alumno', persona: alumno.id, nombre: S.alumno.name }
const r1 = await api('cuenta/tarea-archivo-iniciar', { como, tareaId, alumnoId: alumno.id, formato: 'foto', tipo: 'image/png', tamano: 6 * 1024 * 1024, nombre: 'grande.png' })
if (r1.status !== 413) fail(`El servidor aceptó una foto de 6 MB (${r1.status})`)
const r2 = await api('cuenta/tarea-archivo-iniciar', { como, tareaId, alumnoId: alumno.id, formato: 'foto', tipo: 'application/x-msdownload', tamano: 100, nombre: 'x.exe' })
if (r2.status !== 400) fail(`El servidor aceptó un .exe como foto (${r2.status})`)
const r3 = await api('cuenta/tarea-archivo-iniciar', { como, tareaId, alumnoId: alumno.id, formato: 'video', tipo: 'video/webm', tamano: 1000, nombre: 'x.webm' })
if (r3.status !== 400) fail(`El servidor aceptó un formato que la tarea no pide (${r3.status})`)
const falso = await api('cuenta/tarea-archivo-iniciar', { como, tareaId, alumnoId: alumno.id, formato: 'foto', tipo: 'image/jpeg', tamano: 20, nombre: 'falsa.jpg' })
await api('cuenta/tarea-archivo-parte', { como, id: falso.body.id, indice: 0, datos: Buffer.from('no soy una foto jpeg').toString('base64') })
const r4 = await api('cuenta/tarea-entregar', { como, tareaId, alumnoId: alumno.id, formato: 'foto', adjuntoId: falso.body.id, hoy: '2026-11-24' })
if (r4.status !== 400 || !String(r4.body.error).includes('no corresponde')) fail(`El servidor aceptó una foto con contenido falso (${r4.status})`)
const r5 = await api('datos', { op: 'insert', tabla: 'homeworkSubmissions', filas: [{ id: 'colada' }] })
if (r5.status !== 403) fail('/api/datos dejó escribir una entrega directo')
step('El servidor rechaza foto de 6 MB (413), .exe (400), formato no pedido (400), firma falsa (400) y escritura directa (403)')

// ── La persona docente ve las dos entregas, revisa la foto con comentario.
await ir(doc, '/docente/tareas')
const fila2 = doc.locator(`[data-tarea-docente="${tareaId}"]`)
await fila2.locator('[data-conteo-entregas]').filter({ hasText: '1 de' }).waitFor()
await fila2.locator(`[data-ver-entregas="${tareaId}"] a`).click()
// Mensaje 86: las entregas se revisan en la pantalla de la tarea.
const lista = doc.locator(`[data-tarea-detalle="${tareaId}"]`)
const ent = lista.locator('[data-entrega-revision]')
await ent.first().waitFor()
// Una sola alumna o alumno: se ve su última entrega (audio de la familia); la foto queda en el historial de la versión 1.
const textoEnt = await ent.first().innerText()
if (!textoEnt.includes('Audio') || !textoEnt.includes('su familia') || !textoEnt.includes('versión 2')) fail(`La lista de entregas no muestra la última entrega de la familia: ${textoEnt}`)
await ent.first().locator('[data-ver-entrega]').click()
await ent.first().locator('[data-vista-entrega="audio"] audio').waitFor()
await ent.first().getByLabel('Comentario (opcional)').fill('¡Muy buena explicación! Revisa la parte del cráter.')
await ent.first().locator('[data-marcar-revisada]').click()
await ent.first().getByText('Revisada', { exact: true }).waitFor()
await doc.screenshot({ path: `${SALIDA}/03-docente-revision.png` })
step('La persona docente abre la entrega (audio de la familia, versión 2) y la marca revisada con comentario')
// Las versiones quedan en el historial con fecha y hora; la versión 1 (la foto) también se puede abrir.
const db2 = (await api('datos')).body
const versiones = db2.homeworkSubmissions.filter((e) => e.homeworkId === tareaId && e.studentId === alumno.id).sort((a, b) => a.version - b.version)
if (versiones.length !== 2 || versiones[0].kind !== 'foto' || versiones[0].submittedBy.role !== 'alumno' || versiones[1].kind !== 'audio' || versiones[1].submittedBy.role !== 'familia')
  fail(`Historial inesperado: ${JSON.stringify(versiones.map((v) => [v.version, v.kind, v.submittedBy.role]))}`)
const foto = await api(`cuenta/tarea-archivo?id=${versiones[0].id}&parte=0&rol=docente&persona=${docente.id}&nombre=x`)
if (foto.status !== 200 || !foto.body.tipo.startsWith('image/jpeg')) fail('La persona docente no pudo abrir la foto (versión 1)')
const extrano = await api(`cuenta/tarea-archivo?id=${versiones[0].id}&parte=0&rol=familia&persona=nadie&nombre=x`)
if (extrano.status !== 403) fail('Una persona ajena pudo abrir la entrega')
step('Historial: versión 1 foto (alumna o alumno) y versión 2 audio (familia); la foto se reduce a JPEG; una persona ajena no la abre (403)')

// ── La alumna o el alumno ve el estado y el comentario.
await ir(al, '/alumno/tareas')
const entregada = al.locator(`[data-tarea="${tareaId}"]`).filter({ has: al.locator('[data-comentario-revision]') })
await entregada.waitFor()
if ((await entregada.locator('[data-estado-tarea]').getAttribute('data-estado-tarea')) !== 'revisada') fail('La alumna o el alumno no ve «Revisada»')
if (!(await entregada.locator('[data-comentario-revision]').innerText()).includes('Muy buena explicación')) fail('No se ve el comentario')
await al.screenshot({ path: `${SALIDA}/04-alumna-revisada.png`, fullPage: true })
step('La alumna o el alumno ve «Revisada» y el comentario en «Mis tareas»')

// ── La familia también lo ve.
await ir(famAudio, `/familia/hijo/${alumno.id}?vista=tareas`)
await famAudio.locator(`[data-tarea="${tareaId}"] [data-comentario-revision]`).waitFor()
step('La familia ve el estado y el comentario')

// ── Tareas de antes (sin formatos) siguen viéndose: «Se entrega en clase», sin botón de entregar.
const base = db2.homework.find((h) => h.groupId === alumno.groupId)
const vieja = { ...base, id: `hw-vieja-${Date.now()}`, title: 'Tarea de antes (sin formatos)', dueDate: '2026-11-30' }
delete vieja.formats
delete vieja.closed
const alta = await api('datos', { op: 'insert', tabla: 'homework', filas: [vieja] })
if (alta.status !== 200) fail(`No se pudo crear la tarea sin formatos: ${alta.status} ${JSON.stringify(alta.body)}`)
{
  await ir(al, '/alumno/tareas')
  const v = al.locator(`[data-tarea="${vieja.id}"]`)
  await v.waitFor()
  if ((await v.locator('[data-entregar-tarea]').count()) !== 0) fail('Una tarea sin formatos ofrece entrega en línea')
  step('Una tarea sin formatos se sigue viendo y se entrega en clase')
}

// ── (c) Accesibilidad: botón en una página pública, panel, opciones y recarga.
const pub = await nueva(null, { width: 1280, height: 900 })
await ir(pub, '/')
const boton = pub.locator('[data-boton-accesibilidad]')
await boton.waitFor()
if ((await boton.getAttribute('aria-label')) !== 'Opciones de accesibilidad') fail('El botón no tiene etiqueta accesible')
await boton.focus()
await pub.keyboard.press('Enter')
const panel = pub.getByRole('dialog', { name: 'Accesibilidad' })
await panel.waitFor()
if ((await boton.getAttribute('aria-expanded')) !== 'true') fail('El botón no dice que está abierto')
await panel.getByText('Muy grande', { exact: true }).click()
await panel.getByRole('switch', { name: 'Contraste alto' }).click()
await panel.getByRole('switch', { name: 'Subrayar enlaces' }).click()
await panel.getByRole('switch', { name: 'Reducir movimiento' }).click()
await panel.getByRole('switch', { name: 'Resaltar el foco del teclado' }).click()
const estadoHtml = () => pub.evaluate(() => ({ clases: document.documentElement.className, letra: getComputedStyle(document.documentElement).fontSize, fondo: getComputedStyle(document.body).backgroundColor }))
let h = await estadoHtml()
for (const c of ['a11y-letra-muy-grande', 'a11y-contraste', 'a11y-subrayar', 'a11y-sin-movimiento', 'a11y-foco', 'dark']) if (!h.clases.includes(c)) fail(`Falta la clase ${c}: ${h.clases}`)
if (h.letra !== '20px') fail(`La letra no creció: ${h.letra}`)
if (h.fondo !== 'rgb(0, 0, 0)') fail(`El contraste alto no puso fondo negro: ${h.fondo}`)
await pub.screenshot({ path: `${SALIDA}/05-panel-accesibilidad.png` })
await pub.keyboard.press('Escape')
await panel.waitFor({ state: 'hidden' })
if (!(await boton.evaluate((b) => b === document.activeElement))) fail('Escape no devolvió el foco al botón')
await pub.reload()
await pub.locator('[data-boton-accesibilidad]').waitFor()
h = await estadoHtml()
if (!h.clases.includes('a11y-letra-muy-grande') || !h.clases.includes('a11y-contraste') || h.letra !== '20px') fail(`Las opciones no siguieron al recargar: ${h.clases}`)
step('Panel con teclado: letra muy grande, contraste alto y las otras 3 opciones; Escape devuelve el foco; siguen al recargar')

// /accesibilidad, enlazada desde el pie.
await pub.locator('footer').getByRole('link', { name: 'Accesibilidad' }).click()
await pub.locator('[data-titulo-accesibilidad]').waitFor()
if (!(await pub.locator('[data-compromiso-accesibilidad]').innerText()).includes('WCAG) 2.2 en su nivel AA')) fail('Falta la declaración WCAG 2.2 AA')
if (!(await pub.locator('[data-contacto-accesibilidad]').innerText()).includes('[CORREO]')) fail('Falta el contacto')
await pub.screenshot({ path: `${SALIDA}/06-pagina-accesibilidad-contraste.png`, fullPage: true })
// Restablecer deja todo como estaba.
await pub.locator('[data-boton-accesibilidad]').click()
await pub.getByRole('dialog', { name: 'Accesibilidad' }).getByRole('button', { name: 'Restablecer' }).click()
h = await estadoHtml()
if (h.clases.includes('a11y-') || h.letra !== '16px') fail(`Restablecer no quitó las opciones: ${h.clases}`)
step('/accesibilidad carga desde el pie con la declaración (WCAG 2.2 AA) y el contacto; «Restablecer» quita todo')

// En el celular, dentro de la app, ya no hay flotante (Mensaje 50): el acceso es el ícono del encabezado.
const movil = await nueva('alumno', { width: 390, height: 844 }, { isMobile: true, hasTouch: true })
await ir(movil, '/alumno/tareas')
await movil.locator('header [data-boton-accesibilidad="barra"]').waitFor()
if ((await movil.locator('[data-boton-accesibilidad="flotante"]').count()) !== 0) fail('Dentro de la app sigue el botón flotante')
await movil.screenshot({ path: `${SALIDA}/07-boton-sobre-barra-movil.png` })
step('En el celular, dentro de la app, el acceso está en el encabezado y no tapa la barra inferior')

// ── (d) Lenguaje incluyente: ninguna página visible usa las formas de la Parte B.4.
const PROHIBIDAS = [
  /(?<!las alumnas(,| y) )\blos alumnos\b/i,
  /\blos padres\b/i,
  /(?<!las maestras y )\blos maestros\b/i,
  /(?<!(las niñas,|las niñas y) )\blos niños\b/i,
  /(?<!las y )\blos docentes\b/i,
  /(?<!(la maestra o|la maestra y|tu maestra o|su maestra o) )\bel maestro\b/i,
  /\bel padre de familia\b/i,
]
const RUTAS = {
  null: ['/', '/demo', '/iniciar-sesion', '/registro-escuela', '/accesibilidad', '/modulo/academico', '/modulo/comunicacion', '/modulo/control-escolar', '/modulo/administracion'],
  docente: ['/docente', '/docente/tareas', '/docente/asistencia', '/docente/calificaciones', '/avisos', '/mas'],
  alumno: ['/alumno', '/alumno/tareas', '/alumno/calificaciones', '/mas'],
  familia: ['/familia', `/familia/hijo/${alumno.id}?vista=tareas`, '/familia/pagos', '/mas'],
  admin: ['/admin', '/admin/alumnos', '/admin/docentes', '/admin/familias', '/admin/ajustes', '/admin/configuracion'],
}
S.admin = { role: 'admin', personId: db.staff[0].id, name: db.staff[0].name }
const hallazgos = []
for (const [quien, rutas] of Object.entries(RUTAS)) {
  const p = await nueva(quien === 'null' ? null : quien)
  for (const r of rutas) {
    await p.goto(`${BASE}#${r}`)
    await p.waitForTimeout(600)
    const texto = await p.evaluate(() => document.body.innerText)
    for (const re of PROHIBIDAS) {
      const m = texto.match(re)
      if (m) hallazgos.push(`${quien} ${r}: «…${texto.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}…»`)
    }
  }
  await p.context().close()
}
if (hallazgos.length) fail(`Textos no incluyentes:\n${hallazgos.join('\n')}`)
step(`Ninguna de ${Object.values(RUTAS).flat().length} páginas visibles usa las formas no incluyentes de la Parte B.4`)

if (errors.length) fail(`Errores en la página:\n${errors.join('\n')}`)
await browser.close()
console.log('\nMensaje 41: todo en verde.')
