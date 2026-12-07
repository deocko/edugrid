// Mensaje 43 (v3): precio escalonado PROPORCIONAL con IVA incluido, de punta a punta.
//   1. Motor (src/lib/planes.ts): los 15 ejemplos, anual 10x, Fundador 50 %, costo por alumno que nunca sube
//      de 1 a 1,200 alumnos y saltos de tramo iguales a la tarifa nueva.
//   2. Registro: «Tu plan cuando termine la prueba» (50 → $995; 150 → $2,395; 300 → $3,895; 1000 → $7,645; anual 10x).
//   3. /contratar: precio, costo por alumno y total con IVA incluido (desglose sin sumar nada).
//   4. Configuración → Suscripción («Plan y pagos»): conteo real, precio recalculado y explicación al crecer.
//   5. Ningún texto de precios con «+ IVA», «9x», «$9 por alumno», «hasta 60 alumnos» ni precios fijos por rango.
//   6. Pay de familias, CFDI, login y demo sin cambios frente a origin/main.
// Mensaje 45 (pulido de precios, sin cambiar ningún monto):
//   M2. Cambio de tarifas simulado (tabla FICTICIA, solo de prueba): la Fundadora dentro de 24 meses cotiza con
//       su tabla congelada; fuera de plazo, sin Fundador o escuela nueva, con la vigente. /contratar y «Plan y
//       pagos» marcan la versión de tarifas; /api/salud con migración = migraciónEsperada.
//   M3. Desglose de IVA canónico (IVA = redondeo(total × 16/116), subtotal = total − IVA) en casos borde.
//   M1/M4. Ninguna exportación sin uso en planes.ts ni aserciones «!» en los archivos tocados.
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_CONEKTA_SIMULADO=si EDUGRID_BUZON=qa-output/buzon-m43.jsonl \
//   CONEKTA_PRIVATE_KEY=key_test_PRIVm43inventada0001 VITE_CONEKTA_PUBLIC_KEY=key_test_PUBm43inventada0001 PORT=3043 npm run servidor
//   QA_URL=http://localhost:3043/ node scripts/e2e-mensaje-43.mjs
// Nada se cobra: el servidor usa un Conekta simulado. Las llaves de este archivo son inventadas.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3043/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m43'
mkdirSync(SALIDA, { recursive: true })

const filas = []
const step = (m, detalle = 'ok') => {
  filas.push([m, detalle])
  console.log(`✓ ${m}${detalle !== 'ok' ? ` — ${detalle}` : ''}`)
}
const fail = (m) => {
  throw new Error(m)
}
const dinero = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n)

