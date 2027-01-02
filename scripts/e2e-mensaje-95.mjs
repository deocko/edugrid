// Mensaje 95 — menú de color sólido en contraste, configurable por la escuela (sustituye al recorrido del Mensaje 90).
// En la demo, con cada perfil, vista completa y modo sencillo, a 390 px (menú deslizable) y en escritorio (barra
// lateral, también compacta), claro y oscuro, comprueba que:
//   (a) sin elegir nada, el menú es marino en claro y claro en oscuro, con su texto y su logotipo, y ningún bloque del
//       menú ni de su pie (cuenta, interruptores, «Salir», aviso) queda del color contrario;
//   (b) cada texto cumple 4.5:1 y cada ícono, borde de «Salir»/«Ver todo» e interruptor 3:1;
//   (c) la opción activa se distingue sin cambiar el fondo del menú;
//   (d) al cambiar de tema con el menú abierto, todo cambia en el mismo cuadro: ningún color intermedio;
//   (e) lo mismo con «Según el tema» y «Color propio» (oscuro, medio y claro) y con la marca de una escuela;
//   (f) la barra de abajo no cambia con ninguna opción del menú lateral;
//   (g) la dirección elige el color en Marca con vista previa, se guarda y lo ven los demás perfiles.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-95.mjs            (QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m95'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const MARINO = { fondo: 'rgb(16, 29, 50)', texto: 'rgb(230, 236, 244)', logo: 'rgb(255, 255, 255)' }
const CLARO = { fondo: 'rgb(249, 251, 253)', texto: 'rgb(36, 50, 71)', logo: 'rgb(4, 39, 78)' }
const OSCURO = { fondo: 'rgb(13, 24, 41)', texto: 'rgb(219, 227, 238)', logo: 'rgb(255, 255, 255)' }
/** Lo que se espera del menú en cada tema; en «propio», el mismo fondo en los dos. */
const OPCIONES = {
  contraste: { claro: MARINO, oscuro: CLARO },
  tema: { claro: CLARO, oscuro: OSCURO },
  'propio-principal': { look: { menuLateral: 'propio' }, claro: { fondo: 'rgb(23, 105, 210)' }, oscuro: { fondo: 'rgb(23, 105, 210)' } },
  'propio-medio': { look: { menuLateral: 'propio', menuColor: '#808080' }, claro: { fondo: 'rgb(128, 128, 128)' }, oscuro: { fondo: 'rgb(128, 128, 128)' } },
  'propio-claro': { look: { menuLateral: 'propio', menuColor: '#f2b632' }, claro: { fondo: 'rgb(242, 182, 50)' }, oscuro: { fondo: 'rgb(242, 182, 50)' } },
}
// Mensaje 97: la barra de abajo tiene su propia opción; aquí se queda en su «Contraste».
const BARRA = { claro: 'rgb(16, 29, 50)', oscuro: 'rgb(249, 251, 253)' }
const MARCA = { branding: { logo: null, primary: '#8c1d40', accent: '#f0a500' } }

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let medidos = 0
let peor = Infinity

