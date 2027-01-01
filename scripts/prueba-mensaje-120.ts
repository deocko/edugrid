// Mensaje 120 — reglas de la vista de tarjetas: las cuatro opciones, lo que se hereda del encendido y apagado de antes,
// qué vista usa cada pantalla y cómo se reparten las tarjetas en los carruseles.
import assert from 'node:assert/strict'
import type { Meta } from '../src/data/types'
import { appearanceOf, sinColoresDeMenu, VISTAS_TARJETAS } from '../src/lib/appearance'
import { acomodoDe, MAXIMO_POR_TIRA, repartirTiras } from '../src/lib/pestanas'

const look = (appearance: unknown) => appearanceOf({ appearance } as Meta)
const vista = (appearance: unknown) => look(appearance).vistaTarjetas
assert.equal(vista({ pestanas: true }), 'encimadas')
assert.equal(vista({ pestanas: false }), 'normales')
assert.equal(vista({ cards: 'blanco' }), 'encimadas')
for (const v of VISTAS_TARJETAS) {
  assert.equal(vista({ vistaTarjetas: v }), v)
  assert.equal(vista({ vistaTarjetas: v, pestanas: false }), v, 'lo elegido manda sobre lo de antes')
  assert.equal(sinColoresDeMenu(look({ vistaTarjetas: v })).vistaTarjetas, v, 'cambiar de paleta conserva la vista')
}
assert.equal(vista({ vistaTarjetas: 'otra', pestanas: false }), 'normales')
assert.equal(vista({ vistaTarjetas: 7 }), 'encimadas')
// Guardar otra cosa de Marca (un color) escribe la vista heredada: no se pierde.
assert.equal(vista({ ...look({ pestanas: false }), cards: 'blanco' }), 'normales')
console.log('✓ encendido queda en Encimadas, apagado en Normales, y lo elegido después manda')

const PILAS = ['inicio', 'esencial', 'secciones', 'aulas', 'lista-aviso']
assert.deepEqual(PILAS.map((p) => acomodoDe('mixta', p)), ['encimadas', 'encimadas', 'deslizables', 'deslizables', 'deslizables'])
for (const v of ['normales', 'encimadas', 'deslizables'] as const) assert.ok(PILAS.every((p) => acomodoDe(v, p) === v))
console.log('✓ Mixta: encimadas en los inicios y deslizables en los listados')

for (let total = 0; total <= 100; total++) {
  const r = repartirTiras(total)
  assert.equal(r.reduce((a, b) => a + b, 0), total, `${total} tarjetas: se pierde alguna (${r})`)
  if (total > 1) assert.ok(r.every((n) => n >= 2 && n <= MAXIMO_POR_TIRA), `${total}: ${r}`)
}
console.log('✓ ninguna tarjeta se pierde, ni hay carruseles de una sola o de más de ocho')
