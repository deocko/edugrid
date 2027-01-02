/**
 * Alcance de cada perfil fijo (docente, familia y alumnado) en /api/datos. Es la matriz de src/lib/permissions.ts
 * aplicada en el servidor: qué filas recibe cada perfil y qué cambios puede guardar.
 *   - La dirección y el personal con rol no pasan por aquí: sus reglas están en roles.ts.
 *   - Consultas: `ALCANCE` tiene una regla por tabla, y TypeScript exige una para cada tabla nueva. Si una tabla no le
 *     toca a un perfil, le llega vacía (misma forma).
 *   - Cambios: solo los que la app hace con ese perfil, revisando la fila guardada y la que queda. Lo demás se rechaza.
 * Una pantalla que empiece a leer o guardar algo nuevo con uno de estos perfiles necesita su regla en este archivo.
 */
import type { Ejecutor } from './db.js'
import { enEscuela, type Cambio, type Operacion } from './servicio.js'
import { tablaSql } from './tablas.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import type { AppNotification, Charge, ChatThread, Database, Group, Guardian, Homework, Invoice, Meta, PeriodClosure, Session, StaffMember, Student, TableName, Tables, Teacher, TeachingAssignment } from '../../src/data/types'
import { puedePagar, sinCorreosAjenos } from '../../src/lib/cobro.js'
import { visibleAnnouncements, visibleEvents } from '../../src/lib/scope.js'

/** RFC de público en general y de extranjeros: no son de nadie en particular. */
const RFC_GENERICOS = new Set(['XAXX010101000', 'XEXX010101000'])

type Perfil = 'docente' | 'familia' | 'alumno'
/** Perfil fijo de la sesión, o null si es personal administrativo. */
const perfilFijo = (s: SesionPublica): Perfil | null => (s.perfil && s.perfil.tipo !== 'administrador' ? s.perfil.tipo : null)

// ───────────── Consultas ─────────────

interface Alcance {
  perfil: Perfil
  yo: string
  clave: string
  /** Alumnado propio: el de sus grupos (docente), sus hijas e hijos (familia) o su propia ficha (alumno). */
  alumnado: Set<string>
  grupos: Set<string>
  tutores: Set<string>
  docentes: Set<string>
  personal: Set<string>
  tareas: Set<string>
  avisos: Set<string>
  eventos: Set<string>
  conversaciones: Set<string>
  /** Su correo, y el RFC de las demás personas responsables de su alumnado (Mensaje 115). */
  correo: string
  rfcAjenos: Set<string>
}

