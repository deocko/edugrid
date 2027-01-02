// Mensaje 110 — paletas de color preestablecidas, en el navegador. Comprueba que:
//   (a) en Marca están EDUGRID y las diez familias, cada una con sus seis muestras (contraídas y con vista previa desde el
//       Mensaje 112: e2e-mensaje-112); al elegirlas quedan guardadas y en la bitácora, y las ven los otros perfiles;
//   (b) conviven con lo demás: los menús conservan su opción, el color propio elegido después manda, y EDUGRID vuelve a
//       quedar como estaba;
//   (c) con las once, en los cuatro perfiles, claro y oscuro, vista completa y sencilla, todo texto contrasta 4.5:1 (3:1 los
//       grandes) contra su fondo real y nada visible conserva un color de EDUGRID;
//   (d) lo mismo en 360, 390, 768, 1024 y 1280 px, sin desborde a lo ancho;
//   (e) el contraste alto de accesibilidad se ve igual con cualquier paleta.
// Para no abrir cada pantalla 44 veces, en (c) y (d) se cambia en la página la misma hoja de estilos que pone BrandStyle
// (la calculan brandCss y menuCss; (a) comprueba que son idénticas a las de la app).
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/ npm run prueba:paletas
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m110)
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
if (FOTOS) mkdirSync('qa-output/m110', { recursive: true })
const TMP = new URL('../node_modules/.tmp/paletas-e2e.mjs', import.meta.url)
await build({
  stdin: { contents: "export { PALETAS, coloresDeMarca } from './paletas'; export { brandCss, DEFAULT_BRANDING } from './branding'; export { menuCss } from './menuColor'; export { DEFAULT_APPEARANCE } from './appearance'", resolveDir: new URL('../src/lib', import.meta.url).pathname, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: TMP.pathname, logLevel: 'warning',
})
const { PALETAS, coloresDeMarca, brandCss, DEFAULT_BRANDING, menuCss, DEFAULT_APPEARANCE } = await import(TMP.href)
const hojas = (marca) => ({ marca: brandCss(marca), menu: menuCss(DEFAULT_APPEARANCE, marca) })
const PALETA = [{ id: 'edugrid', nombre: 'EDUGRID', ...hojas(DEFAULT_BRANDING) }, ...PALETAS.map((p) => ({ id: p.id, nombre: p.nombre, ...hojas({ logo: null, ...coloresDeMarca(p) }) }))]

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/admin/alumnos', '/admin/calificaciones', '/admin/calendario', '/pagos', '/avisos', '/admin/entradas', '/admin/permisos', '/admin/configuracion'],
  docente: ['/docente', '/mas', '/docente/horario', '/docente/asistencia', '/docente/calificaciones', '/docente/tareas', '/docente/chat', '/avisos'],
  familia: ['/familia', '/mas', '/familia/qr', '/familia/chat', '/familia/calendario', '/familia/pagos', '/notificaciones'],
  alumno: ['/alumno', '/mas', '/alumno/horario', '/alumno/tareas', '/alumno/calificaciones', '/alumno/qr', '/alumno/pagos', '/perfil'],
}
const ANCHOS = [360, 390, 768, 1024, 1280]
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
const debe = (que, a, b) => a === b || falla(`${que}: ${a}, se esperaba ${b}`)
let mediciones = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadro = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))

