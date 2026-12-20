// Mensaje 77: la tarjeta «¿Aún tienes dudas?» ya no admite que falta un canal de contacto, no inventa uno,
// y su botón se lee centrado en celular con la flecha pegada al texto. Sin servidor.
// Uso: parte de `npm run prueba:api`. Con PRUEBA_DIST=1 (después de `npm run build`) revisa también el HTML prerenderizado.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { textosDe } from '../src/lib/idioma'

let n = 0
const paso = (m: string) => console.log(`✓ M77 ${++n}. ${m}`)
const es = textosDe('es')
const en = textosDe('en')
const leer = (ruta: string) => readFileSync(`${process.cwd()}/${ruta}`, 'utf8')

/** Frases que admiten la falta de canal de contacto (español e inglés). */
const ADMISION = /no tenemos un canal|canal de contacto directo|todav[ií]a no tenemos|mientras tanto|direct contact channel|do not have a (direct )?contact|in the meantime/i

// 1. Texto nuevo, exacto; título e icono se conservan.
assert.equal(es.inicio.contactoTexto, 'Consulta los precios completos o prueba EDUGRID 30 días gratis, sin tarjeta, con tus propios grupos.')
assert.equal(es.inicio.contactoTitulo, '¿Aún tienes dudas?')
assert.equal(es.inicio.contactoBoton, 'Ver precios y prueba gratuita')
assert.ok(!ADMISION.test(en.inicio.contactoTexto), 'la versión en inglés tampoco lo admite')
const componente = leer('src/pages/publico/PreguntasFrecuentes.tsx')
assert.match(componente, /<Icon name="correo" size=\{24\} \/>/, 'conserva el icono de la tarjeta')
paso('«¿Aún tienes dudas?» con el texto nuevo, en español e inglés')

// 2. Ningún texto público (inicio, preguntas, precios, quiénes somos, accesibilidad, JSON-LD) lo admite.
for (const t of [es, en]) {
  const publico = JSON.stringify([t.inicio, t.precios, t.layout, (t as unknown as Record<string, unknown>).accesibilidad])
  assert.ok(!ADMISION.test(publico), `texto público con admisión: ${publico.match(ADMISION)?.[0]}`)
}
const fuentesPublicas = ['index.html', 'src/pages/Inicio.tsx', 'src/pages/Precios.tsx', 'src/pages/Accesibilidad.tsx',
  ...readdirSync('src/pages/publico').map((f) => `src/pages/publico/${f}`)]
for (const f of fuentesPublicas) {
  // Los comentarios de código no se publican: solo se revisa lo que va entre comillas o en JSX.
  const sinComentarios = leer(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  assert.ok(!ADMISION.test(sinComentarios), `${f} admite que falta canal de contacto`)
}
paso(`${fuentesPublicas.length} archivos públicos y los textos públicos sin «no tenemos un canal» ni equivalentes`)

// 3. Sin datos de contacto inventados: el correo sigue vacío y no aparece teléfono, WhatsApp ni mailto fijo.
assert.match(componente, /const CORREO_CONTACTO = ''/)
for (const f of fuentesPublicas) assert.ok(!/wa\.me|whatsapp\.com|href="tel:|mailto:[a-z]/i.test(leer(f)), `${f} trae un contacto inventado`)
paso('sin correo, teléfono ni WhatsApp inventados')

// 4. Botón: texto centrado y equilibrado, la flecha pegada a la última palabra, 48 px de alto (≥ 44 px).
assert.match(componente, /min-h-12/)
assert.match(componente, /<span className="min-w-0 text-center text-balance">/)
assert.match(componente, /<span className="whitespace-nowrap">\s*\{texto\.slice\(texto\.lastIndexOf\(' '\) \+ 1\)\}\s*<Icon name="flecha"/)
paso('botón centrado, flecha unida al texto, área táctil de 48 px')

// 5. Con el sitio construido: el HTML prerenderizado ya trae el texto nuevo y no el viejo.
if (process.env.PRUEBA_DIST && existsSync('dist')) {
  const html: string[] = []
  const recorrer = (d: string) => {
    for (const f of readdirSync(d)) {
      const r = join(d, f)
      if (statSync(r).isDirectory()) recorrer(r)
      else if (f.endsWith('.html')) html.push(r)
    }
  }
  recorrer('dist')
  for (const f of html) assert.ok(!ADMISION.test(readFileSync(f, 'utf8')), `${f} trae el texto viejo`)
  assert.ok(readFileSync('dist/index.html', 'utf8').includes('con tus propios grupos.'), 'el inicio prerenderizado trae el texto nuevo')
  paso(`${html.length} páginas prerenderizadas sin el texto viejo`)
}

console.log(`Mensaje 77: ${n} comprobaciones en verde.`)
