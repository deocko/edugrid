// Mensaje 18 (rediseño del acceso: estructura con tarjeta, claro/oscuro, marca por escuela, Sora + Inter, dos columnas
// en escritorio y contraste AA), de punta a punta en el navegador.
// Uso: npm run build:servidor && EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//      y luego  node scripts/e2e-mensaje-18.mjs   (QA_URL=<url> para otra dirección, QA_PROXY si hay proxy)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m18'
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => { throw new Error(m) }
const sufijo = Date.now().toString(36)
const MOVIL = { width: 390, height: 844 }
const ESCRITORIO = { width: 1280, height: 900 }
const COLOR = '#7a1f3d' // guinda de prueba
const ACENTO = '#e0a100'

const browser = await chromium.launch(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {})
const errors = []
const nuevaPagina = async (viewport, colorScheme = 'light') => {
  const ctx = await browser.newContext({ viewport, colorScheme, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json() }
}
const url = (escuela, ruta = escuela ? '/' : '/iniciar-sesion') => `${BASE}${escuela ? `?escuela=${encodeURIComponent(escuela)}` : ''}#${ruta}`

/** Contraste WCAG de cada texto visible y de los bordes de los campos del acceso. Devuelve los que fallan. */
const auditarContraste = (page) =>
  page.evaluate(() => {
    const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number)
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
      return (x + 0.05) / (y + 0.05)
    }
    const fondo = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor)
        if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c
      }
      return rgb(getComputedStyle(document.body).backgroundColor)
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('.sr-only')
    }
    const fallas = []
    for (const el of document.querySelectorAll('[data-acceso] *')) {
      if (!visible(el)) continue
      const s = getComputedStyle(el)
      const texto = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
      if (texto && !el.closest('[disabled]')) {
        const tam = parseFloat(s.fontSize)
        const grande = tam >= 24 || (tam >= 18.66 && Number(s.fontWeight) >= 700)
        const r = ratio(rgb(s.color), fondo(el))
        if (r < (grande ? 3 : 4.5)) fallas.push(`${texto.slice(0, 40)} ${r.toFixed(2)}`)
      }
      if (el.matches('input:not([type=checkbox]):not([type=radio])')) {
        const r = ratio(rgb(s.borderTopColor), fondo(el.parentElement))
        if (r < 3) fallas.push(`borde de campo ${r.toFixed(2)}`)
      }
      if (el.matches('svg') && el.closest('button, a, [data-acceso] .relative')) {
        const r = ratio(rgb(s.color), fondo(el))
        if (r < 3) fallas.push(`icono ${el.closest('button, a')?.textContent?.trim().slice(0, 20) ?? ''} ${r.toFixed(2)}`)
      }
    }
    return fallas
  })

// 0. Escuela de prueba con logo y color propios (lo mismo que guarda Configuración → Marca)
const reg = await api('cuenta/registro', {
  aceptaTerminos: true,
  escuela: { nombre: `Colegio Guinda ${sufijo}`, niveles: ['primaria'], correoContacto: `contacto.guinda.${sufijo}@example.com`, subdominio: `guinda-${sufijo}` },
  admin: { nombre: 'Dirección Guinda (prueba)', correo: `dir.guinda.${sufijo}@example.com`, contrasena: 'Guinda-2026-ok' },
})
if (reg.status >= 300) fail(`Registro: ${JSON.stringify(reg.body)}`)
const tmp = await nuevaPagina(MOVIL)
const logo = await tmp.evaluate(() => {
  const c = document.createElement('canvas')
  c.width = 240
  c.height = 80
  const x = c.getContext('2d')
  x.fillStyle = '#7a1f3d'
  x.fillRect(0, 0, 80, 80)
  x.fillStyle = '#e0a100'
  x.font = 'bold 34px sans-serif'
  x.fillText('CG', 12, 52)
  x.fillStyle = '#7a1f3d'
  x.fillText('Guinda', 92, 52)
  return c.toDataURL('image/png')
})
await tmp.context().close()
const meta = await api('datos', { op: 'meta', cambios: { branding: { logo, primary: COLOR, accent: ACENTO } } }, reg.body.token)
if (meta.status >= 300) fail(`No se guardó la marca: ${JSON.stringify(meta.body)}`)
const sub = reg.body.escuela.subdominio
const pub = await api(`cuenta/escuela?subdominio=${sub}`)
if (pub.body.branding?.primary !== COLOR || !pub.body.branding?.logo) fail(`La API no devolvió la marca: ${JSON.stringify(pub.body).slice(0, 200)}`)
step(`La API devuelve la marca de «${pub.body.nombre}» por su subdominio (logo y color ${COLOR})`)

