// Mensaje 118 — reglas de la pila de pestañas: cómo se reparten las tarjetas, cuál va al frente y qué pasa con lo guardado.
import assert from 'node:assert/strict'
import { appearanceOf, sinColoresDeMenu } from '../src/lib/appearance'
import { alFrente, MAXIMO_POR_PILA, repartir } from '../src/lib/pestanas'
import type { Meta } from '../src/data/types'

for (let total = 0; total <= 80; total++)
  for (const columnas of [1, 2, 3]) {
    const r = repartir(total, columnas)
    assert.equal(r.reduce((a, b) => a + b, 0), total, `${total} tarjetas en ${columnas} columnas: se pierde alguna`)
    if (total > 1) assert.ok(r.every((n) => n >= 2 && n <= MAXIMO_POR_PILA), `${total} en ${columnas}: ${r}`)
    if (total >= 2 * columnas) assert.equal(r.length % columnas, 0, `${total} en ${columnas}: queda un renglón incompleto (${r})`)
  }
console.log('✓ ninguna tarjeta se pierde, ni hay pilas de una sola o de más de seis')

assert.equal(alFrente(['a', 'b', 'c'], []), 'a')
assert.equal(alFrente(['a', 'b', 'c'], ['z', 'c', 'b']), 'c')
assert.equal(alFrente(['a', 'b'], ['borrada']), 'a')
console.log('✓ al frente va la última que se trajo; si ya no existe, la primera')

const meta = (appearance: unknown) => ({ appearance }) as Meta
// Mensaje 120: el encendido y apagado pasó a ser una de cuatro vistas; lo que ya estaba guardado se respeta.
assert.equal(appearanceOf(meta(undefined)).vistaTarjetas, 'encimadas')
assert.equal(appearanceOf(meta({ cards: 'blanco' })).vistaTarjetas, 'encimadas')
assert.equal(appearanceOf(meta({ pestanas: false })).vistaTarjetas, 'normales')
assert.equal(sinColoresDeMenu(appearanceOf(meta({ pestanas: false, menuColor: '#112233' }))).vistaTarjetas, 'normales')
console.log('✓ encimadas de fábrica, y haberlas apagado se conserva al cambiar de paleta')
