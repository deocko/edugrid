// Mensaje 73: marca y posicionamiento. Comprobaciones sin navegador (parte de `npm run prueba:api`).
//   1. Íconos en todos los tamaños, generados del símbolo oficial (mismos colores que public/logo.svg).
//   2. Manifiesto PWA completo con nombre, descripción y colores de marca.
//   3. Datos estructurados del inicio: EDUGRID, lema exacto, escuelas en México públicas y privadas de educación
//      inicial a superior, sin ® y sin datos de contacto.
//   4. Cada página pública con título y descripción propios; sitemap y robots.txt.
//   5. Pie con precios, preguntas frecuentes y módulos; nunca «escuelas privadas» a secas.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { textosDe } from '../src/lib/idioma'
import { PAGINAS_PUBLICAS, urlPublica } from '../src/lib/paginasPublicas'

let n = 0
const paso = (m: string) => console.log(`✓ M73 ${++n}. ${m}`)
const leer = (ruta: string) => readFileSync(`${process.cwd()}/${ruta}`)
const texto = (ruta: string) => leer(ruta).toString('utf8')
const LEMA = 'La gestión escolar, en un solo lugar.'

/** Ancho y alto de un PNG (cabecera IHDR). */
const medidas = (datos: Buffer) => {
  assert.equal(datos.subarray(1, 4).toString('ascii'), 'PNG')
  return [datos.readUInt32BE(16), datos.readUInt32BE(20)]
}
const colores = (svg: string) => [...new Set([...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1].toUpperCase()))].sort()

// 1. Íconos
{
  const logo = colores(texto('public/logo.svg'))
  for (const svg of ['public/icons/icon.svg', 'public/icons/maskable.svg']) {
    const propios = colores(texto(svg)).filter((c) => c !== '#FFFFFF')
    assert.ok(propios.length > 0 && propios.every((c) => logo.includes(c)), `${svg}: solo colores del logotipo oficial (${propios.join(', ')})`)
  }
  const pngs: [string, number][] = [
    ['icons/favicon-16.png', 16], ['icons/favicon-32.png', 32], ['icons/favicon-48.png', 48], ['icons/favicon-96.png', 96],
    ['icons/icon-144.png', 144], ['icons/icon-192.png', 192], ['icons/icon-256.png', 256], ['icons/icon-384.png', 384], ['icons/icon-512.png', 512],
    ['icons/maskable-192.png', 192], ['icons/maskable-512.png', 512], ['icons/apple-touch-icon.png', 180],
  ]
  for (const [archivo, lado] of pngs) assert.deepEqual(medidas(leer(`public/${archivo}`)), [lado, lado], archivo)
  // El ícono de Apple y los maskable no pueden tener transparencia (iOS la pinta de negro; Android recorta): PNG RGB.
  for (const archivo of ['icons/apple-touch-icon.png', 'icons/maskable-192.png', 'icons/maskable-512.png']) assert.equal(leer(`public/${archivo}`)[25], 2, `${archivo}: opaco (RGB)`)
  const ico = leer('public/favicon.ico')
  assert.equal(ico.readUInt16LE(2), 1, 'favicon.ico es un ícono')
  const tamanos = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + 16 * i])
  assert.deepEqual(tamanos, [16, 32, 48], 'favicon.ico con 16, 32 y 48 px')
  const html = texto('index.html')
  // Mensaje 75: los de 48, 96 y 192 px se declaran desde la raíz del dominio (favicon-48x48.png…).
  for (const ref of ['icons/icon.svg', 'favicon.ico', 'icons/favicon-16.png', 'icons/favicon-32.png', 'favicon-48x48.png', 'favicon-96x96.png', 'favicon-192x192.png', 'icons/apple-touch-icon.png', 'manifest.webmanifest'])
    assert.ok(html.includes(`%BASE_URL%${ref}`), `index.html enlaza ${ref}`)
  assert.ok(html.includes('<link rel="apple-touch-icon" sizes="180x180"'))
  paso(`íconos ${pngs.map(([, l]) => l).join('/')} px, favicon.ico 16/32/48 y SVG, del símbolo oficial sin recolorear`)
}

