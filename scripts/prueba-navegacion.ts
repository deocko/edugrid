// Mensaje 32: el menú agrupado solo reagrupa; no da ni quita acceso.
// Para cada perfil, cada plantilla de rol del personal y combinaciones de permisos al azar comprueba que:
// - las opciones de los grupos son exactamente las de `navFor` (mismo filtrado por `puedeAbrir`), sin repetir;
// - ningún grupo queda vacío;
// - la barra inferior solo tiene secciones del menú y hasta 4;
// - el buscador solo ofrece tipos de secciones que el perfil puede abrir.
// Uso: npx esbuild scripts/prueba-navegacion.ts --bundle --platform=node --format=esm --outfile=node_modules/.tmp/prueba-navegacion.mjs && node node_modules/.tmp/prueba-navegacion.mjs
import { barFor, navFor, navGroupsFor } from '../src/layout/nav'
import { AREAS, PLANTILLAS, puedeAbrir, type Nivel, type Permisos } from '../src/lib/roles'
import { tiposPara } from '../src/lib/buscador'
import { textosDe } from '../src/lib/idioma'
import type { Role } from '../src/data/types'

let fallas = 0
const check = (ok: boolean, m: string) => {
  if (!ok) {
    fallas++
    console.error(`✗ ${m}`)
  }
}

const RUTA_TIPO = { alumnos: '/admin/alumnos', familias: '/admin/familias', docentes: '/admin/docentes', pagos: '/pagos', avisos: '/avisos', clases: '/admin/clases' } as const

const revisar = (who: { role: Role; permisos?: Permisos }, nombre: string) => {
  for (const idioma of ['es', 'en'] as const) {
    const tx = textosDe(idioma).panel
    const items = navFor(who, tx).map((i) => i.to)
    const grupos = navGroupsFor(who, tx)
    const enGrupos = grupos.flatMap((g) => g.items.map((i) => i.to))
    check(enGrupos.length === new Set(enGrupos).size, `${nombre}: opción repetida en los grupos`)
    check(JSON.stringify([...enGrupos].sort()) === JSON.stringify([...items].sort()), `${nombre} (${idioma}): grupos ${enGrupos.join(',')} ≠ menú ${items.join(',')}`)
    check(grupos.every((g) => g.items.length > 0), `${nombre}: grupo vacío`)
    check(grupos.every((g) => !!g.label), `${nombre} (${idioma}): grupo sin nombre`)
    const barra = barFor(who, tx).map((i) => i.to)
    check(barra.length <= 4 && barra.every((r) => items.includes(r)), `${nombre}: barra inferior ${barra.join(',')}`)
  }
  if (who.role === 'admin') for (const t of tiposPara(who)) check(puedeAbrir(who.permisos, RUTA_TIPO[t]), `${nombre}: el buscador ofrece ${t} sin permiso`)
}

// Los cuatro perfiles completos.
const ESPERADO: Record<Role, string[]> = {
  admin: ['inicio', 'comunidad', 'academica', 'comunicacionAgenda', 'finanzas', 'controlAcceso', 'sistema'],
  docente: ['inicio', 'jornada', 'gestion', 'comunicacion', 'actualizaciones'],
  familia: ['hijos', 'accesoEscolar', 'comunicacionEscolar', 'agenda', 'finanzasFamiliares'],
  alumno: ['inicio', 'actividades', 'comunicacionEscolar', 'identidad', 'finanzas'],
}
for (const role of Object.keys(ESPERADO) as Role[]) {
  revisar({ role }, role)
  check(JSON.stringify(navGroupsFor({ role }).map((g) => g.id)) === JSON.stringify(ESPERADO[role]), `${role}: grupos ${navGroupsFor({ role }).map((g) => g.id).join(',')}`)
}
check(JSON.stringify(tiposPara({ role: 'docente' })) === JSON.stringify(['alumnos', 'avisos', 'clases']), 'docente: tipos del buscador')
check(!tiposPara({ role: 'docente' }).includes('pagos'), 'docente: no busca pagos')

// Plantillas del personal con rol.
for (const [id, p] of Object.entries(PLANTILLAS)) revisar({ role: 'admin', permisos: p.permisos }, `rol ${id}`)
const caja = navGroupsFor({ role: 'admin', permisos: PLANTILLAS.caja.permisos }).map((g) => g.id)
check(JSON.stringify(caja) === JSON.stringify(['finanzas', 'sistema']), `Caja ve ${caja.join(',')}`)
check(JSON.stringify(tiposPara({ role: 'admin', permisos: PLANTILLAS.caja.permisos })) === JSON.stringify(['pagos']), 'Caja: el buscador solo ofrece pagos')

// Combinaciones al azar (semilla fija).
let semilla = 32
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
const NIVELES: Nivel[] = ['ninguno', 'lectura', 'total']
for (let i = 0; i < 400; i++) {
  const permisos: Permisos = {}
  for (const a of AREAS) permisos[a] = NIVELES[Math.floor(azar() * 3)]
  revisar({ role: 'admin', permisos }, `permisos al azar #${i}`)
}

if (fallas) {
  console.error(`\n${fallas} fallas`)
  process.exit(1)
}
console.log('✓ Menú agrupado: mismas secciones que el menú en los 4 perfiles, 5 plantillas y 400 combinaciones de permisos; sin grupos vacíos; ES y EN')