function alcanceDe(completa: Database, perfil: Perfil, yo: string): Alcance {
  // Un aviso, evento o ficha incompleta no debe dejar sin datos a todo el perfil: simplemente no le toca a nadie.
  const db = {
    ...completa,
    students: completa.students.filter((s) => Array.isArray(s.guardianIds)),
    announcements: completa.announcements.filter((a) => a.audience && a.createdAt),
    events: completa.events.filter((e) => e.audience && e.date),
  }
  const sesion = { role: perfil, personId: yo, name: '' } as Session
  const grupos = new Set<string>()
  if (perfil === 'docente') {
    for (const g of db.groups) if (g.homeroomTeacherId === yo) grupos.add(g.id)
    for (const a of db.assignments) if (a.teacherId === yo) grupos.add(a.groupId)
  }
  const propios = db.students.filter((s) => (perfil === 'docente' ? grupos.has(s.groupId) : perfil === 'familia' ? s.guardianIds.includes(yo) : s.id === yo))
  if (perfil !== 'docente') for (const s of propios) grupos.add(s.groupId)
  const alumnado = new Set(propios.map((s) => s.id))
  const tareas = db.homework.filter((h) => grupos.has(h.groupId) || (perfil === 'docente' && h.teacherId === yo))
  const conversaciones = db.chatThreads.filter((t) => (perfil === 'docente' ? t.teacherId === yo && alumnado.has(t.studentId) : perfil === 'familia' && t.guardianId === yo))
  const tutores = new Set([...propios.flatMap((s) => s.guardianIds), ...conversaciones.map((t) => t.guardianId)])
  if (perfil === 'familia') tutores.add(yo)
  const docentes = new Set([
    ...db.groups.filter((g) => grupos.has(g.id)).map((g) => g.homeroomTeacherId),
    ...db.assignments.filter((a) => grupos.has(a.groupId)).map((a) => a.teacherId),
    ...db.schedule.filter((c) => grupos.has(c.groupId)).map((c) => c.teacherId),
    ...tareas.map((h) => h.teacherId),
    ...(db.courses ?? []).filter((c) => grupos.has(c.groupId)).map((c) => c.teacherId),
    ...conversaciones.map((t) => t.teacherId),
  ])
  if (perfil === 'docente') docentes.add(yo)
  // Del personal, solo el nombre de quien registró, validó o canceló sus pagos (sale en el estado de cuenta y en el recibo).
  const personal = new Set<string>()
  if (perfil !== 'docente') {
    for (const p of db.payments) if (alumnado.has(p.studentId)) for (const id of [p.registeredBy, p.cancelledBy]) if (id) personal.add(id)
    for (const r of db.paymentReceipts) if (alumnado.has(r.studentId)) for (const id of [r.issuedBy, r.cancelledBy]) if (id) personal.add(id)
  }
  const rfc = (id: string) => completa.guardians.find((g) => g.id === id)?.rfc?.trim().toUpperCase() ?? ''
  const rfcAjenos = new Set(perfil === 'docente' ? [] : [...tutores].filter((id) => id !== yo).map(rfc).filter((x) => x && !RFC_GENERICOS.has(x)))
  if (perfil === 'familia') rfcAjenos.delete(rfc(yo))
  const correo = (perfil === 'familia' ? completa.guardians.find((g) => g.id === yo)?.email : completa.students.find((s) => s.id === yo)?.email) ?? ''
  const avisos = new Set(visibleAnnouncements(db, sesion).map((a) => a.id))
  if (perfil === 'docente') for (const a of db.announcements) if (a.authorId === yo) avisos.add(a.id)
  return {
    perfil,
    yo,
    clave: `${perfil}:${yo}`,
    alumnado,
    grupos,
    tutores,
    docentes,
    personal,
    tareas: new Set(tareas.map((h) => h.id)),
    avisos,
    eventos: new Set(visibleEvents(db, sesion).map((e) => e.id)),
    conversaciones: new Set(conversaciones.map((t) => t.id)),
    correo,
    rfcAjenos,
  }
}

/** true: tal cual · false: no le toca · un objeto: la fila sin los datos que ese perfil no usa. */
type Regla<T> = (fila: T, a: Alcance) => boolean | T
const todas = () => true
const ninguna = () => false
const delAlumnado = (f: { studentId: string }, a: Alcance) => a.alumnado.has(f.studentId)
/** Pagos: la familia y el alumnado, los suyos; la persona docente, ninguno. */
const deSusPagos = (f: { studentId: string }, a: Alcance) => a.perfil !== 'docente' && a.alumnado.has(f.studentId)

const docenteVisible: Regla<Teacher> = (t, a) => {
  if (a.perfil === 'docente' && t.id === a.yo) return true
  return a.docentes.has(t.id) && { id: t.id, firstName: t.firstName, lastName: t.lastName, email: '', phone: '', specialty: t.specialty, active: t.active }
}
const tutorVisible: Regla<Guardian> = (g, a) => {
  if (a.perfil === 'familia' && g.id === a.yo) return true
  // La persona docente ve además el teléfono y si ya firmó el consentimiento (expediente de sus estudiantes).
  const docente = a.perfil === 'docente'
  return a.tutores.has(g.id) && { id: g.id, firstName: g.firstName, lastName: g.lastName, relation: g.relation, email: '', phone: docente ? g.phone : '', rfc: '', taxName: '', taxZip: '', taxRegime: '', consentAt: docente ? g.consentAt : null }
}
const alumnoVisible: Regla<Student> = (s, a) => {
  if (!a.alumnado.has(s.id)) return false
  if (a.perfil !== 'docente') return true
  const { email: _e, withdrawReason: _w, ...resto } = s
  void _e
  void _w
  return { ...resto, curp: '' }
}
const personalVisible: Regla<StaffMember> = (p, a) => a.personal.has(p.id) && { id: p.id, name: p.name, position: '' }

/** Factura a nombre de otra persona responsable: se ve que existe y su total, sin sus datos fiscales. */
const facturaVisible: Regla<Invoice> = (i, a) => deSusPagos(i, a) && (a.rfcAjenos.has(i.receptorRfc?.trim().toUpperCase()) ? { ...i, receptorRfc: '', receptorNombre: '', xml: '' } : i)

