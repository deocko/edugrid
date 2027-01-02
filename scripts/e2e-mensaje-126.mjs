// Mensaje 126 — giro de la institución en tres niveles. En la demo comprueba que:
//   (a) con seis giros del catálogo, los cuatro perfiles, claro y oscuro, vista completa y modo sencillo, la interfaz usa las
//       palabras del giro, no quedan las escolares, todo contrasta 4.5:1 y nada se sale a lo ancho (390 y 1280 px);
//   (b) la pantalla guiada: buscador, filtros, los cinco pasos, modalidades, resumen y guardar, a 390, 768 y 1280 px; lo elegido
//       sigue ahí al volver y los nombres del catálogo no cambian con el giro puesto;
//   (c) «Otro giro» pide su nombre y deja elegir las palabras; en inglés no queda español;
//   (d) una escuela existente (sin giro) no cambia: sus palabras, sin «Progreso» y sin descargar vocabulario;
//   (e) cambiar el giro y regresar no toca los datos guardados.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:giro-guiado
//   (QA_GIRO y QA_ROL acotan; QA_CANAL=chrome; QA_FOTOS=1 guarda capturas en qa-output/m126)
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
if (FOTOS) mkdirSync('qa-output/m126', { recursive: true })
const ROLES = ['admin', 'docente', 'familia', 'alumno']
const RUTAS = {
  admin: ['/admin', '/admin/alumnos', '/admin/escuela', '/admin/giro', '/admin/ajustes'],
  docente: ['/docente', '/docente/calificaciones', '/mas'],
  familia: ['/familia', '/familia/pagos', '/mas'],
  alumno: ['/alumno', '/alumno/tareas', '/mas'],
}
/** Lo que se tiene que leer con cada giro en el perfil de la dirección y de quien enseña. */
const GIROS = {
  existente: { giro: null, admin: [/Alumnado/, /Docentes/], docente: [/grupo/i] },
  universidad: { giro: { tipo: 'escolar', subtipo: 'universidad', v: 2 }, admin: [/Estudiantes/, /Catedráticos/, /Semestres/], docente: [/grupo/i] },
  guarderia: { giro: { tipo: 'guarderia', v: 2 }, admin: [/Niños/, /Educadoras/, /salas/i], docente: [/sala/i] },
  deporte: { giro: { tipo: 'deporte', v: 2 }, admin: [/Deportistas/, /Entrenadores/, /equipos/i], docente: [/equipo/i], progreso: true },
  idiomas: { giro: { tipo: 'idiomas', v: 2 }, admin: [/Estudiantes/, /Profesores/, /niveles/i], docente: [/nivel/i], progreso: true },
  musica: { giro: { tipo: 'musica', v: 2 }, admin: [/Alumnos/, /Maestros/, /instrumentos/i], docente: [/grupo/i], progreso: true },
  talleres: { giro: { tipo: 'talleres', v: 2 }, admin: [/Participantes/, /Instructores/, /talleres/i], docente: [/taller/i], progreso: true },
}
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let pantallas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadro = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r)))))

