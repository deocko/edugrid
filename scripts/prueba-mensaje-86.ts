// Mensaje 86 — destinos de las tarjetas: sobre la semilla, para cada perfil, producto y plantilla de rol del personal:
//   1. cada tarea, aviso, grupo y pago visible tiene una liga que abre justo ese registro y que el perfil puede abrir;
//   2. `puedeIr` dice lo mismo que las rutas de App.tsx (perfil, producto y rol del personal);
//   3. «Volver» sin pantalla anterior siempre lleva a una pantalla que el perfil puede abrir, nunca a sí misma;
//   4. el buscador y las notificaciones abren el registro, no la lista;
//   5. en el código no hay tarjetas falsas: `cursor-pointer` u `onClick` solo en controles.
// Uso: npm run prueba:destinos
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import type { Role, Session } from '../src/data/types'
import { indiceBusqueda } from '../src/lib/buscador'
import { cursosVisibles, tareasDelCurso } from '../src/lib/campus'
import { datosDemo, type SemillaDemo } from '../src/lib/demoCampus'
import { ligaNotificacion, puedeIr, rutaAviso, rutaGrupo, rutaPago, rutaSuperior, rutaTarea } from '../src/lib/destinos'
import { panelEs } from '../src/lib/idiomaPanel'
import { PRODUCTOS } from '../src/lib/productos'
import { PLANTILLAS } from '../src/lib/roles'
import { visibleAnnouncements, visibleGroups, visibleStudents } from '../src/lib/scope'
import { homeFor, hubFor, navFor } from '../src/layout/nav'

const ok = (m: string) => console.log(`✓ M86 ${m}`)
const semilla = JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as SemillaDemo
const db = datosDemo(semilla, true, semilla)
const QUIEN: Record<Role, string> = { admin: 'adm1', docente: 't14', familia: 'tu0', alumno: 'al1' }
const ROLES = Object.keys(QUIEN) as Role[]
const sesion = (role: Role, extra: Partial<Session> = {}): Session => ({ role, personId: QUIEN[role], name: 'Prueba', producto: 'ambos', campusDemo: true, ...extra }) as Session

// Rutas de App.tsx: lo que se abre, según el código del enrutador.
const app = readFileSync('src/App.tsx', 'utf8')
const rutas = [...app.matchAll(/<Route path="([^"]+)" element=\{(?:<RequireRole roles=\{\[([^\]]+)\]\}>)?/g)].map((m) => ({
  re: new RegExp(`^${m[1]!.replace('*', '.*').replace(/:[^/]+/g, '[^/]+')}$`),
  path: m[1]!,
  roles: m[2] ? (m[2].match(/\w+/g) as Role[]) : null,
}))
const existe = (liga: string, role: Role) => rutas.some((r) => r.path !== '*' && !r.path.startsWith('/modulo/:') && r.re.test(liga.split('?')[0]!) && (!r.roles || r.roles.includes(role)))
const abre = (s: Session, liga: string, que: string) => {
  assert.ok(existe(liga, s.role), `${s.role}: ${que} → ${liga} no es una ruta de su perfil`)
  assert.ok(puedeIr(s, liga), `${s.role}: ${que} → ${liga} no permitido`)
}

let ligas = 0
const contar = (...a: Parameters<typeof abre>) => {
  abre(...a)
  ligas++
}
for (const role of ROLES) {
  const s = sesion(role)
  const grupos = new Set(visibleStudents(db, s).map((x) => x.groupId))
  for (const h of db.homework.filter((x) => (role === 'docente' ? x.teacherId === s.personId : grupos.has(x.groupId)))) {
    const hijo = role === 'familia' ? visibleStudents(db, s).find((x) => x.groupId === h.groupId)!.id : undefined
    const liga = rutaTarea(s, h, hijo)
    abre(s, liga, `tarea ${h.id}`)
    assert.ok(liga.includes(h.id), `${role}: la liga de la tarea ${h.id} no abre esa tarea: ${liga}`)
    ligas++
  }
  for (const c of cursosVisibles(db, s)) for (const h of tareasDelCurso(db, c.id)) assert.ok(rutaTarea(s, h, 'al1').startsWith(`/modulo/campus/curso/${c.id}/tarea/${h.id}`), `${role}: tarea del campus`)
  for (const a of visibleAnnouncements(db, s)) contar(s, rutaAviso(a.id), 'aviso')
  if (role === 'admin' || role === 'docente') for (const g of visibleGroups(db, s)) contar(s, rutaGrupo(g.id), 'grupo')
  if (role !== 'docente') for (const p of db.payments) contar(s, rutaPago(db, p), 'pago')
}
ok(`1. ${ligas} tareas, avisos, grupos y pagos abren su registro en los 4 perfiles`)

