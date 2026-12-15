// Mensaje 56: comprueba sobre dist/ (después de `npm run build`) que las preguntas frecuentes del inicio estén en el
// HTML prerenderizado (sin ejecutar JavaScript) y que el nodo FAQPage del JSON-LD sea JSON válido, esté enlazado al
// grafo del Mensaje 55 y repita palabra por palabra las preguntas y respuestas visibles.
// Uso: npm run build && node scripts/prueba-mensaje-56.mjs
import { readFileSync } from 'node:fs'

const dist = new URL('../dist/', import.meta.url)
const html = readFileSync(new URL('index.html', dist), 'utf8')
let fallas = 0
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fallas++ }

/** Texto exacto pedido en el Mensaje 56, con la respuesta 2 del Mensaje 57 (ajuste del 12 dic) y las 1 y 4 del Mensaje 71 (solo campus virtual) (la fuente para las dos copias: la visible y la del JSON-LD). */
const ESPERADAS = [
  ['¿Qué es EDUGRID?', 'EDUGRID es una plataforma mexicana de gestión escolar en línea. Reúne en un solo lugar el control escolar: alumnado, docentes, calificaciones, pagos y comunicación con las familias, con el campus virtual como módulo opcional.'],
  ['¿Para qué escuelas es EDUGRID?', 'Para escuelas en México, públicas y privadas, desde educación inicial hasta educación superior: maternal, kínder, primaria, secundaria, preparatoria y universidad. Cada escuela trabaja en su propio espacio, con sus roles de dirección, docentes, estudiantes y familias.'],
  ['¿EDUGRID es el mismo proyecto que otros llamados EduGrid?', 'No. EDUGRID, en edugrid.mx, es una plataforma mexicana independiente de gestión escolar. No está afiliada a otros proyectos o empresas con nombres parecidos en otros países.'],
  ['¿EDUGRID incluye campus virtual?', 'Sí, como módulo opcional: el campus virtual reúne cursos con materiales, tareas y calificaciones para que la escuela también exista en línea. Solo entra el alumnado y el personal dado de alta por la propia escuela.'],
  ['¿Cómo empiezo a usar EDUGRID en mi escuela?', 'Puedes registrar tu escuela desde esta página y conocer la plataforma con tus propios grupos. La migración de tus datos desde Excel está incluida en la implementación.'],
]

const entidades = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" }
const texto = (s) => s.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#x27|#39);/g, (e) => entidades[e]).trim()

// 1. HTML prerenderizado: la sección, su h2 y cada pregunta como h3 con su respuesta en <p>.
const inicio = html.indexOf('data-inicio-estatico')
ok(inicio > 0, 'el inicio sigue prerenderizado')
// Mensaje 64: las preguntas terminan donde empieza la tarjeta de contacto (que también lleva h3 + p).
const seccion = html.slice(html.indexOf('data-inicio-preguntas'), html.indexOf('data-inicio-contacto', html.indexOf('data-inicio-preguntas')))
ok(html.indexOf('data-inicio-preguntas') > inicio, 'la sección de preguntas está dentro del HTML prerenderizado')
ok(html.indexOf('data-inicio-preguntas') < html.indexOf('data-pie-publico'), 'la sección va antes del pie de página')
ok(/<h2 id="inicio-preguntas"[^>]*>Preguntas frecuentes<\/h2>/.test(seccion), 'h2 «Preguntas frecuentes»')
const visibles = [...seccion.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => [texto(m[1]), texto(m[2])])
ok(visibles.length === 5, `${visibles.length} preguntas visibles`)
ESPERADAS.forEach(([p, r], i) => {
  ok(visibles[i]?.[0] === p, `visible ${i + 1}: ${p}`)
  ok(visibles[i]?.[1] === r, `  respuesta ${i + 1} con el texto exacto`)
})
ok(!/\$\s?\d/.test(seccion), 'sin precios en la sección')

// 2. JSON-LD: JSON válido, FAQPage enlazado al grafo y verbatim con lo visible.
let ld = null
try {
  ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  ok(true, 'JSON-LD es JSON válido')
} catch (e) {
  ok(false, `JSON-LD inválido: ${e.message}`)
}
const grafo = ld?.['@graph'] ?? []
const faq = grafo.filter((n) => n['@type'] === 'FAQPage')
ok(faq.length === 1, 'un solo nodo FAQPage')
const f = faq[0] ?? {}
ok(f['@id'] === 'https://edugrid.mx/#preguntas-frecuentes', 'FAQPage con @id')
const ids = new Set(grafo.map((n) => n['@id']))
for (const campo of ['isPartOf', 'about', 'publisher']) ok(ids.has(f[campo]?.['@id']), `FAQPage.${campo} → ${f[campo]?.['@id']} (existe en el grafo)`)
const preguntas = f.mainEntity ?? []
ok(preguntas.length === 5, `FAQPage trae ${preguntas.length} preguntas`)
preguntas.forEach((q, i) => {
  ok(q['@type'] === 'Question' && q.acceptedAnswer?.['@type'] === 'Answer', `Question/Answer ${i + 1}`)
  ok(q.name === visibles[i]?.[0] && q.name === ESPERADAS[i][0], `  pregunta ${i + 1} idéntica a la visible`)
  ok(q.acceptedAnswer?.text === visibles[i]?.[1] && q.acceptedAnswer?.text === ESPERADAS[i][1], `  respuesta ${i + 1} idéntica a la visible`)
})
for (const tipo of ['Organization', 'WebSite', 'WebPage', 'SoftwareApplication'])
  ok(grafo.some((n) => n['@type'] === tipo), `${tipo} del Mensaje 55 sigue en el grafo`)

console.log(fallas ? `\n${fallas} comprobaciones fallaron` : '\nTodo bien')
process.exit(fallas ? 1 : 0)