async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash.startsWith(`#${r}`) && !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta)
  await cuadro(page)
}
async function abrir(rol, tema, giro, et, { idioma = 'es', ancho = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', deviceScaleFactor: FOTOS ? 2 : 1 })
  await ctx.addInitScript(([t, g, i]) => {
    if (sessionStorage.getItem('puesto')) return
    sessionStorage.setItem('puesto', '1')
    localStorage.setItem('edugrid.idioma', i)
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    if (g) localStorage.setItem('edugrid.demo.giro', JSON.stringify(g))
  }, [tema, giro, idioma])
  const page = await ctx.newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', (e) => falla(`${et}: ${e.message}`))
  const bajados = []
  page.on('request', (r) => bajados.push(r.url()))
  await page.goto(`${BASE}#/demo`)
  // Los cuatro accesos van siempre en el mismo orden; su nombre cambia con el giro y el idioma.
  const nombres = { admin: /como administración|administration/i, docente: /como (docente|catedr|educador|entrenador|profesor|maestr|instructor)/i, familia: /como familia/i, alumno: /como (estudiante|niñ|deportista|alumn|participante)/i }
  await page.getByRole('button', { name: nombres[rol] }).click()
  await page.waitForSelector('#contenido h1')
  return { ctx, page, bajados }
}

/** Corre en el navegador: palabras escolares a la vista o en nombres accesibles, sin contar lo que escribieron las personas. */
const escolares = (conAlumnos) => {
  const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
  const suyos = [...db.announcements, ...db.events].flatMap((a) => [a.title, a.body, a.description]).concat(db.chatMessages.map((m) => m.text), db.studentUpdates.map((u) => u.text), db.notifications.flatMap((n) => [n.title, n.body]), db.concepts.map((c) => c.name), db.homework.flatMap((h) => [h.title, h.description])).filter(Boolean)
  const mal = conAlumnos ? /(?<![\p{L}@./«])(alumnado|docentes?)(?![\p{L}@./])/iu : /(?<![\p{L}@./«])(alumn[oa]s?|alumnado|docentes?)(?![\p{L}@./])/iu
  const sale = new Set()
  const revisa = (t) => {
    const x = t.replace(/\s+/g, ' ').trim()
    if (mal.test(x) && !suyos.some((s) => s.replace(/\s+/g, ' ').includes(x.replace(/…$/, '')))) sale.add(x.slice(0, 80))
  }
  const fuera = 'script, style, noscript, [data-inicio-estatico], [data-chat-ayuda], [data-palabras-giro]'
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) if (!n.parentElement.closest(fuera)) revisa(n.data)
  for (const e of document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) if (!e.closest(fuera)) for (const a of ['aria-label', 'title', 'placeholder', 'alt']) if (e.hasAttribute(a)) revisa(e.getAttribute(a))
  return [...sale]
}
const revisar = async (page, et, anchos) => {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await cuadro(page)
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (sobra > 1) falla(`${et} ${ancho} px: se sale ${sobra} px a lo ancho`)
    for (const t of await page.evaluate(() => [...document.querySelectorAll('[data-giro-guiado] :is(label:has(> input), button:not([role=switch]))')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height < 43).map((e) => e.textContent))) falla(`${et} ${ancho} px: «${t}» no cabe o mide menos de 44 px`)
    if (FOTOS) await page.screenshot({ path: `qa-output/m126/${et.replace(/[ ,/]+/g, '-')}-${ancho}.png`, fullPage: true })
  }
  for (const x of (await medir(page)).filter((v) => v.tipo === 'texto')) falla(`${et}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
}

/** (a) y (d) */
async function perfil(nombre, rol, tema) {
  const { giro, progreso = false, ...lee } = GIROS[nombre]
  const et0 = `${nombre}, ${rol} ${tema}`
  const { ctx, page, bajados } = await abrir(rol, tema, giro, et0)
  for (const sencillo of [false, true]) {
    if (sencillo) {
      await ir(page, RUTAS[rol].at(-1))
      await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
      await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
    }
    let texto = ''
    for (const ruta of RUTAS[rol]) {
      const et = `${et0} ${sencillo ? 'sencillo' : 'completa'} ${ruta}`
      await ir(page, ruta)
      pantallas++
      texto += await page.evaluate(() => document.body.textContent)
      if (giro) for (const x of await page.evaluate(escolares, nombre === 'musica')) falla(`${et}: conserva «${x}»`)
      await revisar(page, et, [1280, 390])
      if (ruta === RUTAS[rol].at(-1) && !sencillo && (await page.locator(`#contenido a[href$="/${rol}/progreso"]`).count() > 0) !== progreso) falla(`${et}: «Progreso» ${progreso ? 'no aparece' : 'aparece y no le toca'}`)
    }
    for (const r of sencillo ? [] : (lee[rol] ?? [])) if (!r.test(texto)) falla(`${et0}: no aparece ${r}`)
  }
  if (!giro && bajados.some((u) => /vocabulario|giroDemo/.test(u)) && rol !== 'admin') falla(`${et0}: descarga el vocabulario sin necesitarlo`)
  await ctx.close()
}

const guardado = (page) => page.evaluate(() => localStorage.getItem('edugrid.demo.db.v1'))
const giroPuesto = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('edugrid.demo.giro')))

