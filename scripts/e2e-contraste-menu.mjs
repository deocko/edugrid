// Mensaje 32: auditoría de contraste de lo nuevo de la navegación, en claro y oscuro y con varias marcas de escuela.
// Mide en el navegador el contraste real de cada texto, ícono y flecha visibles contra su fondo efectivo
// (misma medición que scripts/e2e-contraste-publico.mjs del Mensaje 29): barra lateral con cada grupo abierto,
// modo compacto (nombre al pasar el cursor y opciones al lado), menú deslizable del celular, barra superior,
// buscador con resultados y chips, barra inferior y los accesos rápidos de los tableros.
// Falla si algo no llega a WCAG AA (4.5:1 texto normal; 3:1 texto grande e íconos).
// Uso: con la app servida en QA_URL (por defecto vite preview), node scripts/e2e-contraste-menu.mjs
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const OUT = process.env.QA_OUT ?? 'qa-output/contraste-m32'
mkdirSync(OUT, { recursive: true })
const SEED = readFileSync(new URL('../src/data/seed.json', import.meta.url), 'utf8')

/** Marcas de prueba (datos ficticios): la de EDUGRID y combinaciones difíciles del Mensaje 29. */
const MARCAS = (process.env.QA_MARCAS ?? 'original,violeta-naranja,claro-oscuro,negro-amarillo').split(',')
const COLORES = {
  original: null,
  'violeta-naranja': { primary: '#6d28d9', accent: '#ea580c' },
  'claro-oscuro': { primary: '#a5d8ff', accent: '#1e3a8a' },
  'amarillo-cafe': { primary: '#fde68a', accent: '#7c2d12' },
  'negro-amarillo': { primary: '#111111', accent: '#facc15' },
}
const S = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  docente: { role: 'docente', personId: 't14', name: 'Carmen Escobedo Salinas' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
  alumno: { role: 'alumno', personId: 'al1', name: 'Regina Méndez Ortega' },
}
/** Zonas nuevas o cambiadas por el Mensaje 32 (solo se mide dentro de ellas). */
const ZONAS = ['aside', 'header.sticky', 'nav.fixed', 'dialog[open]', '[data-accesos-rapidos]', '[data-resumen-hijo]', '[data-panel-busqueda]']

const medir = (page, zonas) =>
  page.evaluate((zonas) => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) {
        const cv = document.createElement('canvas')
        cv.width = cv.height = 1
        const g = cv.getContext('2d', { willReadFrequently: true })
        g.clearRect(0, 0, 1, 1)
        g.fillStyle = c
        g.fillRect(0, 0, 1, 1)
        const d = g.getImageData(0, 0, 1, 1).data
        return [d[0], d[1], d[2], d[3] / 255]
      }
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p[3] ?? 1]
    }
    const sobre = (top, bot) => {
      const a = top[3]
      return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]
    }
    const lum = ([r, g, b]) => {
      const f = (v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const contraste = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
      return (x + 0.05) / (y + 0.05)
    }
    const paradas = (img) => {
      const out = []
      const re = /(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi
      for (const m of img.matchAll(re)) out.push(parse(m[1]))
      return out
    }
    const fondos = (el) => {
      const capas = []
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e)
        const img = cs.backgroundImage
        if (img && img !== 'none') {
          if (!img.includes('gradient')) return null
          const ps = paradas(img).filter((c) => c[3] > 0)
          if (ps.length) {
            capas.push(ps)
            if (ps.every((c) => c[3] >= 1)) break
            continue
          }
        }
        const c = parse(cs.backgroundColor)
        if (c[3] > 0) {
          capas.push([c])
          if (c[3] >= 1) break
        }
      }
      // Fondo de la página detrás de todo (el del tema).
      let r = [parse(getComputedStyle(document.body).backgroundColor)]
      for (let i = capas.length - 1; i >= 0; i--) r = capas[i].flatMap((top) => r.map((bot) => sobre(top, bot)))
      return r
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return false
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
      if (el.closest('.sr-only')) return false
      // Detrás de un diálogo abierto no se mide (no se ve).
      const dlg = document.querySelector('dialog[open]')
      if (dlg && !dlg.contains(el)) return false
      return true
    }
    const malos = []
    const vistos = new Set()
    let medidos = 0
    const revisar = (el, tipo, color) => {
      if (vistos.has(el) || !visible(el)) return
      vistos.add(el)
      const bgs = fondos(el)
      if (!bgs) return
      medidos++
      const cs = getComputedStyle(el)
      const px = parseFloat(cs.fontSize)
      const negrita = Number(cs.fontWeight) >= 700
      const grande = px >= 24 || (negrita && px >= 18.66)
      const min = tipo === 'icono' || grande ? 3 : 4.5
      let c = Infinity
      let fg
      let bg
      for (const b of bgs) {
        const f = sobre(parse(color), b)
        const x = contraste(f, b)
        if (x < c) [c, fg, bg] = [x, f, b]
      }
      if (c + 0.005 < min)
        malos.push({ tipo, texto: (el.textContent || el.closest('[aria-label]')?.getAttribute('aria-label') || '').trim().slice(0, 50), contraste: Math.round(c * 100) / 100, min, fg: `rgb(${fg.slice(0, 3).map(Math.round)})`, bg: `rgb(${bg.slice(0, 3).map(Math.round)})` })
    }
    const raices = zonas.flatMap((z) => [...document.querySelectorAll(z)])
    for (const raiz of raices) {
      const tw = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT)
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (!n.textContent.trim()) continue
        const el = n.parentElement
        if (!el || el.closest('svg, script, style, [disabled], option, [data-logo]')) continue
        revisar(el, 'texto', getComputedStyle(el).color)
      }
      for (const svg of raiz.querySelectorAll('svg')) {
        if (svg.closest('[data-logo], [disabled], img') || svg.querySelector('image')) continue
        // Marcas de agua decorativas (opacidad baja a propósito) no son íconos que transmitan información.
        if (svg.parentElement?.className?.toString().includes('opacity-[')) continue
        const cs = getComputedStyle(svg)
        const stroke = cs.stroke && cs.stroke !== 'none' ? cs.stroke : null
        if (!stroke || !(svg.getAttribute('stroke') === 'currentColor' || svg.getAttribute('fill') === 'none')) continue
        revisar(svg, 'icono', stroke.startsWith('url') ? cs.color : stroke)
      }
    }
    return { malos, medidos }
  }, zonas)