/** Mide todo lo visible del menú: fondos, textos, íconos y bordes. */
const medirMenu = (zona) => {
  const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const parse = (c) => {
    const m = c.match(/^rgba?\(([^)]+)\)$/)
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p[3] ?? 1]
    }
    lienzo.clearRect(0, 0, 1, 1)
    lienzo.fillStyle = c
    lienzo.fillRect(0, 0, 1, 1)
    const d = lienzo.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  const sobre = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1)
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contraste = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }
  const raiz = document.querySelector(zona)
  const fondo = (el) => {
    const capas = []
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c[3] > 0) capas.push(c)
      if (c[3] === 1 || e === raiz) break
    }
    return capas.reverse().reduce((b, t) => sobre(t, b), [255, 255, 255, 1])
  }
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only')
  }
  const nombre = (e) => (e.textContent.trim() || e.closest('[aria-label]')?.getAttribute('aria-label') || e.tagName).replace(/\s+/g, ' ').slice(0, 40)
  const malos = []
  let n = 0
  let minimo = Infinity
  const exigir = (e, que, color, bg, min) => {
    const c = contraste(sobre(parse(color), bg), bg)
    n++
    if (min === 4.5) minimo = Math.min(minimo, c)
    if (c + 0.005 < min) malos.push(`${que} «${nombre(e)}» ${c.toFixed(2)}:1 (${color} sobre ${bg.slice(0, 3).map(Math.round)})`)
  }
  const activos = []
  for (const e of [raiz, ...raiz.querySelectorAll('*')]) {
    if (!visible(e)) continue
    const c = getComputedStyle(e)
    if (e.matches('svg')) {
      // El logotipo no se recolorea: su tinta se compara aparte.
      if (c.stroke !== 'none') exigir(e, 'ícono', c.stroke, fondo(e.parentElement), 3)
      continue
    }
    if (e.closest('svg')) continue
    if ([...e.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim())) exigir(e, 'texto', c.color, fondo(e), 4.5)
    // Bloques: ninguno del color contrario. Quedan fuera los que llevan color propio: lo activo, el contador, la foto,
    // los interruptores, la placa del logotipo y la etiqueta que flota fuera del menú.
    if (parse(c.backgroundColor)[3] > 0 && !e.closest('[aria-current="page"], [role="switch"], .rounded-full, .bg-primary, .pointer-events-none, [data-placa]')) {
      const dif = contraste(fondo(e), parse(getComputedStyle(raiz).backgroundColor))
      if (dif > 1.9) malos.push(`bloque de otro color: «${nombre(e)}» ${c.backgroundColor} (${dif.toFixed(2)}:1 contra el menú)`)
    }
    if (e.matches('[role="switch"]')) {
      // Se distingue por su contorno contra el menú o, encendido con un color de escuela muy oscuro, por la perilla.
      const perilla = getComputedStyle(e.querySelector('span')).backgroundColor
      if (contraste(parse(c.borderTopColor), fondo(e.parentElement)) >= 3) exigir(e, 'interruptor', c.borderTopColor, fondo(e.parentElement), 3)
      else exigir(e, 'perilla del interruptor', perilla, fondo(e), 3)
    }
    if (e.matches('[data-salir-menu], [data-menu-ver-todo]')) exigir(e, 'borde de', (c.boxShadow.match(/(?:rgba?|oklab|color)\([^)]*\)(?= 0px 0px 0px 1px)/) ?? ['rgb(255, 255, 255)'])[0], fondo(e.parentElement), 3)
    if (e.matches('a[aria-current="page"]')) {
      const menu = parse(getComputedStyle(raiz).backgroundColor)
      const contorno = c.boxShadow.match(/((?:rgba?|oklab|color)\([^)]*\)) 0px 0px 0px 2px inset/)
      activos.push([nombre(e), Math.max(contraste(fondo(e), menu), contorno ? contraste(sobre(parse(contorno[1]), menu), menu) : 0), contraste(parse(c.color), fondo(e))])
    }
  }
  const cs = getComputedStyle(raiz)
  const barra = [...document.querySelectorAll('nav.fixed ul')].find(visible)
  const tinta = raiz.querySelector('[data-logo-inicio] svg path')
  if (tinta && visible(tinta.closest('svg'))) exigir(tinta.closest('svg'), 'logotipo', getComputedStyle(tinta).fill, fondo(tinta.closest('svg').parentElement), 4.5)
  return { malos, n, minimo, activos, fondo: cs.backgroundColor, imagen: cs.backgroundImage, texto: cs.color, barra: barra ? getComputedStyle(barra).backgroundColor : null, logo: tinta && visible(tinta.closest('svg')) ? getComputedStyle(tinta).fill : null }
}

/** En cada cuadro, los colores de todo el menú y su pie: si algo se queda atrás, aparece un aspecto de más. */
const vigilar = (zona) => {
  window.__menu = []
  window.__seguir = true
  const raiz = document.querySelector(zona)
  const mirar = () => {
    if (!window.__seguir) return
    const foto = [raiz, ...raiz.querySelectorAll('*')].map((e) => {
      const c = getComputedStyle(e)
      // La perilla del interruptor de tema se desliza; aquí solo cuentan los colores.
      return [c.backgroundColor, c.color, c.borderTopColor, c.fill, c.stroke, c.boxShadow].join('|')
    }).join('\n')
    if (window.__menu.at(-1) !== foto) window.__menu.push(foto)
    requestAnimationFrame(mirar)
  }
  mirar()
}

