// Mensaje 57 (con el ajuste del 12 dic 2026): comprueba sobre dist/ (después de `npm run build`) el posicionamiento
// de EDUGRID: escuelas en México, públicas y privadas, de educación inicial a superior (ya no «escuelas privadas»).
//   1. El HTML prerenderizado del inicio ya no dice «escuelas privadas» y sí trae «públicas y privadas» y los niveles.
//   2. meta description, og:description y twitter:description con el texto pedido.
//   3. JSON-LD: description y disambiguatingDescription sin «escuelas privadas», con «públicas y privadas»,
//      educación inicial y superior, y los @id intactos.
//   4. Pregunta frecuente 2: visible y FAQPage idénticas, palabra por palabra, al texto del Mensaje 57.
//   5. Imágenes de marca en dist/marca con sus dimensiones, y la fuente de render-marca.mjs con la bajada nueva.
// Uso: npm run build && node scripts/prueba-mensaje-57.mjs
import { readFileSync, existsSync } from 'node:fs'

const dist = new URL('../dist/', import.meta.url)
const html = readFileSync(new URL('index.html', dist), 'utf8')
let fallas = 0
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fallas++ }

const NIVELES = 'educación inicial, preescolar, primaria, secundaria, media superior y superior'
const BAJADA = `Administra la ${NIVELES}`
const META = `EDUGRID: La gestión escolar, en un solo lugar. Para escuelas en México, públicas y privadas: ${NIVELES}.`
const PREGUNTA_2 = '¿Para qué escuelas es EDUGRID?'
const RESPUESTA_2 = 'Para escuelas en México, públicas y privadas, desde educación inicial hasta educación superior: maternal, kínder, primaria, secundaria, preparatoria y universidad. Cada escuela trabaja en su propio espacio, con sus roles de dirección, docentes, estudiantes y familias.'

const entidades = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" }
const texto = (s) => s.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#x27|#39);/g, (e) => entidades[e]).trim()

// 1. Sin «escuelas privadas» en todo el HTML (visible, metas y JSON-LD) y con la frase nueva.
ok(html.includes('data-inicio-estatico'), 'el inicio sigue prerenderizado')
ok(!/escuelas privadas/i.test(html), 'ningún «escuelas privadas» en el HTML prerenderizado')
ok(!/private schools/i.test(html), 'ningún «private schools» en el HTML prerenderizado')
ok(html.includes('públicas y privadas'), 'el HTML dice «públicas y privadas»')
ok(html.includes(NIVELES), 'el HTML trae la lista de niveles')

// 2. Metas.
const meta = (atributo, nombre) => html.match(new RegExp(`<meta ${atributo}="${nombre}" content="([^"]*)"`))?.[1]
for (const [atributo, nombre] of [['name', 'description'], ['property', 'og:description'], ['name', 'twitter:description']])
  ok(meta(atributo, nombre) === META, `${nombre} con el texto del Mensaje 57`)
ok(meta('property', 'og:image')?.endsWith('/marca/edugrid-1200x630.png'), 'og:image sigue apuntando a la imagen 1200x630')

// 3. JSON-LD.
let ld = null
try {
  ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  ok(true, 'JSON-LD es JSON válido')
} catch (e) {
  ok(false, `JSON-LD inválido: ${e.message}`)
}
const grafo = ld?.['@graph'] ?? []
const idsEsperados = ['#organizacion', '#sitio', '#inicio', '#aplicacion', '#preguntas-frecuentes'].map((i) => `https://edugrid.mx/${i}`)
const ids = grafo.map((n) => n['@id'])
for (const id of idsEsperados) ok(ids.includes(id), `@id ${id} sigue en el grafo`)
for (const n of grafo) for (const campo of ['description', 'disambiguatingDescription']) {
  if (!n[campo]) continue
  const v = n[campo]
  ok(!/escuelas privadas/i.test(v), `${n['@type']}.${campo} sin «escuelas privadas»`)
  ok(/públicas y privadas/.test(v) && /educación inicial/.test(v) && /superior/.test(v) && /México/.test(v),
    `${n['@type']}.${campo}: México, públicas y privadas, de inicial a superior`)
}
const org = grafo.find((n) => n['@type'] === 'Organization') ?? {}
ok(org.slogan === 'La gestión escolar, en un solo lugar.', 'el lema no cambió')

// 4. Pregunta 2: visible = FAQPage = texto pedido.
const ini = html.indexOf('data-inicio-preguntas')
const seccion = html.slice(ini, html.indexOf('data-inicio-contacto', ini)) // Mensaje 64: sin la tarjeta de contacto
const visibles = [...seccion.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => [texto(m[1]), texto(m[2])])
ok(visibles[1]?.[0] === PREGUNTA_2, `visible 2: ${PREGUNTA_2}`)
ok(visibles[1]?.[1] === RESPUESTA_2, '  respuesta 2 visible con el texto exacto del Mensaje 57')
const faq = grafo.find((n) => n['@type'] === 'FAQPage')
const q2 = faq?.mainEntity?.[1]
ok(q2?.name === PREGUNTA_2 && q2?.acceptedAnswer?.text === RESPUESTA_2, '  respuesta 2 del FAQPage idéntica a la visible')
ok((faq?.mainEntity ?? []).every((q, i) => q.name === visibles[i]?.[0] && q.acceptedAnswer?.text === visibles[i]?.[1]),
  `las ${visibles.length} preguntas del FAQPage coinciden con las visibles`)

// 5. Imágenes de marca.
const dimensiones = (archivo) => {
  const b = readFileSync(archivo)
  return b.toString('ascii', 1, 4) === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null
}
for (const [w, h] of [[1200, 630], [1200, 1200], [1200, 900], [1200, 675]]) {
  const archivo = new URL(`marca/edugrid-${w}x${h}.png`, dist)
  const d = existsSync(archivo) ? dimensiones(archivo) : null
  ok(d?.[0] === w && d?.[1] === h, `marca/edugrid-${w}x${h}.png existe y mide ${d ? d.join('x') : '—'}`)
}
const render = readFileSync(new URL('render-marca.mjs', import.meta.url), 'utf8')
ok(render.includes(`const BAJADA = '${BAJADA}'`), 'render-marca.mjs genera la línea de niveles')
ok(!/escuelas privadas|BAJADA = 'Plataforma de gestión escolar/.test(render), 'render-marca.mjs ya no repite «Plataforma de gestión escolar» ni dice «escuelas privadas»')

console.log(fallas ? `\n${fallas} comprobaciones fallaron` : '\nTodo bien')
process.exit(fallas ? 1 : 0)
