/**
 * Mensaje 107 — auditoría de seguridad, con Postgres en memoria (PGlite) y la API real:
 *   (a) cabeceras de vercel.json completas y sin aflojar lo que usa la app (cámara, micrófono, reCAPTCHA, visor de PDF);
 *   (b) límite general y reforzado, con respuesta clara, sin bloquear a una escuela completa detrás de una misma IP;
 *   (c) la llave de la sesión sale en una cookie protegida; otra página no la puede usar; vence y se cierra;
 *   (d) lo que se guarda se valida y el texto con código sale escapado (pantalla y correo);
 *   (e) una escuela no ve ni cambia nada de otra, por ninguna acción de la API ni tabla, con ningún perfil;
 *   (f) en producción los errores no muestran trazas, variables ni datos de la base;
 *   (g) el código no trae llaves ni formas de escribir HTML sin escapar.
 * Corre con: npm run prueba:seguridad. Los límites por perfil DENTRO de una escuela se prueban aparte.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, manejarPush, manejarSalud, manejarVisitas, MENSAJE_SIN_SERVICIO, type Entorno } from '../api/_lib/http'
import { ipDe, olvidarUsos, TOPES, TOPES_GENERALES } from '../api/_lib/limites'
import { mensajeConLiga } from '../api/_lib/correo'
import { huella } from '../api/_lib/cuentas'
import { FaltaConfiguracion } from '../api/_lib/db'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { Database } from '../src/data/types'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let ahora = new Date('2026-12-30T16:00:00Z')
const variables: Record<string, string | undefined> = { EDUGRID_SIMULAR_PRUEBA: 'si', EDUGRID_CLAVE_CIFRADO: 'clave-de-prueba-de-32-caracteres-o-mas' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => ahora }
const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-') ? undefined : log(...a))
console.warn = () => undefined
console.error = () => undefined
let pasos = 0
const ok = (m: string) => log(`  ✓ ${++pasos}. ${m}`)

interface Pedido { cuerpo?: unknown; token?: string; ip?: string; query?: string; headers?: Record<string, string>; entorno?: Entorno }
const pedir = async (ruta: string, p: Pedido = {}) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(p.token ? { authorization: `Bearer ${p.token}` } : {}), ...(p.ip ? { 'x-forwarded-for': p.ip } : {}), ...p.headers }
  const manejar = ruta.startsWith('cuenta/') ? manejarCuenta : ruta.startsWith('push/') ? manejarPush : ruta === 'datos' ? manejarDatos : ruta === 'visitas' ? manejarVisitas : manejarSalud
  const r = await manejar(new Request(`https://edugrid.test/api/${ruta}${p.query ?? ''}`, p.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(p.cuerpo) }), p.entorno ?? entorno)
  const texto = await r.text()
  return { status: r.status, headers: r.headers, texto, body: JSON.parse(texto || '{}') as Record<string, unknown> & { error?: string; esperaS?: number } }
}
const CLAVE = 'Campus-2026-ok'
const registro = (letra: string, marca = letra) => ({ producto: 'ambos', escuela: { nombre: `Colegio ${marca} (prueba)`, niveles: ['primaria'], correoContacto: `c@${letra}.example.com` }, admin: { nombre: `Dirección ${marca}`, correo: `dir@${letra}.example.com`, contrasena: CLAVE }, aceptaTerminos: true })

log('Mensaje 107: auditoría de seguridad')

// ───────────── (a) Cabeceras ─────────────
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }
const cab = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key.toLowerCase(), h.value]))
const csp = Object.fromEntries(cab['content-security-policy']!.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k!, v]))
assert.equal(cab['x-content-type-options'], 'nosniff')
assert.equal(cab['x-frame-options'], 'SAMEORIGIN')
assert.equal(cab['referrer-policy'], 'strict-origin-when-cross-origin')
assert.ok(Number(/max-age=(\d+)/.exec(cab['strict-transport-security']!)?.[1]) >= 31_536_000)
for (const d of ['camera=(self)', 'microphone=(self)', 'geolocation=()', 'payment=()']) assert.ok(cab['permissions-policy']!.includes(d), d)
assert.deepEqual([csp['object-src'], csp['base-uri'], csp['frame-ancestors'], csp['form-action'], csp['default-src']], [["'none'"], ["'self'"], ["'self'"], ["'self'"], ["'self'"]])
assert.ok(!csp['script-src']!.some((x) => /unsafe|\*|^https?:$|^data:/.test(x)), 'nunca código en línea ni de cualquier sitio')
assert.ok(csp['media-src']!.includes('mediastream:') && csp['frame-src']!.includes('blob:') && csp['script-src']!.some((x) => x.includes('recaptcha')), 'cámara, visor de PDF y reCAPTCHA siguen permitidos')
ok('vercel.json pone CSP, nosniff, Referrer-Policy, Permissions-Policy, HSTS y protección contra embebido en todas las respuestas, y conserva cámara, micrófono, PDF y reCAPTCHA')

// ───────────── (b) Límite de peticiones ─────────────
const A = (await pedir('cuenta/registro', { cuerpo: registro('a', 'SECRETOA') })).body as unknown as SesionPublica
const B = (await pedir('cuenta/registro', { cuerpo: registro('b') })).body as unknown as SesionPublica
assert.ok(A.token && B.token)
const entrar = (correo: string, contrasena: string, ip = '10.0.0.1', extra: Pedido = {}) => pedir('cuenta/iniciar', { cuerpo: { correo, contrasena }, ip, ...extra })
for (let i = 0; i < TOPES.iniciarCorreoIp.tope; i++) assert.equal((await entrar('dir@a.example.com', 'Mala-Contra-1')).status, 401)
let r = await entrar('dir@a.example.com', CLAVE)
assert.equal(r.status, 429, 'después del tope, ni la correcta: si no, se podría seguir adivinando')
assert.match(r.body.error!, /Demasiados intentos seguidos\. Espera 15 minutos/)
assert.ok(Number(r.headers.get('retry-after')) > 800 && r.body.esperaS! <= 900)
assert.equal((await entrar('dir@b.example.com', CLAVE)).status, 200, 'otra persona de la misma red entra normal')
assert.equal((await entrar('dir@a.example.com', CLAVE, '10.0.0.2')).status, 200, 'y su dueño, desde otra red, también')
ahora = new Date(ahora.getTime() + 15 * 60_000 + 1000)
assert.equal((await entrar('dir@a.example.com', CLAVE)).status, 200, 'al pasar el tiempo se quita solo')
// Muchas a la vez tampoco lo rebasan.
const juntas = await Promise.all(Array.from({ length: 25 }, () => entrar('dir@a.example.com', 'Mala-Contra-1', '10.0.0.3')))
assert.equal(juntas.filter((x) => x.status === 401).length, TOPES.iniciarCorreoIp.tope)
ok('acceso: 10 contraseñas incorrectas por correo y red; luego 429 con mensaje claro y Retry-After, también con 25 intentos a la vez; no afecta a otras personas ni al dueño en otra red')

// Escuela completa detrás de una IP: más entradas correctas que el tope de fallos de la red.
await pg.query(`insert into "limites_uso" (clave, cuenta, vence) select 'x', 1, now() - interval '1 day'`)
const antes = (await pg.query<{ clave: string; cuenta: number }>(`select clave, cuenta from "limites_uso"`)).rows
for (let i = 0; i < 40; i++) assert.equal((await entrar('dir@b.example.com', CLAVE, '10.9.9.9')).status, 200)
const deRed = (await pg.query<{ clave: string; cuenta: number }>(`select clave, cuenta from "limites_uso"`)).rows.filter((f) => !antes.some((a) => a.clave === f.clave))
assert.ok(deRed.length > 0 && deRed.every((f) => f.cuenta === 0), 'entrar bien no gasta el tope')
const guardado = JSON.stringify((await pg.query(`select * from "limites_uso"`)).rows)
assert.ok(!/example\.com|10\.\d|secret/i.test(guardado), 'solo huellas: ni correos ni direcciones IP')
olvidarUsos()
// 1,000 personas con sesión y 4 consultas en el mismo minuto, desde una sola IP.
const { limiteGeneral } = await import('../api/_lib/limites')
const pet = (ip: string) => new Request('https://edugrid.test/api/datos', { headers: { 'x-forwarded-for': ip } })
for (let p = 0; p < 1000; p++) for (let i = 0; i < 4; i++) assert.equal(limiteGeneral(pet('10.1.1.1'), `sesion-${p}`), null)
let cortes = 0
for (let i = 0; i < TOPES_GENERALES.sesion + 50; i++) if (limiteGeneral(pet('10.1.1.2'), 'una-sola')) cortes++
assert.equal(cortes, 50, 'una sola sesión que repite sin parar sí se corta')
olvidarUsos()
const chico: Entorno = { ...entorno, topes: { sesion: 3, anonimo: 3, ip: 100 } }
const errores = async () => (await pg.query<{ n: number }>('select count(*)::int as n from "registro_errores"')).rows[0]!.n
const nErrores = await errores()
for (const ruta of ['datos', 'salud', 'visitas', 'cuenta/sesion', 'push/estado']) {
  olvidarUsos()
  const estados: number[] = []
  let ultima = r
  for (let i = 0; i < 4; i++) estados.push((ultima = await pedir(ruta, { ip: '10.2.2.2', token: ruta === 'datos' || ruta === 'cuenta/sesion' ? B.token : undefined, entorno: chico })).status)
  assert.ok(!estados.slice(0, 3).includes(429) && estados[3] === 429, `${ruta}: ${estados.join()}`)
  assert.match(ultima.body.error!, /demasiadas peticiones/)
  assert.ok(Number(ultima.headers.get('retry-after')) > 0)
}
olvidarUsos()
assert.ok((await errores()) - nErrores <= 3, 'una ráfaga cortada no escribe en la base')
ok('límite general en las cinco rutas de la API; 1,000 personas de una escuela detrás de una IP trabajan sin bloqueo y entrar bien no gasta el tope; en la base solo quedan huellas')

const recuperar = (correo: string) => pedir('cuenta/recuperar', { cuerpo: { correo }, ip: '10.3.3.3' })
const existe: number[] = []
const noExiste: number[] = []
for (let i = 0; i <= TOPES.recuperarCorreo.tope; i++) {
  existe.push((await recuperar('dir@a.example.com')).status)
  noExiste.push((await recuperar('nadie@a.example.com')).status)
}
assert.deepEqual(existe, noExiste, 'el tope no revela si el correo existe')
assert.deepEqual([existe[0], existe.at(-1)], [200, 429])
const altas: number[] = []
for (let i = 0; i <= TOPES.registroIp.tope; i++) altas.push((await pedir('cuenta/registro', { cuerpo: registro(`alta${i}`), ip: '10.4.4.4' })).status)
assert.deepEqual([altas.filter((x) => x === 201).length, altas.at(-1)], [TOPES.registroIp.tope, 429])
for (let i = 0; i < 5; i++) assert.equal((await pedir('cuenta/registro', { cuerpo: { ...registro('z'), aceptaTerminos: false }, ip: '10.4.4.5' })).status, 400)
const ligaMala = `${B.escuela.id}.liga-que-no-existe-0000000000000`
const ligas: number[] = []
for (let i = 0; i <= TOPES.ligaToken.tope; i++) ligas.push((await pedir('cuenta/restablecer', { cuerpo: { token: ligaMala, contrasena: CLAVE }, ip: '10.4.4.6' })).status)
assert.deepEqual([ligas[0], ligas.at(-1)], [410, 429])
assert.deepEqual(['1.2.3.4, 9.9.9.9', '2806:2f0:1:2:aaaa:bbbb:cccc:dddd', '2806:2f0:1:2::1', '::ffff:5.6.7.8', ''].map((ip) => ipDe(pet(ip || ' '))), ['1.2.3.4', '2806:2f0:1:2::/64', '2806:2f0:1:2::/64', '5.6.7.8', ''])
ok('recuperación, registro de escuelas y ligas también tienen tope; al recuperar, la respuesta es igual exista o no el correo')

// ───────────── (c) Sesión ─────────────
ahora = new Date(ahora.getTime() + 2 * 3_600_000)
r = await entrar('dir@b.example.com', CLAVE, '10.5.5.5', { headers: { 'x-edugrid-sesion': 'nueva' } })
const galleta = r.headers.getSetCookie()
assert.equal(galleta.length, 1)
const [, id, llave] = /^__Host-edugrid-([0-9a-f]{16})=([^;]+); /.exec(galleta[0]!)!
for (const a of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', `Max-Age=${14 * 86_400}`]) assert.ok(galleta[0]!.split('; ').includes(a), a)
assert.ok(!r.texto.includes(llave!), 'la llave no viene en el cuerpo')
assert.equal((r.body.sesion as SesionPublica).token, `en-cookie.${id}`)
const cookie = `otra=1; __Host-edugrid-${id}=${llave}`
const conCookie = (ruta: string, extra: Pedido = {}, h: Record<string, string> = { 'x-edugrid-sesion': id! }) => pedir(ruta, { ...extra, headers: { cookie, ...h } })
r = await conCookie('datos')
assert.equal((r.body.meta as Database['meta']).school.name, 'Colegio b (prueba)')
r = await conCookie('cuenta/sesion')
assert.deepEqual([(r.body as unknown as SesionPublica).token, r.headers.getSetCookie().length], [`en-cookie.${id}`, 0])
ok('la llave de la sesión sale solo en una cookie HttpOnly, Secure y SameSite=Strict; en el cuerpo va una marca que no sirve para entrar')

// CSRF: la cookie sin el encabezado propio no cuenta como sesión.
assert.equal((await conCookie('cuenta/sesion', {}, {})).status, 401)
assert.equal((await conCookie('datos', { cuerpo: { op: 'meta', cambios: { x: 1 } } }, { origin: 'https://malo.example' })).status, 403)
// Dice que tiene sesión y no trae la cookie: 401, nunca la demo.
for (const x of [id!, 'f'.repeat(16), '../x', '__proto__']) assert.equal((await pedir('datos', { headers: { 'x-edugrid-sesion': x } })).status, 401, x)
assert.equal((await pedir('datos', { token: `en-cookie.${id}` })).status, 401, 'la marca sola no entra')
const pre = await manejarDatos(new Request('https://edugrid.test/api/datos', { method: 'OPTIONS', headers: { origin: 'https://app.example' } }), { ...entorno, variables: { ...variables, EDUGRID_ORIGENES: 'https://app.example' } })
assert.ok(!pre.headers.get('access-control-allow-headers')!.includes('x-edugrid-sesion') && !pre.headers.get('access-control-allow-credentials'))
ok('CSRF: sin el encabezado propio la cookie no autentica, y ningún otro origen lo puede mandar; sin cookie responde 401')

// Una sesión de antes (llave guardada en el navegador) pasa sola a la cookie, sin volver a entrar.
r = await pedir('cuenta/sesion', { token: B.token, headers: { 'x-edugrid-sesion': 'nueva' } })
assert.deepEqual([r.status, r.headers.getSetCookie().length, (r.body as unknown as SesionPublica).token], [200, 1, `en-cookie.${huella(B.token).slice(0, 16)}`])
assert.equal((await pedir('cuenta/sesion', { token: B.token })).body.token, B.token, 'una versión anterior de la app sigue igual')
r = await conCookie('cuenta/cerrar', { cuerpo: {} })
assert.match(r.headers.getSetCookie()[0]!, new RegExp(`^__Host-edugrid-${id}=; .*Max-Age=0`))
assert.equal((await conCookie('datos')).status, 401, 'cerrada de verdad en el servidor')
const vieja = ((await entrar('dir@b.example.com', CLAVE, '10.5.5.5')).body.sesion as SesionPublica).token
const hoy = ahora
ahora = new Date(hoy.getTime() + 15 * 86_400_000)
assert.equal((await pedir('datos', { token: vieja })).status, 401, 'vence a los 14 días')
ahora = hoy
const hashes = (await pg.query<{ h: string }>('select hash_contrasena as h from "usuarios" where hash_contrasena is not null')).rows
assert.ok(hashes.length > 0 && hashes.every((x) => /^scrypt\$32768\$8\$/.test(x.h)))
const enBase = JSON.stringify((await pg.query('select token from "sesiones"')).rows)
assert.ok(!enBase.includes(llave!) && !enBase.includes(B.token))
ok('las sesiones guardadas antes pasan solas a la cookie; cerrar borra la cookie y la sesión; vencen a los 14 días; contraseñas con scrypt y llaves solo como huella')

// ───────────── (d) Entradas y escape ─────────────
const guardar = (cuerpo: unknown) => pedir('datos', { token: B.token, cuerpo })
const alumno = (x: Record<string, unknown>) => ({ op: 'insert', tabla: 'students', filas: [{ id: 'al-x', firstName: 'Ana', lastName: 'Prueba', groupId: 'gr-primaria-1A', guardianIds: [], status: 'activo', ...x }] })
let hondo: unknown = 1
for (let i = 0; i < 40; i++) hondo = [hondo]
const malos: [string, unknown][] = [
  ['id con código', alumno({ id: '"><img src=x>' })],
  ['id enorme', alumno({ id: 'x'.repeat(500) })],
  ['carácter nulo', alumno({ firstName: 'Ana\0' })],
  ['foto que no es imagen', alumno({ photo: 'javascript:alert(1)' })],
  ['foto de otro sitio', alumno({ photo: 'https://malo.example/rastreo.png' })],
  ['foto en html', { op: 'update', tabla: 'students', id: 'al-x', cambios: { profilePhoto: 'data:text/html,<script>1</script>' } }],
  ['liga a otro sitio', { op: 'insert', tabla: 'notifications', filas: [{ id: 'n1', link: '//malo.example' }] }],
  ['logo', { op: 'meta', cambios: { branding: { logo: 'javascript:1' } } }],
  ['demasiado hondo', alumno({ extra: hondo })],
  ['tabla inventada', { op: 'insert', tabla: 'usuarios', filas: [{ id: 'u' }] }],
  ['tabla con SQL', { op: 'remove', tabla: 'students"; drop table "students', id: 'x' }],
]
for (const [q, c] of malos) assert.equal((await guardar(c)).status, 400, q)
assert.equal((await manejarDatos(new Request('https://edugrid.test/api/datos', { method: 'POST', headers: { authorization: `Bearer ${B.token}` }, body: '{"op":"meta","cambios":{"__proto__":{"a":1}}}' }), entorno)).status, 400)
const ATAQUE = `<script>alert(1)</script><img src=x onerror="alert(1)">' or 1=1; --`
assert.equal((await guardar(alumno({ firstName: ATAQUE, photo: 'data:image/png;base64,AAAA' }))).status, 200)
const leido = (await pedir('datos', { token: B.token })).body as unknown as Database
assert.equal(leido.students.find((s) => s.id === 'al-x')!.firstName, ATAQUE, 'el texto se guarda tal cual (consulta con parámetros)')
const html = renderToStaticMarkup(createElement('p', { title: ATAQUE }, ATAQUE))
assert.ok(!html.includes('<script') && !html.includes('<img') && html.includes('&lt;script&gt;'))
const correo = mensajeConLiga({ para: 'x@example.com', asunto: ATAQUE, saludo: ATAQUE, parrafos: [ATAQUE], boton: ATAQUE, liga: 'https://edugrid.test/#/x', pie: ATAQUE })
assert.ok(!correo.html.includes('<script>') && !correo.html.includes('<img src=x'))
ok('el servidor rechaza identificadores, fotos, ligas y estructuras inválidas; un nombre con código se guarda como texto y sale escapado en pantalla y en correos')

// ───────────── (e) Aislamiento entre escuelas ─────────────
const poblar = async (s: SesionPublica, letra: string, marca: string) => {
  const g = 'gr-primaria-1A'
  const filas = await pedir('datos', { token: s.token, cuerpo: { op: 'lote', operaciones: [
    { op: 'insert', tabla: 'teachers', filas: [{ id: `t-${marca}`, firstName: marca, lastName: 'Prueba', email: `doc@${letra}.example.com`, phone: '', specialty: '', active: true }] },
    { op: 'insert', tabla: 'assignments', filas: [{ id: `as-${marca}`, groupId: g, subjectId: 's-primaria-1', teacherId: `t-${marca}` }] },
    { op: 'insert', tabla: 'guardians', filas: [{ id: `tu-${marca}`, firstName: marca, lastName: 'Prueba', relation: 'Madre', email: `fam@${letra}.example.com`, phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
    { op: 'insert', tabla: 'students', filas: [{ id: `al-${marca}`, firstName: marca, lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: g, guardianIds: [`tu-${marca}`], enrollmentId: `M-${marca}`, status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: `qr-${marca}` }] },
    { op: 'insert', tabla: 'charges', filas: [{ id: `cg-${marca}`, studentId: `al-${marca}`, concept: marca, amount: 100, dueDate: '2027-01-10', status: 'pendiente' }] },
    { op: 'insert', tabla: 'courses', filas: [{ id: `cur-${marca}`, name: marca, groupId: g, subjectId: 's-primaria-1', teacherId: `t-${marca}`, cycleId: 'c2026', createdAt: '2026-12-07T16:00:00Z' }] },
  ] } })
  assert.equal(filas.status, 200, filas.texto)
  const inv = async (tipo: string, referencia: string, q: string) => {
    const i = (await pedir('cuenta/invitar', { token: s.token, cuerpo: { personas: [{ tipo, referencia, correo: `${q}@${letra}.example.com`, nombre: marca }] } })).body.resultados as ResultadoInvitacion[]
    const token = decodeURIComponent(i[0]!.liga!.split('/invitacion/')[1]!)
    return (await pedir('cuenta/aceptar', { cuerpo: { token, contrasena: CLAVE, aceptaTerminos: true } })).body as unknown as SesionPublica
  }
  return { docente: await inv('docente', `t-${marca}`, 'doc'), familia: await inv('familia', `tu-${marca}`, 'fam'), alumno: await inv('alumno', `al-${marca}`, 'alu') }
}
await poblar(A, 'a', 'SECRETOA')
const deB = { admin: B, ...(await poblar(B, 'b', 'PROPIOB')) }
await pedir('cuenta/cobro-adjunto', { token: A.token, cuerpo: { nombre: 'SECRETOA.png', tipo: 'image/png', datos: 'data:image/png;base64,AAAA' } })
await pedir('cuenta/respaldo-ahora', { token: A.token, cuerpo: {} })

const conEscuela = (await pg.query<{ t: string }>(`select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'school_id' order by 1`)).rows.map((f) => f.t).filter((t) => !['registro_errores', 'monitoreo_escuelas'].includes(t))
const foto = async () => {
  const x: Record<string, unknown> = {}
  for (const t of conEscuela) x[t] = (await pg.query(`select to_jsonb(q)::text as f from "${t}" q where school_id = $1 order by 1`, [A.escuela.id])).rows
  return x
}
const original = await foto()
// Todos los identificadores de la escuela A que se ven en su base.
const ids = new Set<string>()
for (const t of conEscuela) for (const f of (await pg.query<{ id?: string }>(`select * from "${t}" where school_id = $1`, [A.escuela.id])).rows) if (typeof f.id === 'string') ids.add(f.id)
assert.ok(ids.size > 15)
const especiales = [...ids].filter((i) => /SECRETOA|^(adj|resp|inv|usr|per|ses)/.test(i)).slice(0, 25)
const http = readFileSync('api/_lib/http.ts', 'utf8')
const acciones = [...new Set([...http.matchAll(/(?:case|accion ===) '([a-z0-9-]+)'/g)].map((m) => m[1]!))].filter((a) => a !== 'cerrar' && a !== 'registro')
assert.ok(acciones.length > 60, `acciones encontradas: ${acciones.length}`)
const CAMPOS_ID = ['id', 'pagoId', 'cargoId', 'staffId', 'perfilId', 'homeworkId', 'tareaId', 'studentId', 'alumnoId', 'cursoId', 'materialId', 'entregaId', 'persona', 'archivoId', 'referencia']
const nada = (texto: string, donde: string, ajeno: string) => {
  // Un aviso de error puede repetir el identificador que mandó la propia petición; nunca otro dato.
  const limpio = texto.split(ajeno).join('')
  assert.ok(!/SECRETOA|@a\.example\.com/.test(limpio), `${donde} dejó ver datos de otra escuela: ${limpio.slice(0, 200)}`)
}
let intentos = 0
for (const [perfil, s] of Object.entries(deB)) {
  assert.ok(s.token, perfil)
  const bd = await pedir('datos', { token: s.token })
  assert.equal(bd.status, 200)
  nada(bd.texto, `/api/datos (${perfil})`, '\u0000')
  // Mandar la escuela por otro lado no cambia de escuela.
  for (const p of [{ query: `?escuela=${A.escuela.id}&school_id=${A.escuela.id}` }, { headers: { 'x-edugrid-escuela': A.escuela.id } }]) nada((await pedir('datos', { token: s.token, ...p })).texto, 'datos', '\u0000')
  for (const tabla of Object.keys(semilla).filter((t) => Array.isArray((semilla as unknown as Record<string, unknown>)[t]))) {
    const ajeno = `${tabla === 'students' ? 'al' : tabla === 'teachers' ? 't' : tabla === 'charges' ? 'cg' : 'tu'}-SECRETOA`
    for (const c of [{ op: 'update', tabla, id: ajeno, cambios: { firstName: 'X' } }, { op: 'remove', tabla, id: ajeno }]) {
      olvidarUsos()
      nada((await pedir('datos', { token: s.token, cuerpo: c })).texto, `${tabla} ${c.op}`, ajeno)
      intentos++
    }
  }
  for (const accion of acciones) {
    for (const ajeno of perfil === 'admin' ? especiales : especiales.slice(0, 4)) {
      olvidarUsos()
      const campos = Object.fromEntries(CAMPOS_ID.map((c) => [c, ajeno]))
      const cuerpo = { ...campos, escuela: A.escuela.id, school_id: A.escuela.id, escuelaId: A.escuela.id, confirmacion: 'RESTAURAR', personas: [{ tipo: 'alumno', referencia: ajeno, correo: 'intruso@example.com', nombre: 'X' }], hoy: '2026-12-30' }
      nada((await pedir(`cuenta/${accion}`, { token: s.token, cuerpo })).texto, `${accion} (${perfil})`, ajeno)
      nada((await pedir(`cuenta/${accion}`, { token: s.token, query: `?${new URLSearchParams({ ...campos, curso: ajeno, parte: '0', escuela: A.escuela.id })}` })).texto, `${accion} GET (${perfil})`, ajeno)
      intentos += 2
    }
  }
}
// Una llave de B con el nombre de la escuela A al frente no abre nada.
assert.equal((await pedir('datos', { token: `${A.escuela.id}.${B.token.split('.').slice(1).join('.')}` })).status, 401)
olvidarUsos()
nada((await pedir('datos')).texto, 'demo pública', '\u0000')
const despues = await foto()
for (const t of conEscuela) assert.deepEqual(despues[t], original[t], `la tabla ${t} de la otra escuela cambió`)
// Y en la base misma: con el contexto de B, ninguna tabla entrega filas de A.
const { enEscuela } = await import('../api/_lib/servicio')
for (const t of conEscuela) {
  const [f] = await enEscuela(ejecutor, B.escuela.id, [{ text: `select count(*)::int as n from "${t}" where school_id = $1`, params: [A.escuela.id] }])
  assert.equal(f![0]!.n, 0, t)
}
const suelta = await ejecutor.transaccion([{ text: 'set local role edugrid_app' }, { text: 'select count(*)::int as n from "limites_uso"' }])
assert.equal(suelta[1]![0]!.n, 0)
ok(`${intentos} intentos de una escuela sobre otra (${acciones.length} acciones de la API y todas las tablas, con dirección, docente, familia y alumno): ningún dato ajeno visto ni cambiado; ${conEscuela.length} tablas con RLS`)

// ───────────── (f) Errores en producción ─────────────
const produccion = (falla: Error): Entorno => ({ ...entorno, variables: { ...variables, VERCEL_ENV: 'production', EDUGRID_PRUEBA_FALLA: 'sesion' }, ejecutor: () => { throw falla } })
const tecnico = Object.assign(new Error('relation "students" does not exist at postgres://u:clave@host/db (/var/task/api/_lib/db.js:10)'), { code: '42P01' })
for (const ruta of ['datos', 'salud', 'visitas', 'cuenta/sesion']) {
  olvidarUsos()
  r = await pedir(ruta, { entorno: produccion(tecnico), token: ruta === 'cuenta/sesion' ? B.token : undefined })
  assert.ok(r.status >= 500, `${ruta} ${r.status}`)
  assert.ok(!/relation|postgres|clave|\/var|\.js|students|stack|42P01/.test(r.texto), `${ruta}: ${r.texto}`)
  r = await pedir(ruta, { entorno: produccion(new FaltaConfiguracion('Falta DATABASE_URL en Vercel')), token: ruta === 'cuenta/sesion' ? B.token : undefined })
  assert.deepEqual([r.status, r.body.error], [503, MENSAJE_SIN_SERVICIO], ruta)
}
olvidarUsos()
const sinTopes: Entorno = { ...entorno, variables: { ...variables, VERCEL_ENV: 'production', EDUGRID_LIMITES: 'no' }, topes: { sesion: 1, anonimo: 1, ip: 1 } }
await pedir('salud', { ip: '10.6.6.6', entorno: sinTopes })
r = await pedir('salud', { ip: '10.6.6.6', entorno: sinTopes })
assert.equal(r.status, 429, 'en producción los límites no se pueden apagar con una variable')
ok('en producción los errores no traen trazas, rutas, variables ni datos de la base, y los interruptores de prueba no aplican')

// ───────────── (g) Código ─────────────
const archivos = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean)
assert.deepEqual(archivos.filter((a) => /(^|\/)\.env(?!\.example)|\.(pem|key|p12|pfx|sql|dump|bak)$|id_rsa/.test(a)), [])
const LLAVES = [/AKIA(?!IOSFODNN7EXAMPLE)[0-9A-Z]{16}/, /sk-ant-[\w-]{20,}/, /gh[pousr]_[A-Za-z0-9]{36}/, /AIza[\w-]{35}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----\n[A-Za-z0-9+/]{40}/, /\bnpg_[A-Za-z0-9]{10,}/, /\bre_[A-Za-z0-9]{8}_[A-Za-z0-9]{20,}/]
for (const a of archivos.filter((x) => /\.(ts|tsx|js|mjs|json|md|yml|html|css|toml)$/.test(x) && !/seed\.json|package-lock/.test(x))) {
  const t = readFileSync(a, 'utf8')
  // Solo se dice en qué archivo, nunca el valor.
  assert.ok(!LLAVES.some((x) => x.test(t)), `posible llave en ${a}`)
  if (/^(src|api|servidor|public)\//.test(a)) assert.ok(!/dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write\(|\beval\(|new Function\(/.test(t), `HTML o código sin escapar en ${a}`)
}
assert.ok(!/sourcemap/.test(readFileSync('vite.config.ts', 'utf8')))
ok('el repositorio no trae llaves, respaldos ni archivos .env, ni escribe HTML sin escapar')
log(`Mensaje 107: ${pasos} pruebas en verde`)
process.exit(0)
