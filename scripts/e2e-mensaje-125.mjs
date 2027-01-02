// Mensaje 125 — giro de la escuela. En la demo, con los cuatro giros (más natación) y los cuatro perfiles, claro y oscuro, vista
// completa y modo sencillo, a 390, 768 y 1280 px, comprueba que:
//   (a) la interfaz usa las palabras del giro y no queda «alumno», «alumnado» ni «docente» en pantalla ni en nombres accesibles;
//   (b) «Progreso» está en el menú o en el inicio, abre lo que dice y enseña nivel actual, siguiente e historial;
//   (c) todo texto contrasta 4.5:1, nada se sale a lo ancho y el botón del chat no tapa el menú de abajo;
//   (d) se registra, se valida y hasta entonces lo ve la familia; Configuración → Giro lo cambia;
//   (e) una escuela escolar no cambia: sin «Progreso», con sus palabras de siempre y sin descargar nada del giro.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:giro
//   (QA_ROL y QA_GIRO acotan; QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m125)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const BASE = process.env.QA_URL ?? 'http://localhost:4186/edugrid/'
const FOTOS = process.env.QA_FOTOS === '1'
if (FOTOS) mkdirSync('qa-output/m125', { recursive: true })
// El acceso de la demo también usa las palabras del giro.
const ENTRAR = { admin: /como administración/, docente: /como (docente|entrenador|instructor|maestro)/, familia: /como familia/, alumno: /como (estudiante|jugador|nadador)/ }
const GIROS = {
  escolar: null,
  deporte: { tipo: 'deporte', subtipo: 'futbol' },
  natacion: { tipo: 'deporte', subtipo: 'natacion' },
  idiomas: { tipo: 'idiomas', subtipo: 'ingles' },
  talleres: { tipo: 'talleres', subtipo: 'taller' },
}
/** Lo que se lee en el menú de cada perfil con cada giro. */
const PALABRA = { deporte: { admin: /Jugadores/, docente: /equipo|jugador/i }, natacion: { admin: /Nadadores/, docente: /equipo|nadador/i }, idiomas: { admin: /Estudiantes/, docente: /nivel/i }, talleres: { admin: /Estudiantes/, docente: /taller/i } }
const RUTAS = {
  admin: ['/admin', '/admin/progreso', '/admin/alumnos', '/admin/escuela', '/admin/configuracion', '/admin/ajustes'],
  docente: ['/docente', '/docente/progreso', '/docente/asistencia', '/docente/calificaciones', '/mas'],
  familia: ['/familia', '/familia/progreso', '/familia/qr', '/familia/pagos', '/mas'],
  alumno: ['/alumno', '/alumno/progreso', '/alumno/tareas', '/alumno/qr', '/mas'],
}
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let pantallas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash.startsWith(`#${r}`) && !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta)
  await page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
}

/** Corre en el navegador: palabras escolares a la vista o en nombres accesibles, sin contar lo que escribieron las personas. */
const escolares = () => {
  const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
  const suyos = [...db.announcements, ...db.events].flatMap((a) => [a.title, a.body, a.description]).concat(db.chatMessages.map((m) => m.text), db.studentUpdates.map((u) => u.text), db.notifications.flatMap((n) => [n.title, n.body]), db.concepts.map((c) => c.name), db.courseMaterials.flatMap((m) => [m.title, m.text])).filter(Boolean)
  const mal = /(?<![\p{L}@./«])(alumn[oa]s?|alumnado|docentes?)(?![\p{L}@./])/iu
  const sale = new Set()
  const revisa = (t) => {
    const x = t.replace(/\s+/g, ' ').trim()
    if (mal.test(x) && !suyos.some((s) => s.replace(/\s+/g, ' ').includes(x.replace(/…$/, '')))) sale.add(x.slice(0, 80))
  }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) if (!n.parentElement.closest('script, style, noscript, [data-inicio-estatico], [data-chat-ayuda]')) revisa(n.data)
  for (const e of document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) if (!e.closest('[data-chat-ayuda]')) for (const a of ['aria-label', 'title', 'placeholder', 'alt']) if (e.hasAttribute(a)) revisa(e.getAttribute(a))
  return [...sale]
}
/** Corre en el navegador: lo que se sale a lo ancho y lo que el botón del chat le tapa al menú de abajo. */
const orden = () => {
  const malos = []
  if (document.documentElement.scrollWidth > innerWidth + 1) malos.push(`se sale a lo ancho (${document.documentElement.scrollWidth} de ${innerWidth} px)`)
  for (const e of document.querySelectorAll('[data-progreso] :is(dd, dt, p, span, h2)')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.closest('.sr-only') && getComputedStyle(e).display !== 'inline') malos.push(`«${e.textContent.trim().slice(0, 40)}» se sale de su recuadro`)
  const chat = document.querySelector('[data-boton-chat]')?.getBoundingClientRect()
  if (chat) for (const a of document.querySelectorAll('nav a')) {
    const r = a.getBoundingClientRect()
    if (r.width && getComputedStyle(a).visibility === 'visible' && Math.min(r.right, chat.right) - Math.max(r.left, chat.left) > 1 && Math.min(r.bottom, chat.bottom) - Math.max(r.top, chat.top) > 1) malos.push(`el chat tapa «${a.textContent.trim()}»`)
  }
  return malos
}

