// Mensaje 72: mide la carga inicial en un celular simulado (390 px, red 4G lenta y CPU 4× más lenta, sin caché).
// Uso: npm run build && npx vite preview --port 4173
//      QA_URL=http://localhost:4173/edugrid/ node scripts/medir-carga.mjs [salida.json]
// Por pantalla (mediana de 3 cargas): primer pintado (FCP), mayor pintado (LCP), cuándo monta la app (React
// reemplaza el HTML prerenderizado o pinta la pantalla), bytes de recursos que bloquean el render y bytes totales.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const RUTAS = (process.env.QA_RUTAS ?? '/,/precios,/registro-escuela,/demo').split(',')
const VECES = Number(process.env.QA_VECES ?? 3)
// Perfil «Slow 4G» de Lighthouse: 150 ms de latencia, 1.6 Mbps de bajada, 750 kbps de subida; CPU 4× más lenta.
const RED = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }

const mediana = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const navegador = await chromium.launch()

async function medir(ruta) {
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  const p = await ctx.newPage()
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', RED)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const recursos = new Map()
  cdp.on('Network.responseReceived', (e) => recursos.set(e.requestId, { url: e.response.url, tipo: e.type, bytes: 0 }))
  cdp.on('Network.loadingFinished', (e) => {
    const r = recursos.get(e.requestId)
    if (r) r.bytes = e.encodedDataLength
  })
  await p.addInitScript(() => {
    window.__lcp = 0
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true })
    // La app montó: el contenedor estático desapareció o #root tiene contenido de React.
    window.__montaje = 0
    const revisar = () => {
      const root = document.getElementById('root')
      if (!window.__montaje && root && root.children.length && !root.querySelector('[data-inicio-estatico]')) window.__montaje = performance.now()
    }
    new MutationObserver(revisar).observe(document, { childList: true, subtree: true })
  })
  const url = `${BASE}?m=${Math.random().toString(36).slice(2)}#${ruta}`
  await p.goto(url, { waitUntil: 'load', timeout: 120_000 })
  await p.waitForFunction(() => window.__montaje > 0, null, { timeout: 120_000 })
  await p.waitForTimeout(1500)
  const m = await p.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
    lcp: window.__lcp,
    montaje: window.__montaje,
    bloqueantes: performance
      .getEntriesByType('resource')
      .filter((r) => r.renderBlockingStatus === 'blocking')
      .map((r) => r.name),
  }))
  const lista = [...recursos.values()]
  const bloqueantes = lista.filter((r) => m.bloqueantes.includes(r.url))
  await ctx.close()
  return {
    fcp: Math.round(m.fcp),
    lcp: Math.round(m.lcp),
    montaje: Math.round(m.montaje),
    bloqueantes: bloqueantes.map((r) => `${new URL(r.url).host}${new URL(r.url).pathname.replace(/.*\//, '/…/')} ${Math.round(r.bytes / 1024)} KB`),
    kbBloqueantes: Math.round(bloqueantes.reduce((s, r) => s + r.bytes, 0) / 1024),
    kbScripts: Math.round(lista.filter((r) => r.tipo === 'Script').reduce((s, r) => s + r.bytes, 0) / 1024),
    kbTotal: Math.round(lista.reduce((s, r) => s + r.bytes, 0) / 1024),
    hosts: [...new Set(lista.map((r) => new URL(r.url).host))],
  }
}

const resultado = {}
for (const ruta of RUTAS) {
  const corridas = []
  for (let i = 0; i < VECES; i++) corridas.push(await medir(ruta))
  const r = { ...corridas[0] }
  for (const k of ['fcp', 'lcp', 'montaje', 'kbBloqueantes', 'kbScripts', 'kbTotal']) r[k] = mediana(corridas.map((c) => c[k]))
  resultado[ruta] = r
  console.log(`${ruta.padEnd(18)} FCP ${String(r.fcp).padStart(5)} ms · LCP ${String(r.lcp).padStart(5)} ms · app ${String(r.montaje).padStart(5)} ms · bloquean ${r.kbBloqueantes} KB · JS ${r.kbScripts} KB · total ${r.kbTotal} KB`)
  console.log(`${''.padEnd(18)} bloqueantes: ${r.bloqueantes.join(', ') || 'ninguno'}`)
}
await navegador.close()
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(resultado, null, 2))
