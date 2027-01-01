// Mensaje 122 — la tarjeta al frente conserva arriba el ícono en su pastilla y el título de su pestaña, y lleva el ícono
// grande abajo a la derecha. En la demo, con los cuatro perfiles, claro y oscuro, vista completa y modo sencillo, comprueba:
//   (a) encimadas: cada tarjeta, al frente, tiene su pastilla y su título en la misma posición (desde su esquina), tamaño,
//       letra y color que en su pestaña, y el movimiento arranca justo donde estaba la pestaña;
//   (b) deslizables y mixta: lo mismo entre asomada y al frente;
//   (c) el ícono grande queda abajo a la derecha, mide más que antes, no lo lee el lector de pantalla y no tapa texto,
//       botones ni el chat asomado en la orilla; (d) contraste 4.5:1 de título, textos e íconos.
// Uso: npm run build && npx vite preview --port 4186 &   QA_URL=http://localhost:4186/edugrid/ npm run prueba:cabeza
//   (QA_ROL acota; QA_CANAL=chrome usa el Chrome instalado; QA_TURNOS, cuántos recorridos a la vez)
import { createRequire } from 'node:module'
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
const ENTRAR = { admin: 'administración', docente: 'docente', familia: 'familia', alumno: 'estudiante' }
const RUTAS = {
  admin: ['/admin', '/admin/ajustes', '/avisos', '/admin/aulas', '/admin/escuela', '/admin/calendario'],
  docente: ['/docente', '/mas', '/avisos', '/modulo/campus'],
  familia: ['/familia', '/mas', '/avisos', '/familia/pagos', '/familia/calendario', '/modulo/campus'],
  alumno: ['/alumno', '/mas', '/avisos', '/modulo/campus'],
}
const ANCHOS = [390, 768, 1280]
const fallas = new Set()
const falla = (m) => {
  if (!fallas.has(m)) console.error(`✗ ${m}`)
  fallas.add(m)
}
let revisadas = 0
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})

async function ir(page, ruta) {
  await page.evaluate((r) => {
    if (location.hash.slice(1) !== r) document.querySelector('#contenido').dataset.anterior = ''
    location.hash = r
  }, ruta)
  await page.waitForFunction((r) => location.hash === `#${r}` && !!document.querySelector('#contenido:not([data-anterior]) h1') && !document.querySelector('#contenido [role=status] .eg-spin'), ruta)
  await quieta(page)
}
const quieta = (page) =>
  page.evaluate(async () => {
    const como = () => [...document.querySelectorAll('#contenido [data-pieza-pila]')].map((e) => `${e.dataset.piezaPila}${e.hasAttribute('data-frente')}${Math.round(e.getBoundingClientRect().left)}`).join() + innerWidth
    for (let n = 0, antes = como(); n < 5; ) {
      await new Promise(requestAnimationFrame)
      const ahora = como()
      n = ahora === antes ? n + 1 : 0
      antes = ahora
    }
  })
async function vista(page, vistaTarjetas) {
  await page.evaluate((v) => {
    const k = 'edugrid.demo.db.v1'
    const db = JSON.parse(localStorage.getItem(k))
    db.meta.appearance = { ...db.meta.appearance, vistaTarjetas: v }
    localStorage.setItem(k, JSON.stringify(db))
  }, vistaTarjetas)
  await page.reload()
  await page.waitForSelector('#contenido h1')
}