const ALCANCE: { [K in TableName]: Regla<Tables[K]> } = {
  // Catálogos para mostrar nombres, periodos y colores (sin datos personales).
  cycles: todas,
  periods: todas,
  grades: todas,
  subjects: todas,
  carreras: todas,
  // Estructura de sus grupos.
  groups: (g, a) => a.grupos.has(g.id),
  assignments: (x, a) => a.grupos.has(x.groupId),
  schedule: (c, a) => a.grupos.has(c.groupId) || (a.perfil === 'docente' && c.teacherId === a.yo),
  rooms: ninguna,
  // Personas.
  staff: personalVisible,
  teachers: docenteVisible,
  guardians: tutorVisible,
  students: alumnoVisible,
  // Vida escolar de su alumnado.
  attendance: delAlumnado,
  gradeRecords: delAlumnado,
  closures: (c, a) => a.grupos.has(c.groupId),
  homework: (h, a) => a.tareas.has(h.id),
  homeworkSubmissions: (e, a) => a.alumnado.has(e.studentId) || (a.perfil === 'docente' && a.tareas.has(e.homeworkId)),
  checkins: delAlumnado,
  studentUpdates: (u, a) => a.perfil !== 'alumno' && (a.alumnado.has(u.studentId) || (a.perfil === 'docente' && u.teacherId === a.yo)),
  // Mensaje 125: la familia y el alumnado solo ven lo que la escuela ya validó; cada docente, lo de su alumnado.
  progress: (p, a) => a.alumnado.has(p.studentId) && (a.perfil === 'docente' || (p.status === 'validado' && { ...p, recordedBy: '', reviewedBy: '' })),
  courses: (c, a) => a.grupos.has(c.groupId) || (a.perfil === 'docente' && c.teacherId === a.yo),
  // Los materiales ya llegan limitados a sus cursos (filtrarCampus).
  courseMaterials: todas,
  // Comunicación.
  announcements: (x, a) => a.avisos.has(x.id),
  receipts: (r, a) => r.userKey === a.clave || (a.perfil === 'docente' && a.avisos.has(r.announcementId) && r.userKey.startsWith('familia:') && a.tutores.has(r.userKey.slice('familia:'.length))),
  events: (e, a) => a.eventos.has(e.id),
  chatThreads: (t, a) => a.conversaciones.has(t.id),
  chatMessages: (m, a) => a.conversaciones.has(m.threadId),
  notifications: (n, a) => n.userKey === a.clave,
  // Pagos.
  concepts: ninguna,
  charges: deSusPagos,
  payments: deSusPagos,
  paymentReceipts: (r, a) => deSusPagos(r, a) && sinCorreosAjenos(r, a.correo),
  paymentReviews: deSusPagos,
  invoices: facturaVisible,
  reminders: (r, a) => a.perfil === 'familia' && r.guardianId === a.yo,
  cards: (c, a) => a.perfil === 'familia' && c.guardianId === a.yo,
  // Administración de la escuela.
  audit: ninguna,
  staffRoles: ninguna,
  roleAssignments: ninguna,
}

function metaVisible(meta: Meta, perfil: Perfil, sinPagoEnLinea: boolean): Meta {
  const out: Meta = { ...meta }
  if (sinPagoEnLinea) delete out.conekta
  if (perfil === 'docente') {
    delete out.bank
    delete out.cobro
    delete out.conekta
    if (out.cfdiConfig) out.cfdiConfig = { ...out.cfdiConfig, rfcEmisor: '', razonSocial: '', regimenFiscal: '', codigoPostal: '', nextFolio: 0 }
  } else {
    delete out.checkinPlaces
    // Los datos del emisor salen en la factura de la familia; el folio que sigue, no.
    if (out.cfdiConfig) out.cfdiConfig = { ...out.cfdiConfig, nextFolio: 0 }
  }
  return out
}

/**
 * GET /api/datos: lo que le toca al perfil de la sesión. Se aplica sobre la base completa, antes de filtrarProducto.
 * `sinPagoEnLinea`: la cuenta Conekta de la escuela no cobra de verdad (Mensaje 114) y no se ofrece.
 */
