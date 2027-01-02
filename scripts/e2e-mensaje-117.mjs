// Mensaje 117 — inglés completo e interruptores del menú lateral, en el navegador.
// Con EN activo abre, con cada perfil de la demo (vista completa, modo sencillo y campus) y sin sesión, todas las pantallas,
// toca sus botones, pestañas y listas, y falla si queda texto de interfaz en español: textos, nombres accesibles,
// opciones, ayudas de los campos y título de la pestaña. Se permite lo que captura la escuela (los datos de
// src/data/seed.json), los nombres propios y los documentos legales. También revisa los interruptores del menú lateral.
// Uso: npm run build && npx vite preview --port 4186 &  ·  QA_URL=http://localhost:4186/edugrid/ node scripts/e2e-mensaje-117.mjs
//   (QA_CANAL=chrome usa el Chrome instalado; QA_ROL=familia recorre un solo perfil; QA_TEXTOS=archivo guarda todo lo leído)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildSync } from 'esbuild'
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
const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const BASE = process.env.QA_URL ?? 'http://localhost:4186/edugrid/'

// Las mismas reglas del traductor: si un texto a la vista todavía se puede traducir, es interfaz que quedó en español.
mkdirSync(`${RAIZ}node_modules/.tmp`, { recursive: true })
buildSync({ entryPoints: [`${RAIZ}src/lib/ingles/traduce.ts`], outfile: `${RAIZ}node_modules/.tmp/traduce.mjs`, format: 'esm', bundle: true, logLevel: 'warning' })
const { creaTraductor } = await import(pathToFileURL(`${RAIZ}node_modules/.tmp/traduce.mjs`).href)
const diccionario = JSON.parse(readFileSync(`${RAIZ}src/lib/ingles/diccionario.json`, 'utf8'))
const traduce = creaTraductor(diccionario)

/** Textos que capturó la escuela en la demo: nombres, avisos, mensajes, tareas, conceptos. */
const datos = new Set()
const junta = (x) => {
  if (typeof x === 'string') {
    if (/\p{L}{2}/u.test(x)) datos.add(x.replace(/\s+/g, ' ').trim())
  } else if (x && typeof x === 'object') Object.values(x).forEach(junta)
}
junta(JSON.parse(readFileSync(`${RAIZ}src/data/seed.json`, 'utf8')))
const DATOS = [...datos].filter((d) => d.length > 3 && !(d in diccionario)).sort((a, b) => b.length - a.length)
/** Nombres propios que se quedan como están. */
const PROPIOS = /Colegio Demo( EDUGRID)?|EDUGRID|Español|Bogotá|México|Querétaro|Martínez|Constancia de Situación Fiscal|Kínder|Preparatoria|Licenciatura|Primaria, Secundaria|DEMO|Mtr[ao]\.|Lic\.|Aviso de Privacidad Integral/gu
const HUELE = /[áéíóúñ¿¡«»]|(?:^|[\s(“])(?:[Ee]l|la|los|las|de|del|y|con|para|por|tu|tus|sus?|una?|que|en|sin|al|se|es|son|aún|hoy|ver|más|desde|hasta)(?=[\s,.:;)”]|$)/u

/** Palabras que en el diccionario solo salen del lado español («Hola», «Lunes», «semestre»). */
const palabras = (t) => t.toLowerCase().match(/\p{L}{3,}/gu) ?? []
const inglesas = new Set(palabras([...Object.values(diccionario), ...['', 'Panel', 'Contratacion', 'Cotizador', 'Precios', 'Ayuda'].flatMap((n) => [...readFileSync(`${RAIZ}src/lib/idioma${n}.ts`, 'utf8').matchAll(/const (?:\w*En|en)\b[^=]*=([\s\S]*?)(?=\n(?:export )?const |$)/g)].map((m) => m[1]))].join(' ')))
const espanolas = new Set(palabras(Object.keys(diccionario).join(' ') + ' trim').filter((w) => !inglesas.has(w)))

