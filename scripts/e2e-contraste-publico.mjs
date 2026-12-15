// Auditoría de contraste de las páginas públicas con varias marcas de escuela (Mensaje 29, seguimiento).
// Para cada combinación de colores y cada tema (claro/oscuro) mide, en el navegador, el contraste real
// de cada texto, enlace e ícono visible contra su fondo efectivo. Falla si alguno no llega a WCAG AA
// (4.5:1 texto normal; 3:1 texto grande e íconos). También revisa pantallas internas (Admin, Familia, Pagos).
// Uso: con la app servida en QA_URL (por defecto vite preview), node scripts/e2e-contraste-publico.mjs
// Con QA_SERVIDOR (servidor propio: npm run build:servidor && npm run servidor) también revisa el inicio de
// sesión con la marca de la escuela (?escuela=<subdominio>), registrando una escuela de prueba por marca.
// Las páginas públicas deben quedar en verde; las internas solo informan (avisos previos no bloquean),
// salvo con QA_INTERNAS_ESTRICTO=si.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SERVIDOR = process.env.QA_SERVIDOR ?? ''
const OUT = process.env.QA_OUT ?? 'qa-output/contraste'
mkdirSync(OUT, { recursive: true })

/** Combinaciones de marca (datos de prueba): original, primario oscuro + acento brillante, primario claro + acento oscuro… */
const MARCAS = [
  { id: 'original', primary: '#1769d2', accent: '#35c5d9' },
  { id: 'violeta-naranja', primary: '#6d28d9', accent: '#ea580c' },
  { id: 'claro-oscuro', primary: '#a5d8ff', accent: '#1e3a8a' },
  { id: 'amarillo-cafe', primary: '#fde68a', accent: '#7c2d12' },
  { id: 'vino-ambar', primary: '#8c1d40', accent: '#f0a500' },
  { id: 'negro-amarillo', primary: '#111111', accent: '#facc15' },
  { id: 'verde-rojo', primary: '#15803d', accent: '#dc2626' },
]
const PUBLICAS = ['/', '/iniciar-sesion', '/demo', '/registro-escuela', '/privacidad', '/terminos', '/aviso-privacidad', '/acuerdo-tratamiento-datos', '/licencia-uso', '/accesibilidad', '/precios', '/preguntas-frecuentes', '/modulo/academico', '/modulo/alumnos', '/modulo/asistencia', '/modulo/administracion', '/modulo/academico/calificaciones', '/modulo/alumnos/credencial-qr', '/modulo/asistencia/alertas', '/modulo/administracion/procesos']
const INTERNAS = [
  ['admin', '/admin'],
  ['familia', '/familia'],
  ['familia', '/familia/pagos'],
]
const S = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
}

const fallos = []
const browser = await chromium.launch()

