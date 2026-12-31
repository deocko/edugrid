// Genera todos los íconos de EDUGRID a partir del símbolo oficial del logotipo, sin recolorear
// (public/icons/icon.svg y public/icons/maskable.svg: los mismos trazos y colores de public/logo.svg).
// Mensaje 73: juego completo para Google, navegadores y la PWA:
//   - public/favicon.ico con 16, 32 y 48 px (Google lo busca en la raíz; pide 48 px o múltiplos)
//   - public/icons/favicon-16/32/48/96.png
//   - public/icons/icon-144/192/256/384/512.png (manifiesto, propósito «any»)
//   - public/icons/maskable-192/512.png (manifiesto, propósito «maskable»: el símbolo dentro de la zona segura)
//   - public/icons/apple-touch-icon.png (180 px, fondo blanco opaco: iOS pinta de negro lo transparente)
// Mensaje 75: Google pide el favicon cuadrado y en múltiplos de 48 px; además de favicon.ico, quedan en la raíz del
// dominio /favicon-48x48.png, /favicon-96x96.png, /favicon-144x144.png, /favicon-192x192.png y /favicon.svg (copia
// de icons/icon.svg), y el logotipo oficial completo sobre blanco en public/marca/edugrid-logo-600x600.png para el
// "logo" de Organization en los datos estructurados. Nada se recolorea: se dibujan los SVG oficiales tal cual.
// Uso: node scripts/render-icons.mjs   (Playwright local, sin dependencias nuevas)
import { createRequire } from 'node:module'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')

const ruta = (p) => new URL(`../public/${p}`, import.meta.url).pathname
const svg = (p) => `data:image/svg+xml;base64,${readFileSync(ruta(p)).toString('base64')}`
const ICONO = svg('icons/icon.svg')
const LOGO = svg('logo.svg')
const MASCARA = svg('icons/maskable.svg')

/** Un .ico con imágenes PNG dentro (válido desde Windows Vista y en todos los navegadores actuales). */
function ico(pngs) {
  const cabecera = Buffer.alloc(6)
  cabecera.writeUInt16LE(0, 0)
  cabecera.writeUInt16LE(1, 2)
  cabecera.writeUInt16LE(pngs.length, 4)
  let desplazamiento = 6 + 16 * pngs.length
  const entradas = pngs.map(({ lado, datos }) => {
    const e = Buffer.alloc(16)
    e.writeUInt8(lado >= 256 ? 0 : lado, 0)
    e.writeUInt8(lado >= 256 ? 0 : lado, 1)
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(datos.length, 8)
    e.writeUInt32LE(desplazamiento, 12)
    desplazamiento += datos.length
    return e
  })
  return Buffer.concat([cabecera, ...entradas, ...pngs.map((p) => p.datos)])
}

const navegador = await chromium.launch()
const pagina = await navegador.newPage()
async function png(fuente, lado, fondo = 'transparent') {
  await pagina.setViewportSize({ width: lado, height: lado })
  await pagina.setContent(`<style>html,body{margin:0;background:${fondo}}img{display:block}</style><img src="${fuente}" width="${lado}" height="${lado}">`)
  await pagina.locator('img').evaluate((i) => i.decode())
  return pagina.screenshot({ omitBackground: fondo === 'transparent' })
}

const generados = []
const guardar = (archivo, datos) => {
  writeFileSync(ruta(archivo), datos)
  generados.push(archivo)
}
const raizFavicon = (lado, datos) => [48, 96, 144, 192].includes(lado) && guardar(`favicon-${lado}x${lado}.png`, datos)
for (const lado of [16, 32, 48, 96]) {
  const datos = await png(ICONO, lado)
  guardar(`icons/favicon-${lado}.png`, datos)
  raizFavicon(lado, datos)
}
for (const lado of [144, 192, 256, 384, 512]) {
  const datos = await png(ICONO, lado)
  guardar(`icons/icon-${lado}.png`, datos)
  raizFavicon(lado, datos)
}
copyFileSync(ruta('icons/icon.svg'), ruta('favicon.svg'))
generados.push('favicon.svg')
// Logotipo completo (símbolo + EDUGRID) centrado sobre blanco, con su área de respeto: Google lo muestra sobre blanco.
{
  const lado = 600
  await pagina.setViewportSize({ width: lado, height: lado })
  await pagina.setContent(`<style>html,body{margin:0;background:#FFFFFF}body{width:${lado}px;height:${lado}px;display:flex;align-items:center;justify-content:center}img{display:block;width:${Math.round(lado * 0.8)}px;height:auto}</style><img src="${LOGO}">`)
  await pagina.locator('img').evaluate((i) => i.decode())
  guardar('marca/edugrid-logo-600x600.png', await pagina.screenshot())
}
for (const lado of [192, 512]) guardar(`icons/maskable-${lado}.png`, await png(MASCARA, lado, '#FFFFFF'))
guardar('icons/apple-touch-icon.png', await png(ICONO, 180, '#FFFFFF'))
guardar('favicon.ico', ico(await Promise.all([16, 32, 48].map(async (lado) => ({ lado, datos: await png(ICONO, lado) })))))
await navegador.close()
console.log(`Íconos generados: ${generados.join(', ')}`)
