// Auditoría de contraste de las páginas públicas con varias marcas de escuela (Mensaje 29, seguimiento).
// Para cada combinación de colores y cada tema (claro/oscuro) mide, en el navegador, el contraste real
// de cada texto, enlace e ícono visible contra su fondo efectivo. Falla si alguno no llega a WCAG AA
// (4.5:1 texto normal; 3:1 texto grande e íconos). También revisa pantallas internas (Admin, Familia, Pagos).
// Uso: con la app servida en QA_URL (por defecto vite preview), node scripts/e2e-contraste-publico.mjs
// Con QA_SERVIDOR (servidor propio: npm run build:servidor && npm run servidor) también revisa el inicio de
// sesión con la marca de la escuela (?escuela=<subdominio>), registrando una escuela de prueba por marca.
// Las páginas públicas deben quedar en verde; las internas solo informan (avisos previos no bloquean),
// salvo con QA_INTERNAS_ESTRICTO=si.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { medir } from './contraste-medir.mjs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.QA_URL ?? 'http://localhost:4173/edugrid/'
const SERVIDOR = process.env.QA_SERVIDOR ?? ''
const OUT = process.env.QA_OUT ?? 'qa-output/contraste'
mkdirSync(OUT, { recursive: true })

/** Combinaciones de marca (datos de prueba): original, primario oscuro + acento brillante, primario claro + acento oscuro… */
const MARCAS = [
  { id: 'original', primary: '#1769d2', accent: '#35c5d9' },
  { id: 'violeta-naranja', primary: '#6d28d9', accent: '#ea580c' },
  { id: 'claro-oscuro', primary: '#a5d8ff', accent: '#1e3a8a' },
  { id: 'amarillo-cafe', primary: '#fde68a', accent: '#7c2d12' },
  { id: 'vino-ambar', primary: '#8c1d40', accent: '#f0a500' },
  { id: 'negro-amarillo', primary: '#111111', accent: '#facc15' },
  { id: 'verde-rojo', primary: '#15803d', accent: '#dc2626' },
]
const PUBLICAS = ['/', '/iniciar-sesion', '/demo', '/registro-escuela', '/privacidad', '/terminos', '/aviso-privacidad', '/acuerdo-tratamiento-datos', '/licencia-uso', '/accesibilidad', '/precios', '/preguntas-frecuentes', '/modulo/academico', '/modulo/alumnos', '/modulo/asistencia', '/modulo/administracion', '/modulo/academico/calificaciones', '/modulo/alumnos/credencial-qr', '/modulo/asistencia/alertas', '/modulo/administracion/procesos']
const INTERNAS = [
  ['admin', '/admin'],
  ['familia', '/familia'],
  ['familia', '/familia/pagos'],
]
const S = {
  admin: { role: 'admin', personId: 'adm1', name: 'Mtra. Patricia Ruiz' },
  familia: { role: 'familia', personId: 'tu0', name: 'Laura Ortega Salinas' },
}

const fallos = []
const browser = await chromium.launch()

for (const tema of ['claro', 'oscuro']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
  await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
  const page = await ctx.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  // La base de demostración se crea al entrar la primera vez con una sesión.
  await page.goto(`${BASE}#/demo`)
  await page.evaluate((s) => localStorage.setItem('edugrid.demo.sesion', s), JSON.stringify(S.admin))
  await page.goto(`${BASE}?v=0#/admin/configuracion`)
  // Elegir una escuela de ejemplo escribe la base; luego cada marca se pone a mano (sin logo).
  await page.getByRole('button', { name: /Colegio Arboleda/ }).click()
  await page.waitForFunction(() => !!localStorage.getItem('edugrid.demo.db.v1'))
  let v = 0
  for (const marca of MARCAS) {
    // La marca se guarda en la base de demostración del navegador, como lo hace la dirección en Configuración → Marca.
    await page.evaluate((m) => {
      const db = JSON.parse(localStorage.getItem('edugrid.demo.db.v1'))
      db.meta.branding = { logo: null, primary: m.primary, accent: m.accent }
      localStorage.setItem('edugrid.demo.db.v1', JSON.stringify(db))
      localStorage.removeItem('edugrid.demo.sesion')
    }, marca)
    const rutas = [...PUBLICAS.map((r) => [null, r]), ...INTERNAS]
    for (const [quien, ruta] of rutas) {
      await page.evaluate((s) => (s ? localStorage.setItem('edugrid.demo.sesion', s) : localStorage.removeItem('edugrid.demo.sesion')), quien ? JSON.stringify(S[quien]) : null)
      for (const ancho of [1280, 390]) {
        await page.setViewportSize({ width: ancho, height: 900 })
        await page.goto(`${BASE}?v=${++v}#${ruta}`)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(150)
        const malos = await medir(page)
        for (const m of malos) fallos.push({ marca: marca.id, tema, ruta, ancho, ...m })
        if (marca.id === 'violeta-naranja' && (ruta === '/' || ruta === '/demo')) await page.screenshot({ path: `${OUT}/${marca.id}-${tema}-${ruta === '/' ? 'login' : 'demo'}-${ancho}.png` })
      }
    }
    console.log(`✓ ${tema} · ${marca.id}: ${rutas.length} pantallas × 2 anchos medidas`)
  }
  if (errores.length) fallos.push({ tema, errores })
  await ctx.close()
}
await browser.close()

