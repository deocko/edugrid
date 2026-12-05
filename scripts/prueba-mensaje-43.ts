// Pruebas unitarias del motor de precios escalonado proporcional (Mensaje 43 v3).
// Todos los montos con IVA incluido. Corre dentro de `npm run prueba:api`.
import assert from 'node:assert/strict'
import { calcularPrecio, centavosMensuales, cotizar, crecimiento, desglosarIva, MESES_COBRADOS_ANUAL, TRAMOS } from '../src/lib/planes'

const ok = (m: string) => console.log(`✓ ${m}`)

// [alumnos, mensual, anual, fundador mensual, por alumno] — la tabla del Mensaje 43 v3.
const EJEMPLOS: [number, number, number, number, number][] = [
  [30, 597, 5970, 298.5, 19.9],
  [49, 975.1, 9751, 487.55, 19.9],
  [50, 995, 9950, 497.5, 19.9],
  [51, 1009, 10090, 504.5, 19.78],
  [100, 1695, 16950, 847.5, 16.95],
  [150, 2395, 23950, 1197.5, 15.97],
  [151, 2405, 24050, 1202.5, 15.93],
  [200, 2895, 28950, 1447.5, 14.48],
  [300, 3895, 38950, 1947.5, 12.98],
  [301, 3902, 39020, 1951, 12.96],
  [500, 5295, 52950, 2647.5, 10.59],
  [501, 5300, 53000, 2650, 10.58],
  [900, 7295, 72950, 3647.5, 8.11],
  [901, 7298.5, 72985, 3649.25, 8.1],
  [1000, 7645, 76450, 3822.5, 7.65],
]

for (const [n, mensual, anual, fundador, porAlumno] of EJEMPLOS) {
  const p = calcularPrecio(n)
  assert.equal(p.precioMensual, mensual, `${n} alumnos: mensual`)
  assert.equal(p.precioAnual, anual, `${n} alumnos: anual`)
  assert.equal(p.porAlumno, porAlumno, `${n} alumnos: por alumno`)
  assert.equal(cotizar(n, 'mensual', true).total, fundador, `${n} alumnos: fundador mensual`)
  assert.equal(cotizar(n, 'anual', true).total, anual / 2, `${n} alumnos: fundador anual`)
  const m = cotizar(n, 'mensual')
  assert.equal(m.total, mensual, `${n} alumnos: el total ES el precio (IVA incluido, nada encima)`)
  assert.equal(Math.round((m.subtotal + m.iva) * 100), Math.round(m.total * 100), `${n} alumnos: subtotal + IVA = total`)
  assert.equal(m.subtotal, Math.round((mensual / 1.16) * 100) / 100, `${n} alumnos: subtotal = total / 1.16`)
}
ok(`los ${EJEMPLOS.length} ejemplos de la tabla: mensual, anual 10x, Fundador 50 % y costo por alumno`)

assert.equal(MESES_COBRADOS_ANUAL, 10)
for (let n = 1; n <= 1200; n++) assert.equal(centavosMensuales(n) * 10, Math.round(calcularPrecio(n).precioAnual * 100), `${n}: anual = 10 × mensual`)
ok('anual = 10 × mensual de 1 a 1,200 alumnos (12 meses de servicio)')

// El costo promedio nunca sube y cada alumno cuesta lo mismo o menos que el anterior (sin saltos).
const tarifasNuevas = new Set(TRAMOS.slice(1).map((t) => t.tarifaCentavos))
let cruces = 0
for (let n = 2; n <= 1200; n++) {
  const antes = centavosMensuales(n - 1)
  const ahora = centavosMensuales(n)
  assert.ok(ahora / n <= antes / (n - 1) + 1e-9, `${n}: el costo promedio por alumno no sube`)
  const delta = ahora - antes
  const tramo = TRAMOS.find((t) => t.desde === n)
  if (tramo) {
    cruces++
    assert.equal(delta, tramo.tarifaCentavos, `${n}: al cruzar de tramo el total sube solo la tarifa del tramo nuevo`)
    assert.ok(tarifasNuevas.has(delta))
  } else assert.equal(delta, TRAMOS.find((t) => n <= t.hasta)!.tarifaCentavos, `${n}: el alumno paga la tarifa de su tramo`)
  assert.ok(delta <= centavosMensuales(n - 1) - centavosMensuales(Math.max(0, n - 2)) || n === 2, `${n}: ningún alumno cuesta más que el anterior`)
}
assert.equal(cruces, 5)
assert.deepEqual(TRAMOS.slice(1).map((t, i) => Math.round((t.tarifaCentavos / TRAMOS[i]!.tarifaCentavos) * 1000) / 10), [70.4, 71.4, 70, 71.4, 70])
ok('de 1 a 1,200 alumnos el costo por alumno nunca sube; al cruzar de tramo el total sube $14.00, $10.00, $7.00, $5.00 o $3.50; cada tramo ≈ 70 % del anterior')

assert.deepEqual(desglosarIva(116), { subtotal: 100, iva: 16, total: 116 })
const g = crecimiento(150, 200)
assert.deepEqual(g, { alumnosNuevos: 50, porAlumnoAntes: 15.97, porAlumnoAhora: 14.48, bajo: true })
assert.equal(crecimiento(30, 40).bajo, false, 'dentro de los primeros 50 el costo por alumno se queda en $19.90')
ok('desglose con IVA incluido y explicación de crecimiento (150 → 200: $15.97 → $14.48 por alumno)')
