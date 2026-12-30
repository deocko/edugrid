// Mensaje 111: color de las tarjetas de cualquiera de las familias (src/lib/tarjetas.ts). Sin navegador: están los sesenta
// colores del Mensaje 110 más rosa y turquesa; con cada uno, sobre EDUGRID, las diez paletas y colores propios, el texto
// de la tarjeta y de sus etiquetas llega a 4.5:1 en claro y oscuro; lo guardado antes sigue valiendo y nada ajeno entra
// a la hoja de estilos. TABLA=1 imprime los colores y su contraste más justo (la tabla del PR).
import assert from 'node:assert/strict'
import type { Branding, Meta } from '../src/data/types'
import { appearanceOf, DEFAULT_APPEARANCE, sinColoresDeMenu } from '../src/lib/appearance'
import { brandTokens, contrast, DEFAULT_BRANDING, mix, SCHOOL_PRESETS } from '../src/lib/branding'
import { superficiesDe, type TemaMenu } from '../src/lib/menuColor'
import { coloresDeMarca, PALETAS } from '../src/lib/paletas'
import { FAMILIAS_TARJETAS, tarjetasCss, tonoDeTarjetas } from '../src/lib/tarjetas'
import { SUBJECT_COLORS } from '../src/lib/subjects'

const guardado = (cards: unknown) => appearanceOf({ appearance: { cards } } as Meta).cards

assert.deepEqual(FAMILIAS_TARJETAS.slice(0, 10).map((f) => [f.nombre, f.colores]), PALETAS.map((p) => [p.nombre, p.colores]), 'las diez familias completas')
const todos = FAMILIAS_TARJETAS.flatMap((f) => f.colores.map(([nombre, hex]) => ({ familia: f.nombre, nombre, hex })))
assert.ok(todos.some((c) => c.nombre === 'Rosa'), 'hay rosa')
assert.equal(new Set(todos.map((c) => c.hex)).size, 66, 'sesenta y seis colores distintos')
for (const c of todos) assert.equal(guardado(c.hex), c.hex)

assert.equal(guardado(undefined), 'seccion')
assert.equal(guardado('blanco'), 'blanco')
for (const v of ['#123456', 'red}body{display:none', 'constructor', 7, null]) assert.equal(guardado(v), 'seccion', `«${String(v)}» no es una opción`)
for (const s of SUBJECT_COLORS) assert.match(guardado(s.value), /^#/, `el «${s.label}» de antes sigue siendo un color fijo`)
assert.equal(guardado('rosa'), '#951c5d')
for (const cards of ['seccion', 'blanco'] as const) assert.equal(tarjetasCss({ cards }, DEFAULT_BRANDING), '', 'sin color fijo no hay hoja')
for (const cards of ['seccion', 'blanco', '#c93a82'] as const) assert.equal(sinColoresDeMenu({ ...DEFAULT_APPEARANCE, cards }).cards, cards, 'elegir una paleta conserva las tarjetas')

const MARCAS: [string, Branding][] = [
  ['EDUGRID', DEFAULT_BRANDING],
  ...PALETAS.map((p): [string, Branding] => [p.nombre, { logo: null, ...coloresDeMarca(p) }]),
  ...SCHOOL_PRESETS.slice(1).map((p): [string, Branding] => [p.name, { logo: null, primary: p.primary, accent: p.accent }]),
  ['propio verde', { logo: null, primary: '#0b6e4f', accent: '#ffcc00' }],
  ['propio claro', { logo: null, primary: '#ffe14d', accent: '#ff5fa2' }],
]
const fallas: string[] = []
let total = 0
const peor = new Map<string, number>()
for (const { familia, nombre, hex } of todos)
  for (const [marca, b] of MARCAS) {
    const t = tonoDeTarjetas({ cards: hex as `#${string}` }, b)!
    assert.equal(t.solido, hex, `${nombre}: la tarjeta va en el color elegido, sin ajustes`)
    const min = (tema: TemaMenu, que: string, a: string, f: string, m = 4.5) => {
      const c = contrast(a, f)
      total++
      if (que.startsWith('tarjeta')) peor.set(`${hex} ${tema}`, Math.min(peor.get(`${hex} ${tema}`) ?? Infinity, c))
      if (c < m) fallas.push(`${nombre} (${familia}) con ${marca} ${tema}, ${que}: ${a} sobre ${f} da ${c.toFixed(2)}:1 (mínimo ${m})`)
    }
    const k = brandTokens(b)
    for (const tema of ['claro', 'oscuro'] as const) {
      const s = superficiesDe(b, tema)
      const f = tema === 'claro' ? t.solido : t.oscuro
      min(tema, 'tarjeta', t.texto, f)
      min(tema, 'tarjeta, figura', t.texto, mix(f, t.forma, 0.2))
      min(tema, 'ícono sobre botón claro', t.tinta, '#f9fbfd', 3)
      if (tema === 'oscuro') min(tema, 'contra el fondo', f, s.fondo, 1.5)
      else assert.ok(contrast(f, s.fondo) >= 1.35 || t.borde !== 'transparent', `${nombre} con ${marca}: casi del color del fondo y sin línea`)
      const tenue = tema === 'claro' ? t.tenueClaro : t.tenueOscuro
      for (const [q, c] of Object.entries({ texto: s.tinta, título: s.titulo, apoyo: s.apoyo, enlace: tema === 'claro' ? k.link : k.linkDark })) min(tema, `etiqueta, ${q}`, c, tenue)
    }
  }
if (process.env.TABLA) {
  const f = (h: string, t: string) => `${(Math.floor(peor.get(`${h} ${t}`)! * 100) / 100).toFixed(2)}:1`
  const justo = (cs: string[], t: string) => f(cs.reduce((a, c) => (peor.get(`${c} ${t}`)! < peor.get(`${a} ${t}`)! ? c : a)), t)
  for (const x of FAMILIAS_TARJETAS) {
    const h = x.colores.map((c) => c[1])
    console.log(`| ${x.nombre} | ${f(h[0]!, 'claro')} | ${f(h[0]!, 'oscuro')} | ${justo(h, 'claro')} | ${justo(h, 'oscuro')} |`)
  }
}
if (fallas.length) {
  console.error(fallas.slice(0, 40).map((x) => `✗ ${x}`).join('\n'), `\n${fallas.length} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 111: 66 colores de tarjetas con ${MARCAS.length} marcas, ${total} pares medidos en claro y oscuro (el texto de tarjeta más justo: ${Math.min(...peor.values()).toFixed(2)}:1)`)