/** Corre en el navegador: trae al frente cada tarjeta y compara su cabeza con lo que se veía de ella asomada. */
const comparar = async () => {
  const malos = []
  let n = 0
  const cuadros = async (k) => {
    for (let i = 0; i < k; i++) await new Promise(requestAnimationFrame)
  }
  const foto = (li) => {
    const pestana = li.querySelector(':scope > [data-pestana]')
    const zona = pestana ?? li.querySelector('.pila-cuerpo [data-cabeza]')
    const [caja, titulo] = [zona?.querySelector('.caja-icono'), zona?.querySelector('.pestana-titulo, .cabeza-titulo')]
    if (!caja || !titulo) return null
    const o = li.getBoundingClientRect()
    const r = (e) => {
      const b = e.getBoundingClientRect()
      return [b.left - o.left, b.top - o.top, b.width, b.height].map((x) => Math.round(x * 2) / 2)
    }
    // El renglón del texto y no su caja: así se nota también si cambia de renglones.
    const lineas = [...titulo.querySelectorAll('*'), titulo].filter((e) => !e.closest('.sr-only')).flatMap((e) => [...e.childNodes]).filter((x) => x.nodeType === 3).flatMap((x) => {
      const rango = document.createRange()
      rango.selectNodeContents(x)
      return [...rango.getClientRects()]
    }).filter((b) => b.width > 2).map((b) => [b.left - o.left, b.top - o.top, b.width].map((x) => Math.round(x)))
    const s = getComputedStyle(titulo)
    const i = getComputedStyle(caja)
    return {
      pastilla: r(caja).join(),
      dibujo: caja.innerHTML.replace(/\s(id|class)="[^"]*"/g, '').length,
      fondoPastilla: i.backgroundColor,
      renglones: [...new Set(lineas.map(String))].slice(0, 3).join(' / '),
      letra: [s.fontSize, s.fontWeight, s.fontFamily, s.lineHeight, s.letterSpacing].join(),
      color: s.color,
      texto: titulo.innerText.replace(/\s+/g, ' ').trim(),
      arriba: o.top,
    }
  }
  const chat = document.querySelector('[data-boton-chat]')?.getBoundingClientRect()
  const esquina = (li, et) => {
    const g = li.querySelectorAll('.pila-cuerpo .esquina')
    if (g.length !== 1) return malos.push(`${et}: lleva ${g.length} íconos grandes`)
    const [e] = g
    const t = li.querySelector('.pila-cuerpo').firstElementChild.getBoundingClientRect()
    // Sin su giro decorativo: la caja que rodea a un cuadro girado es más grande que el dibujo.
    e.style.setProperty('rotate', 'none', 'important')
    const r = e.getBoundingClientRect()
    e.style.removeProperty('rotate')
    if (!e.closest('[aria-hidden="true"]')) malos.push(`${et}: el lector de pantalla lee el ícono grande`)
    if (r.width < 128) malos.push(`${et}: el ícono grande mide ${r.width} px`)
    if (t.right - r.right > 32 || r.bottom < t.bottom) malos.push(`${et}: el ícono grande no está abajo a la derecha`)
    if (chat && t.right > innerWidth - 40 && r.right > chat.left + 2) malos.push(`${et}: el chat de la orilla tapa el ícono grande (${r.right} y ${chat.left})`)
    // Nada que se lea o se toque comparte su lugar.
    const otros = [...li.querySelectorAll('.pila-cuerpo :is(a, button, h2, p, li, dd, dt, .panel, .caja-icono, [role=progressbar])')].filter((x) => !x.contains(e) && x.getClientRects().length).map((x) => [x, x.getBoundingClientRect()])
    const w = document.createTreeWalker(li.querySelector('.pila-cuerpo'), NodeFilter.SHOW_TEXT)
    while (w.nextNode()) {
      const p = w.currentNode.parentElement
      if (!w.currentNode.data.trim() || p.closest('.sr-only, [hidden], dialog') || getComputedStyle(p).visibility === 'hidden') continue
      const rango = document.createRange()
      rango.selectNodeContents(w.currentNode)
      for (const b of rango.getClientRects()) if (b.width) otros.push([p, b])
    }
    for (const [x, b] of otros) if (Math.min(b.right, r.right) - Math.max(b.left, r.left) > 1 && Math.min(b.bottom, r.bottom, t.bottom) - Math.max(b.top, r.top) > 1) malos.push(`${et}: el ícono grande tapa «${x.textContent.trim().slice(0, 30)}»`)
  }
  const igual = (a, b, et) => {
    if (!a || !b) return malos.push(`${et}: no lleva arriba su ícono y su título`)
    for (const k of ['pastilla', 'dibujo', 'fondoPastilla', 'renglones', 'letra', 'color']) if (a[k] !== b[k]) malos.push(`${et}: ${k} pasa de ${a[k]} a ${b[k]}`)
    if (!b.texto.endsWith(a.texto)) malos.push(`${et}: el título pasa de «${a.texto}» a «${b.texto}»`)
  }
  const grupos = [...document.querySelectorAll('#contenido :is([data-pila], .tira)')].filter((u) => u.getClientRects().length)
  for (const ul of grupos) {
    const tira = ul.matches('.tira')
    // La que está al frente se revisa al último: para entonces ya se vio asomada.
    const orden = [...ul.children].sort((a, b) => a.hasAttribute('data-frente') - b.hasAttribute('data-frente'))
    for (const li of orden) {
      const et = `«${li.dataset.piezaPila.slice(0, 40)}»`
      const antes = foto(li)
      if (!li.hasAttribute('data-frente')) li.querySelector(tira ? '.pila-cuerpo' : '[data-pestana]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      for (let i = 0; i < 60 && !li.hasAttribute('data-frente'); i++) await cuadros(1)
      if (!li.hasAttribute('data-frente')) {
        malos.push(`${et}: no pasa al frente`)
        continue
      }
      await cuadros(2)
      igual(antes, foto(li), et)
      esquina(li, et)
      n++
    }
  }
  return { malos: [...new Set(malos)], n, tiras: grupos.filter((u) => u.matches('.tira')).length, pilas: grupos.filter((u) => u.matches('[data-pila]')).length }
}

/** Con movimiento, la tarjeta sale de donde estaba su pestaña, también con el cursor encima (la levanta 4 px): sin brincos en el primer cuadro. */
async function movimiento(page, et) {
  const ids = await page.locator('#contenido [data-pila] > [data-detras]').evaluateAll((l) => l.map((e) => e.dataset.piezaPila))
  for (const id of ids) {
    const li = page.locator(`#contenido [data-pieza-pila="${id}"]`)
    if (!(await li.evaluate((e) => e.hasAttribute('data-detras')))) continue
    await li.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await li.hover({ position: { x: 110, y: 24 } })
    const m = await li.evaluate(async (li) => {
      const lugar = () => (li.querySelector(':scope > [data-pestana]') ?? li).querySelector('.caja-icono').getBoundingClientRect().top
      const pestana = li.querySelector('[data-pestana]')
      await Promise.all(pestana.getAnimations().map((a) => a.finished.catch(() => undefined)))
      const levantada = getComputedStyle(pestana).translate !== 'none'
      const antes = lugar()
      pestana.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      for (let i = 0; i < 200 && !li.hasAttribute('data-frente'); i++) await Promise.resolve()
      const a = li.getAnimations()[0]
      if (!a) return { levantada, sinMovimiento: true }
      a.pause()
      a.currentTime = 0
      const brinco = Math.abs(lugar() - antes)
      a.finish()
      return { levantada, brinco }
    })
    if (!m.levantada) falla(`${et}: «${id}» no responde al cursor`)
    if (m.sinMovimiento) falla(`${et}: «${id}» pasa al frente sin movimiento`)
    else if (m.brinco > 1) falla(`${et}: «${id}» arranca a ${m.brinco.toFixed(1)} px de su pestaña`)
    await page.waitForTimeout(60)
  }
}

async function perfil(rol, tema, sencillo) {
  const et0 = `${rol} ${tema} ${sencillo ? 'sencillo' : 'completa'}`
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (e) => falla(`${et0}: ${e.message}`))
  await page.goto(`${BASE}#/demo`)
  await page.getByRole('button', { name: `Ingresar como ${ENTRAR[rol]}.` }).click()
  await page.waitForSelector('#contenido h1')
  if (sencillo) {
    await ir(page, RUTAS[rol][1])
    await page.click('#contenido [data-interruptor-sencillo] [role=switch]')
    await page.waitForFunction(() => document.documentElement.classList.contains('modo-sencillo'))
  }
  for (const v of ['encimadas', 'deslizables', 'mixta']) {
    await vista(page, v)
    const vistas = { tiras: 0, pilas: 0 }
    for (const ruta of RUTAS[rol]) {
      // Mixta usa las mismas dos piezas: basta ver que cada pantalla lleve la suya, en celular.
      for (const ancho of v === 'mixta' ? [390] : ANCHOS) {
        const et = `${et0} ${v} ${ancho} px ${ruta}`
        await page.setViewportSize({ width: ancho, height: 844 })
        await ir(page, ruta)
        const r = await page.evaluate(comparar)
        revisadas += r.n
        vistas.tiras += r.tiras
        vistas.pilas += r.pilas
        for (const m of r.malos) falla(`${et}: ${m}`)
        if (ancho === 390) for (const x of await medir(page)) if (x.tipo === 'texto') falla(`${et}: «${x.texto}» da ${x.contraste}:1 (${x.fg} sobre ${x.bg})`)
      }
    }
    if (v !== 'deslizables' && !vistas.pilas) falla(`${et0} ${v}: ninguna pantalla tiene pilas`)
    if (v === 'deslizables' && !vistas.tiras) falla(`${et0} ${v}: ninguna pantalla tiene carruseles`)
  }
  await vista(page, 'encimadas')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await ir(page, RUTAS[rol][0])
  await movimiento(page, et0)
  await ctx.close()
  console.log(`· ${et0}`)
}

const roles = (process.env.QA_ROL ?? Object.keys(ENTRAR).join()).split(',')
const trabajos = roles.flatMap((r) => ['claro', 'oscuro'].flatMap((t) => [false, true].map((s) => [`${r} ${t} ${s ? 'sencillo' : 'completa'}`, () => perfil(r, t, s)])))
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
console.log(`✓ Mensaje 122: ${revisadas} tarjetas al frente conservan el ícono y el título de su pestaña, con el ícono grande abajo a la derecha, en los cuatro perfiles, claro y oscuro, completa y sencilla`)
