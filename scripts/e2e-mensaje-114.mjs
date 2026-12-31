// Mensaje 114 — el pago de demostración solo existe en la demo pública. Con la app compilada y el servidor, a 360, 390,
// 768, 1024 y 1280 px, claro y oscuro, comprueba que:
//   (a) en una escuela real sin Conekta, la familia solo ve depósito (con los datos que capturó la escuela) y pago en la escuela,
//       sin tarjeta, SPEI, OXXO ni textos de demostración, y «Mis tarjetas» no está en el menú ni se abre por su dirección;
//   (b) sin datos bancarios solo queda el pago en la escuela; un pago mandado directo a la API se rechaza;
//   (c) la dirección ve qué falta en Cobro y sigue registrando pagos;
//   (d) la demo pública paga igual que siempre, con su referencia DEMO.
// Uso: npm run build:servidor && PORT=3098 EDUGRID_SIMULAR_PRUEBA=si npm run servidor, y npm run prueba:pago-demo (QA_URL, QA_CANAL=chrome)
// Personas y cuentas inventadas. FOTOS=1 guarda las capturas en qa-output/m114.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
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
const SALIDA = process.env.QA_SALIDA ?? 'qa-output/m114'
const FOTOS = !!process.env.FOTOS
if (FOTOS) mkdirSync(SALIDA, { recursive: true })
const ok = (m) => console.log(`✓ ${m}`)
const exigir = (c, m) => {
  if (!c) throw new Error(m)
}
const api = async (ruta, cuerpo, token) => {
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const r = await fetch(new URL(`api/${ruta}`, BASE), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}

// ── Escuela real, sin Conekta y todavía sin datos bancarios
const sufijo = Date.now().toString(36)
const CLAVE = 'Pagos-2026-ok'
const correo = (q) => `${q}.m114.${sufijo}@example.com`
const alta = await api('cuenta/registro', { aceptaTerminos: true, producto: 'ambos', escuela: { nombre: `Colegio Pagos ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: correo('c') }, admin: { nombre: 'Dirección (prueba)', correo: correo('dir'), contrasena: CLAVE } })
exigir(alta.status === 201, JSON.stringify(alta.body))
const dir = alta.body
const vence = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10)
const r = await api('datos', { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [{ id: 'gu-1', firstName: 'Lucía', lastName: 'Prueba', relation: 'Madre', email: correo('lucia'), phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: '2026-12-01T12:00:00Z' }] },
  { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: 'Leo', lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: 'gr-primaria-1A', guardianIds: ['gu-1'], enrollmentId: 'M-0114', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${sufijo}` }] },
  { op: 'insert', tabla: 'charges', filas: [{ id: 'ch-1', studentId: 'al-1', conceptId: 'k', description: 'Colegiatura enero', amount: 1500, dueDate: vence, createdAt: '2026-12-01' }] },
] }, dir.token)
exigir(r.status === 200, JSON.stringify(r.body))
const inv = await api('cuenta/invitar', { personas: [{ tipo: 'familia', referencia: 'gu-1', correo: correo('lucia'), nombre: 'Lucía Prueba' }] }, dir.token)
const ac = await api('cuenta/aceptar', { token: decodeURIComponent(inv.body.resultados[0].liga.split('/invitacion/')[1]), contrasena: CLAVE, aceptaTerminos: true })
exigir(ac.status === 200, JSON.stringify(ac.body))
const lucia = ac.body

const browser = await chromium.launch(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {})
const errores = []
async function abrir(ruta, { sesion, ancho, tema = 'claro' }) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 1024 ? 844 : 900 }, deviceScaleFactor: FOTOS ? 2 : 1, locale: 'es-MX', reducedMotion: 'reduce', serviceWorkers: 'block' })
  await ctx.addInitScript(([s, t]) => {
    localStorage.setItem('edugrid.idioma', 'es')
    localStorage.setItem('edugrid.tema', t)
    localStorage.setItem('edugrid.instalarApp', JSON.stringify({ cerradaHasta: '2099-01-01T00:00:00.000Z' }))
    if (s && !localStorage.getItem('edugrid.sesion')) localStorage.setItem('edugrid.sesion', JSON.stringify(s))
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important }' })))
  }, [sesion ?? null, tema])
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => errores.push(`${ruta}: ${e.message}`))
  await page.goto(`${BASE}#${ruta}`)
  return page
}
const foto = (page, n) => (FOTOS ? page.screenshot({ path: `${SALIDA}/${n}.png` }) : undefined)
const cuidar = async (page, et) => {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  exigir(sobra <= 0, `${et}: se desborda ${sobra} px a lo ancho`)
  const malos = await medir(page)
  exigir(malos.length === 0, `${et}: contraste ${malos.slice(0, 3).map((x) => `${x.contraste}:1 «${x.texto}»`).join('; ')}`)
}
const pestanas = (dlg) => dlg.getByRole('tab').allInnerTexts()
const DE_DEMO = /demostraci|modo demo|simular|\(DEMO\)|OXXO|SPEI|tarjeta/i