/** (b) y (e) */
async function guiada(tema) {
  const et = `guiada ${tema}`
  const { ctx, page } = await abrir('admin', tema, null, et)
  await ir(page, '/admin/ajustes')
  if (!(await page.locator('#contenido a[href$="/admin/giro"]').count())) falla(`${et}: «Giro» no está en Configuración`)
  await ir(page, '/admin/giro')
  const g = page.locator('[data-giro-guiado]')
  await g.waitFor()
  const datos = await guardado(page)
  const paso = async (n) => {
    await page.locator(`[data-giro-guiado="${n}"]`).waitFor()
    await revisar(page, `${et} paso ${n}`, [768, 1280, 390])
  }
  await paso(1)
  if (!(await g.locator('[data-opcion=escolar]').isChecked())) falla(`${et}: una escuela existente no aparece como Educación escolar`)
  if ((await g.locator('[data-opcion]').count()) > 8) falla(`${et}: la primera vista es demasiado larga`)
  await g.locator('[data-filtro=todos]').click()
  if ((await g.locator('[data-opcion]').count()) !== 20) falla(`${et}: «Ver los 20» no enseña 20`)
  await g.locator('[data-buscar-giro]').fill('natacion')
  await g.locator('[data-opcion="deporte.natacion"]').check()
  await g.locator('[data-buscar-giro]').fill('zzzz')
  await g.getByText('No lo encontramos.').waitFor()
  await g.locator('[data-siguiente]').click()
  await paso(2)
  if (await g.locator('[data-opcion=deporte]').count()) falla(`${et}: el giro principal se ofrece otra vez como complementario`)
  await g.locator('[data-opcion=idiomas]').check()
  await g.locator('[data-ficha="idiomas.ingles"]').check()
  await g.locator('[data-opcion=musica]').check()
  await g.locator('[data-siguiente]').click()
  await paso(3)
  await g.locator('[data-ficha="deporte.alto-rendimiento"]').check()
  await g.locator('[data-propia]').fill('Docentes invitados')
  await g.locator('[data-propia]').press('Enter')
  await g.locator('[data-ficha=transporte]').check()
  await g.locator('[data-siguiente]').click()
  await paso(4)
  if (!/Primaria/.test(await g.locator('[data-niveles-hoy]').textContent())) falla(`${et}: no enseña los niveles que ya atiende`)
  for (const m of ['presencial', 'hibrida']) await g.locator(`[data-opcion=${m}]`).check()
  await g.locator('[data-siguiente]').click()
  await g.locator('[data-palabras-giro]').waitFor()
  await paso(5)
  const resumen = await g.locator('[data-resumen]').textContent()
  for (const x of ['Academias deportivas · Natación', 'Inglés · Música', 'Alto rendimiento · Docentes invitados', 'Transporte', 'Presencial · Híbrida']) if (!resumen.includes(x)) falla(`${et}: el resumen no dice «${x}»`)
  if (!/Alumnado → Nadadores/.test(await g.locator('[data-palabra=Alumnado]').textContent())) falla(`${et}: no enseña el cambio de palabras`)
  if (await giroPuesto(page)) falla(`${et}: cambió antes de guardar`)
  await g.locator('[data-guardar-giro]').click()
  await page.locator('[data-giro-guiado][data-giro=deporte]').waitFor()
  await page.locator('#contenido [role=status]', { hasText: 'Listo' }).waitFor()
  const puesto = JSON.stringify(await giroPuesto(page))
  if (puesto !== JSON.stringify({ tipo: 'deporte', subtipo: 'natacion', v: 2, complementarios: ['idiomas.ingles', 'musica'], especialidades: ['deporte.alto-rendimiento'], propias: ['Docentes invitados'], servicios: ['transporte'], modalidades: ['presencial', 'hibrida'] })) falla(`${et}: se guardó ${puesto}`)
  // Al volver sigue todo, y lo que escribió la institución no cambia de palabras.
  await ir(page, '/admin')
  await ir(page, '/admin/giro')
  await g.locator('[data-paso="5"]').click()
  if (!(await g.locator('[data-resumen]').textContent()).includes('Alto rendimiento · Docentes invitados')) falla(`${et}: lo elegido no sigue ahí`)
  if (!(await g.locator('[data-guardar-giro]').isDisabled())) falla(`${et}: deja guardar sin cambios`)
  // Marca enseña el giro y lleva aquí.
  await ir(page, '/admin/configuracion')
  if (!/Academias deportivas · Natación/.test(await page.locator('[data-giro-escuela]').textContent())) falla(`${et}: Marca no enseña el giro`)
  await page.locator('[data-giro-escuela] a').click()
  await g.waitFor()
  // De regreso a Educación escolar.
  await g.locator('[data-opcion=escolar]').check()
  await g.locator('[data-paso="5"]').click()
  await g.locator('[data-guardar-giro]').click()
  await page.locator('[data-giro-guiado][data-giro=escolar]').waitFor()
  await ir(page, '/admin/alumnos')
  if (!/Alumnado/.test(await page.evaluate(() => document.body.textContent))) falla(`${et}: no regresan las palabras de siempre`)
  if ((await guardado(page)) !== datos) falla(`${et}: cambiar el giro tocó los datos guardados`)
  await ctx.close()
}