// Inicio de sesión con la marca de la escuela (necesita el servidor: la dirección se resuelve con la API).
if (SERVIDOR) {
  const sufijo = Date.now().toString(36)
  const api = async (ruta, cuerpo, token) => {
    const headers = { 'content-type': 'application/json' }
    if (token) headers.authorization = `Bearer ${token}`
    const r = await fetch(new URL(`api/${ruta}`, SERVIDOR), { method: 'POST', headers, body: JSON.stringify(cuerpo) })
    return { status: r.status, body: await r.json().catch(() => ({})) }
  }
  const b2 = await chromium.launch()
  for (const marca of MARCAS) {
    const reg = await api('cuenta/registro', {
      aceptaTerminos: true,
      escuela: { nombre: `Colegio Contraste ${marca.id} ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: `contacto.${marca.id}.${sufijo}@example.com` },
      admin: { nombre: 'Dirección Contraste (prueba)', correo: `dir.${marca.id}.${sufijo}@example.com`, contrasena: 'Contraste-2026-ok' },
    })
    if (reg.status >= 300) throw new Error(`No se pudo registrar la escuela de prueba: ${JSON.stringify(reg.body)}`)
    const r = await api('datos', { op: 'meta', cambios: { branding: { logo: null, primary: marca.primary, accent: marca.accent } } }, reg.body.token)
    if (r.status !== 200) throw new Error('No se guardó la marca de prueba')
    const sub = reg.body.escuela.subdominio
    for (const tema of ['claro', 'oscuro']) {
      const ctx = await b2.newContext({ colorScheme: tema === 'oscuro' ? 'dark' : 'light' })
      await ctx.addInitScript((t) => localStorage.setItem('edugrid.tema', t === 'oscuro' ? 'dark' : 'light'), tema)
      const page = await ctx.newPage()
      for (const ancho of [1280, 390]) {
        await page.setViewportSize({ width: ancho, height: 900 })
        await page.goto(`${SERVIDOR}?escuela=${sub}#/`)
        await page.locator('[data-titulo-acceso]').waitFor()
        if (marca.id !== 'original') await page.locator('style[data-marca-acceso]').waitFor({ state: 'attached' })
        await page.waitForTimeout(150)
        for (const m of await medir(page)) fallos.push({ marca: marca.id, tema, ruta: '/ (escuela)', ancho, ...m })
        if (marca.id === 'violeta-naranja') await page.screenshot({ path: `${OUT}/${marca.id}-${tema}-login-escuela-${ancho}.png` })
      }
      await ctx.close()
    }
    console.log(`✓ login con marca de la escuela · ${marca.id}: claro y oscuro, 2 anchos`)
  }
  await b2.close()
}
writeFileSync(`${OUT}/fallos.json`, JSON.stringify(fallos, null, 1))

const RUTAS_INTERNAS = new Set(INTERNAS.map(([, r]) => r))
const estricto = process.env.QA_INTERNAS_ESTRICTO === 'si'
const imprimir = (lista) => {
  const resumen = new Map()
  for (const f of lista) {
    const k = JSON.stringify([f.ruta, f.texto, f.tipo, f.min, f.fg, f.bg])
    const r = resumen.get(k) ?? { ...f, casos: [] }
    r.casos.push(`${f.marca}/${f.tema}/${f.ancho}:${f.contraste}`)
    resumen.set(k, r)
  }
  for (const r of resumen.values()) console.log(`  ✗ ${r.ruta} «${r.texto}» (${r.tipo}, mín ${r.min}) fg ${r.fg} bg ${r.bg} → ${r.casos.slice(0, 4).join(' ')}${r.casos.length > 4 ? ` …+${r.casos.length - 4}` : ''}`)
}
const publicas = fallos.filter((f) => !RUTAS_INTERNAS.has(f.ruta))
const internas = fallos.filter((f) => RUTAS_INTERNAS.has(f.ruta))
if (internas.length) {
  console.log(`\nAvisos en pantallas internas (${internas.length} mediciones; ${estricto ? 'bloquean' : 'no bloquean'}):`)
  imprimir(internas)
}
if (publicas.length) {
  console.log(`\nPáginas públicas sin contraste suficiente (${publicas.length} mediciones):`)
  imprimir(publicas)
}
if (publicas.length || (estricto && internas.length)) process.exit(1)
console.log(`\n✓ Páginas públicas${SERVIDOR ? ' (incluido el login con la marca de la escuela)' : ''}: todo texto, enlace e ícono con contraste AA (y 7:1 en el acento de los héroes) con ${MARCAS.length} marcas, en claro y oscuro`)
