/**
 * Prueba de las cuentas reales (Mensaje 10) con Postgres en memoria (PGlite):
 * alta de escuela, inicio de sesión, invitaciones, recuperar contraseña, prueba
 * de 30 días y aislamiento entre escuelas. Corre: npm run prueba:api
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ejecutorPglite } from '../servidor/pglite'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import { hashContrasena, verificarContrasena } from '../api/_lib/cuentas'
import { NOMBRES_TABLAS } from '../api/_lib/tablas'
import { enEscuela } from '../api/_lib/servicio'
import { TODAS_LAS_TABLAS } from '../src/data/escuelaNueva'
import type { Database } from '../src/data/types'
import type { InvitacionAdmin, InvitacionPublica, ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import { correoDe, CorreoResend, type AdaptadorCorreo, type Mensaje } from '../api/_lib/correo'
import { MIGRACIONES, migrar } from '../api/_lib/esquema'
import { proponerSubdominio, subdominioDeDireccion } from '../src/data/subdominio'
import { RecaptchaDemo, RecaptchaGoogle, recaptchaDe, URL_SITEVERIFY } from '../api/_lib/recaptcha'
import { TERMINOS_VERSION } from '../src/lib/legal'

const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
let reloj = Date.parse('2026-11-25T10:00:00Z')
const variables: Record<string, string | undefined> = { EDUGRID_DEMO_ESCRITURA: 'si', EDUGRID_SIMULAR_PRUEBA: 'si' }
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => semilla, variables, ahora: () => new Date(reloj) }
const BASE = 'https://edugrid.test/api'
let pasos = 0
// El correo demo escribe cada mensaje en el log; aquí se omite para que la salida se lea fácil.
const log = console.log
const avisos: string[] = []
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
console.warn = (...a: unknown[]) => void avisos.push(String(a[0]))
/** Buzón en memoria: hace de Resend para leer los correos que «llegan». */
const buzon: Mensaje[] = []
const buzonPrueba: AdaptadorCorreo = { nombre: 'Buzón de prueba', demo: false, enviar: async (m) => (buzon.push(...m), m.map((x) => ({ para: x.para, enviado: true }))) }
const ultimoToken = (para: string, ruta: 'invitacion' | 'restablecer') => {
  const m = [...buzon].reverse().find((x) => x.para === para && x.texto.includes(`/#/${ruta}/`))
  assert.ok(m, `No llegó correo a ${para} con /${ruta}/`)
  return decodeURIComponent(m.texto.split(`/#/${ruta}/`)[1]!.split(/\s/)[0]!)
}
const ok = (m: string) => console.log(`✓ ${++pasos}. ${m}`)

