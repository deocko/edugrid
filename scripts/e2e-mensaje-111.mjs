// Mensaje 111 — paleta de «Colores de tarjetas», en el navegador. Comprueba que:
//   (a) en Marca están las diez familias, rosa y turquesa, con el nombre de cada color a la vista; uno de cada familia se
//       elige con un toque, queda guardado y en la bitácora, y lo ven los otros perfiles;
//   (b) convive con lo demás: elegir color de tarjetas no cambia la paleta ni el color propio, elegir una paleta no cambia las
//       tarjetas, y «Volver a los colores originales» las regresa a las de la paleta en uso;
//   (c) en los cuatro perfiles, claro y oscuro, vista completa y sencilla, toda tarjeta sólida toma el color, conserva su
//       destino y su texto contrasta 4.5:1 (3:1 los grandes) contra su fondo real;
//   (d) lo mismo en 360, 390, 768, 1024 y 1280 px, sin desborde a lo ancho;
//   (e) el contraste alto de accesibilidad se ve igual con cualquier color.
// Como en e2e-mensaje-110, en (c) y (d) se cambia en la página la hoja que pone BrandStyle ((a) comprueba que es idéntica).
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/ npm run prueba:colores-tarjetas
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m111)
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
if (FOTOS) mkdirSync('qa-output/m111', { recursive: true })
const TMP = new URL('../node_modules/.tmp/tarjetas-e2e.mjs', import.meta.url)
await build({
  stdin: { contents: "export { FAMILIAS_TARJETAS, tarjetasCss, tonoDeTarjetas } from './tarjetas'; export { DEFAULT_BRANDING } from './branding'; export { coloresDeMarca, PALETAS } from './paletas'", resolveDir: new URL('../src/lib', import.meta.url).pathname, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: TMP.pathname, logLevel: 'warning',
})
const { FAMILIAS_TARJETAS, tarjetasCss, tonoDeTarjetas, DEFAULT_BRANDING, coloresDeMarca, PALETAS } = await import(TMP.href)
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`
/** El color número `i` de una familia, con su hoja y el fondo que debe tener la tarjeta en cada tema. */
const opcion = (f, i, marca = DEFAULT_BRANDING) => {
  const [nombre, hex] = f.colores[i % f.colores.length]
  const t = tonoDeTarjetas({ cards: hex }, marca)
  return { nombre, familia: f.nombre, hex, css: tarjetasCss({ cards: hex }, marca), claro: rgb(t.solido), oscuro: rgb(t.oscuro) }
}

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/admin/alumnos', '/admin/calendario', '/pagos', '/avisos', '/admin/entradas', '/admin/permisos'],
  docente: ['/docente', '/mas', '/docente/horario', '/docente/asistencia', '/docente/calificaciones', '/docente/tareas', '/avisos'],
  familia: ['/familia', '/mas', '/familia/qr', '/familia/chat', '/familia/calendario', '/familia/pagos', '/notificaciones'],
  alumno: ['/alumno', '/mas', '/alumno/horario', '/alumno/tareas', '/alumno/calificaciones', '/alumno/pagos', '/perfil'],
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
    if (sessionStorage.getItem('m111')) return
    sessionStorage.setItem('m111', '1')
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', 'claro')
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => falla(`${rol}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[rol] }).click()
  await page.waitForSelector('#contenido [data-tarjeta-principal]')
  return page
}
async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) [data-tarjeta-principal]') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta)
  await cuadro(page)
}
const sinTransiciones = (page) => page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important }' })
/** Pone la hoja de un color en la página, como BrandStyle, y el tema. */
const poner = (page, css, tema) =>
  page.evaluate(({ css, tema }) => {
    let e = document.querySelector('style[data-tarjetas-escuela]')
    if (!e) {
      e = document.createElement('style')
      e.dataset.tarjetasEscuela = ''
      document.querySelector('style[data-menu-escuela]').after(e)
    }
    if (e.textContent !== css) e.textContent = css
    document.documentElement.classList.toggle('dark', tema === 'oscuro')
  }, { css, tema })
/** Tarjetas sólidas a la vista con un fondo distinto del que toca. Las de una materia llevan el color de la materia. */
// Mensaje 121: las de un grupo van en tonos de ese color (`rubro-tono-…`), que revisa prueba-mensaje-121; la primera, en el elegido.
const deOtroColor = (page, color) =>
  page.evaluate((color) => {
    const l = [...document.querySelectorAll('#contenido :is(.solido, .banda)')].filter((e) => e.getBoundingClientRect().width > 1 && !e.closest('[class*="subj-"], [class*="rubro-tono-"]:not(.rubro-tono-1)'))
    if (!l.length) return ['no hay tarjetas sólidas']
    return l.filter((e) => getComputedStyle(e).backgroundColor !== color).map((e) => `«${e.textContent.trim().slice(0, 30)}» va en ${getComputedStyle(e).backgroundColor}`).slice(0, 4)
  }, color)

