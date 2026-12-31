// Mensaje 81: titular «Gestiona todo en tu escuela» en el navegador, en español e inglés, claro y oscuro, a 390 y
// 1280 px: texto y acento, contraste ≥ 4.5:1, sin cortes, sin encimarse y sin desplazamiento horizontal.
// Uso (la app en la raíz del dominio, como en Vercel):
//   VERCEL=1 npm run build && VERCEL=1 npx vite preview --port 4181
//   QA_URL=http://localhost:4181/ node scripts/e2e-mensaje-81.mjs
// Capturas en QA_SALIDA (por defecto qa-output/m81).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4181/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m81'
mkdirSync(SALIDA, { recursive: true })
const fail = (m) => {
  throw new Error(m)
}
const TEXTOS = {
  es: ['Gestiona todo', 'Gestiona todo en tu escuela', 'Alumnos, pagos, calificaciones y comunicación con las familias, desde un solo lugar.'],
  en: ['Manage everything', 'Manage everything at your school', 'Students, payments, grades and communication with families, from a single place.'],
}

const navegador = await chromium.launch()
for (const ancho of [390, 1280])
  for (const tema of ['light', 'dark'])
    for (const idioma of ['es', 'en']) {
      const caso = `${ancho} ${tema === 'dark' ? 'oscuro' : 'claro'} ${idioma}`
      const ctx = await navegador.newContext({ viewport: { width: ancho, height: 844 }, colorScheme: tema, deviceScaleFactor: 2 })
      const p = await ctx.newPage()
      await p.goto(BASE)
      await p.waitForFunction(() => document.querySelector('h1') && !document.querySelector('[data-inicio-estatico]'))
      if (idioma === 'en') await p.getByRole('switch', { name: 'English' }).click()
      await p.locator('h1', { hasText: TEXTOS[idioma][1] }).waitFor()
      const r = await p.evaluate(() => {
        const heroe = document.querySelector('[data-inicio-heroe]')
        const h1 = heroe.querySelector('h1')
        const acento = h1.querySelector('[data-inicio-resaltado]')
        return {
          oscuro: document.documentElement.classList.contains('dark'),
          textos: [acento.textContent, h1.textContent, heroe.querySelector('[data-inicio-subtitulo]').textContent],
          mismoColor: getComputedStyle(acento).color === getComputedStyle(h1).color,
          desborde: document.documentElement.scrollWidth - window.innerWidth,
          cajas: [...heroe.children].map((e) => {
            const c = e.getBoundingClientRect()
            return { top: c.top, bottom: c.bottom, left: c.left, right: c.right, cortado: e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 }
          }),
        }
      })
      if (r.oscuro !== (tema === 'dark')) fail(`${caso}: el tema no se aplicó`)
      if (JSON.stringify(r.textos) !== JSON.stringify(TEXTOS[idioma])) fail(`${caso}: ${JSON.stringify(r.textos)}`)
      if (r.mismoColor) fail(`${caso}: el resaltado no usa el acento`)
      if (r.desborde > 0) fail(`${caso}: desplazamiento horizontal de ${r.desborde}px`)
      r.cajas.forEach((c, i) => {
        if (c.cortado || c.left < 0 || c.right > ancho) fail(`${caso}: bloque ${i + 1} cortado`)
        if (i && c.top < r.cajas[i - 1].bottom - 0.5) fail(`${caso}: bloques ${i} y ${i + 1} encimados`)
      })
      const malos = await medir(p, { estricto: '[data-inicio-heroe]' })
      if (malos.length) fail(`${caso}: contraste insuficiente ${JSON.stringify(malos)}`)
      await p.waitForTimeout(3000) // termina el logotipo animado
      await p.screenshot({ path: `${SALIDA}/inicio-${caso.replaceAll(' ', '-')}.png` })
      await ctx.close()
      console.log(`✓ ${caso}: titular, acento y subtítulo; contraste ≥ 4.5:1, sin cortes, encimados ni desplazamiento horizontal`)
    }
await navegador.close()
