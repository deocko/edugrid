// Mensaje 82: el nombre personal del dueño (nombre o apellidos, juntos o sueltos) no aparece en nada público, y los
// textos comerciales no prometen horario de soporte, seguridad absoluta ni validez oficial. Sin servidor.
// Uso: parte de `npm run prueba:api`. Con PRUEBA_DIST=1 (después de `npm run build`) revisa también todo dist/, que es
// lo que se sirve: las páginas prerenderizadas del sitemap, el JavaScript, el manifiesto y los bytes de las imágenes.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { textosDe } from '../src/lib/idioma'
import { PAGINAS_PUBLICAS } from '../src/lib/paginasPublicas'

let n = 0
const paso = (m: string) => console.log(`✓ M82 ${++n}. ${m}`)
const raiz = process.cwd()

/** Más estricta que la del Mensaje 78: también el nombre de pila solo. Letras con acento cuentan como parte de la palabra. */
const NOMBRE = /(?<![\p{L}\p{N}_])(diego|d[aá]vila|ju[aá]rez)(?![\p{L}\p{N}_])/iu
/** Entidades HTML y escapes de JavaScript a letras, para que «D&aacute;vila» o «D\u00e1vila» no se escapen. */
const legible = (s: string) =>
  s
    .replace(/&aacute;/gi, 'á')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_m, u: string, x: string) => String.fromCharCode(parseInt(u ?? x, 16)))
    .normalize('NFC')
const sinNombre = (contenido: string, donde: string) => {
  const m = legible(contenido).match(NOMBRE)
  assert.ok(!m, `${donde} trae el nombre personal: «${m?.[0]}»`)
}

const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const ruta = join(dir, f)
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta]
  })
const corta = (f: string) => f.slice(raiz.length + 1)
/** Los comentarios del código no llegan al navegador. */
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/(^|[\s;,{}()])\/\/ .*$/gm, '$1')
const cadenas = (v: unknown) => JSON.stringify(v, (_k, x: unknown) => (typeof x === 'function' ? String(x) : x))

// 0. La prueba sí detecta lo que busca (y no palabras que solo lo contienen).
for (const malo of ['© 2026 Diego', 'DÁVILA', 'Juarez', 'D&aacute;vila', 'Ju\\u00e1rez', '"autor":"diego"']) assert.throws(() => sinNombre(malo, 'control'), `no detecta «${malo}»`)
for (const bueno of ['© 2026 EDUGRID', 'Diegoberto', 'código']) sinNombre(bueno, 'control')
paso('la búsqueda detecta el nombre y los apellidos sueltos, con o sin acentos, entidades o escapes')

// 1. Textos en español e inglés.
for (const idioma of ['es', 'en'] as const) sinNombre(cadenas(textosDe(idioma)), `textos (${idioma})`)
paso('textos en español e inglés sin el nombre')

// 2. Lo que se sirve tal cual (metadatos, Open Graph, JSON-LD, manifiesto, robots, sitemap, SVG) y las páginas públicas.
const TEXTO = /\.(html|json|webmanifest|txt|xml|svg|js|mjs|css)$/i
const servidos = [join(raiz, 'index.html'), ...archivos(join(raiz, 'public')).filter((f) => TEXTO.test(f))]
for (const f of servidos) sinNombre(readFileSync(f, 'utf8'), corta(f))
for (const p of PAGINAS_PUBLICAS) sinNombre(cadenas(p), `metadatos de ${p.ruta}`)
paso(`${servidos.length} archivos servidos tal cual y ${PAGINAS_PUBLICAS.length} páginas públicas sin el nombre`)

// 3. Código de la app y del servidor (textos alternativos, plantillas de Excel, datos de la demo, correos), sin comentarios.
const fuentes = ['src', 'api'].flatMap((d) => archivos(join(raiz, d))).filter((f) => /\.(tsx?|json|css)$/.test(f))
for (const f of fuentes) {
  const s = readFileSync(f, 'utf8')
  sinNombre(f.endsWith('.json') ? s : sinComentarios(s), corta(f))
}
paso(`${fuentes.length} archivos de src/ y api/ sin el nombre fuera de comentarios`)

