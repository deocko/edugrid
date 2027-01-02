// Mensaje 100 — la tarjeta principal (la del título de cada pantalla) mide lo mismo en todos los perfiles y rubros. En la
// demo, con cada perfil, vista completa y modo sencillo, claro y oscuro, español e inglés, abre todas las pantallas (menú,
// opciones y un detalle de cada tipo) y en cada ancho comprueba que:
//   (a) la tarjeta mide exactamente --alto-principal (104 px en celular, 208 desde 640: Mensaje 106) y empieza en el mismo punto: al cambiar de rubro no brinca un píxel;
//   (b) título y apoyo quedan completos dentro: nada se sale, se corta ni se encima; el título mide 20/26 (Mensaje 102);
//   (c) los accesos directos van todos en un solo bloque pegado abajo de la tarjeta (Mensaje 102): ninguno dentro de ella,
//       todos del mismo alto (48 px; 56 en modo sencillo), completos, sin encimarse ni repetirse; en móvil llenan su renglón;
//       el texto y los botones contrastan (4.5:1);
//   (d) la altura aguanta títulos larguísimos: se recortan con «…» y se repiten completos abajo, la tarjeta no crece;
//   (f) no hay renglón ni botón «Volver a…» arriba de la tarjeta y el contenido sube a 16 px del encabezado (Mensaje 106);
//   (e) cada pantalla conserva exactamente sus accesos (ACCESOS) y los botones que no son liga abren lo de siempre.
// Uso:
//   npm run build && npx vite preview --port 4186 &
//   QA_URL=http://localhost:4186/ node scripts/e2e-mensaje-100.mjs
//   (QA_COMPLETO=1 recorre también inglés en oscuro; QA_CANAL=chrome usa el Chrome instalado; QA_ANCHOS, QA_ROL, QA_TEMAS, QA_IDIOMAS y QA_LETRA acotan o cambian el
//   recorrido; QA_FOTOS=1 guarda capturas en qa-output/m100; TABLA=1 imprime las medidas)
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m100'
const FOTOS = process.env.QA_FOTOS === '1'
const lista = (v, d) => (process.env[v] ?? d).split(',')
const ANCHOS = lista('QA_ANCHOS', '360,390,768,1024,1280').map(Number)
/** El tema no cambia medidas: en inglés basta el claro, salvo con QA_COMPLETO=1. */
const COMPLETO = process.env.QA_COMPLETO === '1'
/** La altura estándar, la misma de index.css (--alto-principal), con la letra normal. */
const alto = (ancho) => (ancho < 640 ? 104 : 208)
/** «Título 2» del manual de identidad: 20/26, la misma medida en todos los anchos, perfiles y vistas. */
const TITULO = '20px/26px'
mkdirSync(SALIDA, { recursive: true })
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

const ENTRAR = {
  es: { admin: 'Ingresar como administración.', docente: 'Ingresar como docente.', familia: 'Ingresar como familia.', alumno: 'Ingresar como estudiante.' },
}
const INICIO = { admin: '/admin', docente: '/docente', familia: '/familia', alumno: '/alumno' }
const HUB = { admin: '/admin/ajustes', docente: '/mas', familia: '/mas', alumno: '/mas' }
/** Accesos de cada tipo de pantalla en la vista completa: nombre, y a dónde lleva si es liga. */
const ACCESOS = JSON.parse(readFileSync(new URL('./accesos-directos.json', import.meta.url), 'utf8'))
/** Botones que no son liga → la dirección o la ventana (null) que abren. */
const DESTINOS = {
  admin: [['/admin', 'Registrar pago', '/pagos?registrar=1'], ['/admin', 'Inscribir alumna o alumno', '/admin/alumnos?alta=1'], ['/admin/docentes', 'Registrar docente', null], ['/admin/familias', 'Dar de alta familia', null], ['/facturacion', 'Facturar un pago', null]],
  docente: [['/docente/chat', 'Nueva conversación', null]],
  familia: [['/familia/chat', 'Nueva conversación', null]],
  alumno: [],
}
const ROLES = lista('QA_ROL', 'admin,docente,familia,alumno')

