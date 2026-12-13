// Mensaje 61 — cotizador público y solicitud de prueba, de punta a punta con el servidor propio (API + PGlite).
// Uso:
//   npm run build:servidor
//   (servidor nuevo: la cuenta de la plataforma se registra una vez)
//   PORT=3061 EDUGRID_SIMULAR_PRUEBA=si EDUGRID_ADMINS_PLATAFORMA=plataforma.m61@example.com npm run servidor &
//   QA_URL=http://localhost:3061/ node scripts/e2e-mensaje-61.mjs
// Revisa: (a) cifras en pantalla para 50, 100, 250, 500 y 1,000 alumnos en los tres escenarios; (b) solicitud enviada
// (consentimiento obligatorio) y guardada; (c) /plataforma muestra la solicitud solo a la administración de la plataforma
// y una escuela cualquiera recibe 403; (d) contraste AA (4.5:1 texto, 3:1 grande e íconos) en claro y oscuro a 390 y
// 1280 px, sin desbordes horizontales a 390 px; (e) capturas en qa-output/mensaje-61. Datos de prueba.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3061/'
const OUT = process.env.QA_OUT ?? 'qa-output/mensaje-61'
const ADMIN = process.env.QA_ADMIN ?? 'plataforma.m61@example.com'
mkdirSync(OUT, { recursive: true })
const API = `${BASE.replace(/\/+$/, '')}/api/cuenta`
const pedir = async (accion, cuerpo, token) => {
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const r = await fetch(`${API}/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) })
  return { status: r.status, body: await r.json() }
}
const registrar = async (correo) => {
  const r = await pedir('registro', { escuela: { nombre: `Escuela ${correo}`, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: 'Dirección Prueba', correo, contrasena: 'Prueba-2026' }, aceptaTerminos: true })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}
let pasos = 0
const ok = (m) => console.log(`✓ M61 e2e ${++pasos}. ${m}`)
const fallos = []
const browser = await chromium.launch()

const medir = (page) =>
  page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) {
        // oklch(), color-mix(), color(srgb …): se pinta un píxel en un canvas y se lee.
        const cv = document.createElement('canvas')
        cv.width = cv.height = 1
        const g = cv.getContext('2d', { willReadFrequently: true })
        g.clearRect(0, 0, 1, 1)
        g.fillStyle = c
        g.fillRect(0, 0, 1, 1)
        const d = g.getImageData(0, 0, 1, 1).data
        return [d[0], d[1], d[2], d[3] / 255]
      }
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p[3] ?? 1]
    }
    const sobre = (top, bot) => {
      const a = top[3]
      return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]
    }
    const lum = ([r, g, b]) => {
      const f = (v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const contraste = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
      return (x + 0.05) / (y + 0.05)
    }
    /** Colores de un degradado (linear-gradient(…)): cada parada es un fondo posible. */
    const paradas = (img) => {
      const out = []
      const re = /(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi
      for (const m of img.matchAll(re)) out.push(parse(m[1]))
      return out
    }
    /**
     * Fondos efectivos: se acumulan los fondos semitransparentes hasta uno opaco. Si hay un degradado,
     * se devuelve un fondo por parada (el texto debe leerse sobre todas). null si hay una imagen detrás.
     */
    const fondos = (el) => {
      const capas = []
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e)
        const img = cs.backgroundImage
        if (img && img !== 'none') {
          if (!img.includes('gradient')) return null
          const ps = paradas(img).filter((c) => c[3] > 0)
          if (ps.length) {
            capas.push(ps)
            if (ps.every((c) => c[3] >= 1)) break
            continue
          }
        }
        const c = parse(cs.backgroundColor)
        if (c[3] > 0) {
          capas.push([c])
          if (c[3] >= 1) break
        }
      }
      let r = [[255, 255, 255, 1]]
      for (let i = capas.length - 1; i >= 0; i--) r = capas[i].flatMap((top) => r.map((bot) => sobre(top, bot)))
      return r
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return false
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
      if (el.closest('[aria-hidden="true"]') && el.tagName !== 'svg' && !el.closest('svg')) return false
      if (el.closest('.sr-only')) return false
      return true
    }
    const malos = []
    const vistos = new Set()
    const revisar = (el, tipo, color) => {
      if (vistos.has(el) || !visible(el)) return
      vistos.add(el)
      const bgs = fondos(el)
      if (!bgs) return
      const cs = getComputedStyle(el)
      const px = parseFloat(cs.fontSize)
      const negrita = Number(cs.fontWeight) >= 700
      const grande = px >= 24 || (negrita && px >= 18.66)
      // El acento de los héroes públicos pide 7:1 (AAA): naranja sobre violeta pasa AA por poco y no se lee.
      const min = el.closest('.text-acento-publico') ? 7 : tipo === 'icono' || grande ? 3 : 4.5
      let c = Infinity
      let fg
      let bg
      for (const b of bgs) {
        const f = sobre(parse(color), b)
        const x = contraste(f, b)
        if (x < c) [c, fg, bg] = [x, f, b]
      }
      if (c + 0.005 < min)
        malos.push({ tipo, texto: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 60), contraste: Math.round(c * 100) / 100, min, fg: `rgb(${fg.slice(0, 3).map(Math.round)})`, bg: `rgb(${bg.slice(0, 3).map(Math.round)})` })
    }
    // Textos (nodos de texto directos), excluyendo controles deshabilitados (WCAG los exime).
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim()) continue
      const el = n.parentElement
      if (!el || el.closest('svg, script, style, [disabled], [aria-disabled="true"], option')) continue
      revisar(el, 'texto', getComputedStyle(el).color)
    }
    // Íconos sueltos (svg con trazo currentColor) fuera de logos e imágenes.
    for (const svg of document.querySelectorAll('svg')) {
      if (svg.closest('[data-logo], [disabled], img') || svg.querySelector('image')) continue
      const cs = getComputedStyle(svg)
      const stroke = cs.stroke && cs.stroke !== 'none' ? cs.stroke : null
      if (!stroke || !(svg.getAttribute('stroke') === 'currentColor' || svg.getAttribute('fill') === 'none')) continue
      revisar(svg, 'icono', stroke.startsWith('url') ? cs.color : stroke)
    }
    return malos
  })

const desborde = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const auditar = async (page, nombre) => {
  for (const m of await medir(page)) fallos.push({ pantalla: nombre, ...m })
  const d = await desborde(page)
  if (d > 0 && page.viewportSize().width === 390) fallos.push({ pantalla: nombre, tipo: 'desborde', texto: `${d}px de más a lo ancho` })
}
const dinero = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n)
const ESPERADO = {
  50: { base: [995, 9950, 19.9], ambos: [1170, 12050, 23.4], campus: [175, 2100, 3.5] },
  100: { base: [1695, 16950, 16.95], ambos: [2045, 21150, 20.45], campus: [350, 4200, 3.5] },
  250: { base: [3395, 33950, 13.58], ambos: [4270, 44450, 17.08], campus: [875, 10500, 3.5] },
  500: { base: [5295, 52950, 10.59], ambos: [7045, 73950, 14.09], campus: [1750, 21000, 3.5] },
  1000: { base: [7645, 76450, 7.65], ambos: [11145, 118450, 11.15], campus: [3500, 42000, 3.5] },
}

// (a) Cifras en pantalla.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  await page.goto(`${BASE}#/`)
  await page.locator('[data-enlace-cotizador]').click()
  await page.waitForSelector('[data-cotizador]')
  for (const [n, porEscenario] of Object.entries(ESPERADO)) {
    await page.locator('[data-cotizador-alumnos]').fill(String(n))
    for (const [e, [m, a, p]] of Object.entries(porEscenario)) {
      await page.locator(`[data-cotizador-escenario="${e}"]`).click()
      const q = page.locator('[data-cotizacion]')
      await assert.doesNotReject(q.and(page.locator(`[data-alumnos="${n}"][data-escenario="${e}"]`)).waitFor())
      assert.equal(await page.locator('[data-cifra="mensual"] [data-valor]').innerText(), dinero(m), `${n} ${e} mensual`)
      assert.equal(await page.locator('[data-cifra="anual"] [data-valor]').innerText(), dinero(a), `${n} ${e} anual`)
      assert.equal(await page.locator('[data-cifra="por-alumno"] [data-valor]').innerText(), dinero(p), `${n} ${e} por alumno`)
      if (e === 'campus') assert.equal(await page.locator('[data-fundador-no-aplica]').count(), 1)
      else assert.equal(await page.locator('[data-fundador-mensual]').getAttribute('data-fundador-mensual'), String((e === 'base' ? m / 2 : (m - Number(n) * 3.5) / 2 + Number(n) * 3.5)))
      assert.match(await page.locator('[data-fundador-etiqueta]').innerText(), /promoción de lanzamiento/i)
    }
  }
  await page.locator('[data-cotizador-alumnos]').fill('0')
  assert.equal(await page.locator('[data-cotizacion]').count(), 0)
  assert.match(await page.getByRole('alert').first().innerText(), /1 a 100,000/)
  assert.deepEqual(errores, [])
  await ctx.close()
  ok('cifras en pantalla de 50, 100, 250, 500 y 1,000 alumnos en los tres escenarios; Fundador etiquetado; 0 alumnos muestra el error')
}

// (b) Solicitud desde la página.
let token = ''
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(`${BASE}#/cotizador`)
  await page.locator('[data-cotizador-alumnos]').fill('250')
  await page.locator('[data-cotizador-escenario="ambos"]').click()
  await page.locator('[data-solicitar-prueba]').click()
  await page.waitForSelector('[data-solicitud]')
  assert.equal(await page.getByLabel('Número de alumnos', { exact: true }).last().inputValue(), '250')
  await page.getByLabel('Nombre de la escuela').fill('Colegio Prueba e2e 61')
  await page.getByLabel('Nivel educativo').selectOption('secundaria')
  await page.getByLabel('Tu nombre').fill('Ana Prueba')
  await page.getByLabel('Correo electrónico').fill('ana.e2e61@example.com')
  await page.getByLabel('Teléfono').fill('55 1111 2222')
  await page.getByLabel('Mensaje (opcional)').fill('Nos interesa el campus.')
  assert.equal(await page.locator('[data-solicitud-privacidad] a[href*="aviso-privacidad"]').count(), 1)
  await page.locator('[data-solicitud-enviar]').click()
  assert.match(await page.locator('#solicitud-error').innerText(), /aviso de privacidad/)
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'solicitud-consentimiento')
  await page.locator('[data-solicitud-consentimiento]').check()
  await page.locator('[data-solicitud-enviar]').click()
  await page.waitForSelector('[data-solicitud-lista]')
  await ctx.close()
  ok('solicitud enviada desde el cotizador: alumnos precargados, consentimiento obligatorio, aviso de privacidad enlazado y confirmación')

  // (c) Solo la administración de la plataforma la ve.
  const escuela = await registrar(`direccion.e2e61.${Date.now()}@example.com`)
  const ajena = await pedir('plataforma-solicitudes', undefined, escuela.token)
  assert.equal(ajena.status, 403)
  assert.equal((await pedir('plataforma-solicitudes')).status, 401)
  const adm = await registrar(ADMIN).catch(async () => {
    const r = await pedir('iniciar', { correo: ADMIN, contrasena: 'Prueba-2026' })
    return r.body.sesion
  })
  token = adm.token
  const lista = await pedir('plataforma-solicitudes', undefined, token)
  assert.equal(lista.status, 200)
  const s = lista.body.solicitudes.find((x) => x.correo === 'ana.e2e61@example.com')
  assert.ok(s, 'la solicitud quedó guardada')
  assert.equal(s.estado, 'nueva')
  assert.equal(s.escenario, 'ambos')
  assert.equal(s.nivel, 'secundaria')
  assert.ok(Date.now() - new Date(s.creada).getTime() < 10 * 60_000)
  ok('la solicitud quedó en la base con fecha y estado «nueva»; sin sesión 401 y una escuela cualquiera 403')
}