export function filtrarPerfil(db: Database, s: SesionPublica, sinPagoEnLinea = false): Database {
  const perfil = perfilFijo(s)
  if (!perfil) return db
  const a = alcanceDe(db, perfil, s.perfil!.referencia)
  const out: Record<string, unknown> = { meta: metaVisible(db.meta, perfil, sinPagoEnLinea) }
  for (const t of Object.keys(ALCANCE) as TableName[]) {
    const regla = ALCANCE[t] as Regla<unknown>
    out[t] = ((db[t] ?? []) as unknown[]).flatMap((f) => {
      const r = regla(f, a)
      return r === true ? [f] : r === false ? [] : [r]
    })
  }
  return out as Database
}

// ───────────── Cambios ─────────────

type Fila = Record<string, unknown> & { id: string }
const parse = (d: unknown) => (typeof d === 'string' ? JSON.parse(d) : d) as Fila
const cambiosDe = (o: Operacion): Cambio[] => (o.op === 'lote' ? o.operaciones : o.op === 'reiniciar' ? [] : [o])
const soloCampos = (f: object, campos: readonly string[]) => Object.keys(f).every((k) => campos.includes(k))
const esTexto = (v: unknown): v is string => typeof v === 'string'

const FICHA = { docente: 'teachers', familia: 'guardians', alumno: 'students' } as const
const CAMPOS_FICHA: Record<Perfil, readonly string[]> = {
  docente: ['profilePhoto', 'email', 'phone', 'modoSencillo'],
  familia: ['profilePhoto', 'email', 'phone', 'modoSencillo', 'consentAt'],
  alumno: ['profilePhoto', 'email', 'modoSencillo'],
}

/** Lo que la revisión necesita de la escuela. Guarda también lo que el mismo lote ya cambió. */
class Contexto {
  private readonly filas = new Map<string, Fila | null>()
  private grupo: Promise<{ groups: Group[]; assignments: TeachingAssignment[]; students: Student[] }> | null = null
  private readonly cerrados = new Set<string>()
  private pago: Promise<Pick<Database, 'meta' | 'grades'>> | null = null

  constructor(
    private readonly db: Ejecutor,
    private readonly escuela: string,
    readonly perfil: Perfil,
    readonly yo: string,
  ) {}

  get clave() {
    return `${this.perfil}:${this.yo}`
  }

  /** Trae de una vez las filas que el lote toca. */
  async traer(tabla: TableName, ids: string[]): Promise<void> {
    const faltan = [...new Set(ids)].filter((id) => !this.filas.has(`${tabla}:${id}`))
    if (!faltan.length) return
    const [r] = await enEscuela(this.db, this.escuela, [
      { text: `select data from ${tablaSql(tabla)} where school_id = $1 and id in (select jsonb_array_elements_text($2::jsonb))`, params: [this.escuela, JSON.stringify(faltan)] },
    ])
    for (const id of faltan) this.filas.set(`${tabla}:${id}`, null)
    for (const f of r ?? []) {
      const d = parse(f.data)
      this.filas.set(`${tabla}:${d.id}`, d)
    }
  }

  async fila<K extends TableName>(tabla: K, id: unknown): Promise<Tables[K] | null> {
    if (!esTexto(id) || !id) return null
    await this.traer(tabla, [id])
    return this.filas.get(`${tabla}:${id}`) as unknown as Tables[K] | null
  }

  poner(tabla: TableName, id: string, f: Fila | null) {
    this.filas.set(`${tabla}:${id}`, f)
  }

  /** Filas ya guardadas con ese valor en un campo, más las que agregó el lote. */
  async con<K extends TableName>(tabla: K, campo: string, valor: string): Promise<Tables[K][]> {
    const [r] = await enEscuela(this.db, this.escuela, [{ text: `select data from ${tablaSql(tabla)} where school_id = $1 and data->>$2 = $3`, params: [this.escuela, campo, valor] }])
    const todas = new Map((r ?? []).map((f) => [parse(f.data).id, parse(f.data)] as const))
    for (const [k, f] of this.filas) {
      if (!k.startsWith(`${tabla}:`)) continue
      const id = k.slice(tabla.length + 1)
      if (f && f[campo] === valor) todas.set(id, f)
      else todas.delete(id)
    }
    return [...todas.values()] as unknown as Tables[K][]
  }