// ── 1. Motor de precios (el mismo archivo que usan el servidor y la app)
execFileSync('npx', ['esbuild', 'src/lib/planes.ts', '--format=esm', '--platform=node', '--outfile=node_modules/.tmp/planes-m43.mjs', '--log-level=warning'])
const P = await import(pathToFileURL(`${process.cwd()}/node_modules/.tmp/planes-m43.mjs`).href)
const EJEMPLOS = [
  [30, 597, 5970, 298.5, 19.9], [49, 975.1, 9751, 487.55, 19.9], [50, 995, 9950, 497.5, 19.9], [51, 1009, 10090, 504.5, 19.78],
  [100, 1695, 16950, 847.5, 16.95], [150, 2395, 23950, 1197.5, 15.97], [151, 2405, 24050, 1202.5, 15.93], [200, 2895, 28950, 1447.5, 14.48],
  [300, 3895, 38950, 1947.5, 12.98], [301, 3902, 39020, 1951, 12.96], [500, 5295, 52950, 2647.5, 10.59], [501, 5300, 53000, 2650, 10.58],
  [900, 7295, 72950, 3647.5, 8.11], [901, 7298.5, 72985, 3649.25, 8.1], [1000, 7645, 76450, 3822.5, 7.65],
]
for (const [n, m, a, f, pa] of EJEMPLOS) {
  const p = P.calcularPrecio(n)
  const got = [p.precioMensual, p.precioAnual, P.cotizar(n, 'mensual', true).total, p.porAlumno]
  if (JSON.stringify(got) !== JSON.stringify([m, a, f, pa])) fail(`${n} alumnos: ${JSON.stringify(got)} ≠ ${JSON.stringify([m, a, f, pa])}`)
  if (P.cotizar(n, 'mensual').total !== m) fail(`${n}: el total no es el precio con IVA incluido`)
  if (P.cotizar(n, 'anual', true).total !== a / 2) fail(`${n}: Fundador anual no es 50 %`)
}
step('Tabla completa de ejemplos (15 filas): mensual, anual 10x, Fundador 50 % y por alumno', '15/15 exactos')
const saltos = new Set()
for (let n = 2; n <= 1200; n++) {
  const a = P.centavosMensuales(n - 1)
  const b = P.centavosMensuales(n)
  if (b / n > a / (n - 1) + 1e-9) fail(`el costo por alumno subió de ${n - 1} a ${n}`)
  if (P.centavosMensuales(n) * 10 !== Math.round(P.calcularPrecio(n).precioAnual * 100)) fail(`${n}: anual ≠ 10 × mensual`)
  if ([51, 151, 301, 501, 901].includes(n)) saltos.add(b - a)
}
if ([...saltos].join(',') !== '1400,1000,700,500,350') fail(`saltos de tramo inesperados: ${[...saltos]}`)
step('De 1 a 1,200 alumnos el costo por alumno nunca sube; anual = 10 × mensual', '1,200/1,200')
step('Al cruzar de tramo el total sube solo la tarifa nueva', '$14.00, $10.00, $7.00, $5.00, $3.50')

// ── Mensaje 45 · M3: regla canónica del IVA
const ivaCanonico = (t) => Math.round((Math.round(t * 100) * 16) / 116) / 100
const BORDE = [[0.47, 0.41, 0.06], [0.11, 0.09, 0.02], [9.95, 8.58, 1.37], [39.8, 34.31, 5.49], [116, 100, 16], [28950, 24956.9, 3993.1]]
for (const [t, sub, iva] of BORDE) {
  const d = P.desglosarIva(t)
  if (d.subtotal !== sub || d.iva !== iva || d.total !== t) fail(`desglose de ${t}: ${JSON.stringify(d)}`)
}
let desgloses = 0
for (const [n] of EJEMPLOS)
  for (const plan of ['mensual', 'anual'])
    for (const f of [false, true]) {
      const c = P.cotizar(n, plan, f)
      if (c.iva !== ivaCanonico(c.total) || Math.round(c.subtotal * 100) + Math.round(c.iva * 100) !== Math.round(c.total * 100)) fail(`${n} ${plan}: desglose ${JSON.stringify(c)}`)
      desgloses++
    }
step('M3 · IVA = redondeo(total × 16/116), subtotal = total − IVA', `6 casos borde ($0.47 → IVA $0.06; $0.11 → $0.02; $9.95 → $1.37) y ${desgloses} desgloses de la tabla; subtotal + IVA = total`)

