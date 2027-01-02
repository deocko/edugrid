// Mensaje 61 — cotizador público y solicitud de prueba, en el navegador. Corre dentro de `npm run prueba:chat`, o solo:
//   npm run build && npx vite preview --port 4186 &   y   QA_URL=http://localhost:4186/edugrid/ npm run prueba:cotizador
// (a) Desde el inicio y desde /precios se llega al cotizador, y sus cifras en pantalla para 50, 100, 250, 500 y 1,000
//     alumnos en los tres escenarios son las escritas a mano desde la escalera; (d) contraste de 4.5:1 en claro y oscuro,
//     a 390 y 1280 px, sin desbordes ni cifras partidas.
// Con QA_SERVIDOR=1 (después de `npm run build:servidor` y de compilar node_modules/.tmp/servidor.mjs) levanta su propio
// servidor con base en memoria y prueba además lo que se guarda: (b) solicitud enviada con consentimiento obligatorio;
// (c) /plataforma pide la doble verificación y en «Contactos» muestra la solicitud junto a los contactos del chat.
// QA_CANAL=chrome usa el Chrome instalado; QA_FOTOS=1 guarda capturas en qa-output/m61. Datos de prueba.
import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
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
const CON_SERVIDOR = process.env.QA_SERVIDOR === '1'
const PUERTO = process.env.QA_PUERTO_M61 ?? '3061'
const BASE = CON_SERVIDOR ? `http://localhost:${PUERTO}/` : (process.env.QA_URL ?? 'http://localhost:4186/')
const FOTOS = process.env.QA_FOTOS === '1'
const OUT = process.env.QA_SALIDA_M61 ?? 'qa-output/m61'
const ADMIN = 'plataforma.m61@example.com'
const CONTRASENA = 'Prueba-2026-ok'
if (FOTOS) mkdirSync(OUT, { recursive: true })

let servidor = null
if (CON_SERVIDOR) {
  servidor = spawn(process.execPath, ['node_modules/.tmp/servidor.mjs'], { env: { ...process.env, PORT: PUERTO, EDUGRID_SIMULAR_PRUEBA: 'si', EDUGRID_ADMINS_PLATAFORMA: ADMIN, EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-m61-inventada-0123456789' }, stdio: 'ignore' })
  process.on('exit', () => servidor.kill())
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}api/salud`).then((r) => r.ok, () => false)) break
    if (servidor.exitCode !== null || i > 60) throw new Error('el servidor de prueba no arrancó')
    await new Promise((r) => setTimeout(r, 500))
  }
}
const pedir = async (accion, cuerpo) => {
  const headers = { 'content-type': 'application/json', origin: new URL(BASE).origin }
  const r = await fetch(`${BASE}api/cuenta/${accion}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) })
  return { status: r.status, body: await r.json() }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const totp = (secreto) => {
  const bits = [...secreto.replace(/[^A-Z2-7]/g, '')].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('')
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)))).update(contador).digest()
  return String((h.readUInt32BE(h.at(-1) & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
let pasos = 0
const ok = (m) => console.log(`✓ M61 e2e ${++pasos}. ${m}`)
const fallos = []
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const cuadros = (page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => (setTimeout(r, 3000), requestAnimationFrame(() => requestAnimationFrame(r))))))

async function contexto(tema, ancho) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho === 390 ? 844 : 900 }, deviceScaleFactor: FOTOS ? 2 : 1, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  return { ctx, page }
}

