// Mensaje 81: titular del inicio «Gestiona todo en tu escuela» y su subtítulo, en español e inglés.
// Uso: parte de `npm run prueba:api`. Con PRUEBA_DIST=1 (después de `npm run build`) revisa el inicio prerenderizado.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { textosDe } from '../src/lib/idioma'

const ESPERADO = {
  es: ['Gestiona todo', 'en tu escuela', 'Alumnos, pagos, calificaciones y comunicación con las familias, desde un solo lugar.', 'La gestión escolar, en un solo lugar.'],
  en: ['Manage everything', 'at your school', 'Students, payments, grades and communication with families, from a single place.', 'School management, all in one place.'],
} as const

for (const idioma of ['es', 'en'] as const) {
  const { inicio, layout } = textosDe(idioma)
  assert.deepEqual([inicio.tituloResaltado, inicio.tituloResto, inicio.subtitulo, layout.esloganAcceso], ESPERADO[idioma])
  assert.ok(!/\btodo\b|\beverything\b/i.test(inicio.subtitulo), `subtítulo (${idioma}) repite la palabra del titular`)
  assert.ok(!JSON.stringify([inicio.tituloResaltado, inicio.tituloResto, inicio.subtitulo]).includes('®'))
}
console.log('✓ M81 1. titular y subtítulo en español e inglés, sin repetir «todo»; el lema no cambió')

if (process.env.PRUEBA_DIST === '1') {
  const html = readFileSync('dist/index.html', 'utf8')
  const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => m[1]!.replace(/<!--.*?-->|<[^>]+>/g, ''))
  assert.deepEqual(h1, ['Gestiona todo en tu escuela'])
  assert.ok(html.includes(ESPERADO.es[2]), 'el inicio prerenderizado no trae el subtítulo')
  assert.ok(!html.includes('Todo tu entorno educativo'), 'el inicio prerenderizado trae el titular anterior')
  console.log('✓ M81 2. inicio prerenderizado con un solo h1 y el subtítulo nuevos')
}
