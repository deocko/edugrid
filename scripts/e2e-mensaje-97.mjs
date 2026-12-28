// Mensaje 97 — menú de abajo del celular, sólido y en contraste con el tema (sustituye al recorrido del Mensaje 87). En la
// demo, con cada perfil, vista completa y modo sencillo, claro y oscuro, a 390 px (y en tableta), comprueba que:
//   (a) sin elegir nada, la barra es marina (#101D32) en claro y clara (#F9FBFD) en oscuro; en toda sección su fondo, borde,
//       posición y tamaño son los mismos, cuadro por cuadro;
//   (b) lo activo se marca solo en ícono y nombre (sin fondo propio), con 4.5:1 en nombres e íconos en cualquier opción, y
//       se distingue sin depender solo del color; cada botón mide al menos 44 px;
//   (c) lo mismo con «Según el tema» y «Color propio» (principal, medio, claro, oscuro), y con la marca de una escuela;
//   (d) la barra no tapa el aviso del pie; en escritorio no aparece;
//   (e) la dirección elige el color en Marca con vista previa, se guarda, lo ven los demás perfiles y ni el menú lateral
//       ni las tarjetas cambian con él (ni al revés).
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-97.mjs            (QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas a 2x)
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m97'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' }
const MARINO = 'rgb(16, 29, 50)'
const CLARO = 'rgb(249, 251, 253)'
const CONTRASTE = { claro: MARINO, oscuro: CLARO }
const TINTA = { [MARINO]: 'rgb(230, 236, 244)', [CLARO]: 'rgb(36, 50, 71)' }
const igual = (c) => ({ claro: c, oscuro: c })
/** Las demás opciones de la escuela y el fondo que se espera en cada tema. */
const OPCIONES = {
  tema: { look: { menuAbajo: 'tema' }, fondo: { claro: CLARO, oscuro: MARINO } },
  'propio-principal': { look: { menuAbajo: 'propio' }, fondo: igual('rgb(23, 105, 210)') },
  'propio-medio': { look: { menuAbajo: 'propio', menuAbajoColor: '#808080' }, fondo: igual('rgb(128, 128, 128)') },
  'propio-claro': { look: { menuAbajo: 'propio', menuAbajoColor: '#f2b632' }, fondo: igual('rgb(242, 182, 50)') },
  'propio-blanco': { look: { menuAbajo: 'propio', menuAbajoColor: '#ffffff' }, fondo: igual('rgb(255, 255, 255)') },
  'propio-negro': { look: { menuAbajo: 'propio', menuAbajoColor: '#000000' }, fondo: igual('rgb(0, 0, 0)') },
}
let peor = Infinity
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}

/** Anota en cada cuadro el aspecto de la barra, para ver también los estados intermedios al cambiar de sección. */
const vigilar = () => {
  window.__barra = new Set()
  const mirar = () => {
    const nav = document.querySelector('[data-barra-inferior]')
    const ul = nav?.querySelector('ul')
    if (!ul) window.__barra.add('sin barra')
    else {
      const [c, r] = [getComputedStyle(ul), ul.getBoundingClientRect()]
      window.__barra.add(JSON.stringify({ fondo: c.backgroundColor, imagen: c.backgroundImage, opacidad: c.opacity, borde: c.borderTopColor, ancho: c.borderTopWidth, nav: getComputedStyle(nav).backgroundColor, caja: [r.x, r.y, r.width, r.height].map(Math.round) }))
    }
    requestAnimationFrame(mirar)
  }
  mirar()
}