  private escolar() {
    this.grupo ??= (async () => {
      const suyos = {
        docente: `data->>'groupId' in (select id from "groups" where school_id = $1 and data->>'homeroomTeacherId' = $2 union select data->>'groupId' from "assignments" where school_id = $1 and data->>'teacherId' = $2)`,
        familia: `data->'guardianIds' @> to_jsonb($2::text)`,
        alumno: `id = $2`,
      }[this.perfil]
      const [g, a, s] = await enEscuela(this.db, this.escuela, [
        { text: `select data from "groups" where school_id = $1`, params: [this.escuela] },
        { text: `select data from "assignments" where school_id = $1`, params: [this.escuela] },
        { text: `select data - 'photo' - 'profilePhoto' as data from "students" where school_id = $1 and ${suyos}`, params: [this.escuela, this.yo] },
      ])
      const filas = <T,>(r: Record<string, unknown>[] | undefined) => (r ?? []).map((f) => parse(f.data) as unknown as T)
      return { groups: filas<Group>(g), assignments: filas<TeachingAssignment>(a), students: filas<Student>(s) }
    })()
    return this.grupo
  }

  /** La alumna o el alumno, si es de sus grupos (docente), su hija o hijo (familia) o la misma persona. */
  async alumno(id: unknown): Promise<Student | null> {
    return (await this.escolar()).students.find((s) => s.id === id) ?? null
  }
  async esTutorDeSusGrupos(id: string): Promise<boolean> {
    return (await this.escolar()).students.some((s) => s.guardianIds.includes(id))
  }
  async titularDe(groupId: string): Promise<string> {
    return (await this.escolar()).groups.find((g) => g.id === groupId)?.homeroomTeacherId ?? ''
  }
  async esSuGrupo(groupId: unknown, docente = this.yo): Promise<boolean> {
    const { groups, assignments } = await this.escolar()
    return groups.some((g) => g.id === groupId && g.homeroomTeacherId === docente) || assignments.some((a) => a.groupId === groupId && a.teacherId === docente)
  }
  async imparte(groupId: unknown, subjectId: unknown): Promise<boolean> {
    return (await this.escolar()).assignments.some((a) => a.teacherId === this.yo && a.groupId === groupId && a.subjectId === subjectId)
  }
  /** Cierres de periodo de un grupo (se consultan una vez por grupo y se suman los del lote). */
  async cierres(groupId: string): Promise<PeriodClosure[]> {
    if (!this.cerrados.has(groupId)) {
      this.cerrados.add(groupId)
      for (const x of await this.con('closures', 'groupId', groupId)) this.poner('closures', x.id, x as unknown as Fila)
    }
    return [...this.filas].flatMap(([k, f]) => (k.startsWith('closures:') && f?.groupId === groupId ? [f as unknown as PeriodClosure] : []))
  }
  /** ¿Participa en la conversación? */
  async participa(t: ChatThread | null): Promise<boolean> {
    if (!t) return false
    if (this.perfil === 'familia') return t.guardianId === this.yo
    return this.perfil === 'docente' && t.teacherId === this.yo && !!(await this.alumno(t.studentId))
  }
  /** El cargo, si esta persona lo puede pagar (la familia, los de sus hijas e hijos; el alumnado, con la opción activa). */
  async cargo(id: unknown): Promise<Charge | null> {
    const c = await this.fila('charges', id)
    if (!c || this.perfil === 'docente') return null
    const { groups, students } = await this.escolar()
    const sesion = { role: this.perfil, personId: this.yo, name: '' } as Session
    return puedePagar({ ...(await this.paraPagar()), groups, students } as unknown as Database, sesion, c.studentId) ? c : null
  }
  paraPagar() {
    this.pago ??= (async () => {
      const [m, g] = await enEscuela(this.db, this.escuela, [
        { text: `select jsonb_build_object('cobro', data->'cobro', 'conekta', data->'conekta') as data from "escuelas" where school_id = $1`, params: [this.escuela] },
        { text: `select data from "grades" where school_id = $1`, params: [this.escuela] },
      ])
      return { meta: parse(m?.[0]?.data ?? {}), grades: (g ?? []).map((f) => parse(f.data)) } as unknown as Pick<Database, 'meta' | 'grades'>
    })()
    return this.pago
  }
}

