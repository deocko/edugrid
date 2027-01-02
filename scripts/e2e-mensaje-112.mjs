// Mensaje 112 — paletas contraídas y vista previa viva en Configuración → Marca. En «Paletas de color» y en «Colores de
// tarjetas», a 360, 390, 768, 1024 y 1280 px, en claro y oscuro, comprueba que:
//   (a) al abrir, todas las familias están contraídas, con su nombre y sus seis muestras, y en el celular cada bloque se
//       recorre en menos de dos pantallas;
//   (b) al tocar una se expande solo ella, sin que el renglón tocado se mueva de lugar, y la vista previa, siempre a la
//       vista, toma sus colores sin guardar nada;
//   (c) al elegir un color (los seis de cada familia) queda guardado, la vista previa lo muestra y la familia queda marcada,
//       también contraída; «EDUGRID», «Sin color», «Color de cada sección» y «Volver a los colores originales» funcionan;
//   (d) todo texto de la pantalla contrasta 4.5:1 (en la vista previa también los íconos), también con contraste alto; lo
//       que se toca mide 44 px o más y nada se desborda.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/ npm run prueba:familias-color
//   (QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m112)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { build } from 'esbuild'
import { medir as medirContraste } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const BASE = process.env.QA_URL ?? 'http://localhost:4186/'
const FOTOS = process.env.QA_FOTOS === '1'
if (FOTOS) mkdirSync('qa-output/m112', { recursive: true })
const TMP = new URL('../node_modules/.tmp/familias-e2e.mjs', import.meta.url)
await build({
  stdin: { contents: "export { FAMILIAS_TARJETAS, tonoDeTarjetas } from './tarjetas'; export { DEFAULT_BRANDING, rubrosDeMarca } from './branding'; export { coloresDeMarca, paletaDe, PALETAS, tonosPaleta } from './paletas'; export { tonosMenu } from './menuColor'; export { DEFAULT_APPEARANCE } from './appearance'", resolveDir: new URL('../src/lib', import.meta.url).pathname, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: TMP.pathname, logLevel: 'warning',
})
const { FAMILIAS_TARJETAS, tonoDeTarjetas, DEFAULT_BRANDING, rubrosDeMarca, coloresDeMarca, paletaDe, PALETAS, tonosPaleta, tonosMenu, DEFAULT_APPEARANCE } = await import(TMP.href)

const TEMAS = ['claro', 'oscuro']
const ANCHOS = [360, 390, 768, 1024, 1280]
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`
/** Fondos que debe tener cada pieza de la vista previa. */
const conPaleta = (f, i) => {
  const marca = { logo: null, ...coloresDeMarca(f, i) }
  const p = paletaDe(marca)
  const r = rubrosDeMarca(marca)
  return Object.fromEntries(TEMAS.map((t) => {
    const de = (x) => rgb(t === 'claro' ? x.solido : x.oscuro)
    return [t, { menu: rgb(tonosMenu(DEFAULT_APPEARANCE, t, marca).fondo), encabezado: de(r.inicio), tarjeta: de(r.comunicacion), boton: rgb(tonosPaleta(p, t).boton) }]
  }))
}
const conTarjetas = (f, i) => {
  const x = tonoDeTarjetas({ cards: f.colores[i][1] }, DEFAULT_BRANDING)
  return Object.fromEntries(TEMAS.map((t) => {
    const c = rgb(t === 'claro' ? x.solido : x.oscuro)
    return [t, { menu: rgb(tonosMenu(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING).fondo), encabezado: c, tarjeta: c, boton: rgb(DEFAULT_BRANDING.primary) }]
  }))
}
const BLOQUES = [
  { nombre: 'Paletas de color', lista: '[data-paletas]', familias: PALETAS, piezas: conPaleta, guardado: (f, i) => `Guardada: ${f.nombre}${i ? `, ${f.colores[i][0]}` : ''}` },
  { nombre: 'Colores de tarjetas', lista: '[data-colores-tarjetas]', familias: FAMILIAS_TARJETAS, piezas: conTarjetas, guardado: (f, i) => `Guardado: Tarjetas: ${f.colores[i][0]} (${f.nombre})` },
]

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const debe = (que, a, b) => a === b || falla(`${que}: ${a}, se esperaba ${b}`)
let mediciones = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadro = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
const tema = (page, t) => page.evaluate((t) => document.documentElement.classList.toggle('dark', t === 'oscuro'), t)

async function abrir(ancho) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: FOTOS ? 2 : 1 })
  await ctx.addInitScript(() => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', 'claro')
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => falla(`${ancho} px: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: 'Ingresar como administración.' }).click()
  await page.waitForSelector('#contenido [data-tarjeta-principal]')
  await page.evaluate(() => (location.hash = '/admin/configuracion'))
  await page.waitForSelector('[data-colores-tarjetas]')
  await page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important }' })
  return page
}