const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
/** ancho → vista → alturas y posiciones vistas, y las pantallas medidas. */
const alturas = new Map()
const filas = []
const vistos = {}
let medidas = 0

const cuadro = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))))
async function llego(page) {
  await cuadro(page)
  await page.waitForFunction(() => {
    const zona = document.querySelector('#contenido [class*="@container/contenido"]')
    return !!zona && !zona.querySelector('[role=status] .eg-spin') && ([...zona.querySelectorAll('h1')].some((h) => h.getClientRects().length) || zona.innerText.trim().length > 40)
  })
  await cuadro(page)
}
const ir = async (page, ruta) => {
  await page.evaluate((r) => {
    if (location.hash.slice(1).split('?')[0] !== r.split('?')[0]) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior])'), ruta)
  await llego(page)
}

/** Medidas de la tarjeta abierta y lo que esté mal dentro de ella. */
const medir = () => {
  scrollTo(0, 0)
  const t = document.querySelector('#contenido [data-tarjeta-principal]')
  if (!t) return null
  const malos = []
  const r = t.getBoundingClientRect()
  const nombre = (e) => `«${e.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)}»`
  const visible = (e) => e.getClientRects().length > 0 && !e.closest('.sr-only')
  const cajas = []
  for (const e of t.querySelectorAll('h1, [data-apoyo], a, button')) {
    if (!visible(e)) continue
    const q = e.getBoundingClientRect()
    if (q.top < r.top + 7 || q.bottom > r.bottom - 7 || q.left < r.left + 7 || q.right > r.right - 7) malos.push(`${nombre(e)} se sale de la tarjeta`)
    // Un nombre largo de la escuela sí se recorta, si se repite completo debajo de la tarjeta.
    const repetido = e.matches('h1') && [...document.querySelectorAll('#contenido [data-titulo-completo]')].some((p) => visible(p) && p.textContent === e.textContent)
    if (!repetido && e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).display !== 'inline') malos.push(`${nombre(e)} no cabe y se recorta (${e.scrollHeight} px en ${e.clientHeight})`)
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') malos.push(`${nombre(e)} es más ancho que su espacio`)
    const min = document.documentElement.classList.contains('modo-sencillo') ? 56 : 44
    if (e.matches('a, button') && !e.closest('[data-apoyo]') && q.height < min - 0.5) malos.push(`${nombre(e)} mide ${Math.round(q.height)} px de alto`)
    if (!e.closest('[data-apoyo] *')) cajas.push([e, q])
  }
  // El ícono del encabezado tampoco puede quedar bajo el texto.
  for (const e of t.querySelectorAll('[data-icono-principal]')) if (e.getClientRects().length) cajas.push([e, e.getBoundingClientRect()])
  for (let i = 0; i < cajas.length; i++)
    for (let j = i + 1; j < cajas.length; j++) {
      const [a, x] = cajas[i]
      const [b, y] = cajas[j]
      if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) malos.push(`se enciman ${nombre(a)} y ${nombre(b)}`)
    }
  const sencillo = document.documentElement.classList.contains('modo-sencillo')
  if ([...t.querySelectorAll('a, button')].some((e) => visible(e) && !e.closest('[data-apoyo]'))) malos.push('lleva botones dentro; van en el bloque de abajo')
  const letra = getComputedStyle(t.querySelector('h1'))
  const titulo = `${Math.round(parseFloat(letra.fontSize) * 100) / 100}px/${Math.round(parseFloat(letra.lineHeight) * 100) / 100}px`
  // El bloque de accesos directos.
  const bloque = document.querySelector('#contenido [data-accesos]')
  const accesos = bloque && bloque.getClientRects().length ? [...bloque.querySelectorAll('a, button, label')].filter((e) => visible(e) && !e.closest('dialog')) : []
  if (bloque && bloque.getClientRects().length) {
    const b = bloque.getBoundingClientRect()
    if (!accesos.length) malos.push('el bloque de accesos está vacío y deja un hueco')
    if (Math.abs(b.top - r.bottom - 0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize)) > 1) malos.push(`los accesos empiezan a ${Math.round(b.top - r.bottom)} px de la tarjeta`)
    const q = accesos.map((e) => [e, e.getBoundingClientRect()])
    const min = sencillo ? 56 : 48
    const renglones = new Map()
    for (const [e, x] of q) {
      if (x.height < min - 0.5) malos.push(`${nombre(e)} mide ${Math.round(x.height)} px de alto`)
      if (Math.abs(x.height - q[0][1].height) > 0.5) malos.push(`${nombre(e)} mide ${x.height} px de alto y ${nombre(q[0][0])}, ${q[0][1].height}`)
      if (x.left < r.left - 0.5 || x.right > r.right + 0.5) malos.push(`${nombre(e)} se sale del ancho de la tarjeta`)
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) malos.push(`${nombre(e)} no cabe en su botón`)
      const texto = document.createRange()
      texto.selectNodeContents(e)
      for (const c of texto.getClientRects()) if (c.width > 1 && (c.left < x.left + 3 || c.right > x.right - 3 || c.top < x.top || c.bottom > x.bottom)) malos.push(`el texto de ${nombre(e)} toca la orilla`)
      renglones.set(Math.round(x.top), [...(renglones.get(Math.round(x.top)) ?? []), x])
    }
    for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) if (Math.min(q[i][1].right, q[j][1].right) - Math.max(q[i][1].left, q[j][1].left) > 1 && Math.min(q[i][1].bottom, q[j][1].bottom) - Math.max(q[i][1].top, q[j][1].top) > 1) malos.push(`se enciman ${nombre(q[i][0])} y ${nombre(q[j][0])}`)
    if (innerWidth < 640) for (const xs of renglones.values()) {
      if (Math.abs(xs.at(-1).right - r.right) > 1 || Math.abs(xs[0].left - r.left) > 1) malos.push('un renglón de accesos no llena el ancho')
      if (xs.some((x) => Math.abs(x.width - xs[0].width) > 1)) malos.push('los accesos de un renglón miden distinto de ancho')
    }
    else if (accesos.length < 5 && q.some(([, x]) => Math.abs(x.width - q[0][1].width) > 1)) malos.push('los accesos miden distinto de ancho')
    else if (renglones.size > (accesos.length > 4 && innerWidth < 1280 ? 2 : 1)) malos.push(`los accesos van en ${renglones.size} renglones`)
    const nombres = accesos.map((e) => e.textContent.trim())
    if (new Set(nombres).size !== nombres.length) malos.push(`hay accesos repetidos: ${nombres.join(' | ')}`)
  }
  const botones = accesos.filter((e) => !e.matches('[data-ver-todo]')).map((e) => [e.textContent.replace(/\s+/g, ' ').trim(), ...(e.matches('a') ? [e.getAttribute('href').slice(1)] : [])])
  const h1 = t.querySelector('h1').getBoundingClientRect()
  const apoyo = t.querySelector('[data-apoyo]')?.getBoundingClientRect().height ?? 0
  // En el celular (Mensaje 106) el texto va centrado en la tarjeta, junto a su ícono.
  const abajo = apoyo ? t.querySelector('[data-apoyo]').getBoundingClientRect().bottom : h1.bottom
  if (innerWidth < 640 && Math.abs(h1.top - r.top - (r.bottom - abajo)) > 2) malos.push('el texto no queda centrado')
  // Desde 640 px, el título de un renglón empieza en el mismo punto en todas las pantallas (salvo que el apoyo pase de lo reservado).
  const yTitulo = innerWidth >= 640 && h1.height < 30 && apoyo < 28 ? Math.round(h1.top - r.top) : null
  // Mensaje 106: nada entre el encabezado de la app y el contenido, y ningún «Volver a…».
  const main = document.querySelector('#contenido')
  const volver = [...main.querySelectorAll('a, button')].filter((e) => visible(e) && (e.matches('[data-volver]') || (/^(Volver|Back)\b/.test(e.textContent.trim()) && e.getBoundingClientRect().top < r.bottom)))
  if (volver.length || document.querySelector('[data-renglon-volver]')) malos.push(`sigue el renglón «Volver»: ${volver.map(nombre).join(', ')}`)
  const margen = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const zona = main.querySelector('[class*="@container/contenido"]').getBoundingClientRect().top - main.getBoundingClientRect().top
  if (Math.abs(zona - margen) > 0.5) malos.push(`el contenido empieza a ${zona} px del encabezado`)
  return { alto: r.height, yTitulo, y: r.top, botones, letra: titulo, titulo: t.querySelector('h1').textContent, malos: [...new Set(malos)] }
}

