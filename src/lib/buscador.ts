// Mensaje 32: buscador global de la barra superior. Busca en el navegador, sobre los datos de la escuela que la
// sesión ya tiene descargados (sin servidor nuevo). Cada resultado enlaza a una página que ya existe y solo
// aparecen los tipos que el perfil puede abrir: la dirección y el personal con rol según `puedeAbrir`
// (el servidor además ya les filtró los datos), y docente, familia y alumno solo lo suyo (`visibleStudents`, etc.).
import { rutaPermitida } from './productos'
import type { Database, Role, Session } from '../data/types'
import type { TipoBusqueda } from './idiomaPanel'
import type { Textos } from './idioma'
import { formatMoney } from './format'
import { groupLabel, subjectName, teacherGroupIds, teacherName, visibleAnnouncements, visibleStudents } from './scope'
import { puedeAbrir } from './roles'
import { rutaAviso } from './destinos'
import { tr } from './traductor'

export type { TipoBusqueda }

export interface Resultado {
  id: string
  tipo: TipoBusqueda
  titulo: string
  detalle: string
  to: string
  /** Texto donde se busca, ya normalizado (minúsculas, sin acentos). */
  texto: string
}

export const TIPOS: TipoBusqueda[] = ['alumnos', 'familias', 'docentes', 'pagos', 'avisos', 'clases']

/** Minúsculas y sin acentos: «Méndez» se encuentra escribiendo «mendez». */
export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Ruta que abre cada tipo en cada perfil (null = el perfil no tiene esa sección). */
const PAGINA: Record<Role, Partial<Record<TipoBusqueda, string>>> = {
  admin: { alumnos: '/admin/alumnos', familias: '/admin/familias', docentes: '/admin/docentes', pagos: '/pagos', avisos: '/avisos', clases: '/admin/clases' },
  docente: { alumnos: '/alumnos/', avisos: '/avisos', clases: '/docente/horario' },
  familia: { alumnos: '/familia', pagos: '/familia/pagos', avisos: '/avisos', clases: '/familia' },
  alumno: { pagos: '/alumno/pagos', avisos: '/avisos', clases: '/alumno/horario' },
}

/** Tipos que el perfil puede buscar: solo los de secciones que puede abrir. */
export const tiposPara = (session: Pick<Session, 'role' | 'permisos' | 'producto'>): TipoBusqueda[] =>
  TIPOS.filter((t) => {
    const ruta = PAGINA[session.role][t]
    // Mensaje 48: con solo campus el buscador no ofrece alumnado, pagos ni nada de gestión.
    return !!ruta && puedeAbrir(session.permisos, ruta) && rutaPermitida(session.producto, ruta)
  })

type TextosBuscador = Textos['panel']['buscador']

