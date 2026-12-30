// Mensaje 99 — IA del campus en el navegador, con cuentas de prueba y proveedor simulado (nunca sale a internet):
//   (a) servidor sin llave: ni la dirección, ni la docente, ni la demo ven nada, y no hay errores;
//   (b) con proveedor y apagada: la dirección ve el interruptor; la docente no ve nada;
//   (c) encendida: la docente pide, edita y aprueba; la alumna ve la tarea solo después de aprobar;
//   (d) si el proveedor falla o detecta datos del alumnado, lo escrito se queda y las formas de siempre siguen ahí;
//   (e) al llegar al tope se apaga y la dirección ve el aviso;
//   (f) la demo responde con un ejemplo fijo marcado DEMO, sin pedir nada al servidor;
//   (g) a 390, 768 y 1280 px, claro y oscuro, vista completa y modo sencillo: nada se sale ni se encima.
// Uso:
//   npm run build:servidor
//   PORT=3099 EDUGRID_IA_SIMULADA=si EDUGRID_SIMULAR_PRUEBA=si npm run servidor
//   PORT=3098 EDUGRID_SIMULAR_PRUEBA=si npm run servidor        (sin IA, para el punto a)
//   npm run prueba:ia        (QA_URL, QA_URL_SIN_IA, QA_CANAL=chrome, QA_FOTOS=1 y QA_SALIDA cambian lo de omisión)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const CON = process.env.QA_URL ?? 'http://localhost:3099/'
const SIN = process.env.QA_URL_SIN_IA ?? 'http://localhost:3098/'
const FOTOS = process.env.QA_FOTOS === '1'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m99'
if (FOTOS) mkdirSync(SALIDA, { recursive: true })
const ok = (m) => console.log(`✓ ${m}`)
const exigir = (c, m) => {
  if (!c) throw new Error(m)
}

const apiDe = (base) => async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const r = await fetch(new URL(`api/${ruta}`, base), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}
const sufijo = Date.now().toString(36)
const CLAVE = 'Campus-2026-ok'
const grupo = 'gr-primaria-1A'
/** Escuela con campus, una docente con su curso y una alumna, las tres con cuenta. */
async function escuela(base) {
  const api = apiDe(base)
  const correo = (q) => `${q}.m99.${sufijo}@example.com`
  const dir = await api('cuenta/registro', { aceptaTerminos: true, producto: 'ambos', escuela: { nombre: `Colegio Aula ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: correo('contacto') }, admin: { nombre: 'Dirección (prueba)', correo: correo('dir'), contrasena: CLAVE } })
  exigir(dir.status === 201, `registro: ${JSON.stringify(dir.body)}`)
  const r = await api('datos', { op: 'lote', operaciones: [
    { op: 'insert', tabla: 'teachers', filas: [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba Campus', email: correo('ana'), phone: '', specialty: 'Español', active: true }] },
    { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-1', groupId: grupo, subjectId: 's-primaria-1', teacherId: 't-ana' }] },
    { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba Campus', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: [], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${sufijo}` }] },
    { op: 'insert', tabla: 'courses', filas: [{ id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: 's-primaria-1', teacherId: 't-ana', cycleId: 'c2026', createdAt: '2026-12-07T16:00:00Z' }] },
  ] }, dir.body.token)
  exigir(r.status === 200, `datos: ${JSON.stringify(r.body)}`)
  const cuenta = async (tipo, referencia, q) => {
    const inv = await api('cuenta/invitar', { personas: [{ tipo, referencia, correo: correo(q), nombre: q }] }, dir.body.token)
    const ac = await api('cuenta/aceptar', { token: decodeURIComponent(inv.body.resultados[0].liga.split('/invitacion/')[1]), contrasena: CLAVE, aceptaTerminos: true })
    exigir(ac.status === 200, `aceptar ${q}: ${JSON.stringify(ac.body)}`)
    return ac.body
  }
  return { api, dir: dir.body, ana: await cuenta('docente', 't-ana', 'ana'), regina: await cuenta('alumno', 'al-1', 'regina') }
}

