// Mensaje 52 — escuela con SOLO el campus, de cero a un aula funcionando, solo con «Usuarios del campus» y la
// pestaña Campus (sin tocar gestión). Corre dos veces, con una escuela nueva cada vez: escritorio (1280) y celular (390).
//   grupo → materia → docente (con su materia y grupo) → alumna → familia (vinculada) → invitaciones →
//   la docente crea curso y tarea → la alumna entrega → la docente califica → la familia ve la calificación.
//   Además: las rutas de gestión (Alumnado, Docentes, Familias, Ciclos y grupos) siguen cerradas.
// Uso:
//   npm run build:servidor
//   PORT=3052 EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//   QA_URL=http://localhost:3052/ node scripts/e2e-mensaje-52.mjs
// Todo con datos de prueba: correos example.com y contraseñas inventadas.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3052/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m52'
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
const CLAVE = 'Campus-2026-ok'
const browser = await chromium.launch()
const errors = []

async function recorrido(viewport, etiqueta) {
  const sufijo = `${etiqueta}${Date.now().toString(36)}`
  const correo = (q) => `${q}.m52.${sufijo}@example.com`
  const reg = await api('cuenta/registro', { aceptaTerminos: true, producto: 'campus', escuela: { nombre: `Colegio Campus ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: correo('contacto') }, admin: { nombre: 'Dirección (prueba)', correo: correo('dir'), contrasena: CLAVE } })
  if (reg.status !== 201 || reg.body.escuela?.producto !== 'campus') fail(`registro: ${JSON.stringify(reg.body)}`)

  const nueva = async () => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
    await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${etiqueta}: ${e.message}`))
    return page
  }
  const entrar = async (q, perfil) => {
    const page = await nueva()
    await page.goto(`${BASE}#/iniciar-sesion`)
    await page.getByLabel('Correo electrónico').fill(correo(q))
    await page.getByLabel('Contraseña').fill(CLAVE)
    await page.getByRole('button', { name: 'Entrar' }).click()
    if (perfil) await page.getByRole('button').filter({ hasText: perfil }).first().click()
    await page.waitForURL(/#\/modulo\/campus$/)
    await page.locator('[data-campus-producto="campus"] [data-aula-virtual]').waitFor()
    return page
  }
  const aceptar = async (href, q) => {
    const token = decodeURIComponent(String(href).split('/invitacion/')[1] ?? '')
    if (!token) fail(`${etiqueta}: sin liga para ${q}`)
    const ac = await api('cuenta/aceptar', { token, contrasena: CLAVE, aceptaTerminos: true })
    if (ac.status !== 200) fail(`${etiqueta}: aceptar ${q}: ${JSON.stringify(ac.body)}`)
  }
  const modal = (page) => page.getByRole('dialog')
  const guardarEn = async (page, boton) => {
    await modal(page).getByRole('button', { name: boton, exact: true }).click()
    await page.locator('[data-aviso-usuarios]').waitFor()
  }

  // ── Dirección: de la pestaña Campus a «Usuarios del campus»
  const dir = await entrar('dir')
  await dir.getByRole('link', { name: 'Usuarios del campus' }).first().click()
  await dir.waitForURL(/#\/admin\/usuarios-campus$/)
  const u = dir.locator('[data-usuarios-campus]')
  await u.waitFor()
  const tab = (n) => dir.getByRole('tab', { name: n }).click()

  // Grupo
  await tab('Grupos')
  await dir.getByRole('button', { name: 'Crear grupo' }).click()
  await modal(dir).getByLabel('Grado').selectOption({ label: '2° de primaria' })
  await modal(dir).getByLabel('Nombre del grupo').fill('B')
  await guardarEn(dir, 'Crear grupo')
  await dir.locator('[data-grupo]').filter({ hasText: '2° de primaria B' }).waitFor()

  // Materia
  await tab('Materias')
  await dir.getByRole('button', { name: 'Crear materia' }).click()
  await modal(dir).getByLabel('Nombre de la materia').fill('Robótica')
  await modal(dir).getByLabel('Nivel').selectOption({ label: 'Primaria' })
  await guardarEn(dir, 'Crear materia')
  await dir.locator('[data-materia]').filter({ hasText: 'Robótica' }).waitFor()

  // Docente con su materia y grupo (sin correo no se guarda)
  await tab('Docentes')
  await dir.getByRole('button', { name: 'Registrar docente' }).click()
  const fd = modal(dir)
  await fd.getByLabel('Nombre(s)').fill('Lucía')
  await fd.getByLabel('Apellidos').fill('Prueba Campus')
  await fd.getByRole('button', { name: 'Registrar docente', exact: true }).click()
  await fd.getByText('Escribe su correo').waitFor()
  await fd.getByLabel('Correo').fill(correo('lucia'))
  await fd.locator('[data-imparte-materia]').filter({ hasText: 'Robótica' }).getByLabel('2° de primaria B').check()
  await dir.screenshot({ path: `${SALIDA}/${etiqueta}-1-docente.png` })
  await guardarEn(dir, 'Registrar docente')
  await dir.locator('[data-docente] [data-imparte]').filter({ hasText: 'Robótica · 2° de primaria B' }).waitFor()
  await aceptar(await dir.locator('[data-resultado-invitaciones]').locator(`[data-liga-invitacion="${correo('lucia')}"]`).getAttribute('href'), 'lucia')

  // Alumna (sin grupo no se guarda)
  await tab('Alumnado')
  await dir.getByRole('button', { name: 'Inscribir alumna o alumno' }).click()
  const fa = modal(dir)
  await fa.getByLabel('Nombre(s)').fill('Sofía')
  await fa.getByLabel('Apellidos').fill('Prueba Campus')
  await fa.getByRole('button', { name: 'Inscribir alumna o alumno', exact: true }).click()
  await fa.getByText('Elige el grupo').waitFor()
  await fa.getByLabel('Grupo').selectOption({ label: '2° de primaria B' })
  await guardarEn(dir, 'Inscribir alumna o alumno')
  await dir.locator('[data-alumno]').filter({ hasText: 'Sofía Prueba Campus' }).waitFor()

  // Familia vinculada: su invitación y la de su hija van juntas al mismo correo
  await tab('Familias')
  await dir.getByRole('button', { name: 'Dar de alta familia' }).click()
  const ff = modal(dir)
  await ff.getByLabel('Nombre(s)').fill('Elena')
  await ff.getByLabel('Apellidos').fill('Prueba Campus')
  await ff.getByLabel('Teléfono celular').fill('5587654321')
  await ff.getByLabel('Correo').fill(correo('elena'))
  await ff.getByLabel(/Sofía Prueba Campus/).check()
  await ff.getByRole('checkbox', { name: /aviso de privacidad/ }).check()
  await guardarEn(dir, 'Dar de alta')
  await dir.locator('[data-familia]').filter({ hasText: 'Sofía' }).waitFor()
  const invitaciones = dir.locator('[data-resultado-invitaciones] [data-invitacion]')
  if ((await invitaciones.count()) !== 2) fail(`${etiqueta}: se esperaban 2 invitaciones (familia y alumna), hay ${await invitaciones.count()}`)
  await dir.screenshot({ path: `${SALIDA}/${etiqueta}-2-familia.png`, fullPage: true })
  await aceptar(await dir.locator('[data-resultado-invitaciones]').locator(`[data-liga-invitacion="${correo('elena')}"]`).first().getAttribute('href'), 'elena')
  step(`${etiqueta}: la dirección crea grupo, materia, docente (con su materia y grupo), alumna y familia desde «Usuarios del campus»; sin correo o sin grupo no se guarda; invitaciones aceptadas`)

  // Gestión sigue cerrada
  for (const ruta of ['/admin/alumnos', '/admin/docentes', '/admin/familias', '/admin/escuela']) {
    await dir.goto(`${BASE}#${ruta}`)
    await dir.waitForURL(/#\/modulo\/campus$/)
    await dir.locator('[data-aviso-solo-campus]').waitFor()
  }
  step(`${etiqueta}: Alumnado, Docentes, Familias y Ciclos y grupos siguen cerrados (van al Campus con aviso)`)

  // ── Docente: curso y tarea
  const doc = await entrar('lucia')
  const nuevo = doc.locator('[data-nuevo-curso]')
  await nuevo.getByLabel('Materia y grupo').selectOption({ label: 'Robótica · 2° de primaria B' })
  await nuevo.getByRole('button', { name: 'Crear curso' }).click()
  await doc.locator('[data-curso]').first().click()
  await doc.locator('[data-curso-detalle]').waitFor()
  const nt = doc.locator('[data-nueva-tarea-curso]')
  await nt.getByLabel('Título de la tarea').fill('Arma un circuito')
  await nt.getByLabel('Instrucciones').fill('Toma una foto de tu circuito.')
  await nt.getByLabel('Fecha de entrega').fill(enUnaSemana)
  await nt.locator('[data-formatos-entrega]').getByLabel('Archivo').uncheck()
  await nt.getByRole('button', { name: 'Publicar tarea' }).click()
  await doc.locator('[data-tarea-curso]').waitFor()
  const cursoUrl = doc.url()
  step(`${etiqueta}: la docente crea el curso de Robótica 2° B y deja una tarea`)

  // ── Alumna (misma cuenta que su familia, perfil de estudiante): entrega con foto
  const al = await entrar('elena', 'Sofía')
  await al.locator('[data-curso]').first().click()
  await al.locator('[data-curso-detalle]').waitFor()
  await al.locator('[data-tarea]').first().locator('[data-entregar-tarea]').click()
  const dlg = al.getByRole('dialog', { name: 'Entregar tarea' })
  await dlg.waitFor()
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
  await dlg.locator('input[type=file]:not([capture])').setInputFiles({ name: 'circuito.png', mimeType: 'image/png', buffer: PNG })
  await dlg.locator('[data-vista-previa="foto"] img').waitFor()
  await dlg.locator('[data-enviar-entrega]').click()
  await al.locator('[data-entrega-lista]').waitFor()
  await al.getByRole('button', { name: 'Listo' }).click()
  await al.locator('[data-estado-campus="entregada"]').waitFor()
  step(`${etiqueta}: la alumna entra con el correo de su familia (perfil de estudiante) y entrega con foto`)

  // ── Docente califica
  await doc.goto(cursoUrl)
  await doc.locator('[data-calificar-tarea] a').click()
  const cal = doc.locator('[data-tarea-detalle]')
  await cal.locator('[data-calificacion-tarea]').fill('10')
  await cal.getByRole('button', { name: 'Guardar calificación' }).click()
  await cal.getByText('Calificada: 10').waitFor()
  await doc.keyboard.press('Escape')
  step(`${etiqueta}: la docente califica 10`)

  // ── Familia: solo lectura
  const fam = await entrar('elena', 'Elena')
  await fam.locator('[data-curso]').first().click()
  await fam.locator('[data-tarea-familia]').waitFor()
  await fam.locator('[data-calificacion-familia]').filter({ hasText: '10' }).waitFor()
  if ((await fam.locator('[data-entregar-tarea], [data-nuevo-material], [data-nueva-tarea-curso], [data-calificar-tarea]').count()) !== 0) fail(`${etiqueta}: la familia puede entregar o editar`)
  await fam.screenshot({ path: `${SALIDA}/${etiqueta}-3-familia-calificacion.png`, fullPage: true })
  step(`${etiqueta}: la familia ve el curso y la calificación 10, sin entregar ni editar`)
  await Promise.all([dir, doc, al, fam].map((p) => p.context().close()))
}

await recorrido({ width: 1280, height: 900 }, 'escritorio')
await recorrido({ width: 390, height: 844 }, 'celular')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 52: solo campus de cero a un aula funcionando, en escritorio y a 390 px, en verde.')
