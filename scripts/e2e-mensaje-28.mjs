// Mensaje 28: notificaciones push en la PWA, de punta a punta (app construida + API + base en memoria).
// Uso:
//   VITE_VAPID_PUBLIC_KEY=<llave pública de prueba> npm run build:servidor
//   EDUGRID_SIMULAR_PRUEBA=si EDUGRID_PUSH_BUZON=/tmp/push.jsonl npm run servidor
//   EDUGRID_PUSH_BUZON=/tmp/push.jsonl node scripts/e2e-mensaje-28.mjs   (QA_URL=<url> para otra dirección)
// La llave pública de prueba sale de  npx web-push generate-vapid-keys  (la privada no hace falta: con
// EDUGRID_PUSH_BUZON el servidor escribe cada push en ese archivo en lugar de mandarlo a Google o Apple).
// Chromium sin interfaz no tiene servicio push: la suscripción del navegador (PushManager) y el permiso
// se simulan en la página; todo lo demás (API, base, service worker, pantallas) es el real.
// Escuela de prueba nueva, correos @example.com.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:3000/'
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m28'
const BUZON = process.env.EDUGRID_PUSH_BUZON ?? ''
mkdirSync(SALIDA, { recursive: true })
const step = (m) => console.log(`✓ ${m}`)
const fail = (m) => {
  throw new Error(m)
}
const sufijo = Date.now().toString(36)
const ADMIN = { nombre: 'Dirección Push (prueba)', correo: `dir.push.${sufijo}@example.com`, contrasena: 'Push-2026-ok' }
const MAMA = { correo: `mama.push.${sufijo}@example.com`, contrasena: 'Familia-2026-ok' }
const MAESTRA = { correo: `maestra.push.${sufijo}@example.com`, contrasena: 'Docente-2026-ok' }