/** Índice de lo que el perfil puede ver, con su enlace. */
export function indiceBusqueda(db: Database, session: Session, tx: TextosBuscador): Resultado[] {
  const tipos = new Set(tiposPara(session))
  const out: Resultado[] = []
  const add = (r: Omit<Resultado, 'texto'>, extra: string[] = []) => {
    // Mensaje 117: con la app en inglés se encuentra por lo que se lee en pantalla y también por el texto en español.
    const enPantalla = [tr(r.titulo), tr(r.detalle)].filter((x) => x !== r.titulo && x !== r.detalle)
    out.push({ ...r, texto: normalizar([r.titulo, r.detalle, ...enPantalla, ...extra].join(' ')) })
  }
  const rol = session.role
  // Alumnos que el perfil puede ver (la dirección todos; docente sus grupos; familia sus hijos; alumno solo él).
  const alumnos = rol === 'admin' ? db.students : visibleStudents(db, session)
  const nombre = (id: string) => {
    const s = db.students.find((x) => x.id === id)
    return s ? `${s.firstName} ${s.lastName}` : ''
  }

  if (tipos.has('alumnos'))
    for (const s of alumnos)
      add(
        { id: `al-${s.id}`, tipo: 'alumnos', titulo: `${s.firstName} ${s.lastName}`, detalle: `${groupLabel(db, s.groupId)} · ${tx.matricula(s.enrollmentId)}`, to: rol === 'familia' ? `/familia/hijo/${s.id}` : `/alumnos/${s.id}` },
        [rol === 'admin' ? s.curp : ''],
      )

  if (tipos.has('familias'))
    for (const g of db.guardians) {
      const hijos = db.students.filter((s) => s.guardianIds.includes(g.id))
      add({ id: `fa-${g.id}`, tipo: 'familias', titulo: `${g.firstName} ${g.lastName}`, detalle: `${g.relation} · ${tx.alumnosACargo(hijos.length)}`, to: `/admin/familias?familia=${g.id}` }, [g.email, g.phone, ...hijos.map((h) => `${h.firstName} ${h.lastName}`)])
    }

  if (tipos.has('docentes'))
    for (const d of db.teachers) add({ id: `do-${d.id}`, tipo: 'docentes', titulo: `${d.firstName} ${d.lastName}`, detalle: d.specialty || d.email, to: `/admin/docentes?docente=${d.id}` }, [d.email])

  if (tipos.has('pagos')) {
    const ids = new Set(alumnos.map((s) => s.id))
    for (const p of db.payments) {
      if (rol !== 'admin' && !ids.has(p.studentId)) continue
      const recibo = db.paymentReceipts.find((r) => r.paymentId === p.id)
      const cargo = db.charges.find((c) => c.id === p.chargeId)
      const quien = nombre(p.studentId)
      const partes = [formatMoney(p.amount), p.paidAt.slice(0, 10), recibo ? tx.folio(recibo.folio) : p.reference ? tx.referencia(p.reference) : '', p.cancelledAt ? tx.cancelado : ''].filter(Boolean)
      const lista = rol === 'admin' ? `/pagos?alumno=${p.studentId}` : rol === 'familia' ? '/familia/pagos' : '/alumno/pagos'
      add({ id: `pa-${p.id}`, tipo: 'pagos', titulo: `${cargo?.description ?? tx.deAlumno(quien)} · ${quien}`, detalle: partes.join(' · '), to: recibo ? `/pagos/recibo/${recibo.id}` : lista }, [recibo?.folio ?? '', p.reference])
    }
  }

  if (tipos.has('avisos'))
    for (const a of visibleAnnouncements(db, session)) add({ id: `av-${a.id}`, tipo: 'avisos', titulo: a.title, detalle: `${a.authorName} · ${a.createdAt.slice(0, 10)}`, to: rutaAviso(a.id) })

  if (tipos.has('clases')) {
    // Una entrada por materia y grupo (no por cada hora del horario).
    const grupos =
      rol === 'admin' ? null : rol === 'docente' ? teacherGroupIds(db, session.personId) : new Set(alumnos.map((s) => s.groupId))
    const vistos = new Set<string>()
    for (const c of db.schedule) {
      if (grupos && !grupos.has(c.groupId) && !(rol === 'docente' && c.teacherId === session.personId)) continue
      const k = `${c.groupId}|${c.subjectId}`
      if (vistos.has(k)) continue
      vistos.add(k)
      const hijo = rol === 'familia' ? alumnos.find((s) => s.groupId === c.groupId) : undefined
      const to = rol === 'admin' ? `/admin/clases?grupo=${c.groupId}` : rol === 'docente' ? '/docente/horario' : rol === 'alumno' ? '/alumno/horario' : `/familia/hijo/${hijo?.id ?? ''}?vista=horario`
      add({ id: `cl-${k}`, tipo: 'clases', titulo: `${subjectName(db, c.subjectId)} · ${groupLabel(db, c.groupId)}`, detalle: tx.imparte(teacherName(db, c.teacherId)), to })
    }
  }
  return out
}

/** Resultados que contienen todas las palabras escritas; con filtro, solo ese tipo. */
export function buscar(indice: Resultado[], q: string, filtro: TipoBusqueda | null, max = 200): Resultado[] {
  const palabras = normalizar(q).split(/\s+/).filter(Boolean)
  if (!palabras.length) return []
  const out: Resultado[] = []
  for (const r of indice) {
    if (filtro && r.tipo !== filtro) continue
    if (palabras.every((p) => r.texto.includes(p))) out.push(r)
  }
  // Primero los que empiezan con lo escrito en el título; el orden por tipo lo da TIPOS.
  const empieza = (r: Resultado) => (normalizar(r.titulo).startsWith(palabras[0] ?? '') ? 0 : 1)
  return out.sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || empieza(a) - empieza(b)).slice(0, max)
}
