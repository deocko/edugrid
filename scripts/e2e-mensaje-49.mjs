// Mensaje 49: panel de la plataforma con escuelas, estatus y registro de errores, de punta a punta en el navegador.
//   (a) Un error de la plataforma (5xx) muestra en la app «Si reportas este error, di el folio X».
//   (b) Una cuenta que no es de la plataforma no entra a /plataforma, ni con la URL directa (pantalla y API).
//   (c) La administración de la plataforma da de alta su app autenticadora (QR), guarda sus códigos de respaldo
//       y entra; sin segundo factor la API no abre nada.
//   (d) Tablero: la escuela con su derecho, conteo de alumnado, estatus de pago y totales; incidente activo.
//   (e) Soporte busca el folio que dictó la escuela y lo encuentra; detalle con diagnóstico.
//   (f) Una petición con nombre y CURP no deja esos datos en el registro.
//   (g) Bitácora con cada consulta y acceso de emergencia con justificación escrita.
// Uso:
//   npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_ADMINS_PLATAFORMA=plataforma.m49@example.com \
//   EDUGRID_CLAVE_CIFRADO=clave-de-prueba-m49-inventada-0123456789 EDUGRID_PRUEBA_FALLA=invitaciones \
//   PORT=3049 npm run servidor
//   QA_URL=http://localhost:3049/ node scripts/e2e-mensaje-49.mjs
// Todo con datos de prueba: correos example.com, nombres y CURP inventados.
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3049/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m49'
const PLATAFORMA = process.env.PLATAFORMA_CORREO ?? 'plataforma.m49@example.com'
mkdirSync(SALIDA, { recursive: true })

const filas = []
const step = (m, detalle = 'ok') => {
  filas.push([m, detalle])
  console.log(`✓ ${m}${detalle !== 'ok' ? ` — ${detalle}` : ''}`)
}
const fail = (m) => {
  throw new Error(m)
}
const api = async (ruta, cuerpo, token, pase) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  if (pase) headers['x-edugrid-pase'] = pase
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo !== undefined ? { method: 'POST', headers, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}'), folio: r.headers.get('x-edugrid-folio') }
}

