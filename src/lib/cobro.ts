// Cobro a las familias (Mensaje 20): qué métodos ofrece la escuela, referencias, recibos y recordatorios.
// Lo usan la app y la API (api/_lib/cobro.ts), así que aquí no hay nada del navegador.
import type { CobroConfig, Database, Meta, MetodoCobro, Payment, PaymentChannel, PaymentMethod, PaymentReceipt, Reminder, Session, Student, TerminalProveedor } from '../data/types'
import { chargeView } from './finance.js'
import { levelOfGroup } from './scope.js'

export const METODOS_COBRO: MetodoCobro[] = ['tarjeta', 'spei', 'oxxo', 'deposito', 'efectivo']

export const METODO_COBRO_LABEL: Record<MetodoCobro, string> = {
  tarjeta: 'Tarjeta en línea',
  spei: 'SPEI',
  oxxo: 'OXXO',
  efectivo: 'Efectivo en la escuela',
  deposito: 'Depósito o transferencia con comprobante',
}

/** Sin configurar: todos los métodos activos (los que piden datos bancarios solo salen si la escuela los capturó). */
export const COBRO_POR_OMISION: CobroConfig = {
  metodos: { tarjeta: true, spei: true, oxxo: true, efectivo: true, deposito: true },
  alumnosPagan: false,
}

export const cobroDe = (meta: Partial<Meta>): CobroConfig => ({
  metodos: { ...COBRO_POR_OMISION.metodos, ...(meta.cobro?.metodos ?? {}) },
  alumnosPagan: meta.cobro?.alumnosPagan ?? COBRO_POR_OMISION.alumnosPagan,
})

/** ¿Qué hace falta para ofrecer cada método? SPEI y depósito, los datos bancarios de la escuela. */
export const requiereBanco = (m: MetodoCobro) => m === 'spei' || m === 'deposito'

/** Mensaje 29: ¿la escuela ya conectó su cuenta Conekta (llaves guardadas y probadas en el servidor)? */
export const conektaConectada = (meta: Partial<Meta>) => meta.conekta?.estado === 'conectada'

/** Los que cobra Conekta y se aplican solos. */
export const requiereConekta = (m: MetodoCobro) => m === 'tarjeta' || m === 'spei' || m === 'oxxo'

/**
 * Métodos que ve la familia (o el alumno): los activos y que la escuela puede recibir. Mensaje 114: el pago de
 * demostración solo existe en la demo pública; una escuela real sin su cuenta Conekta ofrece depósito y pago en la escuela.
 */
export function metodosDisponibles(meta: Partial<Meta>, esDemo: boolean): MetodoCobro[] {
  const cfg = cobroDe(meta)
  const banco = !!meta.bank?.clabe
  // Con Conekta conectada, SPEI usa la CLABE que da Conekta para cada orden (no hace falta la de Datos bancarios).
  const conekta = conektaConectada(meta)
  return METODOS_COBRO.filter((m) => cfg.metodos[m] && (esDemo || !requiereConekta(m) || conekta) && (!requiereBanco(m) || banco || (m === 'spei' && conekta)))
}

/**
 * Terminales físicas (Mensaje 29). La terminal es de cada escuela, con su cuenta y su banco: el dinero
 * nunca pasa por EDUGRID. Para agregar un proveedor basta con agregarlo aquí (en la base es texto).
 */
export const TERMINALES: { id: TerminalProveedor; nombre: string }[] = [
  { id: 'clip', nombre: 'Clip' },
  { id: 'mercado-pago', nombre: 'Mercado Pago Point' },
  { id: 'otra', nombre: 'Otra' },
]
export const esTerminal = (v: unknown): v is TerminalProveedor => typeof v === 'string' && TERMINALES.some((t) => t.id === v)
/** Nombre corto que va entre paréntesis: «Clip», «Mercado Pago», «Otra». */
const TERMINAL_CORTO: Record<TerminalProveedor, string> = { clip: 'Clip', 'mercado-pago': 'Mercado Pago', otra: 'Otra' }
export const MENSAJE_FALTA_FOLIO = 'Escribe el folio de autorización del voucher de la terminal'

