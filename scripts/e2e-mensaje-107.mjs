// Mensaje 107 — seguridad en el navegador y en el servidor, con la app compilada y cuentas de prueba:
//   (a) todas las respuestas traen las cabeceras; no se sirven archivos internos ni mapas de código;
//   (b) la sesión sigue al recargar y en otra pestaña, y su llave nunca queda al alcance del código de la página;
//   (c) una sesión guardada con la versión anterior sigue abierta y pasa sola a la cookie;
//   (d) un nombre con código se ve como texto y no corre;
//   (e) salir cierra la sesión en el servidor, también si no había internet en ese momento;
//   (f) los intentos de acceso se cortan aunque se invente la IP, y un cuerpo enorme se rechaza.
// Uso: npm run build:servidor && PORT=3099 EDUGRID_SIMULAR_PRUEBA=si npm run servidor, y npm run prueba:seguridad-navegador (QA_URL, QA_CANAL=chrome)
import { createRequire } from 'node:module'
import { readdirSync } from 'node:fs'
const require = createRequire(import.meta.url)
const cargar = (n) => {
  try {
    return require(n)
  } catch {
    return null
  }
}
const { chromium } = cargar('playwright') ?? cargar('playwright-core')
const URL_APP = process.env.QA_URL ?? 'http://localhost:3099/'
const ok = (m) => console.log(`✓ ${m}`)
const exigir = (c, m) => {
  if (!c) throw new Error(m)
}
const ir = (ruta) => new URL(ruta, URL_APP).href
const api = async (ruta, cuerpo, token, extra = {}) => {
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra }
  const r = await fetch(ir(`api/${ruta}`), cuerpo ? { method: 'POST', headers, body: JSON.stringify(cuerpo) } : { headers })
  return { status: r.status, body: JSON.parse((await r.text()) || '{}') }
}

// (a)
const CABECERAS = ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'strict-transport-security', 'x-frame-options']
for (const ruta of ['', 'api/salud', 'api/datos', 'api/cuenta/sesion', 'tema.js', 'sw.js', 'manifest.webmanifest', '.env', 'api/no-existe']) {
  const r = await fetch(ir(ruta))
  for (const c of CABECERAS) exigir(r.headers.get(c), `${ruta || '/'} sin ${c}`)
}
for (const ruta of ['.env', '.git/config', '%2e%2e/package.json', '..%2fpackage.json', 'package.json', 'vercel.json', 'api/_lib/http.ts', 'src/data/seed.json']) {
  const t = await (await fetch(ir(ruta))).text()
  exigir(!/"scripts"|buildCommand|manejarDatos|DATABASE_URL|repositoryformatversion|"guardians"/.test(t), `${ruta} se sirve`)
}
exigir(!readdirSync('dist', { recursive: true }).some((a) => /\.map$|\.env|\.tsx?$|\.sql$|\.bak$|\.zip$/.test(String(a))), 'dist trae mapas de código o archivos internos')
ok('(a) cabeceras en todas las respuestas; ni archivos internos ni mapas de código')

