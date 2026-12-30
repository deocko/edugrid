// Mensaje 16 (subdominio propio por escuela: <subdominio>.edugrid.mx), de punta a punta en el navegador.
// En localhost y vistas previas la escuela se elige con ?escuela=<subdominio> (en *.edugrid.mx se lee del host).
// Uso (servidor recién arrancado, base vacía en memoria, para que «san-angel» esté libre):
//      npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-16.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m16'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const NOMBRE = 'Colegio San Ángel'
const ADMIN_A = { nombre: 'Dirección San Ángel (prueba)', correo: `dir.sanangel.${sufijo}@example.com`, contrasena: 'SanAngel-2026-ok' }
const ADMIN_B = { nombre: 'Dirección San Ángel 2 (prueba)', correo: `dir.sanangel2.${sufijo}@example.com`, contrasena: 'SanAngel2-2026-ok' }

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => undefined)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const url = (escuela, ruta = escuela ? '/' : '/iniciar-sesion') => `${BASE}${escuela ? `?escuela=${encodeURIComponent(escuela)}` : ''}#${ruta}`

/** Wizard completo; devuelve el subdominio que quedó en el campo. */
const registrar = async (page, admin, { esperado, escribir } = {}) => {
  await page.goto(url(null, '/registro-escuela'))
  await page.getByLabel('Nombre de la escuela').fill(NOMBRE)
  const campo = page.getByLabel('Dirección de tu escuela')
  if (escribir) await campo.fill(escribir)
  if (esperado) {
    await page.waitForFunction((v) => document.querySelector('[data-campo-subdominio] input')?.value === v, esperado, { timeout: 5000 }).catch(async () => fail(`El wizard propuso «${await campo.inputValue()}» y se esperaba «${esperado}»`))
  }
  await page.locator('[data-subdominio-libre]').waitFor()
  await page.getByLabel('Primaria').check()
  await page.getByLabel('Correo de contacto de la escuela').fill(`contacto.${sufijo}@example.com`)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByText('Paso 2 de 4 · Administración').waitFor()
  await page.getByLabel('Tu nombre').fill(admin.nombre)
  await page.getByLabel('Tu correo').fill(admin.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(admin.contrasena)
  await page.getByLabel('Confirma la contraseña').fill(admin.contrasena)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('button', { name: 'Lo hago después' }).click()
  await page.getByText('Paso 4 de 4 · Resumen').waitFor()
  await page.getByRole('checkbox', { name: /He leído y acepto/ }).check()
  await page.getByRole('button', { name: 'Crear mi escuela' }).click()
  await page.locator('[data-escuela-creada]').waitFor()
}

// 1. «Colegio San Ángel» propone san-angel y termina mostrando su dirección con botón de copiar
const a = await nuevaPagina()
await registrar(a, ADMIN_A, { esperado: 'san-angel' })
const texto = await a.locator('[data-escuela-creada]').innerText()
if (!texto.includes('Tu escuela ya tiene su dirección: https://san-angel.edugrid.mx')) fail(`Pantalla de éxito: ${texto}`)
await a.getByRole('button', { name: 'Copiar la dirección' }).click()
await a.getByRole('button', { name: 'Copiar la dirección' }).getByText(/Copiado|Selecciónalo y cópialo/).waitFor()
const copiado = await a.evaluate(() => navigator.clipboard.readText().catch(() => null))
if (copiado !== null && copiado !== 'https://san-angel.edugrid.mx') fail(`Se copió «${copiado}»`)
await a.screenshot({ path: `${SALIDA}/1-exito-san-angel.png`, fullPage: true })
step('«Colegio San Ángel» propone san-angel; al crear muestra «Tu escuela ya tiene su dirección: https://san-angel.edugrid.mx» y «Copiar dirección»')

// 2. Otra escuela con el mismo nombre propone san-angel-2; escribir san-angel da el mensaje exacto y la sugerencia
const b = await nuevaPagina()
await b.goto(url(null, '/registro-escuela'))
await b.getByLabel('Nombre de la escuela').fill(NOMBRE)
await b.waitForFunction(() => document.querySelector('[data-campo-subdominio] input')?.value === 'san-angel-2', null, { timeout: 5000 }).catch(() => fail('La segunda escuela no propuso san-angel-2'))
await b.getByLabel('Dirección de tu escuela').fill('san-angel')
await b.locator('[data-subdominio-error]').getByText('Ese subdominio ya está en uso, elige otro.', { exact: true }).waitFor()
await b.getByRole('button', { name: 'Usar san-angel-2' }).waitFor()
await b.screenshot({ path: `${SALIDA}/2-ocupado.png`, fullPage: true })
await b.getByLabel('Primaria').check()
await b.getByLabel('Correo de contacto de la escuela').fill(`contacto.${sufijo}@example.com`)
await b.getByRole('button', { name: 'Siguiente' }).click()
await b.getByRole('alert').getByText('Ese subdominio ya está en uso, elige otro.').waitFor()
await b.getByRole('button', { name: 'Usar san-angel-2' }).click()
step('La segunda «Colegio San Ángel» propone san-angel-2; «san-angel» se rechaza con «Ese subdominio ya está en uso, elige otro.» y ofrece san-angel-2')
await registrar(b, ADMIN_B, { esperado: 'san-angel-2' })
if (!(await b.locator('[data-escuela-creada]').innerText()).includes('https://san-angel-2.edugrid.mx')) fail('La segunda escuela no quedó en san-angel-2')
step('La segunda escuela queda en https://san-angel-2.edugrid.mx')

// 3. ?escuela=san-angel: «Entrar a Colegio San Ángel», correo ajeno con error exacto, el administrador entra
const l = await nuevaPagina({ width: 390, height: 844 })
await l.goto(url('san-angel'))
await l.getByRole('heading', { name: `Entrar a ${NOMBRE}` }).waitFor()
await l.screenshot({ path: `${SALIDA}/3-login-fijado-movil.png`, fullPage: true })
await l.getByLabel('Correo electrónico').fill(ADMIN_B.correo)
await l.getByLabel('Contraseña').fill(ADMIN_B.contrasena)
await l.getByRole('button', { name: 'Entrar' }).click()
await l.getByRole('alert').getByText('El correo o la contraseña no son correctos para esta escuela.', { exact: true }).waitFor()
if ((await l.content()).includes('san-angel-2')) fail('El error deja ver otra escuela')
step('?escuela=san-angel muestra «Entrar a Colegio San Ángel»; un correo de otra escuela recibe «El correo o la contraseña no son correctos para esta escuela.»')
await l.getByLabel('Correo electrónico').fill(ADMIN_A.correo)
await l.getByLabel('Contraseña').fill(ADMIN_A.contrasena)
await l.getByRole('button', { name: 'Entrar' }).click()
await l.waitForURL(/#\/admin$/)
step('El administrador de San Ángel entra desde su dirección')

// 4. Subdominio que no existe
const n = await nuevaPagina()
await n.goto(url('escuela-que-no-existe'))
await n.getByText('Esta escuela no existe. Revisa la dirección o entra por edugrid.mx.').waitFor()
if ((await n.getByRole('link', { name: 'edugrid.mx' }).getAttribute('href')) !== 'https://edugrid.mx') fail('Falta el enlace a https://edugrid.mx')
await n.screenshot({ path: `${SALIDA}/4-no-existe.png`, fullPage: true })
step('?escuela=escuela-que-no-existe muestra «Esta escuela no existe…» con enlace a https://edugrid.mx')

// 5. Sin ?escuela= todo sigue como antes
await n.goto(url(null))
await n.getByRole('heading', { name: 'Inicia sesión' }).waitFor()
await n.getByRole('link', { name: 'Registrar escuela' }).waitFor()
await n.getByRole('link', { name: 'Ver demo' }).waitFor()
step('Sin ?escuela= la pantalla de inicio es la de siempre')

// 6. Configuración › General: ver, copiar y cambiar la dirección
await l.goto(url('san-angel', '/admin/configuracion'))
const general = l.locator('[data-direccion-escuela]')
await general.getByText('Dirección de tu escuela: https://san-angel.edugrid.mx').waitFor()
await general.getByRole('button', { name: 'Copiar la dirección de la escuela' }).waitFor()
await general.getByRole('button', { name: 'Cambiar dirección' }).click()
await general.getByText('Al cambiarlo, la dirección anterior dejará de funcionar.').waitFor()
await general.getByLabel('Nueva dirección').fill('san-angel-2')
await general.locator('[data-subdominio-error]').getByText('Ese subdominio ya está en uso, elige otro.').waitFor()
await general.getByLabel('Nueva dirección').fill('san-angel-centro')
await general.locator('[data-subdominio-libre]').waitFor()
await l.screenshot({ path: `${SALIDA}/5-configuracion-cambiar.png`, fullPage: true })
await general.getByRole('button', { name: 'Guardar dirección' }).click()
await general.getByText('Dirección de tu escuela: https://san-angel-centro.edugrid.mx').waitFor()
step('Configuración muestra la dirección con «Copiar», avisa que la anterior dejará de funcionar y la cambia a san-angel-centro')
const r = await nuevaPagina()
await r.goto(url('san-angel-centro'))
await r.getByRole('heading', { name: `Entrar a ${NOMBRE}` }).waitFor()
await r.goto(url('san-angel'))
await r.reload()
await r.getByText('Esta escuela no existe.', { exact: false }).waitFor()
step('Al recargar con ?escuela=san-angel-centro entra a San Ángel; la dirección anterior ya no existe')

// 7. Logo centrado en el celular, a la izquierda en escritorio
const centro = async (page) => page.evaluate(() => {
  const el = document.querySelector('a[aria-label^="EDUGRID"]').getBoundingClientRect()
  return { centro: el.left + el.width / 2, izquierda: el.left, ancho: window.innerWidth }
})
const m = await nuevaPagina({ width: 390, height: 844 })
await m.goto(url(null))
const cm = await centro(m)
if (Math.abs(cm.centro - cm.ancho / 2) > 2) fail(`Logo no centrado en móvil: ${JSON.stringify(cm)}`)
await m.screenshot({ path: `${SALIDA}/6-logo-movil.png` })
const d = await nuevaPagina()
await d.goto(url(null))
const cd = await centro(d)
if (Math.abs(cd.centro - cd.ancho / 2) < 50) fail(`El logo se centró en escritorio: ${JSON.stringify(cd)}`)
step('El logo de EDUGRID queda centrado en el celular y a la izquierda en escritorio')

// 8. La demo y la salud del servidor
const salud = await (await fetch(new URL('api/salud', BASE))).json()
console.log(`  /api/salud: ${JSON.stringify(salud)}`)
await d.goto(url(null, '/demo'))
await d.getByRole('heading').first().waitFor()
step('La demo abre igual que antes')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 16: todo correcto.')
