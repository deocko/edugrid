import type { Giro, TipoGiro } from '../lib/giro'
import type { Producto } from '../lib/productos'
// Modelo de datos de EDUGRID. Todos los datos de la semilla son ficticios (DEMO).

export type Level = 'maternal' | 'kinder' | 'primaria' | 'secundaria' | 'preparatoria' | 'universidad'
export type Role = 'admin' | 'docente' | 'familia' | 'alumno'

export interface School {
  id: string
  name: string
  shortName: string
  cct: string
  rvoe: string
  address: string
  phone: string
  email: string
  /** true solo en el Colegio Demo EDUGRID; las escuelas que se dan de alta solas llevan false. */
  demo: boolean
}

export interface StaffMember {
  id: string
  name: string
  position: string
  email?: string
  phone?: string
  /** Foto institucional que toma la escuela al empadronar (JPEG reducido, data URL). Solo la cambia la dirección. */
  photo?: string | null
  /** Avatar: la foto o imagen que la persona elige para su cuenta (JPEG reducido, data URL). */
  profilePhoto?: string | null
  /** Mensaje 88: eligió el «Modo sencillo» (se guarda aquí si su cuenta puede cambiar su ficha). */
  modoSencillo?: boolean
}

export interface Cycle {
  id: string
  name: string
  startDate: string
  endDate: string
  active: boolean
}

export interface Period {
  id: string
  cycleId: string
  name: string
  startDate: string
  endDate: string
}

export interface SchoolGrade {
  id: string
  level: Level
  name: string
  order: number
  /** Solo grados de universidad: la carrera a la que pertenece este semestre. Sin carrera: semestre general. */
  carreraId?: string
}

/**
 * Carrera del nivel Universidad (Mensaje 26). Cada una tiene sus propios grados (semestres) con
 * `SchoolGrade.carreraId`. Las materias siguen siendo por nivel: no hay plan de estudios por carrera.
 */
export interface Carrera {
  id: string
  nombre: string
  /** Clave corta opcional, por ejemplo ISC. La importación acepta la clave o el nombre. */
  clave?: string
  /** De 1 a 10 semestres. */
  duracionSemestres: number
  /** Desactivada: no aparece al inscribir ni al importar (sus grupos y alumnos siguen ahí). */
  activa: boolean
}

export interface Group {
  id: string
  gradeId: string
  cycleId: string
  name: string
  homeroomTeacherId: string
  room: string
}

export type SubjectColor = 'azul' | 'rojo' | 'verde' | 'naranja' | 'morado' | 'turquesa' | 'rosa' | 'ambar' | 'indigo' | 'gris'

export interface Subject {
  id: string
  name: string
  level: Level
  /** Color con el que se reconoce la materia en todas las pantallas y en la boleta. */
  color: SubjectColor
}

export interface TeachingAssignment {
  id: string
  groupId: string
  subjectId: string
  teacherId: string
}

export interface ScheduleSlot {
  id: string
  groupId: string
  subjectId: string
  teacherId: string
  day: number
  start: string
  end: string
}

export interface Teacher {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  specialty: string
  active: boolean
  /** Materias que imparte (las elige la dirección en su ficha). Sus grupos quedan en «assignments». */
  subjectIds?: string[]
  /** Foto institucional que toma la escuela al empadronar (JPEG reducido, data URL). Solo la cambia la dirección. */
  photo?: string | null
  /** Avatar: la foto o imagen que la persona elige para su cuenta (JPEG reducido, data URL). */
  profilePhoto?: string | null
  /** Mensaje 88: eligió el «Modo sencillo» (se guarda aquí si su cuenta puede cambiar su ficha). */
  modoSencillo?: boolean
}

export interface Guardian {
  id: string
  firstName: string
  lastName: string
  relation: 'Madre' | 'Padre' | 'Tutor' | 'Tutora'
  email: string
  phone: string
  rfc: string
  taxName: string
  taxZip: string
  taxRegime: string
  consentAt: string | null
  /** Foto institucional que toma la escuela al empadronar (JPEG reducido, data URL). Solo la cambia la dirección. */
  photo?: string | null
  /** Avatar: la foto o imagen que la persona elige para su cuenta (JPEG reducido, data URL). */
  profilePhoto?: string | null
  /** Mensaje 88: eligió el «Modo sencillo» (se guarda aquí si su cuenta puede cambiar su ficha). */
  modoSencillo?: boolean
}