/** ¿Puede agregar esta fila? `previa` es la fila guardada con ese mismo id, si existe. */
type Alta = (f: Fila, c: Contexto, previa: Fila | null) => Promise<boolean> | boolean
/** ¿Puede cambiar estos campos de la fila guardada? */
type Edicion = (previa: Fila, campos: Record<string, unknown>, c: Contexto) => Promise<boolean> | boolean
interface Permitido {
  alta?: Alta
  edicion?: Edicion
  baja?: (previa: Fila, c: Contexto) => Promise<boolean> | boolean
}

const TIPOS_AVISO_DOCENTE: AppNotification['kind'][] = ['entrada', 'salida', 'estatus', 'aviso', 'chat']

/** Avisos en la campana de otra persona: la persona docente a las familias de sus grupos; el chat, a la otra persona de la conversación. */
async function puedeAvisar(f: Fila, c: Contexto): Promise<boolean> {
  if (!soloCampos(f, ['id', 'userKey', 'kind', 'title', 'body', 'link', 'studentId', 'at', 'readAt']) || f.readAt !== null || !esTexto(f.userKey) || !esTexto(f.link)) return false
  if (f.kind === 'chat') {
    const t = await c.fila('chatThreads', f.link.split('?c=')[1])
    if (!t || !(await c.participa(t))) return false
    return c.perfil === 'familia' ? f.userKey === `docente:${t.teacherId}` && f.link.startsWith('/docente/chat?c=') : f.userKey === `familia:${t.guardianId}` && f.link.startsWith('/familia/chat?c=')
  }
  if (c.perfil !== 'docente' || !TIPOS_AVISO_DOCENTE.includes(f.kind as AppNotification['kind']) || !f.userKey.startsWith('familia:') || !/^\/(familia|avisos)\b/.test(f.link)) return false
  const tutor = f.userKey.slice('familia:'.length)
  if (f.studentId === undefined) return c.esTutorDeSusGrupos(tutor)
  return !!(await c.alumno(f.studentId))?.guardianIds.includes(tutor)
}