// ── Mensaje 45 · M2: cambio de tarifas simulado (tabla FICTICIA, solo existe en esta prueba)
const FICTICIA = { version: '2099-01-01-prueba', tramos: P.TARIFAS_VIGENTES.tramos.map((t) => ({ ...t, tarifaCentavos: t.tarifaCentavos + 100 })) }
const CAMBIADO = { vigente: FICTICIA, porVersion: { ...P.TARIFAS.porVersion, [FICTICIA.version]: FICTICIA } }
const VIG = P.TARIFAS_VIGENTES.version
const activacion = new Date('2026-12-07T17:00:00Z')
const tabla = (o) => P.tarifasParaEscuela({ activacion, versionActivacion: VIG, ...o }, CAMBIADO)
const fundMes6 = tabla({ fundadora: true, ahora: new Date('2027-06-07T00:00:00Z') })
const fundMes23 = tabla({ fundadora: true, ahora: new Date('2028-11-30T00:00:00Z') })
const fundMes24 = tabla({ fundadora: true, ahora: P.sumarMeses(activacion, 24) })
const regular = tabla({ fundadora: false, ahora: new Date('2027-01-07T00:00:00Z') })
const nueva = tabla({ fundadora: false, activacion: null, versionActivacion: null, ahora: new Date('2027-01-07T00:00:00Z') })
if (fundMes6.version !== VIG || fundMes23.version !== VIG) fail('M2: la Fundadora dentro de 24 meses no conserva su tabla')
if (fundMes24.version !== FICTICIA.version || regular.version !== FICTICIA.version || nueva.version !== FICTICIA.version) fail('M2: fuera de plazo / sin Fundador / nueva no usa la vigente')
const f6 = P.cotizar(2, 'mensual', true, fundMes6).total
const r2 = P.cotizar(2, 'mensual', false, regular).total
const n2 = P.cotizar(2, 'mensual', false, nueva).total
if (f6 !== 19.9 || r2 !== 41.8 || n2 !== 41.8) fail(`M2: ${f6} / ${r2} / ${n2}`)
step('M2 · Cambio de tarifas simulado: Fundadora congelada 24 meses; no Fundadora y escuela nueva con la nueva', `2 alumnos: Fundadora $19.90 (tabla ${VIG}); regular y nueva $41.80 (tabla ficticia); mes 24 → vigente. Con la base: prueba-mensaje-45.ts`)

// ── Mensaje 45 · M1/M4: sin exportaciones sin uso en planes.ts ni aserciones «!» en los archivos tocados
const planesSrc = readFileSync('src/lib/planes.ts', 'utf8')
const exportados = [...planesSrc.matchAll(/^export (?:const|function|type|interface) (\w+)/gm)].map((m) => m[1])
const otros = execFileSync('git', ['ls-files', 'src', 'api', 'scripts', 'servidor']).toString().split('\n').filter((f) => /\.(ts|tsx|mjs)$/.test(f) && f !== 'src/lib/planes.ts')
const fuentes = otros.map((f) => readFileSync(f, 'utf8')).join('\n')
const sinUso = exportados.filter((n) => !new RegExp(`\\b${n}\\b`).test(fuentes))
if (sinUso.length) fail(`planes.ts exporta sin uso: ${sinUso.join(', ')}`)
const fuentesApp = otros.filter((f) => /^(src|api|servidor)\//.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
if (/ALUMNOS_PRECIO_POR_ALUMNO/.test(planesSrc + fuentesApp)) fail('sigue ALUMNOS_PRECIO_POR_ALUMNO en la app')
const BASE_GIT = execFileSync('git', ['merge-base', 'origin/main', 'HEAD']).toString().trim()
const tocados = execFileSync('git', ['diff', '--name-only', BASE_GIT, '--', 'src', 'api']).toString().split('\n').filter((f) => /\.(ts|tsx)$/.test(f))
const conBang = tocados.filter((f) => /[\w)\]]!(?![=])/.test(readFileSync(f, 'utf8')))
if (conBang.length) fail(`aserciones «!» en: ${conBang.join(', ')}`)
step('M1/M4 · Sin exportaciones sin uso en planes.ts ni aserciones «!» en los archivos tocados', `${exportados.length} exportaciones con uso; ${tocados.length} archivos tocados sin «!»`)

