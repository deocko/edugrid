// Mensaje 79: aviso de Search Console «Duplicada: Google ha elegido una versión canónica diferente a la del usuario».
// Comprobaciones sin servidor (parte de `npm run prueba:api`; con PRUEBA_DIST=1, después de `npm run build`, exige dist/):
//   1. Sitemap: 13 URL, https://edugrid.mx, con diagonal final, sin www ni http; lastmod de /preguntas-frecuentes/.
//   2. public/tema.js ya no redirige por JavaScript (location.replace/assign/href) a la portada.
//   3. /preguntas-frecuentes tiene contenido propio: introducción y cada respuesta ampliada, sin precios, contacto,
//      ® ni promesas de Google; la portada conserva su versión corta.
//   4. (Con dist/) Cada URL del sitemap declara su canónica propia (una sola, absoluta, con diagonal final) y og:url igual;
//      /preguntas-frecuentes/ ya no es idéntica a la sección de la portada y su FAQPage = texto visible.
//      TABLA=1 imprime la tabla de canónicas.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { textosDe } from '../src/lib/idioma'
import { PAGINAS_PUBLICAS, preguntasCompletas, urlPublica } from '../src/lib/paginasPublicas'

let n = 0
const paso = (m: string) => console.log(`✓ M79 ${++n}. ${m}`)
const raiz = `${process.cwd()}/`
const leer = (ruta: string) => readFileSync(`${raiz}${ruta}`, 'utf8')
const es = textosDe('es')
const en = textosDe('en')

// 1. Sitemap
const sitemap = leer('public/sitemap.xml')
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
assert.equal(locs.length, 13, `el sitemap lista ${locs.length} URL (se esperan 13)`)
assert.deepEqual(locs, [urlPublica('/'), ...PAGINAS_PUBLICAS.map((p) => urlPublica(p.ruta))])
for (const u of locs) {
  assert.match(u, /^https:\/\/edugrid\.mx\/([a-z0-9-]+\/)*$/, `URL del sitemap sin https, con www o sin diagonal final: ${u}`)
}
const lastmod = sitemap.match(/<loc>https:\/\/edugrid\.mx\/preguntas-frecuentes\/<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/)?.[1]
assert.equal(lastmod, '2026-12-21', 'lastmod de /preguntas-frecuentes/ = fecha del cambio')
paso('sitemap: 13 URL https://edugrid.mx/… con diagonal final, sin www ni http; /preguntas-frecuentes/ con lastmod 2026-12-21')