// Mensaje 114: ningún perfil fijo registra pagos. Los registra la escuela o, con su cuenta Conekta, el servidor.
const PERMITIDO: Partial<Record<TableName, Permitido>> = {
  audit: {
    alta: (f, c, previa) => !previa && soloCampos(f, ['id', 'at', 'actorKey', 'actorName', 'role', 'action', 'detail', 'kind']) && f.actorKey === c.clave && f.role === c.perfil,
  },
  receipts: {
    alta: async (f, c, previa) => !previa && soloCampos(f, ['id', 'announcementId', 'userKey', 'userName', 'readAt']) && f.userKey === c.clave && !!(await c.fila('announcements', f.announcementId)),
  },
  notifications: {
    alta: (f, c, previa) => !previa && puedeAvisar(f, c),
    edicion: (previa, campos, c) => previa.userKey === c.clave && soloCampos(campos, ['readAt']),
  },
  chatThreads: {
    alta: async (f, c, previa) => {
      if (previa || c.perfil === 'alumno' || !soloCampos(f, ['id', 'teacherId', 'guardianId', 'studentId', 'createdAt'])) return false
      const s = await c.alumno(f.studentId)
      if (!s || !esTexto(f.teacherId) || !esTexto(f.guardianId) || !s.guardianIds.includes(f.guardianId)) return false
      return c.perfil === 'familia' ? f.guardianId === c.yo && c.esSuGrupo(s.groupId, f.teacherId) : f.teacherId === c.yo
    },
  },
  chatMessages: {
    alta: async (f, c, previa) =>
      !previa && soloCampos(f, ['id', 'threadId', 'fromKey', 'fromName', 'text', 'at', 'readAt']) && f.fromKey === c.clave && f.readAt === null && c.participa(await c.fila('chatThreads', f.threadId)),
    // «Visto»: solo en los mensajes que recibió.
    edicion: async (previa, campos, c) => soloCampos(campos, ['readAt']) && previa.fromKey !== c.clave && c.participa(await c.fila('chatThreads', previa.threadId)),
  },
  cards: {
    alta: (f, c, previa) =>
      !previa && c.perfil === 'familia' && f.guardianId === c.yo && soloCampos(f, ['id', 'guardianId', 'brand', 'last4', 'holder', 'expMonth', 'expYear', 'isDefault', 'createdAt', 'demo']) && /^\d{4}$/.test(String(f.last4)),
    edicion: (previa, campos, c) => c.perfil === 'familia' && previa.guardianId === c.yo && soloCampos(campos, ['isDefault']),
    baja: (previa, c) => c.perfil === 'familia' && previa.guardianId === c.yo,
  },
  paymentReviews: {
    alta: async (f, c, previa) => {
      if (previa || !soloCampos(f, ['id', 'chargeId', 'studentId', 'submittedBy', 'submittedRole', 'amount', 'operationFolio', 'attachment', 'status', 'submittedAt'])) return false
      return f.submittedBy === c.yo && f.submittedRole === c.perfil && f.status === 'en-revision' && (await c.cargo(f.chargeId))?.studentId === f.studentId
    },
  },
  // ── Solo docente ──
  attendance: {
    alta: async (f, c, previa) => {
      if (c.perfil !== 'docente' || !soloCampos(f, ['id', 'groupId', 'studentId', 'date', 'status', 'recordedBy', 'source'])) return false
      const s = await c.alumno(f.studentId)
      // El pase de lista conserva el id del registro del día: solo puede reemplazar el de esa misma persona y fecha.
      if (!s || s.groupId !== f.groupId || (previa && (previa.studentId !== f.studentId || previa.date !== f.date))) return false
      return f.recordedBy === c.yo || f.recordedBy === (await c.titularDe(s.groupId))
    },
  },
  gradeRecords: {
    alta: async (f, c, previa) => {
      if (c.perfil !== 'docente' || !soloCampos(f, ['id', 'studentId', 'groupId', 'subjectId', 'periodId', 'score', 'updatedAt']) || typeof f.score !== 'number') return false
      if (previa && (['studentId', 'subjectId', 'periodId'] as const).some((k) => previa[k] !== f[k])) return false
      if ((await c.alumno(f.studentId))?.groupId !== f.groupId || !(await c.imparte(f.groupId, f.subjectId))) return false
      // Con el periodo cerrado, solo la dirección lo reabre.
      return !(await c.cierres(f.groupId as string)).some((x) => x.subjectId === f.subjectId && x.periodId === f.periodId)
    },
  },
  closures: {
    alta: (f, c, previa) => !previa && c.perfil === 'docente' && soloCampos(f, ['id', 'groupId', 'subjectId', 'periodId', 'closedAt', 'closedBy']) && f.closedBy === c.yo && c.imparte(f.groupId, f.subjectId),
  },
  homework: {
    // Las tareas de un curso las revisa además revisarCampus (curso, grupo y materia).
    alta: (f, c, previa) => !previa && c.perfil === 'docente' && (f.courseId ? true : f.teacherId === c.yo && c.imparte(f.groupId, f.subjectId)),
    edicion: (previa, campos, c) => soloCampos(campos, ['title', 'description', 'dueDate', 'formats', 'closed']) && esSuTarea(previa, c),
    baja: (previa, c) => esSuTarea(previa, c),
  },
  studentUpdates: {
    alta: async (f, c, previa) =>
      !previa && c.perfil === 'docente' && soloCampos(f, ['id', 'studentId', 'teacherId', 'teacherName', 'at', 'category', 'text', 'photo']) && f.teacherId === c.yo && !!(await c.alumno(f.studentId)),
    // Al llegar al tope de fotos, la app quita la más antigua de sus grupos.
    edicion: async (previa, campos, c) => c.perfil === 'docente' && soloCampos(campos, ['photo']) && campos.photo === null && (previa.teacherId === c.yo || !!(await c.alumno(previa.studentId))),
  },
  checkins: {
    alta: async (f, c, previa) =>
      !previa && c.perfil === 'docente' && soloCampos(f, ['id', 'studentId', 'date', 'type', 'at', 'scannedBy', 'scannedByName', 'place']) && f.scannedBy === c.clave && !!(await c.alumno(f.studentId)),
  },
  announcements: {
    alta: async (f, c, previa) => {
      const para = f.audience as { type?: string; groupId?: string } | undefined
      if (previa || c.perfil !== 'docente' || !soloCampos(f, ['id', 'kind', 'title', 'body', 'audience', 'authorId', 'authorName', 'authorRole', 'createdAt', 'requiresAck'])) return false
      return f.kind === 'mensaje' && f.authorId === c.yo && f.authorRole === 'docente' && para?.type === 'grupo' && c.esSuGrupo(para.groupId)
    },
  },
  progress: {
    // Siempre «pendiente»: validarlo y publicarlo es de la escuela.
    alta: async (f, c, previa) => !previa && c.perfil === 'docente' && avanceValido(f) && f.recordedBy === c.clave && f.status === 'pendiente' && (await c.alumno(f.studentId))?.groupId === f.groupId,
  },
  // Cursos y materiales: quién y qué lo revisa revisarCampus. Aquí, que un alta no reemplace algo que ya existe.
  courses: { alta: (_f, c, previa) => !previa && c.perfil === 'docente', edicion: (_p, _x, c) => c.perfil === 'docente', baja: (_p, c) => c.perfil === 'docente' },
  courseMaterials: { alta: (_f, c, previa) => !previa && c.perfil === 'docente', edicion: (_p, _x, c) => c.perfil === 'docente', baja: (_p, c) => c.perfil === 'docente' },
}