// ── Navegador
const browser = await chromium.launch()
const errors = []
const nuevaPagina = async (viewport = { width: 1280, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const PROHIBIDOS = [/\+\s*IVA/i, /\b9\s*[x×]/i, /\$\s*9(\.00)?\s+(por|al mes por) alumno/i, /hasta\s+(60|110)\s+alumnos/i, /alumnos\s*[—–-]\s*\$/i, /siempre (lo|el) menor/i, /pagas 9/i]
const revisarTextos = async (page, donde) => {
  const texto = await page.locator('body').innerText()
  for (const re of PROHIBIDOS) if (re.test(texto)) fail(`${donde}: aparece «${texto.match(re)[0]}»`)
  if (!/IVA incluido/.test(texto)) fail(`${donde}: falta «IVA incluido»`)
}
const leerPrecio = async (page, scope = page) => {
  const el = scope.locator('[data-precio-plan]').first()
  await el.waitFor()
  return { mensual: Number(await el.getAttribute('data-mensual')), anual: Number(await el.getAttribute('data-anual')), porAlumno: Number(await el.getAttribute('data-por-alumno')), texto: await el.innerText() }
}

// ── 2. Registro: paso «Resumen» con la vista previa del plan
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Precios (prueba)', correo: `dir.m43.${sufijo}@example.com`, contrasena: 'Precios-2026-ok' }
const reg = await nuevaPagina({ width: 390, height: 844 })
await reg.goto(`${BASE}#/registro-escuela`)
await reg.getByLabel('Nombre de la escuela').fill(`Colegio Precios ${sufijo} (prueba)`)
await reg.getByLabel('Primaria').check()
await reg.getByLabel('Correo de contacto de la escuela').fill(`contacto.m43.${sufijo}@example.com`)
await reg.getByRole('button', { name: 'Siguiente' }).click()
await reg.getByLabel('Tu nombre').fill(ADMIN.nombre)
await reg.getByLabel('Tu correo').fill(ADMIN.correo)
await reg.getByLabel('Contraseña', { exact: true }).fill(ADMIN.contrasena)
await reg.getByLabel('Confirma la contraseña').fill(ADMIN.contrasena)
await reg.getByRole('button', { name: 'Siguiente' }).click()
await reg.getByRole('button', { name: 'Lo hago después' }).click()
await reg.locator('[data-registro-plan]').waitFor()
const campo = reg.locator('[data-registro-alumnos]')
for (const [n, mensual, mensualTxt] of [[50, 995, '$995.00'], [150, 2395, '$2,395.00'], [300, 3895, '$3,895.00'], [1000, 7645, '$7,645.00']]) {
  await campo.fill(String(n))
  await reg.locator(`[data-precio-plan][data-alumnos="${n}"]`).waitFor()
  const p = await leerPrecio(reg)
  if (p.mensual !== mensual || p.anual !== mensual * 10) fail(`registro ${n}: ${p.mensual}/${p.anual}`)
  if (!p.texto.includes(mensualTxt) || !p.texto.includes(dinero(mensual * 10))) fail(`registro ${n}: no se ve ${mensualTxt}`)
  if (!p.texto.includes('Costo promedio por alumno')) fail('registro: el costo por alumno no está visible')
  if (n === 150) await reg.screenshot({ path: `${SALIDA}/01-registro-150-movil.png`, fullPage: true })
}
await reg.locator('[data-registro-frecuencia="anual"]').check()
if ((await reg.locator('[data-precio-plan] .border-primary [data-precio-anual]').count()) !== 1) fail('registro: la frecuencia anual no se marca')
await revisarTextos(reg, 'registro')
step('Asistente de registro: 50 → $995; 150 → $2,395; 300 → $3,895; 1000 → $7,645; anual = 10x', 'se ve en pantalla (390 px)')

// ── Escuela con 3 alumnos (por API, como e2e-mensaje-40)
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}
const r0 = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Crece ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `crece.${sufijo}@example.com` }, admin: { ...ADMIN, correo: `crece.${ADMIN.correo}` } })
if (r0.status >= 300) fail(`registro por API: ${JSON.stringify(r0.body)}`)
const tok = r0.body.token
const db0 = (await api('datos', undefined, tok)).body
const alumno = (id) => ({ id, firstName: 'Ana', lastName: `Prueba ${id}`, birthDate: '2015-01-01', curp: '', groupId: db0.groups[0].id, guardianIds: [], enrollmentId: id, status: 'activo', createdAt: '2026-11-01', qrCode: `q-${id}` })
const cargar = async (desde, hasta) => {
  const lote = Array.from({ length: hasta - desde }, (_, i) => alumno(`st-${desde + i}`))
  const r = await api('datos', { op: 'lote', operaciones: [{ op: 'insert', tabla: 'students', filas: lote }] }, tok)
  if (r.status !== 200) fail(`no se cargaron alumnos: ${JSON.stringify(r.body)}`)
}
await cargar(0, 60)