/** Contraste de 4.5:1 en todo lo de `zona`, sin desbordes a lo ancho ni cifras partidas. */
async function auditar(page, nombre, zona) {
  await cuadros(page)
  for (const m of await medir(page, { estricto: zona })) fallos.push(`${nombre}: ${m.tipo ?? ''} ${m.contraste}:1 en «${m.texto}»`)
  const r = await page.evaluate(() => ({
    sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    partidas: [...document.querySelectorAll('[data-cifra] dd > span:first-child, [data-fundador] dd')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getClientRects().length > 1).map((e) => e.textContent),
  }))
  if (r.sobra > 0) fallos.push(`${nombre}: ${r.sobra} px de más a lo ancho`)
  for (const p of r.partidas) fallos.push(`${nombre}: la cifra ${p} no cabe`)
  if (FOTOS) await page.screenshot({ path: `${OUT}/${nombre.replaceAll(' ', '-')}.png`, fullPage: true })
}
const dinero = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n)
const ESPERADO = {
  50: { base: [995, 9950, 19.9], ambos: [1170, 12050, 23.4], campus: [175, 2100, 3.5] },
  100: { base: [1695, 16950, 16.95], ambos: [2045, 21150, 20.45], campus: [350, 4200, 3.5] },
  250: { base: [3395, 33950, 13.58], ambos: [4270, 44450, 17.08], campus: [875, 10500, 3.5] },
  500: { base: [5295, 52950, 10.59], ambos: [7045, 73950, 14.09], campus: [1750, 21000, 3.5] },
  1000: { base: [7645, 76450, 7.65], ambos: [11145, 118450, 11.15], campus: [3500, 42000, 3.5] },
}

const llenar = async (page) => {
  await page.getByLabel('Nombre de la escuela').fill('Colegio Prueba e2e 61')
  await page.getByLabel('Nivel educativo').selectOption('secundaria')
  await page.getByLabel('Tu nombre').fill('Ana Prueba')
  await page.getByLabel('Correo electrónico').fill('ana.e2e61@example.com')
  await page.getByLabel('Teléfono').fill('55 1111 2222')
  await page.getByLabel('Mensaje (opcional)').fill('Nos interesa el campus.')
}

// (a) Cifras en pantalla.
{
  const { ctx, page } = await contexto('claro', 390)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  await page.goto(`${BASE}#/`)
  await page.locator('[data-enlace-cotizador]').click()
  await page.waitForSelector('[data-cotizador]')
  assert.equal(await page.title(), 'Cotizador · EDUGRID')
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
  await page.goto(`${BASE}#/precios`)
  await page.locator('[data-precios-cotizador]').click()
  await page.waitForSelector('[data-cotizador]')
  if (!CON_SERVIDOR) {
    // Sin servidor (copia estática) el formulario lo dice en vez de perder la solicitud.
    await page.locator('[data-solicitar-prueba]').click()
    await llenar(page)
    await page.locator('[data-solicitud-consentimiento]').check()
    await page.locator('[data-solicitud-enviar]').click()
    assert.match(await page.locator('#solicitud-error').innerText(), /no tiene servidor|no se pueden enviar/i)
  }
  assert.deepEqual(errores, [])
  await ctx.close()
  ok('cifras en pantalla de 50, 100, 250, 500 y 1,000 alumnos en los tres escenarios; Fundador etiquetado; 0 alumnos muestra el error')
}