const seccion = (page, b) => page.locator('section', { has: page.locator(b.lista) })
const expandidas = (page, b) => page.locator(`${b.lista} [aria-expanded=true]`).evaluateAll((l) => l.map((e) => e.dataset.abrirFamilia).join())
const hojas = (page) => page.evaluate(() => [...document.querySelectorAll('style[data-marca-escuela], style[data-menu-escuela], style[data-tarjetas-escuela]')].map((e) => e.textContent).join('\n'))

/** Contraste, tamaño de lo que se toca y desborde. */
async function medir(page, que) {
  mediciones++
  for (const x of await medirContraste(page, { estricto: '[data-previa-color]' })) falla(`${que}: ${x.tipo} «${x.texto}» da ${x.contraste}:1 (mínimo ${x.min}; ${x.fg} sobre ${x.bg})`)
  const r = await page.evaluate(() => ({
    sobra: document.documentElement.scrollWidth - innerWidth,
    chicos: [...document.querySelectorAll('[data-paletas] button, [data-colores-tarjetas] button')].filter((e) => e.offsetHeight < 44 || e.offsetWidth < 44 || e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute('aria-label') ?? e.textContent),
    cortados: [...document.querySelectorAll('section:has([data-paletas], [data-colores-tarjetas]) :is(p, li, figure, figcaption, span):not([class*=truncate])')].filter((e) => getComputedStyle(e).display !== 'inline' && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 40)),
  }))
  if (r.sobra > 1) falla(`${que}: se desborda ${r.sobra} px`)
  if (r.chicos.length) falla(`${que}: chico o cortado: ${r.chicos.join(', ')}`)
  if (r.cortados.length) falla(`${que}: contenido que no cabe: ${[...new Set(r.cortados)].join(' | ')}`)
}

/** La vista previa: sus piezas con los colores esperados. */
async function previa(page, b, esperado, que) {
  const v = await seccion(page, b).locator('[data-previa-color]').evaluate((e) =>
    Object.fromEntries([...e.querySelectorAll('[data-previa-paleta]')].map((m) => [m.dataset.previaPaleta, Object.fromEntries([...m.querySelectorAll('[data-pieza]')].map((p) => [p.dataset.pieza, getComputedStyle(p).backgroundColor]))])))
  for (const t of TEMAS) for (const [pieza, c] of Object.entries(esperado[t])) debe(`${que}, ${pieza} de la vista previa en ${t}`, v[t]?.[pieza], c)
}