const CAMPOS_AVANCE = ['id', 'studentId', 'groupId', 'kind', 'name', 'next', 'value', 'note', 'date', 'at', 'recordedBy', 'recordedByName', 'status']
const corto = (v: unknown, max: number) => esTexto(v) && v.length <= max
const avanceValido = (f: Fila) =>
  soloCampos(f, CAMPOS_AVANCE) &&
  (f.kind === 'nivel' || f.kind === 'habilidad' || f.kind === 'marca') &&
  corto(f.name, 80) &&
  f.name !== '' &&
  (f.next === undefined || corto(f.next, 80)) &&
  (f.value === undefined || corto(f.value, 40)) &&
  corto(f.note, 400) &&
  /^\d{4}-\d{2}-\d{2}$/.test(String(f.date))

const esSuTarea = async (previa: Fila, c: Contexto) => {
  const h = previa as unknown as Homework
  return c.perfil === 'docente' && (h.teacherId === c.yo || (await c.imparte(h.groupId, h.subjectId)))
}

/**
 * POST /api/datos: qué parte de la operación no le toca al perfil, o null si todo está permitido. Los cambios de un lote
 * se revisan en orden, cada uno sobre lo que dejan los anteriores.
 */
export async function revisarPerfil(db: Ejecutor, s: SesionPublica, o: Operacion): Promise<string | null> {
  const perfil = perfilFijo(s)
  if (!perfil) return null
  const cambios = cambiosDe(o)
  const c = new Contexto(db, s.escuela.id, perfil, s.perfil!.referencia)
  const tocadas = new Map<TableName, string[]>()
  for (const x of cambios) {
    if (x.op === 'meta') return 'Intentó cambiar la configuración de la escuela'
    // Lo que nunca le toca se rechaza sin consultar la base.
    if (!PERMITIDO[x.tabla] && x.tabla !== FICHA[perfil]) return `Intentó cambiar «${x.tabla}» sin permiso de su perfil`
    tocadas.set(x.tabla, [...(tocadas.get(x.tabla) ?? []), ...('filas' in x ? x.filas.map((f) => f.id) : [x.id])])
  }
  for (const [tabla, ids] of tocadas) await c.traer(tabla, ids)
  for (const x of cambios) {
    if (x.op === 'meta') continue
    const no = `Intentó cambiar «${x.tabla}» fuera de lo que le toca a su perfil`
    const reglas = PERMITIDO[x.tabla]
    if ('filas' in x) {
      for (const f of x.filas as Fila[]) {
        if (!(await reglas?.alta?.(f, c, (await c.fila(x.tabla, f.id)) as unknown as Fila | null))) return no
        c.poner(x.tabla, f.id, f)
      }
      continue
    }
    const previa = (await c.fila(x.tabla, x.id)) as unknown as Fila | null
    if (x.op === 'remove') {
      if (!reglas?.baja) return no
      // Borrar algo que ya no existe no cambia nada.
      if (previa && !(await reglas.baja(previa, c))) return no
      c.poner(x.tabla, x.id, null)
      continue
    }
    const campos: Record<string, unknown> = { ...Object.fromEntries((x.quitar ?? []).map((k) => [k, undefined])), ...x.cambios }
    delete campos.id
    if (x.tabla === FICHA[perfil]) {
      if (x.id !== c.yo || !soloCampos(campos, CAMPOS_FICHA[perfil])) return no
    } else {
      if (!previa) return no
      if (!(await reglas?.edicion?.(previa, campos, c))) return no
    }
    if (previa) c.poner(x.tabla, x.id, { ...previa, ...campos } as Fila)
  }
  return null
}