const fallos = []
let total = 0
let pantallas = 0
const browser = await chromium.launch()
for (const marca of MARCAS) {
  const seed = JSON.parse(SEED)
  if (COLORES[marca]) seed.meta.branding = { ...(seed.meta.branding ?? {}), logo: null, ...COLORES[marca] }
  const db = JSON.stringify(seed)
  for (const tema of ['claro', 'oscuro']) {
    for (const quien of Object.keys(S)) {
      for (const ancho of [1280, 390]) {
        const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
        await ctx.addInitScript(
          ([s, t, d]) => {
            if (sessionStorage.getItem('c32')) return
            sessionStorage.setItem('c32', '1')
            localStorage.setItem('edugrid.demo.sesion', s)
            localStorage.setItem('edugrid.tema', t)
            localStorage.setItem('edugrid.demo.db.v1', d)
          },
          [JSON.stringify(S[quien]), tema, db],
        )
        const page = await ctx.newPage()
        const anotar = async (estado) => {
          // Espera a que terminen las transiciones (los colores a medio cambio no son los que se ven).
          await page.waitForTimeout(350)
          const { malos, medidos } = await medir(page, ZONAS)
          total += medidos
          pantallas++
          for (const m of malos) fallos.push({ marca, tema, quien, ancho, estado, ...m })
        }
        await page.goto(`${BASE}#/${quien}`)
        await page.locator('header.sticky').waitFor()
        await page.waitForTimeout(300)
        await anotar('tablero')
        if (ancho === 1280) {
          // Cada grupo abierto (acordeón), con su opción activa cuando la hay.
          const grupos = page.locator('aside [data-menu-agrupado] button[data-grupo]')
          for (let i = 0; i < (await grupos.count()); i++) {
            if ((await grupos.nth(i).getAttribute('aria-expanded')) !== 'true') await grupos.nth(i).click()
            await anotar(`grupo ${await grupos.nth(i).getAttribute('data-grupo')}`)
          }
          // Página dentro de un grupo: opción activa (azul primario) y grupo resaltado.
          await page.locator('aside [data-menu-agrupado] ul a:visible').first().click()
          await anotar('opción activa')
          // Buscador con resultados y un chip marcado.
          await page.locator('[data-buscador="barra"] input').fill('a')
          await page.locator('[data-filtros-busqueda] button').nth(1).click()
          await anotar('buscador con filtro')
          await page.keyboard.press('Escape')
          await page.keyboard.press('Escape')
          // Compacto: nombre al pasar el cursor y opciones al lado.
          await page.locator('aside [data-alternar-compacto]').click()
          const g = page.locator('aside button[data-grupo]').first()
          await g.hover()
          await anotar('compacto (nombre)')
          await g.click()
          await anotar('compacto (opciones)')
          if (marca === 'original') await page.screenshot({ path: `${OUT}/${quien}-${tema}-compacto.png` })
        } else {
          await page.locator('[data-abrir-menu]').click()
          const grupos = page.locator('dialog[open] [data-menu-agrupado] button[data-grupo]')
          for (let i = 0; i < (await grupos.count()); i++) {
            if ((await grupos.nth(i).getAttribute('aria-expanded')) !== 'true') await grupos.nth(i).click()
            await anotar(`cajón ${await grupos.nth(i).getAttribute('data-grupo')}`)
          }
          if (marca === 'original') await page.screenshot({ path: `${OUT}/${quien}-${tema}-cajon.png` })
          await page.keyboard.press('Escape')
          await page.locator('[data-buscador-lupa]').click()
          await page.keyboard.type('a')
          await anotar('buscador celular')
        }
        await ctx.close()
      }
    }
    console.log(`✓ ${marca} · ${tema}: 4 perfiles × 2 anchos medidos`)
  }
}
await browser.close()
writeFileSync(`${OUT}/fallos.json`, JSON.stringify(fallos, null, 1))
if (fallos.length) {
  const resumen = new Map()
  for (const f of fallos) {
    const k = JSON.stringify([f.texto, f.tipo, f.fg, f.bg])
    const r = resumen.get(k) ?? { ...f, casos: [] }
    r.casos.push(`${f.marca}/${f.tema}/${f.quien}/${f.ancho}/${f.estado}:${f.contraste}`)
    resumen.set(k, r)
  }
  for (const r of resumen.values()) console.log(`  ✗ «${r.texto}» (${r.tipo}, mín ${r.min}) fg ${r.fg} bg ${r.bg} → ${r.casos.slice(0, 3).join(' ')}${r.casos.length > 3 ? ` …+${r.casos.length - 3}` : ''}`)
  console.log(`\n${fallos.length} mediciones sin contraste suficiente de ${total}`)
  process.exit(1)
}
console.log(`\n✓ Contraste AA en la navegación nueva: ${total} mediciones de texto, íconos y flechas en ${pantallas} estados (${MARCAS.length} marcas × claro/oscuro × 4 perfiles × escritorio y celular)`)
