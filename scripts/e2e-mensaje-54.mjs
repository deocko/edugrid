// Mensaje 54 — campus virtual en prueba de 30 días, de punta a punta en el navegador, en sus tres momentos:
//   (1) EN PRUEBA: escuela nueva «solo gestión»: el campus funciona completo y la dirección ve los días que faltan.
//   (2) VENCIDA: con la gestión pagada, el campus queda en solo lectura: aviso a la dirección en todas las pantallas,
//       sin formularios para docente ni «Entregar» para la alumna, y el POST directo desde el navegador da 403 con
//       mensaje claro. La gestión sigue igual. Una escuela sin nada pagado entra solo al campus (lectura) y a pagar.
//   (3) REACTIVADA: la dirección añade el campus en Suscripción (pago de Conekta simulado) y vuelve al instante.
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_CONEKTA_SIMULADO=si EDUGRID_BUZON=qa-output/buzon-m54.jsonl \
//   CONEKTA_PRIVATE_KEY=key_test_PRIVm54inventada0001 VITE_CONEKTA_PUBLIC_KEY=key_test_PUBm54inventada0001 PORT=3054 npm run servidor
//   QA_URL=http://localhost:3054/ node scripts/e2e-mensaje-54.mjs
// Nada se cobra: Conekta es simulado y las llaves son inventadas. Todos los datos son de prueba.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3054/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m54'
const ESCALA = Number(process.env.QA_ESCALA ?? 1)
mkdirSync(SALIDA, { recursive: true })

const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

// ── Preparación por la API: escuela nueva con docente, alumna y un curso con material, tarea, entrega y calificación.
const sufijo = Date.now().toString(36)
const CLAVE = 'Campus-2026-ok'
const grupo = 'gr-primaria-1A'
const materia = 's-primaria-1'
async function escuela(producto, clave) {
  const correo = (q) => `${q}.m54${clave}.${sufijo}@example.com`
  const reg = await api('cuenta/registro', { aceptaTerminos: true, producto, escuela: { nombre: `Colegio ${clave === 'b' ? 'Gestión' : 'Ambos'} M54 ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: correo('contacto') }, admin: { nombre: 'Dirección (prueba)', correo: correo('dir'), contrasena: CLAVE } })
  if (reg.status !== 201 || reg.body.escuela?.campus?.estado !== 'prueba') fail(`registro ${producto}: ${JSON.stringify(reg.body).slice(0, 300)}`)
  const DIR = reg.body.token
  const r = await api('datos', { op: 'lote', operaciones: [
    { op: 'insert', tabla: 'teachers', filas: [{ id: 't-ana', firstName: 'Ana', lastName: 'Prueba Campus', email: correo('ana'), phone: '', specialty: 'Español', active: true }] },
    { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-1', groupId: grupo, subjectId: materia, teacherId: 't-ana' }] },
    { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba Campus', relation: 'Madre', email: correo('marta'), phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
    { op: 'insert', tabla: 'students', filas: Array.from({ length: 20 }, (_, i) => ({ id: i ? `al-${i + 1}` : 'al-1', firstName: i ? `Alumna ${i + 1}` : 'Regina', lastName: 'Prueba Campus', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-1'], enrollmentId: `M-${i + 1}`, status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${clave}-${i}-${sufijo}` })) },
  ] }, DIR)
  if (r.status !== 200) fail(`datos: ${JSON.stringify(r.body)}`)
  const tokens = {}
  for (const [tipo, referencia, q] of [['docente', 't-ana', 'ana'], ['alumno', 'al-1', 'regina']]) {
    const inv = await api('cuenta/invitar', { personas: [{ tipo, referencia, correo: correo(q), nombre: q }] }, DIR)
    const liga = inv.body.resultados?.[0]?.liga
    if (!liga) fail(`invitación ${q}: ${JSON.stringify(inv.body)}`)
    const ac = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: CLAVE, aceptaTerminos: true })
    if (ac.status !== 200) fail(`aceptar ${q}: ${JSON.stringify(ac.body)}`)
    tokens[q] = ac.body.token
  }
  const hoy = new Date().toISOString().slice(0, 10)
  const vence = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10)
  const curso = { id: 'cur-1', name: 'Español 1° A', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: new Date().toISOString(), description: 'Lecturas y ejercicios de la semana.' }
  for (const op of [
    { op: 'insert', tabla: 'courses', filas: [curso] },
    { op: 'insert', tabla: 'courseMaterials', filas: [{ id: 'mat-v', courseId: 'cur-1', title: 'Video: los sustantivos', kind: 'video', url: 'https://www.youtube.com/watch?v=DEMO0000000', createdAt: new Date().toISOString(), createdBy: 't-ana' }] },
    { op: 'insert', tabla: 'homework', filas: [{ id: 'ta-c1', groupId: grupo, subjectId: materia, title: 'Escribe 5 sustantivos', description: 'En texto.', assignedDate: hoy, dueDate: vence, teacherId: 't-ana', formats: ['texto'], courseId: 'cur-1' }] },
  ]) {
    const x = await api('datos', op, tokens.ana)
    if (x.status !== 200) fail(`campus en prueba: ${JSON.stringify(x.body)}`)
  }
  const ent = await api('cuenta/tarea-entregar', { tareaId: 'ta-c1', alumnoId: 'al-1', formato: 'texto', texto: 'casa, perro, libro, mesa, sol' }, tokens.regina)
  if (ent.status !== 201) fail(`entrega: ${JSON.stringify(ent.body)}`)
  const rev = await api('cuenta/tarea-revisar', { entregaId: ent.body.id, comentario: 'Muy bien', calificacion: 9 }, tokens.ana)
  if (rev.status !== 200) fail(`revisión: ${JSON.stringify(rev.body)}`)
  return { correo, DIR, entrega: ent.body.id }
}
const B = await escuela('base', 'b')
const A = await escuela('ambos', 'a')
step('(prep) dos escuelas nuevas (solo gestión y gestión + campus) con curso, video, tarea, entrega y calificación 9, hechos por API en la prueba')