const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: await r.json().catch(() => null) }
}
/** Push que el servidor «mandó» (EDUGRID_PUSH_BUZON), de este endpoint. */
const pushes = (endpoint) =>
  BUZON && existsSync(BUZON)
    ? readFileSync(BUZON, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((p) => p.endpoint === endpoint)
    : []
const esperarPush = async (endpoint, titulo) => {
  for (let i = 0; i < 40; i++) {
    const p = pushes(endpoint).find((x) => x.payload.title === titulo)
    if (p) return p
    await new Promise((r) => setTimeout(r, 250))
  }
  fail(`No llegó el push «${titulo}»`)
}

// ── 1. Servidor: base al día (la 10 es push; desde el Mensaje 29 la última es la 11), rechazos sin sesión y service worker con sus handlers
const salud = await api('salud')
const { migracion, migracionEsperada } = salud.body ?? {}
if (!(migracion >= 10) || migracion !== migracionEsperada) fail(`/api/salud: migración ${migracion}/${migracionEsperada}`)
step(`/api/salud: migración ${migracion}/${migracionEsperada} · push ${salud.body.push}`)
for (const acc of ['enviar', 'suscribir', 'cancelar']) {
  const r = await api(`push/${acc}`, { notificaciones: [{ id: 'x' }], endpoint: 'https://push.example.com/x' })
  if (r.status !== 401) fail(`/api/push/${acc} sin sesión respondió ${r.status}`)
}
step('/api/push/enviar, suscribir y cancelar rechazan sin sesión (401)')
const sw = await (await fetch(new URL('sw.js', BASE))).text()
for (const h of ["addEventListener('push'", "addEventListener('notificationclick'", "const CACHE = 'edugrid-v2'", "addEventListener('fetch'", "url.pathname.startsWith('/api/')"])
  if (!sw.includes(h)) fail(`El service worker servido no trae ${h}`)
step('El service worker servido trae los handlers push y notificationclick, y su caché sin cambios')

// ── 2. Escuela de prueba: un alumno, su mamá y su maestra (con cuenta), y una conversación
const reg = await api('cuenta/registro', { aceptaTerminos: true, escuela: { nombre: `Colegio Push ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${sufijo}@example.com` }, admin: ADMIN })
if (reg.status >= 300) fail(`No se pudo registrar la escuela: ${JSON.stringify(reg.body)}`)
const tok = reg.body.token
const db0 = (await api('datos', undefined, tok)).body
const grupo = db0.groups[0]
const materia = db0.subjects[0]
const mama = { id: 'gu-m28', firstName: 'Lucía', lastName: 'Push Prueba', relation: 'Madre', email: MAMA.correo, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-11-01' }
const iker = { id: 'st-m28', firstName: 'Iker', lastName: 'Push Prueba', birthDate: '2015-01-01', curp: '', groupId: grupo.id, guardianIds: [mama.id], enrollmentId: 'M28-1', status: 'activo', createdAt: '2026-11-01', qrCode: 'PUSH2828' }
const maestra = { id: 'tc-m28', firstName: 'Sofía', lastName: 'Push Prueba', email: MAESTRA.correo, phone: '', specialty: 'Primaria', active: true }
const hilo = { id: 'ct-m28', teacherId: maestra.id, guardianId: mama.id, studentId: iker.id, createdAt: '2026-11-01T08:00:00' }
let r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [mama] },
  { op: 'insert', tabla: 'students', filas: [iker] },
  { op: 'insert', tabla: 'teachers', filas: [maestra] },
  { op: 'insert', tabla: 'assignments', filas: [{ id: 'as-m28', groupId: grupo.id, subjectId: materia?.id ?? 'sb', teacherId: maestra.id }] },
] }, tok)
if (r.status !== 200) fail(`Datos de prueba: ${JSON.stringify(r.body)}`)
r = await api('cuenta/invitar', { personas: [
  { tipo: 'familia', referencia: mama.id, correo: MAMA.correo, nombre: 'Lucía Push Prueba' },
  { tipo: 'docente', referencia: maestra.id, correo: MAESTRA.correo, nombre: 'Sofía Push Prueba' },
] }, tok)
const tokens = {}
for (const [quien, inv, datos] of [['familia', r.body.resultados[0], MAMA], ['docente', r.body.resultados[1], MAESTRA]]) {
  if (!inv?.liga) fail(`Sin liga de invitación para ${quien}: ${JSON.stringify(r.body)}`)
  const a = await api('cuenta/aceptar', { token: decodeURIComponent(inv.liga.split('/invitacion/')[1]), contrasena: datos.contrasena, aceptaTerminos: true })
  if (a.status !== 200) fail(`No se aceptó la invitación de ${quien}: ${JSON.stringify(a.body)}`)
  tokens[quien] = a.body.token
}
r = await api('datos', { op: 'insert', tabla: 'chatThreads', filas: [hilo] }, tokens.docente)
if (r.status !== 200) fail(`Conversación: ${JSON.stringify(r.body)}`)
step('Escuela de prueba con alumno, mamá y maestra con cuenta, y su conversación')