// (d, e) Contraste, desbordes y capturas, claro y oscuro.
for (const tema of ['claro', 'oscuro']) {
  for (const ancho of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho === 390 ? 844 : 900 }, colorScheme: tema === 'oscuro' ? 'dark' : 'light', deviceScaleFactor: ancho === 390 ? 2 : 1 })
    await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
    const page = await ctx.newPage()
    await page.goto(`${BASE}#/`)
    await page.locator('[data-inicio-cotizador]').scrollIntoViewIfNeeded()
    await auditar(page, `inicio ${tema} ${ancho}`)
    if (ancho === 390) await page.locator('[data-inicio-cotizador]').screenshot({ path: `${OUT}/00-inicio-enlace-${tema}-390.png` })
    await page.goto(`${BASE}#/cotizador`)
    await page.locator('[data-cotizador-alumnos]').fill('250')
    await page.locator('[data-cotizador-escenario="ambos"]').click()
    await page.waitForTimeout(100)
    await auditar(page, `cotizador ${tema} ${ancho}`)
    if (ancho === 390) await page.screenshot({ path: `${OUT}/01-cotizador-${tema}-390.png`, fullPage: true })
    await page.locator('[data-cotizador-escenario="campus"]').click()
    await auditar(page, `cotizador campus ${tema} ${ancho}`)
    await page.locator('[data-solicitar-prueba]').click()
    await page.locator('[data-solicitud-enviar]').click()
    await page.waitForTimeout(100)
    await auditar(page, `solicitud ${tema} ${ancho}`)
    if (ancho === 390) await page.locator('[data-solicitud]').screenshot({ path: `${OUT}/02-solicitud-${tema}-390.png` })
    // Panel de la plataforma con la sesión de la administración.
    await page.goto(`${BASE}#/iniciar-sesion`)
    await page.getByLabel('Correo electrónico').fill(ADMIN)
    await page.getByLabel('Contraseña').fill('Prueba-2026')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.waitForURL(/#\/admin$/)
    await page.goto(`${BASE}#/plataforma`)
    await page.waitForSelector('[data-solicitudes-lista]')
    await auditar(page, `plataforma ${tema} ${ancho}`)
    if (ancho === 390) await page.locator('[data-plataforma-solicitudes]').screenshot({ path: `${OUT}/03-plataforma-solicitudes-${tema}-390.png` })
    await ctx.close()
  }
}
await browser.close()
if (fallos.length) {
  console.log(JSON.stringify(fallos, null, 1))
  throw new Error(`${fallos.length} problemas de contraste o desborde`)
}
ok('contraste AA en claro y oscuro a 390 y 1280 px (inicio, cotizador, solicitud y plataforma), sin desbordes a 390 px; capturas en ' + OUT)
