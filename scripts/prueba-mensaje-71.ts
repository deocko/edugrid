// Mensaje 71: correcciones de la auditoría del 15 de diciembre de 2026. Una comprobación por hallazgo, sin servidor.
// Uso: parte de `npm run prueba:api` (o con esbuild, como las demás pruebas).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { leerRegistro, MENSAJE_SIN_TERMINOS } from '../api/_lib/cuentas'
import { DOCUMENTOS, hashDocumento } from '../src/data/legal'
import seed from '../src/data/seed.json'
import { textosDe } from '../src/lib/idioma'
import { PAGINAS_PUBLICAS, urlPublica } from '../src/lib/paginasPublicas'
import { cotizar, DESCUENTO_FUNDADOR, MESES_COBRADOS_ANUAL, MESES_CONGELADO_FUNDADOR, TARIFAS_VIGENTES } from '../src/lib/planes'
import { centavosCampusMensual, tarifaCampusCentavos } from '../src/lib/productos'
import { EJEMPLOS_PRECIOS } from '../src/pages/Precios'

let n = 0
const paso = (m: string) => console.log(`✓ M71 ${++n}. ${m}`)
const es = textosDe('es')
const en = textosDe('en')
const leer = (ruta: string) => readFileSync(`${process.cwd()}/${ruta}`, 'utf8')

// 1. Precios: la página usa la escalera vigente sin cambios. Cifras literales: si alguien cambia un precio, esto falla.
assert.deepEqual(
  TARIFAS_VIGENTES.tramos.map((t) => [t.desde, Number.isFinite(t.hasta) ? t.hasta : null, t.tarifaCentavos]),
  [[1, 50, 1990], [51, 150, 1400], [151, 300, 1000], [301, 500, 700], [501, 900, 500], [901, null, 350]],
)
assert.equal(TARIFAS_VIGENTES.version, '2026-12-05')
assert.deepEqual([...EJEMPLOS_PRECIOS], [50, 100, 250, 500, 1000])
const esperados: Record<number, [number, number, number]> = {
  50: [995, 9950, 1170],
  100: [1695, 16950, 2045],
  250: [3395, 33950, 4270],
  500: [5295, 52950, 7045],
  1000: [7645, 76450, 11145],
}
for (const a of EJEMPLOS_PRECIOS) {
  const m = cotizar(a, 'mensual').total
  const an = cotizar(a, 'anual').total
  assert.deepEqual([m, an, m + centavosCampusMensual(a) / 100], esperados[a], `ejemplo de ${a} alumnos`)
}
assert.equal(tarifaCampusCentavos(), 350, 'campus virtual +$3.50 por alumno al mes')
assert.equal(MESES_COBRADOS_ANUAL, 10, 'anual a 10 mensualidades')
assert.equal(DESCUENTO_FUNDADOR, 0.5, 'Piloto Fundador 50 % el primer año')
assert.equal(MESES_CONGELADO_FUNDADOR, 24)
assert.equal(cotizar(100, 'mensual', true).total, 847.5, 'Fundador: la mitad del precio de lista')
assert.match(es.precios.implementacionTexto, /^\$0/)
assert.match(es.precios.migracionTexto, /Excel/)
assert.match(es.precios.intro, /incluyen IVA/)
for (const ruta of ['src/pages/Inicio.tsx', 'src/pages/publico/MarcoPublico.tsx', 'src/pages/cuenta/RegistroEscuela.tsx', 'src/pages/cuenta/AuthLayout.tsx'])
  assert.match(leer(ruta), /to="\/precios"/, `${ruta} enlaza a /precios`)
assert.match(leer('src/App.tsx'), /path="\/precios" element={<Precios \/>}/)
paso('precios públicos en /precios: escalera vigente completa, ejemplos 50–1,000 con anual y campus, Fundador, $0 de implementación, migración; enlazada desde el inicio, el pie y el registro')

