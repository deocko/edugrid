// Mensaje 23: casilla de términos, páginas /terminos y /aviso-privacidad, switch ES/EN en el acceso
// y reCAPTCHA en modo demo (sin VITE_RECAPTCHA_SITE_KEY no se carga Google ni se bloquea nada).
// Uso (servidor con la app construida SIN VITE_RECAPTCHA_SITE_KEY y sin RECAPTCHA_SECRET):
//      npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-23.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
// Con QA_RECAPTCHA=falso (app construida con VITE_RECAPTCHA_SITE_KEY=<cualquier texto>) además revisa el modo
// con llave: el script de Google se sustituye por uno falso y se comprueba el sello y que el token viaja.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m23'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Términos (prueba)', correo: `dir.terminos.${sufijo}@example.com`, contrasena: 'Terminos-2026-ok' }
const TEXTO = 'He leído y acepto los términos y condiciones y el aviso de privacidad'

const CON_LLAVE = process.env.QA_RECAPTCHA === 'falso'
// Script falso de Google (solo con QA_RECAPTCHA=falso): define grecaptcha y pinta un sello como el real.
const STUB = `window.grecaptcha = { ready: (cb) => cb(), execute: (k, o) => Promise.resolve('token-falso-' + o.action) };
  const b = document.createElement('div'); b.className = 'grecaptcha-badge'; b.textContent = 'reCAPTCHA';
  b.style.cssText = 'position:fixed;right:14px;bottom:14px;width:70px;height:60px;background:#fff;box-shadow:0 0 5px gray;z-index:2000;display:grid;place-items:center;font:10px sans-serif';
  document.body.appendChild(b);`

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const google = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  if (CON_LLAVE) await page.route(/www\.google\.com\/recaptcha\/api\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: STUB }))
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => { if (/google\.com\/recaptcha|gstatic\.com\/recaptcha/.test(r.url())) google.push(r.url()) })
  return page
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const casilla = (page) => page.getByRole('checkbox', { name: /He leído y acepto|I have read and accept/ })