/** Botones de la barra: color, fondo propio y contraste contra la barra. */
const botones = () => {
  const lum = (c) => {
    const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ul = document.querySelector('[data-barra-inferior] ul')
  const barra = getComputedStyle(ul).backgroundColor
  return [...ul.querySelectorAll('a')].map((a) => {
    const [c, caja] = [getComputedStyle(a), a.getBoundingClientRect()]
    const [x, y] = [lum(c.color), lum(barra)].sort((m, n) => n - m)
    const n = a.querySelector('[data-nombre]') ?? [...a.children].find((e) => e.matches('span.grid'))
    return { conNombre: Boolean(n) && n.getBoundingClientRect().width > 10, subrayado: Boolean(n) && getComputedStyle(n).textDecorationLine === 'underline', to: a.getAttribute('href').slice(1), activo: a.getAttribute('aria-current') === 'page', nombre: a.textContent, color: c.color, trazo: getComputedStyle(a.querySelector('svg')).stroke, fondo: c.backgroundColor, sombra: c.boxShadow, transicion: c.transitionDuration, contraste: (x + 0.05) / (y + 0.05), alto: caja.height, ancho: caja.width }
  })
}

const cuadros = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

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

/** Revisa los botones de la barra en la pantalla actual; `to` es la opción que debe estar activa, si es de la barra. */
async function cuidar(page, et, donde, to, sencillo) {
  const bs = await page.evaluate(botones)
  const act = bs.filter((b) => b.activo)
  if (to && (act.length !== 1 || act[0].to !== to)) falla(`${et}: ${donde}: ${to} no queda marcada en la barra`)
  if (act.length > 1) falla(`${et}: ${donde}: ${act.length} opciones activas`)
  for (const b of bs) {
    if (b.fondo !== 'rgba(0, 0, 0, 0)') falla(`${et}: ${donde}: «${b.nombre}» trae fondo propio (${b.fondo})`)
    if (b.transicion !== '0s') falla(`${et}: ${donde}: «${b.nombre}» cambia de color con transición`)
    if (b.trazo !== b.color) falla(`${et}: ${donde}: el ícono de «${b.nombre}» no lleva el color del nombre`)
    if (b.contraste < 4.5) falla(`${et}: ${donde}: «${b.nombre}» da ${b.contraste.toFixed(2)}:1`)
    peor = Math.min(peor, b.contraste)
    if (Math.min(b.alto, b.ancho) < 43.5) falla(`${et}: ${donde}: «${b.nombre}» mide ${b.ancho}×${b.alto}`)
    // Vista completa: solo lo activo lleva nombre a la vista. Modo sencillo: todos lo llevan y lo activo va subrayado.
    if (sencillo ? !b.conNombre || b.subrayado !== b.activo : b.conNombre !== b.activo) falla(`${et}: ${donde}: «${b.nombre}» no distingue bien si está activa`)
  }
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) falla(`${et}: ${donde} se desborda a lo ancho`)
  return bs
}

/** Con la página hasta abajo, el aviso del pie queda arriba de la barra. */
async function pieLibre(page, et) {
  const m = await page.evaluate(() => {
    scrollTo(0, document.documentElement.scrollHeight)
    const pie = [...document.querySelectorAll('[data-aviso-pie]')].find((e) => e.getBoundingClientRect().height > 0)
    const r = [pie.getBoundingClientRect().bottom, document.querySelector('[data-barra-inferior] ul').getBoundingClientRect().top]
    scrollTo(0, 0)
    return r
  })
  if (m[0] > m[1] + 1) falla(`${et}: la barra tapa el aviso del pie (${m.map(Math.round)})`)
}

async function abrir(role, tema, ancho, meta) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, deviceScaleFactor: process.env.QA_FOTOS ? 2 : 1, serviceWorkers: 'block', hasTouch: ancho < 1024 })
  await ctx.addInitScript((t) => {
    if (sessionStorage.getItem('m97')) return
    sessionStorage.setItem('m97', '1')
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR[role] }).click()
  // Mensaje 89: el campus se activa en «Más»/«Configuración».
  const inicio = await page.waitForFunction(() => /^#\/(admin|docente|familia|alumno)$/.test(location.hash) && location.hash).then((h) => h.jsonValue())
  await page.evaluate((r) => (location.hash = r), role === 'admin' ? '/admin/ajustes' : '/mas')
  await page.locator('[data-interruptor-campus-demo]').getByRole('switch').click()
  await page.locator('[data-interruptor-campus-demo="activado"]').waitFor()
  await page.evaluate((r) => (location.hash = r), inicio)
  await page.waitForFunction((r) => location.hash === r && !document.querySelector('[data-interruptor-campus-demo]'), inicio)
  if (meta) await conMeta(page, meta)
  await page.locator('#contenido h1').first().waitFor()
  return { ctx, page }
}