const cuadros = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))))

/** Cambia la configuración guardada de la escuela y vuelve a cargar. */
async function conMeta(page, meta) {
  await page.evaluate((m) => {
    const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
    Object.assign(db.meta, m)
    localStorage.setItem('edugrid.demo.db.v1', JSON.stringify(db))
  }, meta)
  await page.reload()
  await page.locator('#contenido h1').first().waitFor()
}

async function abrir(role, tema, ancho, sencillo, meta) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: process.env.QA_FOTOS ? 2 : 1, serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    if (sessionStorage.getItem('m95')) return
    sessionStorage.setItem('m95', '1')
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  const inicio = await page.waitForFunction(() => /^#\/(admin|docente|familia|alumno)$/.test(location.hash) && location.hash).then((h) => h.jsonValue())
  await page.locator('#contenido h1').first().waitFor()
  if (meta) await conMeta(page, meta)
  if (sencillo) {
    await page.evaluate((r) => (location.hash = r), role === 'admin' ? '/admin/ajustes' : '/mas')
    await page.locator('[data-interruptor-sencillo]').getByRole('switch').click()
    await page.locator('html.modo-sencillo').waitFor({ state: 'attached' })
    await page.evaluate((r) => (location.hash = r), inicio)
    await page.locator('[data-inicio-sencillo]').waitFor()
  }
  return { ctx, page }
}