for (const role of ROLES)
  for (const producto of PRODUCTOS) {
    const s = sesion(role, { producto })
    for (const i of [...navFor(s), ...hubFor(s).items]) abre(s, i.to, 'menú')
    abre(s, homeFor(s), 'inicio')
  }
assert.ok(!puedeIr(sesion('docente'), '/pagos/estado/al1'))
assert.ok(!puedeIr(sesion('alumno'), '/grupos/g1'))
assert.ok(!puedeIr(sesion('familia'), '/alumnos/al1'))
assert.ok(!puedeIr(sesion('admin', { producto: 'base' }), '/modulo/campus/curso/x'))
assert.ok(!puedeIr(sesion('admin', { producto: 'campus' }), '/pagos'))
assert.equal(rutaTarea(sesion('alumno', { producto: 'base' }), { id: 'x', courseId: 'c' }), '/alumno/tareas/x')
for (const [id, p] of Object.entries(PLANTILLAS)) {
  const s = sesion('admin', { permisos: p.permisos })
  assert.equal(puedeIr(s, '/grupos/g1'), !!p.permisos.estructura, `rol ${id}: grupo`)
  assert.equal(puedeIr(s, '/pagos?vista=recibidos'), !!p.permisos.pagos, `rol ${id}: pagos`)
  assert.equal(puedeIr(s, '/avisos/x'), !!p.permisos.avisos, `rol ${id}: avisos`)
  assert.equal(puedeIr(s, '/admin/respaldo'), false, `rol ${id}: respaldo`)
}
ok('2. los permisos de cada tarjeta son los de las rutas (perfiles, productos y roles del personal)')

const quienes = [...ROLES.flatMap((r) => PRODUCTOS.map((producto) => sesion(r, { producto }))), ...Object.values(PLANTILLAS).map((p) => sesion('admin', { permisos: p.permisos }))]
for (const s of quienes)
  for (const { path } of rutas) {
    const actual = path.replace(/:[^/]+/g, 'x')
    if (path === '*' || !puedeIr(s, actual)) continue
    const superior = rutaSuperior(s, actual)
    assert.ok(puedeIr(s, superior) || superior === '/perfil', `${s.role}: «Volver» de ${actual} → ${superior}`)
    if (actual !== homeFor(s)) assert.notEqual(superior, actual, `${s.role}: «Volver» de ${actual} no se mueve`)
  }
ok('3. «Volver» siempre tiene a dónde ir en las pantallas de cada perfil')

for (const role of ROLES) {
  const s = sesion(role)
  for (const r of indiceBusqueda(db, s, panelEs.buscador)) {
    abre(s, r.to, `buscador «${r.titulo}»`)
    if (r.tipo === 'avisos') assert.equal(r.to, rutaAviso(r.id.slice(3)))
    if (role === 'admin' && ['familias', 'docentes', 'clases'].includes(r.tipo)) assert.match(r.to, /\?(familia|docente|grupo)=/)
  }
}
assert.equal(ligaNotificacion('/avisos?aviso=av1'), '/avisos/av1')
assert.equal(ligaNotificacion('/familia/chat?c=1'), '/familia/chat?c=1')
for (const n of db.notifications) {
  const role = n.userKey.split(':')[0] as Role
  if (ROLES.includes(role)) abre(sesion(role), ligaNotificacion(n.link), 'notificación')
}
ok('4. el buscador y las notificaciones abren el registro exacto')

const archivos = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? archivos(`${dir}/${e.name}`) : e.name.endsWith('.tsx') ? [`${dir}/${e.name}`] : []))
const falsas: string[] = []
for (const f of archivos('src')) {
  // Quita las funciones flecha para que su «>» no cierre la etiqueta antes de tiempo.
  const codigo = readFileSync(f, 'utf8').replace(/=>/g, '  ')
  for (const m of codigo.matchAll(/<(div|li|p|span|tr|td|article|section|ul|h[1-6])\b[^>]*>/g)) {
    if (/role="(option|presentation)"/.test(m[0])) continue
    if (/\bonClick=/.test(m[0]) || /\bcursor-pointer\b/.test(m[0])) falsas.push(`${f}: ${m[0].replace(/\s+/g, ' ').slice(0, 110)}`)
  }
}
assert.deepEqual(falsas, [], 'elementos que parecen tocables sin ser enlace ni botón')
ok('5. sin tarjetas falsas en el código')
