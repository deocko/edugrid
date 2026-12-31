// Mensaje 75: que Google y su Visión general con IA sepan quién es EDUGRID. Comprobaciones sin navegador
// (parte de `npm run prueba:api`; tras `npm run build` revisa también las páginas ya generadas en dist/).
//   1. Definición única: la misma, palabra por palabra, en «Quiénes somos», en la respuesta a «¿Qué es EDUGRID?» y en
//      los datos estructurados (Organization, WebSite y FAQPage).
//   2. Organization y WebSite: nombre, alternateName «EDUGRID México», url, logo oficial, areaServed México, sin sameAs
//      inventados.
//   3. Sin ®, sin datos de contacto, sin «escuelas privadas» a secas y sin promesas de seguridad absoluta ni de validez
//      oficial; lema intacto.
//   4. Favicon cuadrado en la raíz del dominio, en múltiplos de 48 px, idéntico al símbolo oficial y declarado en el HTML.
//   5. «Quiénes somos» enlazada desde el pie y el sitemap, con título y descripción propios.
//   6. (Con dist/) Páginas generadas: texto visible = marcado, AboutPage, FAQPage. PRUEBA_DIST=1 exige dist/.
//      EVIDENCIA=/ruta/archivo.json guarda ahí los datos estructurados generados de cada página.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { DEFINICION_EDUGRID, DEFINICION_EDUGRID_EN, textosDe } from '../src/lib/idioma'
import { PAGINAS_PUBLICAS, urlPublica } from '../src/lib/paginasPublicas'

let n = 0
const paso = (m: string) => console.log(`✓ M75 ${++n}. ${m}`)
const raiz = `${process.cwd()}/`
const leer = (ruta: string) => readFileSync(`${raiz}${ruta}`)
const texto = (ruta: string) => leer(ruta).toString('utf8')

const DEF = 'EDUGRID es una plataforma mexicana de gestión escolar en línea para escuelas en México, públicas y privadas, de educación inicial a superior.'
const LEMA = 'La gestión escolar, en un solo lugar.'
const es = textosDe('es')
const en = textosDe('en')

type Nodo = Record<string, unknown>
const grafoDe = (html: string): Nodo[] => {
  const bloques = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  assert.equal(bloques.length, 1, 'un solo bloque JSON-LD por página')
  return JSON.parse(bloques[0][1])['@graph'] as Nodo[]
}
const de = (grafo: Nodo[], tipo: string) => {
  const nodo = grafo.find((x) => x['@type'] === tipo)
  assert.ok(nodo, `el grafo trae ${tipo}`)
  return nodo
}
const respuestaQueEs = (faq: Nodo) => {
  const q = (faq.mainEntity as Nodo[]).find((x) => x.name === '¿Qué es EDUGRID?')
  assert.ok(q, 'FAQPage trae «¿Qué es EDUGRID?»')
  return (q.acceptedAnswer as Nodo).text
}
/** Ancho y alto de un PNG (cabecera IHDR). */
const medidas = (datos: Buffer) => {
  assert.equal(datos.subarray(1, 4).toString('ascii'), 'PNG')
  return [datos.readUInt32BE(16), datos.readUInt32BE(20)]
}

// 1. Definición única
{
  assert.equal(DEFINICION_EDUGRID, DEF, 'DEFINICION_EDUGRID es el texto pedido')
  assert.equal(es.quienes.definicion, DEF, '«Quiénes somos» usa la definición')
  assert.equal(en.quienes.definicion, DEFINICION_EDUGRID_EN)
  assert.equal(es.inicio.preguntas.find((p) => p.pregunta === '¿Qué es EDUGRID?')?.respuesta, DEF, 'FAQ visible = definición')
  assert.equal(en.inicio.preguntas.find((p) => p.pregunta === 'What is EDUGRID?')?.respuesta, DEFINICION_EDUGRID_EN)
  const grafo = grafoDe(texto('index.html'))
  assert.equal(de(grafo, 'Organization').description, DEF, 'Organization.description = definición')
  assert.equal(de(grafo, 'WebSite').description, DEF, 'WebSite.description = definición')
  assert.equal(respuestaQueEs(de(grafo, 'FAQPage')), DEF, 'FAQPage «¿Qué es EDUGRID?» = definición')
  assert.equal(PAGINAS_PUBLICAS.find((p) => p.ruta === '/quienes-somos')?.descripcion, DEF, 'meta description de /quienes-somos')
  paso(`definición única idéntica en Quiénes somos, FAQ, Organization, WebSite y FAQPage: «${DEF}»`)
}