const browser = await chromium.launch()
const errors = []
const nueva = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: ESCALA })
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
  await ctx.route('https://pay.conekta.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>Conekta (simulado)</title><script>location.replace(${JSON.stringify(`${BASE}#/contratar?pago=ok`)})</script>` }),
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (correo, viewport) => {
  const page = await nueva(viewport)
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(CLAVE)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL((u) => !u.hash.startsWith('#/iniciar-sesion'))
  await page.locator('main').first().waitFor()
  return page
}
const ir = async (page, ruta, selector) => {
  await page.goto(`${BASE}#${ruta}`)
  await page.reload()
  await page.locator(selector).first().waitFor()
}
const datosDesde = (page, cuerpo) =>
  page.evaluate(async (cuerpo) => {
    const s = JSON.parse(localStorage.getItem('edugrid.sesion') || 'null')
    const r = await fetch('api/datos', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s?.token}` }, body: JSON.stringify(cuerpo) })
    return { status: r.status, body: await r.json() }
  }, cuerpo)

// ── (1) EN PRUEBA
const dirB = await entrar(B.correo('dir'))
await ir(dirB, '/modulo/campus', '[data-banner-campus-prueba="prueba"]')
const dias = await dirB.locator('[data-banner-campus-prueba]').getAttribute('data-dias-campus')
if (dias !== '30') fail(`(1) días ${dias}`)
await dirB.screenshot({ path: `${SALIDA}/1-prueba-direccion-campus.png` })
const anaB = await entrar(B.correo('ana'))
await ir(anaB, '/modulo/campus/curso/cur-1', '[data-nuevo-material]')
await anaB.screenshot({ path: `${SALIDA}/1-prueba-docente-curso.png` })
step('(1) en prueba: la dirección de una escuela «solo gestión» ve el Campus con «te quedan 30 días»; la docente agrega materiales y tareas')

// ── (2) VENCIDA. B paga la gestión (para ver que no se afecta) y su prueba del campus vence.
const est = (await api('cuenta/contratar', undefined, B.DIR)).body
await espera(5000)
const scroll = { alFinal: true, scrollTop: 900, clientHeight: 100, scrollHeight: 1000, msLectura: 5000 }
const orden = await api('cuenta/contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: est.documentos.map((d) => ({ documento: d.id, version: d.version, hash: d.hash, scroll })) }, B.DIR)
if (orden.status >= 300) fail(`(2) orden: ${JSON.stringify(orden.body)}`)
const conf = await api('cuenta/contratar-confirmar', { ordenId: orden.body.ordenId }, B.DIR)
if (conf.body.estado !== 'pagado' || conf.body.pago.producto !== 'base') fail(`(2) gestión: ${JSON.stringify(conf.body).slice(0, 200)}`)
const venc = await api('cuenta/prueba', { accion: 'vencer-campus' }, B.DIR)
if (venc.body.escuela?.campus?.estado !== 'vencida') fail(`(2) vencer: ${JSON.stringify(venc.body).slice(0, 200)}`)

await ir(dirB, '/admin', '[data-banner-campus-prueba="vencida"]')
await dirB.screenshot({ path: `${SALIDA}/2-vencida-direccion-inicio.png` })
await ir(anaB, '/modulo/campus/curso/cur-1', '[data-aviso-campus-solo-lectura]')
if (await anaB.locator('[data-nuevo-material]').count()) fail('(2) la docente todavía ve el formulario de material')
await anaB.screenshot({ path: `${SALIDA}/2-vencida-docente-curso.png` })
await anaB.locator('[data-calificar-tarea="ta-c1"]').click()
await anaB.locator(`[data-entrega-revision="${B.entrega}"] [data-revision-campus-demo]`).waitFor()
await anaB.locator(`[data-entrega-revision="${B.entrega}"]`).screenshot({ path: `${SALIDA}/2-vencida-docente-calificacion.png` })
const directo = await datosDesde(anaB, { op: 'insert', tabla: 'courses', filas: [{ id: 'cur-x', name: 'Intento directo', groupId: grupo, subjectId: materia, teacherId: 't-ana', cycleId: 'c2026', createdAt: new Date().toISOString() }] })
if (directo.status !== 403 || directo.body.campus !== 'solo-lectura') fail(`(2) POST directo: ${JSON.stringify(directo)}`)
const reginaB = await entrar(B.correo('regina'), { width: 390, height: 844 })
await ir(reginaB, '/modulo/campus/curso/cur-1', '[data-aviso-campus-solo-lectura]')
if (await reginaB.locator('[data-entregar-tarea]').count()) fail('(2) la alumna todavía ve «Entregar»')
await reginaB.locator('[data-calificacion-entrega]').first().waitFor()
await reginaB.screenshot({ path: `${SALIDA}/2-vencida-alumna-390.png`, fullPage: true })
const gestion = await datosDesde(dirB, { op: 'insert', tabla: 'announcements', filas: [{ id: `av-${sufijo}`, title: 'Junta de padres (prueba)', body: 'Aviso de prueba', audience: 'todos', date: new Date().toISOString(), author: 'Dirección' }] })
if (gestion.status !== 200) fail(`(2) gestión: ${JSON.stringify(gestion)}`)
await ir(dirB, '/admin/suscripcion', '[data-campus-prueba-suscripcion="vencida"]')
await dirB.locator('[data-tarjeta-campus]').screenshot({ path: `${SALIDA}/2-vencida-suscripcion-campus.png` })
step(`(2) vencida: aviso a la dirección, docente y alumna solo consultan (calificación 9 visible), POST directo = ${directo.status} «${directo.body.error.slice(0, 60)}…»; la gestión pagada escribe con ${gestion.status}`)

// A no pagó nada: al vencer las dos pruebas, la dirección entra solo al campus (lectura) y a la suscripción.
await api('cuenta/prueba', { accion: 'vencer' }, A.DIR)
const dirA = await entrar(A.correo('dir'))
await ir(dirA, '/modulo/campus', '[data-banner-campus-prueba="vencida"]')
await dirA.locator('[data-lista-cursos]').waitFor()
await dirA.screenshot({ path: `${SALIDA}/2-vencida-sin-pago-campus.png` })
await ir(dirA, '/admin/alumnos', '[data-aula-virtual]')
step('(2) vencida sin nada pagado: la dirección entra al Campus en solo lectura (las rutas de gestión mandan al Campus) y puede ir a Suscripción')

// ── (3) REACTIVADA: B añade el campus en Suscripción y paga (Conekta simulado).
await dirB.locator('[data-agregar-campus]').click()
await dirB.waitForURL(/#\/contratar\?pago=ok/)
await dirB.locator('[data-resultado-pago="pagado"]').waitFor()
await ir(dirB, '/modulo/campus', '[data-lista-cursos]')
if (await dirB.locator('[data-banner-campus-prueba]').count()) fail('(3) sigue el aviso de la prueba')
await ir(anaB, '/modulo/campus/curso/cur-1', '[data-nuevo-material]')
if (await anaB.locator('[data-aviso-campus-solo-lectura]').count()) fail('(3) sigue en solo lectura')
await anaB.screenshot({ path: `${SALIDA}/3-reactivada-docente-curso.png` })
const ok = await datosDesde(anaB, { op: 'update', tabla: 'courses', id: 'cur-1', cambios: { name: 'Español 1° A (reactivado)' } })
if (ok.status !== 200) fail(`(3) escribir: ${JSON.stringify(ok)}`)
step('(3) reactivada: al pagar el campus (proporcional, Conekta simulado) la docente vuelve a editar al instante; el curso, el video, la tarea y la entrega siguen ahí')

await browser.close()
if (errors.length) fail(`errores en la página: ${errors.join(' | ')}`)
console.log(`\nMensaje 54 (navegador): todo en verde. Capturas en ${SALIDA}/`)
