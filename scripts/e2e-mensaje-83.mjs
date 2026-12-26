// Mensajes 83 y 85: fondo «Brisa turquesa» (#E6F4F7) en lugar de blanco. En el navegador, a 390 y 1280 px, en claro y oscuro:
// fondo de cada página, blanco puro que queda en pantalla, contraste AA de textos e íconos y desplazamiento horizontal.
// Uso: npm run build && npx vite preview; node scripts/e2e-mensaje-83.mjs (QA_URL y QA_OUT opcionales).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const OUT = process.env.QA_OUT ?? 'qa-output/mensaje-83'
mkdirSync(OUT, { recursive: true })

const SESION = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
}
const PUBLICAS = ['/', '/quienes-somos', '/precios', '/preguntas-frecuentes', '/modulo/academico', '/modulo/alumnos', '/modulo/asistencia', '/modulo/administracion', '/iniciar-sesion', '/demo', '/registro-escuela', '/terminos', '/aviso-privacidad', '/accesibilidad', '/no-existe']
const INTERNAS = [['admin', '/admin'], ['admin', '/admin/alumnos'], ['admin', '/admin/configuracion'], ['admin', '/chat'], ['familia', '/familia'], ['familia', '/familia/pagos'], ['familia', '/avisos'], ['familia', '/perfil']]
const RUTAS = [...PUBLICAS.map((r) => [null, r]), ...INTERNAS]
const FONDO = { light: 'rgb(230, 244, 247)', dark: 'rgb(10, 19, 34)' }
/** Porcentaje máximo de blanco puro en una página pública clara (ilustraciones y texto de botones incluidos). */
const MAX_BLANCO = 5

const fallos = []
const browser = await chromium.launch()
async function recorrer(tema, ancho) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, reducedMotion: 'reduce' })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'dark' ? 'oscuro' : 'claro'), tema)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => fallos.push(`${tema} ${ancho}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  let v = 0
  let maximo = 0
  for (const [quien, ruta] of RUTAS) {
    const donde = `${tema} ${ancho} ${ruta}`
    await page.evaluate((s) => (s ? localStorage.setItem('edugrid.demo.sesion', s) : localStorage.removeItem('edugrid.demo.sesion')), quien && JSON.stringify(SESION[quien]))
    await page.goto(`${BASE}?v=${++v}#${ruta}`)
    await page.waitForLoadState('networkidle')
    await page.locator('#contenido, main, h1').first().waitFor()
    await page.waitForTimeout(150)
    const r = await page.evaluate(() => ({
      fondo: getComputedStyle(document.body).backgroundColor,
      oscuro: document.documentElement.classList.contains('dark'),
      sobra: document.documentElement.scrollWidth - innerWidth,
      logo: !!document.querySelector('[data-logo], .logo-animado, svg'),
      // Tarjetas públicas con otro fondo que #F9FBFD (Mensaje 85).
      tarjetas: [...document.querySelectorAll('.acceso .card-tint, [data-inicio-contacto]')].filter((e) => getComputedStyle(e).backgroundColor !== 'rgb(249, 251, 253)').length,
      // Bandas de lado a lado (encabezado, pie, secciones) con blanco puro.
      bandas: [...document.querySelectorAll('header, footer, section, main, nav')].filter((e) => e.getBoundingClientRect().width > innerWidth * 0.4 && getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)').length,
    }))
    if (r.oscuro !== (tema === 'dark')) fallos.push(`${donde}: no aplicó el tema`)
    if (r.fondo !== FONDO[tema]) fallos.push(`${donde}: fondo ${r.fondo}`)
    if (r.sobra > 0) fallos.push(`${donde}: desplazamiento horizontal de ${r.sobra}px`)
    if (tema === 'light' && r.tarjetas) fallos.push(`${donde}: ${r.tarjetas} tarjetas sin #F9FBFD`)
    if (r.bandas) fallos.push(`${donde}: ${r.bandas} bandas en blanco puro`)
    if (!r.logo) fallos.push(`${donde}: sin logotipo`)
    for (const m of await medir(page)) fallos.push(`${donde}: ${m.tipo} «${m.texto}» ${m.contraste}:1 (mín ${m.min}) ${m.fg} sobre ${m.bg}`)
    const img = await page.screenshot({ path: `${OUT}/${tema}-${ancho}${ruta.replace(/\//g, '_')}.png`, fullPage: !quien })
    if (tema === 'light' && !quien) {
      const blanco = await page.evaluate(async (u) => {
        const i = new Image()
        i.src = u
        await i.decode()
        const c = document.createElement('canvas')
        c.width = i.width
        c.height = i.height
        const g = c.getContext('2d')
        g.drawImage(i, 0, 0)
        const d = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer)
        let n = 0
        for (const p of d) if (p === 0xffffffff) n++
        return (100 * n) / d.length
      }, `data:image/png;base64,${img.toString('base64')}`)
      maximo = Math.max(maximo, blanco)
      if (blanco > MAX_BLANCO) fallos.push(`${donde}: ${blanco.toFixed(1)} % de blanco puro (máx ${MAX_BLANCO})`)
    }
  }
  await ctx.close()
  console.log(`· ${tema} ${ancho}px: ${RUTAS.length} pantallas${tema === 'light' ? `, blanco puro máximo ${maximo.toFixed(1)} %` : ''}`)
}
await Promise.all([['light', 1280], ['light', 390], ['dark', 1280], ['dark', 390]].map(([t, a]) => recorrer(t, a)))
await browser.close()
if (fallos.length) {
  console.error(`✗ ${fallos.length} fallos:\n  ${fallos.join('\n  ')}`)
  process.exit(1)
}
console.log('✓ Mensaje 85: fondo «Brisa turquesa», sin blanco dominante, contraste AA y sin desbordes a 390 y 1280 px, en claro y oscuro')