// 2. Organization y WebSite
{
  const grafo = grafoDe(texto('index.html'))
  const org = de(grafo, 'Organization')
  const sitio = de(grafo, 'WebSite')
  for (const nodo of [org, sitio]) {
    assert.equal(nodo.name, 'EDUGRID')
    assert.equal(nodo.alternateName, 'EDUGRID México')
    assert.equal(nodo.url, 'https://edugrid.mx/')
  }
  assert.equal(org['@id'], 'https://edugrid.mx/#organizacion')
  assert.deepEqual((sitio.publisher as Nodo)['@id'], org['@id'], 'WebSite publicado por la organización')
  assert.deepEqual(org.areaServed, { '@type': 'Country', name: 'México' })
  assert.equal(org.slogan, LEMA)
  // Todavía no hay perfiles oficiales: nada de sameAs. Cuando existan, cada uno debe ser una URL https real.
  if ('sameAs' in org) for (const u of org.sameAs as string[]) assert.match(u, /^https:\/\/[^\s]+$/)
  else assert.ok(!('sameAs' in sitio))
  const logo = org.logo as Nodo
  assert.equal(logo.url, 'https://edugrid.mx/marca/edugrid-logo-600x600.png')
  const png = leer('public/marca/edugrid-logo-600x600.png')
  assert.deepEqual(medidas(png), [600, 600], 'logo cuadrado de 600 px (Google pide ≥ 112 px)')
  assert.deepEqual([logo.width, logo.height], [600, 600])
  assert.equal(png[25], 2, 'logo opaco (RGB) sobre blanco, como Google lo muestra')
  assert.ok(texto('scripts/render-icons.mjs').includes("svg('logo.svg')"), 'el logo sale del SVG oficial public/logo.svg')
  paso(`Organization y WebSite: EDUGRID / «EDUGRID México», ${org.url}, logo ${logo.url}, areaServed México, ${'sameAs' in org ? 'sameAs oficiales' : 'sin sameAs (aún no hay perfiles oficiales)'}`)
}

// 3. Sin ®, sin contacto inventado, sin «escuelas privadas» a secas, sin promesas
{
  const fuentes = {
    'index.html': texto('index.html'),
    'QuienesSomos.tsx': texto('src/pages/QuienesSomos.tsx'),
    'quienes (es)': JSON.stringify(es.quienes),
    'quienes (en)': JSON.stringify(en.quienes),
  }
  for (const [nombre, t] of Object.entries(fuentes)) {
    assert.ok(!/®|&reg;|\\u00ae/i.test(t), `${nombre}: sin ®`)
    assert.ok(!/escuelas privadas/i.test(t.replace(/escuelas públicas y privadas/gi, '')), `${nombre}: nunca «escuelas privadas» a secas`)
  }
  const pagina = fuentes['quienes (es)'] + fuentes['quienes (en)'] + JSON.stringify(grafoDe(fuentes['index.html']))
  assert.ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(pagina), 'sin correos')
  assert.ok(!/\+?52[\s-]?\d|tel[ée]fono|telephone|"email"|contactPoint|whatsapp|"address"|PostalAddress|streetAddress/i.test(pagina), 'sin teléfono, correo ni dirección')
  assert.ok(!/100\s*%\s*segur|totalmente segur|seguridad absoluta|nunca se pierde|invulnerable|validez oficial|reconocimiento oficial|RVOE|avalad|certificad/i.test(pagina), 'sin promesas de seguridad absoluta ni de validez oficial')
  assert.equal(es.layout.esloganAcceso, LEMA, 'lema intacto')
  paso('sin ®, sin correo/teléfono/dirección, sin «escuelas privadas» a secas, sin promesas de seguridad o validez oficial; lema intacto')
}

// 4. Favicon en la raíz
{
  const html = texto('index.html')
  const copias: [string, string, number][] = [
    ['favicon-48x48.png', 'icons/favicon-48.png', 48],
    ['favicon-96x96.png', 'icons/favicon-96.png', 96],
    ['favicon-144x144.png', 'icons/icon-144.png', 144],
    ['favicon-192x192.png', 'icons/icon-192.png', 192],
  ]
  for (const [archivo, original, lado] of copias) {
    const datos = leer(`public/${archivo}`)
    assert.deepEqual(medidas(datos), [lado, lado], `${archivo} cuadrado`)
    assert.equal(lado % 48, 0, `${archivo}: múltiplo de 48`)
    assert.ok(datos.equals(leer(`public/${original}`)), `${archivo} es el mismo ícono oficial que ${original} (sin recolorear)`)
    assert.ok(html.includes(`<link rel="icon" type="image/png" sizes="${lado}x${lado}" href="%BASE_URL%${archivo}" />`), `index.html declara ${archivo}`)
  }
  assert.ok(leer('public/favicon.svg').equals(leer('public/icons/icon.svg')), 'favicon.svg = icons/icon.svg')
  const primero = html.match(/<link rel="icon"[^>]*>/)?.[0] ?? ''
  assert.ok(primero.includes('favicon-48x48.png'), 'el primer favicon declarado es el de 48 px en la raíz')
  const ico = leer('public/favicon.ico')
  assert.ok(Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + 16 * i]).includes(48), 'favicon.ico con 48 px')
  paso('favicon cuadrado en la raíz: /favicon-48x48, 96x96, 144x144 y 192x192.png, /favicon.svg y /favicon.ico, idénticos al símbolo oficial')
}

