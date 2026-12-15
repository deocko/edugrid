// Mensaje 55: genera las imágenes de marca para buscadores y redes a partir de public/logo.svg
// (usa Playwright local, sin dependencias nuevas):
//   (Mensaje 73: favicon.ico y los PNG de íconos los genera scripts/render-icons.mjs.)
//   - public/marca/edugrid-1200x630.png (og:image / twitter:image, proporción 1.91:1)
//   - public/marca/edugrid-1200x675.png, -1200x900.png y -1200x1200.png (16:9, 4:3 y 1:1 para schema.org)
// Uso: node scripts/render-marca.mjs
// Tipografía: Sora (títulos) e Inter (texto), como la app. Si FUENTE_SORA apunta a un .woff2 local se usa
// ese archivo; si no, se carga de Google Fonts (necesita internet).
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')

const ruta = (p) => new URL(`../public/${p}`, import.meta.url).pathname
const b64 = (p) => readFileSync(ruta(p)).toString('base64')
const LOGO = `data:image/svg+xml;base64,${b64('logo.svg')}`

const fuentes = process.env.FUENTE_SORA
  ? `<style>@font-face{font-family:Sora;font-weight:600 800;src:url(data:font/woff2;base64,${readFileSync(process.env.FUENTE_SORA).toString('base64')}) format('woff2')}</style>`
  : '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Sora:wght@700;800&display=block">'

const LEMA = 'La gestión escolar, en un solo lugar.'
const BAJADA = 'Administra la educación inicial, preescolar, primaria, secundaria, media superior y superior'
const DOMINIO = 'edugrid.mx'

/** Tarjeta de marca: fondo blanco, logo completo, rayita turquesa, lema, bajada y dominio. */
function tarjeta(ancho, alto) {
  const base = Math.min(ancho, alto * 1.6) // escala tipográfica según el lado corto
  const logo = Math.round(Math.min(ancho * 0.62, base * 0.56))
  return `<!doctype html><html lang="es-MX"><head><meta charset="utf-8">${fuentes}<style>
    html,body{margin:0}
    body{width:${ancho}px;height:${alto}px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;
      background:#FFFFFF;color:#243247;font-family:Inter,system-ui,sans-serif;text-align:center;position:relative;overflow:hidden;padding:0 ${Math.round(ancho * 0.07)}px}
    .franja{position:absolute;left:0;right:0;bottom:0;height:${Math.round(alto * 0.035)}px;background:linear-gradient(90deg,#101D32 0%,#1769D2 55%,#35C5D9 100%)}
    main{position:relative;display:flex;flex-direction:column;align-items:center}
    img{width:${logo}px;height:auto;display:block}
    .acento{width:${Math.round(base * 0.09)}px;height:${Math.max(6, Math.round(base * 0.011))}px;border-radius:99px;background:#0e8fa0;margin:${Math.round(base * 0.04)}px 0 ${Math.round(base * 0.035)}px}
    h1{margin:0;font-family:Sora,Inter,sans-serif;font-weight:800;font-size:${Math.round(base * (ancho / alto > 1.5 ? 0.052 : 0.058))}px;line-height:1.15;color:#101D32;letter-spacing:-0.01em;text-wrap:balance}
    p{margin:${Math.round(base * 0.018)}px 0 0;font-size:${Math.round(base * 0.032)}px;line-height:1.35;font-weight:500;color:#243247;text-wrap:balance}
    .dominio{margin-top:${Math.round(base * 0.04)}px;font-family:Sora,Inter,sans-serif;font-weight:700;font-size:${Math.round(base * 0.032)}px;color:#0a7480;letter-spacing:.02em}
  </style></head><body><main>
    <img src="${LOGO}" alt="EDUGRID">
    <span class="acento"></span>
    <h1>${LEMA}</h1>
    <p>${BAJADA}</p>
    <div class="dominio">${DOMINIO}</div>
  </main><div class="franja"></div></body></html>`
}

const navegador = await chromium.launch()
const pagina = await navegador.newPage()

mkdirSync(ruta('marca'), { recursive: true })
for (const [ancho, alto] of [[1200, 630], [1200, 675], [1200, 900], [1200, 1200]]) {
  await pagina.setViewportSize({ width: ancho, height: alto })
  await pagina.setContent(tarjeta(ancho, alto), { waitUntil: 'networkidle' })
  await pagina.evaluate(() => document.fonts.ready)
  await pagina.screenshot({ path: ruta(`marca/edugrid-${ancho}x${alto}.png`) })
}
await navegador.close()
console.log('Imágenes de marca generadas (marca/edugrid-*.png)')
