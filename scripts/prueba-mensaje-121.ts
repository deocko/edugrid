// Mensaje 121: ningún grupo de tarjetas repite color (src/lib/coloresGrupo.ts). Sin navegador: con EDUGRID, las sesenta
// variantes de las diez paletas y colores propios, en los grupos de verdad y en otros al azar, ningún color se repite, las
// tarjetas de junto se distinguen en claro y oscuro y el texto llega a 4.5:1; con un color fijo, la primera va en el
// elegido tal cual y las demás, en tonos suyos. TABLA=1 imprime los tonos de cada color fijo.
import assert from 'node:assert/strict'
import type { Appearance, Branding } from '../src/data/types'
import { contrast, DEFAULT_BRANDING, mix, rubrosDeMarca, SCHOOL_PRESETS } from '../src/lib/branding'
import { distancia } from '../src/lib/color'
import { coloresDeGrupo, repartirRubros, SIN_REPETIR, tonosCss, tonosDeGrupo } from '../src/lib/coloresGrupo'
import { coloresDeMarca, PALETAS } from '../src/lib/paletas'
import { MAXIMO_POR_PILA, MAXIMO_POR_TIRA } from '../src/lib/pestanas'
import { varsUrgente, type Rubro } from '../src/lib/rubros'
import { FAMILIAS_TARJETAS } from '../src/lib/tarjetas'

/** Los grupos de cada perfil, con el color de su sección (como estaban antes: con repetidos). */
const GRUPOS: Record<string, Rubro[]> = {
  administración: ['personas', 'academico', 'pagos', 'pagos', 'personas', 'sistema', 'comunicacion', 'personas'],
  'administración, pagos': ['pagos', 'pagos', 'pagos', 'pagos'],
  docente: ['academico', 'academico', 'personas', 'personas', 'agenda', 'personas', 'academico', 'comunicacion'],
  familia: ['personas', 'academico', 'agenda', 'comunicacion', 'agenda'],
  estudiante: ['academico', 'academico', 'academico', 'agenda', 'academico', 'comunicacion'],
  avisos: Array<Rubro>(25).fill('comunicacion'),
}
const TODOS: Rubro[] = ['inicio', 'personas', 'academico', 'agenda', 'comunicacion', 'pagos', 'acceso', 'sistema']
let semilla = 121
const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n
for (let i = 0; i < 24; i++) GRUPOS[`al azar ${i}`] = Array.from({ length: 2 + azar(18) }, () => TODOS[azar(8)]!)

const MARCAS: [string, Branding][] = [
  ['EDUGRID', DEFAULT_BRANDING],
  ...PALETAS.flatMap((p) => p.colores.map(([n], i): [string, Branding] => [`${p.nombre} (${n})`, { logo: null, ...coloresDeMarca(p, i) }])),
  ...SCHOOL_PRESETS.slice(1).map((p): [string, Branding] => [p.name, { logo: null, primary: p.primary, accent: p.accent }]),
  ['propio verde', { logo: null, primary: '#0b6e4f', accent: '#ffcc00' }],
  ['propio claro', { logo: null, primary: '#ffe14d', accent: '#ff5fa2' }],
]
/** Lo menos que se separan dos tarjetas de junto (OKLab). Dos iguales dan 0. */
const MINIMO = 0.05
const fallas: string[] = []
const revisar = (bien: boolean, m: string) => void (bien || fallas.push(m))
let peor = Infinity
let grupos = 0

