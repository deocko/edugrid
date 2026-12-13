// Mensaje 48: campus virtual en tres escenarios, de punta a punta en el navegador.
//   (a) Escuela «base» (solo gestión): menú de gestión; desde el Mensaje 54 ve el Campus en prueba de 30 días.
//   (b) Escuela «ambos»: la pestaña Campus aparece en los 4 perfiles y el Campus dice que la calificación
//       pasa al control escolar (el flujo real llega con el aula virtual del Mensaje 47).
//   (c) Escuela «campus»: /contratar ofrece «Solo campus virtual», el registro crea la escuela con ese derecho
//       y solo se ven Campus + Usuarios y roles + Perfil (+ Notificaciones); las rutas de gestión mandan al Campus.
//   (d) Configuración → Suscripción: añadir el campus (prorrateo con el mismo pago de Conekta simulado) y quitarlo.
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_CONEKTA_SIMULADO=si EDUGRID_BUZON=qa-output/buzon-m48.jsonl \
//   CONEKTA_PRIVATE_KEY=key_test_PRIVm48inventada0001 VITE_CONEKTA_PUBLIC_KEY=key_test_PUBm48inventada0001 PORT=3048 npm run servidor
//   QA_URL=http://localhost:3048/ node scripts/e2e-mensaje-48.mjs
// Nada se cobra: Conekta es simulado y las llaves de este archivo son inventadas. Todos los datos son de prueba.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3048/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m48'
mkdirSync(SALIDA, { recursive: true })

const filas = []
const step = (m, detalle = 'ok') => {
  filas.push([m, detalle])
  console.log(`✓ ${m}${detalle !== 'ok' ? ` — ${detalle}` : ''}`)
}
const fail = (m) => {
  throw new Error(m)
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}

