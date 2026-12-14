// Mensaje 50: con sesión iniciada no hay botón flotante de accesibilidad; el panel se abre desde un ícono del
// encabezado (junto a la campana), como desplegable debajo del botón y dentro de la ventana. Sin sesión, el flotante
// sigue abajo a la derecha. Recorre escritorio, tableta y celular en claro y oscuro, y toma capturas.
// Uso (sin servidor, la demo basta):
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-50.mjs
// También funciona contra el servidor con API (QA_URL=http://localhost:3041/).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m50'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}

const browser = await chromium.launch()
const errores = []
const nuevo = async (c) => {
  const ctx = await browser.newContext({ viewport: c.viewport, colorScheme: c.colorScheme, deviceScaleFactor: 1, ...(c.extra ?? {}) })
  await ctx.addInitScript(() => {
    if (location.protocol !== 'about:') localStorage.setItem('edugrid.idioma', 'es')
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errores.push(`${c.nombre}: ${e.message}`))
  return { ctx, p }
}

// Entra a la demo con el perfil pedido desde «Ver demo».
const entrarDemo = async (p, rol) => {
  await p.goto(`${BASE}#/demo`)
  const tarjeta = p.locator('section', { has: p.locator(`#cuenta-${rol}`) })
  await tarjeta.getByRole('button').last().click()
  await p.locator('header [data-boton-accesibilidad="barra"]').waitFor()
}

// ── (a) Con sesión: sin flotante, ícono en el encabezado, panel desplegable que funciona.
const casos = [
  { nombre: 'escritorio-claro', viewport: { width: 1280, height: 800 }, colorScheme: 'light', rol: 'admin' },
  { nombre: 'escritorio-oscuro', viewport: { width: 1280, height: 800 }, colorScheme: 'dark', rol: 'admin' },
  { nombre: 'tableta-claro', viewport: { width: 820, height: 1180 }, colorScheme: 'light', rol: 'docente' },
  { nombre: 'celular-claro', viewport: { width: 390, height: 844 }, colorScheme: 'light', rol: 'familia', extra: { isMobile: true, hasTouch: true } },
  { nombre: 'celular-oscuro', viewport: { width: 390, height: 844 }, colorScheme: 'dark', rol: 'alumno', extra: { isMobile: true, hasTouch: true } },
  { nombre: 'celular-360', viewport: { width: 360, height: 740 }, colorScheme: 'light', rol: 'admin', extra: { isMobile: true, hasTouch: true } },
]

for (const c of casos) {
  const { ctx, p } = await nuevo(c)
  await entrarDemo(p, c.rol)
  if ((await p.locator('[data-boton-accesibilidad="flotante"]').count()) !== 0) fail(`${c.nombre}: con sesión sigue el botón flotante`)
  if ((await p.locator('[data-boton-accesibilidad]').count()) !== 1) fail(`${c.nombre}: hay más de un botón de accesibilidad`)
  const boton = p.locator('header [data-boton-accesibilidad="barra"]')
  if (!(await boton.isVisible())) fail(`${c.nombre}: el ícono del encabezado no se ve`)
  if ((await boton.getAttribute('aria-label')) !== 'Opciones de accesibilidad') fail(`${c.nombre}: cambió la etiqueta del botón`)
  // Junto a la campana (después de ella), mismo alto y mismo color de ícono.
  const campana = p.locator('header a[href="#/notificaciones"]')
  const [bc, ba] = [await campana.boundingBox(), await boton.boundingBox()]
  if (!bc || !ba || ba.x <= bc.x || Math.abs(ba.y - bc.y) > 1 || Math.round(ba.height) !== Math.round(bc.height)) fail(`${c.nombre}: el ícono no está junto a la campana ${JSON.stringify({ bc, ba })}`)
  const colorDe = (l) => l.evaluate((el) => getComputedStyle(el).color)
  if ((await colorDe(boton)) !== (await colorDe(campana))) fail(`${c.nombre}: el ícono no tiene el color de la campana`)
  if (ba.x + ba.width > c.viewport.width) fail(`${c.nombre}: el ícono se sale de la ventana`)
  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (desborde > 0) fail(`${c.nombre}: el encabezado ya no cabe (desborda ${desborde}px)`)
  // La personita es la misma (Mensaje 42).
  if ((await boton.locator('svg circle[cx="12"][cy="5"][r="2"]').count()) !== 1) fail(`${c.nombre}: el ícono no es la personita`)
  await p.locator('header.sticky').screenshot({ path: `${SALIDA}/encabezado-${c.nombre}.png` })

  // Abre el panel debajo del botón, dentro de la ventana y por encima del contenido.
  await boton.click()
  const panel = p.getByRole('dialog', { name: 'Accesibilidad' })
  await panel.waitFor()
  if ((await boton.getAttribute('aria-expanded')) !== 'true') fail(`${c.nombre}: el botón no dice que está abierto`)
  const bp = await panel.boundingBox()
  if (bp.y < ba.y + ba.height) fail(`${c.nombre}: el panel no abre debajo del botón`)
  if (bp.x < 0 || bp.x + bp.width > c.viewport.width) fail(`${c.nombre}: el panel se sale de la ventana ${JSON.stringify(bp)}`)
  if (bp.y + bp.height > c.viewport.height) fail(`${c.nombre}: el panel se sale por abajo ${JSON.stringify(bp)}`)
  if (c.viewport.width >= 640 && Math.abs(bp.x + bp.width - (ba.x + ba.width)) > 1) fail(`${c.nombre}: el panel no está alineado a la derecha del botón`)
  const encima = await panel.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const puntos = [[r.left + 10, r.top + 10], [r.right - 10, r.top + 10], [r.left + r.width / 2, r.top + r.height / 2], [r.left + 10, r.bottom - 10], [r.right - 10, r.bottom - 10]]
    return puntos.every(([x, y]) => el.contains(document.elementFromPoint(x, y)))
  })
  if (!encima) fail(`${c.nombre}: el panel queda tapado por otro elemento`)
  // Las 5 opciones están; el contraste alto se aplica al momento.
  for (const n of ['Contraste alto', 'Reducir movimiento', 'Subrayar enlaces', 'Resaltar el foco del teclado']) await panel.getByRole('switch', { name: n }).waitFor()
  await panel.getByText('Muy grande', { exact: true }).waitFor()
  await panel.getByRole('switch', { name: 'Contraste alto' }).click()
  if (!(await p.evaluate(() => document.documentElement.classList.contains('a11y-contraste')))) fail(`${c.nombre}: el contraste alto no se aplicó`)
  await p.screenshot({ path: `${SALIDA}/panel-${c.nombre}.png` })
  // Con scroll de la página el panel sigue entero y por encima.
  await p.mouse.wheel(0, 600)
  await p.waitForTimeout(150)
  if (!(await panel.isVisible())) fail(`${c.nombre}: el panel se esconde al hacer scroll`)
  // Escape cierra y devuelve el foco al ícono.
  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  if (!(await boton.evaluate((el) => el === document.activeElement))) fail(`${c.nombre}: Escape no devolvió el foco al ícono`)
  // Clic fuera también cierra.
  await boton.click()
  await panel.waitFor()
  await p.mouse.click(5, c.viewport.height / 2)
  await panel.waitFor({ state: 'detached' })
  // Deja todo como estaba.
  await boton.click()
  await panel.getByRole('button', { name: 'Restablecer' }).click()
  await p.keyboard.press('Escape')
  step(`${c.nombre} (${c.rol}): sin flotante; ícono junto a la campana abre el panel debajo, dentro de la ventana; contraste se aplica; Escape y clic fuera cierran`)
  await ctx.close()
}

