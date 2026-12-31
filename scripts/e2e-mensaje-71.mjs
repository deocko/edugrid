// Mensaje 71: correcciones de la auditoría del 15 de diciembre, en el navegador (la demo basta, sin servidor).
// Uso:
//   npm run build && npx vite preview --port 4173
//   QA_URL=http://localhost:4173/edugrid/ node scripts/e2e-mensaje-71.mjs
// Capturas en QA_SALIDA (por defecto qa-output/m71). El contraste de las páginas tocadas lo mide e2e-contraste-publico.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m71'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}

const navegador = await chromium.launch()
const pagina = async ({ ancho = 390, tema = 'light' } = {}) => {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: 900 }, colorScheme: tema })
  return ctx.newPage()
}
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (d > 0) fail(`${que}: la página se desborda ${d}px a lo ancho`)
}

// 1. Precios: cifras, enlaces desde el inicio, el pie y el registro; celular claro y oscuro sin desborde.
for (const tema of ['light', 'dark'])
  for (const ancho of [360, 1280]) {
    const p = await pagina({ ancho, tema })
    await p.goto(`${BASE}#/precios`)
    await p.locator('[data-precios-publicos] h1').waitFor()
    await sinDesborde(p, `/precios ${tema} ${ancho}px`)
    await p.screenshot({ path: `${SALIDA}/precios-${tema}-${ancho}.png`, fullPage: true })
    await p.context().close()
  }
{
  const p = await pagina()
  await p.goto(`${BASE}#/precios`)
  if ((await p.title()) !== 'Precios · EDUGRID') fail(`título de /precios: ${await p.title()}`)
  const desc = await p.locator('meta[name="description"]').getAttribute('content')
  if (!desc?.startsWith('Precios de EDUGRID con IVA incluido')) fail(`descripción de /precios: ${desc}`)
  const tramos = await p.locator('[data-tramo]').evaluateAll((f) => f.map((x) => `${x.dataset.tramo}:${x.dataset.tarifa}`))
  if (tramos.join(' ') !== '1:19.9 51:14 151:10 301:7 501:5 901:3.5') fail(`escalera: ${tramos}`)
  const ej = await p.locator('[data-ejemplo]').evaluateAll((f) => f.map((x) => [x.dataset.ejemplo, x.dataset.mensual, x.dataset.anual, x.dataset.conCampus].join('/')))
  if (ej.join(' ') !== '50/995/9950/1170 100/1695/16950/2045 250/3395/33950/4270 500/5295/52950/7045 1000/7645/76450/11145') fail(`ejemplos: ${ej}`)
  for (const t of ['$995.00', '$7,645.00', '$76,450.00', '+$3.50 por alumno al mes', '10 mensualidades', '50 % de descuento el primer año', '$0: sin costo de implementación', 'Incluida en la implementación'])
    if (!(await p.getByText(t, { exact: false }).count())) fail(`/precios no muestra «${t}»`)
  await p.goto(`${BASE}#/`)
  await p.locator('[data-inicio-precios]').click()
  await p.locator('[data-precios-publicos]').waitFor()
  await p.goto(`${BASE}#/`)
  await p.locator('[data-pie-publico] [data-pie-precios]').click()
  await p.locator('[data-precios-publicos]').waitFor()
  await p.goto(`${BASE}#/registro-escuela`)
  if ((await p.locator('[data-pie-precios]').getAttribute('href')) !== '#/precios') fail('el pie del registro no enlaza a precios')
  await p.context().close()
  // La dirección propia /precios/ (la del sitemap) abre la misma pantalla.
  const q = await pagina()
  await q.goto(`${BASE}precios/`)
  await q.locator('[data-precios-publicos]').waitFor()
  if (!q.url().endsWith('#/precios')) fail(`/precios/ no llevó a #/precios: ${q.url()}`)
  await q.context().close()
  step('/precios: escalera vigente, 5 ejemplos con anual y campus, extras; enlazada desde el inicio, el pie y el registro; /precios/ abre #/precios; sin desborde a 360 px en claro y oscuro')
}

