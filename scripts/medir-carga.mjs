// Mensaje 96 (antes Mensaje 72): mide la carga en un celular simulado, en frío y en caliente, por pantalla.
//
// Uso:  npm run build:servidor && npm run servidor     (API local, puerto 3000)
//       node scripts/medir-carga.mjs [salida.json]
//       MEDIR_DIST=/ruta/a/otro/dist MEDIR_PANTALLAS=portada,familia MEDIR_VECES=5 node scripts/medir-carga.mjs
//
// Sirve la compilación como Vercel (HTTP/2, brotli, ETag y los encabezados de vercel.json) detrás de una red lenta
// que se simula en el servidor, para que también frene al service worker (la de las herramientas del navegador no lo
// hace): «Slow 4G» de Lighthouse, 150 ms por petición, 300 ms al abrir la conexión y 1.6 Mbps en total. Celular de
// 390 px a densidad 3 y CPU 4 veces más lenta. La API tarda lo medido en producción: en frío (primera llamada de cada
// función) MEDIR_API_FRIA y después MEDIR_API_CALIENTE, en milisegundos.
//   Frío:     primera visita, sin nada guardado y con la API dormida.
//   Caliente: segunda visita en el mismo teléfono, con lo que el navegador haya guardado y la API despierta.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { createHash, X509Certificate } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createSecureServer } from 'node:http2'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const DIST = process.env.MEDIR_DIST ?? 'dist'
const API = process.env.MEDIR_API ?? 'http://localhost:3000'
const VECES = Number(process.env.MEDIR_VECES ?? 3)
const API_FRIA = Number(process.env.MEDIR_API_FRIA ?? 1000)
const API_CALIENTE = Number(process.env.MEDIR_API_CALIENTE ?? 100)
const LATENCIA = 150
const CONEXION = 300
const BYTES_POR_MS = (1.6 * 1024 * 1024) / 8 / 1000
const TROZO = 4096
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

const demo = (role, personId, name) => ({ 'edugrid.demo.sesion': JSON.stringify({ role, personId, name }) })
const MARCO = '[data-marco] main h1, [data-marco] main h2'
const PANTALLAS = {
  portada: { ruta: '', util: '[data-inicio-publico]' },
  precios: { ruta: 'precios/', util: 'main h1' },
  acceso: { ruta: '#/iniciar-sesion', util: '[data-acceso] input[type=password]' },
  demo: { ruta: '#/demo', util: '#cuenta-admin' },
  direccion: { ruta: '#/admin', util: MARCO, guardado: demo('admin', 'adm1', 'Dirección') },
  docente: { ruta: '#/docente', util: MARCO, guardado: demo('docente', 't14', 'Docente') },
  familia: { ruta: '#/familia', util: MARCO, guardado: demo('familia', 'tu0', 'Familia') },
  alumno: { ruta: '#/alumno', util: MARCO, guardado: demo('alumno', 'al1', 'Alumno') },
  // Cuenta real (correo y contraseña): además de los datos, el servidor revisa la sesión.
  cuenta: { ruta: '#/admin', util: MARCO, cuenta: true },
}
const elegidas = (process.env.MEDIR_PANTALLAS ?? Object.keys(PANTALLAS).join(',')).split(',')

// ── Servidor con red lenta ─────────────────────────────────────────────────
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }
const REGLAS = JSON.parse(readFileSync(process.env.MEDIR_VERCEL ?? 'vercel.json', 'utf8')).headers.map((r) => ({ patron: new RegExp(`^${r.source}$`), encabezados: r.headers }))
const comprimir = (b) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
const enMemoria = new Map()
function archivo(ruta) {
  let f = join(DIST, normalize(decodeURIComponent(ruta)))
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
  if (!existsSync(f)) return null
  if (!enMemoria.has(f)) {
    const cuerpo = readFileSync(f)
    const texto = ['.html', '.js', '.css', '.svg', '.json', '.webmanifest'].includes(extname(f))
    enMemoria.set(f, { cuerpo: texto ? comprimir(cuerpo) : cuerpo, texto, tipo: TIPOS[extname(f)] ?? 'application/octet-stream', etag: `"${createHash('md5').update(cuerpo).digest('hex')}"` })
  }
  return enMemoria.get(f)
}

/** Un solo canal de 1.6 Mbps: las respuestas abiertas se reparten el ancho de banda por turnos. */
const cola = []
let enviando = false
async function drenar() {
  if (enviando) return
  enviando = true
  let turno = performance.now()
  while (cola.length) {
    const r = cola.shift()
    const parte = r.cuerpo.subarray(r.i, r.i + TROZO)
    r.i += parte.length
    if (!r.stream.destroyed) r.stream.write(parte)
    if (r.i < r.cuerpo.length && !r.stream.destroyed) cola.push(r)
    else if (!r.stream.destroyed) r.stream.end()
    turno = Math.max(turno + parte.length / BYTES_POR_MS, performance.now() - 20)
    const falta = turno - performance.now()
    if (falta > 1) await espera(falta)
  }
  enviando = false
}
let registro = []
let inicioCarga = 0
let despiertas = new Set()
const sesionesNuevas = new WeakMap()

