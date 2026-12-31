// Mensaje 117: todo texto de interfaz tiene su inglés. Lee el código (sin navegador): si alguien agrega un texto en español
// y no lo pone en src/lib/ingles/diccionario.json, falla y dice cuál. Lo que se ve en pantalla lo revisa e2e-mensaje-117.
// Uso: npm run prueba:ingles-textos      (node scripts/textos-interfaz.mjs lista lo que falta)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildSync } from 'esbuild'
import { textosDeInterfaz } from './textos-interfaz.mjs'

const json = (n) => JSON.parse(readFileSync(new URL(`../src/lib/ingles/${n}.json`, import.meta.url), 'utf8'))
const diccionario = json('diccionario')
const colores = json('colores')
const codigo = buildSync({ entryPoints: [new URL('../src/lib/ingles/traduce.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false }).outputFiles[0].text
const { creaTraductor } = await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`)
const paso = (t) => console.log(`✓ ${t}`)

const textos = [...textosDeInterfaz().keys()]
assert.ok(textos.length > 2500, `solo se encontraron ${textos.length} textos: ¿cambió la forma de leerlos?`)
const faltan = textos.filter((t) => !(t in diccionario))
assert.deepEqual(faltan, [], `${faltan.length} textos sin inglés en src/lib/ingles/diccionario.json`)
paso(`${textos.length} textos de interfaz, todos con su inglés`)

const marcas = (s) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join()
const cojos = Object.entries(diccionario).filter(([es, en]) => !en.trim() || marcas(es) !== marcas(en))
assert.deepEqual(cojos, [], 'traducciones vacías o que pierden un dato ({0}, {1}…)')
// Nombres propios, ejemplos y valores que la plantilla de Excel pide tal cual en español.
const FIJO = /«Iniciar sesión con Google»|Sofía|López|Ramírez|Kínder|Salón 3|Licenciada en Educación Primaria|Constancia de Situación Fiscal/g
const enEspanol = Object.entries({ ...diccionario, ...colores }).filter(([, en]) => /[¿¡ñáíóú]|\b(el|los|las|del|para|con|que|una|escuela|alumnos)\b/i.test(en.replace(FIJO, '')) && !/Diseño|Computación|México|Querétaro|Bogotá/.test(en))
assert.deepEqual(enEspanol, [], 'traducciones que conservan español')
paso('ninguna pierde un dato ni conserva español')

// El traductor: patrones, fechas, cifras y, sobre todo, lo que NO debe tocar.
const propio = new Set(['Pagos pendientes', 'Rosa'])
const t = creaTraductor(diccionario, (s) => propio.has(s), colores)
for (const [es, en] of [
  ['Ir a avisos', 'Go to announcements'],
  ['Hola, Laura', 'Hello, Laura'],
  ['Avisos sin leer', 'Unread announcements'],
  ['Primaria', 'Elementary school'],
  ['4° de primaria A', '4th grade A'],
  ['4 estudiantes · Titular: Carmen Escobedo Salinas · Salón 104', '4 students · Homeroom: Carmen Escobedo Salinas · Room 104'],
  ['Colegiatura de noviembre 2026', 'Tuition for November 2026'],
  ['$3,900.00', '$3,900.00'],
  ['Regina Méndez Ortega', 'Regina Méndez Ortega'],
  ['Recuerden que el viernes 27 no hay clases por Consejo Técnico.', 'Recuerden que el viernes 27 no hay clases por Consejo Técnico.'],
  ['Pagos pendientes', 'Pagos pendientes'],
  ['Rosa', 'Rosa'],
]) assert.equal(t(es), en, `«${es}»`)
paso('traduce frases con datos, fechas y grados, y deja igual lo que escribió la escuela y los nombres')
console.log('✓ Mensaje 117 (textos)')