const METODO_CORTO: Record<PaymentMethod, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', spei: 'SPEI', oxxo: 'OXXO' }

/**
 * Forma de pago como se muestra en recibos, historial y listas. La tarjeta nunca se confunde:
 * «Tarjeta en terminal (Clip)» si se cobró en la terminal de la escuela, «Tarjeta en línea» si se pagó con Conekta.
 */
export function formaDePago(p: { method: PaymentMethod; channel?: PaymentChannel; terminalProveedor?: TerminalProveedor | string | null }): string {
  if (p.method !== 'tarjeta') return METODO_CORTO[p.method] ?? p.method
  if (p.channel === 'en-linea') return 'Tarjeta en línea'
  const t = p.terminalProveedor
  if (t) return `Tarjeta en terminal (${esTerminal(t) ? TERMINAL_CORTO[t] : t})`
  // Pagos con tarjeta registrados en ventanilla antes del Mensaje 29 (sin proveedor): fueron en la terminal.
  return 'Tarjeta en terminal'
}

/** Niveles cuyos alumnos pueden pagar sus cargos cuando la escuela lo permite. */
const NIVELES_QUE_PAGAN = new Set(['secundaria', 'preparatoria', 'universidad'])

export function alumnoPuedePagar(db: Database, student: Student | undefined): boolean {
  if (!student || !cobroDe(db.meta).alumnosPagan) return false
  const nivel = levelOfGroup(db, student.groupId)
  return !!nivel && NIVELES_QUE_PAGAN.has(nivel)
}

/** ¿Esta sesión puede pagar los cargos de este alumno? Familia: sus hijos. Alumno: solo los suyos y con la opción activa. */
export function puedePagar(db: Database, session: Session, studentId: string): boolean {
  const s = db.students.find((x) => x.id === studentId)
  if (!s) return false
  if (session.role === 'familia') return s.guardianIds.includes(session.personId)
  if (session.role === 'alumno') return session.personId === studentId && alumnoPuedePagar(db, s)
  return false
}

/** Referencia única para un pago en línea: prefijo + fecha + parte aleatoria (DEMO-SPEI-20261124-7K3Q9). */
export function referenciaUnica(prefijo: string, fecha: string, azar: () => number = Math.random): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const parte = Array.from({ length: 5 }, () => letras[Math.floor(azar() * letras.length)]).join('')
  return `${prefijo}-${fecha.replace(/-/g, '')}-${parte}`
}

/** Código para pagar en OXXO: 14 dígitos (formato de referencia de Conekta), mostrado en grupos de 4. */
export function referenciaOxxo(azar: () => number = Math.random): string {
  return `93${Array.from({ length: 12 }, () => Math.floor(azar() * 10)).join('')}`
}
export const formatoOxxo = (r: string) => r.replace(/(\d{4})(?=\d)/g, '$1 ')

/** Serie de recibos del ciclo: «2026-2027» → R2627. */
export function serieDeCiclo(nombreCiclo: string): string {
  const m = /(\d{2})(\d{2})\D+(\d{2})(\d{2})/.exec(nombreCiclo)
  return m ? `R${m[2]}${m[4]}` : 'R'
}
export const folioRecibo = (serie: string, seq: number) => `${serie}-${String(seq).padStart(5, '0')}`

/** Ciclo al que pertenece el pago (por fecha), o el activo. */
export function cicloDePago(db: Pick<Database, 'cycles'>, fecha: string) {
  return db.cycles.find((c) => c.startDate <= fecha && fecha <= c.endDate) ?? db.cycles.find((c) => c.active) ?? db.cycles[0]
}

export const CANAL_LABEL: Record<PaymentChannel, string> = { ventanilla: 'En la escuela', 'en-linea': 'En línea', deposito: 'Depósito validado' }

/** Nombre de quien registró o validó el pago. */
export function nombreDe(db: Database, personId: string): string {
  const staff = db.staff.find((s) => s.id === personId)
  if (staff) return staff.name
  const g = db.guardians.find((x) => x.id === personId)
  if (g) return `${g.firstName} ${g.lastName}`
  const s = db.students.find((x) => x.id === personId)
  if (s) return `${s.firstName} ${s.lastName}`
  return personId === 'demo' ? 'Colegio Demo' : 'La escuela'
}

