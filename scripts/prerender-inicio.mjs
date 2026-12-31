// Mensaje 46: después de `vite build`, escribe dentro de <div id="root"> de dist/index.html el HTML del
// inicio público (titular, tarjetas de módulos, enlaces y pie) para que Google lo lea sin ejecutar
// JavaScript. Usa el propio Vite (compilación SSR) y el React del repo: sin dependencias nuevas.
// En el navegador, createRoot() reemplaza este contenido al arrancar; el router (HashRouter) no cambia.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const salida = `${raiz}node_modules/.tmp/prerender`
const indice = `${raiz}dist/index.html`

await build({
  root: raiz,
  logLevel: 'warn',
  build: { ssr: true, outDir: salida, emptyOutDir: true, copyPublicDir: false, rollupOptions: { input: { inicio: 'src/prerender/inicio.tsx', paginas: 'src/lib/paginasPublicas.ts' }, output: { entryFileNames: '[name].mjs' } } },
})
const { render } = await import(pathToFileURL(`${salida}/inicio.mjs`).href)
const { DOMINIO, PAGINAS_PUBLICAS, urlPublica, preguntasCompletas } = await import(pathToFileURL(`${salida}/paginas.mjs`).href)
const estatico = render()

const html = readFileSync(indice, 'utf8')
const vacio = '<div id="root"></div>'
if (!html.includes(vacio)) throw new Error('dist/index.html no trae <div id="root"></div> vacío; ¿ya se prerenderizó?')

// Mensaje 71: una página real por cada ruta pública (dist/precios/index.html…), con su título, descripción y
// canonical, y la pantalla ya escrita. La marca <meta name="edugrid-ruta"> le dice a public/tema.js a qué pantalla
// de la app (#/precios) mandar a quien la abre. El JSON-LD del inicio se cambia por el de cada página (Mensaje 73).
const atributo = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const reemplazar = (texto, patron, nuevo, que) => {
  if (!patron.test(texto)) throw new Error(`dist/index.html no trae ${que}`)
  return texto.replace(patron, nuevo)
}
// Mensaje 73: datos estructurados propios de cada página. Organization y WebSite se copian del grafo del inicio
// (index.html) para que cada página sea válida por sí sola; WebPage y BreadcrumbList describen la página; la de
// preguntas frecuentes lleva además el mismo nodo FAQPage del inicio (el texto visible es el mismo).
const grafoInicio = (() => {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  if (!m) throw new Error('dist/index.html no trae el JSON-LD del inicio')
  return JSON.parse(m[1])['@graph']
})()
const nodo = (tipo) => {
  const n = grafoInicio.find((x) => x['@type'] === tipo)
  if (!n) throw new Error(`El JSON-LD del inicio no trae ${tipo}`)
  return n
}
const escaparJson = (o) => JSON.stringify(o, null, 2).replace(/</g, '\\u003c')
function jsonLd(p, url) {
  const migas = [
    { nombre: 'EDUGRID', url: urlPublica('/') },
    { nombre: p.titulo.replace(/ · EDUGRID$/, ''), url },
  ]
  const grafo = [
    nodo('Organization'),
    nodo('WebSite'),
    {
      // Mensaje 75: «Quiénes somos» es una AboutPage (subtipo de WebPage) cuya entidad principal es la organización.
      '@type': p.ruta === '/quienes-somos' ? 'AboutPage' : 'WebPage',
      '@id': `${url}#pagina`,
      url,
      name: p.titulo,
      description: p.descripcion,
      inLanguage: 'es-MX',
      isPartOf: { '@id': `${DOMINIO}/#sitio` },
      about: { '@id': `${DOMINIO}/#organizacion` },
      ...(p.ruta === '/quienes-somos' ? { mainEntity: { '@id': `${DOMINIO}/#organizacion` } } : {}),
      publisher: { '@id': `${DOMINIO}/#organizacion` },
      breadcrumb: { '@id': `${url}#migas` },
      primaryImageOfPage: { '@type': 'ImageObject', url: `${DOMINIO}/marca/edugrid-1200x630.png`, width: 1200, height: 630 },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${url}#migas`,
      itemListElement: migas.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.nombre, item: m.url })),
    },
  ]
  // Mensaje 79: la página de preguntas frecuentes muestra respuestas ampliadas; su FAQPage lleva ese mismo texto
  // completo (no el corto del inicio), así el marcado de cada dirección es igual a lo que se ve en ella.
  if (p.ruta === '/preguntas-frecuentes')
    grafo.push({
      ...nodo('FAQPage'),
      '@id': `${url}#preguntas-frecuentes`,
      url,
      isPartOf: { '@id': `${url}#pagina` },
      mainEntity: preguntasCompletas().map((q) => ({ '@type': 'Question', name: q.pregunta, acceptedAnswer: { '@type': 'Answer', text: q.respuesta } })),
    })
  return `<script type="application/ld+json">\n${escaparJson({ '@context': 'https://schema.org', '@graph': grafo })}\n    </script>`
}

for (const p of PAGINAS_PUBLICAS) {
  const titulo = atributo(p.titulo)
  const desc = atributo(p.descripcion)
  const url = urlPublica(p.ruta)
  let pagina = html
  pagina = reemplazar(pagina, /<head>/, `<head>\n    <meta name="edugrid-ruta" content="${p.ruta}" />`, '<head>')
  pagina = reemplazar(pagina, /<title>[^<]*<\/title>/, `<title>${titulo}</title>`, '<title>')
  pagina = reemplazar(pagina, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${desc}" />`, 'la descripción')
  pagina = reemplazar(pagina, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`, 'el canonical')
  pagina = reemplazar(pagina, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${titulo}" />`, 'og:title')
  pagina = reemplazar(pagina, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${desc}" />`, 'og:description')
  pagina = reemplazar(pagina, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`, 'og:url')
  pagina = reemplazar(pagina, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${titulo}" />`, 'twitter:title')
  pagina = reemplazar(pagina, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${desc}" />`, 'twitter:description')
  pagina = pagina.replace(/\s*<!--[^>]*?-->(?=\s*<script type="application\/ld\+json">)/g, '').replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
  pagina = reemplazar(pagina, /<meta name="theme-color"/, `${jsonLd(p, url)}\n    <meta name="theme-color"`, 'theme-color')
  pagina = pagina.replace(vacio, `<div id="root">${render(p.ruta)}</div>`)
  const carpeta = `${raiz}dist${p.ruta}`
  mkdirSync(carpeta, { recursive: true })
  writeFileSync(`${carpeta}/index.html`, pagina)
}
rmSync(salida, { recursive: true, force: true })

// El sitemap (public/sitemap.xml, copiado a dist/) lista el inicio y exactamente estas páginas.
const sitemap = readFileSync(`${raiz}public/sitemap.xml`, 'utf8')
const enSitemap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()
const esperadas = [urlPublica('/'), ...PAGINAS_PUBLICAS.map((p) => urlPublica(p.ruta))].sort()
if (JSON.stringify(enSitemap) !== JSON.stringify(esperadas))
  throw new Error(`public/sitemap.xml no coincide con src/lib/paginasPublicas.ts.\nSitemap: ${enSitemap.join(', ')}\nEsperadas: ${esperadas.join(', ')}`)

writeFileSync(indice, html.replace(vacio, `<div id="root">${estatico}</div>`))
const kb = (Buffer.byteLength(estatico) / 1024).toFixed(1)
console.log(`Inicio público prerenderizado en dist/index.html (${kb} KB de HTML) y ${PAGINAS_PUBLICAS.length} páginas públicas con dirección propia.`)