const browser = await chromium.launch()
const errors = []
const nuevaPagina = async ({ viewport = { width: 1280, height: 900 }, demo = null } = {}) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await ctx.addInitScript(
    (s) => {
      localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es')
      if (s && !sessionStorage.getItem('m48.iniciado')) {
        localStorage.setItem('edugrid.demo.sesion', s)
        sessionStorage.setItem('m48.iniciado', '1')
      }
    },
    demo ? JSON.stringify(demo) : null,
  )
  // Página de pago de Conekta (simulada): vuelve a la app como lo hace Conekta al pagar.
  await ctx.route('https://pay.conekta.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>Conekta (simulado)</title><script>location.replace(${JSON.stringify(`${BASE}#/contratar?pago=ok`)})</script>` }),
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page, correo, contrasena, inicio) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(inicio)
}
/** Rutas del menú lateral (escritorio). */
const menu = async (page) => {
  await page.locator('aside nav').first().waitFor()
  return page.locator('aside nav a[href^="#/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
}
const DEMO = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  docente: { role: 'docente', personId: 't14', name: 'Carmen Escobedo Salinas' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
  alumno: { role: 'alumno', personId: 'al1', name: 'Regina Méndez Ortega' },
}
const INICIO = { admin: '/admin', docente: '/docente', familia: '/familia', alumno: '/alumno' }
const sufijo = Date.now().toString(36)
const CLAVE = 'Campus-2026-ok'
const registrar = async (nombre, correo, producto) => {
  const r = await api('cuenta/registro', { aceptaTerminos: true, ...(producto ? { producto } : {}), escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${correo}` }, admin: { nombre: 'Dirección DEMO (prueba)', correo, contrasena: CLAVE } })
  if (r.status !== 201) fail(`registro ${nombre}: ${JSON.stringify(r.body)}`)
  return r.body
}

/**
 * Docente, alumna y su mamá con cuenta real en una escuela (lo que la dirección hace en Alumnado y Docentes).
 * El campus del Mensaje 47 solo existe con la cuenta de la escuela, así que los perfiles se prueban así y no
 * con la demo pública. Todo con datos de prueba.
 */
const personasConCuenta = async (token, etiqueta) => {
  const correo = (q) => `${q}.${etiqueta}.m48.${sufijo}@example.com`
  const grupo = 'gr-primaria-1A'
  const r = await api('datos', { op: 'lote', operaciones: [
    { op: 'insert', tabla: 'teachers', filas: [{ id: 't-m48', firstName: 'Ana', lastName: 'Prueba Campus', email: correo('docente'), phone: '', specialty: 'Español', active: true }] },
    { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-m48', groupId: grupo, subjectId: 's-primaria-1', teacherId: 't-m48' }] },
    { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-m48', firstName: 'Marta', lastName: 'Prueba Campus', relation: 'Madre', email: correo('familia'), phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
    { op: 'insert', tabla: 'students', filas: [{ id: 'al-m48', firstName: 'Regina', lastName: 'Prueba Campus', birthDate: '2019-05-01', curp: '', groupId: grupo, guardianIds: ['tu-m48'], enrollmentId: 'M-48', status: 'activo', createdAt: '2026-08-20T00:00:00.000Z' }] },
  ] }, token)
  if (r.status !== 200) fail(`datos ${etiqueta}: ${JSON.stringify(r.body)}`)
  const correos = {}
  for (const [tipo, referencia] of [['docente', 't-m48'], ['alumno', 'al-m48'], ['familia', 'tu-m48']]) {
    const inv = await api('cuenta/invitar', { personas: [{ tipo, referencia, correo: correo(tipo), nombre: tipo }] }, token)
    const liga = inv.body.resultados?.[0]?.liga
    if (!liga) fail(`invitación ${tipo} ${etiqueta}: ${JSON.stringify(inv.body)}`)
    const ac = await api('cuenta/aceptar', { token: decodeURIComponent(liga.split('/invitacion/')[1]), contrasena: CLAVE, aceptaTerminos: true })
    if (ac.status !== 200) fail(`aceptar ${tipo} ${etiqueta}: ${JSON.stringify(ac.body)}`)
    correos[tipo] = correo(tipo)
  }
  return correos
}

// ── (a) Escuela «base»
const correoBase = `dir.base.m48.${sufijo}@example.com`
const escBase = await registrar(`Colegio Base ${sufijo} (prueba)`, correoBase)
// Mensaje 54: una escuela nueva de solo gestión tiene el campus en prueba de 30 días, así que ve la pestaña Campus
// (su derecho contratado sigue en «base»). La escuela «base» sin campus (pantalla «no tiene el campus») ya solo existe
// para las escuelas de antes del Mensaje 54; esa regla la cubre scripts/prueba-mensaje-48.ts.
if (escBase.escuela.producto !== 'ambos' || escBase.escuela.campus?.estado !== 'prueba') fail(`la escuela sin producto no quedó en gestión con el campus en prueba: ${JSON.stringify(escBase.escuela).slice(0, 200)}`)
const pBase = await nuevaPagina()
await entrar(pBase, correoBase, CLAVE, /#\/admin$/)
let rutas = await menu(pBase)
if (!rutas.includes('/modulo/campus')) fail('(a) la escuela base no ve el Campus en prueba')
if (!rutas.includes('/admin/alumnos') || !rutas.includes('/pagos')) fail(`(a) menú de gestión incompleto: ${rutas}`)
await pBase.goto(`${BASE}#/modulo/campus`)
await pBase.locator('[data-banner-campus-prueba="prueba"]').waitFor()
await pBase.screenshot({ path: `${SALIDA}/a-base-campus-en-prueba.png` })
step('(a) Escuela «base» nueva: menú de gestión completo y el Campus en prueba de 30 días (Mensaje 54)', `menú: ${rutas.length} secciones`)

// Demo (Colegio Demo, solo gestión): los 4 perfiles sin Campus.
for (const rol of Object.keys(DEMO)) {
  const p = await nuevaPagina({ demo: DEMO[rol] })
  await p.goto(`${BASE}#${INICIO[rol]}`)
  if ((await menu(p)).includes('/modulo/campus')) fail(`(a) demo ${rol} ve Campus`)
  await p.context().close()
}
step('(a) Demo de solo gestión: ningún perfil ve Campus', '4/4 perfiles')

// ── (b) Gestión + campus: la pestaña en los 4 perfiles (cuentas reales de una escuela «ambos»)
const correoAmbos = `dir.ambos.m48.${sufijo}@example.com`
const escAmbos = await registrar(`Colegio Ambos ${sufijo} (prueba)`, correoAmbos, 'ambos')
if (escAmbos.escuela.producto !== 'ambos') fail('(b) la escuela «ambos» no guardó su derecho')
const personasAmbos = { admin: correoAmbos, ...(await personasConCuenta(escAmbos.token, 'ambos')) }
for (const rol of Object.keys(INICIO)) {
  const p = await nuevaPagina()
  await entrar(p, personasAmbos[rol], CLAVE, new RegExp(`#${INICIO[rol]}$`))
  rutas = await menu(p)
  if (!rutas.includes('/modulo/campus')) fail(`(b) ${rol} no ve Campus: ${rutas}`)
  if (!rutas.includes(INICIO[rol])) fail(`(b) ${rol} perdió su inicio de gestión`)
  await p.locator('aside nav a[href="#/modulo/campus"]').click()
  await p.locator('[data-campus-producto="ambos"] [data-aula-virtual]').waitFor()
  if ((await p.locator('[data-destino-calificaciones]').getAttribute('data-destino-calificaciones')) !== 'control-escolar') fail(`(b) ${rol}: la calificación no va al control escolar`)
  if (rol === 'docente') await p.screenshot({ path: `${SALIDA}/b-ambos-docente-campus.png` })
  // Con ambos, la gestión sigue abriendo.
  await p.goto(`${BASE}#${INICIO[rol]}`)
  await p.waitForTimeout(300)
  if (!p.url().endsWith(`#${INICIO[rol]}`)) fail(`(b) ${rol}: la gestión no abre con «ambos» (${p.url()})`)
  await p.context().close()
}
const pAmbos = await nuevaPagina({ viewport: { width: 390, height: 844 } })
await entrar(pAmbos, correoAmbos, CLAVE, /#\/admin$/)
await pAmbos.locator('[data-barra-inferior] a').first().waitFor()
const barra = await pAmbos.locator('[data-barra-inferior] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
await pAmbos.goto(`${BASE}#/modulo/campus`)
await pAmbos.locator('[data-destino-calificaciones="control-escolar"] [data-aula-virtual]').waitFor()
await pAmbos.screenshot({ path: `${SALIDA}/b-ambos-admin-campus-390.png`, fullPage: true })
step('(b) Gestión + campus: pestaña Campus en administración, docente, familia y alumnado; la gestión sigue completa', `4/4 perfiles; barra del celular: ${barra.join(' ')}`)
step('(b) Calificación del campus → control escolar: el aula del Mensaje 47 abre en la pestaña con destino control-escolar', 'el flujo de calificación lo prueba e2e-mensaje-47')

// ── (c) Solo campus: /contratar ofrece los tres escenarios y el registro crea la escuela con derecho «campus».
const pReg = await nuevaPagina({ viewport: { width: 390, height: 844 } })
await pReg.goto(`${BASE}#/contratar`)
await pReg.locator('[data-oferta-productos]').waitFor()
const ofertas = await pReg.locator('[data-oferta]').evaluateAll((d) => d.map((x) => x.getAttribute('data-oferta')))
if (ofertas.join() !== 'base,campus,ambos') fail(`(c) ofertas: ${ofertas}`)
const textoCampus = await pReg.locator('[data-oferta="campus"]').innerText()
if (!textoCampus.includes('Solo campus virtual') || !textoCampus.includes('$3.50 por alumno al mes, IVA incluido')) fail(`(c) oferta campus: ${textoCampus}`)
await pReg.screenshot({ path: `${SALIDA}/c-contratar-ofertas-390.png`, fullPage: true })
await pReg.locator('[data-empezar="campus"]').click()
await pReg.waitForURL(/registro-escuela\?producto=campus/)
if ((await pReg.locator('[data-registro-producto]').getAttribute('data-registro-producto')) !== 'campus') fail('(c) el registro no llegó con «Solo campus virtual» elegido')
const correoCampus = `dir.campus.m48.${sufijo}@example.com`
await pReg.getByLabel('Nombre de la escuela').fill(`Academia Campus ${sufijo} (prueba)`)
await pReg.getByLabel('Primaria').check()
await pReg.getByLabel('Correo de contacto de la escuela').fill(`contacto.${correoCampus}`)
await pReg.getByRole('button', { name: 'Siguiente' }).click()
await pReg.getByLabel('Tu nombre').fill('Dirección Campus (prueba)')
await pReg.getByLabel('Tu correo').fill(correoCampus)
await pReg.getByLabel('Contraseña', { exact: true }).fill(CLAVE)
await pReg.getByLabel('Confirma la contraseña').fill(CLAVE)
await pReg.getByRole('button', { name: 'Siguiente' }).click()
await pReg.getByRole('button', { name: 'Lo hago después' }).click()
await pReg.locator('[data-resumen-producto="campus"]').waitFor()
await pReg.locator('[data-registro-alumnos]').fill('40')
await pReg.locator('[data-registro-campus]').waitFor()
if ((await pReg.locator('[data-registro-campus]').getAttribute('data-registro-campus')) !== '140') fail('(c) vista previa: 40 alumnos × $3.50 ≠ $140')
if (await pReg.locator('[data-precio-plan]').count()) fail('(c) solo campus no debe mostrar la escalera de la gestión')
await pReg.screenshot({ path: `${SALIDA}/c-registro-resumen-campus-390.png`, fullPage: true })
await pReg.locator('[data-aceptar-terminos] input[type="checkbox"]').check()
await pReg.getByRole('button', { name: 'Crear mi escuela' }).click()
await pReg.locator('[data-escuela-creada]').waitFor()
await pReg.getByRole('button', { name: /Entrar a mi escuela/ }).click()
await pReg.waitForURL(/#\/modulo\/campus$/)
await pReg.locator('[data-campus-producto="campus"] [data-aula-virtual]').waitFor()
const sesCampus = await pReg.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') || 'null'))
if (sesCampus?.escuela?.producto !== 'campus') fail(`(c) la sesión no trae el derecho «campus»: ${sesCampus?.escuela?.producto}`)
step('(c) /contratar ofrece gestión, gestión + campus y «Solo campus virtual» ($3.50 por alumno al mes, IVA incluido); el registro crea la escuela con derecho «campus» y entra al Campus', `40 alumnos → $140.00 al mes; derecho ${sesCampus.escuela.producto}`)

// Mismo login: cerrar y volver a entrar con correo y contraseña lleva al Campus.
const pCampus = await nuevaPagina()
await entrar(pCampus, correoCampus, CLAVE, /#\/modulo\/campus$/)
rutas = await menu(pCampus)
if (rutas.join() !== '/modulo/campus,/admin/ajustes,/admin/permisos') fail(`(c) menú de solo campus: ${rutas}`)
await pCampus.goto(`${BASE}#/admin/ajustes`)
const tarjetas = await pCampus.locator('main a[href^="#/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)))
for (const t of tarjetas) if (!['/perfil', '/ajustes/notificaciones', '/admin/permisos', '/admin/suscripcion', '/privacidad', '/accesibilidad'].includes(t)) fail(`(c) Configuración muestra ${t}`)
for (const ruta of ['/admin/alumnos', '/admin/calificaciones', '/docente/asistencia', '/pagos', '/facturacion', '/admin/escuela', '/admin/bitacora', '/avisos', '/admin']) {
  await pCampus.goto(`${BASE}#${ruta}`)
  await pCampus.waitForURL(/#\/modulo\/campus$/)
  await pCampus.locator('[data-aviso-solo-campus]').waitFor()
}
await pCampus.screenshot({ path: `${SALIDA}/c-solo-campus-ruta-bloqueada.png` })
for (const ruta of ['/admin/permisos', '/perfil', '/notificaciones', '/ajustes/notificaciones', '/admin/suscripcion']) {
  await pCampus.goto(`${BASE}#${ruta}`)
  await pCampus.waitForTimeout(400)
  if (!pCampus.url().endsWith(`#${ruta}`)) fail(`(c) solo campus no abre ${ruta}`)
}
step('(c) Solo campus (administración): menú = Campus + Configuración + Roles y permisos; Configuración = Perfil, Notificaciones, Roles y permisos, Suscripción y Privacidad', `${tarjetas.length} tarjetas`)
step('(c) Rutas de gestión bloqueadas con aviso: alumnado, calificaciones, asistencia, pagos, facturación, ciclos, bitácora, avisos e inicio de gestión → Campus', '9/9 rutas')
const personasCampus = await personasConCuenta(sesCampus.token, 'campus')
for (const rol of ['docente', 'familia', 'alumno']) {
  const p = await nuevaPagina()
  await entrar(p, personasCampus[rol], CLAVE, /#\/modulo\/campus$/)
  rutas = await menu(p)
  if (rutas.join() !== '/modulo/campus') fail(`(c) ${rol} solo campus: ${rutas}`)
  await p.locator('[data-campus-producto="campus"] [data-aula-virtual]').waitFor()
  if ((await p.locator('[data-destino-calificaciones]').getAttribute('data-destino-calificaciones')) !== 'campus') fail(`(c) ${rol}: con solo campus la calificación se queda en el campus`)
  await p.goto(`${BASE}#${INICIO[rol]}`)
  await p.waitForURL(/#\/modulo\/campus$/)
  await p.locator('[data-aviso-solo-campus]').waitFor()
  await p.context().close()
}
step('(c) Docente, familia y alumnado con solo campus: entran al Campus, solo ven Campus (Perfil y Notificaciones en «Más» y la campana) y la calificación se queda en el campus', '3/3 perfiles')

// ── (d) Añadir y quitar el campus desde Configuración → Suscripción (escuela «base» con ciclo pagado).
const tok = escBase.token
const db0 = (await api('datos', undefined, tok)).body
const lote = Array.from({ length: 20 }, (_, i) => ({ id: `st-${i}`, firstName: 'Ana', lastName: `Prueba ${i}`, birthDate: '2015-01-01', curp: '', groupId: db0.groups[0].id, guardianIds: [], enrollmentId: `M48-${i}`, status: 'activo', createdAt: '2026-11-01', qrCode: `q-m48-${i}` }))
if ((await api('datos', { op: 'lote', operaciones: [{ op: 'insert', tabla: 'students', filas: lote }] }, tok)).status !== 200) fail('(d) no se cargaron alumnos')
const est = (await api('cuenta/contratar', undefined, tok)).body
await new Promise((res) => setTimeout(res, 5000))
const scroll = { alFinal: true, scrollTop: 900, clientHeight: 100, scrollHeight: 1000, msLectura: 5000 }
const orden = await api('cuenta/contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: est.documentos.map((d) => ({ documento: d.id, version: d.version, hash: d.hash, scroll })) }, tok)
if (orden.status >= 300) fail(`(d) orden: ${JSON.stringify(orden.body)}`)
const conf = await api('cuenta/contratar-confirmar', { ordenId: orden.body.ordenId }, tok)
if (conf.body.estado !== 'pagado' || conf.body.pago.producto !== 'base' || conf.body.pago.total !== 398) fail(`(d) contratación base: ${JSON.stringify(conf.body).slice(0, 200)}`)
await pBase.goto(`${BASE}#/admin/suscripcion`)
await pBase.locator('[data-tarjeta-campus][data-producto-contratado="base"]').waitFor()
const prorrateo = Number(await pBase.locator('[data-prorrateo-campus]').getAttribute('data-prorrateo-campus'))
if (!(prorrateo > 0 && prorrateo <= 70)) fail(`(d) prorrateo ${prorrateo}`)
await pBase.locator('[data-tarjeta-campus]').screenshot({ path: `${SALIDA}/d-agregar-campus.png` })
await pBase.locator('[data-agregar-campus]').click()
await pBase.waitForURL(/#\/contratar\?pago=ok/)
await pBase.locator('[data-resultado-pago="pagado"]').waitFor()
await pBase.locator('[data-ir-suscripcion]').click()
await pBase.locator('[data-tarjeta-campus][data-producto="ambos"][data-producto-contratado="ambos"]').waitFor()
rutas = await menu(pBase)
if (!rutas.includes('/modulo/campus')) fail('(d) después de pagar el campus no aparece la pestaña')
const pagoCampus = await pBase.locator('[data-pago]').first().getAttribute('data-pago')
step('(d) Añadir campus (base → ambos): prorrateo al ciclo vigente con el mismo pago de Conekta (simulado); la pestaña Campus aparece', `$${prorrateo} por 20 alumnos, licencia ${pagoCampus}`)
await pBase.locator('[data-quitar-campus]').click()
await pBase.locator('[data-confirmar-quitar-campus]').click()
await pBase.locator('[data-tarjeta-campus][data-producto="ambos"][data-producto-contratado="base"]').waitFor()
await pBase.locator('[data-campus-baja]').waitFor()
rutas = await menu(pBase)
if (!rutas.includes('/modulo/campus')) fail('(d) quitar el campus lo apagó a mitad del ciclo')
await pBase.locator('[data-tarjeta-campus]').screenshot({ path: `${SALIDA}/d-quitar-campus-al-fin-del-ciclo.png` })
const est2 = (await api('cuenta/contratar', undefined, tok)).body
if (est2.producto !== 'base' || est2.cotizaciones.mensual.total !== 398) fail(`(d) la renovación debería cobrar solo gestión: ${JSON.stringify(est2.cotizaciones?.mensual)}`)
step('(d) Quitar campus (ambos → base): sigue hasta el fin del ciclo pagado y la renovación cotiza solo la gestión', `renovación ${est2.cotizaciones.mensual.total} = 20 alumnos × $19.90`)

// ── Restricciones: archivos que no se tocan
const intactos = ['src/pages/pay', 'src/cfdi', 'src/pages/cfdi', 'src/pages/Login.tsx', 'src/pages/cuenta/AuthLayout.tsx', 'src/pages/DemoLogin.tsx', 'src/lib/planes.ts']
const cambios = execFileSync('git', ['diff', '--name-only', 'origin/main', '--', ...intactos]).toString().trim()
if (cambios) fail(`cambió algo que no se debía tocar:\n${cambios}`)
step('CFDI, Pay de familias, Login, AuthLayout, DemoLogin y el motor de precios (planes.ts) sin cambios', 'git diff vacío')

if (errors.length) fail(`errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log(`\nM48 e2e: ${filas.length} comprobaciones OK`)