/** (a), (b) y (d) en un ancho. */
async function familias(ancho) {
  const page = await abrir(ancho)
  const inicial = await hojas(page)
  for (const b of BLOQUES) {
    const et = `${b.nombre} ${ancho} px`
    const s = seccion(page, b)
    debe(`${et}: al abrir, todas contraídas`, await expandidas(page, b), '')
    debe(`${et}: familias`, await page.locator(`${b.lista} [data-familia]`).count(), b.familias.length)
    for (const f of b.familias) debe(`${et}: muestras de ${f.nombre}`, await page.locator(`${b.lista} [data-familia=${f.id}] [data-muestra]`).evaluateAll((l) => l.map((e) => e.dataset.muestra).join()), f.colores.map(([, h]) => h).join())
    const alto = (await s.boundingBox()).height
    if (alto > 844 * 1.75) falla(`${et}: contraído mide ${Math.round(alto)} px`)
    if (ancho === 390) console.log(`· ${b.nombre}: contraído a 390 px mide ${Math.round(alto)} px (${(alto / 844).toFixed(1)} pantallas)`)
    for (const t of TEMAS) {
      await tema(page, t)
      await medir(page, `${et} ${t}, contraídas`)
      if (FOTOS) await s.screenshot({ path: `qa-output/m112/${b.lista.slice(6, -1)}-contraidas-${t}-${ancho}.png` })
    }
    await tema(page, 'claro')
    for (const f of b.familias) {
      const que = `${et}, ${f.nombre}`
      const boton = page.locator(`${b.lista} [data-abrir-familia=${f.id}]`)
      await boton.scrollIntoViewIfNeeded()
      // Que no quede debajo de la vista previa fija: así la toca una persona.
      await boton.evaluate((e) => e.closest('li').scrollIntoView({ block: 'nearest' }))
      await cuadro(page)
      const y0 = (await boton.boundingBox()).y
      await boton.click()
      await cuadro(page)
      debe(`${que}: se expande solo ella`, await expandidas(page, b), f.id)
      const m = await page.evaluate(({ lista, id }) => {
        const li = document.querySelector(`${lista} [data-familia=${id}]`)
        const [l, p] = [li.getBoundingClientRect(), li.closest('section').querySelector('[data-previa-color]').getBoundingClientRect()]
        const barra = [...document.querySelectorAll('nav ul, nav')].map((n) => n.getBoundingClientRect()).filter((n) => n.height > 30 && n.height < 120 && n.top > innerHeight / 2 && n.width > 200)[0]
        const enc = document.querySelector('header.sticky').getBoundingClientRect().bottom
        return { y: li.querySelector('button').getBoundingClientRect().y, arriba: l.top, abajo: l.bottom, previa: [p.top, p.bottom], cruza: p.right > l.left && p.left < l.right, piso: barra?.top ?? innerHeight, enc }
      }, { lista: b.lista, id: f.id })
      if (m.y > y0 + 1) falla(`${que}: al tocarla bajó ${Math.round(m.y - y0)} px`)
      if (m.abajo > m.piso + 1) falla(`${que}: lo expandido queda ${Math.round(m.abajo - m.piso)} px debajo de la barra`)
      if (m.previa[0] < m.enc - 1 || m.previa[1] > m.piso) falla(`${que}: la vista previa no queda completa a la vista (${m.previa.map(Math.round)})`)
      if (m.cruza && m.arriba < m.previa[1] - 1) falla(`${que}: la vista previa tapa ${Math.round(m.previa[1] - m.arriba)} px de la familia`)
      await previa(page, b, b.piezas(f, 0), que)
      for (const t of TEMAS) {
        await tema(page, t)
        await medir(page, `${que} ${t}, expandida`)
      }
      if (FOTOS && [390, 1280].includes(ancho) && ['rojo', 'amarillo', 'rosa'].includes(f.id)) for (const t of TEMAS) {
        await tema(page, t)
        await page.screenshot({ path: `qa-output/m112/${b.lista.slice(6, -1)}-${f.id}-${t}-${ancho}.png` })
      }
      await tema(page, 'claro')
    }
    const ultima = b.familias.at(-1).id
    await page.locator(`${b.lista} [data-abrir-familia=${ultima}]`).click()
    debe(`${et}: al volver a tocarla se contrae`, await expandidas(page, b), '')
  }
  debe(`${ancho} px: ver familias no guarda nada`, await hojas(page), inicial)
  // Contraste alto: manda sobre todo lo que no es una muestra.
  await page.evaluate(() => document.documentElement.classList.add('a11y-contraste', 'dark'))
  for (const b of BLOQUES) await page.locator(`${b.lista} [data-abrir-familia=amarillo]`).click()
  await medir(page, `${ancho} px, contraste alto`)
  if (FOTOS && ancho === 390) await page.screenshot({ path: 'qa-output/m112/contraste-alto-390.png' })
  console.log(`· ${ancho} px`)
  await page.context().close()
}