/** Mide en la página: devuelve los elementos visibles con contraste insuficiente. */
const medir = (page) =>
  page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) {
        // oklch(), color-mix(), color(srgb …): se pinta un píxel en un canvas y se lee.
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
    /** Colores de un degradado (linear-gradient(…)): cada parada es un fondo posible. */
    const paradas = (img) => {
      const out = []
      const re = /(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi
      for (const m of img.matchAll(re)) out.push(parse(m[1]))
      return out
    }
    /**
     * Fondos efectivos: se acumulan los fondos semitransparentes hasta uno opaco. Si hay un degradado,
     * se devuelve un fondo por parada (el texto debe leerse sobre todas). null si hay una imagen detrás.
     */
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
      let r = [[255, 255, 255, 1]]
      for (let i = capas.length - 1; i >= 0; i--) r = capas[i].flatMap((top) => r.map((bot) => sobre(top, bot)))
      return r
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return false
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
      if (el.closest('[aria-hidden="true"]') && el.tagName !== 'svg' && !el.closest('svg')) return false
      if (el.closest('.sr-only')) return false
      return true
    }
    const malos = []
    const vistos = new Set()
    const revisar = (el, tipo, color) => {
      if (vistos.has(el) || !visible(el)) return
      vistos.add(el)
      const bgs = fondos(el)
      if (!bgs) return
      const cs = getComputedStyle(el)
      const px = parseFloat(cs.fontSize)
      const negrita = Number(cs.fontWeight) >= 700
      const grande = px >= 24 || (negrita && px >= 18.66)
      // El acento de los héroes públicos pide 7:1 (AAA): naranja sobre violeta pasa AA por poco y no se lee.
      const min = el.closest('.text-acento-publico') ? 7 : tipo === 'icono' || grande ? 3 : 4.5
      let c = Infinity
      let fg
      let bg
      for (const b of bgs) {
        const f = sobre(parse(color), b)
        const x = contraste(f, b)
        if (x < c) [c, fg, bg] = [x, f, b]
      }
      if (c + 0.005 < min)
        malos.push({ tipo, texto: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 60), contraste: Math.round(c * 100) / 100, min, fg: `rgb(${fg.slice(0, 3).map(Math.round)})`, bg: `rgb(${bg.slice(0, 3).map(Math.round)})` })
    }
    // Textos (nodos de texto directos), excluyendo controles deshabilitados (WCAG los exime).
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim()) continue
      const el = n.parentElement
      if (!el || el.closest('svg, script, style, [disabled], [aria-disabled="true"], option')) continue
      revisar(el, 'texto', getComputedStyle(el).color)
    }
    // Íconos sueltos (svg con trazo currentColor) fuera de logos e imágenes.
    for (const svg of document.querySelectorAll('svg')) {
      if (svg.closest('[data-logo], [disabled], img') || svg.querySelector('image')) continue
      const cs = getComputedStyle(svg)
      const stroke = cs.stroke && cs.stroke !== 'none' ? cs.stroke : null
      if (!stroke || !(svg.getAttribute('stroke') === 'currentColor' || svg.getAttribute('fill') === 'none')) continue
      revisar(svg, 'icono', stroke.startsWith('url') ? cs.color : stroke)
    }
    return malos
  })

for (const tema of ['claro', 'oscuro']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
  const page = await ctx.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  // La base de demostración se crea al entrar la primera vez con una sesión.
  await page.goto(`${BASE}#/demo`)
  await page.evaluate((s) => localStorage.setItem('edugrid.demo.sesion', s), JSON.stringify(S.admin))
  await page.goto(`${BASE}?v=0#/admin/configuracion`)
  // Elegir una escuela de ejemplo escribe la base; luego cada marca se pone a mano (sin logo).
  await page.getByRole('button', { name: /Colegio Arboleda/ }).click()
  await page.waitForFunction(() => !!localStorage.getItem('edugrid.demo.db.v1'))
  let v = 0
  for (const marca of MARCAS) {
    // La marca se guarda en la base de demostración del navegador, como lo hace la dirección en Configuración → Marca.
    await page.evaluate((m) => {
      const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
      db.meta.branding = { logo: null, primary: m.primary, accent: m.accent }
      localStorage.setItem('edugrid.demo.db.v1', JSON.stringify(db))
      localStorage.removeItem('edugrid.demo.sesion')
    }, marca)
    const rutas = [...PUBLICAS.map((r) => [null, r]), ...INTERNAS]
    for (const [quien, ruta] of rutas) {
      await page.evaluate((s) => (s ? localStorage.setItem('edugrid.demo.sesion', s) : localStorage.removeItem('edugrid.demo.sesion')), quien ? JSON.stringify(S[quien]) : null)
      for (const ancho of [1280, 390]) {
        await page.setViewportSize({ width: ancho, height: 900 })
        await page.goto(`${BASE}?v=${++v}#${ruta}`)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(150)
        const malos = await medir(page)
        for (const m of malos) fallos.push({ marca: marca.id, tema, ruta, ancho, ...m })
        if (marca.id === 'violeta-naranja' && (ruta === '/' || ruta === '/demo')) await page.screenshot({ path: `${OUT}/${marca.id}-${tema}-${ruta === '/' ? 'login' : 'demo'}-${ancho}.png` })
      }
    }
    console.log(`✓ ${tema} · ${marca.id}: ${rutas.length} pantallas × 2 anchos medidas`)
  }
  if (errores.length) fallos.push({ tema, errores })
  await ctx.close()
}
await browser.close()

