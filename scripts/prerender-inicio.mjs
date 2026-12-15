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
const { PAGINAS_PUBLICAS, urlPublica } = await import(pathToFileURL(`${salida}/paginas.mjs`).href)
const estatico = render()

const html = readFileSync(indice, 'utf8')
const vacio = '<div id="root"></div>'
if (!html.includes(vacio)) throw new Error('dist/index.html no trae <div id="root"></div> vacío; ¿ya se prerenderizó?')

// Mensaje 71: una página real por cada ruta pública (dist/precios/index.html…), con su título, descripción y
// canonical, y la pantalla ya escrita. La marca <meta name="edugrid-ruta"> le dice a public/tema.js a qué pantalla
// de la app (#/precios) mandar a quien la abre. Sin el JSON-LD del inicio: sus preguntas frecuentes solo están ahí.
const atributo = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const reemplazar = (texto, patron, nuevo, que) => {
  if (!patron.test(texto)) throw new Error(`dist/index.html no trae ${que}`)
  return texto.replace(patron, nuevo)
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
