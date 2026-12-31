// Mensaje 108: tarjetas de colores sólidos por rubro e iconos con diseño. Sin navegador: los tonos de index.css son los de
// src/lib/rubros.ts, el texto y los íconos se leen sobre cada sólido (también con la marca de cada escuela), cada sección
// tiene el mismo color en todos los perfiles y todas llevan un ícono con diseño.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ICONOS_DISENO } from '../src/components/iconosDiseno'
import { artFor } from '../src/layout/headerArt'
import { hubFor, navFor } from '../src/layout/nav'
import { brandCss, brandTokens, contrast, DEFAULT_BRANDING, mix } from '../src/lib/branding'
import { cssRubros, tonosDeRubros, type Rubro } from '../src/lib/rubros'
import type { Role, Session } from '../src/data/types'

const css = readFileSync('src/index.css', 'utf8')

// 1. Una sola paleta: la hoja de estilos y el código dicen lo mismo, y parte de los colores del manual.
const tonos = tonosDeRubros()
assert.ok(css.includes(cssRubros(tonos)), `index.css debe traer estos rubros:\n${cssRubros(tonos)}`)
assert.deepEqual([tonos.pagos.solido, tonos.inicio.solido, tonos.comunicacion.solido], ['#101d32', '#1769d2', '#35c5d9'], 'marino, azul eléctrico y cian del manual')
assert.equal(new Set(Object.values(tonos).map((t) => t.solido)).size, 8, 'cada rubro tiene su propio color')
assert.equal(brandCss(DEFAULT_BRANDING), '', 'la marca EDUGRID usa los de index.css')
console.log('✓ Ocho colores por rubro, de la paleta del manual, iguales en la hoja de estilos y en el código')

// 2. Contraste, con la marca EDUGRID y con la de cada escuela.
let peor = Infinity
const minimo = (que: string, a: string, b: string, min: number) => {
  const c = contrast(a, b)
  assert.ok(c >= min, `${que}: ${a} sobre ${b} da ${c.toFixed(2)}:1 (mínimo ${min})`)
  if (min === 4.5) peor = Math.min(peor, c)
}
const MARCAS = [['#1769d2', '#35c5d9'], ['#6d28d9', '#ea580c'], ['#a5d8ff', '#1e3a8a'], ['#fde68a', '#7c2d12'], ['#8c1d40', '#f0a500'], ['#15803d', '#dc2626'], ['#777777', '#808080'], ['#000000', '#ffffff']]
for (const [primary, accent] of MARCAS) {
  const t = brandTokens({ logo: null, primary, accent })
  const rubros = primary === '#1769d2' ? tonos : tonosDeRubros(t.primary, t.accentOnNav, t.nav)
  for (const [r, x] of Object.entries(rubros) as [Rubro, (typeof tonos)[Rubro]][])
    for (const fondo of [x.solido, x.oscuro]) {
      minimo(`${primary} ${r}: texto`, x.texto, fondo, 4.5)
      minimo(`${primary} ${r}: texto sobre la figura del fondo`, x.texto, mix(fondo, x.forma, 0.16), 4.5)
      minimo(`${primary} ${r}: ícono en su contenedor claro`, x.tinta, '#f9fbfd', 3)
    }
  for (const x of Object.values(rubros)) minimo(`${primary}: tarjeta contra el fondo oscuro`, x.oscuro, '#0a1322', 1.5)
}
for (const [, tono] of css.matchAll(/^\.subj-\w+ \{ --r: (#\w{6});/gm)) minimo('franja del color fijo de la escuela', '#ffffff', tono, 4.5)
console.log(`✓ Contraste del texto sobre los sólidos en claro y oscuro, con ${MARCAS.length} marcas (el más justo: ${peor.toFixed(2)}:1)`)

// 3. Cada sección: mismo color en todos los perfiles e ícono con diseño.
const PAREJAS: Record<string, string[]> = {
  calificaciones: ['/admin/calificaciones', '/docente/calificaciones', '/alumno/calificaciones'],
  tareas: ['/docente/tareas', '/alumno/tareas'],
  horario: ['/admin/clases', '/docente/horario', '/alumno/horario'],
  calendario: ['/admin/calendario', '/familia/calendario'],
  pagos: ['/pagos', '/pagos?vista=adeudos', '/familia/pagos', '/alumno/pagos'],
  qr: ['/admin/entradas', '/docente/entradas', '/familia/qr', '/alumno/qr'],
  chat: ['/docente/chat', '/familia/chat'],
}
for (const [que, rutas] of Object.entries(PAREJAS)) assert.equal(new Set(rutas.map((r) => artFor(r).rubro)).size, 1, `${que}: un solo color en todos los perfiles`)
const generica = artFor('/no-existe')
let secciones = 0
for (const role of ['admin', 'docente', 'familia', 'alumno'] as Role[]) {
  const s = { role, conCuenta: true, producto: 'ambos' } as Session
  for (const i of [...navFor(s), ...hubFor(s).items]) {
    secciones++
    assert.notEqual(artFor(i.to), generica, `${i.to} no tiene su propio color e ícono en headerArt.ts`)
    for (const icono of [i.icon, artFor(i.to).icon, artFor(i.to).accent]) assert.ok(ICONOS_DISENO[icono], `${i.to}: el ícono «${icono}» no tiene diseño en iconosDiseno.ts`)
  }
}
for (const [nombre, piezas] of Object.entries(ICONOS_DISENO)) {
  assert.ok(piezas!.some(([t, , g]) => t === 1 && !g), `${nombre}: tiene un cuerpo lleno`)
  assert.ok(new Set(piezas!.map(([t]) => t)).size >= 2, `${nombre}: lleva más de un tono`)
  for (const [, d] of piezas!) assert.doesNotMatch(d, /NaN|undefined/, `${nombre}: trazo válido`)
}
console.log(`✓ ${secciones} opciones de los cuatro perfiles con su color y su ícono; ${Object.keys(ICONOS_DISENO).length} iconos llenos de dos tonos`)
