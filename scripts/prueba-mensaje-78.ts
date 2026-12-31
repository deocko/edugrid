// Mensaje 78: el nombre personal del dueño ya no aparece en el sitio público; el pie dice «© <año> EDUGRID».
// Su nombre solo va en contratos y documentos formales (paquete legal), nunca en el sitio. Sin servidor.
// Uso: parte de `npm run prueba:api`. Con PRUEBA_DIST=1 (después de `npm run build`) revisa también todo dist/.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { textosDe } from '../src/lib/idioma'

let n = 0
const paso = (m: string) => console.log(`✓ M78 ${++n}. ${m}`)
const raiz = process.cwd()

/** Nombre completo del dueño y sus variantes (con o sin acentos, apellidos sueltos, iniciales). */
const NOMBRE = /Diego\s+Alonso|Alonso\s+D[aá]vila|D[aá]vila\s+Ju[aá]rez|D[aá]vila|Ju[aá]rez|\bD\.\s?A\.\s?D\.\s?J\b|\bDADJ\b/i

// 1. Pie: «© <año> EDUGRID» en español e inglés, sin ®.
for (const idioma of ['es', 'en'] as const) {
  const derechos = textosDe(idioma).inicio.derechos(2026)
  assert.equal(derechos, '© 2026 EDUGRID', `pie en ${idioma}`)
}
paso('pie «© 2026 EDUGRID» en español e inglés')

// 2. Ningún texto de la app (todas las cadenas de idioma) trae el nombre.
for (const idioma of ['es', 'en'] as const) {
  const todo = JSON.stringify(textosDe(idioma), (_k, v) => (typeof v === 'function' ? String(v) : v))
  assert.ok(!NOMBRE.test(todo), `textos (${idioma}) con el nombre: ${todo.match(NOMBRE)?.[0]}`)
}
paso('textos de la app en español e inglés sin el nombre del dueño')

// 3. Lo que se sirve tal cual: index.html (metadatos, Open Graph, JSON-LD) y todo public/ de texto (manifiesto, robots, sitemap, SVG).
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const ruta = join(dir, f)
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta]
  })
const TEXTO = /\.(html|json|webmanifest|txt|xml|svg|js|mjs|css|ico)$/i
const servidos = ['index.html', ...archivos(join(raiz, 'public')).map((f) => f.slice(raiz.length + 1))]
for (const f of servidos) {
  const contenido = readFileSync(join(raiz, f)).toString('latin1') + readFileSync(join(raiz, f), 'utf8')
  assert.ok(!NOMBRE.test(contenido), `${f} trae el nombre del dueño`)
}
paso(`${servidos.length} archivos servidos (index.html y public/, incluidas imágenes como bytes) sin el nombre`)

// 4. Código fuente de la app: fuera de comentarios no aparece el nombre (lo que sí llega al navegador).
const fuentes = archivos(join(raiz, 'src')).filter((f) => /\.(tsx?|json|css)$/.test(f))
for (const f of fuentes) {
  const sinComentarios = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  assert.ok(!NOMBRE.test(sinComentarios), `${f.slice(raiz.length + 1)} trae el nombre del dueño`)
}
paso(`${fuentes.length} archivos de src/ sin el nombre fuera de comentarios`)

// 5. Datos estructurados: el titular, si hay, es EDUGRID; no hay persona como autor ni razón social inventada.
const indice = readFileSync(join(raiz, 'index.html'), 'utf8')
for (const bloque of indice.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
  const json = bloque[1]
  assert.ok(!/"@type"\s*:\s*"Person"/.test(json), 'JSON-LD con una persona')
  assert.ok(!/"legalName"/.test(json), 'JSON-LD con razón social inventada')
}
assert.ok(!/<meta name="author"/i.test(indice) || /<meta name="author" content="EDUGRID"/i.test(indice), 'meta author distinto de EDUGRID')
paso('JSON-LD sin persona ni razón social; meta author, si existe, es EDUGRID')

// 6. Con PRUEBA_DIST=1: el HTML prerenderizado y todo dist/ (lo que se publica) sin el nombre y con el pie nuevo.
if (process.env.PRUEBA_DIST === '1') {
  const dist = join(raiz, 'dist')
  assert.ok(existsSync(dist), 'falta dist/: corre npm run build')
  const publicados = archivos(dist).filter((f) => TEXTO.test(f) || /\.(png|jpe?g|webp)$/i.test(f))
  for (const f of publicados) {
    const buf = readFileSync(f)
    assert.ok(!NOMBRE.test(buf.toString('utf8')) && !NOMBRE.test(buf.toString('latin1')), `${f.slice(raiz.length + 1)} trae el nombre del dueño`)
  }
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  assert.match(html, /© \d{4} EDUGRID/, 'el inicio prerenderizado no trae «© <año> EDUGRID»')
  paso(`${publicados.length} archivos de dist/ sin el nombre; inicio prerenderizado con «© <año> EDUGRID»`)
}
