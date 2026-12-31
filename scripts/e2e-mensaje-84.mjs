// Mensaje 84: contador de visitas en el pie público, en el navegador y con el servidor de verdad: una visita por sesión
// aunque se recargue o se cambie de página, sin cookies ni datos personales, sin contar la demo, el acceso ni las
// escuelas, falla silenciosa, y a 390 y 1280 px en claro y oscuro: contraste AA, pie sin encimarse y sin mover nada.
// Uso (servidor NUEVO, base en memoria):
//   npm run build:servidor && PORT=3084 npm run servidor
//   QA_URL=http://localhost:3084/ node scripts/e2e-mensaje-84.mjs     (capturas en QA_SALIDA, por defecto qa-output/m84)
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3084/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m84'
mkdirSync(SALIDA, { recursive: true })

const AGENTE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const navegador = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] })
/** Una visita: contexto limpio con el navegador de una persona (sin esto, el contador lo toma por robot). */
async function visita({ ancho = 1280, tema = 'light', idioma = 'es', total = null, escala = 1 } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: 844 }, colorScheme: tema, userAgent: AGENTE, reducedMotion: 'reduce', deviceScaleFactor: escala })
  if (idioma === 'en') await ctx.addInitScript(() => localStorage.setItem('edugrid.idioma', 'en'))
  const p = await ctx.newPage()
  const pedidos = []
  const errores = []
  p.on('request', (r) => r.url().includes('/api/visitas') && pedidos.push(r))
  p.on('pageerror', (e) => errores.push(e.message))
  if (total !== null) await p.route('**/api/visitas', (r) => r.fulfill({ json: { total, contada: true } }))
  return { ctx, p, pedidos, errores }
}
const abrir = async (p, ruta) => {
  await p.goto('about:blank')
  await p.goto(`${BASE}#${ruta}`)
  await p.waitForFunction(() => !document.querySelector('[data-inicio-estatico]'))
  await p.waitForLoadState('networkidle')
}
const leer = async (p) => Number((await p.locator('[data-visitas]').textContent()).replace(/\D/g, ''))
const totalServidor = async () => (await (await fetch(`${BASE}api/visitas`)).json()).total

// 1. Una por sesión.
const inicial = await totalServidor()
{
  const { ctx, p, pedidos, errores } = await visita()
  await abrir(p, '/')
  assert.equal(await leer(p), inicial + 1)
  await p.reload()
  await p.waitForLoadState('networkidle')
  for (const ruta of ['/precios', '/quienes-somos', '/modulo/academico', '/preguntas-frecuentes', '/aviso-privacidad']) {
    await abrir(p, ruta)
    assert.equal(await leer(p), inicial + 1, ruta)
  }
  assert.equal(pedidos.length, 1, 'una sola petición en toda la sesión')
  assert.equal(await totalServidor(), inicial + 1)
  // Lo que viaja y lo que queda en el navegador.
  assert.equal(pedidos[0].method(), 'POST')
  assert.equal(pedidos[0].postData(), null)
  assert.ok(!pedidos[0].url().includes('?') && !('cookie' in (await pedidos[0].allHeaders())))
  assert.deepEqual(await ctx.cookies(), [])
  assert.equal(await p.evaluate(() => sessionStorage.getItem('edugrid.visita')), String(inicial + 1))
  assert.deepEqual(errores, [])
  await ctx.close()
  const otra = await visita()
  await abrir(otra.p, '/precios')
  assert.equal(await leer(otra.p), inicial + 2, 'otra sesión suma otra visita')
  await otra.ctx.close()
}
console.log('✓ 1. una visita por sesión (recargas y 6 páginas = 1), sin cookies ni datos en la petición')