export interface Student {
  id: string
  firstName: string
  lastName: string
  birthDate: string
  curp: string
  groupId: string
  guardianIds: string[]
  enrollmentId: string
  status: 'activo' | 'baja'
  createdAt: string
  withdrawnAt?: string
  withdrawReason?: string
  /** Código opaco de su credencial QR (no contiene datos personales). */
  qrCode: string
  /** Foto institucional del alumno (JPEG reducido, data URL). La toma la dirección al empadronar. */
  photo?: string | null
  /** Avatar que elige el propio alumno. No reemplaza la foto institucional. */
  profilePhoto?: string | null
  /** Mensaje 88: eligió el «Modo sencillo» (se guarda aquí si su cuenta puede cambiar su ficha). */
  modoSencillo?: boolean
  /** Correo personal opcional del alumno (secundaria, preparatoria y universidad). */
  email?: string
}

export type AttendanceStatus = 'presente' | 'retardo' | 'falta' | 'justificada'

export interface AttendanceRecord {
  id: string
  groupId: string
  studentId: string
  date: string
  status: AttendanceStatus
  recordedBy: string
  /** «qr» cuando la marcó la entrada con QR; la docente puede corregirla en el pase de lista. */
  source?: 'qr' | 'docente'
}

export interface GradeRecord {
  id: string
  studentId: string
  groupId: string
  subjectId: string
  periodId: string
  score: number
  updatedAt: string
}

export interface PeriodClosure {
  id: string
  groupId: string
  subjectId: string
  periodId: string
  closedAt: string
  closedBy: string
}

export interface Homework {
  id: string
  groupId: string
  subjectId: string
  title: string
  description: string
  assignedDate: string
  dueDate: string
  teacherId: string
  /** Mensaje 41: cómo se puede entregar en línea. Sin este campo (tareas de antes), la tarea se entrega en clase. */
  formats?: FormatoEntrega[]
  /** Mensaje 41: la maestra o el maestro cerró las entregas (ya no se reciben, ni fuera de tiempo). */
  closed?: boolean
  /** Mensaje 47: curso del campus virtual al que pertenece. Sin este campo, es una tarea del control escolar. */
  courseId?: string
}

/** Mensaje 41: formatos con los que se puede entregar una tarea. */
export type FormatoEntrega = 'texto' | 'foto' | 'audio' | 'video' | 'archivo'

/**
 * Mensaje 41: una entrega de tarea (tabla «entregas_tarea»). Cada entrega es una versión: volver a
 * entregar agrega otra fila y la anterior queda en el historial. Nunca se borra desde la app (solo la
 * administración de la escuela, y queda en la bitácora). El archivo vive en «adjuntos» (o en el
 * navegador en la demo sin servidor).
 */
export interface HomeworkSubmission {
  id: string
  homeworkId: string
  studentId: string
  /** Quién entregó: la alumna o el alumno, o su familia en su nombre. */
  submittedBy: { role: 'alumno' | 'familia'; personId: string; name: string }
  kind: FormatoEntrega
  text?: string
  /** Archivo en «adjuntos» (o en este navegador en la demo sin servidor). */
  file?: { attachmentId: string; name: string; mimeType: string; size: number; storage: 'db' | 'local' }
  at: string
  /** Número de versión para esta tarea y esta alumna o alumno (1, 2, 3…). */
  version: number
  /** Se entregó después de la fecha límite. */
  late: boolean
  status: 'entregada' | 'revisada'
  reviewComment?: string
  reviewedBy?: { personId: string; name: string }
  reviewedAt?: string
  /**
   * Mensaje 47: calificación de la tarea del campus (misma escala que el control escolar: 5 a 10, o nivel de
   * logro 1 a 4 en preescolar). Es la única: el control escolar la lee de aquí, no la copia.
   */
  score?: number
}

/**
 * Mensaje 47: curso del campus virtual (aula virtual). Uno por materia y grupo en un ciclo; lo crea la persona
 * docente que da esa materia a ese grupo (o la dirección). Solo lo ven las personas de esa escuela con sesión.
 */
export interface Course {
  id: string
  name: string
  groupId: string
  subjectId: string
  teacherId: string
  cycleId: string
  description?: string
  createdAt: string
}