async function revisar(role, tema, ancho, meta, nombre = '') {
  const et = `${role} ${tema} ${ancho}${nombre}`
  const { ctx, page } = await abrir(role, tema, ancho, meta)
  const ruta = () => page.evaluate(() => location.hash.slice(1))
  try {
    if (meta && !(await page.evaluate((p) => getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim() === p, meta.branding.primary))) falla(`${et}: la marca de prueba no se aplicó`)
    await page.evaluate(vigilar)
    const enBarra = await page.locator('[data-barra-inferior] a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
    const enMenu = await page.locator('[data-menu-cajon] a[href^="#/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
    const otras = [...new Set([...enMenu, '/perfil', '/notificaciones'])].filter((r) => r !== '/' && !enBarra.includes(r))
    if (enBarra.length < 5 || otras.length < 3) falla(`${et}: faltan opciones por recorrer (${enBarra.length} y ${otras.length})`)
    let vistas = 0
    for (const to of [...enBarra, ...otras]) {
      if (enBarra.includes(to)) await page.locator(`[data-barra-inferior] a[href="#${to}"]`).click()
      else await page.evaluate((r) => (location.hash = r), to)
      await page.waitForFunction((r) => location.hash.startsWith(`#${r}`), to)
      // Primero se quita la pantalla anterior y luego llega la nueva (cada una se descarga al abrirla).
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      await page.locator('#contenido h1').first().waitFor()
      // El cursor fuera de la barra: se mide el color en reposo, no el de «al pasar».
      await page.mouse.move(5, 300)
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      vistas++
      const bs = await cuidar(page, et, to, enBarra.includes(to) ? to : null, false)
      const inactivo = bs.find((b) => !b.activo)
      if (inactivo.color !== TINTA[CONTRASTE[tema]]) falla(`${et}: ${to}: íconos en ${inactivo.color}`)
      if (bs.some((b) => b.activo && b.color === inactivo.color)) falla(`${et}: ${to}: la opción activa no cambia de color`)
      if (enBarra.includes(to) && ancho === 390) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${enBarra.indexOf(to) + 1}.png` })
    }
    await pieLibre(page, et)
    const vistos = [...(await page.evaluate(() => [...window.__barra]))]
    if (vistos.length !== 1) falla(`${et}: la barra tuvo ${vistos.length} aspectos: ${vistos.slice(0, 4).join(' | ')}`)
    const b = vistos[0] === 'sin barra' ? {} : JSON.parse(vistos[0])
    if (b.fondo !== CONTRASTE[tema] || b.imagen !== 'none' || b.opacidad !== '1') falla(`${et}: fondo de la barra ${b.fondo} (se espera ${CONTRASTE[tema]})`)
    if (b.ancho !== '1px') falla(`${et}: borde de la barra ${b.ancho} ${b.borde}`)
    console.log(`✓ ${et}: ${vistas} secciones, barra ${b.fondo}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')} en ${await ruta().catch(() => '?')}`)
  }
  await ctx.close()
}

/** (b) y (c): modo sencillo con el predeterminado, y las demás opciones de la escuela en las dos vistas. */
async function opciones(role, tema, sencillo) {
  const et = `${role} ${tema} 390 ${sencillo ? 'sencillo' : 'completa'}`
  const { ctx, page } = await abrir(role, tema, 390)
  try {
    if (sencillo) {
      const inicio = await page.evaluate(() => location.hash)
      await page.evaluate((r) => (location.hash = r), role === 'admin' ? '/admin/ajustes' : '/mas')
      await page.locator('[data-interruptor-sencillo]').getByRole('switch').click()
      await page.locator('html.modo-sencillo').waitFor({ state: 'attached' })
      await page.evaluate((r) => (location.hash = r), inicio)
      await page.locator('[data-inicio-sencillo]').waitFor()
    }
    const casos = [...(sencillo ? [['contraste', { fondo: CONTRASTE }]] : []), ...Object.entries(OPCIONES)]
    for (const [nombre, o] of casos) {
      if (o.look) await conMeta(page, { appearance: { cards: 'seccion', ...o.look } })
      const rutas = await page.locator('[data-barra-inferior] a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
      if (sencillo && rutas.length !== 3) falla(`${et}: la barra tiene ${rutas.length} opciones`)
      for (const [i, to] of [...rutas, rutas[0]].entries()) {
        await page.locator(`[data-barra-inferior] a[href="#${to}"]`).click()
        await page.waitForFunction((r) => location.hash.startsWith(`#${r}`), to)
        await cuadros(page)
        await page.locator('#contenido h1').first().waitFor()
        await page.mouse.move(5, 300)
        await cuadros(page)
        await cuidar(page, et, `${nombre}: ${to}`, to, sencillo)
        const fondo = await page.locator('[data-barra-inferior] ul').evaluate((u) => getComputedStyle(u).backgroundColor)
        if (fondo !== o.fondo[tema]) falla(`${et}: ${nombre}: ${to}: barra ${fondo} (se espera ${o.fondo[tema]})`)
        if (i === rutas.length) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}-${nombre}.png` })
      }
      if (nombre === 'contraste' || nombre === 'tema') await pieLibre(page, `${et} ${nombre}`)
    }
    console.log(`✓ ${et}: ${casos.length} opciones`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`)
  }
  await ctx.close()
}

/** (e) Marca → «Menú de abajo»: vista previa, guardar y verlo en los demás perfiles, sin mover el menú lateral. */
async function configurar() {
  const et = 'configuración'
  const { ctx, page } = await abrir('admin', 'claro', 390)
  const color = (sel) => page.locator(sel).evaluate((e) => getComputedStyle(e).backgroundColor)
  const barra = () => color('[data-barra-inferior] ul')
  const lateral = () => color('[data-menu-cajon]')
  const previa = (t) => color(`[data-previa-barra="${t}"] .zona-barra`)
  const debe = async (que, real, esperado) => (await real) !== esperado && falla(`${et}: ${que}: ${await real}, se esperaba ${esperado}`)
  const VERDE = 'rgb(31, 122, 77)'
  try {
    await page.evaluate(() => (location.hash = '/admin/configuracion'))
    const abajo = page.locator('[data-color-menu="abajo"]')
    const lado = page.locator('[data-color-menu="lateral"]')
    await abajo.waitFor()
    for (const n of ['Menú de abajo', 'Menú lateral']) if ((await page.getByRole('heading', { name: n, exact: true }).count()) !== 1) falla(`${et}: falta la tarjeta «${n}»`)
    if (!(await abajo.getByRole('radio', { name: 'Contraste' }).isChecked())) falla(`${et}: «Contraste» no es la opción de inicio`)
    await debe('vista previa clara de Contraste', previa('claro'), MARINO)
    await debe('vista previa oscura de Contraste', previa('oscuro'), CLARO)
    await abajo.getByRole('radio', { name: 'Según el tema' }).check()
    await debe('vista previa clara de Según el tema', previa('claro'), CLARO)
    await debe('vista previa oscura de Según el tema', previa('oscuro'), MARINO)
    await debe('la barra antes de guardar', barra(), MARINO)
    await abajo.screenshot({ path: `${SALIDA}/configuracion-tema.png` })
    await abajo.getByRole('radio', { name: 'Color propio' }).check()
    await debe('el color propio parte del principal', previa('claro'), 'rgb(23, 105, 210)')
    await abajo.getByLabel('Color propio del menú de abajo', { exact: true }).fill('#1f7a4d')
    for (const t of ['claro', 'oscuro']) await debe(`vista previa ${t} del color propio`, previa(t), VERDE)
    await abajo.screenshot({ path: `${SALIDA}/configuracion-propio.png` })
    await abajo.getByRole('button', { name: 'Guardar menú de abajo' }).click()
    await abajo.getByText('Guardado: Color propio').waitFor()
    await debe('la barra al guardar', barra(), VERDE)
    await debe('el menú lateral al guardar la barra', lateral(), MARINO)
    // El menú lateral y las tarjetas se guardan aparte y no borran el color de la barra.
    await lado.getByRole('radio', { name: 'Según el tema' }).check()
    await lado.getByRole('button', { name: 'Guardar menú lateral' }).click()
    await lado.getByText('Guardado: Según el tema').waitFor()
    await debe('el menú lateral con su opción', lateral(), CLARO)
    await debe('la barra después de cambiar el menú lateral', barra(), VERDE)
    await page.getByRole('radiogroup', { name: 'Fondo de las tarjetas' }).getByRole('radio', { name: 'Verde' }).click()
    await page.getByText('Guardado: Tarjetas: Verde').waitFor()
    await debe('la barra después de cambiar las tarjetas', barra(), VERDE)
    for (const role of ['docente', 'familia', 'alumno']) {
      await page.locator('[data-abrir-menu]').click()
      await page.locator('[data-salir-menu]').click()
      await page.evaluate(() => (location.hash = '/demo'))
      await page.getByRole('button', { name: ENTRAR[role] }).click()
      await page.waitForFunction((r) => location.hash === `#/${r}`, role)
      await page.locator('#contenido h1').first().waitFor()
      await debe(`la barra de ${role}`, barra(), VERDE)
    }
    console.log(`✓ ${et}`)
  } catch (e) {
    falla(`${et}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`)
  }
  await ctx.close()
}

async function escritorio() {
  const { ctx, page } = await abrir('admin', 'claro', 1280)
  if (await page.locator('[data-barra-inferior]').isVisible()) falla('en escritorio no debe verse la barra de abajo')
  await ctx.close()
}

const t0 = Date.now()
// Escuela con marca propia y con el color de menú que antes se podía elegir.
const MARCA = { branding: { logo: null, primary: '#8c1d40', accent: '#f0a500' }, appearance: { cards: 'verde', menu: 'rosa' } }
const TEMAS = ['claro', 'oscuro']
const tareas = [
  ...TEMAS.flatMap((tema) => Object.keys(ENTRAR).map((role) => () => revisar(role, tema, 390))),
  ...TEMAS.map((tema) => () => revisar('familia', tema, 390, MARCA, ' con marca')),
  () => revisar('admin', 'claro', 768),
  ...Object.keys(ENTRAR).flatMap((role) => TEMAS.flatMap((tema) => [false, true].map((sencillo) => () => opciones(role, tema, sencillo)))),
  configurar,
  escritorio,
]
const trabajador = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(String(e.message).split('\n')[0]))
}
await Promise.all(Array.from({ length: 6 }, trabajador))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 97: menú de abajo sólido y en contraste; lo más justo, ${peor.toFixed(2)}:1`)