// 2. Ni la demo, ni el acceso, ni una escuela, ni una página que no existe.
{
  const { ctx, p, pedidos } = await visita()
  for (const ruta of ['/demo', '/iniciar-sesion', '/registro-escuela', '/no-existe']) {
    await abrir(p, ruta)
    assert.equal(await p.locator('[data-visitas]').count(), 0, ruta)
  }
  await p.goto('about:blank')
  await p.goto(`${BASE}?escuela=demo#/precios`)
  await p.locator('[data-pie-publico]').waitFor()
  assert.equal(await p.locator('[data-visitas]').count(), 0, 'dirección de una escuela')
  await p.evaluate(() => localStorage.setItem('edugrid.demo.sesion', JSON.stringify({ role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' })))
  for (const ruta of ['/admin', '/precios']) {
    await abrir(p, ruta)
    assert.equal(await p.locator('[data-visitas]').count(), 0, `con sesión: ${ruta}`)
  }
  assert.equal(pedidos.length, 0)
  assert.equal(await totalServidor(), inicial + 2)
  await ctx.close()
}
console.log('✓ 2. la demo, el acceso, el registro, las escuelas y las páginas que no existen no cuentan ni lo muestran')

// 3. Falla silenciosa: error del servidor, sin conexión o respuesta rara.
for (const [caso, responder] of [
  ['error 500', (r) => r.fulfill({ status: 500, json: { error: 'x' } })],
  ['sin conexión', (r) => r.abort()],
  ['respuesta que no es JSON', (r) => r.fulfill({ body: '<html>' })],
  ['sin total', (r) => r.fulfill({ json: { total: null, contada: false } })],
]) {
  const { ctx, p, errores } = await visita()
  await p.route('**/api/visitas', responder)
  await abrir(p, '/')
  assert.equal(await p.locator('h1').first().isVisible(), true, caso)
  assert.equal(await p.locator('[data-visitas]').textContent(), '', caso)
  assert.deepEqual(errores, [], caso)
  await ctx.close()
}
console.log('✓ 3. si el registro falla, la página carga igual y el contador no se muestra')

// 4. Cómo se ve: 390 y 1280 px, claro y oscuro, español e inglés.
async function apariencia(ancho, tema, idioma) {
  const caso = `${ancho} ${tema} ${idioma}`
  const { ctx, p } = await visita({ ancho, tema, idioma, escala: 2 })
  // La respuesta se detiene para medir el pie antes y después de que llegue el total.
  let soltar
  const espera = new Promise((r) => (soltar = r))
  await p.route('**/api/visitas', async (r) => {
    await espera
    await r.fulfill({ json: { total: 1234, contada: true } })
  })
  await p.goto(`${BASE}#/`)
  await p.waitForFunction(() => !document.querySelector('[data-inicio-estatico]') && document.querySelector('[data-visitas]'))
  const alto = () => p.evaluate(() => [document.querySelector('[data-pie-publico]').getBoundingClientRect().height, document.documentElement.scrollHeight])
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(300)
  const antes = await alto()
  soltar()
  await p.locator('[data-visitas]', { hasText: idioma === 'es' ? 'Visitas: 1,234' : 'Visits: 1,234' }).waitFor()
  assert.deepEqual(await alto(), antes, `${caso}: el pie se movió`)
  for (const ruta of ['/', '/terminos']) {
    if (ruta !== '/') {
      await p.evaluate((r) => (location.hash = r), ruta)
      await p.locator('[data-documento-legal]').waitFor()
    }
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await p.waitForTimeout(200)
    const r = await p.evaluate(() => {
      const v = document.querySelector('[data-visitas]')
      const pie = v.closest('footer')
      const rango = document.createRange()
      rango.selectNodeContents(v)
      const c = rango.getBoundingClientRect()
      const choca = (e) => {
        const x = e.getBoundingClientRect()
        return x.width > 0 && x.left < c.right && x.right > c.left && x.top < c.bottom && x.bottom > c.top
      }
      return {
        oscuro: document.documentElement.classList.contains('dark'),
        sobra: document.documentElement.scrollWidth - innerWidth,
        tamano: parseFloat(getComputedStyle(v).fontSize),
        enlace: parseFloat(getComputedStyle(pie.querySelector('a')).fontSize),
        visible: c.top >= 0 && c.bottom <= innerHeight,
        encimados: [...pie.querySelectorAll('a, span'), ...[...document.querySelectorAll('button')].filter((b) => getComputedStyle(b).position === 'fixed')].filter(choca).map((e) => e.textContent),
      }
    })
    assert.equal(r.oscuro, tema === 'dark', caso)
    assert.ok(r.sobra <= 0, `${caso} ${ruta}: desplazamiento horizontal`)
    assert.ok(r.tamano >= 12 && (ruta !== '/' || r.tamano < r.enlace), `${caso} ${ruta}: ${r.tamano}px frente a ${r.enlace}px`)
    assert.ok(r.visible, `${caso} ${ruta}: no se ve al llegar al final`)
    assert.deepEqual(r.encimados, [], `${caso} ${ruta}`)
    assert.deepEqual((await medir(p)).filter((m) => /Visit/.test(m.texto)), [], `${caso} ${ruta}: contraste`)
    if (ruta === '/') await p.screenshot({ path: `${SALIDA}/pie-${ancho}-${tema === 'dark' ? 'oscuro' : 'claro'}-${idioma}.png` })
  }
  await ctx.close()
}
for (const ancho of [390, 1280]) await Promise.all(['light', 'dark'].flatMap((t) => ['es', 'en'].map((i) => apariencia(ancho, t, i))))
console.log('✓ 4. a 390 y 1280 px, claro y oscuro, es/en: contraste AA, más chico que los enlaces, sin encimarse, sin desbordes y sin mover el pie')
await navegador.close()