/** Mensaje 47: tipos de material: enlace de video (YouTube, Drive, Meet o Zoom), archivo (PDF o imagen) o texto con enlace opcional. */
export type CourseMaterialKind = 'video' | 'archivo' | 'texto'

/** Mensaje 47: material de un curso. El video siempre es un enlace externo: EDUGRID no aloja videos. */
export interface CourseMaterial {
  id: string
  courseId: string
  title: string
  kind: CourseMaterialKind
  /** Enlace https (obligatorio en video, opcional en texto). */
  url?: string
  text?: string
  /** PDF o imagen en «adjuntos»; solo lo guarda el servidor. */
  file?: { attachmentId: string; name: string; mimeType: string; size: number }
  /** Orden dentro del curso (los materiales y las tareas se listan juntos por fecha de alta). */
  createdAt: string
  createdBy: string
}

export type Audience =
  | { type: 'escuela' }
  | { type: 'nivel'; level: Level }
  | { type: 'grupo'; groupId: string }

export interface Announcement {
  id: string
  kind: 'aviso' | 'mensaje'
  title: string
  body: string
  audience: Audience
  authorId: string
  authorName: string
  authorRole: Role
  createdAt: string
  requiresAck: boolean
}

export interface ReadReceipt {
  id: string
  announcementId: string
  userKey: string
  userName: string
  readAt: string
}

export interface SchoolEvent {
  id: string
  title: string
  date: string
  endDate?: string
  /** Hora de inicio (HH:MM). Sin hora: evento de todo el día. */
  time?: string
  description: string
  audience: Audience
}

export type ConceptKind = 'inscripcion' | 'colegiatura' | 'otro'

export interface PaymentConcept {
  id: string
  name: string
  kind: ConceptKind
  amounts: Record<Level, number>
  satProductCode: string
  satUnitCode: string
  active: boolean
}

export interface Charge {
  id: string
  studentId: string
  conceptId: string
  description: string
  amount: number
  dueDate: string
  createdAt: string
}

/** tarjeta = terminal de la escuela o tarjeta en línea (Conekta); spei y oxxo = cobro en línea (Conekta, Mensaje 20). */
export type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta' | 'spei' | 'oxxo'

/** Proveedor de la terminal física de la escuela (Mensaje 29). Cada escuela usa su propia cuenta y su banco. */
export type TerminalProveedor = 'clip' | 'mercado-pago' | 'otra'

/** Por dónde llegó el pago: lo registró la escuela, lo pagó la familia en la app, o es un depósito con comprobante validado. */
export type PaymentChannel = 'ventanilla' | 'en-linea' | 'deposito'

export interface Payment {
  id: string
  chargeId: string
  studentId: string
  amount: number
  method: PaymentMethod
  paidAt: string
  reference: string
  registeredBy: string
  invoiceId: string | null
  channel?: PaymentChannel
  /**
   * Mensaje 29: tarjeta cobrada en la terminal física de la escuela (Clip, Mercado Pago Point u otra).
   * Solo se llena en pagos con tarjeta en ventanilla; el folio del voucher va en `reference`.
   * Es texto (ver TERMINALES en src/lib/cobro.ts): agregar un proveedor es una opción más, no otro esquema.
   */
  terminalProveedor?: TerminalProveedor | null
  /** Los pagos se cancelan, nunca se borran ni se editan: el saldo vuelve al cargo y su recibo queda cancelado. */
  cancelledAt?: string
  cancelledBy?: string
  cancelReason?: string
}

/** Estado del correo de un recibo o recordatorio. «demo»: el servidor no tiene correo real (queda registrado sin enviarse). */
export interface EmailStatus {
  estado: 'pendiente' | 'enviado' | 'demo' | 'sin-correo' | 'error'
  para: string[]
  at?: string
  motivo?: string
}

/**
 * Recibo de pago (no es la factura). Uno por pago, con folio consecutivo por escuela y ciclo
 * (lo asigna el servidor; un índice único evita folios repetidos).
 */
