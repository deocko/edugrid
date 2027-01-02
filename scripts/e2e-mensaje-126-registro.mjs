// Mensaje 126 — el giro en una escuela real (con servidor): se elige en el registro con la pantalla guiada, queda guardado, se ve en
// la app, se cambia en Configuración → Giro con bitácora, y quien no lo toca queda en Educación escolar sin ningún dato de giro.
// Uso: npm run build:servidor && PORT=3098 EDUGRID_SIMULAR_PRUEBA=si npm run servidor, y npm run prueba:giro-registro (QA_URL, QA_CANAL=chrome)
import { createRequire } from 'node:module'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const BASE = process.env.QA_URL ?? 'http://localhost:3098/'
const exigir = (c, m) => {
  if (!c) throw new Error(m)
}
const sufijo = Date.now().toString(36)
const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const errores = []

async function registrar(nombre, tema, elegir) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX', reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript((t) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
  }, tema)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => errores.push(e.message))
  await page.goto(`${BASE}#/registro-escuela`)
  await page.getByLabel('Nombre de la escuela').fill(`${nombre} ${sufijo}`)
  await elegir?.(page)
  await page.locator('fieldset input[type=checkbox]').nth(2).check()
  await page.getByLabel(/correo de contacto/i).fill('c@example.com')
  const seguir = () => page.locator('form button[type=submit]').click()
  await seguir()
  await page.getByLabel(/tu nombre/i).fill('Dirección (prueba)')
  await page.getByLabel(/tu correo/i).fill(`${nombre.toLowerCase()}.m126.${sufijo}@example.com`)
  await page.locator('input[autocomplete=new-password]').nth(0).fill('Campus-2027-ok')
  await page.locator('input[autocomplete=new-password]').nth(1).fill('Campus-2027-ok')
  await seguir()
  await page.getByText(/excel/i).first().waitFor()
  await seguir()
  await page.locator('[data-resumen-giro]').waitFor()
  const resumen = await page.locator('form dl').first().textContent()
  await page.locator('form input[type=checkbox]').last().check()
  await seguir()
  await page.locator('[data-escuela-creada] button').last().click()
  await page.waitForSelector('#contenido h1')
  // La sesión va en una cookie que la página no puede leer (Mensaje 107).
  const datos = async () => {
    const r = await page.evaluate(async () => {
      const { token } = JSON.parse(localStorage.getItem('edugrid.sesion'))
      const x = await fetch('/api/datos', { headers: { 'x-edugrid-sesion': token.replace('en-cookie.', '') } })
      return { estado: x.status, datos: await x.json() }
    })
    exigir(r.estado === 200, `/api/datos respondió ${r.estado}`)
    exigir(r.datos.meta.school.name === `${nombre} ${sufijo}`, `los datos son de «${r.datos.meta.school.name}», no de la escuela nueva`)
    return r.datos
  }
  return { ctx, page, resumen, datos }
}

// ── Una escuela que no toca el giro: todo como siempre.
{
  const { ctx, page, resumen, datos } = await registrar('Colegio', 'claro')
  exigir(/Educación escolar/.test(resumen), 'sin elegir, el giro debe ser Educación escolar')
  exigir((await datos()).meta.giro === undefined, 'una escuela escolar no guarda giro')
  exigir(/Alumnado/.test(await page.evaluate(() => document.body.textContent)), 'una escuela escolar conserva sus palabras')
  await ctx.close()
  console.log('✓ sin tocar el giro: Educación escolar, sin dato de giro y con sus palabras de siempre')
}

// ── Otra lo elige con la guía, y después lo cambia.
{
  const { ctx, page, resumen, datos } = await registrar('Academia', 'oscuro', async (p) => {
    await p.locator('[data-elegir-giro]').click()
    const g = p.locator('[data-giro-guiado]')
    await g.locator('[data-opcion=musica]').check()
    await g.locator('[data-ficha=piano]').check()
    await g.locator('[data-paso="2"]').click()
    await g.locator('[data-buscar-giro]').fill('teatro')
    await g.locator('[data-opcion="escenicas.teatro"]').check()
    await g.locator('[data-paso="4"]').click()
    await g.locator('[data-opcion=en-linea]').check()
    await g.locator('[data-paso="5"]').click()
    await g.locator('[data-palabras-giro]').waitFor()
    exigir((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'el registro se desborda a lo ancho')
    const malos = (await medir(p)).filter((x) => x.tipo === 'texto')
    exigir(!malos.length, `contraste en el registro: ${malos.slice(0, 3).map((x) => `${x.contraste}:1 «${x.texto}»`).join('; ')}`)
    await g.locator('[data-guardar-giro]').click()
    await g.waitFor({ state: 'detached' })
  })
  for (const x of ['Música · Piano', 'Teatro', 'En línea']) exigir(resumen.includes(x), `el resumen del registro no dice «${x}»`)
  const giro = JSON.stringify((await datos()).meta.giro)
  // La base guarda las claves en otro orden.
  const ordenado = (x) => JSON.stringify(Object.entries(x).sort())
  exigir(ordenado(JSON.parse(giro)) === ordenado({ tipo: 'musica', subtipo: 'piano', v: 2, complementarios: ['escenicas.teatro'], modalidades: ['en-linea'] }), `se guardó ${giro}`)
  exigir(/Alumnos/.test(await page.evaluate(() => document.body.textContent)), 'la app no usa las palabras de música')
  const antes = await datos()
  await page.evaluate(() => (location.hash = '/admin/giro'))
  const g = page.locator('[data-giro-guiado]')
  await g.locator('[data-filtro=todos]').click()
  await g.locator('[data-opcion=artes]').check()
  await g.locator('[data-paso="5"]').click()
  await g.locator('[data-guardar-giro]').click()
  await page.locator('[data-giro-guiado][data-giro=artes]').waitFor()
  await page.locator('#contenido [role=status]', { hasText: 'Listo' }).waitFor()
  const despues = await datos()
  exigir(despues.meta.giro.tipo === 'artes' && despues.meta.giro.complementarios.join() === 'escenicas.teatro', 'el cambio no quedó guardado')
  exigir(despues.audit.some((a) => a.action === 'Cambió el giro de la escuela' && a.detail === 'Principal: Música · Piano → Artes plásticas y visuales'), 'el cambio no quedó en la bitácora')
  for (const t of ['grades', 'groups', 'subjects', 'staff', 'cycles']) exigir(JSON.stringify(despues[t]) === JSON.stringify(antes[t]), `cambiar el giro tocó «${t}»`)
  await page.evaluate(() => (location.hash = '/admin/bitacora'))
  await page.getByText('Principal: Música · Piano → Artes plásticas y visuales').first().waitFor()
  await ctx.close()
  console.log('✓ elegido en el registro con sus tres niveles y modalidad; cambiado en Configuración con bitácora y sin tocar datos')
}
await browser.close()
exigir(errores.length === 0, errores.join('\n'))
console.log('✓ Mensaje 126 (registro)')