// ── Navegador. El permiso y la suscripción del navegador se simulan (Chromium sin interfaz no tiene push).
const SIMULAR_PUSH = `(() => {
  const K = '__pushFalso', P = '__permisoFalso'
  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
  const sub = (endpoint) => ({ endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'B' + 'x'.repeat(86), auth: 'abcdefghijklmnopqrstuv' } }), unsubscribe: async () => { localStorage.removeItem(K); return true } })
  if (!('PushManager' in window)) return
  PushManager.prototype.getSubscription = async function () { const e = leer(K); return e ? sub(e) : null }
  PushManager.prototype.subscribe = async function (o) {
    window.__llaveBytes = o.applicationServerKey.byteLength
    const e = 'https://push.example.com/e2e/' + Math.random().toString(36).slice(2)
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
// channel «chromium» (el modo sin interfaz nuevo): el service worker sí puede mostrar notificaciones.
const browser = await chromium.launch({ channel: 'chromium', ...(process.env.QA_PROXY ? { proxy: { server: process.env.QA_PROXY } } : {}) })
const errors = []
const nuevaPagina = async ({ movil = false, init = SIMULAR_PUSH, userAgent } = {}) => {
  const ctx = await browser.newContext({
    ...(movil ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } }),
    deviceScaleFactor: 2,
    ...(userAgent ? { userAgent } : {}),
  })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const entrar = async (page, correo, contrasena, inicio) => {
  await page.goto(`${BASE}#/iniciar-sesion`)
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL(new RegExp(`#${inicio}$`))
}
const interruptor = (page) => page.getByRole('switch', { name: 'Recibir notificaciones en este dispositivo' })
const esperarSwitch = async (page, valor) => {
  for (let i = 0; i < 40; i++) {
    if ((await interruptor(page).getAttribute('aria-checked')) === String(valor) && (await interruptor(page).isEnabled())) return
    await page.waitForTimeout(200)
  }
  fail(`El interruptor no quedó en ${valor}`)
}

