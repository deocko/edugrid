// Mensaje 53 — interruptor «Campus virtual» de la demo pública, de punta a punta en el navegador (escritorio 1280 y
// celular 390, claro y oscuro):
//   (a) campus apagado = la demo de hoy: sin pestaña Campus y la ruta directa muestra la pantalla del candado;
//   (b) se prende desde el encabezado y en los 4 perfiles aparece Campus y el aula con los 3 cursos de muestra
//       (materiales, tarea y calificación de Regina), de consulta;
//   (c) se apaga y desaparece (otra vez el candado); «Restablecer datos demo» lo deja apagado;
//   (d) una escuela real con «Gestión escolar» no ve el interruptor ni la pestaña.
// Uso:
//   npm run build:servidor
//   PORT=3053 EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//   QA_URL=http://localhost:3053/ node scripts/e2e-mensaje-53.mjs
// Datos de prueba: la demo con personas ficticias y una escuela nueva con correo example.com.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3053/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m53'
mkdirSync(SALIDA, { recursive: true })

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
const browser = await chromium.launch()
const errors = []
const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const INICIO = { admin: /#\/admin$/, docente: /#\/docente$/, familia: /#\/familia$/, alumno: /#\/alumno$/ }

async function contexto(viewport, tema = 'claro') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await ctx.addInitScript((t) => {
    if (!localStorage.getItem('edugrid.idioma')) localStorage.setItem('edugrid.idioma', 'es')
    if (!localStorage.getItem('edugrid.tema')) localStorage.setItem('edugrid.tema', t)
  }, tema)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${viewport.width}: ${e.message}`))
  return { ctx, page }
}

const interruptor = (page) => page.locator('[data-interruptor-campus-demo]').getByRole('switch')
const estado = async (page) => page.locator('[data-interruptor-campus-demo]').getAttribute('data-interruptor-campus-demo')
const angosto = (page) => page.viewportSize().width < 1024

async function entrar(page, role) {
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  await page.waitForURL(INICIO[role])
  await page.locator('[data-interruptor-campus-demo]').waitFor()
}
async function salir(page) {
  if (page.viewportSize().width < 640) {
    await page.locator('[data-abrir-menu]').click()
    await page.locator('[data-salir-menu]').click()
  } else await page.locator('[data-salir-encabezado]').click()
  await page.waitForFunction(() => !location.hash.match(/#\/(admin|docente|familia|alumno)/))
}
/** ¿Hay pestaña Campus en el menú? Escritorio: barra lateral; celular: menú deslizable. */
async function hayPestana(page) {
  if (angosto(page)) {
    await page.locator('[data-abrir-menu]').click()
    const n = await page.locator('[data-menu-cajon] a[href$="#/modulo/campus"]:visible').count()
    await page.keyboard.press('Escape')
    return n > 0
  }
  return (await page.locator('aside a[href$="#/modulo/campus"]:visible').count()) > 0
}
async function rutaConCandado(page, role) {
  await page.goto(`${BASE}#/modulo/campus`)
  await page.locator('[data-campus-cerrado]').waitFor()
  if (await page.locator('[data-aula-virtual]').count()) fail(`${role}: con el campus apagado se ve el aula`)
}

