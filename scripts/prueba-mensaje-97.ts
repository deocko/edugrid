// Mensaje 97: tonos del menú de abajo del celular (src/lib/menuColor.ts). El predeterminado, las opciones de la escuela,
// que no se mezcle con el menú lateral, y 4.5:1 en íconos y nombres (también lo activo) con cualquier color y marca.
import assert from 'node:assert/strict'
import type { Appearance, Meta } from '../src/data/types'
import { appearanceOf, DEFAULT_APPEARANCE } from '../src/lib/appearance'
import { contrast, DEFAULT_BRANDING } from '../src/lib/branding'
import { menuCss, tonosBarra, tonosMenu, type TemaMenu } from '../src/lib/menuColor'

const TEMAS: TemaMenu[] = ['claro', 'oscuro']
const con = (menuAbajo: Appearance['menuAbajo'], menuAbajoColor?: string): Appearance => ({ ...DEFAULT_APPEARANCE, menuAbajo, ...(menuAbajoColor ? { menuAbajoColor } : {}) })
const guardado = (a: unknown) => appearanceOf({ appearance: a } as Meta)

assert.equal(guardado(undefined).menuAbajo, 'contraste', 'sin elección, Contraste')
assert.deepEqual(guardado({ menuLateral: 'tema' }), { cards: 'seccion', menuLateral: 'tema', menuAbajo: 'contraste' }, 'una escuela que ya eligió su menú lateral lo conserva y estrena la barra en Contraste')
assert.deepEqual(guardado({ menuAbajo: 'otro', menuAbajoColor: 'red}body{display:none' }), DEFAULT_APPEARANCE, 'solo opciones conocidas y colores #RRGGBB llegan a la hoja de estilos')

const [claro, oscuro] = TEMAS.map((t) => tonosBarra(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING))
assert.equal(claro!.fondo, '#101d32', 'modo claro: barra marina')
assert.deepEqual([oscuro!.fondo, oscuro!.tinta], ['#f9fbfd', '#243247'], 'modo oscuro: barra clara')
assert.deepEqual(TEMAS.map((t) => tonosBarra(con('tema'), t, DEFAULT_BRANDING).fondo), ['#f9fbfd', '#101d32'], '«Según el tema» es lo contrario')
assert.match(menuCss(DEFAULT_APPEARANCE, DEFAULT_BRANDING), /^:root\{.*--c-barra:#101d32;.*\}\n\.dark\{.*--c-barra:#f9fbfd;/, 'los dos temas en la misma hoja')
// Cada menú con su opción.
for (const t of TEMAS) {
  assert.deepEqual(tonosMenu(con('propio', '#1f7a4d'), t, DEFAULT_BRANDING), tonosMenu(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING), 'la barra no cambia el menú lateral')
  assert.deepEqual(tonosBarra({ ...DEFAULT_APPEARANCE, menuLateral: 'propio', menuColor: '#1f7a4d' }, t, DEFAULT_BRANDING), tonosBarra(DEFAULT_APPEARANCE, t, DEFAULT_BRANDING), 'el menú lateral no cambia la barra')
}

const niveles = ['00', '33', '66', '80', '99', 'cc', 'ff']
const colores = niveles.flatMap((r) => niveles.flatMap((g) => niveles.map((b) => `#${r}${g}${b}`)))
const marcas = [['#1769d2', '#35c5d9'], ['#8c1d40', '#f0a500'], ['#1f7a4d', '#f2b632'], ['#111111', '#222222'], ['#fde68a', '#7c2d12'], ['#a5d8ff', '#ffffff']].map(([primary, accent]) => ({ logo: null, primary: primary!, accent: accent! }))
let justo = Infinity
let n = 0
for (const marca of marcas)
  for (const look of [con('contraste'), con('tema'), con('propio'), ...colores.map((c) => con('propio', c))])
    for (const tema of TEMAS) {
      const m = tonosBarra(look, tema, marca)
      const que = `${look.menuAbajo} ${look.menuAbajoColor ?? ''} ${tema}, marca ${marca.primary}`
      if (look.menuAbajo !== 'propio') assert.notEqual(m.activo, m.tinta, `lo activo cambia de color (${que})`)
      for (const c of [m.tinta, m.fuerte, m.activo]) {
        const v = contrast(c, m.fondo)
        justo = Math.min(justo, v)
        assert.ok(v >= 4.5, `${c} sobre ${m.fondo} (${que}): ${v.toFixed(2)}`)
      }
      assert.ok(contrast(m.foco, m.fondo) >= 3, `foco ${m.foco} sobre ${m.fondo} (${que})`)
      n++
    }
console.log(`✓ Mensaje 97: ${n} combinaciones del menú de abajo; lo más justo ${justo.toFixed(2)}:1`)