const fallas = new Map()
const falla = (donde, m) => {
  const k = m.slice(0, 200)
  if (fallas.has(k)) return
  fallas.set(k, donde)
  console.error(`✗ [${donde}] ${k}`)
}
let revisados = 0
const vistos = new Set()
/** ¿Qué parte de este texto es interfaz en español? null si ninguna. */
function enEspanol(texto) {
  const s = texto.replace(/\s+/g, ' ').trim()
  if (!/\p{L}{2}/u.test(s) || datos.has(s)) return null
  if (traduce(s) !== s) return s
  let resto = s
  for (const d of DATOS) if (resto.includes(d)) resto = resto.replaceAll(d, ' ')
  resto = resto.replace(PROPIOS, ' ')
  return HUELE.test(resto) || palabras(resto).some((w) => espanolas.has(w)) ? s : null
}

/** Todo lo que se lee en la página: textos, atributos que lee el lector de pantalla y el título. */
const leer = () => {
  const FUERA = 'script, style, noscript, [translate="no"], [data-documento-legal], [data-inicio-estatico], [data-texto-legal]'
  const salen = [['título de la pestaña', document.title]]
  // Los textos seguidos de una etiqueta se leen juntos, como los ve la persona.
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest(FUERA)) continue
    let t = ''
    for (const n of [...e.childNodes, null]) {
      if (n?.nodeType === 3) t += n.data
      else if (n?.nodeType !== 8) {
        if (t.trim()) salen.push([e.tagName.toLowerCase(), t])
        t = ''
      }
    }
    for (const a of ['aria-label', 'title', 'placeholder', 'alt', 'label', 'aria-valuetext', 'aria-description']) if (e.getAttribute(a)) salen.push([`${e.tagName.toLowerCase()}[${a}]`, e.getAttribute(a)])
  }
  return salen
}
async function revisa(page, donde) {
  for (const [que, texto] of await page.evaluate(leer)) {
    const k = texto.trim()
    if (vistos.has(k)) continue
    vistos.add(k)
    revisados++
    const mal = enEspanol(k)
    if (mal) falla(donde, `${que}: ${mal}`)
  }
}

const ENTRAR = ['admin', 'docente', 'familia', 'alumno']
const INICIO = { admin: '/admin', docente: '/docente', familia: '/familia', alumno: '/alumno' }
const HUB = { admin: '/admin/ajustes', docente: '/mas', familia: '/mas', alumno: '/mas' }
const PUBLICAS = ['/', '/iniciar-sesion', '/demo', '/registro-escuela', '/precios', '/cotizador', '/preguntas-frecuentes', '/quienes-somos', '/modulo/academy', '/accesibilidad', '/no-existe', '/restablecer', '/invitacion', '/privacidad', '/terminos', '/aviso-privacidad', '/acuerdo-tratamiento-datos', '/licencia-uso']
const ENTRA = { admin: 0, docente: 1, familia: 2, alumno: 3 }

const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const quieta = (page) => page.evaluate(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))))))
async function lista(page) {
  await quieta(page)
  await page.waitForFunction(() => !document.querySelector('[role=status] .eg-spin'), null, { timeout: 15000 }).catch(() => undefined)
  await quieta(page)
}
async function nueva(opciones = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...opciones })
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('edugrid.idioma')) localStorage.setItem('edugrid.idioma', 'en')
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => falla('consola', `error: ${e.message}`))
  page.on('dialog', (d) => void d.accept())
  return page
}
async function entra(page, rol) {
  await page.goto(`${BASE}#/demo`)
  await page.locator('[data-perfil-demo], main button, button').first().waitFor()
  const nombre = ['Sign in as administrator.', 'Sign in as teacher.', 'Sign in as family.', 'Sign in as student.'][ENTRA[rol]]
  await page.getByRole('button', { name: new RegExp(nombre.replace('.', '\\.'), 'i') }).first().click()
  await page.waitForFunction((r) => location.hash.startsWith(`#${r}`), INICIO[rol])
  await page.locator('#contenido h1').first().waitFor()
  await lista(page)
}
const ir = async (page, ruta) => {
  await page.evaluate((r) => {
    location.hash = r
  }, ruta)
  await lista(page)
}
/** Una pantalla de cada tipo: «/alumnos/al-1» y «/alumnos/al-2» son la misma. */
const tipo = (h) => h.split('?')[0].replace(/\/[^/]*\d[^/]*/g, '/:id') + (h.includes('vista=') ? h.slice(h.indexOf('?')) : '')