async function abrir(rol, tema, sencillo, giro, et0) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', deviceScaleFactor: FOTOS ? 2 : 1 })
  await ctx.addInitScript(([t, g, s]) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    if (g && !sessionStorage.getItem('puesto')) localStorage.setItem('edugrid.demo.giro', JSON.stringify(g))
    sessionStorage.setItem('puesto', '1')
  }, [tema, giro, sencillo])
  const page = await ctx.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => falla(`${et0}: ${e.message}`))
  const bajados = []
  page.on('request', (r) => bajados.push(r.url()))
  await page.goto(`${BASE}#/demo`)
  await entrar(page, rol)
  if (sencillo) {
    await ir(page, RUTAS[rol].at(-1))
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  return { ctx, page, bajados }
}
async function entrar(page, rol) {
  await page.getByRole('button', { name: ENTRAR[rol] }).click()
  await page.waitForSelector('#contenido h1')
}

async function perfil(nombre, rol, tema, sencillo) {
  const et0 = `${nombre}, ${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const { ctx, page, bajados } = await abrir(rol, tema, sencillo, GIROS[nombre], et0)
  const escolar = nombre === 'escolar'
  const progreso = `/${rol}/progreso`
  let texto = ''
  for (const ruta of RUTAS[rol]) {
    const et = `${et0} ${ruta}`
    await ir(page, ruta)
    pantallas++
    if (ruta === RUTAS[rol][0] || ruta === RUTAS[rol].at(-1)) texto += await page.evaluate(() => document.body.textContent)
    if (!escolar) for (const x of await page.evaluate(escolares)) falla(`${et}: conserva «${x}»`)
    if (escolar && (await page.locator('a[href*="/progreso"]').count())) falla(`${et}: ofrece «Progreso» en una escuela escolar`)
    if (!escolar && !sencillo && ruta === RUTAS[rol].at(-1) && !(await page.locator(`#contenido a[href$="${progreso}"]`).count())) falla(`${et}: «Progreso» no está entre las secciones`)
    if (ruta === progreso) {
      if (escolar) {
        if (!(await page.getByText('Progreso no está activo').count())) falla(`${et}: la pantalla no explica que no está activa`)
      } else
        for (const s of ['[data-nivel-actual]', '[data-nivel-siguiente]', '[data-historial] li', ...(rol === 'admin' ? ['[data-por-validar] li', '[data-por-nivel] li'] : []), ...(rol === 'admin' || rol === 'docente' ? ['[data-registrar-avance]'] : [])]) if (!(await page.locator(s).count())) falla(`${et}: falta ${s}`)
    }
    for (const ancho of [768, 1280, 390]) {
      await page.setViewportSize({ width: ancho, height: 844 })
      await page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))
      for (const m of await page.evaluate(orden)) falla(`${et} ${ancho} px: ${m}`)
      if (FOTOS && ancho !== 768) await page.screenshot({ path: `qa-output/m125/${et.replace(/[ ,/]+/g, '-')}-${ancho}.png`, fullPage: ancho === 390 })
    }
    for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
  }
  if (escolar) {
    if (rol === 'admin' && !/Alumnado/.test(texto)) falla(`${et0}: ya no dice «Alumnado»`)
    if (bajados.some((u) => /vocabulario|giroDemo/.test(u))) falla(`${et0}: descarga el vocabulario sin necesitarlo`)
  } else {
    if (PALABRA[nombre][rol] && !PALABRA[nombre][rol].test(texto)) falla(`${et0}: no aparece ${PALABRA[nombre][rol]}`)
    // La tarjeta o el menú del inicio lleva a Progreso.
    await ir(page, RUTAS[rol][0])
    let liga = page.locator(`#contenido a[href*="${progreso}"]:visible`)
    if (!(await liga.count())) {
      await ir(page, RUTAS[rol].at(-1))
      liga = page.locator(`#contenido a[href*="${progreso}"]:visible`)
    }
    if (!(await liga.count())) falla(`${et0}: ninguna tarjeta lleva a Progreso`)
  }
  await ctx.close()
}

