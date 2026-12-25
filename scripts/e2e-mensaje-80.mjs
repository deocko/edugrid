// Mensaje 80: logotipo animado en el encabezado público y en el acceso.
//   1. En el inicio se dibuja una sola vez, termina en el logo de siempre y no se repite al cambiar de página.
//   2. Si la app tarda en cargar, la animación que empezó en el HTML ya escrito sigue; no vuelve a empezar ni se repite.
//   3. En el acceso (celular y escritorio, claro y oscuro) se dibuja una vez.
//   4. Sin movimiento (sistema o panel de accesibilidad) el logo se ve completo desde el inicio.
// Uso: VERCEL=1 npm run build && VERCEL=1 npx vite preview --port 4179
//      QA_URL=http://localhost:4179/ node scripts/e2e-mensaje-80.mjs   (capturas en QA_SALIDA, por defecto qa-output/m80)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4179/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m80'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const ANIMADO = '[data-logo-animado]'
const navegador = await chromium.launch()
const abrir = async (opciones, antes) => {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', ...opciones })
  const p = await ctx.newPage()
  const errores = []
  p.on('pageerror', (e) => errores.push(e.message))
  if (antes) await antes(p)
  return { ctx, p, errores }
}
const termina = (p) => p.waitForFunction((s) => !document.querySelector(s) && document.querySelector('header svg[aria-label="EDUGRID"]'), ANIMADO, { timeout: 8000 })

async function publico() {
  const { ctx, p, errores } = await abrir({})
  await p.goto(BASE, { waitUntil: 'commit' })
  await p.waitForSelector(ANIMADO)
  await termina(p)
  await p.screenshot({ path: `${SALIDA}/inicio-390.png` })
  await p.evaluate(() => (location.hash = '#/precios'))
  await p.waitForFunction(() => document.querySelector('h1') && !document.querySelector('[data-inicio-estatico]'))
  await p.waitForTimeout(300)
  if (await p.locator(ANIMADO).count()) fail('la animación se repite al cambiar de página')
  if (errores.length) fail(errores.join('\n'))
  await ctx.close()
  step('inicio: se dibuja una vez, termina en el logo de siempre y no se repite al cambiar de página')
}

async function cargaLenta() {
  const { ctx, p } = await abrir({}, async (p) => {
    await p.route('**/assets/*.js', async (r) => {
      await new Promise((f) => setTimeout(f, 1200))
      await r.continue()
    })
    // Anota en cada cuadro cuánto lleva la animación y si el logo es el del HTML o el que montó React.
    await p.addInitScript((s) => {
      window.__m = []
      const mira = () => {
        const l = document.querySelector(s)
        const a = l?.getAnimations({ subtree: true })[0]
        // Avance real: lo que lleva esta animación más lo que React le adelantó con --logo-desde.
        if (a) window.__m.push([!!l.closest('[data-inicio-estatico]'), a.currentTime - (parseFloat(l.style.getPropertyValue('--logo-desde')) || 0)])
        requestAnimationFrame(mira)
      }
      mira()
    }, ANIMADO)
  })
  await p.goto(BASE, { waitUntil: 'commit' })
  await p.waitForFunction(() => window.__m.some((x) => !x[0]), null, { timeout: 8000 })
  const m = await p.evaluate(() => window.__m)
  const i = m.findIndex((x) => !x[0])
  if (i < 1) fail('el HTML ya escrito no trae el logo animado')
  const salto = m[i][1] - m[i - 1][1]
  if (m[i - 1][1] < 300 || salto < -60 || salto > 1500) fail(`al montar, la animación pasa de ${m[i - 1][1]} a ${m[i][1]} ms`)
  await ctx.close()
  step(`carga lenta: al montar la app la animación sigue (de ${Math.round(m[i - 1][1])} a ${Math.round(m[i][1])} ms), no empieza de nuevo`)
}

async function cargaMuyLenta() {
  const { ctx, p } = await abrir({}, (p) =>
    p.route('**/assets/*.js', async (r) => {
      await new Promise((f) => setTimeout(f, 3200))
      await r.continue()
    }),
  )
  await p.goto(BASE, { waitUntil: 'commit' })
  await p.waitForSelector('[data-inicio-estatico]')
  await p.waitForFunction(() => !document.querySelector('[data-inicio-estatico]') && document.querySelector('header svg[aria-label="EDUGRID"]'), null, { polling: 'raf', timeout: 15000 })
  if (await p.locator(ANIMADO).count()) fail('la animación ya había terminado y se repite al montar la app')
  await ctx.close()
  step('carga muy lenta: si la animación ya terminó, no se repite al montar la app')
}

async function acceso(nombre, opciones) {
  const { ctx, p, errores } = await abrir(opciones)
  await p.goto(`${BASE}#/iniciar-sesion`)
  await p.waitForSelector(`${ANIMADO}:visible`)
  // Se detiene en momentos fijos para las capturas.
  for (const ms of [800, 1300, 1800]) {
    const hay = await p.evaluate(([s, ms]) => {
      const l = [...document.querySelectorAll(s)].flatMap((x) => x.getAnimations({ subtree: true }))
      l.forEach((a) => {
        a.pause()
        a.currentTime = ms
      })
      return l.length
    }, [ANIMADO, ms])
    if (!hay) fail(`${nombre}: el logo no se está animando`)
    await p.locator('[data-logo-inicio]').screenshot({ path: `${SALIDA}/acceso-${nombre}-${ms}.png` })
  }
  await termina(p)
  await p.screenshot({ path: `${SALIDA}/acceso-${nombre}-final.png` })
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail(`${nombre}: desplazamiento horizontal`)
  if (errores.length) fail(errores.join('\n'))
  await ctx.close()
  step(`acceso ${nombre}: se dibuja y termina en el logo de siempre`)
}

async function quieto(nombre, opciones, antes) {
  const { ctx, p } = await abrir(opciones, antes)
  for (const ruta of ['', '#/iniciar-sesion']) {
    await p.goto('about:blank')
    await p.goto(`${BASE}${ruta}`)
    await p.waitForSelector('header svg[aria-label="EDUGRID"]:visible')
    const n = await p.evaluate(() => [...document.querySelectorAll('[data-logo-animado]')].flatMap((x) => x.getAnimations({ subtree: true })).length)
    if (n) fail(`${nombre} ${ruta}: ${n} animaciones`)
  }
  await ctx.close()
  step(`${nombre}: el logo se ve completo desde el inicio`)
}

await Promise.all([publico(), cargaLenta(), cargaMuyLenta()])
await Promise.all([
  acceso('390-claro', {}),
  acceso('1280-oscuro', { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' }),
  quieto('movimiento reducido en el sistema', { reducedMotion: 'reduce' }),
  quieto('«sin movimiento» en el panel', {}, (p) => p.addInitScript(() => localStorage.setItem('edugrid.accesibilidad', JSON.stringify({ sinMovimiento: true })))),
])
await navegador.close()
console.log('Mensaje 80: todo bien')
