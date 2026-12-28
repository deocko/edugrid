// Mensaje 96: presupuesto de carga. Revisa la compilación (dist/), sin navegador ni cronómetro, para que no falle por la
// velocidad de la máquina: cuánto código baja cada pantalla para abrir y que no regresen las causas de la lentitud.
// Uso: npm run build && npm run prueba:carga      (los tiempos se miden aparte: npm run medir:carga)
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const leer = (f) => readFileSync(f, 'utf8')
const kb = (f) => gzipSync(readFileSync(f)).length / 1024
const paso = (t) => console.log(`✓ ${t}`)
const archivos = readdirSync('dist/assets')
const html = leer('dist/index.html')

/** Un archivo y todo lo que importa de entrada (lo que el navegador necesita antes de poder correrlo). */
function cierre(entradas) {
  const vistos = new Set()
  const pendientes = [...entradas]
  while (pendientes.length) {
    const f = pendientes.pop()
    if (vistos.has(f)) continue
    vistos.add(f)
    for (const m of leer(`dist/assets/${f}`).matchAll(/(?:from|import)\s*"\.\/([\w.-]+\.js)"/g)) pendientes.push(m[1])
  }
  return vistos
}
const iniciales = [...html.matchAll(/(?:src|href)="[^"]*\/assets\/([\w.-]+\.js)"/g)].map((m) => m[1])
assert.ok(iniciales.length > 0, 'dist/index.html no trae el código de la app: corre antes npm run build')
const inicial = cierre(iniciales)
const pesoDe = (lista) => [...lista].reduce((s, f) => s + kb(`dist/assets/${f}`), 0)
const pantalla = (nombre) => {
  const f = archivos.filter((a) => new RegExp(`^${nombre}-[\\w-]{8}\\.js$`).test(a))
  assert.equal(f.length, 1, `la pantalla ${nombre} debe tener su propio archivo (hay ${f.length})`)
  return f[0]
}

// Topes en KB comprimidos, con holgura sobre lo medido el 27 dic 2026 (antes del Mensaje 96 eran 304 KB en todas).
const TOPES = [
  ['Código inicial, común a todas', [], 190],
  ['Portada', ['Inicio'], 205],
  ['Acceso', ['Login'], 205],
  ['Demo', ['DemoLogin'], 205],
  ['Panel de dirección', ['AppShell', 'InicioSencillo', 'AdminHome'], 255],
  ['Panel de docente', ['AppShell', 'InicioSencillo', 'TeacherHome'], 240],
  ['Panel de familia', ['AppShell', 'InicioSencillo', 'FamilyHome'], 240],
  ['Panel de estudiante', ['AppShell', 'InicioSencillo', 'StudentPages'], 240],
]
for (const [nombre, partes, tope] of TOPES) {
  const peso = pesoDe(cierre([...iniciales, ...partes.map(pantalla)]))
  assert.ok(peso <= tope, `${nombre}: ${peso.toFixed(0)} KB de código comprimido, el tope es ${tope} KB. ¿Algo pesado dejó de cargarse aparte?`)
  paso(`${nombre}: ${peso.toFixed(0)} KB de ${tope} KB`)
}
const css = archivos.filter((a) => a.endsWith('.css') && html.includes(a))
assert.ok(css.reduce((s, f) => s + kb(`dist/assets/${f}`), 0) <= 22, 'La hoja de estilos pasa de 22 KB comprimida')
paso('Hoja de estilos dentro de su tope (22 KB)')

for (const pesado of ['seed', 'xlsx', 'jspdf', 'html2canvas', 'jsQR'])
  assert.ok(![...inicial].some((f) => f.startsWith(pesado)), `«${pesado}» entró al código inicial`)
paso('Datos de ejemplo, Excel, PDF y lector de QR se bajan aparte, solo al usarlos')

// La ilustración de la portada no se baja en las demás pantallas (el HTML de la portada viaja en todas).
const imagen = html.match(/<img[^>]*data-heroe-ilustracion[^>]*>/)?.[0] ?? ''
assert.match(imagen, /loading="lazy"/, 'La ilustración de la portada perdió loading="lazy": la bajarían todas las pantallas')
assert.match(html, /<link rel="preload"[^>]*media="not all"[^>]*data-ilustracion-portada/, 'La precarga de la ilustración debe venir apagada; la prende public/tema.js')
assert.ok(readFileSync('dist/inicio-hero-movil.avif').length <= 130 * 1024, 'La ilustración para celular pasa de 130 KB')
paso('La ilustración solo se baja en la portada y en celular pesa menos de 130 KB')

// Los archivos con huella se guardan; la página siempre se revisa (así llega la versión nueva, Mensaje 70).
const regla = JSON.parse(leer('vercel.json')).headers.find((h) => h.source === '/assets/(.*)')
assert.match(regla?.headers.find((h) => h.key === 'Cache-Control')?.value ?? '', /immutable/, 'vercel.json: /assets debe guardarse (immutable)')
assert.ok(existsSync('dist/sw.js'))
assert.match(leer('dist/sw.js'), /cache: 'no-cache'/, 'sw.js: la página debe revisarse siempre con el servidor')
paso('Archivos con huella guardados en el teléfono; la página se revisa en cada apertura')