async function recorrido(viewport, etiqueta) {
  const { ctx, page } = await contexto(viewport)
  // (a) Apagado = la demo de hoy
  await entrar(page, 'admin')
  if ((await estado(page)) !== 'desactivado') fail(`${etiqueta}: el interruptor debería empezar apagado`)
  if ((await interruptor(page).getAttribute('aria-checked')) !== 'false') fail(`${etiqueta}: aria-checked`)
  await page.locator('[data-interruptor-campus-demo]').getByText('Campus virtual: desactivado').waitFor()
  await page.locator('[data-interruptor-campus-demo]').getByText('Cambia la demo entre «Gestión escolar» y «Gestión escolar + campus virtual».').waitFor()
  if (await hayPestana(page)) fail(`${etiqueta}: pestaña Campus con el campus apagado`)
  await page.screenshot({ path: `${SALIDA}/${etiqueta}-1-apagado.png` })
  await rutaConCandado(page, 'admin')
  step(`${etiqueta}: campus apagado = la demo de hoy (sin pestaña, ruta directa con candado)`)

  // (b) Prendido en los 4 perfiles
  await page.goto(`${BASE}#/admin`)
  await interruptor(page).click()
  await page.locator('[data-interruptor-campus-demo="activado"]').getByText('Campus virtual: activado').waitFor()
  if (!(await hayPestana(page))) fail(`${etiqueta}: admin sin pestaña Campus con el campus prendido`)
  await page.screenshot({ path: `${SALIDA}/${etiqueta}-2-prendido.png` })
  await page.locator('[data-abrir-campus-demo]').click()
  await page.locator('[data-campus-producto="ambos"] [data-aula-virtual]').waitFor()
  await page.locator('[data-aviso-campus-demo]').waitFor()
  if ((await page.locator('[data-curso]').count()) !== 3) fail(`${etiqueta}: admin debería ver 3 cursos`)
  if (await page.locator('[data-nuevo-curso]').count()) fail(`${etiqueta}: en la demo no se crean cursos`)
  await page.screenshot({ path: `${SALIDA}/${etiqueta}-3-aula-admin.png`, fullPage: true })
  step(`${etiqueta}: administración prende el campus y ve el aula con 3 cursos de muestra`)

  for (const role of ['docente', 'familia', 'alumno']) {
    await salir(page)
    await entrar(page, role)
    if ((await estado(page)) !== 'activado') fail(`${etiqueta} ${role}: el interruptor debería seguir prendido en la sesión demo`)
    if (!(await hayPestana(page))) fail(`${etiqueta} ${role}: sin pestaña Campus`)
    await page.goto(`${BASE}#/modulo/campus`)
    await page.locator('[data-aula-virtual]').waitFor()
    if ((await page.locator('[data-curso]').count()) !== 3) fail(`${etiqueta} ${role}: debería ver 3 cursos`)
    await page.locator('[data-curso="cur-demo-espanol"]').click()
    await page.locator('[data-curso-detalle="cur-demo-espanol"]').waitFor()
    if ((await page.locator('[data-material]').count()) !== 2) fail(`${etiqueta} ${role}: 2 materiales en Español`)
    if (role === 'docente') {
      await page.locator('[data-tarea-curso]').getByText('4 de 4 entregaron').waitFor()
      if (await page.locator('[data-nuevo-material], [data-nueva-tarea-curso]').count()) fail(`${etiqueta}: en la demo no se agregan materiales ni tareas`)
      await page.locator('[data-calificar-tarea]').click()
      await page.getByRole('dialog').locator('[data-revision-campus-demo]').first().waitFor()
      await page.getByRole('dialog').getByText('Calificada: 9.5').waitFor()
      await page.screenshot({ path: `${SALIDA}/${etiqueta}-4-docente-calificaciones.png` })
      await page.keyboard.press('Escape')
    }
    if (role === 'familia') await page.locator('[data-calificacion-familia]').getByText('9.5').waitFor()
    if (role === 'alumno') {
      await page.locator('[data-estado-campus="calificada"]').first().waitFor()
      await page.getByText('Calificación: 9.5').first().waitFor()
      await page.goto(`${BASE}#/modulo/campus/curso/cur-demo-ciencias`)
      await page.locator('[data-estado-campus="pendiente"]').waitFor()
      await page.locator('[data-entrega-campus-demo]').waitFor()
      if (await page.locator('[data-entregar-tarea]').count()) fail(`${etiqueta}: en la demo no se entregan tareas del campus`)
    }
    await page.screenshot({ path: `${SALIDA}/${etiqueta}-5-curso-${role}.png`, fullPage: true })
    step(`${etiqueta}: ${role} ve la pestaña Campus, el aula y la calificación de muestra`)
  }

  // (c) Apagarlo dentro del aula: vuelve al inicio y desaparece
  await interruptor(page).click()
  await page.waitForURL(INICIO.alumno)
  if ((await estado(page)) !== 'desactivado') fail(`${etiqueta}: no se apagó`)
  if (await hayPestana(page)) fail(`${etiqueta}: la pestaña Campus sigue con el campus apagado`)
  await rutaConCandado(page, 'alumno')
  step(`${etiqueta}: al apagarlo desaparece la pestaña y la ruta vuelve al candado`)

  // Restablecer los datos demo deja el campus apagado
  await page.goto(`${BASE}#/alumno`)
  await interruptor(page).click()
  await page.locator('[data-interruptor-campus-demo="activado"]').waitFor()
  await salir(page)
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: 'Restablecer datos demo' }).click()
  await page.getByRole('button', { name: 'Sí, restablecer' }).click()
  await page.getByRole('status').getByText('los datos demo se restablecieron').waitFor()
  await page.locator('[data-demo-campus-linea]').getByText('prende el botón «Campus virtual»').waitFor()
  await page.screenshot({ path: `${SALIDA}/${etiqueta}-6-pagina-demo.png`, fullPage: true })
  await page.getByRole('button', { name: ENTRAR.familia }).click()
  await page.waitForURL(INICIO.familia)
  if ((await estado(page)) !== 'desactivado') fail(`${etiqueta}: después de restablecer, el campus debería estar apagado`)
  step(`${etiqueta}: «Restablecer datos demo» lo deja apagado; la página de la demo menciona el botón`)
  await ctx.close()

  // Oscuro: el interruptor se lee igual
  const oscuro = await contexto(viewport, 'oscuro')
  await entrar(oscuro.page, 'docente')
  await interruptor(oscuro.page).click()
  await oscuro.page.locator('[data-interruptor-campus-demo="activado"]').waitFor()
  await oscuro.page.screenshot({ path: `${SALIDA}/${etiqueta}-7-oscuro.png` })
  await interruptor(oscuro.page).click()
  await oscuro.ctx.close()
  step(`${etiqueta}: claro y oscuro`)
}