/** Toca los botones, pestañas y desplegables de la pantalla y lee lo que aparece. */
async function toca(page, ruta, donde, tope) {
  const NO = /sign out|exit demo|reset|leave|download|print|simple mode|dark mode|english|open camera|take|gallery|copy|export/i
  const hechos = new Set()
  for (let i = 0; i < tope; i++) {
    const nombres = await page.evaluate(() => {
      const zona = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#contenido')
      return zona ? [...zona.querySelectorAll('button:not([disabled]):not([role=switch]), summary, [role=tab]')].filter((b) => b.getClientRects().length).map((b, n) => [n, (b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/\s+/g, ' ').trim()]) : []
    })
    // Uno de cada clase: los renglones de una lista se llaman igual salvo por el nombre.
    const sig = nombres.find(([, n]) => n && !NO.test(n) && !hechos.has(n.replace(/\d+|\b\p{Lu}[\p{L}.]+\b/gu, '#')))
    if (!sig) {
      if (!(await page.evaluate(() => {
        const d = [...document.querySelectorAll('dialog[open]')].at(-1)
        d?.close()
        return !!d
      }))) break
      await quieta(page)
      continue
    }
    hechos.add(sig[1].replace(/\d+|\b\p{Lu}[\p{L}.]+\b/gu, '#'))
    await page.evaluate((n) => {
      const zona = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#contenido')
      const b = [...zona.querySelectorAll('button:not([disabled]):not([role=switch]), summary, [role=tab]')].filter((x) => x.getClientRects().length)[n]
      const detras = !!b?.closest('[data-detras]')
      b?.click()
      // Mensaje 119: en una tarjeta de atrás, la primera activación solo la trae al frente.
      if (detras) return new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(r))).then(() => b.click())
    }, sig[0])
    await quieta(page)
    await revisa(page, `${donde} → ${sig[1].slice(0, 40)}`)
    if ((await page.evaluate(() => location.hash.slice(1))) !== ruta) await ir(page, ruta)
  }
}

async function recorre(rol, { sencillo = false, campus = false, ancho = 390 } = {}) {
  const page = await nueva({ viewport: { width: ancho, height: 844 } })
  await entra(page, rol)
  if (campus || sencillo) {
    await ir(page, HUB[rol])
    if (campus) await page.locator('#contenido [data-interruptor-campus-demo] [role=switch]').click()
    if (sencillo) await page.locator('#contenido [data-interruptor-sencillo] [role=switch]').click()
    await lista(page)
  }
  const et = `${rol}${sencillo ? ' sencillo' : ''}${campus ? ' campus' : ''}`
  const rutas = new Map([INICIO[rol], HUB[rol], ...(campus ? ['/campus'] : [])].map((r) => [tipo(r), r]))
  for (const [, ruta] of rutas) {
    if (campus && !/campus|ajustes|mas$/.test(ruta)) continue
    await ir(page, ruta)
    await revisa(page, `${et} ${ruta}`)
    for (const h of await page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)))) if (h !== '/' && !rutas.has(tipo(h))) rutas.set(tipo(h), h)
    if (!sencillo) await toca(page, ruta, `${et} ${ruta}`, 40)
  }
  console.log(`· ${et}: ${rutas.size} pantallas`)
  await page.context().close()
}
async function publico() {
  const page = await nueva()
  for (const r of PUBLICAS) {
    await page.goto(`${BASE}#${r}`)
    await page.locator('h1').first().waitFor()
    await lista(page)
    await revisa(page, `público ${r}`)
  }
  console.log(`· público: ${PUBLICAS.length} pantallas`)
  await page.context().close()
}