async function abrir(rol, ancho = 390) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: FOTOS ? 2 : 1 })
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('m110')) return
    sessionStorage.setItem('m110', '1')
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', 'claro')
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => falla(`${rol}: ${e.message}`))
  await entrar(page, rol)
  return page
}
async function entrar(page, rol) {
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[rol] }).click()
  await page.waitForSelector('#contenido [data-tarjeta-principal]')
}
async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) [data-tarjeta-principal]') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta).catch(async (e) => {
    const estado = await page.evaluate(() => `${location.hash}, ${document.querySelector('#contenido') ? `contenido ${document.querySelector('#contenido').hasAttribute('data-anterior') ? 'anterior' : 'nuevo'}: ${document.querySelector('#contenido').innerText.slice(0, 80)}` : document.body.innerText.slice(0, 200)}`)
    throw new Error(`${ruta} no abre (${estado.replace(/\s+/g, ' ')}): ${e.message.split('\n')[0]}`)
  })
  await cuadro(page)
}
/** Pone las hojas de una paleta en la página, como BrandStyle. */
const poner = (page, p, tema) =>
  page.evaluate(({ marca, menu, tema }) => {
    let e = document.querySelector('style[data-marca-escuela]')
    if (!e) {
      e = document.createElement('style')
      e.dataset.marcaEscuela = ''
      const m = document.querySelector('style[data-menu-escuela]')
      m.parentNode.insertBefore(e, m)
    }
    if (e.textContent !== marca) e.textContent = marca
    const m = document.querySelector('style[data-menu-escuela]')
    if (m.textContent !== menu) m.textContent = menu
    document.documentElement.classList.toggle('dark', tema === 'oscuro')
  }, { ...p, tema })

/** Colores de EDUGRID (fondos, textos, bordes, rellenos) que siguen a la vista. Fuera quedan logotipos y sus placas
 * blancas, códigos QR, tarjetas bancarias, el color de cada materia, las muestras de otras marcas y las vistas previas de Marca,
 * que dependen de lo guardado y se miden en `marca`. */
const restos = () => {
  const DE_EDUGRID = ['1769d2', '35c5d9', '101d32', '1258b3', '243247', '4b5b72', 'e6f4f7', 'e2f0f3', 'd5e3e7', 'eaf2fd', '0a1322', '172742', '22344f', '7fb5f5', '8cc0f7', '12304f', '144b92', '1e5d71', '90b7e9', '257b90', '4d6a8f', '1f4579', '0d1829', '2071da'].map((h) => `rgb(${[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`)
  const malos = new Set()
  for (const e of document.querySelectorAll('body, #root *')) {
    if (e.closest('svg[aria-label="EDUGRID"], [data-paletas], [data-colores-tarjetas], [data-previa-color], [data-escuelas-ejemplo], [aria-label="Vista previa de la marca"], [data-previa-menu], [data-previa-barra], [data-previa-pestanas], [class*="subj-"], [aria-label^="Código QR"], [aria-label^="Tarjeta "], .bg-white')) continue
    const r = e.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) continue
    const c = getComputedStyle(e)
    const pares = [['fondo', c.backgroundColor], ['texto', [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) ? c.color : ''], ['borde', parseFloat(c.borderTopWidth) ? c.borderTopColor : ''], ['relleno', e.matches('path, rect, circle') ? c.fill : ''], ['trazo', e.matches('path, line') ? c.stroke : '']]
    for (const [que, v] of pares) if (DE_EDUGRID.includes(v)) malos.add(`${que} ${v} en <${e.tagName.toLowerCase()} class="${String(e.getAttribute('class') ?? '').slice(0, 60)}"> «${(e.textContent ?? '').trim().slice(0, 30)}»`)
  }
  return [...malos].slice(0, 6)
}