/** (c): elegir los seis colores de cada familia. */
async function elegir(ancho, b) {
  const page = await abrir(ancho)
  const lista = page.locator(b.lista)
  const s = seccion(page, b)
  const inicial = await hojas(page)
  for (const f of b.familias) {
    await lista.locator(`[data-abrir-familia=${f.id}]`).click()
    for (const [i, [nombre, hex]] of f.colores.entries()) {
      const que = `${b.nombre}, ${nombre} (${f.nombre})`
      const antes = await hojas(page)
      await lista.getByRole('radio', { name: `${nombre}, de ${f.nombre}`, exact: true }).click()
      await s.getByText(b.guardado(f, i), { exact: true }).waitFor()
      if ((await hojas(page)) === antes) falla(`${que}: la app no cambió`)
      debe(`${que}: elegido`, await lista.locator('[aria-checked=true]').evaluateAll((l) => l.map((e) => e.dataset.color).join()), hex)
      debe(`${que}: muestra de la vista previa`, await s.locator('[data-previa-color]').getAttribute('data-previa-color'), hex)
      debe(`${que}: ya está en uso`, await s.locator('[data-previa-color]').getAttribute('data-previa-estado'), 'uso')
      await previa(page, b, b.piezas(f, i), que)
      // La vista previa dice la verdad: el botón y el encabezado de la app llevan los mismos colores.
      debe(`${que}: encabezado de la app`, await page.locator('[data-tarjeta-principal]').evaluate((e) => getComputedStyle(e).backgroundColor), rubroSistema(b, f, i))
      for (const t of TEMAS) {
        await tema(page, t)
        await medir(page, `${que} ${t}, guardada`)
      }
      await tema(page, 'claro')
    }
    await lista.locator(`[data-abrir-familia=${f.id}]`).click()
    debe(`${f.nombre}: contraída, sigue marcada`, await lista.locator('[data-en-uso]').evaluateAll((l) => l.map((e) => `${e.dataset.familia} ${/En uso/.test(e.textContent)} ${e.querySelector('.ring-2')?.dataset.muestra}`).join()), `${f.id} true ${f.colores[5][1]}`)
  }
  if (b === BLOQUES[0]) {
    await lista.getByRole('radio', { name: 'EDUGRID, la predeterminada' }).click()
    await s.getByText('Guardada: EDUGRID').waitFor()
  } else {
    await lista.getByRole('radio', { name: 'Sin color' }).click()
    await s.getByText('Guardado: Tarjetas: sin color').waitFor()
    const v = await s.locator('[data-previa-paleta=claro] [data-pieza=tarjeta]').evaluate((e) => getComputedStyle(e).backgroundColor)
    debe('«Sin color» en la vista previa', v, 'rgb(255, 255, 255)')
    await medir(page, 'Sin color')
    await lista.getByRole('radio', { name: 'Color de cada sección' }).click()
    await s.getByText('Guardado: Tarjetas: color de cada sección').waitFor()
    await lista.locator('[data-abrir-familia=azul]').click()
    await lista.locator('[data-familia=azul] [role=radio]').first().click()
    await s.getByText('Guardado: Tarjetas: Azul rey (Azul)').waitFor()
    await lista.getByRole('button', { name: 'Volver a los colores originales' }).click()
    await s.getByText('Guardado: Colores originales').waitFor()
  }
  debe(`${b.nombre}: vuelve a quedar como estaba`, await hojas(page), inicial)
  debe(`${b.nombre}: sin familia marcada`, await lista.locator('[data-en-uso]').count(), 0)
  console.log(`· elegir en «${b.nombre}» a ${ancho} px`)
  await page.context().close()
}
const rubroSistema = (b, f, i) => rgb(b === BLOQUES[0] ? rubrosDeMarca({ logo: null, ...coloresDeMarca(f, i) }).sistema.solido : tonoDeTarjetas({ cards: f.colores[i][1] }, DEFAULT_BRANDING).solido)

const trabajos = [...ANCHOS.map((a) => () => familias(a)), () => elegir(390, BLOQUES[0]), () => elegir(1280, BLOQUES[1])]
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t().catch((e) => falla(`el recorrido se detuvo: ${e.message.split('\n').slice(0, 4).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas en ${mediciones} mediciones`)
  process.exit(1)
}
console.log(`\n✓ Paletas contraídas y vista previa viva: ${mediciones} mediciones de 360 a 1280 px, en claro y oscuro, con contraste suficiente y sin desborde`)
