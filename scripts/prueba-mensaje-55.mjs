// Mensaje 55: comprueba sobre dist/ (después de `npm run build`) que la imagen de marca y la entidad de
// EDUGRID estén completas: og/twitter:image, favicon.ico y favicons ≥48 px, JSON-LD enlazado por @id y
// que cada imagen de https://edugrid.mx/… exista en dist con las medidas que declara.
// Uso: npm run build && node scripts/prueba-mensaje-55.mjs
import { existsSync, readFileSync } from 'node:fs'

const dist = new URL('../dist/', import.meta.url)
const html = readFileSync(new URL('index.html', dist), 'utf8')
let fallas = 0
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fallas++ }

/** Ancho y alto de un PNG (cabecera IHDR). */
function medidas(ruta) {
  const b = readFileSync(ruta)
  return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) }
}
const local = (url) => new URL(url.replace('https://edugrid.mx/', ''), dist)
const meta = (atr, nombre) => html.match(new RegExp(`<meta ${atr}="${nombre}" content="([^"]+)"`))?.[1]

const og = meta('property', 'og:image')
ok(og === 'https://edugrid.mx/marca/edugrid-1200x630.png', `og:image = ${og}`)
ok(meta('name', 'twitter:image') === og, 'twitter:image igual a og:image')
const m = medidas(local(og))
ok(m.ancho === 1200 && m.alto === 630, `og:image mide ${m.ancho}×${m.alto}`)
ok(meta('property', 'og:image:width') === '1200' && meta('property', 'og:image:height') === '630', 'og:image:width/height coinciden')

ok(existsSync(new URL('favicon.ico', dist)), '/favicon.ico existe en la raíz')
const ico = readFileSync(new URL('favicon.ico', dist))
ok(ico.readUInt16LE(2) === 1 && ico.readUInt16LE(4) >= 3, `favicon.ico trae ${ico.readUInt16LE(4)} tamaños`)
for (const lado of [48, 96]) {
  const f = medidas(new URL(`icons/favicon-${lado}.png`, dist))
  ok(f.ancho === lado && f.alto === lado, `icons/favicon-${lado}.png mide ${f.ancho}×${f.alto}`)
  // Mensaje 75: el <link> apunta a la copia en la raíz del dominio (/favicon-48x48.png), del mismo símbolo.
  ok(new RegExp(`sizes="${lado}x${lado}" href="/(edugrid/)?favicon-${lado}x${lado}.png"`).test(html), `<link rel="icon"> de ${lado} px`)
}
ok(/<link rel="icon" href="\/(edugrid\/)?favicon.ico"/.test(html), '<link rel="icon"> a /favicon.ico')

const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
const nodo = (tipo) => ld['@graph'].find((n) => n['@type'] === tipo)
const org = nodo('Organization')
ok(org?.['@id'] === 'https://edugrid.mx/#organizacion', 'Organization con @id')
ok(/México/.test(org?.description ?? '') && /gestión escolar/.test(org?.description ?? ''), 'Organization.description dice «gestión escolar» y «México»')
ok(org?.slogan === 'La gestión escolar, en un solo lugar.', 'Organization.slogan es el lema')
ok(Array.isArray(org?.image) && org.image.length >= 3, 'Organization.image con 1:1, 4:3 y 16:9')
ok(org?.logo?.url?.endsWith('.png'), 'Organization.logo en PNG (Google no siempre acepta SVG)')
ok(nodo('WebSite')?.publisher?.['@id'] === org['@id'], 'WebSite.publisher → Organization')
ok(nodo('WebPage')?.about?.['@id'] === org['@id'], 'WebPage.about → Organization')
ok(nodo('SoftwareApplication')?.image === og, 'SoftwareApplication.image')

const imagenes = [...html.matchAll(/https:\/\/edugrid\.mx\/((?:marca|icons)\/[^"]+\.png)/g)].map((x) => x[0])
for (const url of new Set(imagenes)) {
  const ruta = local(url)
  const existe = existsSync(ruta)
  ok(existe, `existe ${url.replace('https://edugrid.mx', '')}`)
  const nombre = url.match(/(\d+)x(\d+)\.png$/)
  if (existe && nombre) {
    const d = medidas(ruta)
    ok(d.ancho === +nombre[1] && d.alto === +nombre[2], `  mide ${d.ancho}×${d.alto}`)
  }
}
ok(html.includes('data-inicio-estatico'), 'el inicio sigue prerenderizado')

console.log(fallas ? `\n${fallas} comprobaciones fallaron` : '\nTodo bien')
process.exit(fallas ? 1 : 0)