// 2. Sin redirección por JavaScript a la portada
{
  const sinComentarios = leer('public/tema.js').replace(/^\s*\/\/.*$/gm, '')
  assert.ok(!/location\.(replace|assign)\s*\(|location\.href\s*=|window\.location\s*=/.test(sinComentarios), 'tema.js no redirige con location.*')
  assert.match(sinComentarios, /history\.replaceState\(/, 'tema.js solo reescribe la barra de direcciones')
  paso('public/tema.js abre la pantalla de cada página sin redirigir a la portada (history.replaceState)')
}

// 3. Contenido propio de /preguntas-frecuentes
const PROHIBIDO = /\$\s?\d|\bMXN\b|\d+\s?%|®|@[a-z0-9-]+\.|whatsapp|tel[eé]fono|\bphone\b|correo de contacto|contáctanos|contact us|indexa|Google|garantiza|guarantee|ilimitad|unlimited/i
for (const t of [es, en]) {
  const P = t.inicio.preguntasPagina
  assert.equal(P.detalle.length, t.inicio.preguntas.length, 'una ampliación por pregunta')
  assert.ok(P.intro.length >= 120, 'introducción propia')
  for (const d of [P.intro, ...P.detalle]) {
    assert.ok(d.length >= 80, `ampliación demasiado corta: ${d}`)
    assert.ok(!PROHIBIDO.test(d), `la página inventaría precio, contacto o promesa: «${d.match(PROHIBIDO)?.[0]}» en ${d}`)
  }
  for (const [i, p] of t.inicio.preguntas.entries()) assert.ok(!p.respuesta.includes(P.detalle[i]) && !P.detalle[i].includes(p.respuesta), 'la ampliación no repite la respuesta corta')
}
// Hechos que la página debe cubrir (ya dichos en el sitio): módulos, niveles, campus opcional, registro, Excel, prueba.
const completo = JSON.stringify(es.inicio.preguntasPagina)
for (const hecho of ['Académico', 'Alumnado', 'Asistencia', 'Administración', 'niveles que atiende', 'campus virtual', '4 pasos', 'Excel', 'incluida en la implementación', '30 días de prueba gratis, sin tarjeta', 'demostración con datos de ejemplo'])
  assert.ok(completo.includes(hecho), `la página de preguntas frecuentes no menciona «${hecho}»`)
// Cada hecho sale de un texto que el sitio ya publica.
// (Precios trae funciones: se revisa su archivo fuente, que es lo que se publica.)
const publicado = JSON.stringify([es.inicio, es.quienes, es.registro]) + leer('src/lib/idiomaPrecios.ts')
for (const fuente of ['30 días de prueba gratis, sin tarjeta', 'Incluida en la implementación', 'el mismo precio solo o junto con la gestión escolar', 'entregan en línea', 'nombre.edugrid.mx', 'Escuela', 'Cargar datos', 'Resumen'])
  assert.ok(publicado.includes(fuente), `el sitio ya no publica «${fuente}»: revisar la ampliación que lo usa`)
const componente = leer('src/pages/publico/PreguntasFrecuentes.tsx')
assert.match(componente, /completa && I\.preguntasPagina\.detalle\[i\]/, 'las ampliaciones solo van en la versión completa')
assert.match(leer('src/pages/PreguntasFrecuentesPagina.tsx'), /<PreguntasFrecuentes titulo="h1" completa \/>/)
assert.match(leer('src/pages/Inicio.tsx'), /<PreguntasFrecuentes \/>|<PreguntasFrecuentes\s*\/>/, 'la portada usa la versión corta')
paso('/preguntas-frecuentes: introducción y 5 respuestas ampliadas (es/en) con hechos ya publicados, sin precios, contacto, ® ni promesas')

// 4. HTML generado
const hayDist = existsSync(`${raiz}dist/preguntas-frecuentes/index.html`)
if (!hayDist) {
  assert.ok(!process.env.PRUEBA_DIST, 'PRUEBA_DIST=1 pide dist/: corre antes `npm run build`')
  console.log('· M79: sin dist/ (corre `npm run build` para revisar también las canónicas generadas)')
} else {
  const html = (u: string) => leer(u === urlPublica('/') ? 'dist/index.html' : `dist${new URL(u).pathname}index.html`)
  const tabla: string[] = []
  for (const u of locs) {
    const h = html(u)
    const canon = [...h.matchAll(/<link[^>]*rel="canonical"[^>]*>/g)].map((m) => m[0].match(/href="([^"]*)"/)?.[1])
    assert.equal(canon.length, 1, `${u}: ${canon.length} canonical`)
    assert.equal(canon[0], u, `${u}: canonical ${canon[0]}`)
    assert.equal(h.match(/<meta property="og:url" content="([^"]*)"/)?.[1], u, `${u}: og:url`)
    assert.ok(!/<meta[^>]*name="robots"[^>]*noindex/i.test(h), `${u}: noindex`)
    const grafo = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}')['@graph'] as Record<string, unknown>[]
    const pagina = grafo.find((x) => /Page$/.test(String(x['@type'])) && x['@type'] !== 'FAQPage')
    if (u !== urlPublica('/')) assert.equal(pagina?.url, u, `${u}: WebPage.url`)
    tabla.push(`| ${u} | ${canon[0]} | ${canon[0] === u ? 'propia' : 'OTRA'} |`)
  }
  if (process.env.TABLA) console.log(['| URL del sitemap | canonical servida | |', '|---|---|---|', ...tabla].join('\n'))
  paso(`dist/: las ${locs.length} URL del sitemap declaran una sola canonical, la propia, con og:url igual y sin noindex`)

  const seccion = (h: string) => {
    const i = h.indexOf('data-inicio-preguntas')
    const f = h.indexOf('data-inicio-contacto', i)
    assert.ok(i > 0 && f > i, 'sección de preguntas frecuentes en el HTML')
    return h.slice(h.lastIndexOf('<section', i), f).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const enInicio = seccion(html(urlPublica('/')))
  const enPagina = seccion(html(urlPublica('/preguntas-frecuentes')))
  assert.notEqual(enPagina, enInicio, '/preguntas-frecuentes/ idéntica a la sección de la portada')
  assert.ok(enPagina.length > enInicio.length * 1.8, `la página (${enPagina.length}) debe ser bastante más completa que la sección (${enInicio.length})`)
  assert.ok(!enInicio.includes(es.inicio.preguntasPagina.intro) && !es.inicio.preguntasPagina.detalle.some((d) => enInicio.includes(d)), 'la portada no cambia su sección corta')
  const faq = JSON.parse(html(urlPublica('/preguntas-frecuentes')).match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}')['@graph'].find(
    (x: Record<string, unknown>) => x['@type'] === 'FAQPage',
  )
  assert.deepEqual(
    faq.mainEntity.map((q: { name: string; acceptedAnswer: { text: string } }) => ({ pregunta: q.name, respuesta: q.acceptedAnswer.text })),
    preguntasCompletas(),
    'FAQPage de la página = respuestas completas',
  )
  for (const [i, p] of es.inicio.preguntas.entries()) {
    assert.ok(enPagina.includes(p.respuesta) && enPagina.includes(es.inicio.preguntasPagina.detalle[i]), `pregunta ${i + 1}: texto visible = marcado`)
  }
  paso(`dist/: /preguntas-frecuentes/ distinta de la sección de la portada (${enPagina.length} vs ${enInicio.length} caracteres) y su FAQPage igual al texto visible`)
}