export interface PaymentReceipt {
  id: string
  folio: string
  cycleId: string
  seq: number
  paymentId: string
  chargeId: string
  studentId: string
  /** Responsables del alumno: el recibo sale a su nombre aunque pague el alumno. */
  guardianIds: string[]
  amount: number
  method: PaymentMethod
  channel: PaymentChannel
  /** Mensaje 29: proveedor de la terminal física (solo tarjeta en ventanilla). */
  terminalProveedor?: TerminalProveedor | null
  reference: string
  paidAt: string
  issuedAt: string
  /** Quién registró o validó el pago (nombre). */
  issuedBy: string
  status: 'vigente' | 'cancelado'
  cancelledAt?: string
  cancelledBy?: string
  email?: EmailStatus
}

/** Comprobante de un depósito o transferencia que sube la familia y valida la escuela. */
export interface PaymentReview {
  id: string
  chargeId: string
  studentId: string
  /** Persona que lo subió (tutor o alumno) y su rol. */
  submittedBy: string
  submittedRole: 'familia' | 'alumno'
  amount: number
  /** Folio o clave de rastreo de la operación bancaria. */
  operationFolio: string
  /**
   * Archivo del comprobante. Se guarda aparte (tabla «adjuntos» del servidor) y aquí solo va su referencia,
   * lista para migrar a R2/S3. Sin servidor (copia local de la demo) la imagen va en `dataUrl`.
   */
  attachment: { id: string; name: string; mime: string; size: number; storage: 'db' | 'local'; dataUrl?: string }
  status: 'en-revision' | 'aprobado' | 'rechazado'
  reason?: string
  submittedAt: string
  reviewedAt?: string
  reviewedBy?: string
  paymentId?: string
}

export type CardBrand = 'visa' | 'mastercard' | 'amex'

/**
 * Tarjeta guardada por una familia. Nunca se guarda el número completo ni el código de seguridad:
 * solo la marca, los últimos 4 dígitos y el vencimiento. El cobro real irá por un procesador que tokenice.
 */
export interface PaymentCard {
  id: string
  guardianId: string
  brand: CardBrand
  last4: string
  holder: string
  expMonth: number
  expYear: number
  isDefault: boolean
  createdAt: string
  demo: true
}

export interface Reminder {
  id: string
  studentId: string
  guardianId: string
  message: string
  amount: number
  createdAt: string
  createdBy: string
  /** Recordatorio automático antes del vencimiento (uno por cargo). */
  chargeId?: string
  auto?: boolean
  email?: EmailStatus
}

export interface Invoice {
  id: string
  paymentId: string
  studentId: string
  serie: string
  folio: number
  uuid: string
  fecha: string
  fechaTimbrado: string
  total: number
  receptorRfc: string
  receptorNombre: string
  xml: string
  status: 'vigente' | 'cancelada'
  cancelReason?: string
  demo: true
}

export interface CfdiConfig {
  rfcEmisor: string
  razonSocial: string
  regimenFiscal: string
  codigoPostal: string
  serie: string
  nextFolio: number
  pacProvider: 'demo'
  demo: true
}

export interface AuditEntry {
  id: string
  at: string
  actorKey: string
  actorName: string
  role: Role
  action: string
  detail: string
  kind: 'acceso' | 'cambio' | 'denegado'
}

export interface Room {
  id: string
  name: string
  kind: 'salon' | 'laboratorio' | 'computo' | 'deportivo' | 'otro'
  capacity: number
  floor: string
  notes: string
}

/** Entrada o salida registrada al escanear la credencial QR. */
export interface CheckIn {
  id: string
  studentId: string
  date: string
  type: 'entrada' | 'salida'
  at: string
  scannedBy: string
  scannedByName: string
  place: string
}

export type UpdateCategory = 'llego' | 'comio' | 'participo' | 'logro' | 'necesita' | 'salud' | 'otro'

/** Novedad del día que la docente envía a la familia (con foto opcional). */
export interface StudentUpdate {
  id: string
  studentId: string
  teacherId: string
  teacherName: string
  at: string
  category: UpdateCategory
  text: string
  /** Foto comprimida (data URL JPEG). Solo la ven la familia del alumno, sus docentes y la dirección. */
  photo: string | null
}

/**
 * Mensaje 125: un avance de la alumna o el alumno en escuelas de deporte, idiomas o talleres. Lo registra su docente
 * («pendiente»), la escuela lo valida y solo entonces lo ven la familia y la alumna o el alumno.
 *   - nivel: la categoría, nivel o módulo que alcanzó (`name`) y el que sigue (`next`).
 *   - habilidad: una habilidad (`name`) y qué tanto la domina (`value`: inicia, avanza o domina).
 *   - marca: una prueba (`name`, «50 m libre») y su tiempo (`value`, «00:38.20»).
 */