await recorrido({ width: 1280, height: 900 }, 'escritorio')
await recorrido({ width: 390, height: 844 }, 'celular')

// (d) Escuela real con «Gestión escolar»: ni interruptor ni pestaña
{
  const sufijo = Date.now().toString(36)
  const correo = `dir.m53.${sufijo}@example.com`
  const CLAVE = 'Campus-2026-ok'
  const reg = await api('cuenta/registro', { aceptaTerminos: true, producto: 'base', escuela: { nombre: `Colegio Base ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: 'Dirección (prueba)', correo, contrasena: CLAVE } })
  if (reg.status !== 201 || reg.body.escuela?.producto !== 'base') fail(`registro: ${JSON.stringify(reg.body)}`)
  const { ctx, page } = await contexto({ width: 1280, height: 900 })
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(CLAVE)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(/#\/admin$/)
  await page.getByRole('banner').waitFor()
  // Aunque este navegador tenga el campus de la demo prendido, una escuela real no lo ve.
  await page.evaluate(() => localStorage.setItem('edugrid.demo.campus', 'si'))
  await page.reload()
  await page.getByRole('banner').waitFor()
  await page.locator('aside').first().waitFor()
  if (await page.locator('[data-interruptor-campus-demo], [data-franja-demo]').count()) fail('escuela real: no debería ver el interruptor')
  if (await hayPestana(page)) fail('escuela real base: no debería ver Campus')
  await page.goto(`${BASE}#/modulo/campus`)
  await page.locator('[data-sin-campus]').waitFor()
  const s = await api('cuenta/sesion', undefined, reg.body.token)
  if (s.body.escuela?.producto !== 'base') fail(`escuela real: producto ${s.body.escuela?.producto}`)
  await ctx.close()
  step('escuela real «Gestión escolar»: sin interruptor ni pestaña; su producto sigue en «base»')
}

await browser.close()
if (errors.length) fail(`Errores en la página:\n${errors.join('\n')}`)
console.log('Mensaje 53 e2e: todo en verde')