const cuenta = async (accion: string, cuerpo?: unknown, token?: string, query = '') => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarCuenta(new Request(`${BASE}/cuenta/${accion}${query}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Record<string, unknown> }
}
const datos = async (token?: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const r = await manejarDatos(new Request(`${BASE}/datos`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as Database & { error?: string } }
}

assert.deepEqual([...TODAS_LAS_TABLAS].sort(), [...NOMBRES_TABLAS].sort())

// Hash de contraseña
const h = await hashContrasena('una contraseña larga')
assert.match(h, /^scrypt\$/)
assert.ok(!h.includes('una contraseña'))
assert.equal(await verificarContrasena('una contraseña larga', h), true)
assert.equal(await verificarContrasena('otra', h), false)
ok('las contraseñas se guardan como hash scrypt y solo la correcta coincide')

// 1. Alta de escuela con wizard
const registro = (nombre: string, correo: string) => ({
  escuela: { nombre, niveles: ['primaria', 'secundaria'], correoContacto: `contacto@${nombre.toLowerCase().replace(/\W/g, '')}.demo` },
  admin: { nombre: `Dirección ${nombre}`, correo, contrasena: 'Secreta-2026' },
  aceptaTerminos: true,
})
let r = await cuenta('registro', { ...registro('Colegio Faro DEMO', 'dir@faro.demo'), admin: { nombre: 'X', correo: 'dir@faro.demo', contrasena: 'corta' } })
assert.equal(r.status, 400)
r = await cuenta('registro', registro('Colegio Faro DEMO', 'Dir@Faro.demo'))
assert.equal(r.status, 201, JSON.stringify(r.body))
const a = r.body as unknown as SesionPublica
assert.equal(a.escuela.nombre, 'Colegio Faro DEMO')
assert.equal(a.escuela.diasRestantes, 30)
assert.equal(a.perfil?.tipo, 'administrador')
assert.equal(a.usuario.correo, 'dir@faro.demo')
const fila = await ejecutor.consulta(`select hash_contrasena from "usuarios" where correo = 'dir@faro.demo'`)
assert.ok(!String(fila[0]?.hash_contrasena).includes('Secreta'))
const dbA = (await datos(a.token)).body
assert.equal(dbA.meta.school.name, 'Colegio Faro DEMO')
assert.equal(dbA.students.length, 0)
assert.equal(dbA.staff[0]?.id, a.perfil?.referencia)
assert.ok(dbA.grades.some((g) => g.level === 'primaria') && !dbA.grades.some((g) => g.level === 'kinder'))
ok('el wizard crea escuela + administrador + sesión, con 30 días de prueba y sus grados')

// 2. Iniciar y cerrar sesión
r = await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'equivocada' })
assert.equal(r.status, 401)
r = await cuenta('iniciar', { correo: 'nadie@faro.demo', contrasena: 'Secreta-2026' })
assert.equal(r.status, 401)
r = await cuenta('iniciar', { correo: ' DIR@faro.demo ', contrasena: 'Secreta-2026' })
assert.equal(r.status, 200)
const t2 = (r.body.sesion as SesionPublica).token
assert.equal((await cuenta('sesion', undefined, t2)).status, 200)
assert.equal((await cuenta('cerrar', {}, t2)).status, 200)
assert.equal((await cuenta('sesion', undefined, t2)).status, 401)
assert.equal((await datos(t2)).status, 401)
assert.equal((await datos(`${a.escuela.id}.inventado-inventado-inventado`)).status, 401)
ok('contraseña incorrecta no entra; cerrar sesión invalida el token')

// 3. Otra escuela (B) no ve ni toca lo de A
r = await cuenta('registro', registro('Instituto Brisa DEMO', 'dir@brisa.demo'))
const b = r.body as unknown as SesionPublica
await datos(a.token, { op: 'insert', tabla: 'teachers', filas: [{ id: 't-a1', firstName: 'Ana', lastName: 'Faro', email: 'ana@faro.demo', phone: '', specialty: 'Español', active: true }] })
assert.equal((await datos(a.token)).body.teachers.length, 1)
assert.equal((await datos(b.token)).body.teachers.length, 0)
// Aunque B intente cambiar el id de A, solo afecta su propia escuela (el update no encuentra nada).
assert.equal((await datos(b.token, { op: 'update', tabla: 'teachers', id: 't-a1', cambios: { firstName: 'Intruso' } })).status, 404)
assert.equal((await datos(a.token)).body.teachers[0]?.firstName, 'Ana')
assert.equal((await datos(b.token, { op: 'reiniciar' })).status, 403)
// Sin sesión se sigue viendo el Colegio Demo como antes.
const demo = (await datos()).body
assert.equal(demo.meta.school.name, semilla.meta.school.name)
assert.equal(demo.students.length, semilla.students.length)
// RLS directo: con el rol de la app y la escuela B fijada, las tablas de cuentas solo muestran lo de B.
const comoApp = async (escuela: string, sql: string) => {
  const res = await ejecutor.transaccion([{ text: `select set_config('edugrid.escuela', $1, true)`, params: [escuela] }, { text: 'set local role edugrid_app' }, { text: sql }])
  return res.at(-1) ?? []
}
assert.deepEqual((await comoApp(b.escuela.id, 'select distinct school_id from "usuarios"')).map((f) => f.school_id), [b.escuela.id])
assert.equal((await comoApp(b.escuela.id, 'select count(*)::int as n from "sesiones"'))[0]?.n, 1)
assert.equal((await comoApp(b.escuela.id, `select count(*)::int as n from "teachers"`))[0]?.n, 0)
ok('la escuela B no ve ni modifica datos de la escuela A (RLS también en usuarios y sesiones)')

// 4. Invitación a un docente
r = await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-a1', correo: 'ana@faro.demo', nombre: 'Ana Faro' }] }, b.token)
assert.equal((r.body.resultados as ResultadoInvitacion[])[0]?.estado, 'error') // la ficha es de A, no de B
r = await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-a1', correo: 'ana@faro.demo', nombre: 'Ana Faro' }] }, a.token)
const inv = (r.body.resultados as ResultadoInvitacion[])[0]!
assert.equal(inv.estado, 'no-enviada')
assert.match(inv.liga ?? '', /#\/invitacion\//)
const tokInv = decodeURIComponent(inv.liga!.split('/invitacion/')[1]!)
const ver = (await cuenta('invitacion', undefined, undefined, `?token=${encodeURIComponent(tokInv)}`)).body as unknown as InvitacionPublica
assert.equal(ver.escuela, 'Colegio Faro DEMO')
assert.equal(ver.tipo, 'docente')
assert.equal(ver.cuentaActiva, false)
assert.equal((await cuenta('aceptar', { token: tokInv, contrasena: 'corta', aceptaTerminos: true })).status, 400)
r = await cuenta('aceptar', { token: tokInv, contrasena: 'Docente-2026', aceptaTerminos: true })
assert.equal(r.status, 200)
const doc = r.body as unknown as SesionPublica
assert.equal(doc.perfil?.tipo, 'docente')
assert.equal(doc.perfiles.length, 1)
assert.equal(doc.perfil?.nombre, 'Ana Faro')
assert.equal((await cuenta('aceptar', { token: tokInv, contrasena: 'Docente-2026', aceptaTerminos: true })).status, 410)
r = await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-a1', correo: 'ana@faro.demo', nombre: 'Ana Faro' }] }, a.token)
assert.equal((r.body.resultados as ResultadoInvitacion[])[0]?.estado, 'ya-tiene-perfil')
assert.equal((await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-a1', correo: 'x@x.demo', nombre: 'X' }] }, doc.token)).status, 403)
ok('el administrador invita a un docente; con la liga crea su contraseña y entra solo como docente')

// 5. Una cuenta por correo: la misma persona invitada como familia agrega el perfil a su cuenta
await datos(a.token, { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-a1', firstName: 'Ana', lastName: 'Faro', relation: 'Madre', email: 'ana@faro.demo', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] })
r = await cuenta('invitar', { personas: [{ tipo: 'familia', referencia: 'tu-a1', correo: 'ana@faro.demo', nombre: 'Ana Faro' }] }, a.token)
const tokFam = decodeURIComponent((r.body.resultados as ResultadoInvitacion[])[0]!.liga!.split('/invitacion/')[1]!)
assert.equal(((await cuenta('invitacion', undefined, undefined, `?token=${encodeURIComponent(tokFam)}`)).body as unknown as InvitacionPublica).cuentaActiva, true)
assert.equal((await cuenta('aceptar', { token: tokFam, contrasena: 'otra-distinta', aceptaTerminos: true })).status, 401)
r = await cuenta('aceptar', { token: tokFam, contrasena: 'Docente-2026', aceptaTerminos: true })
const fam = r.body as unknown as SesionPublica
assert.equal(fam.perfil?.tipo, 'familia')
assert.deepEqual(fam.perfiles.map((p) => p.tipo), ['docente', 'familia'])
assert.equal((await ejecutor.consulta(`select count(*)::int as n from "usuarios" where correo = 'ana@faro.demo'`))[0]?.n, 1)
r = await cuenta('perfil', { perfilId: fam.perfiles[0]!.id }, fam.token)
assert.equal((r.body as unknown as SesionPublica).perfil?.tipo, 'docente')
ok('si el correo ya tiene cuenta, la invitación solo agrega el perfil (una cuenta por correo)')

// 6. Recuperar contraseña: la liga solo llega por correo, nunca a la pantalla
r = await cuenta('recuperar', { correo: 'nadie@faro.demo' })
assert.equal(r.status, 200)
const respuestaNadie = r.body
r = await cuenta('recuperar', { correo: 'dir@faro.demo' })
assert.deepEqual(r.body, respuestaNadie) // misma respuesta exista o no el correo
assert.equal(r.body.mensaje, 'Si el correo existe, recibirás una liga para restablecer tu contraseña.')
assert.equal(r.body.ligas, undefined)
assert.equal(r.body.demo, true)
assert.ok(!JSON.stringify(r.body).includes('restablecer/'))
assert.ok(avisos.some((x) => x.includes('Modo demo')), 'el modo demo queda registrado en el log')
assert.ok(!avisos.some((x) => x.includes('dir@faro.demo')), 'sin el correo de la persona (Mensaje 115)')
assert.ok(!avisos.some((x) => x.includes('/#/')), 'el log no guarda ligas')
entorno.correo = buzonPrueba
r = await cuenta('recuperar', { correo: 'dir@faro.demo' })
const tokViejoRec = ultimoToken('dir@faro.demo', 'restablecer')
r = await cuenta('recuperar', { correo: 'dir@faro.demo' })
assert.equal(r.body.demo, false)
const tokRec = ultimoToken('dir@faro.demo', 'restablecer')
assert.notEqual(tokRec, tokViejoRec)
assert.equal((await cuenta('restablecer', { token: tokViejoRec, contrasena: 'Nueva-Secreta-2026' })).status, 410) // solo sirve la más reciente
const viejo = (await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Secreta-2026' })).body.sesion as SesionPublica
r = await cuenta('restablecer', { token: tokRec, contrasena: 'Nueva-Secreta-2026' })
assert.equal(r.status, 200)
assert.equal((r.body as unknown as SesionPublica).perfil?.tipo, 'administrador')
assert.equal((await cuenta('sesion', undefined, viejo.token)).status, 401)
assert.equal((await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Secreta-2026' })).status, 401)
assert.equal((await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Nueva-Secreta-2026' })).status, 200)
assert.equal((await cuenta('restablecer', { token: tokRec, contrasena: 'Otra-Mas-2026' })).status, 410) // un solo uso
reloj += 61 * 60_000
await cuenta('recuperar', { correo: 'dir@faro.demo' })
const tokVence = ultimoToken('dir@faro.demo', 'restablecer')
reloj += 61 * 60_000
assert.equal((await cuenta('restablecer', { token: tokVence, contrasena: 'Otra-Mas-2026' })).status, 410) // vence a los 30 minutos (Mensaje 65)
ok('recuperar contraseña: la liga llega solo por correo, sirve una vez y vence a los 30 minutos; la pantalla no revela si el correo existe')

// 6b. Resend: la llave sale de RESEND_API_KEY; sin llave, modo demo
assert.equal(correoDe({}).demo, true)
assert.equal(correoDe({ RESEND_API_KEY: '  ' }).demo, true)
const resend = correoDe({ RESEND_API_KEY: 're_prueba_123', EDUGRID_CORREO_REMITENTE: 'EDUGRID <hola@edugrid.mx>' })
assert.ok(resend instanceof CorreoResend && !resend.demo)
const fetchReal = globalThis.fetch
let peticion: { url: string; init: RequestInit } | null = null
globalThis.fetch = (async (url: string, init: RequestInit) => ((peticion = { url, init }), new Response('{"data":[]}', { status: 200 }))) as typeof fetch
const [envio] = await resend.enviar([{ para: 'x@faro.demo', asunto: 'Hola', texto: 't', html: '<p>t</p>' }])
assert.equal(envio?.enviado, true)
assert.equal(peticion!.url, 'https://api.resend.com/emails/batch')
assert.equal((peticion!.init.headers as Record<string, string>).authorization, 'Bearer re_prueba_123')
assert.deepEqual(JSON.parse(String(peticion!.init.body))[0].to, ['x@faro.demo'])
assert.equal(JSON.parse(String(peticion!.init.body))[0].from, 'EDUGRID <hola@edugrid.mx>')
globalThis.fetch = (async () => new Response('{"message":"invalid"}', { status: 422 })) as unknown as typeof fetch
assert.equal((await resend.enviar([{ para: 'x@faro.demo', asunto: 'Hola', texto: 't', html: '' }]))[0]?.enviado, false) // si Resend falla, no truena
globalThis.fetch = fetchReal
ok('con RESEND_API_KEY se envía por Resend (llave solo del entorno); sin llave queda en modo demo; un error de Resend no rompe nada')

// 7. El mismo correo en dos escuelas: se elige la escuela
r = await cuenta('registro', registro('Colegio Cima DEMO', 'dir@faro.demo'))
assert.equal(r.status, 201)
const cima = r.body as unknown as SesionPublica
// En Cima su contraseña es «Secreta-2026»; en Faro, la nueva. Cada una abre solo su escuela.
r = await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Secreta-2026' })
assert.equal((r.body.sesion as SesionPublica).escuela.id, cima.escuela.id)
// Con la misma contraseña en ambas, se pide elegir.
const antes = buzon.length
await cuenta('recuperar', { correo: 'dir@faro.demo' })
const tCima = buzon.slice(antes).map((m) => decodeURIComponent(m.texto.split('/#/restablecer/')[1]!.split(/\s/)[0]!))
assert.equal(tCima.length, 2) // un correo por escuela
for (const t of tCima) await cuenta('restablecer', { token: t, contrasena: 'Igual-En-Ambas-1' })
r = await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Igual-En-Ambas-1' })
assert.equal((r.body.elegir as unknown[]).length, 2)
r = await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Igual-En-Ambas-1', escuela: a.escuela.id })
assert.equal((r.body.sesion as SesionPublica).escuela.id, a.escuela.id)
ok('un correo con cuenta en dos escuelas elige a cuál entrar')

// 8b. Un tutor con dos hijos: una sola invitación aceptada le da su perfil de familia y el de cada hijo
const adm = (r.body.sesion as SesionPublica).token
await datos(adm, { op: 'lote', operaciones: [
  { op: 'insert', tabla: 'guardians', filas: [{ id: 'tu-m', firstName: 'Marta', lastName: 'Ríos', relation: 'Madre', email: 'marta@faro.demo', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }] },
  { op: 'insert', tabla: 'students', filas: [
    { id: 'al-h1', firstName: 'Hugo', lastName: 'Ríos', birthDate: '2016-01-01', curp: 'PENDIENTE', groupId: '', guardianIds: ['tu-m'], enrollmentId: 'MAT-1', status: 'activo', createdAt: '', qrCode: 'q1' },
    { id: 'al-h2', firstName: 'Iris', lastName: 'Ríos', birthDate: '2018-01-01', curp: 'PENDIENTE', groupId: '', guardianIds: ['tu-m'], enrollmentId: 'MAT-2', status: 'activo', createdAt: '', qrCode: 'q2' },
  ] },
] })
r = await cuenta('invitar', { personas: [
  { tipo: 'familia', referencia: 'tu-m', correo: 'marta@faro.demo', nombre: 'Marta Ríos' },
  { tipo: 'alumno', referencia: 'al-h1', correo: 'marta@faro.demo', nombre: 'Hugo Ríos' },
  { tipo: 'alumno', referencia: 'al-h2', correo: 'marta@faro.demo', nombre: 'Iris Ríos' },
] }, adm)
const res = r.body.resultados as ResultadoInvitacion[]
assert.deepEqual(res.map((x) => x.estado), ['enviada', 'reutilizada', 'reutilizada'])
const invMarta = async () => (await ejecutor.consulta(`select count(*)::int as n from "invitaciones" where correo = 'marta@faro.demo'`))[0]?.n
assert.equal(await invMarta(), 1)
assert.equal(buzon.filter((m) => m.para === 'marta@faro.demo').length, 1)
// Importar otra vez el mismo correo (como alumno y como familia) no crea otra invitación ni manda otro correo.
r = await cuenta('invitar', { personas: [
  { tipo: 'alumno', referencia: 'al-h1', correo: 'marta@faro.demo', nombre: 'Hugo Ríos' },
  { tipo: 'familia', referencia: 'tu-m', correo: 'marta@faro.demo', nombre: 'Marta Ríos' },
] }, adm)
assert.deepEqual((r.body.resultados as ResultadoInvitacion[]).map((x) => x.estado), ['reutilizada', 'reutilizada'])
assert.equal(await invMarta(), 1)
assert.equal(buzon.filter((m) => m.para === 'marta@faro.demo').length, 1)
let lista = (await cuenta('invitaciones', undefined, adm)).body.invitaciones as InvitacionAdmin[]
let deMarta = lista.filter((i) => i.correo === 'marta@faro.demo')
assert.equal(deMarta.length, 1)
assert.equal(deMarta[0]!.estado, 'pendiente')
assert.deepEqual(deMarta[0]!.perfiles.map((p) => `${p.tipo}:${p.referencia}`), ['familia:tu-m', 'alumno:al-h1', 'alumno:al-h2'])
r = await cuenta('aceptar', { token: ultimoToken('marta@faro.demo', 'invitacion'), contrasena: 'Familia-2026', aceptaTerminos: true })
const marta = r.body as unknown as SesionPublica
assert.equal(marta.perfil?.tipo, 'familia')
assert.deepEqual(marta.perfiles.map((p) => `${p.tipo}:${p.nombre}`), ['familia:Marta Ríos', 'alumno:Hugo Ríos', 'alumno:Iris Ríos'])
assert.equal((await ejecutor.consulta(`select count(*)::int as n from "usuarios" where correo = 'marta@faro.demo'`))[0]?.n, 1)
lista = (await cuenta('invitaciones', undefined, adm)).body.invitaciones as InvitacionAdmin[]
deMarta = lista.filter((i) => i.correo === 'marta@faro.demo')
assert.equal(deMarta[0]!.estado, 'aceptada')
assert.ok(deMarta[0]!.aceptadaAt)
assert.equal((await cuenta('reenviar', { id: deMarta[0]!.id }, adm)).status, 409)
ok('un correo = una invitación: mamá + 2 hijos, aunque se importe dos veces; al aceptarla la lista dice «Aceptada»')

// 8c. Expirada y reenviar
await datos(adm, { op: 'insert', tabla: 'teachers', filas: [{ id: 't-exp', firstName: 'Eva', lastName: 'Paz', email: 'eva@faro.demo', phone: '', specialty: 'Inglés', active: true }] })
await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-exp', correo: 'eva@faro.demo', nombre: 'Eva Paz' }] }, adm)
const tokEva = ultimoToken('eva@faro.demo', 'invitacion')
reloj += 8 * 86_400_000
const admTarde = ((await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Igual-En-Ambas-1', escuela: a.escuela.id })).body.sesion as SesionPublica).token
lista = (await cuenta('invitaciones', undefined, admTarde)).body.invitaciones as InvitacionAdmin[]
const eva = lista.find((i) => i.correo === 'eva@faro.demo')!
assert.equal(eva.estado, 'expirada')
assert.equal((await cuenta('aceptar', { token: tokEva, contrasena: 'Docente-2026', aceptaTerminos: true })).status, 410)
r = await cuenta('reenviar', { id: eva.id }, admTarde)
assert.equal((r.body.resultado as ResultadoInvitacion).estado, 'enviada')
lista = (await cuenta('invitaciones', undefined, admTarde)).body.invitaciones as InvitacionAdmin[]
assert.equal(lista.filter((i) => i.correo === 'eva@faro.demo').length, 1)
assert.equal(lista.find((i) => i.correo === 'eva@faro.demo')!.estado, 'pendiente')
// Otra escuela no ve ni reenvía invitaciones ajenas.
const listaB = (await cuenta('invitaciones', undefined, b.token)).body.invitaciones as InvitacionAdmin[]
assert.ok(!listaB.some((i) => i.correo === 'eva@faro.demo' || i.correo === 'marta@faro.demo'))
assert.equal((await cuenta('reenviar', { id: eva.id }, b.token)).status, 404)
assert.equal((await cuenta('invitaciones', undefined, marta.token)).status, 403)
r = await cuenta('aceptar', { token: ultimoToken('eva@faro.demo', 'invitacion'), contrasena: 'Docente-2026', aceptaTerminos: true })
assert.equal(r.status, 200)
delete entorno.correo
reloj -= 8 * 86_400_000
ok('la invitación vencida aparece «Expirada», se reenvía con liga nueva; otra escuela no ve ni reenvía invitaciones ajenas')

// 8. Prueba de 30 días
// (la sesión dura 14 días: se vuelve a entrar después de adelantar el reloj)
const entrarA = async () => ((await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Igual-En-Ambas-1', escuela: a.escuela.id })).body.sesion as SesionPublica)
reloj += 29.5 * 86_400_000
assert.equal((await entrarA()).escuela.diasRestantes, 1)
reloj += 86_400_000
const vencida = await entrarA()
const adminA = vencida.token
assert.equal(vencida.escuela.pruebaVencida, true)
// Mensaje 54: una escuela nueva tiene prueba de campus; al terminar las dos pruebas sin pagar, la gestión queda
// cerrada (las tablas de gestión llegan vacías y no se escribe nada) y el campus se consulta en solo lectura.
assert.equal(vencida.escuela.campus?.estado, 'vencida')
assert.equal(vencida.escuela.producto, 'campus')
const datosVencida = await datos(adminA)
assert.equal(datosVencida.status, 200)
assert.equal((datosVencida.body as unknown as Database).payments.length, 0)
assert.equal((await datos(adminA, { op: 'insert', tabla: 'students', filas: [{ id: 'st-vencida', firstName: 'X' }] })).status, 403)
// Una escuela de antes del Mensaje 54 (sin prueba de campus registrada) sigue cerrada por completo (402).
await enEscuela(ejecutor, a.escuela.id, [{ text: `update "suscripcion_estado" set campus_prueba_fin = null where school_id = $1`, params: [a.escuela.id] }])
assert.equal((await datos(adminA)).status, 402)
r = await cuenta('prueba', { accion: 'reiniciar' }, adminA)
assert.equal((r.body as unknown as SesionPublica).escuela.diasRestantes, 30)
r = await cuenta('prueba', { accion: 'vencer' }, adminA)
assert.equal((r.body as unknown as SesionPublica).escuela.pruebaVencida, true)
delete variables.EDUGRID_SIMULAR_PRUEBA
assert.equal((await cuenta('prueba', { accion: 'reiniciar' }, adminA)).status, 403)
ok('la prueba de 30 días cuenta los días, vence y bloquea los datos; simularla solo en desarrollo')

// 13. Subdominio propio por escuela (Mensaje 16)
variables.EDUGRID_SIMULAR_PRUEBA = 'si'
assert.equal(proponerSubdominio('Colegio San Ángel'), 'san-angel')
r = await cuenta('registro', registro('Colegio San Ángel', 'dir@sanangel.example.com'))
assert.equal(r.status, 201)
const sanAngel = r.body as unknown as SesionPublica
assert.equal(sanAngel.escuela.subdominio, 'san-angel')
assert.ok(!sanAngel.escuela.id.startsWith('san-angel'), 'el school_id interno sigue con su slug + sufijo hex')
r = await cuenta('subdominio-libre', undefined, undefined, '?subdominio=san-angel')
assert.deepEqual(r.body, { subdominio: 'san-angel', libre: false, error: 'Ese subdominio ya está en uso, elige otro.', sugerencia: 'san-angel-2' })
r = await cuenta('registro', { ...registro('Colegio San Ángel', 'otra@sanangel.example.com'), escuela: { ...registro('Colegio San Ángel', '').escuela, subdominio: 'san-angel' } })
assert.equal(r.status, 409)
assert.equal(r.body.error, 'Ese subdominio ya está en uso, elige otro.')
assert.equal(r.body.sugerencia, 'san-angel-2')
r = await cuenta('registro', registro('Colegio San Ángel', 'otra@sanangel.example.com'))
assert.equal((r.body as unknown as SesionPublica).escuela.subdominio, 'san-angel-2', 'sin elegir, se propone el siguiente libre')
for (const malo of ['www', 'ab', 'San-Angel!', '-hola', 'hola-', 'a'.repeat(41)]) {
  r = await cuenta('registro', { ...registro('Colegio Malo', 'malo@example.com'), escuela: { ...registro('Colegio Malo', '').escuela, subdominio: malo } })
  assert.equal(r.status, 400, malo)
}
ok('el wizard propone san-angel, lo guarda, rechaza el ocupado con «Ese subdominio ya está en uso, elige otro.» y sugiere san-angel-2; reservados e inválidos no')

r = await cuenta('escuela', undefined, undefined, '?subdominio=san-angel')
assert.deepEqual(r.body, { existe: true, nombre: 'Colegio San Ángel', subdominio: 'san-angel', branding: { logo: null, primary: '#1769d2', accent: '#35c5d9' } }, 'sin marca propia: la de EDUGRID')
// Mensaje 18: la marca de la escuela (escuelas.data->branding, que es el meta de la escuela) llega al login por su subdominio.
const logoPrueba = 'data:image/png;base64,iVBORw0KGgo='
await pg.query(`update "escuelas" set data = jsonb_set(data, '{branding}', $2::jsonb) where subdominio = $1`, ['san-angel', JSON.stringify({ logo: logoPrueba, primary: '#7A1F3D', accent: '#E0A100' })])
r = await cuenta('escuela', undefined, undefined, '?subdominio=san-angel')
assert.deepEqual(r.body.branding, { logo: logoPrueba, primary: '#7a1f3d', accent: '#e0a100' })
await pg.query(`update "escuelas" set data = jsonb_set(data, '{branding}', $2::jsonb) where subdominio = $1`, ['san-angel', JSON.stringify({ logo: 'javascript:alert(1)', primary: 'rojo', accent: null })])
r = await cuenta('escuela', undefined, undefined, '?subdominio=san-angel')
assert.deepEqual(r.body.branding, { logo: null, primary: '#1769d2', accent: '#35c5d9' }, 'valores inválidos caen a la marca de EDUGRID')
assert.equal((await cuenta('escuela', undefined, undefined, '?subdominio=escuela-que-no-existe')).status, 404)
assert.equal((await cuenta('escuela', undefined, undefined, `?subdominio=${sanAngel.escuela.id}`)).status, 404, 'nunca busca por school_id')
r = await cuenta('iniciar', { correo: 'dir@sanangel.example.com', contrasena: 'Secreta-2026', subdominio: 'san-angel' })
assert.equal((r.body.sesion as SesionPublica).escuela.id, sanAngel.escuela.id)
r = await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Igual-En-Ambas-1', subdominio: 'san-angel' })
assert.deepEqual([r.status, r.body.error], [401, 'El correo o la contraseña no son correctos para esta escuela.'])
r = await cuenta('iniciar', { correo: 'dir@sanangel.example.com', contrasena: 'Mala-Contra-1', subdominio: 'san-angel' })
assert.deepEqual([r.status, r.body.error], [401, 'El correo o la contraseña no son correctos para esta escuela.'], 'mismo texto que con un correo ajeno: no revela quién tiene cuenta (Mensaje 107)')
assert.equal((await cuenta('iniciar', { correo: 'dir@sanangel.example.com', contrasena: 'Secreta-2026', subdominio: 'no-existe-x' })).status, 404)
r = await cuenta('iniciar', { correo: 'dir@faro.demo', contrasena: 'Igual-En-Ambas-1' })
assert.equal((r.body.elegir as unknown[]).length, 2, 'sin subdominio el login genérico sigue preguntando la escuela')
ok('la dirección resuelve la escuela solo por subdominio y trae su marca (logo y colores); el login queda fijado a ella (mismo texto con un correo ajeno que con una contraseña mala) y sin subdominio sigue como antes')

r = await cuenta('subdominio', { subdominio: 'san-angel-2' }, sanAngel.token)
assert.deepEqual([r.status, r.body.error, r.body.sugerencia], [409, 'Ese subdominio ya está en uso, elige otro.', 'san-angel-3'])
r = await cuenta('subdominio', { subdominio: 'colegio-san-angel' }, sanAngel.token)
assert.equal((r.body as unknown as SesionPublica).escuela.subdominio, 'colegio-san-angel')
assert.equal((await cuenta('escuela', undefined, undefined, '?subdominio=san-angel')).status, 404, 'la dirección anterior deja de funcionar')
assert.equal((await cuenta('escuela', undefined, undefined, '?subdominio=colegio-san-angel')).body.nombre, 'Colegio San Ángel')
assert.equal((await cuenta('subdominio', { subdominio: 'otra-cosa' })).status, 401, 'sin sesión no se cambia')
ok('Configuración: el administrador cambia el subdominio (único; la dirección anterior deja de funcionar)')

assert.equal(subdominioDeDireccion('san-angel.edugrid.mx', '?escuela=otra'), 'san-angel')
for (const h of ['edugrid.mx', 'www.edugrid.mx', 'app.edugrid.mx']) assert.equal(subdominioDeDireccion(h, '?escuela=otra'), null, h)
assert.equal(subdominioDeDireccion('edugrid-git-x.vercel.app', '?escuela=San-Angel'), 'san-angel')
assert.equal(subdominioDeDireccion('localhost', '', '#/?escuela=san-angel'), 'san-angel')
assert.equal(subdominioDeDireccion('localhost', ''), null)
ok('la app lee la escuela de *.edugrid.mx; ?escuela= solo fuera de edugrid.mx (localhost y vistas previas)')

// Migración 5 sobre una base que ya tenía escuelas: cada una recibe su subdominio (y demo queda «demo»)
const pg2 = new PGlite()
const ej2 = ejecutorPglite(pg2)
await ej2.consulta('create table "edugrid_migraciones" (version integer primary key, nombre text not null, aplicada timestamptz not null default now())')
for (const m of MIGRACIONES.filter((x) => x.version <= 4))
  await ej2.transaccion([...m.sql.map((text) => ({ text })), { text: 'insert into "edugrid_migraciones" (version, nombre) values ($1, $2)', params: [m.version, m.nombre] }])
for (const [id, min] of [['demo', 1], ['colegio-prueba-subdominio-a1b2c3', 2], ['colegio-prueba-subdominio-0f0f0f', 3], ['ab-123abc', 4]] as const)
  await ej2.consulta(`insert into "escuelas" (school_id, data, creada) values ($1, '{}'::jsonb, now() + make_interval(mins => $2))`, [id, min])
// Una base de antes del Mensaje 20 no tenía las tablas de recibos ni de depósitos: la migración 6 las crea.
// Ni las de roles del personal (Mensaje 22): la migración 7 las crea. Ni la de carreras (Mensaje 26): la 9. Ni push_subscriptions (Mensaje 28): la 10.
// Ni las llaves de Conekta ni la columna del proveedor de terminal (Mensaje 29): la 11.
// Las del campus virtual (Mensaje 47) ya las creó la 1 en esta base; la 18 les pone RLS e índices sin fallar.
await ej2.consulta('drop table "payment_receipts", "payment_reviews", "staff_roles", "role_assignments", "carreras"')
assert.deepEqual(await migrar(ej2), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28]) // la 21 no existe: el cotizador (PR #62) quedó en la 27
assert.equal((await ej2.consulta(`select count(*)::int as n from pg_class where relname in ('payment_receipts', 'payment_reviews', 'adjuntos', 'staff_roles', 'role_assignments', 'respaldo_config', 'respaldos', 'carreras', 'push_subscriptions', 'conekta_escuela', 'conekta_plataforma', 'monitoreo_escuelas', 'cursos', 'materiales_curso') and relrowsecurity and relforcerowsecurity`))[0]?.n, 14)
// La columna del proveedor de terminal sale sola del pago guardado (generada, opcional).
await ej2.consulta(`insert into "payments" (school_id, id, data) values ('demo', 'pg-m29', '{"id":"pg-m29","method":"tarjeta","terminalProveedor":"clip"}'::jsonb)`)
assert.equal((await ej2.consulta(`select terminal_proveedor from "payments" where id = 'pg-m29'`))[0]?.terminal_proveedor, 'clip')
const subs = Object.fromEntries((await ej2.consulta('select school_id, subdominio from "escuelas"')).map((f) => [f.school_id, f.subdominio]))
assert.deepEqual(subs, { demo: 'demo', 'colegio-prueba-subdominio-a1b2c3': 'colegio-prueba-subdominio', 'colegio-prueba-subdominio-0f0f0f': 'colegio-prueba-subdominio-2', 'ab-123abc': 'ab-escuela' })
await pg2.close()
ok('migración 5: las escuelas que ya existían reciben subdominio desde su school_id (-2 si choca) y demo queda «demo»')

// ── Mensaje 23: aceptación de términos y reCAPTCHA ──
const aceptacionesDe = async (escuela: string) =>
  ((await ejecutor.consulta(`select data->'aceptacionesTerminos' as a from "escuelas" where school_id = $1`, [escuela]))[0]?.a ?? {}) as Record<string, { at: string; version: string; correo: string; origen: string }>
const cuantasEscuelas = async () => Number((await ejecutor.consulta('select count(*)::int as n from "escuelas"'))[0]?.n)

const sinTerminos = { ...registro('Colegio Términos DEMO', 'dir@terminos.example.com'), aceptaTerminos: undefined }
let escuelasAntes = await cuantasEscuelas()
for (const flag of [undefined, false, 'true', 1]) {
  r = await cuenta('registro', { ...sinTerminos, aceptaTerminos: flag })
  assert.equal(r.status, 400, `aceptaTerminos=${String(flag)}`)
  assert.match(String(r.body.error), /términos y condiciones y el aviso de privacidad/)
}
assert.equal(await cuantasEscuelas(), escuelasAntes, 'sin aceptar no se crea ninguna escuela')
r = await cuenta('registro', registro('Colegio Términos DEMO', 'dir@terminos.example.com'))
assert.equal(r.status, 201)
const terminos = r.body as unknown as SesionPublica
const acepto = Object.values(await aceptacionesDe(terminos.escuela.id))
assert.equal(acepto.length, 1)
assert.deepEqual({ ...acepto[0], at: undefined }, { at: undefined, version: TERMINOS_VERSION, correo: 'dir@terminos.example.com', origen: 'registro' })
assert.equal(acepto[0]!.at, new Date(reloj).toISOString())
// La aceptación no viaja al navegador ni se puede cambiar con una operación «meta».
assert.equal('aceptacionesTerminos' in (await datos(terminos.token)).body.meta, false)
assert.equal((await datos(terminos.token, { op: 'meta', cambios: { aceptacionesTerminos: { falso: 1 } }, quitar: ['aceptacionesTerminos'] })).status, 200)
assert.deepEqual(Object.values(await aceptacionesDe(terminos.escuela.id)), acepto)
ok('Mensaje 23: el registro sin aceptar los términos se rechaza (400) y la aceptación queda guardada con fecha y versión')

await datos(terminos.token, { op: 'insert', tabla: 'teachers', filas: [{ id: 't-term', firstName: 'Tere', lastName: 'Mina', email: 'tere@terminos.example.com', phone: '', specialty: 'Español', active: true }] })
r = await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-term', correo: 'tere@terminos.example.com', nombre: 'Tere Mina' }] }, terminos.token)
const tokTere = decodeURIComponent((r.body.resultados as ResultadoInvitacion[])[0]!.liga!.split('/invitacion/')[1]!)
r = await cuenta('aceptar', { token: tokTere, contrasena: 'Docente-2026' })
assert.equal(r.status, 400)
assert.match(String(r.body.error), /términos/)
assert.equal(((await cuenta('invitacion', undefined, undefined, `?token=${encodeURIComponent(tokTere)}`)).body as unknown as InvitacionPublica).estado, 'vigente', 'la invitación sigue sin usar')
r = await cuenta('aceptar', { token: tokTere, contrasena: 'Docente-2026', aceptaTerminos: true })
assert.equal(r.status, 200)
const tere = r.body as unknown as SesionPublica
const aceptTere = (await aceptacionesDe(terminos.escuela.id))[tere.usuario.id]
assert.equal(aceptTere?.origen, 'invitacion')
assert.equal(aceptTere?.version, TERMINOS_VERSION)
assert.equal(Object.keys(await aceptacionesDe(terminos.escuela.id)).length, 2, 'la aceptación del administrador se conserva')
ok('Mensaje 23: al crear cuenta desde una invitación se exigen los términos y se guarda la aceptación de esa cuenta')

// reCAPTCHA: sin RECAPTCHA_SECRET es demo; con él se pregunta a Google (aquí simulado) y se exige score >= 0.5.
assert.ok(recaptchaDe({}) instanceof RecaptchaDemo)
assert.ok(recaptchaDe({ RECAPTCHA_SECRET: 'secreto-de-prueba' }) instanceof RecaptchaGoogle)
const preguntas: URLSearchParams[] = []
const googleFalso: typeof fetch = async (url, init) => {
  assert.equal(String(url), URL_SITEVERIFY)
  assert.equal(init?.method, 'POST')
  const q = new URLSearchParams(String(init?.body))
  preguntas.push(q)
  const tok = q.get('response') ?? ''
  const resp = tok.startsWith('bueno') ? { success: true, score: 0.9 } : tok.startsWith('bajo') ? { success: true, score: 0.3 } : { success: false, 'error-codes': ['invalid-input-response'] }
  return new Response(JSON.stringify(resp), { headers: { 'content-type': 'application/json' } })
}
entorno.recaptcha = new RecaptchaGoogle('secreto-de-prueba', googleFalso)
escuelasAntes = await cuantasEscuelas()
const conCaptcha = registro('Colegio Captcha DEMO', 'dir@captcha.example.com')
for (const tok of [undefined, null, 'bajo-0000000000', 'malo-0000000000']) {
  r = await cuenta('registro', { ...conCaptcha, recaptcha: tok })
  assert.equal(r.status, 400, `token ${String(tok)}`)
  assert.match(String(r.body.error), /reCAPTCHA/)
}
assert.equal(preguntas.length, 2, 'sin token ni siquiera se pregunta a Google')
assert.equal(preguntas[0]!.get('secret'), 'secreto-de-prueba')
assert.equal(await cuantasEscuelas(), escuelasAntes, 'sin captcha válido no se crea nada')
r = await cuenta('registro', { ...conCaptcha, recaptcha: 'bueno-0000000000' })
assert.equal(r.status, 201)
const captcha = r.body as unknown as SesionPublica
await datos(captcha.token, { op: 'insert', tabla: 'teachers', filas: [{ id: 't-cap', firstName: 'Caro', lastName: 'Pecha', email: 'caro@captcha.example.com', phone: '', specialty: 'Arte', active: true }] })
r = await cuenta('invitar', { personas: [{ tipo: 'docente', referencia: 't-cap', correo: 'caro@captcha.example.com', nombre: 'Caro Pecha' }] }, captcha.token)
const tokCaro = decodeURIComponent((r.body.resultados as ResultadoInvitacion[])[0]!.liga!.split('/invitacion/')[1]!)
assert.equal((await cuenta('aceptar', { token: tokCaro, contrasena: 'Docente-2026', aceptaTerminos: true })).status, 400, 'aceptar también exige el token')
assert.equal((await cuenta('aceptar', { token: tokCaro, contrasena: 'Docente-2026', aceptaTerminos: true, recaptcha: 'bueno-1111111111' })).status, 200)
entorno.recaptcha = undefined
ok('Mensaje 23: con RECAPTCHA_SECRET, registro y aceptar exigen token válido (success y score >= 0.5) antes de crear nada; sin llave es modo demo')

console.log(`\n${pasos} comprobaciones de cuentas correctas.`)
await pg.close()
