// Mensaje 95: tonos del menú lateral (src/lib/menuColor.ts). El predeterminado, las opciones de la escuela y el contraste
// de texto (4.5:1) e íconos y bordes (3:1) con cualquier color propio y cualquier marca.
import assert from 'node:assert/strict'
import type { Appearance, Meta } from '../src/data/types'
import { appearanceOf, DEFAULT_APPEARANCE } from '../src/lib/appearance'
import { contrast, DEFAULT_BRANDING } from '../src/lib/branding'
import { menuCss, tonosMenu, type TemaMenu } from '../src/lib/menuColor'

const TEMAS: TemaMenu[] = ['claro', 'oscuro']
const con = (menuLateral: Appearance['menuLateral'], menuColor?: string): Appearance => ({ ...DEFAULT_APPEARANCE, menuLateral, ...(menuColor ? { menuColor } : {}) })
const guardado = (a: unknown) => appearanceOf({ appearance: a } as Meta)

assert.deepEqual(guardado(undefined), { cards: 'seccion', menuLateral: 'contraste', menuAbajo: 'contraste', vistaTarjetas: 'encimadas' }, 'sin elección, Contraste')
assert.deepEqual(guardado({ cards: 'verde', menu: 'rosa' }), { cards: '#14603a', menuLateral: 'contraste', menuAbajo: 'contraste', vistaTarjetas: 'encimadas' }, 'el color viejo de la barra de abajo se ignora')
assert.deepEqual(guardado({ cards: 'verde', menuLateral: 'otro', menuColor: 'red}body{display:none' }), { cards: '#14603a', menuLateral: 'contraste', menuAbajo: 'contraste', vistaTarjetas: 'encimadas' }, 'solo opciones conocidas y colores #RRGGBB llegan a la hoja de estilos')

const claro = tonosMenu(DEFAULT_APPEARANCE, 'claro', DEFAULT_BRANDING)
const oscuro = tonosMenu(DEFAULT_APPEARANCE, 'oscuro', DEFAULT_BRANDING)
assert.equal(claro.fondo, '#101d32', 'modo claro: menú marino')
assert.deepEqual([oscuro.fondo, oscuro.tinta], ['#f9fbfd', '#243247'], 'modo oscuro: menú claro')
assert.match(menuCss(DEFAULT_APPEARANCE, DEFAULT_BRANDING), /^:root\{--c-menu:#101d32;.*\}\n\.dark\{--c-menu:#f9fbfd;/, 'los dos temas en la misma hoja')

const niveles = ['00', '33', '66', '80', '99', 'cc', 'ff']
const colores = niveles.flatMap((r) => niveles.flatMap((g) => niveles.map((b) => `#${r}${g}${b}`)))
const marcas = [['#1769d2', '#35c5d9'], ['#8c1d40', '#f0a500'], ['#1f7a4d', '#f2b632'], ['#111111', '#222222'], ['#fde68a', '#7c2d12'], ['#a5d8ff', '#ffffff']].map(([primary, accent]) => ({ logo: null, primary: primary!, accent: accent! }))
let texto = Infinity
let icono = Infinity
let n = 0
for (const marca of marcas)
  for (const look of [con('contraste'), con('tema'), con('propio'), ...colores.map((c) => con('propio', c))])
    for (const tema of TEMAS) {
      const m = tonosMenu(look, tema, marca)
      const que = `${look.menuLateral} ${look.menuColor ?? ''} ${tema}, marca ${marca.primary}`
      for (const t of [m.tinta, m.fuerte]) for (const f of [m.fondo, m.hover]) {
        const c = contrast(t, f)
        texto = Math.min(texto, c)
        assert.ok(c >= 4.5, `texto ${t} sobre ${f} (${que}): ${c.toFixed(2)}`)
      }
      for (const t of [m.control, m.aviso, m.foco]) {
        const c = contrast(t, m.fondo)
        icono = Math.min(icono, c)
        assert.ok(c >= 3, `${t} sobre ${m.fondo} (${que}): ${c.toFixed(2)}`)
      }
      n++
    }
console.log(`✓ Mensaje 95: ${n} combinaciones de menú; texto más justo ${texto.toFixed(2)}:1, íconos y bordes ${icono.toFixed(2)}:1`)