export interface Avance {
  id: string
  studentId: string
  groupId: string
  kind: 'nivel' | 'habilidad' | 'marca'
  name: string
  next?: string
  value?: string
  note: string
  /** Día del avance (AAAA-MM-DD). */
  date: string
  at: string
  /** «docente:<id>» o «admin:<id>». */
  recordedBy: string
  recordedByName: string
  status: 'pendiente' | 'validado' | 'rechazado'
  reviewedBy?: string
  reviewedByName?: string
  reviewedAt?: string
  /** Por qué no se validó: lo lee su docente. */
  reason?: string
}

export interface ChatThread {
  id: string
  teacherId: string
  guardianId: string
  studentId: string
  createdAt: string
}

export interface ChatMessage {
  id: string
  threadId: string
  fromKey: string
  fromName: string
  text: string
  at: string
  readAt: string | null
}

export interface AppNotification {
  id: string
  userKey: string
  kind: 'entrada' | 'salida' | 'estatus' | 'chat' | 'aviso'
  title: string
  body: string
  link: string
  studentId?: string
  at: string
  readAt: string | null
  /** Mensaje 28: cuándo el servidor mandó su push al celular (una sola vez por notificación). */
  pushAt?: string
}

export interface Branding {
  /** Logo de la escuela en PNG (data URL). Sin logo se muestra el de EDUGRID. */
  logo: string | null
  /** Color principal (botones, enlaces, menú). */
  primary: string
  /** Color de acento (detalles). */
  accent: string
}

export interface Meta {
  seedVersion: number
  school: School
  cfdiConfig: CfdiConfig
  /** Marca de la escuela. Si falta, se usa la de EDUGRID. */
  branding?: Branding
  /** Catálogo de lugares donde se escanean entradas y salidas. */
  checkinPlaces?: string[]
  /** Colores de las tarjetas y de los menús. Lo guardado puede venir incompleto: leerlo con appearanceOf. */
  appearance?: Partial<Appearance> & { /** Encendido y apagado del Mensaje 118: solo se lee, para heredar lo elegido. */ pestanas?: boolean }
  /** Datos bancarios para que las familias paguen por transferencia. Sin ellos, la transferencia no se ofrece. */
  bank?: BankInfo
  /** Cómo cobra la escuela a las familias (Configuración → Cobro). Sin configurar se usan los valores por omisión. */
  cobro?: CobroConfig
  /**
   * Mensaje 29: estado PÚBLICO de la cuenta Conekta de la escuela (lo escribe solo el servidor al guardar o
   * probar las llaves; el navegador no lo puede cambiar). Nunca lleva la llave privada.
   */
  conekta?: ConektaPublico
  /**
   * Mensaje 52: id del ciclo al que el servidor asigna los grupos de una escuela con solo el campus (los ciclos no
   * viajan a esas escuelas). Lo agrega solo el GET de /api/datos con producto «campus»; no se guarda en la base.
   */
  cicloCampus?: string
  /** Mensaje 125: y 126: giro de la institución, en tres niveles y con modalidades. Sin él es escolar: leerlo con giroDe. */
  giro?: Giro
}

export interface ConektaPublico {
  estado: 'sin-configurar' | 'conectada' | 'error'
  modo: 'pruebas' | 'real' | 'desconocido'
  /** Llave pública (es pública: Conekta la usa en el navegador). */
  llavePublica: string
  actualizadoAt: string
}

/** Métodos con que la familia puede pagar en la app o en la escuela. */
export type MetodoCobro = 'tarjeta' | 'spei' | 'oxxo' | 'efectivo' | 'deposito'

export interface CobroConfig {
  metodos: Record<MetodoCobro, boolean>
  /** Los alumnos de secundaria, preparatoria y universidad pueden pagar sus propios cargos. */
  alumnosPagan: boolean
}

/** Cuenta de la escuela para recibir transferencias (SPEI). */
export interface BankInfo {
  banco: string
  /** CLABE interbancaria de 18 dígitos. */
  clabe: string
  beneficiario: string
  /** Qué escribir como referencia o concepto de la transferencia (por ejemplo, la matrícula del alumno). */
  referencia: string
}