/** (c) */
async function otro() {
  const et = 'otro giro'
  const { ctx, page } = await abrir('admin', 'claro', null, et)
  await ir(page, '/admin/giro')
  const g = page.locator('[data-giro-guiado]')
  await g.locator('[data-filtro=otros]').click()
  await g.locator('[data-opcion=otros]').check()
  await g.locator('[data-ficha=personalizado]').check()
  await g.locator('[data-siguiente]').click()
  await g.getByRole('alert').waitFor()
  await g.locator('[data-nombre-giro]').fill('Escuela de magia')
  await g.locator('[data-palabras]').selectOption('musica')
  await revisar(page, et, [390])
  await g.locator('[data-paso="5"]').click()
  await g.locator('[data-palabras-giro]').waitFor()
  if (!/Escuela de magia/.test(await g.locator('[data-resumen]').textContent()) || !/Maestros/.test(await g.locator('[data-palabra=Docentes]').textContent())) falla(`${et}: el resumen no usa su nombre ni sus palabras`)
  await g.locator('[data-guardar-giro]').click()
  await page.locator('[data-giro-guiado][data-giro=otros]').waitFor()
  await ctx.close()
}
async function legado() {
  const et = 'giro del Mensaje 125'
  const { ctx, page } = await abrir('admin', 'oscuro', { tipo: 'idiomas', subtipo: 'ingles' }, et)
  if (!/Maestros/.test(await page.evaluate(() => document.body.textContent))) falla(`${et}: perdió sus palabras`)
  await ir(page, '/admin/giro')
  const g = page.locator('[data-giro-guiado]')
  await g.locator('[data-paso="3"]').click()
  await g.locator('[data-ficha=becas]').check()
  await g.locator('[data-paso="5"]').click()
  const palabra = g.locator('[data-palabra=Docentes]')
  await palabra.waitFor()
  if (/→/.test(await palabra.textContent())) falla(`${et}: agregar un servicio le cambia las palabras`)
  await g.getByRole('switch', { name: 'Usar las palabras nuevas de este giro' }).click()
  if (!/Maestros → Profesores/.test(await palabra.textContent())) falla(`${et}: no ofrece las palabras nuevas`)
  await revisar(page, et, [390])
  await ctx.close()
}
async function ingles() {
  const et = 'inglés'
  const { ctx, page } = await abrir('admin', 'claro', GIROS.guarderia.giro, et)
  await page.evaluate(() => localStorage.setItem('edugrid.idioma', 'en'))
  await page.reload()
  await page.waitForFunction(() => document.documentElement.lang === 'en' && /Children/.test(document.body.textContent))
  await ir(page, '/admin/giro')
  const g = page.locator('[data-giro-guiado]')
  await g.locator('[data-filtro=todos]').click()
  for (let n = 1; n <= 5; n++) {
    await g.locator(`[data-paso="${n}"]`).click()
    if (n === 5) await g.locator('[data-palabras-giro]').waitFor()
    const t = await g.evaluate((e) => e.innerText)
    if (/[áéíóúñ¿¡]|\b(giro|guardería|docentes|paso|grupos|servicios)\b/i.test(t.replace(/Reggio|Montessori/g, ''))) falla(`${et} paso ${n}: queda español: ${/.*(?:[áéíóúñ¿¡]|\b(?:giro|docentes|paso|grupos|servicios)\b).*/i.exec(t)?.[0]}`)
  }
  await ctx.close()
}

const giros = (process.env.QA_GIRO ?? Object.keys(GIROS).join()).split(',')
const roles = (process.env.QA_ROL ?? ROLES.join()).split(',')
const trabajos = [
  ...(process.env.QA_GIRO || process.env.QA_ROL ? [] : [['guiada clara', () => guiada('claro')], ['guiada oscura', () => guiada('oscuro')], ['otro', otro], ['125', legado], ['inglés', ingles]]),
  ...giros.flatMap((g) => roles.flatMap((r) => ['claro', 'oscuro'].map((t) => [`${g}, ${r} ${t}`, () => perfil(g, r, t)]))),
]
const t0 = Date.now()
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t[1]().catch((e) => falla(`${t[0]} se detuvo: ${e.message.split('\n').slice(0, 4).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
console.log(`${Math.round((Date.now() - t0) / 1000)} s`)
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 126: ${pantallas} pantallas en ${giros.length} giros y ${roles.length} perfiles, claro y oscuro, completa y sencilla; la guía guarda los tres niveles y las modalidades, y una escuela existente no cambia`)