// 1. Login genérico: estructura, tipografía y contraste en móvil y escritorio, claro y oscuro
for (const [ancho, viewport] of [['390', MOVIL], ['1280', ESCRITORIO]]) {
  for (const tema of ['light', 'dark']) {
    const p = await nuevaPagina(viewport, tema)
    await p.goto(url(null))
    await p.getByRole('heading', { name: 'Qué gusto verte de nuevo' }).waitFor()
    await p.getByRole('heading', { name: 'Inicia sesión' }).waitFor()
    await p.locator('[data-pestanas]').getByText('Entrar', { exact: true }).waitFor()
    await p.locator('[data-pestanas]').getByRole('link', { name: 'Registrar escuela' }).waitFor()
    await p.getByRole('button', { name: 'Olvidé mi contraseña' }).waitFor()
    await p.getByRole('link', { name: 'Ver demo' }).waitFor()
    if (await p.getByText(/Recordarme|Google|Apple/).count()) fail('No debe haber «Recordarme» ni login social')
    await p.evaluate(() => document.fonts.ready)
    const fuentes = await p.evaluate(() => ({
      h1: getComputedStyle(document.querySelector('h1')).fontFamily,
      cuerpo: getComputedStyle(document.querySelector('label')).fontFamily,
      sora: document.fonts.check('700 32px Sora'),
      inter: document.fonts.check('400 16px Inter'),
    }))
    if (!fuentes.h1.startsWith('Sora') || !fuentes.cuerpo.startsWith('Inter')) fail(`Tipografía: ${JSON.stringify(fuentes)}`)
    const caja = await p.evaluate(() => {
      const h = document.querySelector('[data-acceso] header').getBoundingClientRect()
      const t = document.querySelector('.acceso-tarjeta').getBoundingClientRect()
      const l = document.querySelector('[data-acceso] header a').getBoundingClientRect()
      return { headerBottom: h.bottom, headerRight: h.right, tarjetaTop: t.top, tarjetaLeft: t.left, tarjetaW: t.width, logoCentro: l.left + l.width / 2, ancho: innerWidth, desborde: document.documentElement.scrollWidth - innerWidth }
    })
    if (caja.desborde > 0) fail(`Desborde horizontal de ${caja.desborde}px`)
    if (viewport === MOVIL) {
      if (!(caja.tarjetaTop < caja.headerBottom)) fail('En móvil la tarjeta debe solaparse con el encabezado')
      if (Math.abs(caja.logoCentro - caja.ancho / 2) > 2) fail('En móvil el logo debe ir centrado')
    } else {
      if (!(caja.tarjetaLeft >= caja.headerRight)) fail('En escritorio debe haber dos columnas (marca a la izquierda, tarjeta a la derecha)')
      if (caja.tarjetaW > 512 + 1) fail(`La tarjeta mide ${caja.tarjetaW}px (máximo max-w-lg)`)
      await p.locator('[data-eslogan]').waitFor()
    }
    const fallas = await auditarContraste(p)
    if (fallas.length) fail(`Contraste (${ancho} px, ${tema}): ${fallas.join(' | ')}`)
    await p.screenshot({ path: `${SALIDA}/login-${ancho}-${tema === 'light' ? 'claro' : 'oscuro'}.png`, fullPage: true })
    step(`Login genérico ${ancho} px tema ${tema === 'light' ? 'claro' : 'oscuro'}: estructura, Sora/Inter (${fuentes.sora && fuentes.inter ? 'cargadas' : 'respaldo del sistema'}), sin desborde y contraste AA`)
    await p.context().close()
  }
}

