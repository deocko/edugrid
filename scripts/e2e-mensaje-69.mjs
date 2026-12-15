// Mensaje 69: push listo para activar, de punta a punta (app construida + API + base en memoria).
//   (a) /api/salud con «pushDiagnostico».
//   (b) Familia activa el push en su celular; la suscripción se RENUEVA sola al abrir la app cuando el navegador
//       la perdió, cuando el service worker la cambió (pushsubscriptionchange) y cuando el servidor la borró (410).
//   (c) Panel de la plataforma → «Notificaciones push»: diagnóstico y envío de prueba a la familia (entregado y
//       vencido), con su entrada en la bitácora sin correo.
//   (d) Segundo servidor SIN llaves: la app funciona igual, /api/salud y el panel dicen qué variable falta.
// Uso:
//   VITE_VAPID_PUBLIC_KEY=<llave pública de prueba> npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_PUSH_BUZON=/tmp/push69.jsonl EDUGRID_ADMINS_PLATAFORMA=plataforma.m69@example.com \
//     EDUGRID_CLAVE_CIFRADO=clave-de-prueba-m69-inventada-0123456789 PORT=3069 npm run servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_ADMINS_PLATAFORMA=plataforma.m69@example.com \
//     EDUGRID_CLAVE_CIFRADO=clave-de-prueba-m69-inventada-0123456789 PORT=3070 npm run servidor     (sin llaves)
//   EDUGRID_PUSH_BUZON=/tmp/push69.jsonl node scripts/e2e-mensaje-69.mjs
// La llave pública sale de  npx web-push generate-vapid-keys  (la privada no hace falta: el buzón reemplaza a Google/Apple).
// Chromium sin interfaz no tiene servicio push: la suscripción del navegador se simula en la página, como en e2e-mensaje-28.
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const ACTIVO = process.env.QA_URL ?? 'http://localhost:3069/'
const APAGADO = process.env.QA_URL_SIN_LLAVES ?? 'http://localhost:3070/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m69'
const BUZON = process.env.EDUGRID_PUSH_BUZON ?? ''
const PLATAFORMA = 'plataforma.m69@example.com'
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sufijo = Date.now().toString(36)
const CLAVE = 'Push-2026-ok'
const MAMA = { correo: `mama.m69.${sufijo}@example.com`, contrasena: 'Familia-2026-ok' }

const api = async (base, ruta, cuerpo, token, pase) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  if (pase) headers['x-edugrid-pase'] = pase
  const r = await fetch(new URL(`api/${ruta}`, base), cuerpo !== undefined ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const pushes = (filtro) => (BUZON && existsSync(BUZON) ? readFileSync(BUZON, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter(filtro) : [])
const esperar = async (fn, que) => {
  for (let i = 0; i < 50; i++) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 200))
  }
  fail(`No pasó: ${que}`)
}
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