const dirCert = mkdtempSync(join(tmpdir(), 'edugrid-medir-'))
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-keyout', `${dirCert}/k.pem`, '-out', `${dirCert}/c.pem`], { stdio: 'ignore' })
const servidor = createSecureServer({ key: readFileSync(`${dirCert}/k.pem`), cert: readFileSync(`${dirCert}/c.pem`) })
servidor.on('session', (s) => sesionesNuevas.set(s, espera(CONEXION)))
servidor.on('sessionError', () => undefined)
servidor.on('stream', async (stream, h) => {
  stream.on('error', () => undefined)
  const url = new URL(h[':path'], 'https://localhost')
  const anotacion = { ruta: url.pathname, inicio: performance.now() - inicioCarga, bytes: 0 }
  registro.push(anotacion)
  const trozos = []
  if (h[':method'] === 'POST') for await (const t of stream) trozos.push(t)
  await sesionesNuevas.get(stream.session)
  await espera(LATENCIA)
  const responder = (estado, encabezados, cuerpo) => {
    if (stream.destroyed) return
    stream.respond({ ':status': estado, ...encabezados })
    anotacion.estado = estado
    anotacion.bytes = cuerpo.length + 200
    anotacion.primerByte = performance.now() - inicioCarga
    if (!cuerpo.length) return stream.end()
    stream.on('close', () => (anotacion.fin = performance.now() - inicioCarga))
    cola.push({ stream, cuerpo, i: 0 })
    void drenar()
  }
  if (url.pathname.startsWith('/api/')) {
    const funcion = url.pathname.split('/').slice(0, 3).join('/')
    const fria = !despiertas.has(funcion)
    const demora = espera(fria ? API_FRIA : API_CALIENTE)
    const encabezados = { 'content-type': 'application/json' }
    for (const k of ['authorization', 'user-agent']) if (h[k]) encabezados[k] = h[k]
    const r = await fetch(API + url.pathname + url.search, { method: h[':method'], headers: encabezados, body: trozos.length ? Buffer.concat(trozos) : undefined })
    const cuerpo = comprimir(Buffer.from(await r.arrayBuffer()))
    await demora
    despiertas.add(funcion)
    const extra = r.headers.get('x-edugrid-demo') ? { 'x-edugrid-demo': r.headers.get('x-edugrid-demo') } : {}
    return responder(r.status, { 'content-type': 'application/json', 'content-encoding': 'br', 'cache-control': 'no-store', ...extra }, cuerpo)
  }
  const a = archivo(url.pathname)
  const encabezados = { 'cache-control': 'public, max-age=0, must-revalidate' }
  for (const r of REGLAS) if (r.patron.test(url.pathname)) for (const { key, value } of r.encabezados) encabezados[key.toLowerCase()] = value
  if (!a) return responder(404, { 'content-type': 'text/plain' }, Buffer.from('no existe'))
  if (h['if-none-match'] === a.etag) return responder(304, { ...encabezados, etag: a.etag }, Buffer.alloc(0))
  responder(200, { ...encabezados, etag: a.etag, 'content-type': a.tipo, ...(a.texto ? { 'content-encoding': 'br' } : {}) }, a.cuerpo)
})
await new Promise((r) => servidor.listen(0, r))
const BASE = `https://localhost:${servidor.address().port}/`

// ── Medición ───────────────────────────────────────────────────────────────
let cuentaGuardada = null
async function guardadoDe(p) {
  if (!p.cuenta) return p.guardado ?? {}
  if (!cuentaGuardada) {
    const correo = `medir.${Date.now().toString(36)}@demo.edugrid.mx`
    const r = await fetch(`${API}/api/cuenta/registro`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ escuela: { nombre: 'Escuela de medición (DEMO)', niveles: ['primaria'], correoContacto: correo }, admin: { nombre: 'Dirección de medición', correo, contrasena: 'Medir-Carga-2026' }, aceptaTerminos: true }),
    })
    const cuerpo = await r.json()
    if (!r.ok) throw new Error(`No se pudo crear la escuela de medición: ${JSON.stringify(cuerpo)}`)
    cuentaGuardada = { 'edugrid.sesion': JSON.stringify(cuerpo) }
  }
  return cuentaGuardada
}

// El certificado se acepta por su huella y no con «--ignore-certificate-errors»: con errores de certificado, Chrome no
// guarda nada en su caché y la segunda visita saldría igual de lenta que la primera.
const huella = new X509Certificate(readFileSync(`${dirCert}/c.pem`)).publicKey.export({ type: 'spki', format: 'der' })
const navegador = await chromium.launch({ args: [`--ignore-certificate-errors-spki-list=${createHash('sha256').update(huella).digest('base64')}`] })