/** (c), (d) y (e): todas las paletas en las secciones de un perfil. */
async function recorrido(rol, sencillo) {
  const et = `${rol} ${sencillo ? 'sencilla' : 'completa'}`
  const page = await abrir(rol)
  if (sencillo) {
    await ir(page, rol === 'admin' ? '/admin/ajustes' : '/mas')
    await page.click('[data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  await page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important }' })
  for (const [i, ruta] of RUTAS[rol].entries()) {
    await ir(page, ruta)
    // En el inicio, los cinco anchos; en las demás, celular y escritorio alternados, y el desborde en los cinco.
    const conColores = i === 0 ? ANCHOS : [i % 2 ? 390 : 1280]
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await cuadro(page)
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (sobra > 1) falla(`${et} ${ruta} ${ancho} px: se desborda ${sobra} px`)
      if (!conColores.includes(ancho)) continue
      for (const p of PALETA)
        for (const tema of ['claro', 'oscuro']) {
          await poner(page, p, tema)
          mediciones++
          const que = `${p.nombre} ${tema}, ${et} ${ruta} ${ancho} px`
          for (const x of await medirContraste(page)) falla(`${que}: ${x.tipo} «${x.texto}» da ${x.contraste}:1 (mínimo ${x.min}; ${x.fg} sobre ${x.bg})`)
          if (p.id !== 'edugrid') for (const x of await page.evaluate(restos)) falla(`${que}: queda un color de EDUGRID, ${x}`)
          if (FOTOS && i === 0 && (ancho === 390 || ancho === 1280)) await page.screenshot({ path: `qa-output/m110/${p.id}-${tema}-${et.replace(' ', '-')}-${ancho}.png` })
        }
    }
  }
  // (e) Contraste alto.
  await ir(page, RUTAS[rol][0])
  await page.evaluate(() => document.documentElement.classList.add('a11y-contraste'))
  let base = ''
  for (const p of PALETA) {
    await poner(page, p, 'oscuro')
    const v = await page.evaluate(() => JSON.stringify([...document.querySelectorAll('body, #root *')].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('svg')).map((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color])))
    base ||= v
    if (v !== base) falla(`${p.nombre}, ${et}: el contraste alto cambia con la paleta`)
  }
  console.log(`· ${et}`)
  await page.context().close()
}