// 4. Textos comerciales: sin horario de soporte, seguridad absoluta ni validez oficial. Los legales no se revisan aquí.
const PROMESAS =
  /24\s*[/x×]\s*7|24 horas|las 24 h|365 d[ií]as|soporte (t[eé]cnico )?(permanente|inmediato|ilimitado|siempre|todo el d[ií]a)|24 hours|around the clock|round-the-clock|(unlimited|instant|always-on) support|100\s?%\s?(segur|secure|safe|confiable)|totalmente segur|completamente segur|seguridad (total|absoluta|garantizada)|invulnerable|inviolable|(completely|totally|fully) (secure|safe)|validez oficial|reconocimiento oficial|avalad[oa]s? por la SEP|certificad[oa]s? por|officially (valid|recognized)|garantizamos|garantizad[oa]|guaranteed/i
for (const malo of ['Soporte 24/7', '24/7 support', 'Atención las 24 horas', 'Datos 100 % seguros', 'Boletas con validez oficial']) assert.match(malo, PROMESAS)
const indice = readFileSync(join(raiz, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
const comerciales: [string, string][] = [
  ['index.html', indice],
  ['manifiesto', readFileSync(join(raiz, 'public/manifest.webmanifest'), 'utf8')],
  ['páginas públicas', cadenas(PAGINAS_PUBLICAS)],
]
for (const idioma of ['es', 'en'] as const) {
  const { layout, inicio, quienes, precios, demo, login, registro } = textosDe(idioma)
  comerciales.push([`textos comerciales (${idioma})`, cadenas({ layout, inicio, quienes, precios, demo, login, registro })])
}
for (const [donde, s] of comerciales) assert.ok(!PROMESAS.test(s), `${donde} promete «${s.match(PROMESAS)?.[0]}»`)
paso('textos comerciales sin «24/7», horarios de soporte, seguridad absoluta ni validez oficial')

// 5. La asistencia es del alumnado: no se anuncia control de asistencia del personal, que la plataforma no tiene.
assert.equal(textosDe('es').inicio.modulos.asistencia.descripcion, 'Control y registro de la asistencia escolar del alumnado en tiempo real.')
assert.ok(!/staff/i.test(textosDe('en').inicio.modulos.asistencia.descripcion))
paso('Asistencia describe lo que hace: la asistencia del alumnado')

// 6. Con PRUEBA_DIST=1: todo lo que se publica.
if (process.env.PRUEBA_DIST === '1') {
  const dist = join(raiz, 'dist')
  assert.ok(existsSync(dist), 'falta dist/: corre npm run build')
  const publicados = archivos(dist)
  for (const f of publicados.filter((x) => TEXTO.test(x))) sinNombre(readFileSync(f, 'utf8'), corta(f))
  // Imágenes: solo sus metadatos de texto (EXIF, XMP), que se ven como bytes; nombre completo o apellidos para no chocar con ruido binario.
  const imagenes = publicados.filter((f) => /\.(png|jpe?g|webp|ico)$/i.test(f))
  for (const f of imagenes) {
    const b = readFileSync(f)
    for (const s of [b.toString('latin1'), b.toString('utf8')]) assert.ok(!/Diego Alonso|D[aá]vila|Ju[aá]rez/i.test(s), `${corta(f)} trae el nombre en sus metadatos`)
  }
  const paginas = ['/', ...PAGINAS_PUBLICAS.map((p) => p.ruta)]
  for (const ruta of paginas) {
    const html = readFileSync(join(dist, ruta, 'index.html'), 'utf8')
    sinNombre(html, `página servida ${ruta}`)
    if (!/^\/(terminos|aviso-privacidad|acuerdo-tratamiento-datos|licencia-uso|accesibilidad)$/.test(ruta)) {
      const visible = html.replace(/<!--[\s\S]*?-->/g, '')
      assert.ok(!PROMESAS.test(visible), `página servida ${ruta} promete «${visible.match(PROMESAS)?.[0]}»`)
    }
  }
  assert.equal(paginas.length, 13, 'las 13 URL del sitemap')
  assert.match(readFileSync(join(dist, 'index.html'), 'utf8'), /© \d{4} EDUGRID/)
  paso(`${publicados.length} archivos de dist/ y las ${paginas.length} páginas del sitemap sin el nombre ni promesas de más`)
}