async function medirAnchos(page, et, vista, ruta) {
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 900 })
    await cuadro(page)
    const m = await page.evaluate(medir)
    const donde = `${et} ${ancho} px ${ruta}`
    if (!m) {
      falla(`${donde}: no tiene tarjeta principal`)
      continue
    }
    medidas++
    filas.push({ perfil: et, ancho, ruta, titulo: m.titulo, alto: m.alto, y: m.y, botones: m.botones })
    if (Math.abs(m.alto - alto(ancho)) > 0.05) falla(`${donde}: la tarjeta mide ${m.alto} px; el estándar es ${alto(ancho)}`)
    if (m.letra !== TITULO) falla(`${donde}: el título mide ${m.letra}; el estándar es ${TITULO}`)
    for (const x of m.malos) falla(`${donde}: ${x}`)
    if (vista === 'completa' && et.endsWith(' es')) {
      const deben = ACCESOS[et.split(' ')[0]][tipo(ruta)] ?? []
      const hay = m.botones.map(([n, h]) => (h ? [n, tipo(h) + (h.includes('?') ? `?${h.split('?')[1].replace(/=(?!1\b)[^&]*\d[^&]*/g, '=:id')}` : '')] : [n]))
      vistos[et.split(' ')[0]] = { ...vistos[et.split(' ')[0]], ...(hay.length ? { [tipo(ruta)]: hay } : {}) }
      if (JSON.stringify(hay) !== JSON.stringify(deben)) falla(`${donde}: tiene los accesos ${JSON.stringify(hay)}; deben ser ${JSON.stringify(deben)}`)
    }
    const clave = `${ancho} ${vista}`
    const a = alturas.get(clave) ?? { alto: new Set(), y: new Set(), titulo: null, pantallas: 0 }
    a.alto.add(m.alto)
    if (m.yTitulo !== null && Math.abs(m.yTitulo - (a.titulo ??= m.yTitulo)) > 1) falla(`${donde}: el título empieza a ${m.yTitulo} px del borde de la tarjeta; en las demás pantallas, a ${a.titulo}`)
    if (!a.y.has(m.y) && a.y.size) falla(`${donde}: la tarjeta empieza en ${m.y} px; en las demás pantallas, en ${[...a.y].join(', ')}`)
    a.y.add(m.y)
    a.pantallas++
    alturas.set(clave, a)
    if (FOTOS) await page.screenshot({ path: `${SALIDA}/${et.replaceAll(' ', '-')}${ruta.replace(/[/?=]+/g, '-')}-${ancho}.png` })
  }
}