// ── 3. Familia en el celular: entrar NO pide permiso; «Notificaciones» en «Más»; activar pide permiso y suscribe
const fam = await nuevaPagina({ movil: true })
await entrar(fam, MAMA.correo, MAMA.contrasena, '/familia')
await fam.waitForTimeout(1500)
if (await fam.evaluate(() => localStorage.getItem('__permisoPedido'))) fail('Se pidió el permiso de notificaciones al entrar')
await fam.evaluate(() => navigator.serviceWorker.ready.then(() => true))
await fam.goto(`${BASE}#/mas`)
await fam.getByRole('link', { name: /Notificaciones Avisos en tu celular/ }).click()
await fam.waitForURL(/#\/ajustes\/notificaciones$/)
await fam.getByText('Te avisamos en el celular cuando haya entradas, salidas, avisos o mensajes.').waitFor()
await fam.getByText('En iPhone necesitas iOS 16.4 o más reciente').waitFor()
await esperarSwitch(fam, false)
if (await fam.evaluate(() => localStorage.getItem('__permisoPedido'))) fail('Se pidió el permiso al abrir la pantalla, sin activar')
await fam.screenshot({ path: `${SALIDA}/01-notificaciones-apagado-movil.png` })
await interruptor(fam).click()
await fam.getByText('Listo: este dispositivo recibirá las notificaciones de EDUGRID.').waitFor()
await esperarSwitch(fam, true)
if ((await fam.evaluate(() => localStorage.getItem('__permisoPedido'))) !== '1') fail('Al activar no se pidió el permiso del navegador (una vez)')
if ((await fam.evaluate(() => window.__llaveBytes)) !== 65) fail('La llave pública VAPID no llegó completa al navegador (65 bytes)')
const endpoint = await fam.evaluate(() => JSON.parse(localStorage.getItem('__pushFalso')))
r = await api('push/estado', { endpoint }, tokens.familia)
if (!r.body?.suscrito) fail(`La suscripción no quedó guardada: ${JSON.stringify(r.body)}`)
await fam.waitForTimeout(400)
await fam.screenshot({ path: `${SALIDA}/02-notificaciones-activo-movil.png` })
step('Familia: entrar no pide permiso; al activar el interruptor se pide y la suscripción queda guardada')

// Apaga y enciende; al recargar sigue encendido (lo confirma el servidor)
await interruptor(fam).click()
await fam.getByText('Este dispositivo ya no recibirá notificaciones. La campana de la app sigue igual.').waitFor()
await esperarSwitch(fam, false)
r = await api('push/estado', { endpoint }, tokens.familia)
if (r.body?.suscrito) fail('Al apagar, la suscripción siguió guardada')
await interruptor(fam).click()
await esperarSwitch(fam, true)
const endpoint2 = await fam.evaluate(() => JSON.parse(localStorage.getItem('__pushFalso')))
await fam.reload()
await esperarSwitch(fam, true)
r = await api('push/estado', { endpoint: endpoint2 }, tokens.familia)
if (!r.body?.suscrito) fail('Al volver a encender no se guardó la suscripción')
step('El interruptor apaga (cancela) y enciende (suscribe); al recargar sigue encendido')

// ── 4. Cada notificación en-app nace igual que hoy y su push llega con el mismo título, cuerpo y liga
const enApp = async () => (await api('datos', undefined, tokens.familia)).body.notifications.filter((n) => n.userKey === `familia:${mama.id}`)
const comparar = async (titulo, liga, nombre) => {
  const p = await esperarPush(endpoint2, titulo)
  const n = (await enApp()).find((x) => x.title === titulo)
  if (!n) fail(`No se creó la notificación en la app: ${titulo}`)
  if (p.payload.body !== n.body || p.payload.link !== n.link || p.payload.tag !== n.id) fail(`El push de «${titulo}» no es igual a la notificación de la app`)
  if (!n.link.startsWith(liga)) fail(`La liga de «${titulo}» es ${n.link}`)
  if (Object.keys(p.payload).sort().join() !== 'body,link,tag,title') fail(`El push lleva datos de más: ${Object.keys(p.payload)}`)
  step(`${nombre}: notificación en la app + push igual («${titulo}» → ${n.link})`)
  return n
}
const adm = await nuevaPagina()
await entrar(adm, ADMIN.correo, ADMIN.contrasena, '/admin')
// Entrada con QR (src/lib/presence.ts)
await adm.goto(`${BASE}#/admin/entradas`)
const apagarCamara = adm.getByRole('button', { name: 'Apagar cámara' })
if (await apagarCamara.isVisible().catch(() => false)) await apagarCamara.click()
await adm.getByLabel('O escribe el código de la credencial').fill(iker.qrCode)
await adm.getByRole('button', { name: 'Registrar' }).click()
await adm.getByText('Se avisó a su familia.').waitFor()
const nEntrada = await comparar('Iker entró a la escuela', `/familia/hijo/${iker.id}?vista=dia`, 'Entrada')
// Aviso (ConnectPage)
await adm.goto(`${BASE}#/avisos`)
await adm.getByRole('button', { name: 'Publicar aviso' }).first().click()
await adm.getByLabel('Título').fill('Junta de padres')
await adm.getByLabel('Mensaje').fill('El viernes a las 8:00 en el patio.')
await adm.getByRole('button', { name: 'Publicar', exact: true }).click()
const nAviso = await comparar('Aviso: Junta de padres', '/avisos?aviso=', 'Aviso')
// Novedad / estatus (StatusPage) y chat (ChatPage) desde la maestra
const doc = await nuevaPagina()
await entrar(doc, MAESTRA.correo, MAESTRA.contrasena, '/docente')
await doc.goto(`${BASE}#/docente/novedades`)
await doc.getByLabel('Alumno').selectOption(iker.id)
await doc.getByLabel('Mensaje para la familia').fill('Iker participó mucho en clase.')
await doc.getByRole('button', { name: /Enviar a la familia de Iker/ }).click()
await doc.getByText('la familia de Iker ya recibió la novedad').waitFor()
await comparar('Novedad de Iker', `/familia/hijo/${iker.id}?vista=dia`, 'Novedad')
await doc.goto(`${BASE}#/docente/chat?c=${hilo.id}`)
await doc.getByLabel('Mensaje').fill('Hola, Lucía. Mañana hay ensayo.')
await doc.getByRole('button', { name: 'Enviar' }).click()
const nChat = await comparar('Mensaje de Sofía Push Prueba', `/familia/chat?c=${hilo.id}`, 'Chat')
const total = pushes(endpoint2).length
if (total !== 4) fail(`Llegaron ${total} push; se esperaban 4 (uno por notificación)`)
step('Un push por notificación, sin duplicados')

// ── 5. Service worker: un push muestra la notificación; tocarla lleva a su liga con la app abierta
await fam.context().grantPermissions(['notifications'], { origin: new URL(BASE).origin })
const worker = fam.context().serviceWorkers()[0] ?? (await fam.context().waitForEvent('serviceworker'))
const mostrada = await worker.evaluate(async (n) => {
  self.dispatchEvent(new PushEvent('push', { data: JSON.stringify({ title: n.title, body: n.body, link: n.link, tag: n.id }) }))
  for (let i = 0; i < 40; i++) {
    const [x] = await self.registration.getNotifications({ tag: n.id })
    if (x) return { title: x.title, body: x.body, tag: x.tag, link: x.data?.link, icon: x.icon }
    await new Promise((r) => setTimeout(r, 100))
  }
  return null
}, nAviso)
if (!mostrada || mostrada.title !== nAviso.title || mostrada.body !== nAviso.body || mostrada.link !== nAviso.link || !mostrada.icon.endsWith('icons/icon-192.png')) fail(`El service worker no mostró bien la notificación: ${JSON.stringify(mostrada)}`)
step('Service worker: el evento push muestra título, cuerpo, ícono y la liga de la notificación')
await fam.goto(`${BASE}#/familia`)
await fam.waitForURL(/#\/familia$/)
await worker.evaluate(async (n) => {
  const [x] = await self.registration.getNotifications({ tag: n.id })
  self.dispatchEvent(new NotificationEvent('notificationclick', { notification: x }))
}, nAviso)
await fam.waitForURL(new RegExp(`#${nAviso.link.replace(/[?]/g, '\\?')}$`), { timeout: 5000 })
step(`Tocar la notificación con la app abierta la lleva a su liga (${nAviso.link})`)

// ── 6. Apagado: dejan de llegar push, pero la notificación en la app sigue llegando
await fam.goto(`${BASE}#/ajustes/notificaciones`)
await esperarSwitch(fam, true)
await interruptor(fam).click()
await esperarSwitch(fam, false)
await doc.getByLabel('Mensaje').fill('Recuerden la tarea.')
await doc.getByRole('button', { name: 'Enviar' }).click()
await doc.waitForTimeout(2500)
if ((await enApp()).filter((n) => n.kind === 'chat').length !== 2) fail('Con el push apagado, la notificación en la app no llegó')
if (pushes(endpoint2).length !== 4) fail('Con el push apagado siguió llegando push')
step('Con el interruptor apagado no llega push, pero la notificación en la app sí')

// ── 7. Cerrar sesión apaga el push de esa persona en ese dispositivo
await interruptor(fam).click()
await esperarSwitch(fam, true)
const endpoint3 = await fam.evaluate(() => JSON.parse(localStorage.getItem('__pushFalso')))
const tokFam = await fam.evaluate(() => JSON.parse(localStorage.getItem('edugrid.sesion')).token)
await fam.goto(`${BASE}#/perfil`)
await fam.getByRole('button', { name: /Cerrar sesión|Salir/ }).first().click()
await fam.waitForURL(/#\/(iniciar-sesion)?$/)
await fam.waitForTimeout(1500)
r = await api('push/estado', { endpoint: endpoint3 }, tokens.familia)
if (r.body?.suscrito) fail('Al cerrar sesión, el dispositivo siguió suscrito')
if (tokFam === tokens.familia) fail('Prueba mal armada: misma sesión')
step('Al cerrar sesión, el dispositivo deja de recibir los push de esa persona')

// ── 8. Navegador sin push, iPhone sin instalar y la demo: lo dicen claro y nada se rompe
const sinPush = await nuevaPagina({ movil: true, init: 'delete window.PushManager' })
await entrar(sinPush, MAMA.correo, MAMA.contrasena, '/familia')
await sinPush.goto(`${BASE}#/ajustes/notificaciones`)
await sinPush.getByText('Este navegador no admite notificaciones.').waitFor()
if (await interruptor(sinPush).isEnabled()) fail('Sin soporte, el interruptor se puede usar')
await sinPush.screenshot({ path: `${SALIDA}/03-navegador-sin-push-movil.png` })
step('Navegador sin push: «Este navegador no admite notificaciones» e interruptor desactivado')
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const ios = await nuevaPagina({ movil: true, init: 'delete window.PushManager', userAgent: IPHONE })
await entrar(ios, MAMA.correo, MAMA.contrasena, '/familia')
await ios.goto(`${BASE}#/ajustes/notificaciones`)
await ios.getByText(/solo llegan con EDUGRID instalada en la pantalla de inicio \(iOS 16\.4/).waitFor()
await ios.screenshot({ path: `${SALIDA}/04-iphone-sin-instalar.png` })
step('iPhone en Safari sin instalar: explica que hay que agregar EDUGRID a inicio (iOS 16.4+)')
const demo = await nuevaPagina({ movil: true })
await demo.goto(`${BASE}#/demo`)
await demo.getByRole('button', { name: 'Ingresar como familia.' }).click()
await demo.waitForURL(/#\/familia$/)
await demo.goto(`${BASE}#/ajustes/notificaciones`)
await demo.getByText('En la demo no se mandan notificaciones al celular.').waitFor()
if (await interruptor(demo).isEnabled()) fail('En la demo el interruptor se puede usar')
if (await demo.evaluate(() => localStorage.getItem('__permisoPedido'))) fail('La demo pidió el permiso de notificaciones')
step('Demo: la sección lo explica, el interruptor está desactivado y nunca se pide permiso')

// ── 9. Configuración de la dirección: la tarjeta «Notificaciones» y su pantalla
await adm.goto(`${BASE}#/admin/ajustes`)
await adm.getByRole('link', { name: /Notificaciones Avisos en tu celular/ }).click()
await adm.waitForURL(/#\/ajustes\/notificaciones$/)
await esperarSwitch(adm, false)
await adm.screenshot({ path: `${SALIDA}/05-configuracion-notificaciones-escritorio.png` })
await adm.getByText('Lo que te llega: Entradas, salidas, avisos, mensajes y novedades de la escuela. Es lo mismo').waitFor()
step('Notificaciones de la dirección: «Lo que te llega: Entradas, salidas, avisos, mensajes y novedades de la escuela.»')

// ── 10. Subtítulo de la campana según el perfil
const subtitulo = async (page, texto, quien) => {
  await page.goto(`${BASE}#/notificaciones`)
  await page.getByText(texto, { exact: true }).waitFor()
  const otro = texto.includes('hijos') ? 'Lo que pasa en tu escuela, al momento.' : 'Lo que pasa con tus hijas e hijos en la escuela, al momento.'
  if (await page.getByText(otro, { exact: true }).count()) fail(`${quien} ve el subtítulo de otro perfil`)
}
await subtitulo(adm, 'Lo que pasa en tu escuela, al momento.', 'La dirección')
await subtitulo(doc, 'Lo que pasa en tu escuela, al momento.', 'La docente')
await subtitulo(sinPush, 'Lo que pasa con tus hijas e hijos en la escuela, al momento.', 'La familia')
step('Campana: la familia ve «Lo que pasa con tus hijos…»; dirección y docente, «Lo que pasa en tu escuela, al momento.»')
step('Configuración de la dirección: tarjeta «Notificaciones» con su interruptor')

if (errors.length) fail(`Errores en la página: ${errors.join(' | ')}`)
if (nEntrada.pushAt === undefined && (await enApp()).find((n) => n.id === nEntrada.id)?.pushAt === undefined) fail('La notificación no quedó marcada como enviada por push')
if (!nChat) fail('Sin chat')
await browser.close()
console.log('\nMensaje 28: notificaciones push en verde.')