// TOTP (RFC 6238, SHA-1, 6 dígitos, 30 s): lo que hace la app autenticadora del celular.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const totp = (secreto, t = Date.now()) => {
  let bits = 0
  let valor = 0
  const bytes = []
  for (const c of secreto.replace(/[^A-Z2-7]/g, '')) {
    valor = (valor << 5) | B32.indexOf(c)
    bits += 5
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(Math.floor(t / 30000)))
  const h = createHmac('sha1', Buffer.from(bytes)).update(contador).digest()
  return String((h.readUInt32BE(h[h.length - 1] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

const browser = await chromium.launch()
const errors = []
const nuevaPagina = async (viewport = { width: 1366, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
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
const sufijo = Date.now().toString(36)
const CLAVE = 'Panel-2026-ok'
const registrar = async (nombre, correo) => {
  const r = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: { nombre: 'Dirección DEMO', correo, contrasena: CLAVE } })
  if (r.status === 201) return r.body
  const i = await api('cuenta/iniciar', { correo, contrasena: CLAVE })
  if (!i.body.sesion) fail(`No se pudo registrar ni entrar con ${correo}: ${JSON.stringify(r.body)}`)
  return i.body.sesion
}

// ── Preparación: una escuela con 8 alumnas y alumnos de prueba (una baja) y la cuenta de la plataforma.
const CORREO_ESCUELA = `direccion.m49.${sufijo}@example.com`
const escuela = await registrar(`Colegio Panel ${sufijo} DEMO`, CORREO_ESCUELA)
const tok = escuela.token
const datos = await api('datos', undefined, tok)
const grupo = datos.body.groups[0].id
const alumnos = Array.from({ length: 8 }, (_, i) => ({ id: `st-m49-${i}`, firstName: 'Lucía', lastName: `Prueba ${i}`, birthDate: '2015-01-01', curp: '', groupId: grupo, guardianIds: [], enrollmentId: `M49-${i}`, status: i === 7 ? 'baja' : 'activo', createdAt: '2026-11-01', qrCode: `q-m49-${sufijo}-${i}` }))
if ((await api('datos', { op: 'insert', tabla: 'students', filas: alumnos }, tok)).status !== 200) fail('No se pudieron dar de alta las alumnas y alumnos de prueba')
await registrar(`Oficina EDUGRID ${sufijo} DEMO`, PLATAFORMA)

// ── (a) La escuela ve el folio en el mensaje de error
const pe = await nuevaPagina()
await entrar(pe, CORREO_ESCUELA, CLAVE, /#\/admin$/)
await pe.goto(`${BASE}#/admin/familias`)
const aviso = pe.getByText(/Si reportas este error, di el folio E-\d{6}-[2-9A-HJKMNP-Z]{6}\./).first()
await aviso.waitFor({ timeout: 20000 })
const textoAviso = await aviso.innerText()
const FOLIO = /E-\d{6}-[2-9A-HJKMNP-Z]{6}/.exec(textoAviso)[0]
await aviso.scrollIntoViewIfNeeded()
await pe.screenshot({ path: `${SALIDA}/01-escuela-ve-folio.png` })
step('(a) Con una falla interna (5xx), la app de la escuela muestra «Si reportas este error, di el folio …»', FOLIO)

// ── (b) Una cuenta que no es de la plataforma no entra, ni con la URL directa
await pe.goto(`${BASE}#/plataforma`)
await pe.locator('[data-plataforma-denegado]').waitFor()
if (await pe.locator('[data-plataforma], [data-tablero], [data-segundo-factor]').count()) fail('(b) una cuenta de escuela vio algo del panel')
await pe.screenshot({ path: `${SALIDA}/02-escuela-sin-acceso.png` })
for (const accion of ['plataforma-2fa', 'plataforma-tablero', 'plataforma-logs', 'plataforma-bitacora', 'plataforma-conekta']) {
  const r = await api(`cuenta/${accion}`, undefined, tok)
  if (r.status !== 403) fail(`(b) ${accion} respondió ${r.status} a una cuenta de escuela`)
}
const sinSesion = await nuevaPagina()
await sinSesion.goto(`${BASE}#/plataforma`)
await sinSesion.getByText('Inicia sesión con una cuenta de administración de EDUGRID').waitFor()
step('(b) Una cuenta de escuela que abre #/plataforma con la URL directa ve «Solo la administración de la plataforma…»; la API responde 403 en todo; sin sesión, nada')

// ── (c) Alta del segundo factor y entrada
const pp = await nuevaPagina()
await entrar(pp, PLATAFORMA, CLAVE, /#\/admin$/)
await pp.goto(`${BASE}#/plataforma`)
const tokPlat = await pp.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null')?.token ?? JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null'))
const gate = pp.locator('[data-segundo-factor]')
await gate.waitFor()
let secreto
if ((await gate.getAttribute('data-segundo-factor')) === 'alta') {
  if (typeof tokPlat === 'string' && (await api('cuenta/plataforma-tablero', undefined, tokPlat)).body.segundoFactor !== 'requerido') fail('(c) sin segundo factor la API abrió el tablero')
  await pp.getByRole('button', { name: 'Generar código QR' }).click()
  await pp.locator('[data-alta-2fa] svg[role="img"]').waitFor()
  secreto = (await pp.locator('[data-secreto-2fa]').innerText()).trim()
  await pp.screenshot({ path: `${SALIDA}/03-alta-qr.png` })
  await pp.getByLabel('Código de 6 dígitos').fill('000000')
  await pp.getByRole('button', { name: 'Activar' }).click()
  await pp.getByRole('alert').getByText('El código no es correcto').waitFor()
  await pp.getByLabel('Código de 6 dígitos').fill(totp(secreto))
  await pp.getByRole('button', { name: 'Activar' }).click()
  await pp.locator('[data-codigos-respaldo]').waitFor()
  if ((await pp.locator('[data-codigo-respaldo]').count()) !== 10) fail('(c) no salieron 10 códigos de respaldo')
  await pp.screenshot({ path: `${SALIDA}/04-codigos-respaldo.png` })
  await pp.getByRole('button', { name: 'Ya los guardé, entrar al panel' }).click()
} else fail('(c) la cuenta de la plataforma ya tenía segundo factor: usa una base nueva')
await pp.locator('[data-tablero]').waitFor()
step('(c) Alta del segundo factor: QR + clave manual, un código incorrecto se rechaza, el correcto activa y muestra 10 códigos de respaldo una sola vez')

// ── (d) Tablero
const filaEscuela = pp.locator(`[data-escuela="${escuela.escuela.id}"]`)
await filaEscuela.waitFor()
const alumnosTablero = (await filaEscuela.locator('[data-alumnos]').innerText()).trim()
if (alumnosTablero !== '7') fail(`(d) el tablero debería contar 7 alumnas y alumnos activos, dice ${alumnosTablero}`)
if ((await filaEscuela.locator('[data-derecho]').innerText()).trim() !== 'Base') fail('(d) derecho')
if (!(await filaEscuela.locator('[data-estatus="prueba"]').count())) fail('(d) estatus: una escuela recién registrada está en prueba gratis')
const tablaTexto = await pp.locator('[data-tablero]').innerText()
if (tablaTexto.includes('Lucía') || tablaTexto.includes('Prueba 0') || tablaTexto.includes(CORREO_ESCUELA)) fail('(d) el tablero muestra nombres o correos')
const incidentes = pp.locator(`[data-incidente="${escuela.escuela.id}"]`)
const hayIncidente = (await incidentes.count()) > 0
await pp.screenshot({ path: `${SALIDA}/05-tablero.png`, fullPage: true })
step('(d) Tablero: la escuela con derecho «Base», 7 alumnos (conteo sin la baja), «En prueba gratis», totales y sin nombres ni correos', hayIncidente ? 'con incidente activo arriba (fallas 5xx repetidas)' : 'sin incidente')

// ── (e) Soporte busca el folio que dictó la escuela
await pp.getByRole('tab', { name: 'Registro de errores' }).click()
await pp.locator('[data-buscar-folio]').fill(FOLIO.toLowerCase())
await pp.getByRole('button', { name: 'Buscar' }).click()
const filaLog = pp.locator(`[data-log="${FOLIO}"]`)
await filaLog.waitFor()
await pp.waitForFunction(() => document.querySelectorAll('[data-log]').length === 1, null, { timeout: 10000 }).catch(() => fail('(e) la búsqueda por folio debería traer solo ese error'))
await filaLog.getByRole('button', { name: FOLIO }).click()
const det = pp.locator(`[data-detalle-log="${FOLIO}"]`)
await det.waitFor()
const textoDet = await det.innerText()
if (!textoDet.includes('Error de la aplicación (posible bug)') || !textoDet.includes('/api/cuenta/invitaciones') || !textoDet.includes(`Colegio Panel ${sufijo} DEMO`)) fail(`(e) detalle incompleto: ${textoDet}`)
await pp.screenshot({ path: `${SALIDA}/06-detalle-folio.png` })
await pp.keyboard.press('Escape')
step('(e) El folio que vio la escuela se encuentra tal cual (también en minúsculas) y el detalle dice escuela, endpoint, capa «Aplicación» y el diagnóstico')

// ── (f) Sin datos personales en el registro
const pase = await pp.evaluate(() => sessionStorage.getItem('edugrid.plataforma.pase'))
const sesionPlat = await pp.evaluate(() => localStorage.getItem('edugrid.sesion'))
const tokenPlat = (() => {
  try {
    const s = JSON.parse(sesionPlat)
    return typeof s === 'string' ? s : s.token
  } catch {
    return sesionPlat
  }
})()
const PII = ['Mariana Pérez Gómez', 'PEGM150101MDFRMRA1', 'mariana.mama@example.com', '5512345678']
const conPII = await api('datos', { op: 'insert', tabla: 'students', filas: [{ firstName: 'Mariana', lastName: 'Pérez Gómez', curp: 'PEGM150101MDFRMRA1', correo: 'mariana.mama@example.com', telefono: '5512345678' }] }, tok)
const roto = await api('datos', 'Mariana Pérez Gómez PEGM150101MDFRMRA1 {', tok)
const eco = await api('cuenta/invitaciones', { nombre: 'Mariana Pérez Gómez', curp: 'PEGM150101MDFRMRA1', correo: 'mariana.mama@example.com', telefono: '5512345678' }, tok)
if (conPII.status !== 400 || roto.status !== 400 || eco.status !== 500) fail(`(f) estados inesperados ${conPII.status} ${roto.status} ${eco.status}`)
for (const r of [conPII, roto, eco]) {
  if (!r.folio || r.folio !== r.body.folio) fail('(f) la respuesta de error no trae su folio')
  const d = await api(`cuenta/plataforma-log?folio=${r.folio}`, undefined, tokenPlat, pase)
  if (d.status !== 200) fail(`(f) no se encontró el folio ${r.folio}: ${d.status} ${JSON.stringify(d.body)}`)
  if (d.body.escuela !== escuela.escuela.id) fail(`(f) el folio ${r.folio} no quedó ligado a la escuela`)
  for (const x of PII) if (JSON.stringify(d.body).includes(x)) fail(`(f) el registro guardó «${x}» (${r.folio})`)
}
step('(f) Un alta con nombre, CURP, correo y teléfono (400), un JSON roto con nombre y CURP (400) y una falla interna que repite el cuerpo (500): el registro no guarda ninguno', [conPII, roto, eco].map((r) => r.folio).join(', '))

// ── (g) Bitácora y acceso de emergencia
await pp.getByRole('tab', { name: 'Acceso de emergencia' }).click()
await pp.getByLabel('Escuela').selectOption(escuela.escuela.id)
await pp.getByLabel('Justificación').fill('corto')
await pp.getByRole('button', { name: 'Abrir diagnóstico (queda en la bitácora)' }).click()
await pp.getByRole('alert').getByText('Escribe la justificación').waitFor()
const JUST = `La escuela reportó el folio ${FOLIO} al abrir Familias; reviso sesiones y respaldos.`
await pp.getByLabel('Justificación').fill(JUST)
await pp.getByRole('button', { name: 'Abrir diagnóstico (queda en la bitácora)' }).click()
await pp.locator(`[data-diagnostico="${escuela.escuela.id}"]`).waitFor()
if (!(await pp.locator(`[data-diagnostico="${escuela.escuela.id}"]`).innerText()).includes(FOLIO)) fail('(g) el diagnóstico no lista el folio')
await pp.screenshot({ path: `${SALIDA}/07-emergencia.png`, fullPage: true })
await pp.getByRole('tab', { name: 'Bitácora' }).click()
await pp.locator('[data-bitacora] tr').first().waitFor()
const acciones = await pp.locator('[data-bitacora] tr').evaluateAll((trs) => trs.map((t) => t.getAttribute('data-accion')))
for (const a of ['2fa-alta', '2fa-activado', '2fa-fallo', 'tablero', 'logs-folio', 'log-detalle', 'emergencia']) if (!acciones.includes(a)) fail(`(g) falta «${a}» en la bitácora`)
const filaEm = pp.locator('[data-bitacora] tr[data-accion="emergencia"]').first()
if (!(await filaEm.innerText()).includes(JUST) || !(await filaEm.innerText()).includes(PLATAFORMA)) fail('(g) la bitácora no muestra quién ni la justificación del acceso de emergencia')
await pp.screenshot({ path: `${SALIDA}/08-bitacora.png`, fullPage: true })
step('(g) Emergencia: sin justificación no abre; con ella, diagnóstico técnico; la bitácora registra alta, fallo, tablero, búsqueda por folio, detalle y emergencia con quién y por qué', `${acciones.length} entradas`)

// Conekta de EDUGRID dentro del panel (Mensaje 29) y salida
await pp.getByRole('tab', { name: 'Conekta de EDUGRID' }).click()
await pp.locator('[data-conekta-plataforma] [data-fuente]').waitFor()
// Mensaje 62: «Restablecer datos de la demo» vive en el panel, detrás del segundo factor, y queda en la bitácora.
await pp.getByRole('tab', { name: 'Demo pública' }).click()
await pp.getByRole('button', { name: 'Restablecer datos de la demo' }).click()
await pp.getByRole('button', { name: 'Sí, restablecer' }).click()
await pp.locator('[data-plataforma-demo] [role="status"]').waitFor()
if (!(await api('cuenta/plataforma-bitacora', undefined, tokenPlat, pase)).body.entradas?.some((b) => b.accion === 'demo-restablecer')) fail('restablecer la demo no quedó en la bitácora')
if ((await api('cuenta/plataforma-demo-restablecer', {}, tokenPlat)).status !== 403) fail('restablecer la demo sin pase no respondió 403')
await pp.getByRole('button', { name: 'Salir del panel' }).click()
await pp.locator('[data-segundo-factor="entrar"]').waitFor()
if ((await api('cuenta/plataforma-tablero', undefined, tokenPlat, pase)).body.segundoFactor !== 'requerido') fail('el pase siguió sirviendo después de «Salir del panel»')
// Entrar otra vez con el código de la app
await new Promise((r) => setTimeout(r, Math.max(0, 30000 - (Date.now() % 30000)) + 200))
await pp.getByLabel('Código de verificación').fill(totp(secreto))
await pp.getByRole('button', { name: 'Entrar al panel' }).click()
await pp.locator('[data-tablero]').waitFor()
step('La cuenta Conekta de EDUGRID y «Restablecer datos de la demo» (con bitácora) viven en el panel; «Salir del panel» invalida el pase y se vuelve a entrar con el código de la app')

// Móvil
const pm = await nuevaPagina({ width: 390, height: 844 })
await pm.context().addInitScript((s) => localStorage.setItem('edugrid.sesion', s), sesionPlat)
await pm.goto(`${BASE}#/plataforma`)
await pm.locator('[data-segundo-factor="entrar"]').waitFor()
await pm.screenshot({ path: `${SALIDA}/09-movil-segundo-factor.png` })
step('En el celular, una sesión nueva vuelve a pedir el segundo factor (el pase es de cada sesión de la pantalla)')

// ── Restricciones: archivos que no se tocan. Login, AuthLayout y DemoLogin salieron de la lista con el Mensaje 62,
// que los corrige a propósito (enlaces del aviso, pie y demo de solo lectura).
const intactos = ['src/cfdi', 'src/pages/cfdi', 'src/lib/planes.ts', 'src/lib/productos.ts', 'api/_lib/campus.ts', 'src/pages/campus']
const cambios = execFileSync('git', ['diff', '--name-only', 'origin/main', '--', ...intactos]).toString().trim()
if (cambios) fail(`cambió algo que no se debía tocar:\n${cambios}`)
step('CFDI, precios (planes.ts), derechos (productos.ts) y aula virtual sin cambios', 'git diff vacío')

if (errors.length) fail(`errores en la página: ${errors.join(' | ')}`)
await browser.close()
console.log(`\nM49 e2e: ${filas.length} comprobaciones OK`)