async function revisar(role, tema, ancho, sencillo, meta) {
  const et = `${role} ${sencillo ? 'sencillo' : 'completa'} ${ancho} ${tema}${meta ? ' con marca' : ''}`
  const { ctx, page } = await abrir(role, tema, ancho, sencillo, meta)
  const celular = ancho < 1024
  const zona = celular ? '[data-menu-cajon]' : '[data-marco] > aside'
  const menu = page.locator(zona)
  const foto = (n) => process.env.QA_FOTOS && page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${n}.png` })
  let fondos = new Set()
  let opcion = 'contraste'
  const cuidar = async (donde, t = tema) => {
    await cuadros(page)
    // La perilla y las flechas terminan de moverse.
    await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)))
    const m = await page.evaluate(medirMenu, zona)
    medidos += m.n
    peor = Math.min(peor, m.minimo)
    fondos.add(m.fondo)
    for (const x of m.malos) falla(`${et}: ${donde}: ${x}`)
    if (m.imagen !== 'none') falla(`${et}: ${donde}: el fondo del menú lleva imagen`)
    const debe = OPCIONES[opcion][t]
    if (m.fondo !== debe.fondo) falla(`${et}: ${donde}: fondo del menú ${m.fondo}`)
    if (debe.texto && m.texto !== debe.texto) falla(`${et}: ${donde}: texto del menú ${m.texto}`)
    if (debe.logo && m.logo && m.logo !== debe.logo) falla(`${et}: ${donde}: logotipo ${m.logo}`)
    if (celular && m.barra !== BARRA[t]) falla(`${et}: ${donde}: la barra de abajo cambió a ${m.barra}`)
    for (const [n, contraFondo, texto] of m.activos) if (contraFondo < 3 || texto < 4.5) falla(`${et}: ${donde}: la opción activa «${n}» no se distingue (${contraFondo.toFixed(2)} y ${texto.toFixed(2)})`)
    return m
  }
  const abrirMenu = async () => {
    if (celular) await page.locator('[data-abrir-menu]').click()
    await menu.waitFor()
  }
  const desplegar = async (donde) => {
    const grupos = menu.locator('[data-menu-agrupado] button[data-grupo]:visible')
    for (let i = 0; i < (await grupos.count()); i++) {
      if ((await grupos.nth(i).getAttribute('aria-expanded')) !== 'true') await grupos.nth(i).click()
      await cuidar(`${donde}, grupo ${await grupos.nth(i).getAttribute('data-grupo')}`)
    }
  }
  try {
    await abrirMenu()
    const m = await cuidar('inicio')
    if (!m.logo) falla(`${et}: no se ve el logotipo del menú`)
    if (!m.activos.length) falla(`${et}: el inicio no queda marcado en el menú`)
    if (m.n < 12) falla(`${et}: solo se midieron ${m.n} elementos`)
    await foto('menu')
    if (sencillo) await menu.locator('[data-menu-ver-todo]').click()
    await desplegar(sencillo ? 'ver todo' : 'menú')
    // Al pasar el cursor.
    if (!celular) {
      await menu.locator('nav a:not([aria-current]):visible').first().hover()
      await cuidar('al pasar el cursor')
      await page.mouse.move(ancho - 5, 400)
    }

    // (d) Cambio de tema con el menú abierto, ida y vuelta.
    const otro = tema === 'claro' ? 'oscuro' : 'claro'
    // Mensaje 117: el interruptor está en «Ajustes rápidos» del menú, también en escritorio.
    const interruptor = menu.getByRole('switch', { name: 'Modo oscuro' })
    for (const t of [otro, tema]) {
      fondos = new Set()
      // El cursor llega antes: el sombreado del renglón al pasar encima no es parte del cambio de tema.
      await interruptor.hover()
      await cuadros(page)
      await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)))
      await page.evaluate(vigilar, zona)
      await interruptor.click()
      await cuidar(`cambio a ${t}`, t)
      const vistos = await page.evaluate(() => {
        window.__seguir = false
        return window.__menu.length
      })
      // Al tocar, el interruptor puede tomar antes su foco o su cursor; los colores del tema, solo dos: antes y después.
      if (vistos !== 2) falla(`${et}: al cambiar a ${t} el menú tuvo ${vistos} aspectos (se esperan 2)`)
      if (t === otro) await foto(`cambio-a-${otro}`)
    }

    // (c) Mi perfil y otra opción activas.
    fondos = new Set()
    await menu.locator('a[href="#/perfil"]').last().click()
    await page.waitForFunction(() => location.hash === '#/perfil')
    await page.mouse.move(ancho - 5, 400)
    await abrirMenu()
    if (!(await cuidar('Mi perfil')).activos.length) falla(`${et}: «Mi perfil» no queda marcado`)
    if (!sencillo) await foto('perfil')
    const avisos = menu.locator('a[href="#/avisos"]').first()
    if (!(await avisos.isVisible())) await menu.locator('[data-grupo-menu]').filter({ has: page.locator('a[href="#/avisos"]') }).locator('button[data-grupo]').first().click()
    await avisos.click()
    await page.waitForFunction(() => location.hash === '#/avisos')
    await page.mouse.move(ancho - 5, 400)
    await abrirMenu()
    if (!(await cuidar('Avisos')).activos.length) falla(`${et}: «Avisos» no queda marcado`)
    if (fondos.size !== 1) falla(`${et}: el fondo del menú cambia con la sección (${[...fondos].join(' y ')})`)

    // Barra lateral compacta, con las opciones al lado.
    if (!celular && !sencillo) {
      await menu.locator('[data-alternar-compacto]').click()
      await page.mouse.move(ancho - 5, 400)
      await cuidar('compacto')
      await desplegar('compacto')
      await foto('compacto')
    }

    // (e) Las demás opciones de la escuela, en los dos temas.
    if (!meta) {
      if (!celular && !sencillo) await menu.locator('[data-alternar-compacto]').click()
      for (const [nombre, o] of Object.entries(OPCIONES).slice(1)) {
        opcion = nombre
        await conMeta(page, { appearance: { cards: 'seccion', ...(o.look ?? { menuLateral: nombre }) } })
        await abrirMenu()
        await cuidar(nombre)
        await foto(nombre)
        if (sencillo) await menu.locator('[data-menu-ver-todo]').click()
        await menu.locator('[data-menu-agrupado] button[data-grupo]:visible').first().click()
        await page.mouse.move(ancho - 5, 400)
        await interruptor.click()
        await cuidar(`${nombre}, cambio a ${otro}`, otro)
        await interruptor.click()
        await cuidar(`${nombre}, de vuelta`)
      }
    }
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`)
  }
  await ctx.close()
}