/** Una dirección por tipo de pantalla: los identificadores se quitan para no repetir. */
const tipo = (ruta) => ruta.split('?')[0].split('/').map((s) => (/\d|-/.test(s) && !['lugares-qr', 'datos-bancarios', 'usuarios-campus'].includes(s) ? ':id' : s)).join('/')

async function perfil(role, tema, sencillo, idioma) {
  const vista = sencillo ? 'sencilla' : 'completa'
  const et = `${role} ${tema} ${vista} ${idioma}`
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript(({ t, letra }) => {
    if (location.protocol === 'about:') return
    if (!localStorage.getItem('edugrid.idioma')) localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    // Con Inter, para que la medida sea la misma en cualquier equipo (ver e2e-mensaje-98).
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: `:root { --fuente-sistema: ${letra}, sans-serif !important }` })))
  }, { t: tema, letra: process.env.QA_LETRA ?? "'Inter'" })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => falla(`${et}: error de la página: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: ENTRAR.es[role] }).click()
  await llego(page)
  // El menú del modo sencillo es más corto: las pantallas se toman antes de activarlo, para medirlas todas.
  const ligas = () => page.evaluate(() => [...document.querySelectorAll('[data-marco] a[href^="#/"]')].map((a) => a.getAttribute('href').slice(1)).filter((h) => h !== '/'))
  // Con «Campus virtual» encendido también se miden los cursos y sus tareas.
  await ir(page, HUB[role])
  await page.locator('[data-interruptor-campus-demo] [role=switch]').click()
  await page.locator('[data-marco] a[href="#/modulo/campus"]').first().waitFor({ state: 'attached' })
  const delMenu = await ligas()
  if (sencillo) {
    await ir(page, HUB[role])
    delMenu.push(...(await ligas()))
    await page.locator('[data-interruptor-sencillo] [role=switch]').click()
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  if (idioma === 'en') {
    await page.evaluate(() => localStorage.setItem('edugrid.idioma', 'en'))
    await page.reload()
    await llego(page)
  }
  const rutas = new Map([[INICIO[role], INICIO[role]], [HUB[role], HUB[role]], ['/notificaciones', '/notificaciones']])
  const agregar = (hs) => hs.forEach((h) => rutas.has(tipo(h)) || rutas.set(tipo(h), h.split('?')[0]))
  agregar(delMenu)
  for (const [, ruta] of rutas) {
    await page.setViewportSize({ width: 1280, height: 900 })
    await ir(page, ruta)
    agregar(await ligas())
    await medirAnchos(page, et, vista, ruta)
    const texto = (await page.locator('[data-tarjeta-principal]').allTextContents()).concat(await page.locator('[data-accesos]').allTextContents()).join(' ')
    for (const x of (await medirContraste(page, { estricto: ':is([data-tarjeta-principal], [data-accesos])' })).filter((v) => v.min === 4.5 && v.texto && texto.includes(v.texto))) falla(`${et} ${ruta}: contraste ${x.contraste}:1 «${x.texto}»`)
    const todo = page.locator('#contenido').locator('[data-ver-todo], [data-ver-todo-inicio]').first()
    if (sencillo && (await todo.isVisible())) {
      // Desde que se toca hasta que llega la pantalla completa, la tarjeta sigue a la vista (un cuadro sin ella parpadea).
      await page.evaluate(() => {
        window.__huecos = 0
        const mirar = () => {
          if (!document.querySelector('#contenido [data-tarjeta-principal]')?.getClientRects().length) window.__huecos++
          window.__mirando = requestAnimationFrame(mirar)
        }
        mirar()
      })
      const antes = await todo.textContent()
      await todo.click()
      await page.waitForFunction((t) => document.querySelector('#contenido [data-ver-todo]')?.textContent !== t && !document.querySelector('[data-inicio-sencillo]'), antes)
      await cuadro(page)
      if (await page.evaluate(() => (cancelAnimationFrame(window.__mirando), window.__huecos))) falla(`${et} ${ruta}: la tarjeta desaparece un momento al tocar «Ver todo»`)
      await medirAnchos(page, `${et} «Ver todo»`, vista, ruta)
    }
  }
  // (d) Un título y un apoyo larguísimos (el nombre de una tarea o de una persona) no estiran la tarjeta.
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 900 })
    const mide = await page.evaluate(() => {
      const t = document.querySelector('#contenido [data-tarjeta-principal]')
      const h = t.querySelector('h1')
      const antes = h.textContent
      h.textContent = 'Proyecto integrador de ciencias naturales y tecnología '.repeat(6)
      const alto = t.getBoundingClientRect().height
      const cabe = h.getBoundingClientRect().bottom <= t.getBoundingClientRect().bottom
      h.textContent = antes
      return cabe ? alto : -1
    })
    if (Math.abs(mide - alto(ancho)) > 0.05) falla(`${et} ${ancho} px: con un título muy largo la tarjeta mide ${mide} px`)
  }
  // Con la letra más grande de accesibilidad la tarjeta crece igual en todas las pantallas y tampoco corta el texto.
  if (tema === 'claro' && idioma === 'es')
    for (const letra of ['a11y-letra-grande', 'a11y-letra-muy-grande']) {
      await page.evaluate((c) => document.documentElement.classList.add(c), letra)
      const vistas = { 360: new Set(), 1280: new Set() }
      for (const [t, ruta] of rutas) {
        if (/contratar/.test(t)) continue
        await ir(page, ruta)
        for (const ancho of [360, 1280]) {
          await page.setViewportSize({ width: ancho, height: 900 })
          await cuadro(page)
          const m = await page.evaluate(medir)
          vistas[ancho].add(Math.round(m.alto * 10) / 10)
          for (const x of m.malos) falla(`${et} ${letra} ${ancho} px ${ruta}: ${x}`)
        }
      }
      for (const [ancho, v] of Object.entries(vistas)) if (v.size !== 1 || [...v][0] <= alto(+ancho)) falla(`${et} ${letra} ${ancho} px: la tarjeta mide ${[...v].join(', ')} px`)
      await page.evaluate((c) => document.documentElement.classList.remove(c), letra)
    }
  // (e) Destinos de los botones, una vez por perfil.
  if (!sencillo && idioma === 'es')
    for (const [ruta, boton, destino] of DESTINOS[role]) {
      await ir(page, ruta)
      await page.locator('[data-accesos]').getByText(boton, { exact: true }).click()
      if (destino) await page.waitForFunction((d) => location.hash === `#${d}`, destino, { timeout: 5000 }).catch(() => falla(`${et}: «${boton}» no abre ${destino}`))
      else await page.locator('dialog[open]').waitFor({ timeout: 5000 }).then(() => page.keyboard.press('Escape'), () => falla(`${et}: «${boton}» no abre su ventana`))
      await llego(page)
    }
  console.log(`· ${et}: ${rutas.size} pantallas`)
  await ctx.close()
}