async function medir(page, o, tema, que) {
  mediciones++
  for (const x of await deOtroColor(page, o[tema])) falla(`${que}: ${x}, se esperaba ${o[tema]}`)
  for (const x of await medirContraste(page)) falla(`${que}: ${x.tipo} «${x.texto}» da ${x.contraste}:1 (mínimo ${x.min}; ${x.fg} sobre ${x.bg})`)
}

/** (c), (d) y (e). En el inicio, el color base de cada familia en los cinco anchos; en cada pantalla, otro de los seis. */
async function recorrido(rol, sencillo) {
  const et = `${rol} ${sencillo ? 'sencilla' : 'completa'}`
  const page = await abrir(rol)
  if (sencillo) {
    await ir(page, rol === 'admin' ? '/admin/ajustes' : '/mas')
    await page.click('[data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  await sinTransiciones(page)
  for (const [i, ruta] of RUTAS[rol].entries()) {
    await ir(page, ruta)
    const conColores = i === 0 ? ANCHOS : [i % 2 ? 390 : 1280]
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await cuadro(page)
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (sobra > 1) falla(`${et} ${ruta} ${ancho} px: se desborda ${sobra} px`)
      if (!conColores.includes(ancho)) continue
      for (const f of FAMILIAS_TARJETAS)
        for (const tema of ['claro', 'oscuro']) {
          const o = opcion(f, i)
          await poner(page, o.css, tema)
          await medir(page, o, tema, `${o.nombre} (${o.familia}) ${tema}, ${et} ${ruta} ${ancho} px`)
          if (FOTOS && i === 0 && (ancho === 390 || ancho === 1280)) await page.screenshot({ path: `qa-output/m111/${f.id}-${tema}-${et.replace(' ', '-')}-${ancho}.png` })
        }
    }
  }
  await ir(page, RUTAS[rol][0])
  await page.evaluate(() => document.documentElement.classList.add('a11y-contraste'))
  let base = ''
  for (const css of ['', ...FAMILIAS_TARJETAS.map((f) => opcion(f, 0).css)]) {
    await poner(page, css, 'oscuro')
    const v = await page.evaluate(() => JSON.stringify([...document.querySelectorAll('body, #root *')].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('svg')).map((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color, getComputedStyle(e).outlineColor])))
    base ||= v
    if (v !== base) falla(`${et}: el contraste alto cambia con el color de las tarjetas`)
  }
  console.log(`· ${et}`)
  await page.context().close()
}