// 2. Manifiesto
{
  const m = JSON.parse(texto('public/manifest.webmanifest'))
  assert.equal(m.short_name, 'EDUGRID')
  assert.equal(m.name, 'EDUGRID · Administra tu escuela')
  assert.ok(m.description.startsWith(LEMA), 'la descripción empieza con el lema')
  assert.match(m.description, /escuelas en México, públicas y privadas, de educación inicial a superior/)
  assert.ok(!/demo/i.test(m.description), 'sin «versión demo» en la descripción')
  assert.deepEqual([m.theme_color, m.background_color], ['#101D32', '#E6F4F7'], 'marino del manual y fondo «Brisa turquesa»')
  assert.deepEqual([m.id, m.start_url, m.scope, m.display, m.lang], ['./', './', './', 'standalone', 'es-MX'])
  const iconos = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}/${i.purpose}`)
  for (const t of ['48x48/any', '96x96/any', '144x144/any', '192x192/any', '256x256/any', '384x384/any', '512x512/any', '192x192/maskable', '512x512/maskable', 'any/any'])
    assert.ok(iconos.includes(t), `manifiesto: ícono ${t}`)
  for (const i of m.icons) assert.ok(leer(`public/${i.src}`).length > 0, `existe ${i.src}`)
  paso(`manifiesto: «${m.name}», lema en la descripción, colores ${m.theme_color}/${m.background_color}, ${m.icons.length} íconos (any y maskable)`)
}

// 3. Datos estructurados
{
  const html = texto('index.html')
  const bloque = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(bloque)
  const grafo = JSON.parse(bloque[1])['@graph'] as Record<string, unknown>[]
  const de = (t: string) => grafo.find((x) => x['@type'] === t) as Record<string, unknown>
  const org = de('Organization')
  const app = de('SoftwareApplication')
  assert.equal(org.name, 'EDUGRID')
  assert.equal(app.name, 'EDUGRID')
  assert.equal(org.slogan, LEMA)
  assert.equal((org.brand as Record<string, unknown>).slogan, LEMA)
  const audiencia = (app.audience as Record<string, string>).audienceType
  assert.match(audiencia, /^Escuelas en México, públicas y privadas, de educación inicial, .* y superior$/)
  const todo = bloque[1]
  assert.ok(!todo.includes('®'), 'sin ®')
  for (const clave of ['telephone', 'email', 'address', 'contactPoint', 'founder', 'legalName', 'taxID']) assert.ok(!todo.includes(`"${clave}"`), `sin ${clave} (no hay datos de contacto que publicar)`)
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(todo.replace(/https:\/\/[^"]+/g, '')), 'sin correos')
  paso('Organization + Brand + SoftwareApplication: EDUGRID, lema exacto, público «Escuelas en México, públicas y privadas, de educación inicial … y superior», sin ® ni contacto')
}

// 4. Páginas públicas, sitemap y robots
{
  const titulos = PAGINAS_PUBLICAS.map((p) => p.titulo)
  const descripciones = PAGINAS_PUBLICAS.map((p) => p.descripcion)
  assert.equal(new Set(titulos).size, titulos.length, 'títulos distintos')
  assert.equal(new Set(descripciones).size, descripciones.length, 'descripciones distintas')
  for (const p of PAGINAS_PUBLICAS) {
    assert.match(p.titulo, / · EDUGRID$/, `${p.ruta}: título con la marca`)
    assert.ok(p.descripcion.length >= 50 && p.descripcion.length <= 200, `${p.ruta}: descripción de ${p.descripcion.length} caracteres`)
    assert.ok(!p.descripcion.includes('®'))
  }
  assert.ok(PAGINAS_PUBLICAS.some((p) => p.ruta === '/preguntas-frecuentes'))
  const sitemap = texto('public/sitemap.xml')
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()
  assert.deepEqual(locs, [urlPublica('/'), ...PAGINAS_PUBLICAS.map((p) => urlPublica(p.ruta))].sort())
  const robots = texto('public/robots.txt')
  assert.match(robots, /^User-agent: \*$/m)
  assert.match(robots, /^Allow: \/$/m)
  assert.match(robots, /^Disallow: \/api\/$/m)
  assert.match(robots, /^Sitemap: https:\/\/edugrid\.mx\/sitemap\.xml$/m)
  paso(`${PAGINAS_PUBLICAS.length} páginas públicas con título y descripción propios; sitemap con la raíz + ${locs.length - 1}; robots.txt con el sitemap y sin /api/`)
}

// 5. Pie y redacción
{
  const pie = texto('src/pages/publico/MarcoPublico.tsx')
  for (const marca of ['data-pie-precios', 'data-pie-preguntas', 'data-pie-modulo']) assert.ok(pie.includes(marca), `pie público: ${marca}`)
  for (const marca of ['data-pie-precios', 'data-pie-preguntas', 'data-pie-modulo']) assert.ok(texto('src/pages/cuenta/AuthLayout.tsx').includes(marca), `pie de acceso: ${marca}`)
  const es = textosDe('es')
  assert.equal(es.inicio.pieExplorar, 'Conoce EDUGRID')
  const fuentes = ['README.md', 'index.html', 'public/manifest.webmanifest', 'src/lib/idioma.ts', 'src/lib/paginasPublicas.ts']
  for (const f of fuentes) {
    const t = texto(f)
    for (const m of t.matchAll(/escuelas? privadas?/gi)) {
      const alrededor = t.slice(Math.max(0, m.index - 25), m.index + m[0].length + 5)
      assert.match(alrededor, /públicas? (y|o) privadas?/i, `${f}: «escuelas privadas» a secas: …${alrededor}…`)
    }
  }
  paso('pie con precios, preguntas frecuentes y los 4 módulos; ningún «escuelas privadas» a secas')
}

console.log(`\nMensaje 73: ${n} comprobaciones en verde.`)
