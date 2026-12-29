/**
 * Mensaje 88 — «Modo sencillo», sin navegador. Corre dentro de `npm run prueba:api`:
 *   1. los botones esenciales de cada perfil, producto y plantilla de rol son los acordados y todos se pueden abrir;
 *   2. manda lo elegido en el dispositivo; sin elección, lo guardado en la ficha;
 *   3. con la API real (PGlite), dirección, docente, familia y estudiante guardan la elección en su propia ficha y la
 *      vuelven a leer, sin tocar el resto de la ficha.
 * Todos los datos son de prueba.
 */
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { enEscuela, insertarFilas } from '../api/_lib/servicio'
import { manejarCuenta, manejarDatos, type Entorno } from '../api/_lib/http'
import type { ResultadoInvitacion, SesionPublica } from '../src/data/cuentaTipos'
import type { Database, Role, Session } from '../src/data/types'
import { barraSencilla, navFor } from '../src/layout/nav'
import { puedeIr } from '../src/lib/destinos'
import { esencialesDe } from '../src/lib/esenciales'
import { textosDe } from '../src/lib/idioma'
import { modoElegido, nombreDePila } from '../src/lib/modoSencillo'
import { PRODUCTOS } from '../src/lib/productos'
import { PLANTILLAS } from '../src/lib/roles'
import { visibleStudents } from '../src/lib/scope'
import { ejecutorPglite } from '../servidor/pglite'

const log = console.log
console.log = (...a: unknown[]) => (String(a[0]).startsWith('[edugrid-correo') ? undefined : log(...a))
const ok = (m: string) => log(`✓ M88 ${m}`)
const db = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database
const QUIEN: Record<Role, string> = { admin: 'adm1', docente: 't14', familia: 'tu0', alumno: 'al1' }
const sesion = (role: Role, extra: Partial<Session> = {}) => ({ role, personId: QUIEN[role], name: 'Prueba', producto: 'base', ...extra }) as Session

// ── 1. Botones esenciales.
const ACORDADOS: Record<Role, string[]> = {
  admin: ['escanearQr', 'alumnado', 'pagos', 'avisos', 'grupos'],
  docente: ['misGrupos', 'asistencia', 'tareas', 'avisos', 'escanearQr'],
  familia: ['credencialQr', 'pagos', 'avisos', 'calificaciones', 'asistencia'],
  alumno: ['misTareas', 'misClases', 'avisos', 'calificaciones', 'miCredencialQr'],
}
for (const role of Object.keys(QUIEN) as Role[]) {
  const s = sesion(role)
  const lista = esencialesDe(db, s)
  assert.deepEqual([...new Set(lista.map((e) => e.id))], ACORDADOS[role], role)
  if (role === 'familia') for (const k of visibleStudents(db, s)) assert.equal(lista.filter((e) => e.to?.includes(`/hijo/${k.id}?`)).length, 2, `${k.firstName}: sus calificaciones y su asistencia`)
  for (const producto of PRODUCTOS) for (const e of esencialesDe(db, sesion(role, { producto }))) assert.ok(!e.to || puedeIr(sesion(role, { producto }), e.to), `${role} ${producto}: ${e.id}`)
}
for (const { nombre, permisos } of Object.values(PLANTILLAS)) {
  const s = sesion('admin', { permisos })
  for (const e of esencialesDe(db, s)) assert.ok(puedeIr(s, e.to!), `${nombre}: ${e.id}`)
  const menu = navFor(s, textosDe('es').panel).map((i) => i.to)
  for (const i of barraSencilla(s, textosDe('es').panel)) assert.ok(menu.includes(i.to), `${nombre}: la barra ofrece ${i.to} sin permiso`)
}
ok(`los botones esenciales de los 4 perfiles son los acordados; en ${PRODUCTOS.length} productos y ${Object.keys(PLANTILLAS).length} plantillas de rol, ninguno da un permiso nuevo`)

// ── 2. Qué elección manda.
assert.equal(modoElegido(null, undefined), false, 'sin elegir: la vista de siempre')
assert.equal(modoElegido(null, true), true)
assert.equal(modoElegido(false, true), false)
assert.equal(modoElegido(true, false), true)
assert.equal(nombreDePila('Mtra. Patricia Ruiz'), 'Patricia')
assert.equal(nombreDePila('Laura Ortega'), 'Laura')
ok('manda lo elegido en el dispositivo; sin elección, lo de la ficha; sin nada, la vista de siempre')