const sufijo = Date.now().toString(36)
const CLAVE = 'Segura-2026-ok'
const correo = `dir.m107.${sufijo}@example.com`
const ATAQUE = '<img src=x onerror="window.__xss=1">Regina'
const alta = await api('cuenta/registro', { aceptaTerminos: true, producto: 'ambos', escuela: { nombre: `Colegio Seguro ${sufijo} (prueba)`, niveles: ['primaria'], correoContacto: correo }, admin: { nombre: 'Dirección (prueba)', correo, contrasena: CLAVE } })
exigir(alta.status === 201, JSON.stringify(alta.body))
const g = await api('datos', { op: 'insert', tabla: 'students', filas: [{ id: 'al-1', firstName: ATAQUE, lastName: '<script>window.__xss=1</script>', birthDate: '2019-05-01', curp: '', groupId: 'gr-primaria-1A', guardianIds: [], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${sufijo}` }] }, alta.body.token)
exigir(g.status === 200, JSON.stringify(g.body))

const navegador = await chromium.launch({ ...(process.env.QA_CANAL ? { channel: process.env.QA_CANAL } : {}) })
try {
  const problemas = []
  const vigilar = (p) => {
    p.on('console', (m) => /Content Security Policy|Permissions-Policy/i.test(m.text()) && problemas.push(m.text()))
    p.on('pageerror', (e) => problemas.push(e.message))
  }
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })
  const p = await ctx.newPage()
  p.setDefaultTimeout(12_000)
  vigilar(p)
  // (b)
  await p.goto(ir('#/iniciar-sesion'))
  await p.getByLabel('Correo electrónico').fill(correo)
  await p.locator('input[type=password]').fill(CLAVE)
  await p.getByRole('button', { name: 'Entrar', exact: true }).click()
  await p.waitForURL(/#\/admin/)
  const sesiones = async () => (await ctx.cookies(URL_APP)).filter((c) => c.name.startsWith('__Host-edugrid-'))
  const [c] = await sesiones()
  exigir(c?.httpOnly && c.secure && c.sameSite === 'Strict' && c.path === '/', 'la cookie no está protegida')
  const alAlcance = () => p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))
  exigir(!(await alAlcance()).includes(c.value), 'la llave quedó al alcance de la página')
  const adentro = async (pag) => {
    await pag.goto(ir('#/admin/alumnos'))
    await pag.reload()
    await pag.locator(':text("Regina"):visible').first().waitFor()
  }
  await adentro(p)
  const p2 = await ctx.newPage()
  vigilar(p2)
  await adentro(p2)
  ok('(b) entra, recarga y abre otra pestaña con la sesión; la llave solo vive en la cookie HttpOnly')
  // (d)
  exigir((await p.getByText('<img src=x', { exact: false }).count()) > 0, 'el nombre con código no se ve como texto')
  for (const ruta of ['#/admin', '#/alumnos/al-1', '#/admin/familias', '#/admin/grupos']) {
    await p.goto(ir(ruta))
    await p.waitForLoadState('networkidle')
  }
  exigir((await p.evaluate(() => window.__xss)) === undefined && (await p2.evaluate(() => window.__xss)) === undefined, 'corrió código de un nombre')
  ok('(d) un nombre con código se ve como texto y no corre')
  // (e)
  const llave = c.value
  await p2.close()
  await p.goto(ir('#/admin'))
  const cerrar = p.waitForResponse((r) => r.url().endsWith('/cuenta/cerrar'))
  await p.locator('[data-salir-encabezado]').click()
  exigir((await cerrar).ok(), 'no cerró')
  exigir((await sesiones()).length === 0, 'la cookie sigue después de salir')
  exigir((await api('cuenta/sesion', undefined, llave)).status === 401, 'la sesión sigue viva en el servidor')
  // (c) la versión anterior guardaba la llave en localStorage
  const antes = (await api('cuenta/iniciar', { correo, contrasena: CLAVE })).body.sesion
  await p.evaluate((s) => localStorage.setItem('edugrid.sesion', JSON.stringify(s)), antes)
  await adentro(p)
  exigir((await sesiones())[0]?.value === antes.token && !(await alAlcance()).includes(antes.token), 'la sesión anterior no pasó a la cookie')
  ok('(c) una sesión de la versión anterior sigue abierta y su llave pasa sola a la cookie')
  await p.route('**/api/**', (r) => r.abort())
  await p.locator('[data-salir-encabezado]').click()
  await p.waitForFunction(() => !localStorage.getItem('edugrid.sesion'))
  await p.unroute('**/api/**')
  const alFin = p.waitForResponse((r) => r.url().endsWith('/cuenta/cerrar'))
  await p.reload()
  await alFin
  exigir((await api('cuenta/sesion', undefined, antes.token)).status === 401 && (await sesiones()).length === 0, 'salir sin internet dejó la sesión abierta')
  ok('(e) salir cierra la sesión en el servidor y borra la cookie; sin internet, se cierra en la siguiente apertura')
  // La demo pública sigue igual, sin cookies de sesión.
  await p.goto(ir('#/demo'))
  await p.waitForLoadState('networkidle')
  exigir((await sesiones()).length === 0, 'la demo no usa sesión')
  exigir(problemas.length === 0, `avisos del navegador: ${problemas.join(' | ')}`)
} finally {
  await navegador.close()
}

// (f) al final: deja cortado el acceso de este correo en este servidor de prueba.
const estados = []
for (let i = 0; i < 12; i++) estados.push((await api('cuenta/iniciar', { correo, contrasena: 'Mala-Contra-1' }, undefined, { 'x-forwarded-for': `203.0.113.${i}` })).status)
exigir(estados[0] === 401 && estados.at(-1) === 429, `inventar la IP se salta el tope: ${estados}`)
const enorme = await fetch(ir('api/datos'), { method: 'POST', body: 'x'.repeat(7 * 1024 * 1024) }).then((r) => r.status, () => 413)
exigir(enorme === 413, `cuerpo enorme: ${enorme}`)
ok('(f) los intentos se cortan aunque se invente la IP; un cuerpo enorme se rechaza')
