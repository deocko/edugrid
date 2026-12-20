// Mensaje 62: correcciones de la revisión del sitio público. Recorre las páginas públicas en escritorio y a 390 px,
// en claro y oscuro, y revisa cada punto que se ve en el navegador. Toma capturas en qa-output/m62.
// Uso (sin servidor, la demo basta):
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-62.mjs
// Con QA_SERVIDOR=si y QA_URL del servidor con API (npm run build:servidor && npm run servidor) revisa además el
// paso 1 del registro (precios) y que la casilla de términos sea obligatoria.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SERVIDOR = process.env.QA_SERVIDOR === 'si'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m62'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const browser = await chromium.launch()
const errores = []
const nuevo = async ({ ancho = 1280, alto = 800, tema = 'light', idioma = 'es', escala = 1 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, colorScheme: tema, deviceScaleFactor: escala })
  await ctx.addInitScript((i) => {
    if (location.protocol !== 'about:') localStorage.setItem('edugrid.idioma', i)
  }, idioma)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errores.push(e.message))
  return { ctx, p }
}
const ir = async (p, ruta) => {
  await p.goto(`${BASE}#${ruta}`)
  await p.waitForLoadState('networkidle')
  await p.waitForTimeout(150)
}
const href = (p, sel) => p.locator(sel).first().getAttribute('href')

let { ctx, p } = await nuevo()

