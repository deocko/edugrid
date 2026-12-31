// Mensaje 42: el botón flotante de accesibilidad dibuja el símbolo universal (personita con los brazos abiertos),
// tiene el diseño de la marca (degradado, anillo cyan, crecimiento leve sin movimiento reducido) y su panel sigue abriendo y cerrando con Escape. Toma capturas del botón en claro y oscuro, escritorio y celular.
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
  // Mensaje 62: a 390 px las páginas con pastilla de idioma y tema llevan el botón ahí; el flotante (el que se
  // revisa aquí) sigue en las que no la tienen, como /accesibilidad.
  await p.goto(`${BASE}#${c.viewport.width < 640 ? '/accesibilidad' : '/'}`)
  const boton = p.locator('[data-boton-accesibilidad="flotante"]')
  await boton.waitFor()

  // El pictograma: cabeza de anillo, brazos en sonrisa, cuerpo corto y piernas en V invertida.
  const svg = await boton.locator('svg').evaluate((el) => ({
    clases: el.getAttribute('class') ?? '',
    circulos: [...el.querySelectorAll('circle')].map((x) => ({ cx: x.getAttribute('cx'), cy: x.getAttribute('cy'), r: x.getAttribute('r'), fill: x.getAttribute('fill') })),
    trazos: [...el.querySelectorAll('path')].map((x) => x.getAttribute('d')),
    ancho: el.getBoundingClientRect().width,
  }))
  const cabeza = svg.circulos.find((x) => x.cx === '12' && x.cy === '5' && x.r === '2')
  if (!cabeza || (cabeza.fill && cabeza.fill !== 'none')) fail(`${c.nombre}: falta la cabeza de anillo (hueca) del pictograma`)
  for (const d of ['M5 9.5 Q12 12 19 9.5', 'M12 10.75v1.75', 'm12 12.5-3.2 7.5', 'm12 12.5 3.2 7.5']) if (!svg.trazos.includes(d)) fail(`${c.nombre}: falta el trazo ${d}`)
  if (svg.clases.includes('lucide-accessibility')) fail(`${c.nombre}: sigue el glifo abstracto de Lucide`)
  if (Math.round(svg.ancho) !== 26) fail(`${c.nombre}: el ícono mide ${svg.ancho}px, no 26`)
  const caja = await boton.boundingBox()
  if (Math.round(caja.width) !== 48 || Math.round(caja.height) !== 48) fail(`${c.nombre}: el botón ya no mide 48 px`)
  if ((await boton.getAttribute('aria-label')) !== 'Opciones de accesibilidad') fail(`${c.nombre}: cambió la etiqueta del botón`)
  if ((await boton.innerText()).trim() !== '') fail(`${c.nombre}: el botón tiene texto dentro`)
  // Diseño: degradado azul → marino, anillo cyan de 2 px, ícono blanco, sin transformación en reposo.
  const estilo = await boton.evaluate((el) => {
    const cs = getComputedStyle(el)
    return { fondo: cs.backgroundImage, borde: cs.borderTopColor, grosor: cs.borderTopWidth, color: cs.color, transform: cs.transform }
  })
  if (!estilo.fondo.includes('rgb(23, 105, 210)') || !estilo.fondo.includes('rgb(16, 29, 50)')) fail(`${c.nombre}: falta el degradado azul → marino (${estilo.fondo})`)
  if (estilo.borde !== 'rgb(53, 197, 217)' || estilo.grosor !== '2px') fail(`${c.nombre}: falta el anillo cyan de 2 px (${estilo.borde} ${estilo.grosor})`)
  if (estilo.color !== 'rgb(255, 255, 255)') fail(`${c.nombre}: el ícono no es blanco (${estilo.color})`)
  await boton.screenshot({ path: `${SALIDA}/boton-${c.nombre}.png` })

  // Al pasar el cursor crece a 1.06; con «Reducir movimiento» del panel no crece.
  await boton.hover()
  await p.waitForTimeout(300)
  const escala = () => boton.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)
  if (Math.abs((await escala()) - 1.06) > 0.001) fail(`${c.nombre}: al pasar el cursor no crece a 1.06`)
  await p.evaluate(() => document.documentElement.classList.add('a11y-sin-movimiento'))
  if ((await escala()) !== 1) fail(`${c.nombre}: con «Reducir movimiento» el botón sigue creciendo`)
  await p.evaluate(() => document.documentElement.classList.remove('a11y-sin-movimiento'))
  await p.mouse.move(0, 0)

  // El panel sigue abriendo, y Escape lo cierra y devuelve el foco al botón.
  await boton.click()
  const panel = p.getByRole('dialog', { name: 'Accesibilidad' })
  await panel.waitFor()
  await p.screenshot({ path: `${SALIDA}/panel-${c.nombre}.png` })
  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  if (!(await boton.evaluate((el) => el === document.activeElement))) fail(`${c.nombre}: Escape no devolvió el foco al botón`)
  step(`${c.nombre}: personita en el botón de 48 px con degradado, anillo cyan y crecimiento al pasar; el panel abre y Escape lo cierra`)
  await ctx.close()
}

// Con prefers-reduced-motion del sistema, el botón no crece ni anima.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  await p.goto(`${BASE}#/`)
  const boton = p.locator('[data-boton-accesibilidad="flotante"]')
  await boton.hover()
  await p.waitForTimeout(300)
  const t = await boton.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)
  if (t !== 1) fail('Con prefers-reduced-motion el botón sigue creciendo')
  step('Con prefers-reduced-motion del sistema el botón no crece')
  await ctx.close()
}

if (errores.length) fail(`Errores en la página:\n${errores.join('\n')}`)
await browser.close()
console.log('Mensaje 42: todo en verde')