const TAMANOS = [360, 390, 768, 1024, 1280].flatMap((ancho) => ['claro', 'oscuro'].map((tema) => ({ ancho, tema })))

// (b) Sin datos bancarios
{
  const p = await abrir('/familia/pagos', { sesion: lucia, ancho: 390 })
  await p.getByRole('button', { name: 'Pagar Colegiatura enero de Leo' }).click()
  const dlg = p.getByRole('dialog')
  await dlg.locator('[data-pago-efectivo]').waitFor()
  exigir((await pestanas(dlg)).length === 0 && !DE_DEMO.test(await dlg.innerText()), 'sin banco se ofrece algo más que el pago en la escuela')
  await foto(p, 'real-sin-banco-390-claro')
  await p.context().close()
  const pago = { id: 'pg-directo', chargeId: 'ch-1', studentId: 'al-1', amount: 1500, method: 'tarjeta', paidAt: vence, reference: 'DEMO-TAR-0001', registeredBy: 'gu-1', invoiceId: null, channel: 'en-linea' }
  exigir((await api('datos', { op: 'insert', tabla: 'payments', filas: [pago] }, lucia.token)).status === 403, 'la API aceptó un pago de la familia')
  exigir((await api('cuenta/conekta-orden', { cargoId: 'ch-1', metodo: 'oxxo' }, lucia.token)).status === 409, 'la API creó una orden sin Conekta')
  exigir((await api('datos', undefined, dir.token)).body.payments.length === 0, 'quedó un pago registrado')
  ok('(b) sin datos bancarios, solo pago en la escuela; por la API, el pago se rechaza y el cargo sigue pendiente')
}
const banco = { banco: 'Banco de prueba', clabe: '002180000123456789', beneficiario: 'Colegio Pagos', referencia: 'Nombre y grupo' }
exigir((await api('datos', { op: 'meta', cambios: { bank: banco } }, dir.token)).status === 200, 'no se guardó el banco')

// (a) Escuela real
for (const t of TAMANOS) {
  const et = `escuela real ${t.ancho} ${t.tema}`
  const p = await abrir('/familia/pagos', { sesion: lucia, ...t })
  const boton = p.getByRole('button', { name: 'Pagar Colegiatura enero de Leo' })
  await boton.waitFor()
  const pantalla = await p.locator('body').innerText()
  exigir(pantalla.includes('Paga con depósito o en la escuela.'), `${et}: no dice cómo pagar`)
  exigir(!DE_DEMO.test(pantalla), `${et}: Pagos menciona «${DE_DEMO.exec(pantalla)?.[0]}»`)
  exigir((await p.locator('a[href="#/familia/tarjetas"]').count()) === 0, `${et}: hay un enlace a Mis tarjetas`)
  await cuidar(p, `${et} Pagos`)
  await boton.click()
  const dlg = p.getByRole('dialog')
  await dlg.locator('[data-pago-deposito]').waitFor()
  exigir(JSON.stringify(await pestanas(dlg)) === JSON.stringify(['Depósito', 'En la escuela']), `${et}: formas de pago ${await pestanas(dlg)}`)
  const texto = await dlg.innerText()
  for (const dato of ['Banco de prueba', 'Colegio Pagos', 'Nombre y grupo', 'M-0114']) exigir(texto.includes(dato), `${et}: falta «${dato}»`)
  exigir(texto.replace(/\s/g, '').includes(banco.clabe), `${et}: falta la CLABE`)
  exigir(!DE_DEMO.test(texto), `${et}: el diálogo menciona «${DE_DEMO.exec(texto)?.[0]}»`)
  await cuidar(p, `${et} depósito`)
  await foto(p, `real-deposito-${t.ancho}-${t.tema}`)
  await dlg.getByRole('tab', { name: 'En la escuela' }).click()
  await dlg.locator('[data-pago-efectivo]').waitFor()
  await p.keyboard.press('Escape')
  await p.evaluate(() => (location.hash = '/familia/tarjetas'))
  await p.waitForFunction(() => location.hash === '#/familia/pagos')
  await p.evaluate(() => (location.hash = '/mas'))
  await p.locator('#contenido a[href="#/ajustes/notificaciones"]').first().waitFor()
  exigir((await p.locator('a[href="#/familia/tarjetas"]').count()) === 0, `${et}: «Más» lleva a Mis tarjetas`)
  await p.context().close()
}
ok(`(a) escuela real: depósito con los datos de la escuela y pago en la escuela, sin pago de demostración (${TAMANOS.length} tamaños y temas)`)