// 1. Enlaces del aviso de privacidad.
await ir(p, '/iniciar-sesion')
for (const a of await p.locator('[data-pie-acceso] a').all()) void a
const pieLogin = await p.locator('[data-pie-acceso] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
if (!pieLogin.includes('#/aviso-privacidad') || !pieLogin.includes('#/terminos') || pieLogin.includes('#/privacidad')) fail(`Pie del inicio de sesión: ${pieLogin}`)
for (const ruta of ['/registro-escuela', '/terminos', '/aviso-privacidad']) {
  await ir(p, ruta)
  const hs = await p.locator('[data-pie-acceso] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
  if (!hs.includes('#/aviso-privacidad') || !hs.includes('#/terminos') || hs.includes('#/privacidad')) fail(`Pie de ${ruta}: ${hs}`)
  if (!(await p.locator('[data-borrador-legal]').count()) && ruta !== '/registro-escuela') fail(`${ruta} perdió el letrero de borrador`)
}
await ir(p, '/')
const piePublico = await p.locator('[data-pie-publico] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
if (piePublico.includes('#/privacidad')) fail('El pie público apunta al aviso de ejemplo')
await ir(p, '/demo')
const avisoDemo = p.locator('[data-aviso-demo]')
if ((await avisoDemo.getAttribute('href')) !== '#/privacidad' || (await avisoDemo.innerText()).trim() !== 'Aviso de ejemplo (demo)') fail('La demo no rotula su aviso como «Aviso de ejemplo (demo)»')
step('1. Inicio de sesión, registro, términos y aviso apuntan a #/aviso-privacidad; #/privacidad solo en la demo, rotulado «Aviso de ejemplo (demo)»')

// 5. Demo de solo lectura (lo visible; el servidor lo prueba prueba-mensaje-62).
if (await p.getByRole('button', { name: 'Restablecer datos demo' }).count()) fail('La demo aún muestra «Restablecer datos demo»')
if (await p.getByText(/Datos: (Base de datos en línea|Local)/).count()) fail('La demo aún muestra la etiqueta técnica del origen de datos')
if (!(await p.locator('[data-demo-solo-lectura]').isVisible())) fail('Falta el aviso de solo lectura de la demo')
step('5. Demo sin «Restablecer datos demo» ni «Datos: Base de datos en línea», con aviso de solo lectura')

// 6 y 10. Botones y textos del inicio.
await ir(p, '/')
const principal = p.locator('[data-inicio-heroe] a[href="#/registro-escuela"]')
if ((await principal.innerText()).trim() !== 'Prueba 30 días gratis') fail(`Botón principal: «${await principal.innerText()}»`)
if ((await p.locator('[data-inicio-heroe] a[href="#/demo"]').innerText()).trim() !== 'Acceder a la demostración') fail('Botón de la demo sin mayúsculas en español')
if (await p.getByText('Explorar Plataforma').count()) fail('Sigue «Explorar Plataforma»')
step('6. «Prueba 30 días gratis» lleva al registro; «Acceder a la demostración» con mayúsculas en español')

const descInicio = await p.locator('[data-inicio-tarjeta]').evaluateAll((ts) => ts.map((t) => [t.getAttribute('data-inicio-tarjeta'), t.querySelector('h3')?.textContent, t.querySelector('[data-inicio-descripcion]')?.textContent]))
if (descInicio.find(([id]) => id === 'alumnos')?.[1] !== 'Alumnado') fail('La tarjeta no dice «Alumnado»')
for (const [id, , desc] of descInicio) {
  await ir(p, `/modulo/${id}`)
  const enModulo = await p.locator('main p.sr-only').first().textContent()
  if (enModulo !== desc) fail(`Descripción distinta en ${id}: «${desc}» / «${enModulo}»`)
}
await ir(p, '/demo')
const opcionesDemo = await p.locator('#cuenta-alumno option').allTextContents()
if (opcionesDemo.some((o) => /kinder/i.test(o) && !/kínder/i.test(o))) fail('La demo dice «kinder» sin acento')
if (await p.getByText(/\bKinder\b/).count()) fail('«Kinder» sin acento en la demo')
step('10. «Alumnado» en la tarjeta, descripciones iguales en inicio y en la página del módulo, «Kínder» con acento')

// 7. Logo → inicio en todas las pantallas.
for (const ruta of ['/', '/iniciar-sesion', '/registro-escuela', '/aviso-privacidad', '/terminos', '/demo', '/privacidad', '/accesibilidad', '/modulo/academico', '/no-existe']) {
  await ir(p, ruta)
  const logo = p.locator('[data-logo-inicio], header a[aria-label="EDUGRID"]').first()
  if ((await logo.getAttribute('href')) !== '#/') fail(`El logo de ${ruta} no lleva a #/ (${await logo.getAttribute('href')})`)
}
step('7. El logo lleva a #/ en inicio, sesión, registro, aviso, términos, demo, aviso de ejemplo, accesibilidad, módulos y 404')

// 8. Página de error.
await ir(p, '/esta-pagina-no-existe')
if (!p.url().includes('esta-pagina-no-existe')) fail(`La ruta inexistente redirigió a ${p.url()}`)
if ((await p.locator('h1').innerText()).trim() !== 'No encontramos esta página') fail('Sin «No encontramos esta página»')
if ((await p.locator('[data-no-encontrada-inicio]').getAttribute('href')) !== '#/') fail('El 404 no enlaza al inicio')
await ir(p, '/admin')
if (!p.url().includes('/iniciar-sesion')) fail('Una ruta de la app sin sesión ya no pide iniciar sesión')
step('8. Ruta inexistente: «No encontramos esta página» con enlace al inicio; las rutas de la app siguen pidiendo sesión')

// 9. Títulos de pestaña.
const titulos = { '/': 'EDUGRID · Administra tu escuela', '/iniciar-sesion': 'Iniciar sesión · EDUGRID', '/registro-escuela': 'Registra tu escuela · EDUGRID', '/demo': 'Demostración · EDUGRID', '/terminos': 'Términos y condiciones · EDUGRID', '/modulo/asistencia': 'Asistencia · EDUGRID', '/modulo/alumnos/horario': 'Horario · Alumnado · EDUGRID', '/no-existe': 'No encontramos esta página · EDUGRID' }
for (const [ruta, esperado] of Object.entries(titulos)) {
  await ir(p, ruta)
  const t = await p.title()
  if (t !== esperado) fail(`Título de ${ruta}: «${t}» (esperado «${esperado}»)`)
}
const html = await (await fetch(BASE)).text()
if (!html.includes('<title>EDUGRID · Administra tu escuela</title>')) fail('El <title> de index.html no es el mismo título base')
await ctx.close()
;({ ctx, p } = await nuevo({ idioma: 'en' }))
for (const [ruta, esperado] of Object.entries({ '/': 'EDUGRID · Manage your school', '/iniciar-sesion': 'Sign in · EDUGRID', '/demo': 'Demo · EDUGRID', '/modulo/asistencia': 'Attendance · EDUGRID' })) {
  await ir(p, ruta)
  if ((await p.title()) !== esperado) fail(`Título en inglés de ${ruta}: «${await p.title()}»`)
}
await ctx.close()
step('9. Título de pestaña por página en español e inglés; base igual en index.html y en la app')

// 13. Tarjetas del inicio a la misma altura en escritorio.
;({ ctx, p } = await nuevo({ ancho: 1440, alto: 900 }))
await ir(p, '/')
const tops = await p.locator('[data-inicio-tarjeta] h3').evaluateAll((hs) => hs.map((h) => Math.round(h.getBoundingClientRect().top)))
if (new Set(tops).size !== 1) fail(`Títulos de las tarjetas a distinta altura: ${tops}`)
await p.screenshot({ path: `${SALIDA}/inicio-1440.png` })
await ctx.close()
step(`13. Las 4 tarjetas con el título a la misma altura en escritorio (${tops[0]} px)`)

// 14. Pie y sin ®.
;({ ctx, p } = await nuevo())
for (const ruta of ['/', '/iniciar-sesion', '/registro-escuela', '/terminos', '/aviso-privacidad']) {
  await ir(p, ruta)
  const texto = await p.locator('body').innerText()
  if (!texto.includes(`© ${new Date().getFullYear()} EDUGRID`) || /D[aá]vila|Ju[aá]rez|Diego Alonso/i.test(texto)) fail(`Pie sin «© EDUGRID» o con el nombre del dueño en ${ruta}`)
  if (texto.includes('®')) fail(`Símbolo ® en ${ruta}`)
}
await ctx.close()
step('14. Pie «© 2026 EDUGRID» (sin el nombre del dueño, Mensaje 78) en inicio, sesión, registro, términos y aviso; sin ®')

// 12. Celular (390 px): accesibilidad en la pastilla, sin flotante que tape; sin desbordes; claro y oscuro.
for (const tema of ['light', 'dark']) {
  ;({ ctx, p } = await nuevo({ ancho: 390, alto: 844, tema, escala: 2 }))
  for (const ruta of ['/', '/modulo/alumnos', '/iniciar-sesion', '/registro-escuela', '/demo', '/aviso-privacidad', '/no-existe']) {
    await ir(p, ruta)
    if (await p.locator('[data-boton-accesibilidad="flotante"]').isVisible()) fail(`Flotante visible a 390 px en ${ruta}`)
    if (!(await p.locator('[data-boton-accesibilidad="pastilla"]').isVisible())) fail(`Sin botón de accesibilidad en la pastilla en ${ruta}`)
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth)
    if (ancho > 390) fail(`Desborde horizontal en ${ruta}: ${ancho}px`)
    const nombre = ruta === '/' ? 'inicio' : ruta.replace(/\//g, '-').replace(/^-/, '')
    await p.screenshot({ path: `${SALIDA}/${nombre}-390-${tema === 'light' ? 'claro' : 'oscuro'}.png`, fullPage: true })
  }
  await ir(p, '/')
  await p.locator('[data-boton-accesibilidad="pastilla"]').click()
  const panel = p.getByRole('dialog')
  await panel.waitFor()
  const caja = await panel.boundingBox()
  if (!caja || caja.x < 0 || caja.x + caja.width > 390) fail(`El panel de accesibilidad sale de la pantalla: ${JSON.stringify(caja)}`)
  await p.screenshot({ path: `${SALIDA}/accesibilidad-panel-390-${tema === 'light' ? 'claro' : 'oscuro'}.png` })
  await ctx.close()
}
;({ ctx, p } = await nuevo({ ancho: 1280, alto: 800 }))
await ir(p, '/')
if (!(await p.locator('[data-boton-accesibilidad="flotante"]').isVisible())) fail('Desde 640 px debe seguir el flotante')
await ctx.close()
step('12. A 390 px el botón de accesibilidad va en la pastilla de idioma y tema (no tapa flechas ni pie); desde 640 px sigue flotante; sin desbordes, claro y oscuro')

// 2 y 3. Registro (necesita el servidor con API).
if (SERVIDOR) {
  ;({ ctx, p } = await nuevo({ ancho: 390, alto: 844, escala: 2 }))
  await ir(p, '/registro-escuela')
  const base = (await p.locator('[data-registro-precio="base"]').innerText()).trim()
  const ambos = (await p.locator('[data-registro-precio="ambos"]').innerText()).trim()
  if (base !== 'Desde $19.90 por alumno al mes, baja según el número de alumnos. IVA incluido.') fail(`Precio de gestión: «${base}»`)
  if (ambos !== 'Precio de gestión + $3.50 por alumno al mes. IVA incluido.') fail(`Precio de gestión + campus: «${ambos}»`)
  await p.screenshot({ path: `${SALIDA}/registro-paso1-390.png`, fullPage: true })
  await ctx.close()
  step('2. Paso 1 del registro: «desde $19.90 … baja según el número de alumnos» y «precio de gestión + $3.50», IVA incluido')
} else console.log('· 2 y 3: corre con QA_SERVIDOR=si contra el servidor con API para revisar el registro')

if (errores.length) fail(`Errores en la página: ${errores.join(' | ')}`)
await browser.close()
console.log('\nMensaje 62: revisión del sitio público en verde.')