/** Wizard hasta el paso 4 (Resumen). */
const hastaResumen = async (page, admin = ADMIN) => {
  await page.goto(`${BASE}#/registro-escuela`)
  await page.getByLabel('Nombre de la escuela').fill(`Colegio Términos ${sufijo}`)
  await page.locator('[data-subdominio-libre]').waitFor()
  await page.getByLabel('Primaria').check()
  await page.getByLabel('Correo de contacto de la escuela').fill(`contacto.terminos.${sufijo}@example.com`)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByText('Paso 2 de 4 · Administración').waitFor()
  await page.getByLabel('Tu nombre').fill(admin.nombre)
  await page.getByLabel('Tu correo').fill(admin.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(admin.contrasena)
  await page.getByLabel('Confirma la contraseña').fill(admin.contrasena)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await page.getByRole('button', { name: 'Lo hago después' }).click()
  await page.getByText('Paso 4 de 4 · Resumen').waitFor()
}

// (a) La casilla bloquea la creación; el servidor rechaza el registro sin aceptación
const p = await nuevaPagina()
let registros = 0
p.on('request', (r) => { if (r.url().includes('/api/cuenta/registro')) registros++ })
await hastaResumen(p)
const label = p.locator('[data-aceptar-terminos]')
if ((await label.innerText()).replace(/\s+/g, ' ').trim() !== TEXTO) fail(`Texto de la casilla: «${await label.innerText()}»`)
// La casilla va arriba del botón «Crear mi escuela».
const [cajaY, botonY] = await Promise.all([label.boundingBox(), p.getByRole('button', { name: 'Crear mi escuela' }).boundingBox()])
if (!(cajaY && botonY && cajaY.y < botonY.y)) fail('La casilla no está arriba de «Crear mi escuela»')
if (await casilla(p).isChecked()) fail('La casilla no debe venir marcada')
await p.screenshot({ path: `${SALIDA}/registro-resumen-casilla.png`, fullPage: true })
await p.getByRole('button', { name: 'Crear mi escuela' }).click()
await p.getByRole('alert').getByText('Para continuar, marca que aceptas los términos y condiciones y el aviso de privacidad.').waitFor()
await p.waitForTimeout(300)
if (registros !== 0) fail('Sin marcar la casilla se mandó el registro al servidor')
if (await p.locator('[data-escuela-creada]').count()) fail('Se creó la escuela sin aceptar')
await p.screenshot({ path: `${SALIDA}/registro-sin-aceptar.png`, fullPage: true })
const sinFlag = await api('cuenta/registro', { escuela: { nombre: `Colegio Sin Flag ${sufijo}`, niveles: ['primaria'], correoContacto: `c.sinflag.${sufijo}@example.com` }, admin: { nombre: 'Dirección sin flag', correo: `dir.sinflag.${sufijo}@example.com`, contrasena: 'SinFlag-2026-ok' } })
if (sinFlag.status !== 400 || !/términos/.test(sinFlag.body.error)) fail(`El servidor aceptó un registro sin aceptación: ${sinFlag.status} ${JSON.stringify(sinFlag.body)}`)
const falso = await api('cuenta/registro', { aceptaTerminos: 'si', escuela: { nombre: `Colegio Sin Flag ${sufijo}`, niveles: ['primaria'], correoContacto: `c.sinflag.${sufijo}@example.com` }, admin: { nombre: 'Dirección sin flag', correo: `dir.sinflag.${sufijo}@example.com`, contrasena: 'SinFlag-2026-ok' } })
if (falso.status !== 400) fail('El servidor aceptó aceptaTerminos distinto de true')
step('(a) sin la casilla, «Crear mi escuela» no manda nada y avisa; el servidor rechaza el registro sin aceptación (400)')

// (b) Las ligas de la casilla abren /terminos y /aviso-privacidad (en otra pestaña, sin perder el wizard)
for (const [nombre, ruta, titulo] of [['términos y condiciones', '/terminos', 'Términos y condiciones'], ['aviso de privacidad', '/aviso-privacidad', 'Aviso de privacidad']]) {
  const liga = label.getByRole('link', { name: nombre, exact: true })
  if ((await liga.getAttribute('href')) !== `#${ruta}`) fail(`La liga «${nombre}» apunta a ${await liga.getAttribute('href')}`)
  const [nueva] = await Promise.all([p.context().waitForEvent('page'), liga.click()])
  await nueva.waitForLoadState()
  if (!nueva.url().endsWith(`#${ruta}`)) fail(`«${nombre}» abrió ${nueva.url()}`)
  await nueva.locator('[data-titulo-acceso]').getByText(titulo).waitFor()
  await nueva.locator('[data-borrador-legal]').getByText('BORRADOR — pendiente de revisión legal').waitFor()
  const texto = await nueva.locator('[data-documento-legal]').innerText()
  for (const marcador of ['[RAZÓN SOCIAL]', '[DOMICILIO]', '[CORREO]', '[TELÉFONO]']) if (!texto.includes(marcador)) fail(`${ruta} no tiene ${marcador}`)
  const version = await nueva.locator('[data-version-terminos]').getAttribute('data-version-terminos')
  if (!version || !texto.includes(`Versión ${version}`)) fail(`${ruta} no muestra la versión`)
  if (ruta === '/aviso-privacidad') for (const s of ['Responsable', 'Datos que recabamos', 'Para qué usamos tus datos', 'Transferencias', 'Derechos ARCO']) if (!texto.includes(s)) fail(`El aviso no tiene la sección «${s}»`)
  await nueva.screenshot({ path: `${SALIDA}${ruta}.png`, fullPage: true })
  await nueva.close()
}
if (!(await p.getByText('Paso 4 de 4 · Resumen').isVisible())) fail('El wizard se perdió al abrir las ligas')
step('(b) «términos y condiciones» abre /terminos y «aviso de privacidad» abre /aviso-privacidad: borrador visible, marcadores y versión')

// (d) Modo demo: sin VITE_RECAPTCHA_SITE_KEY no se carga Google y el registro pasa
await casilla(p).check()
await p.getByRole('button', { name: 'Crear mi escuela' }).click()
await p.locator('[data-escuela-creada]').waitFor()
// D2: el botón de copiar la dirección dice lo mismo en su etiqueta y en su nombre accesible, en los dos idiomas.
const copiar = (n) => p.locator('[data-escuela-creada]').getByRole('button', { name: n, exact: true })
await copiar('Copiar la dirección').waitFor()
await p.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' }).click()
await copiar('Copy address').waitFor()
if ((await copiar('Copy address').innerText()).trim() !== 'Copy address') fail(`D2: la etiqueta del botón dice «${await copiar('Copy address').innerText()}»`)
await p.screenshot({ path: `${SALIDA}/d2-copy-address-en.png`, fullPage: true })
await p.locator('[data-tema-acceso]').getByRole('switch', { name: 'English' }).click()
await copiar('Copiar la dirección').waitFor()
step('D2: en inglés el botón de copiar se llama y dice «Copy address» (en español, «Copiar la dirección» y «Copiar dirección»)')
if (!CON_LLAVE) {
  if (google.length) fail(`Se cargó reCAPTCHA sin llave: ${google.join(', ')}`)
  if (await p.locator('.grecaptcha-badge').count()) fail('Apareció el sello de reCAPTCHA sin llave')
  step('(d) modo demo: sin VITE_RECAPTCHA_SITE_KEY no se carga el script de Google, no aparece el sello y la escuela se crea')
}

// (e) Invitación con cuenta nueva: pide la casilla y no acepta sin ella
await p.getByRole('button', { name: 'Entrar a mi escuela' }).click()
await p.waitForURL(/#\/admin$/)
const token = await p.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? '{}').token)
if (!token) fail('No se encontró la sesión del administrador')
await api('datos', { op: 'insert', tabla: 'teachers', filas: [{ id: `t-${sufijo}`, firstName: 'Tere', lastName: 'Mina', email: `tere.${sufijo}@example.com`, phone: '', specialty: 'Español', active: true }] }, token)
const inv = await api('cuenta/invitar', { personas: [{ tipo: 'docente', referencia: `t-${sufijo}`, correo: `tere.${sufijo}@example.com`, nombre: 'Tere Mina' }] }, token)
const liga = inv.body.resultados?.[0]?.liga
if (!liga) fail(`La invitación no trae liga en modo demo: ${JSON.stringify(inv.body)}`)
const tokInv = liga.split('#/invitacion/')[1]
const d = await nuevaPagina({ width: 390, height: 844 })
let aceptar = 0
d.on('request', (r) => { if (r.url().includes('/api/cuenta/aceptar')) aceptar++ })
await d.goto(`${BASE}#/invitacion/${tokInv}`)
await d.getByLabel('Crea tu contraseña').fill('Docente-M23-ok')
await d.getByLabel('Confirma tu contraseña').fill('Docente-M23-ok')
if ((await d.locator('[data-aceptar-terminos]').innerText()).replace(/\s+/g, ' ').trim() !== TEXTO) fail('La invitación no muestra la casilla con el texto exacto')
await d.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
await d.getByRole('alert').getByText('Para continuar, marca que aceptas').waitFor()
await d.waitForTimeout(300)
if (aceptar !== 0) fail('Sin la casilla se mandó la aceptación al servidor')
await d.screenshot({ path: `${SALIDA}/invitacion-sin-aceptar-390.png`, fullPage: true })
const sinFlagInv = await api('cuenta/aceptar', { token: decodeURIComponent(tokInv), contrasena: 'Docente-M23-ok' })
if (sinFlagInv.status !== 400 || !/términos/.test(sinFlagInv.body.error)) fail(`El servidor aceptó la invitación sin términos: ${sinFlagInv.status}`)
await casilla(d).check()
await d.getByRole('button', { name: 'Crear contraseña y entrar' }).click()
await d.waitForURL(/#\/docente$/)
if (!CON_LLAVE && google.length) fail('Se cargó reCAPTCHA en la invitación sin llave')
// Una segunda invitación al mismo correo (cuenta ya activa) no pide la casilla.
await api('datos', { op: 'insert', tabla: 'teachers', filas: [{ id: `t2-${sufijo}`, firstName: 'Admin', lastName: 'Dos', email: ADMIN.correo, phone: '', specialty: 'Arte', active: true }] }, token)
const inv2 = await api('cuenta/invitar', { personas: [{ tipo: 'docente', referencia: `t2-${sufijo}`, correo: ADMIN.correo, nombre: 'Admin Dos' }] }, token)
const liga2 = inv2.body.resultados?.[0]?.liga
if (liga2) {
  const d2 = await nuevaPagina()
  await d2.goto(`${BASE}#/invitacion/${liga2.split('#/invitacion/')[1]}`)
  await d2.getByLabel('Tu contraseña').waitFor()
  if (await d2.locator('[data-aceptar-terminos]').count()) fail('Con cuenta activa no se debe pedir la casilla')
  step('    con cuenta ya activa la invitación no pide la casilla')
}
step('(e) la invitación con cuenta nueva pide la casilla, no manda nada sin ella, el servidor la exige (400) y con ella entra')

// (f) Solo con QA_RECAPTCHA=falso: con llave pública se carga reCAPTCHA, el sello se ve abajo a la derecha
// en registro e invitación, y cada envío lleva el token de grecaptcha.execute.
if (CON_LLAVE) {
  const f = await nuevaPagina()
  const cuerpos = []
  f.on('request', (r) => { if (/\/api\/cuenta\/(registro|aceptar)$/.test(r.url())) cuerpos.push(JSON.parse(r.postData() ?? '{}')) })
  const otro = { nombre: 'Dirección Captcha (prueba)', correo: `dir.captcha.${sufijo}@example.com`, contrasena: 'Captcha-2026-ok' }
  await hastaResumen(f, otro)
  const sello = f.locator('.grecaptcha-badge')
  await sello.waitFor()
  const caja = await sello.boundingBox()
  if (!(caja && caja.x > 1000 && caja.y > 700) || !(await sello.isVisible())) fail('El sello no está visible abajo a la derecha')
  await f.screenshot({ path: `${SALIDA}/registro-con-sello.png` })
  await casilla(f).check()
  await f.getByRole('button', { name: 'Crear mi escuela' }).click()
  await f.locator('[data-escuela-creada]').waitFor()
  if (cuerpos[0]?.recaptcha !== 'token-falso-registro' || cuerpos[0]?.aceptaTerminos !== true) fail(`El registro no llevó el token: ${JSON.stringify(cuerpos[0])}`)
  await f.goto(`${BASE}#/iniciar-sesion`)
  await f.getByRole('button', { name: 'Entrar' }).waitFor()
  if (await sello.isVisible()) fail('El sello sigue visible fuera del registro y la invitación')
  step('(f) con llave: se carga reCAPTCHA, el sello se ve abajo a la derecha en el registro (y se oculta al salir) y el registro lleva el token')
}

// (c) El switch ES/EN cambia los textos del acceso y se conserva al recargar
const c = await nuevaPagina()
await c.goto(`${BASE}#/iniciar-sesion`)
await c.getByRole('button', { name: 'Entrar' }).waitFor()
const sw = c.getByRole('switch', { name: 'English' })
if ((await sw.getAttribute('aria-checked')) !== 'false') fail('El acceso debe abrir en español')
if ((await c.locator('[data-acceso]').getAttribute('lang')) !== 'es-MX') fail('lang debe ser es-MX')
await sw.click()
await c.getByRole('button', { name: 'Sign in' }).waitFor()
await c.getByText('Welcome back').waitFor()
if ((await c.locator('[data-acceso]').getAttribute('lang')) !== 'en') fail('lang debe ser en')
await c.screenshot({ path: `${SALIDA}/login-en.png`, fullPage: true })
await c.reload()
await c.getByRole('button', { name: 'Sign in' }).waitFor()
if ((await c.evaluate(() => localStorage.getItem('edugrid.idioma'))) !== 'en') fail('No se guardó edugrid.idioma')
await c.goto(`${BASE}#/registro-escuela`)
await c.getByText('Register your school').first().waitFor()
// D3: la ayuda del subdominio, en inglés. M2: el interruptor de tema se anuncia «Dark mode».
await c.getByText('Lowercase letters without accents, numbers and hyphens (3 to 40).').waitFor()
if (await c.getByText('Letras minúsculas sin acentos').count()) fail('D3: la ayuda del subdominio sigue en español')
await c.locator('[data-tema-acceso]').getByRole('switch', { name: 'Dark mode' }).waitFor()
if (await c.getByRole('switch', { name: 'Modo oscuro' }).count()) fail('M2: el interruptor de tema sigue diciendo «Modo oscuro»')
await c.screenshot({ path: `${SALIDA}/d3-m2-registro-en.png`, fullPage: true })
step('D3 y M2: en inglés la ayuda del subdominio dice «Lowercase letters without accents, numbers and hyphens (3 to 40).» y el interruptor de tema se anuncia «Dark mode»')
await c.goto(`${BASE}#/demo`)
await c.getByRole('switch', { name: 'English' }).waitFor()
await c.screenshot({ path: `${SALIDA}/demo-en.png`, fullPage: true })
await c.goto(`${BASE}#/terminos`)
await c.getByRole('link', { name: 'Back to home' }).waitFor()
await c.getByText('The legal text is available in Spanish only for now.').waitFor()
await c.locator('[data-documento-legal]').getByText('Quiénes somos y aceptación').waitFor()
// De vuelta a español: los textos son los de siempre.
await c.goto(`${BASE}#/iniciar-sesion`)
await c.getByRole('switch', { name: 'English' }).click()
await c.getByRole('button', { name: 'Entrar' }).waitFor()
await c.getByText('Qué gusto verte de nuevo').waitFor()
await c.locator('[data-tema-acceso]').getByRole('switch', { name: 'Modo oscuro' }).waitFor()
await c.reload()
await c.getByRole('button', { name: 'Entrar' }).waitFor()
step('(c) el switch ES/EN cambia los textos del acceso (login, registro, demo, marco legal) y se conserva al recargar')

// /privacidad (aviso de la escuela demo) sigue igual; Mensaje 62: rotulado «Aviso de ejemplo (demo)»
await c.goto(`${BASE}#/privacidad`)
await c.getByRole('heading', { name: 'Aviso de ejemplo (demo)' }).waitFor()
await c.getByText('El Colegio Demo EDUGRID (escuela ficticia) es responsable').waitFor()
step('/privacidad sigue intacta')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 23: todo correcto.')