// 5. Pie, sitemap y títulos
{
  const pie = texto('src/pages/publico/MarcoPublico.tsx')
  assert.ok(pie.includes('to="/quienes-somos"'), 'el pie enlaza «Quiénes somos»')
  assert.ok(texto('public/sitemap.xml').includes(`<loc>${urlPublica('/quienes-somos')}</loc>`), 'sitemap con /quienes-somos/')
  const p = PAGINAS_PUBLICAS.find((x) => x.ruta === '/quienes-somos')
  assert.equal(p?.titulo, 'Quiénes somos · EDUGRID')
  for (const archivo of ['src/App.tsx', 'src/prerender/inicio.tsx']) assert.ok(texto(archivo).includes('path="/quienes-somos"'), `${archivo}: ruta /quienes-somos`)
  const faq = PAGINAS_PUBLICAS.find((x) => x.ruta === '/preguntas-frecuentes')?.descripcion ?? ''
  assert.match(faq, /plataforma mexicana de gestión escolar en línea para escuelas en México, públicas y privadas/)
  paso(`«${p?.titulo}» en el pie y en el sitemap; descripción de preguntas frecuentes alineada con la definición`)
}

// 6. Páginas generadas (dist/)
const hayDist = existsSync(`${raiz}dist/quienes-somos/index.html`)
if (!hayDist) {
  assert.ok(!process.env.PRUEBA_DIST, 'PRUEBA_DIST=1 pide dist/: corre antes `npm run build`')
  console.log('· M75: sin dist/ (corre `npm run build` para revisar también las páginas generadas)')
} else {
  const evidencia: Record<string, unknown> = {}
  const visible = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<head>[\s\S]*?<\/head>/, '')
  const meta = (html: string, nombre: string) => html.match(new RegExp(`<meta name="${nombre}" content="([^"]*)"`))?.[1]
  const pagina = (ruta: string) => texto(ruta === '/' ? 'dist/index.html' : `dist${ruta}/index.html`)

  const inicio = pagina('/')
  const gInicio = grafoDe(inicio)
  assert.equal(respuestaQueEs(de(gInicio, 'FAQPage')), DEF)
  assert.ok(visible(inicio).includes(DEF), 'inicio: la definición se ve en las preguntas frecuentes')
  assert.ok(visible(inicio).includes('href="#/quienes-somos"'), 'inicio: el pie enlaza «Quiénes somos»')
  evidencia['https://edugrid.mx/'] = gInicio

  const quienes = pagina('/quienes-somos')
  assert.match(quienes, /<title>Quiénes somos · EDUGRID<\/title>/)
  assert.equal(meta(quienes, 'description'), DEF)
  assert.ok(quienes.includes('<link rel="canonical" href="https://edugrid.mx/quienes-somos/" />'))
  assert.ok(quienes.includes('<meta name="edugrid-ruta" content="/quienes-somos" />'))
  assert.ok(new RegExp(`data-definicion-unica[^>]*>${DEF.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}<`).test(quienes), 'la definición, primer párrafo visible')
  assert.ok(visible(quienes).includes(LEMA), 'Quiénes somos muestra el lema')
  const gQuienes = grafoDe(quienes)
  const about = de(gQuienes, 'AboutPage')
  assert.equal(about.url, 'https://edugrid.mx/quienes-somos/')
  assert.equal(about.description, DEF)
  assert.deepEqual(about.mainEntity, { '@id': 'https://edugrid.mx/#organizacion' })
  assert.equal(de(gQuienes, 'Organization').description, DEF)
  assert.equal(de(gQuienes, 'WebSite').description, DEF)
  evidencia['https://edugrid.mx/quienes-somos/'] = gQuienes

  const preguntas = pagina('/preguntas-frecuentes')
  const gPreguntas = grafoDe(preguntas)
  // Mensaje 79: en su propia página la respuesta está ampliada; empieza con la definición única, palabra por palabra.
  assert.ok(String(respuestaQueEs(de(gPreguntas, 'FAQPage'))).startsWith(`${DEF} `), 'FAQPage de la página: empieza con la definición')
  assert.ok(visible(preguntas).includes(`>${DEF}<`), 'la definición es un párrafo propio en la página')
  evidencia['https://edugrid.mx/preguntas-frecuentes/'] = gPreguntas

  for (const archivo of ['favicon.ico', 'favicon.svg', 'favicon-48x48.png', 'favicon-96x96.png', 'favicon-144x144.png', 'favicon-192x192.png', 'marca/edugrid-logo-600x600.png'])
    assert.ok(existsSync(`${raiz}dist/${archivo}`), `dist/${archivo}`)
  assert.ok(texto('dist/sitemap.xml').includes('<loc>https://edugrid.mx/quienes-somos/</loc>'))
  if (process.env.EVIDENCIA) writeFileSync(process.env.EVIDENCIA, `${JSON.stringify(evidencia, null, 2)}\n`)
  paso('dist/: /quienes-somos (AboutPage → Organization), inicio y /preguntas-frecuentes con texto visible = marcado; favicons y logo publicados')
}