assert.ok(SIN_REPETIR >= Math.max(MAXIMO_POR_PILA, MAXIMO_POR_TIRA), 'una pila o un carrusel completo nunca repite color')
for (const [marca, b] of MARCAS) {
  const tonos = rubrosDeMarca(b)
  // Cualquier contenido puede tocarle a cualquier color: también sus etiquetas (20 % de la figura) y el ícono de lo urgente.
  for (const [r, t] of Object.entries(tonos))
    for (const f of [t.solido, t.oscuro]) {
      revisar(contrast(t.texto, mix(f, t.forma, 0.2)) >= 4.5, `${marca}, ${r}: una etiqueta sobre ${f} da ${contrast(t.texto, mix(f, t.forma, 0.2)).toFixed(2)}:1`)
      for (const [que, c] of [...varsUrgente(t).matchAll(/--r-(\w+): (#\w{6})/g)].map((m) => [m[1]!, m[2]!] as const)) revisar(contrast(c, f) >= 4.5, `${marca}, ${r}: el ícono de ${que} da ${contrast(c, f).toFixed(2)}:1`)
    }
  for (const [nombre, pedidos] of Object.entries(GRUPOS)) {
    grupos++
    const r = repartirRubros(pedidos, b)
    const et = `${marca}, ${nombre} (${r.join(' ')})`
    revisar(r.length === pedidos.length && r[0] === pedidos[0], `${et}: la primera conserva el color de su sección`)
    for (const tema of ['solido', 'oscuro'] as const) {
      const hex = r.map((x) => tonos[x][tema])
      hex.forEach((h, i) => {
        revisar(!hex.slice(Math.max(0, i - SIN_REPETIR + 1), i).includes(h), `${et} ${tema}: se repite ${h}`)
        if (!i) return
        peor = Math.min(peor, distancia(h, hex[i - 1]!))
        revisar(distancia(h, hex[i - 1]!) >= MINIMO, `${et} ${tema}: ${h} y ${hex[i - 1]} no se distinguen (${distancia(h, hex[i - 1]!).toFixed(3)})`)
      })
    }
  }
}
assert.deepEqual(repartirRubros(['personas', 'agenda', 'pagos'], DEFAULT_BRANDING), ['personas', 'agenda', 'pagos'], 'sin repetidos, cada sección conserva su color')

let pares = 0
const fijos = FAMILIAS_TARJETAS.flatMap((f) => f.colores.map(([n, hex]) => ({ nombre: `${n} (${f.nombre})`, hex: hex as Appearance['cards'] })))
for (const [marca, b] of MARCAS.filter(([n]) => !/\(/.test(n) || PALETAS.some((p) => n === `${p.nombre} (${p.colores[0]![0]})`)))
  for (const { nombre, hex } of [...fijos, { nombre: 'Sin color', hex: 'blanco' as const }]) {
    const t = tonosDeGrupo({ cards: hex }, b)!
    const et = `${nombre} con ${marca}`
    revisar(t.length === SIN_REPETIR, `${et}: ${t.length} tonos`)
    revisar(t[0]!.solido === (hex === 'blanco' ? '#ffffff' : hex), `${et}: la primera no va en el color elegido, sino en ${t[0]!.solido}`)
    for (const [tema, fondo, texto, forma] of [['claro', 'solido', 'texto', 'forma'], ['oscuro', 'oscuro', 'textoOscuro', 'formaOscura']] as const)
      t.forEach((x, i) => {
        pares++
        const junto = t[(i + 1) % t.length]!
        revisar(t.findIndex((y) => y[fondo] === x[fondo]) === i, `${et} ${tema}: se repite ${x[fondo]}`)
        revisar(distancia(x[fondo], junto[fondo]) >= MINIMO, `${et} ${tema}: ${x[fondo]} y ${junto[fondo]} no se distinguen`)
        // En los grises de «Sin color» no hay figuras de fondo que separar: el texto va directo.
        for (const f of hex === 'blanco' ? [x[fondo]] : [x[fondo], mix(x[fondo], x[forma], 0.2)]) revisar(contrast(x[texto], f) >= 4.5, `${et} ${tema}: ${x[texto]} sobre ${f} da ${contrast(x[texto], f).toFixed(2)}:1`)
      })
    if (process.env.TABLA && marca === 'EDUGRID') console.log(`| ${nombre} | ${t.map((x) => x.solido).join(' ')} | ${t.map((x) => x.oscuro).join(' ')} |`)
  }

// Con un solo color, el reparto sigue el orden de la pantalla y lo que siempre va en color (accesos, hijas e hijos) lo conserva en «Sin color».
const tarjetas = ['a', 'b', 'c'].map((id, i) => ({ id, color: 'rubro-pagos', solida: i === 2 }))
assert.deepEqual([...coloresDeGrupo(tarjetas, { cards: '#c93a82' }, DEFAULT_BRANDING).values()], ['rubro-tono-1', 'rubro-tono-2', 'rubro-tono-3'])
const sinColor = [...coloresDeGrupo(tarjetas, { cards: 'blanco' }, DEFAULT_BRANDING).values()]
assert.deepEqual(sinColor.slice(0, 2), ['rubro-tono-1', 'rubro-tono-2'])
assert.match(sinColor[2]!, /^rubro-(?!tono)/)
assert.equal(tonosCss({ cards: 'seccion' }, DEFAULT_BRANDING), '', 'con el color de cada sección no hay hoja de tonos')

if (fallas.length) {
  console.error(fallas.slice(0, 40).map((x) => `✗ ${x}`).join('\n'), `\n${fallas.length} fallas`)
  process.exit(1)
}
console.log(`✓ Mensaje 121: ${grupos} grupos con ${MARCAS.length} marcas sin repetir color (las dos de junto más parecidas: ${peor.toFixed(3)}) y ${pares} tonos de un solo color, en claro y oscuro`)