// ── 3. La ficha, con la API real.
const pg = new PGlite()
const ejecutor = ejecutorPglite(pg)
const entorno: Entorno = { ejecutor: () => ejecutor, semilla: () => db, variables: { EDUGRID_SIMULAR_PRUEBA: 'si' }, ahora: () => new Date('2026-12-26T16:00:00Z') }
const pedir = async <T,>(manejar: typeof manejarDatos, ruta: string, token?: string, cuerpo?: unknown) => {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const r = await manejar(new Request(`https://edugrid.test/api/${ruta}`, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) }), entorno)
  return { status: r.status, body: (await r.json()) as T }
}
const alta = await pedir<SesionPublica>(manejarCuenta, 'cuenta/registro', undefined, { producto: 'base', escuela: { nombre: 'Colegio M88 (prueba)', niveles: ['primaria'], correoContacto: 'contacto@m88.example.com' }, admin: { nombre: 'Dirección M88', correo: 'dir@m88.example.com', contrasena: 'Sencillo-2026' }, aceptaTerminos: true })
assert.equal(alta.status, 201, JSON.stringify(alta.body))
const dir = alta.body
await enEscuela(ejecutor, dir.escuela.id, [
  insertarFilas(dir.escuela.id, 'teachers', [{ id: 't-1', firstName: 'Ana', lastName: 'Prueba', email: 'ana@m88.example.com', phone: '', specialty: '', active: true }]),
  insertarFilas(dir.escuela.id, 'guardians', [{ id: 'tu-1', firstName: 'Marta', lastName: 'Prueba', relation: 'Madre', email: '', phone: '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: null }]),
  insertarFilas(dir.escuela.id, 'students', [{ id: 'al-1', firstName: 'Regina', lastName: 'Prueba', birthDate: '2019-05-01', curp: '', groupId: 'gr-primaria-1A', guardianIds: ['tu-1'], enrollmentId: 'M-1', status: 'activo', createdAt: '2026-08-24T12:00:00Z', qrCode: 'qr-m88' }]),
])
const entrar = async (tipo: string, referencia: string) => {
  const inv = await pedir<{ resultados: ResultadoInvitacion[] }>(manejarCuenta, 'cuenta/invitar', dir.token, { personas: [{ tipo, referencia, correo: `${tipo}@m88.example.com`, nombre: tipo }] })
  const liga = inv.body.resultados[0]!.liga!
  const r = await pedir<SesionPublica>(manejarCuenta, 'cuenta/aceptar', undefined, { token: decodeURIComponent(liga.split('/invitacion/')[1]!), contrasena: 'Sencillo-2026', aceptaTerminos: true })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return r.body.token
}
const leer = async (token: string) => (await pedir<Database>(manejarDatos, 'datos', token)).body
const idDir = (await leer(dir.token)).staff[0]!.id
const personas = [
  ['staff', idDir, dir.token],
  ['teachers', 't-1', await entrar('docente', 't-1')],
  ['guardians', 'tu-1', await entrar('familia', 'tu-1')],
  ['students', 'al-1', await entrar('alumno', 'al-1')],
] as const
const guardar = (token: string, tabla: string, id: string, modoSencillo: boolean) => pedir(manejarDatos, 'datos', token, { op: 'update', tabla, id, cambios: { modoSencillo } })
for (const [tabla, id, token] of personas)
  for (const valor of [true, false]) {
    const r = await guardar(token, tabla, id, valor)
    assert.equal(r.status, 200, `${tabla}: ${JSON.stringify(r.body).slice(0, 200)}`)
    const fila = (await leer(token))[tabla].find((x) => x.id === id) as { modoSencillo?: boolean; firstName?: string }
    assert.equal(fila.modoSencillo, valor, `${tabla}: se vuelve a leer`)
    if (tabla !== 'staff') assert.ok(fila.firstName, `${tabla}: el resto de la ficha sigue`)
  }
ok('dirección, docente, familia y estudiante guardan su elección en su propia ficha y la vuelven a leer')
await pg.close()
