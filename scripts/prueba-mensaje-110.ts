// Mensaje 110: paletas de color preestablecidas (src/lib/paletas.ts). Sin navegador: hay diez familias más la de EDUGRID,
// cada una con seis colores distintos que sí se usan en la app; todo texto llega a 4.5:1 y todo control a 3:1 en claro y
// oscuro, con las tres opciones de cada menú; EDUGRID queda como estaba y el color propio sigue mandando.
// TABLA=1 imprime los colores y el contraste más justo de cada paleta (la tabla del PR).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Appearance, Branding } from '../src/data/types'
import { DEFAULT_APPEARANCE, sinColoresDeMenu } from '../src/lib/appearance'
import { brandCss, brandTokens, contrast, DEFAULT_BRANDING, mix, SCHOOL_PRESETS } from '../src/lib/branding'
import { tonosBarra, tonosMenu, type TemaMenu } from '../src/lib/menuColor'
import { coloresDeMarca, paletaDe, PALETAS, rubrosDePaleta, tonosPaleta, varsPaleta } from '../src/lib/paletas'

const TEMAS: TemaMenu[] = ['claro', 'oscuro']
const css = readFileSync('src/index.css', 'utf8')
const bloque = (sel: string) => Object.fromEntries([...css.match(new RegExp(`^${sel} \\{([^}]*)\\}`, 'm'))![1]!.matchAll(/--c-([a-z0-9-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]))
const ESTADOS = { claro: bloque(':root'), oscuro: bloque('\\.dark') }
const MATERIAS = [...css.matchAll(/^\.subj-\w+ \{ --s: (#\w{6}); --s-ink: (#\w{6}); --s-dk: (#\w{6}); --s-ink-dk: (#\w{6}); \}/gm)].map((m) => m.slice(1) as [string, string, string, string])

assert.deepEqual(PALETAS.map((p) => p.nombre), ['Amarillo', 'Rojo', 'Verde', 'Azul', 'Morado', 'Café', 'Gris', 'Negro', 'Blanco', 'Naranja'], 'las diez familias')
assert.equal(brandCss(DEFAULT_BRANDING), '', 'EDUGRID queda como hoy: solo index.css')
for (const p of [DEFAULT_BRANDING, ...SCHOOL_PRESETS]) assert.equal(paletaDe(p), null, 'EDUGRID y las escuelas de ejemplo no son una paleta')

assert.deepEqual(
  sinColoresDeMenu({ cards: '#1b7f4b', menuLateral: 'propio', menuColor: '#1f7a4d', menuAbajo: 'tema', menuAbajoColor: '#ffffff' }),
  { cards: '#1b7f4b', menuLateral: 'propio', menuAbajo: 'tema' },
  'elegir una paleta conserva las opciones de los menús y el color de las tarjetas (Mensaje 111), y quita los colores de menú puestos a mano',
)
assert.equal(sinColoresDeMenu({ ...DEFAULT_APPEARANCE, cards: 'blanco' }).cards, 'blanco', '«Sin color» se conserva')

const fallas: string[] = []
const filas: string[] = []
let total = 0
let justo = Infinity
// Mensaje 112: cada familia, con cualquiera de sus seis colores al frente.
assert.equal(new Set(PALETAS.map((p) => p.colores[5]![1])).size, PALETAS.length, 'el acento distingue a cada familia')
const VARIANTES = PALETAS.flatMap((f) => f.colores.map(([nombre], i) => ({ f, i, nombre })))
for (const { f: familia, i, nombre } of VARIANTES) {
  const marca: Branding = { logo: null, ...coloresDeMarca(familia, i) }
  const p = paletaDe(marca)!
  assert.ok(p, `${familia.nombre} con ${nombre}: se reconoce por la marca guardada`)
  if (i === 0) assert.equal(p, familia, `${familia.nombre}: con su color base es la paleta de siempre`)
  else {
    assert.equal(p.id, familia.id)
    assert.equal(rubrosDePaleta(p).inicio.solido, familia.colores[i]![1], `${p.nombre}: ${nombre} va en la tarjeta de inicio`)
    assert.equal(tonosPaleta(p, 'claro').boton, familia.colores[i]![1], `${p.nombre}: ${nombre} va en los botones`)
    assert.equal(tonosPaleta(p, 'claro').fondo, tonosPaleta(familia, 'claro').fondo, `${p.nombre}: los fondos no cambian`)
  }
  assert.equal(paletaDe({ ...marca, primary: '#123456' }), null, `${p.nombre}: con otro principal manda el color propio`)
  assert.equal(p.colores.length, 6, `${p.nombre}: un color base y cinco compatibles`)
  assert.equal(new Set(p.colores.map(([, h]) => h)).size, 6, `${p.nombre}: seis colores distintos`)
  for (const [, h] of p.colores) assert.match(h, /^#[0-9a-f]{6}$/)
  const rubros = rubrosDePaleta(p)
  const solidos = Object.values(rubros).map((r) => r.solido)
  for (const [n, h] of p.colores) assert.ok(solidos.includes(h), `${p.nombre}: «${n}» se usa tal cual en las tarjetas`)
  assert.equal(new Set(solidos).size, 8, `${p.nombre}: un color por rubro`)
  const peor = { claro: Infinity, oscuro: Infinity }
  const min = (tema: TemaMenu, que: string, a: string, b: string, m = 4.5) => {
    const c = contrast(a, b)
    total++
    if (m === 4.5) peor[tema] = Math.min(peor[tema], c)
    if (c < m) fallas.push(`${p.nombre} (${nombre}) ${tema}, ${que}: ${a} sobre ${b} da ${c.toFixed(2)}:1 (mínimo ${m})`)
  }
  for (const tema of TEMAS) {
    const t = tonosPaleta(p, tema)
    const e = ESTADOS[tema] as Record<string, string>
    const v = varsPaleta(p, tema)
    for (const f of [t.fondo, t.superficie, t.superficie2]) {
      for (const [n, c] of Object.entries({ título: t.titulo, texto: t.tinta, apoyo: t.apoyo, enlace: t.enlace, éxito: e.success!, aviso: e.warning!, peligro: e.danger! })) min(tema, n, c, f)
      for (const [n, c] of Object.entries({ foco: t.foco, control: t.control, trazo: t.trazo })) min(tema, n, c, f, 3)
    }
    min(tema, 'aviso informativo', t.enlace, t.infoFondo)
    min(tema, 'texto en aviso informativo', t.tinta, t.infoFondo)
    for (const b of [t.boton, t.botonHover]) min(tema, 'botón', t.sobreBoton, b)
    if (tema === 'oscuro') min(tema, 'botón contra la tarjeta', t.boton, t.superficie, 3)
    min(tema, 'perilla del interruptor', '#ffffff', t.trazo, 3)
    for (const f of [t.fondo, t.superficie]) min(tema, 'acento del acceso', t.acentoPublico, f, 7)
    if (tema === 'oscuro') min(tema, 'acento del acceso', t.acentoPublico, v['--c-nav']!, 7)
    min(tema, 'texto blanco en franjas', '#ffffff', v['--c-nav']!)
    min(tema, 'contador', t.nav, t.resalte)
    for (const [s, ink, sDk, inkDk] of MATERIAS) {
      const f = tema === 'claro' ? mix('#ffffff', s, 0.1) : mix(t.superficie, sDk, 0.2)
      for (const c of [tema === 'claro' ? ink : inkDk, t.tinta, t.titulo, t.apoyo, t.enlace]) min(tema, 'etiqueta de materia', c, f)
    }
    for (const [r, x] of Object.entries(rubros)) {
      const f = tema === 'claro' ? x.solido : x.oscuro
      min(tema, `tarjeta ${r}`, x.texto, f)
      min(tema, `tarjeta ${r}, figura`, x.texto, mix(f, x.forma, 0.2))
      min(tema, `tarjeta ${r}, botón claro`, x.tinta, '#f9fbfd', 3)
      if (tema === 'oscuro') min(tema, `tarjeta ${r} contra el fondo`, f, t.fondo, 1.5)
      const tenue = tema === 'claro' ? mix('#ffffff', x.solido, 0.1) : x.tenueOscuro!
      for (const c of [t.tinta, t.titulo, t.apoyo, t.enlace]) min(tema, `etiqueta de ${r}`, c, tenue)
    }
    for (const opcion of ['contraste', 'tema', 'propio'] as const) {
      const look: Appearance = { ...DEFAULT_APPEARANCE, menuLateral: opcion, menuAbajo: opcion }
      const m = tonosMenu(look, tema, marca)
      for (const f of [m.fondo, m.hover]) for (const c of [m.tinta, m.fuerte]) min(tema, `menú lateral ${opcion}`, c, f)
      for (const c of [m.control, m.aviso, m.foco, m.trazo!]) min(tema, `menú lateral ${opcion}, controles`, c, m.fondo, 3)
      min(tema, `menú lateral ${opcion}, opción activa`, m.contorno === 'transparent' ? t.boton : m.contorno, m.fondo, 3)
      const b = tonosBarra(look, tema, marca)
      for (const [c, f] of [[b.tinta, b.fondo], [b.fuerte, b.fondo], [b.activo, b.capsula]] as const) min(tema, `menú de abajo ${opcion}`, c, f)
      min(tema, `menú de abajo ${opcion}, cápsula`, b.capsula, b.fondo, 3)
      // «Nada queda con el color anterior»: ningún marino, azul ni turquesa de EDUGRID.
      for (const c of [...Object.values(m), ...Object.values(b)]) if (['#101d32', '#1769d2', '#35c5d9', '#f9fbfd', '#0d1829'].includes(c)) fallas.push(`${p.nombre} ${tema}: el menú ${opcion} conserva ${c} de EDUGRID`)
    }
  }
  const marcaPdf = brandTokens(marca)
  min('claro', 'encabezado de los PDF', '#ffffff', marcaPdf.nav)
  assert.match(brandCss(marca), /^:root\{--c-bg:#\w{6};.*\}\n\.dark\{--c-bg:#\w{6};.*\}\n:root, \.rubro-inicio \{ --r: #/, `${p.nombre}: los dos temas en la misma hoja`)
  justo = Math.min(justo, peor.claro, peor.oscuro)
  const f = (n: number) => `${(Math.floor(n * 100) / 100).toFixed(2)}:1`
  if (i === 0) filas.push(`| ${p.nombre} | ${p.colores.map(([n, h]) => `${n} \`${h.toUpperCase()}\``).join(' · ')} | ${f(peor.claro)} | ${f(peor.oscuro)} |`)
}
if (process.env.TABLA) console.log(filas.join('\n'))
if (fallas.length) {
  console.error(fallas.map((x) => `✗ ${x}`).join('\n'))
  process.exit(1)
}
console.log(`✓ Mensaje 110: 10 paletas, cada una con cualquiera de sus 6 colores al frente, ${total} pares medidos en claro y oscuro (el texto más justo: ${justo.toFixed(2)}:1)`)