/** (d) Registrar, validar y verlo; y cambiar el giro en Marca. */
async function recorrido(nombre) {
  const et = `recorrido ${nombre}`
  const { ctx, page } = await abrir('docente', 'claro', false, GIROS[nombre], et)
  const cambiar = async (rol) => {
    // En una sola vez: con la sesión abierta, la app volvería a su inicio al ver «#/demo».
    await page.evaluate(() => {
      localStorage.removeItem('edugrid.demo.sesion')
      location.hash = '/demo'
      location.reload()
    })
    await page.waitForFunction(() => location.hash === '#/demo' && !localStorage.getItem('edugrid.demo.sesion'))
    await entrar(page, rol)
  }
  // La persona estudiante de la demo, para verlo después con su perfil y el de su familia.
  await cambiar('alumno')
  const yo = await page.evaluate(() => JSON.parse(localStorage.getItem('edugrid.demo.sesion')).personId)
  const nota = `Nota del recorrido ${nombre}`
  await cambiar('docente')
  await ir(page, `/docente/progreso?alumno=${yo}`)
  const esSuyo = (await page.locator(`[data-crecimiento="${yo}"]`).count()) > 0
  const quien = await page.locator('[data-crecimiento]').getAttribute('data-crecimiento')
  const forma = page.locator('[data-registrar-avance]')
  if (nombre === 'natacion') {
    await forma.getByRole('button', { name: 'Marca', exact: true }).click()
    await forma.getByLabel('Tiempo').fill('0:59.9')
  }
  await forma.getByLabel('Comentario para la familia (opcional)').fill(nota)
  const fila = (status) => page.waitForFunction(([n, s]) => JSON.parse(localStorage.getItem('edugrid.demo.db.v1')).progress.some((a) => a.note === n && a.status === s), [nota, status])
  // Si la muestra ya trae uno igual por validar, la app lo dice en vez de duplicarlo.
  await forma.getByRole('button', { name: 'Registrar avance' }).click()
  await page.locator('#contenido [role=status]', { hasText: /Listo|Ya hay/ }).waitFor()
  if (!(await page.locator('#contenido [role=status]', { hasText: 'Listo' }).count())) {
    await page.locator('[data-progreso] select').nth(1).selectOption({ index: 1 })
    return falla(`${et}: la persona elegida ya tenía un avance por validar; la muestra debe dejarla libre`)
  }
  await fila('pendiente')
  await cambiar('admin')
  await ir(page, `/admin/progreso?alumno=${quien}`)
  await page.locator('[data-por-validar] li', { hasText: nota }).getByRole('button', { name: 'Validar', exact: true }).click()
  await fila('validado')
  const avisos = await page.evaluate(([n]) => {
    const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
    const a = db.progress.find((x) => x.note === n)
    return [db.notifications.filter((x) => x.studentId === a.studentId && /\/progreso/.test(x.link)).length, db.audit.filter((x) => /avance/.test(x.action)).length]
  }, [nota])
  if (avisos[0] < 2 || avisos[1] < 2) falla(`${et}: faltan avisos a la familia o bitácora (${avisos})`)
  if (esSuyo)
    for (const rol of ['alumno', 'familia']) {
      await cambiar(rol)
      await ir(page, `/${rol}/progreso${rol === 'familia' ? `?alumno=${yo}` : ''}`)
      if (rol === 'familia' && !(await page.locator(`[data-crecimiento="${yo}"]`).count())) continue
      if (!(await page.locator('[data-historial]', { hasText: nota }).count())) falla(`${et}: ${rol} no ve lo que ya se validó`)
    }
  // Configuración → Giro (Mensaje 126; antes, en Marca): a otro giro y de regreso a Educación escolar.
  await cambiar('admin')
  for (const [g, hay] of [[nombre === 'talleres' ? 'deporte' : 'talleres', true], ['escolar', false]]) {
    await ir(page, '/admin/giro')
    await page.locator(`[data-giro-guiado] [data-opcion=${g}]`).check()
    await page.locator('[data-giro-guiado] [data-paso="5"]').click()
    await page.locator('[data-giro-guiado] [data-guardar-giro]').click()
    await page.locator('#contenido [role=status]', { hasText: 'Listo' }).waitFor()
    await page.locator(`[data-giro-guiado][data-giro=${g}]`).waitFor()
    await ir(page, '/admin/ajustes')
    if (((await page.locator('#contenido a[href*="/admin/progreso"]').count()) > 0) !== hay) falla(`${et}: con ${g}, «Progreso» ${hay ? 'no aparece' : 'sigue a la vista'}`)
  }
  await ctx.close()
}

const giros = (process.env.QA_GIRO ?? Object.keys(GIROS).join()).split(',')
const roles = (process.env.QA_ROL ?? Object.keys(ENTRAR).join()).split(',')
const trabajos = giros.flatMap((g) => [
  ...roles.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [`${g}, ${r} ${t} ${s ? 'sencillo' : 'completa'}`, () => perfil(g, r, t, s)]))),
  ...(g === 'escolar' ? [] : [[`recorrido ${g}`, () => recorrido(g)]]),
])
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')}`))
}
const t0 = Date.now()
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 125: ${pantallas} pantallas en ${giros.length} giros y ${roles.length} perfiles, claro y oscuro, completa y sencilla, a 390, 768 y 1280 px; la escuela escolar no cambia`)
