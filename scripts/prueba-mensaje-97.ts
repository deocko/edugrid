// Mensaje 97: tonos del menú de abajo del celular (src/lib/menuColor.ts). El predeterminado, las opciones de la escuela,
// que no se mezcle con el menú lateral, y 4.5:1 en íconos y nombres con cualquier color y marca. Mensaje 103: la cápsula de
// la opción activa se separa 3:1 de la barra y lo que va encima (y el contador de avisos, dentro y fuera) da 4.5:1.
// TABLA=1 imprime los colores de la cápsula por opción.
import assert from 'node:assert/strict'
import type { Appearance, Meta } from '../src/data/types'
import { appearanceOf, DEFAULT_APPEARANCE } from '../src/lib/appearance'
import { contrast, DEFAULT_BRANDING } from '../src/lib/branding'
import { menuCss, tonosBarra, tonosMenu, type TemaMenu } from '../src/lib/menuColor'

const TEMAS: TemaMenu[] = ['claro', 'oscuro']
const con = (menuAbajo: Appearance['menuAbajo'], menuAbajoColor?: string): Appearance => ({ ...DEFAULT_APPEARANCE, menuAbajo, ...(menuAbajoColor ? { menuAbajoColor } : {}) })
const guardado = (a: unknown) => appearanceOf({ appearance: a } as Meta)

assert.equal(guardado(undefined).menuAbajo, 'contraste', 'sin elección, Contraste')
assert.deepEqual(guardado({ menuLateral: 'tema' }), { cards: 'seccion', menuLateral: 'tema', menuAbajo: 'contraste', vistaTarjetas: 'encimadas' }, 'una escuela que ya eligió su menú lateral lo conserva y estrena la barra en Contraste')
assert.deepEqual(guardado({ menuAbajo: 'otro', menuAbajoColor: 'red}body{display:none' }), DEFAULT_APPEARANCE, 'solo opciones conocidas y colores #RRGGBB llegan a la hoja de estilos')

const [claro, oscuro] = TEMAS.map((t) => tonosBarra(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING))
assert.equal(claro!.fondo, '#101d32', 'modo claro: barra marina')
assert.deepEqual([oscuro!.fondo, oscuro!.tinta], ['#f9fbfd', '#243247'], 'modo oscuro: barra clara')
assert.deepEqual(TEMAS.map((t) => tonosBarra(con('tema'), t, DEFAULT_BRANDING).fondo), ['#f9fbfd', '#101d32'], '«Según el tema» es lo contrario')
assert.match(menuCss(DEFAULT_APPEARANCE, DEFAULT_BRANDING), /^:root\{.*--c-barra:#101d32;.*\}\n\.dark\{.*--c-barra:#f9fbfd;/, 'los dos temas en la misma hoja')
// Mensaje 103: cápsula cian con texto marino sobre la barra marina; marina con texto claro sobre la barra clara.
assert.deepEqual([claro!.capsula, claro!.activo], ['#35c5d9', '#101d32'], 'modo claro: cápsula cian')
assert.deepEqual([oscuro!.capsula, oscuro!.activo], ['#101d32', '#f9fbfd'], 'modo oscuro: cápsula marina')
if (process.env.TABLA)
  for (const [nombre, look] of [['Contraste', con('contraste')], ['Según el tema', con('tema')], ...['#1769d2', '#808080', '#f2b632', '#ffffff', '#000000', '#1f7a4d', '#35c5d9'].map((c) => [`Propio ${c}`, con('propio', c)] as const)] as [string, Appearance][])
    for (const t of TEMAS) {
      const m = tonosBarra(look, t, DEFAULT_BRANDING)
      console.log(`| ${nombre} | ${t} | ${m.fondo} | ${m.capsula} | ${m.activo} | ${contrast(m.capsula, m.fondo).toFixed(2)}:1 | ${contrast(m.activo, m.capsula).toFixed(2)}:1 |`)
    }
// Cada menú con su opción.
for (const t of TEMAS) {
  assert.deepEqual(tonosMenu(con('propio', '#1f7a4d'), t, DEFAULT_BRANDING), tonosMenu(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING), 'la barra no cambia el menú lateral')
  assert.deepEqual(tonosBarra({ ...DEFAULT_APPEARANCE, menuLateral: 'propio', menuColor: '#1f7a4d' }, t, DEFAULT_BRANDING), tonosBarra(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING), 'el menú lateral no cambia la barra')
}

const niveles = ['00', '33', '66', '80', '99', 'cc', 'ff']
const colores = niveles.flatMap((r) => niveles.flatMap((g) => niveles.map((b) => `#${r}${g}${b}`)))
const marcas = [['#1769d2', '#35c5d9'], ['#8c1d40', '#f0a500'], ['#1f7a4d', '#f2b632'], ['#111111', '#222222'], ['#fde68a', '#7c2d12'], ['#a5d8ff', '#ffffff']].map(([primary, accent]) => ({ logo: null, primary: primary!, accent: accent! }))
let justo = Infinity
let justoCapsula = Infinity
let n = 0
for (const marca of marcas)
  for (const look of [con('contraste'), con('tema'), con('propio'), ...colores.map((c) => con('propio', c))])
    for (const tema of TEMAS) {
      const m = tonosBarra(look, tema, marca)
      const que = `${look.menuAbajo} ${look.menuAbajoColor ?? ''} ${tema}, marca ${marca.primary}`
      for (const [c, f] of [[m.tinta, m.fondo], [m.fuerte, m.fondo], [m.activo, m.capsula]] as const) {
        const v = contrast(c, f)
        justo = Math.min(justo, v)
        assert.ok(v >= 4.5, `${c} sobre ${f} (${que}): ${v.toFixed(2)}`)
      }
      const v = contrast(m.capsula, m.fondo)
      justoCapsula = Math.min(justoCapsula, v)
      assert.ok(v >= 3, `cápsula ${m.capsula} sobre ${m.fondo} (${que}): ${v.toFixed(2)}`)
      assert.ok(contrast(m.foco, m.fondo) >= 3, `foco ${m.foco} sobre ${m.fondo} (${que})`)
      n++
    }
console.log(`✓ Mensaje 97: ${n} combinaciones del menú de abajo; lo más justo, texto ${justo.toFixed(2)}:1 y cápsula ${justoCapsula.toFixed(2)}:1`)
