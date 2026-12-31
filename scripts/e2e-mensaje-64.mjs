// Mensaje 64: preguntas frecuentes por categoría. Con la app servida (npm run build && npx vite preview), comprueba en
// claro/oscuro, 1280 y 390 px: cada filtro muestra sus tarjetas (aria-pressed), la tarjeta de contacto sigue visible,
// sin desborde horizontal y contraste ≥ 4.5:1 en botones, pastillas, tarjetas y botón «Contáctanos». Guarda capturas.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const OUT = process.env.QA_OUT ?? 'qa-output/mensaje-64'
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true })
const b = await chromium.launch()
let fallas = 0; const ok = (c, m) => { if (!c) fallas++; console.log((c ? '✓ ' : '✗ ') + m) }
for (const tema of ['claro', 'oscuro']) for (const [w, h, n] of [[1280, 900, 'escritorio'], [390, 844, 'movil']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t), tema === 'oscuro' ? 'oscuro' : 'claro')
  const p = await ctx.newPage()
  await p.goto(process.env.QA_URL ?? 'http://localhost:4173/edugrid/'); await p.waitForSelector('[data-inicio-filtros] button')
  const tag = `${tema}-${n}`; await p.addStyleTag({ content: 'header{position:static !important}' })
  ok(await p.evaluate(() => document.documentElement.classList.contains('dark')) === (tema === 'oscuro'), `${tag}: tema aplicado`)
  const cuenta = () => p.$$eval('[data-inicio-pregunta]', (e) => e.filter((x) => !x.hidden && x.offsetParent).map((x) => x.dataset.inicioPregunta))
  ok((await cuenta()).length === 5, `${tag}: Todos = 5`)
  for (const [f, esp] of [['general', 2], ['niveles', 1], ['soporte', 1], ['marca', 1], ['todos', 5]]) {
    await p.click(`[data-inicio-filtro="${f}"]`); await p.waitForTimeout(400)
    const v = await cuenta()
    ok(v.length === esp && (f === 'todos' || v.every((c) => c === f)), `${tag}: filtro ${f} → ${v.length}`)
    ok(await p.$eval(`[data-inicio-filtro="${f}"]`, (e) => e.getAttribute('aria-pressed')) === 'true', `  aria-pressed`)
    ok(await p.locator('[data-inicio-contacto]').isVisible(), '  contacto visible')
  }
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: sin desborde horizontal`)
  // contraste de botones, pastillas, tarjetas y contacto
  const res = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m }
    const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
    const fondo = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length < 4 || c[3] > 0) if (!(c.length === 4 && c[3] === 0)) return c.slice(0, 3) } return [255, 255, 255] }
    const out = []
    const sel = '[data-inicio-preguntas] button, [data-inicio-preguntas] h2, [data-inicio-preguntas] h3, [data-inicio-preguntas] p:not(.sr-only), [data-inicio-categoria], [data-inicio-contacto-boton]'
    for (const el of document.querySelectorAll(sel)) {
      const a = lum(rgb(getComputedStyle(el).color)), bb = lum(fondo(el))
      const r = (Math.max(a, bb) + 0.05) / (Math.min(a, bb) + 0.05)
      out.push([(el.dataset.inicioCategoria !== undefined ? 'pastilla:' : el.tagName + ':') + el.textContent.trim().slice(0, 28), +r.toFixed(2)])
    }
    return out
  })
  // los botones inactivos y activos
  await p.click('[data-inicio-filtro="general"]'); await p.waitForTimeout(400)
  const act = await p.evaluate(() => { const e = document.querySelector('[data-inicio-filtro="general"]'); return [getComputedStyle(e).color, getComputedStyle(e).backgroundColor] })
  await p.click('[data-inicio-filtro="todos"]'); await p.waitForTimeout(400)
  const min = Math.min(...res.map((r) => r[1]))
  ok(min >= 4.5, `${tag}: contraste mínimo ${min} (${res.length} textos) ${res.filter((r) => r[1] < 4.5).map((r) => r.join('=')).join(' ')}`)
  console.log('   ', res.filter((r, i, a) => a.findIndex((x) => x[0] === r[0]) === i).map((r) => r.join(' ')).join(' | '), '| activo general', act.join(' / '))
  await (await p.$('[data-inicio-preguntas]')).screenshot({ path: `${OUT}/${tag}.png` })
  if (n === 'movil') { await p.click('[data-inicio-filtro="niveles"]');await p.waitForTimeout(400); await (await p.$('[data-inicio-preguntas]')).screenshot({ path: `${OUT}/${tag}-filtro-niveles.png` }) }
  await ctx.close()
}
await b.close(); console.log(fallas ? `${fallas} fallas` : 'Todo bien'); process.exit(fallas ? 1 : 0)
