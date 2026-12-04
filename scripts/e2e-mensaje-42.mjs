// Mensaje 42: el botón flotante de accesibilidad dibuja el símbolo universal (personita con los brazos abiertos)
// y su panel sigue abriendo y cerrando con Escape. Toma capturas del botón en claro y oscuro, escritorio y celular.
// Uso (sin servidor, la demo basta):
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-42.mjs
// También funciona contra el servidor con API (QA_URL=http://localhost:3041/).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m42'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}

const browser = await chromium.launch()
const errores = []
const casos = [
  { nombre: 'escritorio-claro', viewport: { width: 1280, height: 800 }, colorScheme: 'light' },
  { nombre: 'escritorio-oscuro', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' },
  { nombre: 'celular-claro', viewport: { width: 390, height: 844 }, colorScheme: 'light' },
  { nombre: 'celular-oscuro', viewport: { width: 390, height: 844 }, colorScheme: 'dark' },
]

for (const c of casos) {
  const ctx = await browser.newContext({ viewport: c.viewport, colorScheme: c.colorScheme, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => {
    if (location.protocol !== 'about:') localStorage.setItem('edugrid.idioma', 'es')
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errores.push(`${c.nombre}: ${e.message}`))
  await p.goto(`${BASE}#/`)
  const boton = p.locator('[data-boton-accesibilidad]')
  await boton.waitFor()

  // El pictograma: cabeza (círculo relleno), brazos horizontales, cuerpo y dos piernas.
  const svg = await boton.locator('svg').evaluate((el) => ({
    clases: el.getAttribute('class') ?? '',
    circulos: [...el.querySelectorAll('circle')].map((x) => ({ cx: x.getAttribute('cx'), cy: x.getAttribute('cy'), r: x.getAttribute('r'), fill: x.getAttribute('fill') })),
    trazos: [...el.querySelectorAll('path')].map((x) => x.getAttribute('d')),
    ancho: el.getBoundingClientRect().width,
  }))
  const cabeza = svg.circulos.find((x) => x.cx === '12' && x.cy === '4.5' && x.r === '1.8')
  if (!cabeza || cabeza.fill !== 'currentColor') fail(`${c.nombre}: falta la cabeza rellena del pictograma`)
  for (const d of ['M4 9H20', 'M12 9V15', 'M12 15L8 20', 'M12 15L16 20']) if (!svg.trazos.includes(d)) fail(`${c.nombre}: falta el trazo ${d}`)
  if (svg.clases.includes('lucide-accessibility')) fail(`${c.nombre}: sigue el glifo abstracto de Lucide`)
  if (Math.round(svg.ancho) !== 26) fail(`${c.nombre}: el ícono mide ${svg.ancho}px, no 26`)
  const caja = await boton.boundingBox()
  if (Math.round(caja.width) !== 48 || Math.round(caja.height) !== 48) fail(`${c.nombre}: el botón ya no mide 48 px`)
  if ((await boton.getAttribute('aria-label')) !== 'Opciones de accesibilidad') fail(`${c.nombre}: cambió la etiqueta del botón`)
  if ((await boton.innerText()).trim() !== '') fail(`${c.nombre}: el botón tiene texto dentro`)
  await boton.screenshot({ path: `${SALIDA}/boton-${c.nombre}.png` })

  // El panel sigue abriendo, y Escape lo cierra y devuelve el foco al botón.
  await boton.click()
  const panel = p.getByRole('dialog', { name: 'Accesibilidad' })
  await panel.waitFor()
  await p.screenshot({ path: `${SALIDA}/panel-${c.nombre}.png` })
  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  if (!(await boton.evaluate((el) => el === document.activeElement))) fail(`${c.nombre}: Escape no devolvió el foco al botón`)
  step(`${c.nombre}: personita con los brazos abiertos en el botón de 48 px; el panel abre y Escape lo cierra`)
  await ctx.close()
}

if (errores.length) fail(`Errores en la página:\n${errores.join('\n')}`)
await browser.close()
console.log('Mensaje 42: todo en verde')