const trabajos = ROLES.flatMap((r) => ['completa', 'sencilla'].flatMap((v) => lista('QA_TEMAS', 'claro,oscuro').flatMap((t) => lista('QA_IDIOMAS', 'es,en').filter((i) => COMPLETO || i === 'es' || t === 'claro').map((i) => () => perfil(r, t, v === 'sencilla', i)))))
const turno = async () => {
  for (let t = trabajos.shift(); t; t = trabajos.shift()) await t().catch((e) => falla(`el recorrido se detuvo: ${e.message.split('\n').slice(0, 3).join(' ')}`))
}
await Promise.all(Array.from({ length: Number(process.env.QA_TURNOS ?? 4) }, turno))
await browser.close()
writeFileSync(`${SALIDA}/medidas.json`, JSON.stringify(filas))
writeFileSync(`${SALIDA}/accesos.json`, JSON.stringify(vistos, null, 1))
if (process.env.TABLA) console.table([...alturas].sort((a, b) => parseInt(a[0]) - parseInt(b[0])).map(([k, a]) => ({ vista: k, pantallas: a.pantallas, alto: [...a.alto].join(', '), empieza: [...a.y].join(', ') })))
if (fallas.size) {
  console.error(`\n✗ ${fallas.size} fallas en ${medidas} medidas`)
  process.exit(1)
}
console.log(`\n✓ ${medidas} tarjetas principales medidas en ${ANCHOS.join(', ')} px: todas de 104 px en celular y 208 desde 640, y en el mismo lugar`)