export interface Appearance {
  /** Color de las tarjetas: el de cada sección, sin color o uno de la paleta de tarjetas (Mensaje 111, lib/tarjetas.ts). */
  cards: 'seccion' | 'blanco' | `#${string}`
  /** Menú lateral (Mensaje 95): opuesto al tema, igual al tema o de un color de la escuela. */
  menuLateral: 'contraste' | 'tema' | 'propio'
  /** Color del menú lateral con «propio». Si falta, es el color principal de la marca. */
  menuColor?: string
  /** Menú de abajo del celular (Mensaje 97): las mismas opciones, aparte del menú lateral. */
  menuAbajo: 'contraste' | 'tema' | 'propio'
  /** Color del menú de abajo con «propio». Si falta, es el color principal de la marca. */
  menuAbajoColor?: string
  /** Vista de tarjetas (Mensaje 120, lib/pestanas.ts). Sin elección, encimadas. */
  vistaTarjetas: 'normales' | 'encimadas' | 'deslizables' | 'mixta'
}

/** Rol del personal creado por la escuela (Mensaje 22). Los permisos son por área de la matriz. */
export interface StaffRole {
  id: string
  nombre: string
  /** Plantilla de la que salió: caja, control, direccion, recepcion o personalizado. */
  plantilla: string
  permisos: Partial<Record<string, 'ninguno' | 'lectura' | 'total'>>
  createdAt: string
  updatedAt?: string
}

/**
 * Rol de una persona del personal (id = id de su ficha en «staff»). Sin asignación, la persona es
 * administrador (así siguen las escuelas que solo tienen al administrador). roleId «admin» =
 * administrador; «» = sin acceso; otro = un StaffRole de la escuela.
 */
export interface RoleAssignment {
  id: string
  staffId: string
  roleId: string
  at: string
  by: string
}

/** Tablas que maneja el repositorio. Cada una es una lista de filas con `id`. */
export interface Tables {
  staff: StaffMember
  cycles: Cycle
  periods: Period
  grades: SchoolGrade
  groups: Group
  subjects: Subject
  teachers: Teacher
  assignments: TeachingAssignment
  schedule: ScheduleSlot
  guardians: Guardian
  students: Student
  attendance: AttendanceRecord
  gradeRecords: GradeRecord
  closures: PeriodClosure
  homework: Homework
  homeworkSubmissions: HomeworkSubmission
  announcements: Announcement
  receipts: ReadReceipt
  events: SchoolEvent
  concepts: PaymentConcept
  charges: Charge
  payments: Payment
  reminders: Reminder
  invoices: Invoice
  audit: AuditEntry
  rooms: Room
  checkins: CheckIn
  studentUpdates: StudentUpdate
  /** Mensaje 125: avances por nivel (deporte, idiomas y talleres). */
  progress: Avance
  chatThreads: ChatThread
  chatMessages: ChatMessage
  notifications: AppNotification
  cards: PaymentCard
  paymentReceipts: PaymentReceipt
  paymentReviews: PaymentReview
  staffRoles: StaffRole
  roleAssignments: RoleAssignment
  carreras: Carrera
  courses: Course
  courseMaterials: CourseMaterial
}

export type TableName = keyof Tables

export type Database = { meta: Meta } & { [K in TableName]: Tables[K][] }

export interface Session {
  role: Role
  personId: string
  name: string
  /** Personal con rol (Mensaje 22): permisos por área. Sin este campo, el perfil completo. */
  permisos?: Partial<Record<string, 'ninguno' | 'lectura' | 'total'>>
  /** Nombre del rol del personal, para mostrarlo. */
  rolNombre?: string
  /** Mensaje 47: entró con la cuenta de su escuela (el campus virtual no existe en la demo pública). */
  conCuenta?: boolean
  /** Mensaje 48: derecho de producto de la escuela (base, campus o ambos). Sin este campo: base (solo gestión). */
  producto?: Producto
  /**
   * Mensaje 53: solo en la demo pública, el interruptor «Campus virtual» está prendido (producto «ambos» y aula de
   * muestra, de consulta). Nunca existe con cuenta real.
   */
  campusDemo?: boolean
  /** Mensaje 125: giro de la escuela abierta; decide si aparece «Progreso». Sin este campo: escolar. */
  giro?: TipoGiro
}