// (b, c) Solicitud desde la página y su lista en el panel de la plataforma.
if (CON_SERVIDOR) {
  const { ctx, page } = await contexto('claro', 390)
  await page.goto(`${BASE}#/cotizador`)
  await page.locator('[data-cotizador-alumnos]').fill('250')
  await page.locator('[data-cotizador-escenario="ambos"]').click()
  await page.locator('[data-solicitar-prueba]').click()
  await page.waitForSelector('[data-solicitud]')
  assert.equal(await page.locator('#solicitud-alumnos').inputValue(), '250')
  await llenar(page)
  assert.equal(await page.locator('[data-solicitud-privacidad] a[href*="aviso-privacidad"]').count(), 1)
  await page.locator('[data-solicitud-enviar]').click()
  assert.match(await page.locator('#solicitud-error').innerText(), /aviso de privacidad/)
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'solicitud-consentimiento')
  await page.locator('[data-solicitud-consentimiento]').check()
  await page.locator('[data-solicitud-enviar]').click()
  await page.waitForSelector('[data-solicitud-lista]')
  await auditar(page, 'enviada claro 390', '[data-solicitud-lista]')
  await ctx.close()
  ok('solicitud enviada desde el cotizador: alumnos precargados, consentimiento obligatorio, aviso de privacidad enlazado y confirmación')

  assert.equal((await pedir('contacto-ayuda', { nombre: 'Contacto del chat', escuela: 'Colegio del chat', correo: 'chat.e2e61@example.com', telefono: '', mensaje: '' })).status, 201)
  assert.equal((await pedir('plataforma-solicitudes')).status, 401)
  const alta = await pedir('registro', { escuela: { nombre: 'Escuela e2e 61', niveles: ['primaria'], correoContacto: ADMIN }, admin: { nombre: 'Dirección Prueba', correo: ADMIN, contrasena: CONTRASENA }, aceptaTerminos: true })
  assert.equal(alta.status, 201, JSON.stringify(alta.body))
  const { ctx: c2, page: p2 } = await contexto('claro', 390)
  await p2.goto(`${BASE}#/iniciar-sesion`)
  await p2.getByLabel('Correo electrónico').fill(ADMIN)
  await p2.locator('input[type=password]').fill(CONTRASENA)
  await p2.getByRole('button', { name: 'Entrar', exact: true }).click()
  await p2.waitForURL(/#\/admin/)
  await p2.goto(`${BASE}#/plataforma`)
  await p2.getByRole('button', { name: 'Generar código QR' }).click()
  const secreto = await p2.locator('[data-secreto-2fa]').innerText()
  assert.equal(await p2.locator('[data-plataforma-solicitudes]').count(), 0, 'sin segundo factor no se ven')
  await p2.getByLabel('Código de 6 dígitos').fill(totp(secreto))
  await p2.getByRole('button', { name: 'Activar' }).click()
  await p2.getByRole('button', { name: /Ya los guardé/ }).click()
  await p2.getByRole('tab', { name: 'Contactos' }).click()
  const fila = p2.locator('[data-solicitud-id]', { hasText: 'Colegio Prueba e2e 61' })
  await fila.waitFor()
  for (const dato of ['Nueva', 'Secundaria', '250', 'Gestión escolar + campus virtual', 'Ana Prueba', 'ana.e2e61@example.com', '55 1111 2222', 'Nos interesa el campus.']) assert.ok((await fila.innerText()).includes(dato), `la solicitud no muestra «${dato}»`)
  await p2.locator('[data-contacto-id]', { hasText: 'Contacto del chat' }).waitFor()
  for (const tema of ['claro', 'oscuro']) {
    await p2.evaluate((oscuro) => document.documentElement.classList.toggle('dark', oscuro), tema === 'oscuro')
    for (const ancho of [390, 1280]) {
      await p2.setViewportSize({ width: ancho, height: 900 })
      await auditar(p2, `plataforma ${tema} ${ancho}`, '#contenido')
    }
  }
  await c2.close()
  ok('/plataforma pide la doble verificación y en «Contactos» muestra la solicitud junto a los contactos del chat')
}

// (d) Contraste y desbordes, claro y oscuro.
if (!CON_SERVIDOR)
  await Promise.all(
    ['claro', 'oscuro'].flatMap((tema) =>
      [390, 1280].map(async (ancho) => {
        const { ctx, page } = await contexto(tema, ancho)
        await page.goto(`${BASE}#/`)
        await page.locator('[data-inicio-cotizador]').scrollIntoViewIfNeeded()
        await auditar(page, `inicio ${tema} ${ancho}`, '[data-inicio-cotizador]')
        await page.goto(`${BASE}#/precios`)
        await page.locator('[data-precios-cotizador]').waitFor()
        await auditar(page, `precios ${tema} ${ancho}`, '[aria-labelledby=precios-cotizador]')
        await page.goto(`${BASE}#/cotizador`)
        await page.locator('[data-cotizador-alumnos]').fill('100000')
        await page.locator('[data-cotizador-escenario="ambos"]').click()
        await page.locator('summary').click()
        await auditar(page, `cotizador ${tema} ${ancho}`, '[data-cotizador]')
        await page.locator('[data-cotizador-escenario="campus"]').click()
        await auditar(page, `cotizador campus ${tema} ${ancho}`, '[data-cotizador]')
        await page.locator('[data-solicitar-prueba]').click()
        await page.locator('[data-solicitud-enviar]').click()
        await page.locator('#solicitud-error').waitFor()
        await auditar(page, `solicitud ${tema} ${ancho}`, '[data-solicitud]')
        await ctx.close()
      }),
    ),
  )
await browser.close()
if (fallos.length) {
  console.error([...new Set(fallos)].join('\n'))
  throw new Error(`${fallos.length} problemas de contraste o de ancho`)
}
ok('contraste de 4.5:1 o más en claro y oscuro a 390 y 1280 px, sin desbordes ni cifras partidas')
process.exit(0)