// (c) Dirección
for (const t of [{ ancho: 390, tema: 'claro' }, { ancho: 1280, tema: 'oscuro' }]) {
  const p = await abrir('/admin/cobro', { sesion: dir, ...t })
  await p.locator('[data-sin-conekta]').waitFor()
  await p.locator('[data-conekta-form]').waitFor()
  exigir((await p.locator('[data-falta-conekta]').count()) === 3 && (await p.locator('[data-modo-demo]').count()) === 0, 'Cobro no dice que falta Conekta')
  await cuidar(p, `Cobro ${t.ancho} ${t.tema}`)
  await foto(p, `real-cobro-${t.ancho}-${t.tema}`)
  await p.context().close()
}
const manual = { id: 'pg-caja', chargeId: 'ch-1', studentId: 'al-1', amount: 500, method: 'efectivo', paidAt: vence, reference: 'CAJA-1', registeredBy: dir.perfil.referencia, invoiceId: null, channel: 'ventanilla' }
exigir((await api('datos', { op: 'insert', tabla: 'payments', filas: [manual] }, dir.token)).status === 200, 'la dirección no pudo registrar un pago')
{
  const p = await abrir('/familia/pagos', { sesion: lucia, ancho: 390 })
  exigir((await p.locator('[data-por-pagar-de="al-1"]').innerText()) === '$1,000.00', 'el saldo no bajó con el pago manual')
  await p.context().close()
}
ok('(c) Cobro dice qué falta conectar; el pago que registra la dirección baja «Por pagar»')

// (d) Demo pública
for (const t of TAMANOS) {
  const et = `demo ${t.ancho} ${t.tema}`
  const p = await abrir('/demo', t)
  await p.getByRole('button', { name: 'Ingresar como familia.' }).click()
  await p.locator('#contenido [data-tarjeta-principal]').waitFor()
  await p.evaluate(() => (location.hash = '/familia/pagos'))
  await p.locator('[data-cargo] button').first().click()
  const dlg = p.getByRole('dialog')
  await dlg.getByRole('tab', { name: 'OXXO' }).click()
  await dlg.getByText('Pago de demostración (Conekta en modo demo)', { exact: false }).waitFor()
  await dlg.getByRole('button', { name: 'Generar referencia OXXO' }).click()
  const simular = dlg.getByRole('button', { name: 'Simular pago en OXXO (DEMO)' })
  await simular.waitFor()
  await cuidar(p, `${et} OXXO`)
  await foto(p, `demo-oxxo-${t.ancho}-${t.tema}`)
  await simular.click()
  const hecho = await p.locator('[data-pago-hecho]').innerText()
  exigir(/DEMO-OXXO-\d{8}-/.test(hecho), `${et}: el pago no quedó marcado DEMO: ${hecho}`)
  await p.evaluate(() => (location.hash = '/familia/tarjetas'))
  await p.getByRole('heading', { name: 'Mis tarjetas' }).first().waitFor()
  await p.context().close()
}
ok(`(d) la demo pública conserva el pago de demostración con su marca DEMO y «Mis tarjetas» (${TAMANOS.length} tamaños y temas)`)

exigir(errores.length === 0, `errores en la página: ${errores.join(' | ')}`)
await browser.close()