/** Los interruptores del menú lateral: están, hacen lo mismo que los de «Configuración»/«Más», se recuerdan, se leen y se entienden. */
async function interruptores(rol, ancho) {
  const et = `interruptores ${rol} ${ancho}`
  const page = await nueva({ viewport: { width: ancho, height: 844 } })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('m117')) {
      sessionStorage.setItem('m117', '1')
      localStorage.setItem('edugrid.idioma', 'en')
      localStorage.setItem('edugrid.tema', 'claro')
    }
  })
  await entra(page, rol)
  const escritorio = ancho >= 1024
  const menu = page.locator(escritorio ? 'aside' : '[data-menu-cajon]')
  const abre = async () => {
    if (!escritorio && !(await menu.evaluate((d) => d.open))) await page.locator('[data-abrir-menu]').click()
  }
  const sw = (n) => menu.locator(`[data-switch="${n}"] [role=switch]`)
  const estado = async (n) => (await sw(n).getAttribute('aria-checked')) === 'true'
  const espera = async (ok, m) => {
    if (!ok) falla(et, m)
  }
  if (await page.locator('header [role=switch]').count()) falla(et, 'quedó un interruptor en el encabezado')
  for (const s of ['a[href="#/notificaciones"]', '[data-logo-inicio]']) if (!escritorio || s.startsWith('a')) await espera((await page.locator(`header ${s}`).count()) === 1, `el encabezado perdió ${s}`)
  await espera((await page.locator('header').getByRole('button', { name: /accessib/i }).count()) === 1, 'el encabezado perdió accesibilidad')
  await abre()
  await espera((await menu.locator('[data-salir-menu] ~ [role=switch], [data-salir-menu]').evaluateAll((l) => l.every((b) => !b.parentElement.querySelector('[role=switch]')))), 'quedó un interruptor junto a «Salir»')
  const nombres = await menu.locator('[data-switches-menu] [role=switch]').evaluateAll((l) => l.map((b) => [b.getAttribute('aria-label') ?? document.querySelector(`label[for="${b.id}"]`)?.textContent, b.getAttribute('aria-checked')]))
  await espera(JSON.stringify(nombres.map((n) => n[0])) === JSON.stringify(['Simple mode', 'Virtual campus', 'Dark mode', 'English']), `interruptores: ${JSON.stringify(nombres)}`)
  await espera(nombres.every((n) => n[1] === 'true' || n[1] === 'false'), 'un interruptor no dice su estado')
  const mide = async (cual) => {
    await abre()
    for (const m of await medir(page)) falla(et, `${cual}: contraste ${JSON.stringify(m).slice(0, 160)}`)
    const sale = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (sale > 1) falla(et, `${cual}: se desplaza a lo ancho (${sale} px)`)
    for (const b of await menu.locator('[data-switches-menu] [data-switch]').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); const p = e.closest('aside, dialog').getBoundingClientRect(); return [e.dataset.switch, Math.round(r.height), r.left >= p.left && r.right <= p.right] }))) if (b[1] < (escritorio ? 36 : 44) || !b[2]) falla(et, `${cual}: el interruptor ${b[0]} mide ${b[1]} px o se sale del menú`)
  }
  await mide('claro')
  // Claro/oscuro.
  await sw('tema').click()
  await espera(await page.evaluate(() => document.documentElement.classList.contains('dark') && localStorage.getItem('edugrid.tema') === 'oscuro'), 'modo oscuro no se aplica o no se recuerda')
  await mide('oscuro')
  // Idioma: ida al español y vuelta, sin salir de la pantalla.
  await sw('idioma').click()
  await page.waitForFunction(() => /Hola|Aquí|Esto es/.test(document.querySelector('#contenido').textContent))
  await espera(await page.evaluate(() => localStorage.getItem('edugrid.idioma') === 'es' && document.documentElement.lang.startsWith('es')), 'el español no se recuerda')
  await espera((await menu.getByText('Modo oscuro').count()) > 0, 'el menú no volvió al español')
  await sw('idioma').click()
  await page.waitForFunction(() => /Hello/.test(document.querySelector('#contenido').textContent))
  await espera(await page.evaluate(() => localStorage.getItem('edugrid.idioma') === 'en' && document.documentElement.lang === 'en'), 'el inglés no se recuerda')
  // Campus: el mismo de la tarjeta de «Configuración»/«Más».
  const campusAntes = await estado('campus')
  await sw('campus').click()
  await espera((await estado('campus')) !== campusAntes, 'campus virtual no cambia')
  // Modo sencillo, desde el teclado.
  await sw('sencillo').focus()
  await page.keyboard.press('Space')
  await espera(await page.evaluate(() => document.documentElement.classList.contains('modo-sencillo')), 'modo sencillo no se aplica')
  await espera(await menu.evaluate((d) => d.contains(document.activeElement)), 'al cambiar de modo el foco se salió del menú')
  await mide('sencillo')
  if (!escritorio) await page.keyboard.press('Escape')
  await ir(page, HUB[rol])
  const tarjeta = (s) => page.locator(`#contenido ${s} [role=switch]`).getAttribute('aria-checked')
  await espera((await tarjeta('[data-interruptor-sencillo]')) === 'true', 'la tarjeta «Modo sencillo» no coincide con el menú')
  await espera((await tarjeta('[data-interruptor-campus-demo]')) === String(!campusAntes), 'la tarjeta «Campus virtual» no coincide con el menú')
  // Al recargar todo sigue como se dejó.
  await page.reload()
  await page.locator('#contenido h1').first().waitFor()
  await lista(page)
  await abre()
  await espera((await estado('sencillo')) && (await estado('tema')) && (await estado('idioma')), 'al recargar no se recuerdan los interruptores')
  if (escritorio) {
    await sw('sencillo').click()
    await menu.locator('[data-alternar-compacto]').click()
    await mide('menú de solo íconos')
    const n = await menu.locator('[data-switches-menu] [role=switch]').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')))
    await espera(n.length === 4 && n.every(Boolean), `menú de solo íconos: ${JSON.stringify(n)}`)
  }
  console.log(`· ${et}`)
  await page.context().close()
}

const ROLES = process.env.QA_ROL ? process.env.QA_ROL.split(',') : ENTRAR
const tareas = [...(process.env.QA_ROL ? [] : [publico]), ...ROLES.flatMap((r) => [() => recorre(r), () => recorre(r, { sencillo: true }), () => recorre(r, { campus: true }), ...(process.env.QA_ANCHOS ?? '390,768,1280').split(',').map((a) => () => interruptores(r, Number(a)))])]
const corre = async () => {
  for (let t = tareas.shift(); t; t = tareas.shift()) await t().catch((e) => falla(t.nombre ?? 'recorrido', String(e.stack).split('\n').filter((l) => /Error|e2e-mensaje-117/.test(l)).slice(0, 3).join(' ')))
}
await Promise.all(Array.from({ length: 4 }, corre))
await browser.close()
if (process.env.QA_TEXTOS) writeFileSync(process.env.QA_TEXTOS, [...vistos].join('\n'))
if (!revisados) falla('recorrido', 'no se leyó ningún texto')
console.log(`${revisados} textos distintos leídos en inglés`)
if (fallas.size) {
  console.error(`${fallas.size} fallas`)
  process.exit(1)
}
console.log('✓ Mensaje 117')