/** (g) Marca → «Menú lateral»: vista previa, guardar y verlo en los demás perfiles. */
async function configurar(ancho) {
  const et = `configuración ${ancho}`
  const { ctx, page } = await abrir('admin', 'claro', ancho, false)
  const zona = ancho < 1024 ? '[data-menu-cajon]' : '[data-marco] > aside'
  const fondoMenu = () => page.locator(zona).evaluate((e) => getComputedStyle(e).backgroundColor)
  const previa = (t) => page.locator(`[data-previa-menu="${t}"] .zona-menu`).evaluate((e) => getComputedStyle(e).backgroundColor)
  const debe = async (que, real, esperado) => (await real) !== esperado && falla(`${et}: ${que}: ${await real}, se esperaba ${esperado}`)
  try {
    await page.evaluate(() => (location.hash = '/admin/configuracion'))
    const form = page.locator('[data-color-menu="lateral"]')
    await form.waitFor()
    if (!(await form.getByRole('radio', { name: 'Contraste' }).isChecked())) falla(`${et}: «Contraste» no es la opción de inicio`)
    await debe('vista previa clara de Contraste', previa('claro'), MARINO.fondo)
    await debe('vista previa oscura de Contraste', previa('oscuro'), CLARO.fondo)
    await form.getByRole('radio', { name: 'Según el tema' }).check()
    await debe('vista previa clara de Según el tema', previa('claro'), CLARO.fondo)
    await debe('vista previa oscura de Según el tema', previa('oscuro'), OSCURO.fondo)
    await debe('el menú antes de guardar', fondoMenu(), MARINO.fondo)
    await form.getByRole('radio', { name: 'Color propio' }).check()
    await debe('el color propio parte del principal', previa('claro'), 'rgb(23, 105, 210)')
    await form.getByLabel('Color propio del menú lateral', { exact: true }).fill('#1f7a4d')
    for (const t of ['claro', 'oscuro']) await debe(`vista previa ${t} del color propio`, previa(t), 'rgb(31, 122, 77)')
    await form.screenshot({ path: `${SALIDA}/configuracion-${ancho}.png` })
    await form.getByRole('button', { name: 'Guardar menú lateral' }).click()
    await form.getByText('Guardado: Color propio').waitFor()
    await debe('el menú al guardar', fondoMenu(), 'rgb(31, 122, 77)')
    // Las tarjetas se guardan aparte y no borran el color del menú.
    await page.locator('[data-colores-tarjetas] [data-abrir-familia=verde]').click()
    await page.getByRole('radiogroup', { name: 'Fondo de las tarjetas' }).getByRole('radio', { name: 'Verde bandera, de Verde' }).click()
    await page.getByText('Guardado: Tarjetas: Verde').waitFor()
    await page.getByRole('button', { name: 'Volver a los colores originales' }).click()
    await page.getByText('Guardado: Colores originales').waitFor()
    await debe('el menú después de cambiar las tarjetas', fondoMenu(), 'rgb(31, 122, 77)')
    for (const role of ['docente', 'familia', 'alumno']) {
      if (ancho < 1024) await page.locator('[data-abrir-menu]').click()
      await page.locator(ancho < 1024 ? '[data-salir-menu]' : '[data-salir-encabezado]').click()
      await page.evaluate(() => (location.hash = '/demo'))
      await page.getByRole('button', { name: ENTRAR[role] }).click()
      await page.waitForFunction((r) => location.hash === `#/${r}`, role)
      await page.locator('#contenido h1').first().waitFor()
      await debe(`el menú de ${role}`, fondoMenu(), 'rgb(31, 122, 77)')
    }
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`)
  }
  await ctx.close()
}

const t0 = Date.now()
const TEMAS = ['claro', 'oscuro']
const tareas = [
  () => configurar(390),
  () => configurar(1280),
  ...Object.keys(ENTRAR).flatMap((role) => [390, 1280].flatMap((ancho) => [false, true].flatMap((sencillo) => TEMAS.map((tema) => () => revisar(role, tema, ancho, sencillo))))),
  ...[390, 1280].flatMap((ancho) => TEMAS.map((tema) => () => revisar('familia', tema, ancho, false, MARCA))),
]
const total = tareas.length
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(String(e.message).split('\n')[0]))
}
await Promise.all(Array.from({ length: 4 }, trabajador))
await browser.close()
console.log(`${total} recorridos, ${medidos} mediciones, texto más justo ${peor.toFixed(2)}:1, ${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 95: menú sólido en contraste y configurable, legible en todos los perfiles y vistas')