// 3. Documentos legales enlazados entre sí, con el letrero de borrador.
for (const [ruta, otros] of [['/terminos', ['/aviso-privacidad', '/acuerdo-tratamiento-datos', '/licencia-uso']], ['/aviso-privacidad', ['/terminos', '/acuerdo-tratamiento-datos', '/licencia-uso']]]) {
  const p = await pagina({ ancho: 360 })
  await p.goto(`${BASE}#${ruta}`)
  await p.locator('[data-borrador-legal]').waitFor()
  const hrefs = await p.locator('[data-documento-relacionado]').evaluateAll((a) => a.map((x) => x.getAttribute('href')))
  for (const o of otros) if (!hrefs.includes(`#${o}`)) fail(`${ruta} no enlaza ${o}: ${hrefs}`)
  await sinDesborde(p, ruta)
  await p.locator('[data-documento-relacionado="acuerdo-tratamiento"]').click()
  await p.locator('[data-documento-legal="acuerdo-tratamiento"]').waitFor()
  await p.locator('[data-borrador-legal]').waitFor()
  if (!(await p.getByText('[RAZÓN SOCIAL]', { exact: false }).count())) fail('el acuerdo perdió sus corchetes')
  if (ruta === '/aviso-privacidad') await p.screenshot({ path: `${SALIDA}/aviso-relacionados-360.png`, fullPage: true })
  await p.context().close()
}
step('aviso y términos enlazan el Acuerdo de Tratamiento y la Licencia de Uso; borrador y corchetes visibles')

// 6. Demo: universidad en docente y estudiante; «Kínder» con acento.
{
  const p = await pagina({ ancho: 1280 })
  await p.goto(`${BASE}#/demo`)
  const opciones = async (rol) => p.locator(`select`).nth(rol).locator('option').allInnerTexts()
  await p.locator('select').first().waitFor()
  const todas = (await Promise.all([0, 1, 2, 3].map(opciones))).flat()
  if (!todas.some((o) => /Andrea Villanueva Rocha · Ingeniería en Sistemas Computacionales · 1° semestre A \(titular\)/.test(o))) fail('Ver demo → Docente no ofrece a la docente de universidad')
  if (!todas.some((o) => /Daniela Fuentes Arriaga · Ingeniería en Sistemas Computacionales · 1° semestre A/.test(o))) fail('Ver demo → Estudiante no ofrece estudiantes de universidad')
  const kinder = await p.evaluate(() => (document.body.innerText.match(/\bKinder\b/g) ?? []).length)
  if (kinder) fail('«Kinder» sin acento en Ver demo')
  await p.screenshot({ path: `${SALIDA}/demo-universidad.png`, fullPage: true })
  // Entrar como la estudiante de universidad: su horario de ISC.
  const sel = p.locator('select').filter({ has: p.locator('option', { hasText: 'Daniela Fuentes Arriaga' }) })
  await sel.selectOption({ label: (await sel.locator('option', { hasText: 'Daniela Fuentes Arriaga' }).innerText()).trim() })
  const tarjeta = p.locator('form, section, div').filter({ has: sel }).last()
  await tarjeta.getByRole('button').first().click()
  await p.waitForURL(/#\/alumno/)
  await p.goto(`${BASE}#/alumno/horario`)
  await p.getByText('Fundamentos de programación', { exact: false }).first().waitFor()
  await p.screenshot({ path: `${SALIDA}/estudiante-universidad-horario.png` })
  await p.context().close()
  step('Ver demo ofrece a Andrea Villanueva (titular de ISC 1° A) y a estudiantes de ISC; la estudiante ve su horario universitario; sin «Kinder» sin acento')
}

// 7. Preguntas frecuentes: solo campus virtual; la tarjeta de dudas lleva a precios.
for (const tema of ['light', 'dark']) {
  const p = await pagina({ ancho: 360, tema })
  await p.goto(`${BASE}#/`)
  await p.locator('[data-inicio-preguntas]').waitFor()
  const texto = await p.locator('[data-inicio-preguntas]').innerText()
  if (/aula virtual/i.test(texto)) fail('las preguntas frecuentes mencionan «aula virtual»')
  if (/Contáctanos|te respondemos/.test(texto)) fail('la tarjeta de dudas promete contacto')
  const boton = p.locator('[data-inicio-contacto-boton]')
  if ((await boton.getAttribute('href')) !== '#/precios') fail(`la tarjeta de dudas apunta a ${await boton.getAttribute('href')}`)
  await sinDesborde(p, `inicio ${tema} 360px`)
  await p.locator('[data-inicio-contacto]').screenshot({ path: `${SALIDA}/faq-contacto-${tema}-360.png` })
  await p.context().close()
}
step('preguntas frecuentes sin «aula virtual»; «¿Aún tienes dudas?» lleva a #/precios sin prometer respuesta; sin desborde a 360 px')

await navegador.close()
console.log('Mensaje 71 en el navegador: todo en verde.')