const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const errores = []
/** Abre la app ya con la sesión (o como demo) en esa ruta. */
async function abrir(base, ruta, { sesion, ancho = 1280, tema = 'claro', sencillo = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 600 ? 844 : 1000 }, deviceScaleFactor: FOTOS ? 2 : 1, locale: 'es-MX' })
  await ctx.addInitScript(([s, t, m]) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    if (s && !localStorage.getItem('edugrid.sesion')) localStorage.setItem('edugrid.sesion', JSON.stringify(s))
    if (m) localStorage.setItem(`edugrid.sencillo.${m}`, '1')
  }, [sesion ?? null, tema, sencillo || null])
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => errores.push(`${ruta}: ${e.message}`))
  await page.goto(`${base}#${ruta}`)
  return page
}
const CURSO = '/modulo/campus/curso/cur-1'
const lista = (page, sel) => page.locator(sel).first().waitFor()
/** Lo que se sale de la pantalla o queda cortado dentro del bloque. */
const revisar = async (page, sel, donde) => {
  const malos = await page.evaluate((s) => {
    const W = document.documentElement.clientWidth
    const m = document.documentElement.scrollWidth > W + 1 ? [`la página se desplaza a lo ancho (${document.documentElement.scrollWidth} px)`] : []
    for (const e of document.querySelectorAll(`${s}, ${s} *`)) {
      const r = e.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || e.closest('svg, [role=tablist], .sr-only')) continue
      if (r.left < -1 || r.right > W + 1) m.push(`se sale: ${e.tagName} «${(e.textContent ?? '').slice(0, 40)}»`)
      if (e.matches('button:not([role=switch]), input:not([type=checkbox]), select') && r.height < 40) m.push(`muy bajo para tocar (${Math.round(r.height)} px): «${(e.textContent ?? '').slice(0, 40)}»`)
    }
    // Mensaje 100: con la IA encendida, la tarjeta principal mide lo mismo que en las demás pantallas.
    const alto = document.querySelector('[data-tarjeta-principal]')?.getBoundingClientRect().height ?? 0
    const debe = innerWidth < 640 ? 104 : 208
    if (Math.abs(alto - debe) > 0.05) m.push(`la tarjeta principal mide ${alto} px y no ${debe}`)
    return m
  }, sel)
  exigir(malos.length === 0, `${donde}: ${malos.slice(0, 4).join('; ')}`)
}
const foto = async (page, nombre, sel) => {
  if (!FOTOS) return
  await page.locator(sel).first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SALIDA}/${nombre}.png`, fullPage: true })
}
const enUnaSemana = new Date(Date.now() + 7 * 864e5).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })

const [N, A] = await Promise.all([escuela(SIN), escuela(CON)])

// ── (a) Sin llave
{
  const llamadas = []
  for (const [sesion, ruta, sel] of [[N.dir, '/admin/ajustes', '[data-interruptor-sencillo]'], [N.dir, '/admin', 'h1'], [N.ana, CURSO, '[data-nueva-tarea-curso]']]) {
    const p = await abrir(SIN, ruta, { sesion })
    p.on('response', (r) => r.status() >= 400 && llamadas.push(r.url()))
    await lista(p, sel)
    await p.waitForLoadState('networkidle')
    exigir((await p.locator('[data-interruptor-ia], [data-panel-ia], [data-banner-ia-tope]').count()) === 0, `sin llave se ve algo de IA en ${ruta}`)
    exigir(!/\bIA\b/.test(await p.locator('#contenido').innerText()), `sin llave se menciona la IA en ${ruta}`)
    await p.context().close()
  }
  exigir(llamadas.length === 0, `sin llave hay respuestas con error: ${llamadas.join()}`)
  ok('(a) sin llave: dirección y docente no ven nada de IA y ninguna petición falla')
}

// ── (b) Apagada → encender
const ana0 = await abrir(CON, CURSO, { sesion: A.ana })
await lista(ana0, '[data-nueva-tarea-curso]')
await ana0.waitForLoadState('networkidle')
exigir((await ana0.locator('[data-panel-ia]').count()) === 0, 'apagada, la docente ve la opción')
await ana0.context().close()
const dir = await abrir(CON, '/admin/ajustes', { sesion: A.dir })
await lista(dir, '[data-interruptor-ia="desactivado"]')
await dir.locator('[data-interruptor-ia]').getByRole('switch').click()
await lista(dir, '[data-interruptor-ia="activado"]')
ok('(b) apagada por omisión, la docente no ve la opción; la dirección la enciende en Configuración')

// ── (c) y (d) La docente
const ana = await abrir(CON, CURSO, { sesion: A.ana })
const panel = ana.locator('[data-panel-ia]')
await panel.waitFor()
exigir((await ana.locator('[data-nuevo-material], [data-nueva-tarea-curso]').count()) === 2, 'faltan las formas de siempre')
const proponer = async (tema, texto) => {
  await panel.getByLabel('Tema').fill(tema)
  await panel.getByLabel('Indicaciones (opcional)').fill(texto)
  await panel.locator('[data-proponer]').click()
}
for (const [tema, texto, aviso] of [['FALLA de prueba', 'Con ejemplos', 'continúa a mano'], ['Los sustantivos', 'Regina va atrasada', 'nombre de una alumna']]) {
  await proponer(tema, texto)
  await panel.getByText(aviso).waitFor()
  exigir((await panel.getByLabel('Tema').inputValue()) === tema && (await panel.getByLabel('Indicaciones (opcional)').inputValue()) === texto, `se perdió lo escrito tras «${aviso}»`)
}
ok('(d) si la IA falla o hay datos del alumnado, el mensaje es claro y lo escrito se queda')
await proponer('Los sustantivos', 'Con ejemplos del mercado')
const b = panel.locator('[data-borrador-ia]')
await b.waitFor()
await b.getByText('Propuesta de IA').waitFor()
const al = await abrir(CON, CURSO, { sesion: A.regina })
await lista(al, '[data-curso-detalle]')
exigir((await al.locator('[data-tarea], [data-panel-ia]').count()) === 0, 'la alumna ve algo antes de aprobar')
await b.getByLabel('Título').fill('Sustantivos del mercado')
await b.locator('[data-guardar-ia]').click()
await b.getByText('Cambios guardados').waitFor()
await ana.reload()
await b.waitFor()
exigir((await b.getByLabel('Título').inputValue()) === 'Sustantivos del mercado', 'el borrador guardado no regresó')
await b.locator('[data-aprobar-ia]').click()
await b.getByText('Escribe la fecha de entrega').waitFor()
await b.getByLabel('Fecha de entrega').fill(enUnaSemana)
await b.locator('[data-aprobar-ia]').click()
await ana.locator('[data-tarea-curso]').getByText('Sustantivos del mercado').waitFor()
exigir((await b.count()) === 0, 'el borrador aprobado sigue como propuesta')
await al.reload()
await al.getByText('Sustantivos del mercado').first().waitFor()
exigir(!/\bIA\b/.test(await al.locator('#contenido').innerText()), 'la alumna ve menciones a la IA')
await al.context().close()
ok('(c) la docente edita y aprueba; la alumna ve la tarea solo después')

await panel.getByRole('tab', { name: 'Retroalimentación' }).click()
await proponer('Ortografía por mejorar', '')
await b.waitFor()
await b.locator('[data-aprobar-ia]').click()
await panel.getByText('Retroalimentación aprobada').waitFor()
const tarea = (await A.api('datos', undefined, A.ana.token)).body.homework.find((h) => h.courseId)
const ent = await A.api('cuenta/tarea-archivo-iniciar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'foto', tipo: 'image/png', tamano: 70, nombre: 'f.png' }, A.regina.token)
exigir(ent.status === 201, JSON.stringify(ent.body))
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
await A.api('cuenta/tarea-archivo-parte', { id: ent.body.id, indice: 0, datos: png }, A.regina.token)
const entrega = await A.api('cuenta/tarea-entregar', { tareaId: tarea.id, alumnoId: 'al-1', formato: 'foto', adjuntoId: ent.body.id }, A.regina.token)
exigir(entrega.status === 201, JSON.stringify(entrega.body))
await ana.reload()
await ana.locator('[data-tarea-curso] a').first().click()
const uso = ana.locator('[data-usar-retroalimentacion] select')
await uso.waitFor()
await uso.selectOption({ index: 1 })
exigir((await ana.getByLabel('Comentario (opcional)').inputValue()).includes('Borrador simulado'), 'la retroalimentación no pasó al comentario')
await ana.context().close()
ok('(c) la retroalimentación aprobada se copia al comentario de una entrega y la docente la guarda como siempre')

// ── (g) Tamaños, temas y vistas (con un borrador pendiente a la vista)
await A.api('cuenta/ia-generar', { cursoId: 'cur-1', tipo: 'tarea', tema: 'El sistema solar', nivel: '1° de primaria', texto: '' }, A.ana.token)
const casos = [390, 768, 1280].flatMap((ancho) => ['claro', 'oscuro'].flatMap((tema) => [false, true].map((s) => ({ ancho, tema, s }))))
const vista = async ({ ancho, tema, s }) => {
  const donde = `${ancho}-${tema}-${s ? 'sencillo' : 'completa'}`
  const doc = await abrir(CON, CURSO, { sesion: A.ana, ancho, tema, sencillo: s && 'docente:t-ana' })
  await lista(doc, '[data-borrador-ia]')
  await revisar(doc, '[data-panel-ia]', `panel ${donde}`)
  await foto(doc, `docente-${donde}`, '[data-panel-ia]')
  await doc.context().close()
  const adm = await abrir(CON, '/admin/ajustes', { sesion: A.dir, ancho, tema, sencillo: s && `admin:${A.dir.perfil.referencia}` })
  await lista(adm, '[data-uso-ia]')
  exigir((await adm.locator('[data-ver-registro-ia]').isVisible()) === !s, `el registro en ${donde}`)
  if (!s) {
    await adm.locator('[data-ver-registro-ia]').click()
    await lista(adm, '[data-registro-ia] li')
  }
  await revisar(adm, '[data-interruptor-ia]', `interruptor ${donde}`)
  await foto(adm, `direccion-${donde}`, '[data-interruptor-ia]')
  await adm.context().close()
}
for (let i = 0; i < casos.length; i += 3) await Promise.all(casos.slice(i, i + 3).map(vista))
ok('(g) 390, 768 y 1280 px, claro y oscuro, vista completa y modo sencillo: todo cabe y se puede tocar')

// ── (e) Tope
await dir.locator('[data-tope-ia]').fill('20')
await dir.getByRole('button', { name: 'Guardar tope' }).click()
await dir.locator('[data-uso-ia]').getByText('de $20.00').waitFor()
let r
for (let i = 0; i < 60; i++) {
  r = await A.api('cuenta/ia-generar', { cursoId: 'cur-1', tipo: 'rubrica', tema: `Tema ${i}`, nivel: '1°', texto: '' }, A.ana.token)
  if (r.status !== 201 || !r.body.activa) break
}
exigir(r.status === 201 && !r.body.activa, `no llegó al tope: ${JSON.stringify(r)}`)
for (const ancho of [390, 1280]) {
  const p = await abrir(CON, '/admin', { sesion: A.dir, ancho })
  await lista(p, '[data-banner-ia-tope]')
  await revisar(p, '[data-banner-ia-tope]', `aviso del tope a ${ancho}`)
  await foto(p, `tope-${ancho}`, '[data-banner-ia-tope]')
  await p.getByRole('link', { name: 'Revisar el tope' }).click()
  await lista(p, '[data-interruptor-ia="desactivado"]')
  await p.locator('[data-interruptor-ia]').getByRole('switch').click()
  await p.getByText('Sube el tope').first().waitFor()
  await p.context().close()
}
const fin = await abrir(CON, CURSO, { sesion: A.ana })
await lista(fin, '[data-nueva-tarea-curso]')
await fin.waitForLoadState('networkidle')
exigir((await fin.locator('[data-panel-ia]').count()) === 0, 'apagada por tope, la docente sigue viendo la opción')
await fin.context().close()
await dir.context().close()
ok('(e) al llegar al tope se apaga, la dirección ve el aviso y no se enciende sin margen')

// ── (f) Demo
{
  const p = await abrir(CON, '/demo')
  const generar = []
  p.on('request', (q) => /ia-(generar|aprobar|guardar|config)/.test(q.url()) && generar.push(q.url()))
  await p.getByRole('button', { name: 'Ingresar como administración.' }).click()
  await p.waitForURL(/#\/admin/)
  await p.goto(`${CON}#/admin/ajustes`)
  await lista(p, '[data-interruptor-campus-demo]')
  exigir((await p.locator('[data-interruptor-ia]').count()) === 0, 'la demo ofrece IA sin el campus')
  await p.locator('[data-interruptor-campus-demo]').getByRole('switch').click()
  await lista(p, '[data-interruptor-ia="desactivado"]')
  await p.locator('[data-interruptor-ia]').getByRole('switch').click()
  await lista(p, '[data-interruptor-ia="activado"]')
  // La misma demo, ahora como la docente que da los cursos de muestra.
  const docenteDemo = await p.context().newPage()
  docenteDemo.on('request', (q) => /ia-(generar|aprobar|guardar|config)/.test(q.url()) && generar.push(q.url()))
  await docenteDemo.addInitScript(() => localStorage.setItem('edugrid.demo.sesion', JSON.stringify({ role: 'docente', personId: 't14', name: 'Carmen Escobedo Salinas' })))
  await docenteDemo.goto(`${CON}#/modulo/campus`)
  await lista(docenteDemo, '[data-curso]')
  await docenteDemo.locator('[data-curso] a, a[data-curso]').first().click()
  const d = docenteDemo.locator('[data-panel-ia]')
  await d.waitFor()
  await d.getByLabel('Tema').fill('Fracciones')
  await d.locator('[data-proponer]').click()
  await d.locator('[data-borrador-ia]').waitFor()
  exigir((await d.locator('[data-borrador-ia]').getByLabel('Contenido').inputValue()).includes('DEMO'), 'el ejemplo de la demo no está marcado')
  await revisar(docenteDemo, '[data-panel-ia]', 'demo')
  await foto(docenteDemo, 'demo-docente', '[data-panel-ia]')
  exigir(generar.length === 0, `la demo llamó al servidor: ${generar.join()}`)
  await p.context().close()
  ok('(f) la demo responde con un ejemplo fijo marcado DEMO y no llama a nadie')
}

await browser.close()
exigir(errores.length === 0, `errores en la página: ${errores.join(' | ')}`)
ok('sin errores de JavaScript')