// Inicio de sesión con la marca de la escuela (necesita el servidor: la dirección se resuelve con la API).
if (SERVIDOR) {
  const sufijo = Date.now().toString(36)
  const api = async (ruta, cuerpo, token) => {
    const headers = { 'content-type': 'application/json' }
    if (token) headers.authorization = `Bearer ${token}`
    const r = await fetch(new URL(`api/${ruta}`, SERVIDOR), { method: 'POST', headers, body: JSON.stringify(cuerpo) })
    return { status: r.status, body: await r.json().catch(() => ({})) }
  }
  const b2 = await chromium.launch()
  for (const marca of MARCAS) {
    const reg = await api('cuenta/registro', {
      aceptaTerminos: true,
      escuela: { nombre: `Colegio Contraste ${marca.id} ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${marca.id}.${sufijo}@example.com` },
      admin: { nombre: 'Dirección Contraste (prueba)', correo: `dir.${marca.id}.${sufijo}@example.com`, contrasena: 'Contraste-2026-ok' },
    })
    if (reg.status >= 300) throw new Error(`No se pudo registrar la escuela de prueba: ${JSON.stringify(reg.body)}`)
    const r = await api('datos', { op: 'meta', cambios: { branding: { logo: null, primary: marca.primary, accent: marca.accent } } }, reg.body.token)
    if (r.status !== 200) throw new Error('No se guardó la marca de prueba')
    const sub = reg.body.escuela.subdominio
    for (const tema of ['claro', 'oscuro']) {
      const ctx = await b2.newContext({ colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
      await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
      const page = await ctx.newPage()
      for (const ancho of [1280, 390]) {
        await page.setViewportSize({ width: ancho, height: 900 })
        await page.goto(`${SERVIDOR}?escuela=${sub}#/`)
        await page.locator('[data-titulo-acceso]').waitFor()
        if (marca.id !== 'original') await page.locator('style[data-marca-acceso]').waitFor({ state: 'attached' })
        await page.waitForTimeout(150)
        for (const m of await medir(page)) fallos.push({ marca: marca.id, tema, ruta: '/ (escuela)', ancho, ...m })
        if (marca.id === 'violeta-naranja') await page.screenshot({ path: `${OUT}/${marca.id}-${tema}-login-escuela-${ancho}.png` })
      }
      await ctx.close()
    }
    console.log(`✓ login con marca de la escuela · ${marca.id}: claro y oscuro, 2 anchos`)
  }
  await b2.close()
}
writeFileSync(`${OUT}/fallos.json`, JSON.stringify(fallos, null, 1))

const RUTAS_INTERNAS = new Set(INTERNAS.map(([, r]) => r))
const estricto = process.env.QA_INTERNAS_ESTRICTO === 'si'
const imprimir = (lista) => {
  const resumen = new Map()
  for (const f of lista) {
    const k = JSON.stringify([f.ruta, f.texto, f.tipo, f.min, f.fg, f.bg])
    const r = resumen.get(k) ?? { ...f, casos: [] }
    r.casos.push(`${f.marca}/${f.tema}/${f.ancho}:${f.contraste}`)
    resumen.set(k, r)
  }
  for (const r of resumen.values()) console.log(`  ✗ ${r.ruta} «${r.texto}» (${r.tipo}, mín ${r.min}) fg ${r.fg} bg ${r.bg} → ${r.casos.slice(0, 4).join(' ')}${r.casos.length > 4 ? ` …+${r.casos.length - 4}` : ''}`)
}
const publicas = fallos.filter((f) => !RUTAS_INTERNAS.has(f.ruta))
const internas = fallos.filter((f) => RUTAS_INTERNAS.has(f.ruta))
if (internas.length) {
  console.log(`\nAvisos en pantallas internas (${internas.length} mediciones; ${estricto ? 'bloquean' : 'no bloquean'}):`)
  imprimir(internas)
}
if (publicas.length) {
  console.log(`\nPáginas públicas sin contraste suficiente (${publicas.length} mediciones):`)
  imprimir(publicas)
}
if (publicas.length || (estricto && internas.length)) process.exit(1)
console.log(`\n✓ Páginas públicas${SERVIDOR ? ' (incluido el login con la marca de la escuela)' : ''}: todo texto, enlace e ícono con contraste AA (y 7:1 en el acento de los héroes) con ${MARCAS.length} marcas, en claro y oscuro`)
