// Mensajes 83 y 85: fondo «Brisa turquesa» (#E6F4F7) en lugar de blanco puro. Revisa los tokens de color de src/index.css:
// los HEX oficiales del Manual de identidad v2.0, la jerarquía fondo → tarjeta y el contraste AA en claro y oscuro,
// también con la marca de cada escuela, y que las bandas públicas no vuelvan al blanco.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { brandTokens, contrast, DEFAULT_BRANDING, mix } from '../src/lib/branding'

const leer = (f: string) => readFileSync(f, 'utf8')
const css = leer('src/index.css')
const bloque = (selector: string) => {
  const m = css.match(new RegExp(`^${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'm'))
  assert.ok(m, `existe ${selector} en index.css`)
  return Object.fromEntries([...m[1].matchAll(/--c-([a-z0-9-]+):\s*(#[0-9a-f]{6});/g)].map((x) => [x[1], x[2]])) as Record<string, string>
}
const claro = bloque(':root')
const oscuro = bloque('.dark')

// 1. HEX oficiales del manual y tarjeta derivada de ellos.
assert.equal(claro.bg, '#e6f4f7', 'fondo general claro = Brisa turquesa')
assert.equal(claro.surface, '#f9fbfd', 'tarjetas y superficies elevadas')
assert.equal(claro['surface-2'], mix(claro.bg, claro.heading, 0.02), 'superficie de apoyo = fondo con 2 % de marino')
assert.equal(claro.line, mix(claro.bg, claro.heading, 0.08), 'línea = fondo con 8 % de marino')
const [r, g, b] = [1, 3, 5].map((i) => parseInt(claro.bg.slice(i, i + 2), 16))
assert.ok(b >= g && g > r, 'el fondo tira a azul, no a verde menta')
// Los fondos fijos fuera de index.css siguen al token.
const marca = leer('src/lib/branding.ts')
assert.ok(marca.includes(`SUPERFICIES_CLARAS = ['${claro.surface}', '${claro.bg}', '${claro['surface-2']}']`), 'branding.ts usa las superficies de index.css')
assert.ok(marca.includes(`FONDOS_PUBLICOS_CLAROS = ['${claro.surface}', '${claro.bg}']`), 'branding.ts usa los fondos públicos de index.css')
assert.ok(leer('src/lib/menuColor.ts').includes(`fondo: '${claro.bg}', superficie: '${claro.surface}'`), 'la vista previa de marca usa el fondo claro')
assert.deepEqual([claro.heading, claro.ink, claro.primary, claro.accent], ['#101d32', '#243247', '#1769d2', '#35c5d9'], 'marino, texto, eléctrico y cian')
assert.deepEqual([oscuro.bg, oscuro.surface, oscuro.accent], ['#0a1322', '#101d32', '#35c5d9'], 'paleta oscura oficial')
console.log('✓ Tokens con los HEX del manual v2.0 en claro y oscuro')

// 2. Contraste: 4.5:1 el texto en cada fondo donde aparece; 3:1 el borde de los campos y el foco.
let peor = Infinity
const minimo = (nombre: string, texto: string, fondo: string, min: number) => {
  const c = contrast(texto, fondo)
  assert.ok(c >= min, `${nombre}: ${texto} sobre ${fondo} da ${c.toFixed(2)}:1 (mínimo ${min})`)
  if (min === 4.5) peor = Math.min(peor, c)
}
for (const [tema, t] of [['claro', claro], ['oscuro', oscuro]] as const) {
  for (const fondo of ['bg', 'surface', 'surface-2']) {
    for (const texto of ['ink', 'heading', 'muted', 'link', 'success', 'warning', 'danger', 'info']) minimo(`${tema} ${texto}/${fondo}`, t[texto], t[fondo], 4.5)
    for (const borde of ['control', 'focus']) minimo(`${tema} ${borde}/${fondo}`, t[borde], t[fondo], 3)
  }
  for (const estado of ['success', 'warning', 'danger', 'info']) minimo(`${tema} ${estado}`, t[estado], t[`${estado}-bg`], 4.5)
  for (const fondo of ['bg', 'surface']) minimo(`${tema} acento/${fondo}`, t['acento-publico'], t[fondo], 7)
  minimo(`${tema} botón`, t['on-primary'], t.primary, 4.5)
}
// Tarjetas pastel (.subj-*): texto del color y texto común sobre el tono mezclado (con blanco en claro, con la superficie en oscuro).
const tonos = [...css.matchAll(/^\.subj-([a-z]+) \{ --s: (#\w{6}); --s-ink: (#\w{6}); --s-dk: (#\w{6}); --s-ink-dk: (#\w{6}); \}/gm)]
assert.match(css, /^\[class\*='subj-'\] \{ --s-bg: color-mix\(in srgb, var\(--s\) 10%, #ffffff\); \}/m, 'pastel claro sobre blanco')
assert.match(css, /^\[class\*='subj-'\] \{ --s-card: color-mix\(in srgb, var\(--s\) 5%, #ffffff\); \}/m, 'tarjeta pastel más clara que el fondo')
assert.match(css, /:root:not\(\.dark\) \.acceso \.card-tint \{\s*background-color: var\(--c-surface\);/, 'tarjetas públicas en #F9FBFD')
assert.equal(tonos.length, 10, 'los 10 tonos de materias')
for (const [, nombre, s, ink, sDk, inkDk] of tonos) {
  const fondoClaro = mix('#ffffff', s, 0.1)
  const tarjeta = mix('#ffffff', s, 0.05)
  assert.ok(contrast('#ffffff', tarjeta) < contrast('#ffffff', claro.bg) - 0.03, `la tarjeta ${nombre} se distingue del fondo`)
  const fondoOscuro = mix(oscuro.surface, sDk, 0.2)
  for (const texto of [ink, claro.ink, claro.heading, claro.muted, claro.link, claro.success, claro.danger]) minimo(`pastel ${nombre} claro`, texto, fondoClaro, 4.5)
  for (const texto of [ink, claro.ink, claro.heading, claro.muted, claro.link, claro.success, claro.danger]) minimo(`tarjeta ${nombre} clara`, texto, tarjeta, 4.5)
  for (const texto of [inkDk, oscuro.ink, oscuro.heading, oscuro.muted, oscuro.link, oscuro.success, oscuro.danger]) minimo(`pastel ${nombre} oscuro`, texto, fondoOscuro, 4.5)
}
// Marca de cada escuela: su color se respeta y se lee sobre el fondo y la tarjeta.
for (const [primary, accent] of [['#1769d2', '#35c5d9'], ['#6d28d9', '#ea580c'], ['#a5d8ff', '#1e3a8a'], ['#fde68a', '#7c2d12'], ['#8c1d40', '#f0a500'], ['#15803d', '#dc2626']]) {
  const t = brandTokens({ logo: null, primary, accent })
  for (const fondo of [claro.bg, claro.surface, claro['surface-2']]) minimo(`marca ${primary}`, t.primary, fondo, 4.5)
  for (const fondo of [claro.bg, claro.surface]) minimo(`acento ${accent}`, t.accentOnLight, fondo, 7)
}
assert.equal(brandTokens(DEFAULT_BRANDING).primary, '#1769d2', 'el eléctrico no se ajusta')
assert.equal(brandTokens({ logo: null, primary: '#8c1d40', accent: '#f0a500' }).primary, '#8c1d40', 'un color de escuela legible queda igual')
console.log(`✓ Contraste AA de los tokens en claro y oscuro (el texto más justo: ${peor.toFixed(2)}:1)`)

// 3. Las páginas públicas y el acceso no ponen fondos blancos en claro; la placa del logo de cada escuela sí es blanca.
const PUBLICAS = ['Inicio', 'QuienesSomos', 'Precios', 'PreguntasFrecuentesPagina', 'Modulo', 'NoEncontrada', 'DemoLogin', 'Login', 'publico/MarcoPublico', 'publico/PreguntasFrecuentes', 'cuenta/AuthLayout']
for (const f of PUBLICAS) {
  const lineas = leer(`src/pages/${f}.tsx`).split('\n').filter((l) => /(?<![\w:-])bg-(white|\[#fff(fff)?\])(?![/\w])/i.test(l))
  const permitidas = f === 'cuenta/AuthLayout' ? 1 : 0
  assert.equal(lineas.length, permitidas, `${f}: sin fondo blanco puro (${lineas.join(' ').trim()})`)
}
const marco = leer('src/pages/publico/MarcoPublico.tsx')
assert.match(marco, /<header className="[^"]*\bbg-bg\b/, 'encabezado público en el fondo claro')
assert.match(marco, /<footer className="[^"]*\bbg-bg\b/, 'pie público en el fondo claro')
console.log('✓ Páginas públicas y acceso sin fondos blancos puros')

// 4. El manual deja las equivalencias de imprenta pendientes: el código no las menciona.
const archivos = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? archivos(p) : /\.(tsx?|css)$/.test(n) ? [p] : [] })
for (const f of archivos('src')) assert.doesNotMatch(leer(f), /pantone|cmyk/i, `${f}: sin equivalencias de imprenta`)
console.log('✓ Mensaje 83: sin equivalencias Pantone ni CMYK en el código')