// ── 3. /contratar con 60 alumnos reales
const admin = await nuevaPagina()
await admin.goto(`${BASE}#/iniciar-sesion`)
await admin.getByLabel('Correo electrónico').fill(`crece.${ADMIN.correo}`)
await admin.getByLabel('Contraseña').fill(ADMIN.contrasena)
await admin.getByRole('button', { name: 'Entrar' }).click()
await admin.waitForURL(/#\/admin$/)
await admin.goto(`${BASE}#/contratar`)
await admin.locator('[data-contratar]').waitFor()
let p = await leerPrecio(admin)
const e60 = P.calcularPrecio(60)
if (p.mensual !== e60.precioMensual || p.porAlumno !== e60.porAlumno) fail(`/contratar 60: ${JSON.stringify(p)}`)
await admin.locator('[data-plan="anual"]').check()
const total = Number(await admin.locator('[data-total]').getAttribute('data-total'))
const sub = Number(await admin.locator('[data-subtotal]').getAttribute('data-subtotal'))
const iva = Number(await admin.locator('[data-iva]').getAttribute('data-iva'))
if (total !== e60.precioAnual) fail(`/contratar anual: total ${total} ≠ ${e60.precioAnual}`)
if (iva !== ivaCanonico(total) || Math.round(sub * 100) + Math.round(iva * 100) !== Math.round(total * 100)) fail('/contratar: el desglose no sigue la regla canónica (IVA = total × 16/116)')
if ((await admin.locator('[data-precio-plan]').first().getAttribute('data-version-tarifas')) !== VIG) fail('/contratar: no cotiza con la tabla vigente')
await revisarTextos(admin, '/contratar')
await admin.screenshot({ path: `${SALIDA}/02-contratar-60-anual.png`, fullPage: true })
step('/contratar: precio, costo por alumno y total con IVA incluido (60 alumnos, anual)', `${dinero(total)} = ${dinero(sub)} + IVA contenido ${dinero(iva)}`)

// Contrata (Conekta simulado, sin cargo) para tener una suscripción con 60 alumnos.
const est = (await api('cuenta/contratar', undefined, tok)).body
await new Promise((res) => setTimeout(res, 5000))
const scroll = { alFinal: true, scrollTop: 900, clientHeight: 100, scrollHeight: 1000, msLectura: 5000 }
const orden = await api('cuenta/contratar-orden', { plan: 'mensual', lectura: est.lectura, aceptaciones: est.documentos.map((d) => ({ documento: d.id, version: d.version, hash: d.hash, scroll })) }, tok)
if (orden.status >= 300) fail(`orden: ${JSON.stringify(orden.body)}`)
if (orden.body.cotizacion.total !== e60.precioMensual) fail('la orden no cobra el precio con IVA incluido')
const conf = await api('cuenta/contratar-confirmar', { ordenId: orden.body.ordenId }, tok)
if (conf.body.estado !== 'pagado' || conf.body.pago.total !== e60.precioMensual) fail(`confirmar: ${JSON.stringify(conf.body).slice(0, 300)}`)
step('Cobro (simulado) = precio de la tabla con IVA incluido; nada encima', `${dinero(conf.body.pago.total)} por 60 alumnos`)

// ── 4. «Plan y pagos» con el conteo real y al crecer
await admin.goto(`${BASE}#/admin/suscripcion`)
await admin.locator('[data-plan-hoy]').waitFor()
if ((await admin.locator('[data-plan-hoy]').getAttribute('data-alumnos-hoy')) !== '60') fail('Plan y pagos no muestra 60 alumnos')
p = await leerPrecio(admin, admin.locator('[data-plan-hoy]'))
if (p.mensual !== e60.precioMensual) fail('Plan y pagos: precio con 60 alumnos')
if ((await admin.locator('[data-plan-hoy] [data-precio-plan]').getAttribute('data-version-tarifas')) !== VIG) fail('Plan y pagos: no cotiza con la tabla vigente')
const salud = (await api('salud')).body
if (!(salud.migracion >= 17) || salud.migracion !== salud.migracionEsperada) fail(`/api/salud: ${JSON.stringify(salud).slice(0, 200)}`)
step('/api/salud ok con la migración 17 (versión de tarifas en cada pago)', `migración ${salud.migracion}/${salud.migracionEsperada}`)
await cargar(60, 200)
await admin.reload()
await admin.locator('[data-plan-hoy][data-alumnos-hoy="200"]').waitFor()
p = await leerPrecio(admin, admin.locator('[data-plan-hoy]'))
const e200 = P.calcularPrecio(200)
if (p.mensual !== 2895 || p.porAlumno !== 14.48) fail(`Plan y pagos 200: ${JSON.stringify(p)}`)
const aviso = await admin.locator('[data-crecimiento="bajo"]').innerText()
if (!aviso.includes('de 60 a 200 estudiantes') || !aviso.includes(dinero(e60.porAlumno)) || !aviso.includes(dinero(e200.porAlumno)) || !/cada alumno nuevo te cuesta menos/i.test(aviso)) fail(`aviso de crecimiento: ${aviso}`)
await revisarTextos(admin, 'Configuración → Suscripción')
await admin.locator('[data-plan-hoy]').screenshot({ path: `${SALIDA}/03-plan-y-pagos-crecio.png` })
step('«Plan y pagos»: conteo real, precio recalculado y costo por alumno al crecer', `60 → 200 alumnos: ${dinero(e60.porAlumno)} → ${dinero(e200.porAlumno)} por alumno; $2,895.00/mes`)

// ── 5. Textos de precios en el código fuente (sin la fórmula vieja ni precios fijos por rango)
for (const f of ['src/lib/planes.ts', 'src/lib/idiomaContratacion.ts', 'src/data/legal/terminos.ts', 'src/data/legal/licenciaUso.ts', 'src/components/PrecioPlan.tsx', 'src/lib/licenciaPdf.ts', 'api/_lib/suscripcion.ts']) {
  const s = readFileSync(f, 'utf8')
  for (const re of [/\+\s*IVA/, /\+\s*VAT/, /pagas 9/, /you pay 9/, /\$9 por alumno/, /hasta (60|110) alumnos/, /\$\s?990\b/, /siempre (lo|el) menor/]) if (re.test(s)) fail(`${f}: aparece ${re}`)
}
step('Ningún texto de precios muestra «+ IVA», «9x», «$9 por alumno», «hasta 60 alumnos» ni precios fijos por rango', 'pantallas y código')

// ── 6. Pay, CFDI, login y demo intactos
const intactos = ['src/pages/pay', 'src/cfdi', 'src/components/InvoiceActions.tsx', 'src/components/InvoicePreview.tsx', 'src/pages/Login.tsx', 'src/pages/cuenta/AuthLayout.tsx', 'src/pages/DemoLogin.tsx', 'src/data/legal', 'src/lib/legal.ts', 'src/lib/idioma.ts']
const cambios = execFileSync('git', ['diff', '--name-only', BASE_GIT, '--', ...intactos]).toString().trim()
if (cambios) fail(`cambió algo que no se debía tocar:\n${cambios}`)
step('Módulo Pay de familias, CFDI de la escuela, login, demo, Términos y textos del acceso sin cambios', 'git diff vacío')

await browser.close()
if (errors.length) fail(`errores en la página: ${errors.join(' | ')}`)
console.log('\n| Verificación | Resultado |\n|---|---|')
for (const [m, d] of filas) console.log(`| ${m} | ✅ ${d} |`)