/** (a) y (b): elegir de verdad en Marca. */
async function marca() {
  const page = await abrir('admin', 1280)
  await ir(page, '/admin/configuracion')
  await page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important }' })
  const paletas = page.locator('[data-paletas]')
  debe('familias en Marca', await paletas.locator('[data-familia]').count(), 10)
  for (const t of await paletas.locator('[data-familia]').all()) debe('muestras de cada familia', await t.locator('[data-muestra]').count(), 6)
  const enUso = () => paletas.evaluate((e) => (e.querySelector('[data-en-uso]')?.dataset.familia ?? (e.querySelector('[role=radio][aria-checked=true]')?.textContent.trim().toLowerCase() || '')))
  debe('paleta al empezar', await enUso(), 'edugrid')
  const leer = () => page.evaluate(() => ({ marca: document.querySelector('style[data-marca-escuela]')?.textContent ?? '', menu: document.querySelector('style[data-menu-escuela]').textContent }))
  const estadoInicial = JSON.stringify(await leer())
  const elegir = async (p) => {
    if (p.id === 'edugrid') await paletas.getByRole('radio', { name: 'EDUGRID, la predeterminada' }).click()
    else {
      const boton = paletas.locator(`[data-abrir-familia=${p.id}]`)
      if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
      await paletas.locator(`[data-familia=${p.id}] [role=radio]`).first().click()
    }
    await page.getByText(`Guardada: ${p.nombre}`, { exact: true }).waitFor()
    debe(`${p.nombre}: en uso`, await enUso(), p.id)
  }
  for (const p of [...PALETA.slice(1), PALETA[0]]) {
    await elegir(p)
    const v = await leer()
    if (v.marca !== p.marca || v.menu !== p.menu) falla(`${p.nombre}: la app no pone la hoja de estilos esperada`)
    for (const tema of ['claro', 'oscuro']) {
      await poner(page, p, tema)
      mediciones++
      for (const x of await medirContraste(page)) falla(`${p.nombre} ${tema}, Marca con la paleta guardada: ${x.tipo} «${x.texto}» da ${x.contraste}:1 (mínimo ${x.min}; ${x.fg} sobre ${x.bg})`)
      if (FOTOS) await page.locator('#contenido').screenshot({ path: `qa-output/m110/marca-${p.id}-${tema}.png` })
    }
    await poner(page, p, 'claro')
    // Mensaje 118: la vista previa de las pestañas usa el mismo color que las tarjetas de la app.
    const [previa, app] = await page.evaluate(() => {
      const sonda = document.body.appendChild(Object.assign(document.createElement('i'), { className: 'rubro-personas', style: 'background: var(--r)' }))
      const colores = [document.querySelector('[data-previa-pestanas] > span > span'), sonda].map((e) => getComputedStyle(e).backgroundColor)
      sonda.remove()
      return colores
    })
    debe(`${p.nombre}: color de la vista previa de pestañas`, previa, app)
  }
  debe('EDUGRID vuelve a quedar como estaba', JSON.stringify(await leer()), estadoInicial)

  // Convivencia: el color de un menú propio de antes no se queda; la opción del menú sí. (Las tarjetas: e2e-mensaje-111.)
  const roja = PALETA.find((p) => p.id === 'rojo')
  const lateral = page.locator('[data-color-menu=lateral]')
  await lateral.getByRole('radio', { name: 'Color propio' }).check()
  await lateral.getByLabel('Color propio del menú lateral', { exact: true }).fill('#1f7a4d')
  await lateral.getByRole('button', { name: 'Guardar menú lateral' }).click()
  await lateral.getByText('Guardado: Color propio').waitFor()
  await elegir(roja)
  const fondoMenu = () => page.locator('aside.zona-menu, aside .zona-menu').first().evaluate((e) => getComputedStyle(document.querySelector('.bg-menu') ?? e).backgroundColor)
  debe('el menú «Color propio» toma la paleta', await fondoMenu(), 'rgb(200, 30, 44)')
  debe('y conserva su opción', await lateral.getByRole('radio', { name: 'Color propio' }).isChecked(), true)
  await lateral.getByLabel('Color propio del menú lateral', { exact: true }).fill('#1f7a4d')
  await lateral.getByRole('button', { name: 'Guardar menú lateral' }).click()
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.bg-menu')).backgroundColor === 'rgb(31, 122, 77)')
  debe('un menú propio después no quita la paleta', await enUso(), 'rojo')
  // Color principal propio después de la paleta: manda, y la paleta deja de estar en uso.
  await page.getByLabel('Color principal', { exact: true }).fill('#0b6e4f')
  await page.getByRole('button', { name: 'Guardar marca' }).click()
  await page.getByText('Ahora usas colores propios').waitFor()
  debe('con color propio no hay paleta en uso', await enUso(), '')
  debe('el color propio manda', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim()), '#0b6e4f')
  for (const x of await medirContraste(page)) falla(`color propio después de la paleta: «${x.texto}» da ${x.contraste}:1`)
  await elegir(roja)
  // Bitácora, y los demás perfiles la ven.
  await ir(page, '/admin/bitacora')
  await page.getByText('Cambió la paleta de colores').first().waitFor()
  for (const rol of ['docente', 'familia', 'alumno']) {
    await page.locator('[data-salir-encabezado]').click()
    await page.evaluate(() => (location.hash = '/demo'))
    await page.getByRole('button', { name: ENTRAR[rol] }).click()
    await page.waitForFunction((r) => location.hash === `#/${r}`, rol)
    await page.waitForSelector('#contenido [data-tarjeta-principal]')
    debe(`${rol}: ve la paleta`, await page.locator('#contenido [data-tarjeta-principal]').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(200, 30, 44)')
  }
  console.log('· elegir en Marca')
  await page.context().close()
}

const roles = (process.env.QA_ROL ?? 'admin,docente,familia,alumno').split(',')
const trabajos = [marca, ...roles.flatMap((r) => [() => recorrido(r, false), () => recorrido(r, true)])]
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t().catch((e) => falla(`el recorrido se detuvo: ${e.message.split('\n').slice(0, 4).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas en ${mediciones} mediciones`)
  process.exit(1)
}
console.log(`\n✓ 11 paletas en ${roles.length} perfiles: ${mediciones} mediciones con contraste suficiente en claro y oscuro, sin desborde de 360 a 1280 px y sin restos del color anterior`)