// 2. Registro: sin la casilla no se crea la cuenta (el servidor lo rechaza; la pantalla no lo manda, e2e-mensaje-23).
const registro = { escuela: { nombre: 'Colegio Prueba 71', niveles: ['primaria'], correoContacto: 'contacto.m71@example.com' }, admin: { nombre: 'Dirección', correo: 'dir.m71@example.com', contrasena: 'Prueba-71-segura' } }
for (const acepta of [undefined, false, 'si', 1]) assert.throws(() => leerRegistro({ ...registro, aceptaTerminos: acepta }), new RegExp(MENSAJE_SIN_TERMINOS.slice(0, 30)))
assert.equal(leerRegistro({ ...registro, aceptaTerminos: true }).aceptaTerminos, true)
const casilla = leer('src/components/AceptarTerminos.tsx')
assert.match(casilla, /to="\/terminos"/)
assert.match(casilla, /to="\/aviso-privacidad"/)
paso('registro: sin aceptar términos y aviso (o con un valor que no sea true) el servidor no crea la cuenta; la casilla enlaza #/terminos y #/aviso-privacidad')

// 3. Documentos citados: publicados, enlazados entre sí y con el mismo texto firmado (hash) que antes.
const hashesAntes: Record<string, string> = {
  terminos: 'c0b6f354fcea05d3dfbb94078f49da98ac95c32bb5e28e87ef339611d97c8d0a',
  'aviso-privacidad': '24b80e66f087197e65d74d1815091a15198c0714101805f5eb0ca8d930611978',
  'acuerdo-tratamiento': 'a4d31e397e8c0d96f8222bafc99476447ea6ccdea00426da38aabebeed3dd005',
  'licencia-uso': 'fbd741333f72195b60311de525fd39be19bf089e03f1b7733f33deff51fac06c',
}
for (const id of Object.keys(DOCUMENTOS)) assert.equal(await hashDocumento(id as never), hashesAntes[id], `texto de ${id} sin cambios`)
const marco = leer('src/pages/legal/DocumentoLegal.tsx')
assert.match(marco, /data-documentos-relacionados/)
assert.match(marco, /data-borrador-legal/, 'el letrero de borrador sigue')
assert.match(es.legal.borrador, /^BORRADOR/)
for (const doc of ['[RAZÓN SOCIAL]', '[DOMICILIO]']) assert.ok(JSON.stringify(DOCUMENTOS['acuerdo-tratamiento']).includes(doc), `corchete ${doc} visible`)
paso('Acuerdo de Tratamiento y Licencia de Uso publicados y enlazados desde el aviso y los términos (y entre todos), con el letrero de borrador y los corchetes; el texto firmado no cambió')

// 4. Sitemap y títulos/descripciones por página.
const sitemap = leer('public/sitemap.xml')
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
assert.deepEqual(locs, [urlPublica('/'), ...PAGINAS_PUBLICAS.map((p) => urlPublica(p.ruta))])
assert.ok(locs.includes('https://edugrid.mx/precios/') && locs.length >= 11)
for (const p of PAGINAS_PUBLICAS) {
  assert.match(p.titulo, / · EDUGRID$/)
  assert.ok(p.descripcion.length >= 50 && p.descripcion.length <= 200, `descripción de ${p.ruta}: ${p.descripcion.length} caracteres`)
}
assert.equal(new Set(PAGINAS_PUBLICAS.map((p) => p.descripcion)).size, PAGINAS_PUBLICAS.length, 'descripciones distintas')
assert.match(leer('public/tema.js'), /edugrid-ruta/)
paso(`sitemap con la raíz y ${PAGINAS_PUBLICAS.length} páginas públicas con dirección propia, cada una con su título y descripción`)