// 2. Interruptor claro/oscuro: cambia, se guarda en edugrid.tema y persiste al recargar
const t = await nuevaPagina(MOVIL, 'light')
await t.goto(url(null))
await t.getByRole('heading', { name: 'Qué gusto verte de nuevo' }).waitFor()
if (await t.evaluate(() => document.documentElement.classList.contains('dark'))) fail('Por defecto debe seguir al sistema (claro)')
await t.locator('[data-tema-acceso]').getByRole('switch', { name: 'Modo oscuro' }).click()
if (!(await t.evaluate(() => document.documentElement.classList.contains('dark') && localStorage.getItem('edugrid.tema') === 'oscuro'))) fail('El interruptor no activó el modo oscuro')
await t.reload()
await t.getByRole('heading', { name: 'Qué gusto verte de nuevo' }).waitFor()
if (!(await t.evaluate(() => document.documentElement.classList.contains('dark')))) fail('El modo oscuro no persistió al recargar')
if ((await t.locator('[data-tema-acceso]').getByRole('switch', { name: 'Modo oscuro' }).getAttribute('aria-checked')) !== 'true') fail('El interruptor no refleja el modo oscuro')
await t.goto(url(null, '/demo'))
await t.locator('[data-tema-acceso]').getByRole('switch', { name: 'Modo oscuro' }).click()
if (await t.evaluate(() => document.documentElement.classList.contains('dark'))) fail('El interruptor de la demo no volvió a claro')
if ((await t.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily)).startsWith('Sora') === false) fail('La demo no usa Sora en el título')
await t.screenshot({ path: `${SALIDA}/demo-390-claro.png` })
step('El interruptor sol/luna cambia el tema, lo guarda en edugrid.tema y persiste al recargar (también en «Ver demo»)')

// 3. Login por subdominio con marca de escuela
for (const [ancho, viewport] of [['390', MOVIL], ['1280', ESCRITORIO]]) {
  for (const tema of ['light', 'dark']) {
    const p = await nuevaPagina(viewport, tema)
    await p.goto(url(sub))
    await p.getByRole('heading', { name: `Entrar a ${pub.body.nombre}` }).waitFor()
    await p.getByText(`${sub}.edugrid.mx`, { exact: true }).waitFor()
    const img = p.locator('[data-acceso] header img')
    if ((await img.getAttribute('src')) !== logo) fail('No se ve el logo de la escuela')
    if ((await img.evaluate((e) => getComputedStyle(e.parentElement).backgroundColor)) !== 'rgb(255, 255, 255)') fail('El logo de escuela debe ir en placa blanca')
    const marca = await p.evaluate(() => ({
      header: getComputedStyle(document.querySelector('[data-acceso] header')).backgroundColor,
      boton: getComputedStyle(document.querySelector('button[type=submit]')).backgroundColor,
    }))
    if (marca.boton !== 'rgb(122, 31, 61)') fail(`El botón no usa el color de la escuela: ${marca.boton}`)
    if (marca.header === 'rgb(16, 29, 50)') fail('El encabezado no usa el color de la escuela')
    await p.locator('[data-by-edugrid]').waitFor()
    const fallas = await auditarContraste(p)
    if (fallas.length) fail(`Contraste con marca (${ancho} px, ${tema}): ${fallas.join(' | ')}`)
    await p.screenshot({ path: `${SALIDA}/escuela-${ancho}-${tema === 'light' ? 'claro' : 'oscuro'}.png`, fullPage: true })
    step(`Login por subdominio ${ancho} px tema ${tema === 'light' ? 'claro' : 'oscuro'}: logo en placa blanca, color de la escuela (encabezado ${marca.header}), «by EDUGRID» y contraste AA`)
    await p.context().close()
  }
}