/** Datos del recibo de un pago (sin folio: el folio lo asigna el servidor, o la copia local sin servidor). */
export function datosRecibo(db: Database, p: Payment, emitidoPor: string, ahora: string): Omit<PaymentReceipt, 'folio' | 'seq'> {
  const student = db.students.find((s) => s.id === p.studentId)
  const ciclo = cicloDePago(db, p.paidAt)
  return {
    id: `rcb-${p.id}`,
    cycleId: ciclo?.id ?? '',
    paymentId: p.id,
    chargeId: p.chargeId,
    studentId: p.studentId,
    guardianIds: student?.guardianIds ?? [],
    amount: p.amount,
    method: p.method,
    channel: p.channel ?? 'ventanilla',
    ...(p.terminalProveedor ? { terminalProveedor: p.terminalProveedor } : {}),
    reference: p.reference,
    paidAt: p.paidAt,
    issuedAt: ahora,
    issuedBy: emitidoPor,
    status: 'vigente',
  }
}

/** Siguiente folio sin servidor (una sola copia local: no hay con quién chocar). */
export function siguienteFolioLocal(db: Database, cycleId: string): { folio: string; seq: number } {
  const serie = serieDeCiclo(db.cycles.find((c) => c.id === cycleId)?.name ?? '')
  const seq = Math.max(0, ...db.paymentReceipts.filter((r) => r.folio.startsWith(`${serie}-`)).map((r) => r.seq)) + 1
  return { seq, folio: folioRecibo(serie, seq) }
}

export const reciboDePago = (db: Database, paymentId: string) => db.paymentReceipts.find((r) => r.paymentId === paymentId)

/** Días entre dos fechas ISO (b − a). */
const dias = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

export const DIAS_ANTES_RECORDATORIO = 3

/**
 * Recordatorios automáticos que tocan hoy: cargos con saldo que vencen dentro de 3 días (o menos, si no se
 * mandó antes). Uno por cargo y responsable: el id es fijo, así que repetir el cálculo nunca duplica.
 */
export function recordatoriosAutomaticos(db: Database, hoy: string, ahora: string): Reminder[] {
  const ya = new Set(db.reminders.map((r) => r.id))
  const salida: Reminder[] = []
  for (const c of db.charges) {
    const faltan = dias(hoy, c.dueDate)
    if (faltan < 0 || faltan > DIAS_ANTES_RECORDATORIO) continue
    const v = chargeView(db, c, hoy)
    if (v.balance <= 0) continue
    const s = db.students.find((x) => x.id === c.studentId)
    if (!s || s.status !== 'activo') continue
    for (const gid of s.guardianIds) {
      const id = `rec-auto-${c.id}-${gid}`
      if (ya.has(id)) continue
      salida.push({
        id,
        studentId: s.id,
        guardianId: gid,
        chargeId: c.id,
        auto: true,
        amount: v.balance,
        createdAt: ahora,
        createdBy: 'automatico',
        message: `Recordatorio: «${c.description}» de ${s.firstName} vence el ${c.dueDate.split('-').reverse().join('/')}. Saldo por pagar: $${v.balance.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Si ya pagaste, ignora este mensaje.`,
      })
    }
  }
  return salida
}

/** Límite del comprobante (ya comprimido) que sube la familia. */
export const MAX_COMPROBANTE = 2 * 1024 * 1024
export const TIPOS_COMPROBANTE = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const

/** Bytes reales de un data URL en base64. */
export const bytesDeDataUrl = (dataUrl: string) => {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)
}

/** Mensaje 115: el recibo para la familia o el alumnado, sin el correo de otras personas responsables. */
export function sinCorreosAjenos(r: PaymentReceipt, propio: string): PaymentReceipt {
  if (!r.email) return r
  const mio = propio.trim().toLowerCase()
  return { ...r, email: { ...r.email, para: r.email.para.filter((c) => mio && c.toLowerCase() === mio) } }
}