// 5. Nombres unificados y descripciones iguales en el inicio y en cada página de módulo.
assert.equal(es.inicio.tarjetas.alumnos, 'Alumnado')
for (const id of ['academico', 'alumnos', 'asistencia', 'administracion'] as const) {
  const p = PAGINAS_PUBLICAS.find((x) => x.ruta === `/modulo/${id}`)
  assert.equal(p?.descripcion, es.inicio.modulos[id].descripcion, `descripción de ${id}`)
  assert.equal(p?.titulo, `${es.inicio.tarjetas[id]} · EDUGRID`)
}
assert.match(leer('src/pages/Inicio.tsx'), /I\.modulos\[c\.id\]\.descripcion/, 'el inicio usa la misma descripción que la página del módulo')
paso('«Alumnado» en tarjetas, páginas y descripciones; inicio y página de cada módulo con el mismo texto')

// 6. Demo con nivel superior y «Kínder» con acento.
const grupoUni = seed.groups.find((g) => g.id === 'gr-car-isc-1A')
assert.ok(grupoUni?.homeroomTeacherId, '1° semestre A de ISC tiene titular')
const docenteUni = seed.teachers.find((t) => t.id === grupoUni.homeroomTeacherId)
assert.ok(docenteUni?.active, 'la docente universitaria aparece en «Ver demo» → Docente')
const alumnadoUni = seed.students.filter((s) => s.groupId === 'gr-car-isc-1A' && s.status === 'activo')
assert.ok(alumnadoUni.length >= 1, 'estudiantes de universidad en «Ver demo» → Estudiante')
assert.ok(seed.assignments.some((a) => a.groupId === 'gr-car-isc-1A' && a.teacherId === docenteUni.id))
assert.ok(seed.schedule.some((h) => h.groupId === 'gr-car-isc-1A'), 'con horario')
assert.ok(seed.subjects.some((s) => s.level === 'universidad'))
const visibles: string[] = []
const recorrer = (v: unknown, k = '') => {
  if (typeof v === 'string') {
    if (!/^(id|level|groupId|gradeId|subjectId|.*Id|kind|color)$/.test(k)) visibles.push(v)
  } else if (Array.isArray(v)) v.forEach((x) => recorrer(x, k))
  else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) if (kk !== 'amounts') recorrer(x, kk)
}
recorrer(seed)
assert.deepEqual(visibles.filter((s) => /\bkinder\b/i.test(s)), [], 'ningún «kinder» sin acento en los textos de la demo')
assert.equal(es.registro.niveles_.kinder, 'Kínder')
paso(`demo con universidad (${docenteUni.firstName} ${docenteUni.lastName} y ${alumnadoUni.length} estudiantes de ISC 1° A) y «Kínder» con acento en toda la demo`)

// 7. Preguntas frecuentes: solo campus virtual; «Contáctanos» no abre el registro ni promete un canal que no existe.
for (const t of [es, en]) {
  const texto = JSON.stringify(t.inicio.preguntas)
  assert.ok(!/aula virtual|virtual classroom/i.test(texto), 'sin «aula virtual» como módulo aparte')
}
assert.ok(!/aula virtual/i.test(leer('index.html')), 'JSON-LD sin «aula virtual»')
// Mensaje 73: las preguntas frecuentes (y su tarjeta de dudas) viven en su propio componente, en el inicio y en /preguntas-frecuentes.
const inicio = leer('src/pages/publico/PreguntasFrecuentes.tsx')
assert.match(inicio, /const CORREO_CONTACTO = ''/, 'sin correo de contacto inventado')
assert.match(inicio, /<Link to="\/precios" \{\.\.\.contacto\(I\.contactoBoton\)\}/)
assert.ok(!/registro-escuela" \{\.\.\.contacto/.test(inicio), 'el botón de contacto ya no abre el registro')
assert.ok(!/Contáctanos|Escríbenos|respondemos/.test(es.inicio.contactoTitulo + es.inicio.contactoTexto + es.inicio.contactoBoton), 'sin prometer respuesta')
// Mensaje 77: ya no se admite que falta un canal de contacto (lo cubre prueba-mensaje-77).
assert.ok(!/canal de contacto/.test(es.inicio.contactoTexto))
paso('preguntas frecuentes solo con campus virtual; la tarjeta de dudas lleva a precios y prueba gratuita sin prometer respuesta')

console.log(`Mensaje 71: ${n} comprobaciones en verde.`)