async function cargar(ctx, pantalla, fria) {
  const p = await ctx.newPage()
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await p.addInitScript(
    ({ util }) => {
      const m = (window.__m = { lcp: 0, elemento: '', util: 0, app: 0, tareas: [] })
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { m.lcp = e.startTime; m.elemento = e.element?.tagName ?? '' })).observe({ type: 'largest-contentful-paint', buffered: true })
      new PerformanceObserver((l) => l.getEntries().forEach((e) => m.tareas.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true })
      const revisar = () => {
        const root = document.getElementById('root')
        if (!root) return
        const estatico = root.querySelector('[data-inicio-estatico]')
        const visible = !estatico || getComputedStyle(estatico).display !== 'none'
        if (!m.util && visible && root.querySelector(util)) m.util = performance.now()
        if (!m.app && !estatico && root.querySelector(util)) m.app = performance.now()
      }
      new MutationObserver(revisar).observe(document, { childList: true, subtree: true })
    },
    { util: pantalla.util },
  )
  registro = []
  if (fria) despiertas = new Set()
  inicioCarga = performance.now()
  await p.goto(BASE + pantalla.ruta, { waitUntil: 'commit', timeout: 120_000 })
  await p.waitForFunction(() => window.__m?.app > 0 && document.readyState === 'complete', null, { timeout: 120_000 })
  // Hasta que la red calle: el total incluye lo que llega después de la primera pantalla.
  let antes = -1
  while (antes !== registro.length || registro.some((r) => !r.estado)) {
    antes = registro.length
    await p.waitForTimeout(700)
  }
  const m = await p.evaluate(() => ({ ...window.__m, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, origen: performance.timeOrigin }))
  await p.waitForTimeout(500)
  await p.close()
  // Pantalla útil: ya se ve su contenido (no antes del primer dibujo). Interactiva: la app montó y terminó la última
  // tarea larga que venía ocupando el procesador en ese momento.
  const util = Math.max(m.util, m.fcp)
  let interactiva = Math.max(m.app, m.fcp)
  for (const [i, d] of m.tareas) if (i <= interactiva + 50 && i + d > interactiva) interactiva = i + d
  const recursos = registro.map((r) => ({ ...r, inicio: Math.round(r.inicio), primerByte: Math.round(r.primerByte ?? 0) }))
  return {
    fcp: m.fcp, lcp: m.lcp, util, interactiva,
    bloqueo: m.tareas.reduce((s, [, d]) => s + Math.max(0, d - 50), 0),
    kb: recursos.reduce((s, r) => s + r.bytes, 0) / 1024,
    kbJs: recursos.filter((r) => r.ruta.endsWith('.js')).reduce((s, r) => s + r.bytes, 0) / 1024,
    peticiones: recursos.length,
    recursos, elemento: m.elemento,
  }
}

const mediana = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const resultado = {}
console.log(`${DIST} · mediana de ${VECES} · tiempos en ms\n`)
console.log('| Pantalla | Condición | Primer contenido | Contenido principal | Útil | Interactiva | JS KB | Total KB | Peticiones |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const nombre of elegidas) {
  const pantalla = PANTALLAS[nombre]
  // Sin la burbuja «Instalar app», que aparece segundos después y se contaría como contenido principal.
  const guardado = { ...(await guardadoDe(pantalla)), 'edugrid.instalarApp': JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }) }
  const corridas = { frio: [], caliente: [] }
  for (let i = 0; i < VECES; i++) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'es-MX' })
    await ctx.addInitScript((g) => { for (const [k, v] of Object.entries(g)) if (!localStorage.getItem(k)) localStorage.setItem(k, v) }, guardado)
    corridas.frio.push(await cargar(ctx, pantalla, true))
    corridas.caliente.push(await cargar(ctx, pantalla, false))
    await ctx.close()
  }
  resultado[nombre] = {}
  for (const [condicion, lista] of Object.entries(corridas)) {
    const r = Object.fromEntries(['fcp', 'lcp', 'util', 'interactiva', 'bloqueo', 'kb', 'kbJs', 'peticiones'].map((k) => [k, Math.round(mediana(lista.map((c) => c[k])))]))
    resultado[nombre][condicion] = { ...r, elemento: lista[0].elemento, recursos: lista[0].recursos }
    console.log(`| ${nombre} | ${condicion} | ${r.fcp} | ${r.lcp} | ${r.util} | ${r.interactiva} | ${r.kbJs} | ${r.kb} | ${r.peticiones} |`)
  }
}
await navegador.close()
servidor.close()
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(resultado, null, 2))
process.exit(0)