// 4. Flujos: entrar por subdominio, recuperar contraseña, elegir escuela, escuela inexistente, registrar, Ver demo
const f = await nuevaPagina(MOVIL)
await f.goto(url(sub))
await f.getByLabel('Correo electrónico').fill(`dir.guinda.${sufijo}@example.com`)
await f.getByLabel('Contraseña').fill('Guinda-2026-ok')
await f.getByRole('button', { name: 'Mostrar' }).click()
if ((await f.getByLabel('Contraseña').getAttribute('type')) !== 'text') fail('El ojo no muestra la contraseña')
await f.getByRole('button', { name: 'Entrar', exact: true }).click()
await f.waitForURL(/#\/admin$/)
step('El administrador entra por su subdominio con el nuevo formulario (ojo para mostrar la contraseña)')

const g = await nuevaPagina(MOVIL)
await g.goto(url(null))
await g.getByRole('button', { name: 'Olvidé mi contraseña' }).click()
await g.getByRole('heading', { name: 'Recuperar contraseña' }).waitFor()
await g.getByLabel('Correo electrónico').fill(`dir.guinda.${sufijo}@example.com`)
await g.getByRole('button', { name: 'Enviar liga' }).click()
await g.getByRole('status').waitFor()
await g.screenshot({ path: `${SALIDA}/recuperar-390.png`, fullPage: true })
step('Recuperar contraseña funciona dentro del nuevo marco')

// Mismo correo en dos escuelas → elegir escuela
const correoDoble = `doble.${sufijo}@example.com`
for (const n of ['Uno', 'Dos']) {
  const r = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Instituto ${n} ${sufijo}`, niveles: ['primaria'], correoContacto: `c.${n}.${sufijo}@example.com` }, admin: { nombre: `Dirección ${n} (prueba)`, correo: correoDoble, contrasena: 'Doble-2026-ok' } })
  if (r.status >= 300) fail(`Registro ${n}: ${JSON.stringify(r.body)}`)
}
await g.goto(url(null))
await g.reload()
await g.getByLabel('Correo electrónico').fill(correoDoble)
await g.getByLabel('Contraseña').fill('Doble-2026-ok')
await g.getByRole('button', { name: 'Entrar', exact: true }).click()
await g.getByRole('heading', { name: '¿A qué escuela quieres entrar?' }).waitFor()
await g.screenshot({ path: `${SALIDA}/elegir-escuela-390.png`, fullPage: true })
await g.getByRole('button', { name: `Instituto Dos ${sufijo}` }).click()
await g.waitForURL(/#\/admin$/)
step('Elegir escuela (un correo en dos escuelas) funciona dentro del nuevo marco')

const n = await nuevaPagina(MOVIL, 'dark')
await n.goto(url('escuela-que-no-existe'))
await n.getByText('Esta escuela no existe. Revisa la dirección o entra por edugrid.mx.').waitFor()
const fallasNo = await auditarContraste(n)
if (fallasNo.length) fail(`Contraste «no existe»: ${fallasNo.join(' | ')}`)
await n.screenshot({ path: `${SALIDA}/no-existe-390-oscuro.png`, fullPage: true })
step('«Esta escuela no existe» se ve en el nuevo marco (oscuro, contraste AA)')

await n.goto(url(null))
await n.locator('[data-pestanas]').getByRole('link', { name: 'Registrar escuela' }).click()
await n.getByText('Paso 1 de 4 · Escuela').waitFor()
await n.screenshot({ path: `${SALIDA}/registro-390-oscuro.png`, fullPage: true })
await n.goto(url(null))
await n.getByRole('link', { name: 'Ver demo' }).click()
await n.getByRole('button', { name: /Ingresar como administrador/ }).first().click()
await n.waitForURL(/#\/admin$/)
step('La pestaña «Registrar escuela» abre el asistente y «Ver demo» entra a la demo')

const salud = await (await fetch(new URL('api/salud', BASE))).json()
if (!salud.ok) fail('/api/salud no responde bien')
console.log(`  /api/salud: ok, migración ${salud.migracion}/${salud.migracionEsperada}`)

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log('\nMensaje 18: todo correcto.')