const SIMULAR_PUSH = `(() => {
  const K = '__pushFalso', P = '__permisoFalso'
  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
  const sub = (endpoint) => ({ endpoint, expirationTime: null, toJSON: () => ({ endpoint, keys: { p256dh: 'B' + 'x'.repeat(86), auth: 'abcdefghijklmnopqrstuv' } }), unsubscribe: async () => { localStorage.removeItem(K); return true } })
  if (!('PushManager' in window)) return
  PushManager.prototype.getSubscription = async function () { const e = leer(K); return e ? sub(e) : null }
  PushManager.prototype.subscribe = async function () {
    localStorage.setItem('__suscripciones', String(Number(localStorage.getItem('__suscripciones') || 0) + 1))
    const e = 'https://push.example.com/e2e69/' + Math.random().toString(36).slice(2)
    localStorage.setItem(K, JSON.stringify(e))
    return sub(e)
  }
  Object.defineProperty(Notification, 'permission', { configurable: true, get: () => leer(P) || 'default' })
  Notification.requestPermission = async () => {
    localStorage.setItem('__permisoPedido', String(Number(localStorage.getItem('__permisoPedido') || 0) + 1))
    localStorage.setItem(P, JSON.stringify('granted'))
    return 'granted'
  }
})()`
const browser = await chromium.launch({ channel: 'chromium' })
const errors = []
const nuevaPagina = async ({ movil = false } = {}) => {
  const ctx = await browser.newContext({ ...(movil ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } }), deviceScaleFactor: 2 })
  await ctx.addInitScript(SIMULAR_PUSH)
  await ctx.addInitScript(() => localStorage.getItem('edugrid.idioma') || localStorage.setItem('edugrid.idioma', 'es'))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page, base, correo, contrasena, inicio) => {
  await page.goto(`${base}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(inicio)
}

/** Escuela con una mamá con cuenta, y la cuenta de la plataforma, en el servidor `base`. */
async function preparar(base) {
  const reg = await api(base, 'cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Push M69 ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: { nombre: 'Dirección M69 (prueba)', correo: `dir.m69.${sufijo}@example.com`, contrasena: CLAVE } })
  if (reg.status >= 300) fail(`registro: ${JSON.stringify(reg.body)}`)
  const tok = reg.body.token
  const mama = { id: 'gu-m69', firstName: 'Lucía', lastName: 'Prueba', relation: 'Madre', email: MAMA.correo, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-11-01' }
  await api(base, 'datos', { op: 'insert', tabla: 'guardians', filas: [mama] }, tok)
  const inv = await api(base, 'cuenta/invitar', { personas: [{ tipo: 'familia', referencia: mama.id, correo: MAMA.correo, nombre: 'Lucía Prueba' }] }, tok)
  const a = await api(base, 'cuenta/aceptar', { token: decodeURIComponent(inv.body.resultados[0].liga.split('/invitacion/')[1]), contrasena: MAMA.contrasena, aceptaTerminos: true })
  if (a.status !== 200) fail(`aceptar: ${JSON.stringify(a.body)}`)
  const plat = await api(base, 'cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Oficina EDUGRID ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `oficina.${sufijo}@example.com` }, admin: { nombre: 'Soporte (prueba)', correo: PLATAFORMA, contrasena: CLAVE } })
  if (plat.status >= 300) fail(`registro plataforma: ${JSON.stringify(plat.body)}`)
  return { escuela: reg.body.escuela, familia: a.body.token }
}

/** Entra a /plataforma con segundo factor (alta por QR) y abre la pestaña de push. Devuelve página, token y pase. */
async function panelPush(base) {
  const pp = await nuevaPagina()
  await entrar(pp, base, PLATAFORMA, CLAVE, /#\/admin$/)
  await pp.goto(`${base}#/plataforma`)
  await pp.getByRole('button', { name: 'Generar código QR' }).click()
  const secreto = (await pp.locator('[data-secreto-2fa]').innerText()).trim()
  await pp.getByLabel('Código de 6 dígitos').fill(totp(secreto))
  await pp.getByRole('button', { name: 'Activar' }).click()
  await pp.getByRole('button', { name: 'Ya los guardé, entrar al panel' }).click()
  await pp.locator('[data-tablero]').waitFor()
  await pp.getByRole('tab', { name: 'Notificaciones push' }).click()
  await pp.locator('[data-plataforma-push]').waitFor()
  const token = await pp.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion') ?? 'null')?.token)
  const pase = await pp.evaluate(() => {
    const v = sessionStorage.getItem('edugrid.plataforma.pase') ?? localStorage.getItem('edugrid.plataforma.pase')
    try {
      return JSON.parse(v ?? 'null')?.pase ?? v
    } catch {
      return v
    }
  })
  return { pp, token, pase }
}

// ── (a) Servidor con push
let salud = (await api(ACTIVO, 'salud')).body
if (salud.push !== 'activo' || salud.pushDiagnostico?.estado !== 'activo') fail(`(a) /api/salud: ${JSON.stringify(salud.pushDiagnostico)}`)
step(`(a) /api/salud del servidor con push: push «${salud.push}», pushDiagnostico ${JSON.stringify({ estado: salud.pushDiagnostico.estado, servicio: salud.pushDiagnostico.servicio })}`)
const A = await preparar(ACTIVO)

// ── (b) Familia activa y la suscripción se renueva sola
const fam = await nuevaPagina({ movil: true })
await entrar(fam, ACTIVO, MAMA.correo, MAMA.contrasena, /#\/familia$/)
await fam.evaluate(() => navigator.serviceWorker.ready.then(() => true))
await fam.goto(`${ACTIVO}#/ajustes/notificaciones`)
const interruptor = fam.getByRole('switch', { name: 'Recibir notificaciones en este dispositivo' })
await esperar(async () => (await interruptor.isEnabled()) && (await interruptor.getAttribute('aria-checked')) === 'false', 'interruptor listo')
await interruptor.click()
await fam.getByText('Listo: este dispositivo recibirá las notificaciones de EDUGRID.').waitFor()
const e1 = await fam.evaluate(() => JSON.parse(localStorage.getItem('__pushFalso')))
if (!(await api(ACTIVO, 'push/estado', { endpoint: e1 }, A.familia)).body.suscrito) fail('(b) no quedó suscrita')
await fam.screenshot({ path: `${SALIDA}/01-familia-activo-movil.png` })
const suscribe = () => fam.evaluate(() => Number(localStorage.getItem('__suscripciones') || 0))
const permisos = () => fam.evaluate(() => Number(localStorage.getItem('__permisoPedido') || 0))
step('(b) La familia activa «Notificaciones» en el celular: permiso pedido una vez y suscripción guardada')

// 1) El navegador perdió la suscripción → al abrir la app se pide una nueva SIN volver a pedir permiso.
await fam.evaluate(() => localStorage.removeItem('__pushFalso'))
await fam.goto(`${ACTIVO}#/familia`)
await fam.reload()
const e2 = await esperar(async () => {
  const e = await fam.evaluate(() => JSON.parse(localStorage.getItem('__pushFalso') ?? 'null'))
  return e && e !== e1 && (await api(ACTIVO, 'push/estado', { endpoint: e }, A.familia)).body.suscrito ? e : null
}, 'renovar la suscripción perdida')
let st = await api(ACTIVO, 'push/estado', { endpoint: e1 }, A.familia)
if (st.body.suscrito || st.body.dispositivos !== 1) fail(`(b1) la anterior siguió: ${JSON.stringify(st.body)}`)
if ((await permisos()) !== 1) fail('(b1) se volvió a pedir permiso')
step('(b1) El navegador perdió la suscripción: al abrir la app se renueva sola (sin pedir permiso) y la anterior se borra del servidor')

// 2) El service worker la cambió (pushsubscriptionchange) → la app registra la nueva con «anterior».
const e3 = 'https://push.example.com/e2e69/renovada-por-el-service-worker'
const antes = await suscribe()
await fam.evaluate((e) => {
  localStorage.setItem('__pushFalso', JSON.stringify(e))
  window.dispatchEvent(new Event('edugrid-push-renovar'))
}, e3)
await esperar(async () => (await api(ACTIVO, 'push/estado', { endpoint: e3 }, A.familia)).body.suscrito, 'registrar la del service worker')
st = await api(ACTIVO, 'push/estado', { endpoint: e2 }, A.familia)
if (st.body.suscrito || st.body.dispositivos !== 1) fail(`(b2) ${JSON.stringify(st.body)}`)
if ((await suscribe()) !== antes) fail('(b2) pidió otra suscripción al navegador en lugar de registrar la que ya tenía')
step('(b2) El service worker renovó la suscripción: la app la registra en el servidor y borra la anterior')

// 3) El servidor la borró (el servicio push respondió 410) → al abrir la app se pide una nueva.
await api(ACTIVO, 'push/cancelar', { endpoint: e3 }, A.familia)
await fam.reload()
const e4 = await esperar(async () => {
  const e = await fam.evaluate(() => JSON.parse(localStorage.getItem('__pushFalso') ?? 'null'))
  return e && e !== e3 && (await api(ACTIVO, 'push/estado', { endpoint: e }, A.familia)).body.suscrito ? e : null
}, 'renovar la borrada en el servidor')
step('(b3) El servidor la había borrado (410): al abrir la app se suscribe de nuevo, sin pedir permiso')
await fam.goto(`${ACTIVO}#/ajustes/notificaciones`)
await esperar(async () => (await interruptor.getAttribute('aria-checked')) === 'true', 'interruptor encendido')
await fam.screenshot({ path: `${SALIDA}/02-familia-renovada-movil.png` })

// ── (c) Panel de la plataforma
// Un segundo dispositivo de la familia que el servicio push ya da por muerto (410).
await api(ACTIVO, 'push/suscribir', { endpoint: 'https://push.example.com/tablet/muerta', keys: { p256dh: `B${'x'.repeat(86)}`, auth: 'abcdefghijklmnopqrstuv' }, dispositivo: 'Safari en iPad (app instalada)' }, A.familia)
const { pp, token, pase } = await panelPush(ACTIVO)
await pp.screenshot({ path: `${SALIDA}/03-panel-push-activo.png`, fullPage: true })
await pp.getByLabel('Escuela').selectOption(A.escuela.id)
await pp.getByLabel('Correo de su cuenta').fill(MAMA.correo)
await pp.getByRole('button', { name: 'Mandar prueba' }).click()
const resultado = await pp.locator('[data-push-resultado]').getAttribute('data-push-resultado', { timeout: 15000 })
if (resultado !== '1/2') fail(`(c) resultado ${resultado}`)
await pp.getByText('Suscripción vencida (borrada) (410)').waitFor()
await pp.getByText('Entregado (201)').waitFor()
const llegada = await esperar(() => pushes((p) => p.endpoint === e4 && p.payload.title === 'Prueba de notificaciones de EDUGRID')[0], 'push de prueba en el buzón')
if (llegada.payload.link !== '/ajustes/notificaciones') fail('(c) liga')
await pp.screenshot({ path: `${SALIDA}/04-panel-prueba-enviada.png`, fullPage: true })
st = await api(ACTIVO, 'push/estado', { endpoint: 'https://push.example.com/tablet/muerta' }, A.familia)
if (st.body.dispositivos !== 1) fail('(c) la vencida no se borró')
const bit = await api(ACTIVO, 'cuenta/plataforma-bitacora', undefined, token, pase)
const entrada = bit.body?.entradas?.find((b) => b.accion === 'push-prueba')
if (!entrada) fail(`(c) sin entrada push-prueba en la bitácora: ${JSON.stringify(bit.body).slice(0, 300)}`)
if (`${entrada.detalle} ${entrada.escuela}`.includes('@') || entrada.detalle.includes('push.example.com') || entrada.detalle.includes('Lucía')) fail('(c) la bitácora trae datos personales o el endpoint')
step(`(c) Panel → «Notificaciones push»: 1 de 2 dispositivos recibió la prueba (el otro vencido, borrado); llegó «${llegada.payload.title}»; bitácora: «${entrada.detalle}»`)
await pp.getByRole('tab', { name: 'Bitácora' }).click()
await pp.getByText(entrada.detalle).first().waitFor()
await pp.screenshot({ path: `${SALIDA}/05-bitacora-push-prueba.png` })

// ── (d) Servidor sin llaves
salud = (await api(APAGADO, 'salud')).body
const faltan = salud.pushDiagnostico?.faltan?.join(', ')
if (salud.pushDiagnostico?.estado !== 'apagado' || faltan !== 'VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT') fail(`(d) /api/salud: ${JSON.stringify(salud.pushDiagnostico)}`)
step(`(d) /api/salud sin llaves: push «${salud.push}»`)
const B = await preparar(APAGADO)
const famB = await nuevaPagina({ movil: true })
await entrar(famB, APAGADO, MAMA.correo, MAMA.contrasena, /#\/familia$/)
await famB.locator('main h1').first().waitFor()
await famB.screenshot({ path: `${SALIDA}/08-familia-sin-llaves-movil.png` })
if ((await api(APAGADO, 'datos', undefined, B.familia)).status !== 200) fail('(d) la app no carga datos sin llaves')
step('(d) Sin llaves la familia entra y la app carga igual')
const sin = await panelPush(APAGADO)
await sin.pp.locator('[data-push-faltan]').getByText('VAPID_PRIVATE_KEY').waitFor()
await sin.pp.screenshot({ path: `${SALIDA}/06-panel-push-apagado.png`, fullPage: true })
await sin.pp.getByLabel('Escuela').selectOption(B.escuela.id)
await sin.pp.getByLabel('Correo de su cuenta').fill(MAMA.correo)
await sin.pp.getByRole('button', { name: 'Mandar prueba' }).click()
if ((await sin.pp.locator('[data-push-resultado]').getAttribute('data-push-resultado', { timeout: 15000 })) !== 'apagado') fail('(d) la prueba no dijo «apagado»')
await sin.pp.setViewportSize({ width: 390, height: 844 })
await sin.pp.waitForTimeout(300)
await sin.pp.screenshot({ path: `${SALIDA}/07-panel-push-apagado-movil.png`, fullPage: true })
step('(d) Panel sin llaves: «Apagado», faltan las 3 variables con sus pasos; la prueba responde «no se mandó: el push está apagado»')

await browser.close()
if (errors.length) fail(`Errores de página: ${errors.join(' | ')}`)
console.log('\nMensaje 69 de punta a punta: todo en verde.')