// ── (b) Sin sesión: el flotante sigue abajo a la derecha y abre el panel.
for (const c of [
  { nombre: 'publico-escritorio', viewport: { width: 1280, height: 800 }, colorScheme: 'light', ruta: '/iniciar-sesion' },
  { nombre: 'publico-celular-oscuro', viewport: { width: 390, height: 844 }, colorScheme: 'dark', ruta: '/accesibilidad', extra: { isMobile: true, hasTouch: true } }, // Mensaje 62: en el inicio a 390 px va en la pastilla
]) {
  const { ctx, p } = await nuevo(c)
  await p.goto(`${BASE}#${c.ruta}`)
  const boton = p.locator('[data-boton-accesibilidad="flotante"]')
  await boton.waitFor()
  const b = await boton.boundingBox()
  if (Math.round(b.width) !== 48 || b.x + b.width < c.viewport.width - 24 || b.y + b.height < c.viewport.height - 40) fail(`${c.nombre}: el flotante no está abajo a la derecha ${JSON.stringify(b)}`)
  await boton.click()
  const panel = p.getByRole('dialog', { name: 'Accesibilidad' })
  await panel.waitFor()
  await p.screenshot({ path: `${SALIDA}/${c.nombre}.png` })
  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  if (!(await boton.evaluate((el) => el === document.activeElement))) fail(`${c.nombre}: Escape no devolvió el foco al flotante`)
  step(`${c.nombre}: sin sesión el flotante sigue abajo a la derecha y abre el panel`)
  await ctx.close()
}

if (errores.length) fail(`Errores en la página:\n${errores.join('\n')}`)
await browser.close()
console.log('Mensaje 50: todo en verde')