/** (a) y (b): elegir de verdad en Marca. */
async function marca() {
  const page = await abrir('admin', 1280)
  await ir(page, '/admin')
  const destinos = () => page.locator('#contenido a[href]').evaluateAll((l) => l.map((e) => e.getAttribute('href')).join())
  const antes = await destinos()
  await ir(page, '/admin/configuracion')
  await sinTransiciones(page)
  const paleta = page.getByRole('radiogroup', { name: 'Fondo de las tarjetas' })
  // Mensaje 112: las familias van contraídas; se expande la que se toca.
  const abrirFamilia = async (id) => {
    const boton = paleta.locator(`[data-abrir-familia=${id}]`)
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  debe('familias', await paleta.locator('[data-familia]').count(), FAMILIAS_TARJETAS.length)
  debe('muestras', await paleta.locator('[data-muestra]').count(), FAMILIAS_TARJETAS.length * 6)
  for (const f of FAMILIAS_TARJETAS) {
    await abrirFamilia(f.id)
    const grupo = paleta.getByRole('group', { name: f.nombre, exact: true })
    debe(`${f.nombre}: nombres a la vista`, (await grupo.getByRole('radio').allInnerTexts()).map((t) => t.trim()).join(), f.colores.map(([n]) => n).join())
  }
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await cuadro(page)
    const chicas = await paleta.getByRole('radio').evaluateAll((l) => l.filter((e) => e.offsetHeight < 44 || e.offsetWidth < 44 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))
    if (chicas.length) falla(`Marca ${ancho} px: muestras chicas o con el nombre cortado: ${chicas.join(', ')}`)
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (sobra > 1) falla(`Marca ${ancho} px: se desborda ${sobra} px`)
    if (FOTOS && [390, 1280].includes(ancho)) await page.locator('[data-colores-tarjetas]').screenshot({ path: `qa-output/m111/paleta-${ancho}.png` })
  }
  const hojas = () => page.evaluate(() => ['marca', 'menu', 'tarjetas'].map((h) => document.querySelector(`style[data-${h}-escuela]`)?.textContent ?? ''))
  const enUso = () => page.locator('[data-paletas] [data-en-uso]').evaluateAll((l) => l.map((e) => e.dataset.familia).join())
  /** El color marcado, también con su familia contraída (el anillo de la muestra chica). */
  const elegido = () => paleta.evaluate((e) => {
    const marcadas = [...e.querySelectorAll('[data-en-uso] [data-muestra].ring-2')].map((m) => m.dataset.muestra)
    return marcadas.length ? marcadas.join() : [...e.querySelectorAll('[aria-checked=true]')].map((m) => m.textContent).join()
  })
  const elegir = async (o) => {
    await abrirFamilia(FAMILIAS_TARJETAS.find((f) => f.nombre === o.familia).id)
    await paleta.getByRole('radio', { name: `${o.nombre}, de ${o.familia}`, exact: true }).click()
    await page.getByText(`Guardado: Tarjetas: ${o.nombre} (${o.familia})`, { exact: true }).waitFor()
    debe(`${o.nombre}: elegido`, await elegido(), o.hex)
  }
  debe('al empezar', await elegido(), 'Color de cada sección')
  const [m0, n0] = await hojas()
  for (const [i, f] of FAMILIAS_TARJETAS.entries()) {
    const o = opcion(f, f.id === 'rosa' ? 0 : i)
    await elegir(o)
    const [m, n, t] = await hojas()
    if (t !== o.css) falla(`${o.nombre}: la app no pone la hoja de estilos esperada`)
    if (m !== m0 || n !== n0) falla(`${o.nombre}: cambió la marca o los menús`)
    for (const tema of ['claro', 'oscuro']) {
      await poner(page, o.css, tema)
      await medir(page, o, tema, `${o.nombre} ${tema}, Marca`)
    }
    await poner(page, o.css, 'claro')
  }
  // Teclado: las flechas mueven el foco sin elegir; Enter elige.
  await paleta.locator('[aria-checked=true]').focus()
  const elegidoAntes = await elegido()
  await page.keyboard.press('ArrowRight')
  debe('la flecha no elige', await elegido(), elegidoAntes)
  await page.keyboard.press('Enter')
  await page.waitForFunction((a) => ![a, undefined].includes(document.querySelector('[data-colores-tarjetas] [aria-checked=true]')?.dataset.color), elegidoAntes)

  // Convivencia con las paletas y con el color propio.
  const roja = PALETAS.find((p) => p.id === 'rojo')
  const conRoja = { logo: null, ...coloresDeMarca(roja) }
  const rosa = FAMILIAS_TARJETAS.find((f) => f.id === 'rosa')
  await elegir(opcion(rosa, 0))
  await page.locator('[data-paletas] [data-abrir-familia=rojo]').click()
  await page.locator('[data-paletas] [data-familia=rojo] [role=radio]').first().click()
  await page.getByText('Guardada: Rojo', { exact: true }).waitFor()
  debe('elegir una paleta conserva el color de las tarjetas', await elegido(), '#c93a82')
  debe('y su hoja se ajusta a la paleta', (await hojas())[2], opcion(rosa, 0, conRoja).css)
  await page.getByText('Las tarjetas conservan el color que elegiste para ellas (Rosa)').waitFor()
  await medir(page, opcion(rosa, 0, conRoja), 'claro', 'Rosa con la paleta Rojo, Marca')
  await elegir(opcion(FAMILIAS_TARJETAS[2], 0))
  debe('elegir color de tarjetas conserva la paleta', await enUso(), 'rojo')
  await page.getByRole('button', { name: 'Volver a los colores originales' }).click()
  await page.getByText('Guardado: Colores originales').waitFor()
  debe('volver a los originales', await elegido(), 'Color de cada sección')
  debe('no deja hoja de tarjetas', (await hojas())[2], '')
  debe('ni quita la paleta', await enUso(), 'rojo')
  debe('las tarjetas vuelven a la paleta', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--r').trim()), roja.colores[0][1])
  await elegir(opcion(rosa, 0))
  await page.getByLabel('Color principal', { exact: true }).fill('#0b6e4f')
  await page.getByRole('button', { name: 'Guardar marca' }).click()
  await page.getByText('Ahora usas colores propios').waitFor()
  debe('un color principal propio conserva el de las tarjetas', await elegido(), '#c93a82')
  debe('y manda en los botones', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim()), '#0b6e4f')
  for (const x of await medirContraste(page)) falla(`Rosa con color propio: «${x.texto}» da ${x.contraste}:1`)

  await ir(page, '/admin')
  debe('los destinos del inicio son los mismos', await destinos(), antes)
  await ir(page, '/admin/bitacora')
  await page.getByText('Cambió los colores de tarjetas').first().waitFor()
  for (const rol of ['docente', 'familia', 'alumno']) {
    await page.locator('[data-salir-encabezado]').click()
    await page.evaluate(() => (location.hash = '/demo'))
    await page.getByRole('button', { name: ENTRAR[rol] }).waitFor()
    debe(`${rol}: sin sesión no hay hoja de tarjetas`, (await hojas())[2], '')
    await page.getByRole('button', { name: ENTRAR[rol] }).click()
    await page.waitForFunction((r) => location.hash === `#/${r}`, rol)
    await page.waitForSelector('#contenido [data-tarjeta-principal]')
    for (const x of await deOtroColor(page, rgb('#c93a82'))) falla(`${rol}, color elegido por Administración: ${x}`)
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
console.log(`\n✓ «Colores de tarjetas»: ${FAMILIAS_TARJETAS.length} familias en ${roles.length} perfiles, ${mediciones} mediciones con contraste suficiente en claro y oscuro, sin desborde de 360 a 1280 px`)
