import type { Charge, Database, Payment, PaymentMethod } from '../data/types'
import { todayISO } from './format.js'

/** Un pago cancelado no cuenta: su monto vuelve al saldo del cargo. */
export const pagoVigente = (p: Payment) => !p.cancelledAt

export const paidFor = (db: Database, chargeId: string) =>
  db.payments.filter((p) => p.chargeId === chargeId && pagoVigente(p)).reduce((sum, p) => sum + p.amount, 0)

export type ChargeStatus = 'pagado' | 'parcial' | 'vencido' | 'pendiente'

export interface ChargeView extends Charge {
  paid: number
  balance: number
  status: ChargeStatus
  /** Pagos vigentes del cargo. */
  payments: Payment[]
  /** Pagos cancelados del cargo (se muestran en el estado de cuenta, no suman). */
  cancelled: Payment[]
}

export const chargeView = (db: Database, c: Charge, today = todayISO()): ChargeView => {
  const all = db.payments.filter((p) => p.chargeId === c.id)
  const payments = all.filter(pagoVigente)
  const cancelled = all.filter((p) => !pagoVigente(p))
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  const balance = Math.max(0, Math.round((c.amount - paid) * 100) / 100)
  let status: ChargeStatus = 'pendiente'
  if (balance === 0) status = 'pagado'
  else if (c.dueDate < today) status = 'vencido'
  else if (paid > 0) status = 'parcial'
  return { ...c, paid, balance, status, payments, cancelled }
}

export const studentCharges = (db: Database, studentId: string) =>
  db.charges
    .filter((c) => c.studentId === studentId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((c) => chargeView(db, c))

export const studentBalance = (db: Database, studentId: string) => {
  const list = studentCharges(db, studentId)
  return {
    total: list.reduce((s, c) => s + c.amount, 0),
    paid: list.reduce((s, c) => s + c.paid, 0),
    balance: list.reduce((s, c) => s + c.balance, 0),
    overdue: list.filter((c) => c.status === 'vencido').reduce((s, c) => s + c.balance, 0),
  }
}

/** Mensaje 101: lo pendiente de varias personas en una sola cifra; es la suma exacta de sus `studentBalance`. */
export const combinedBalance = (db: Database, studentIds: string[]) => {
  const all = studentIds.map((id) => studentBalance(db, id))
  const suma = (k: 'balance' | 'overdue') => Math.round(all.reduce((s, b) => s + b[k], 0) * 100) / 100
  return { balance: suma('balance'), overdue: suma('overdue') }
}

export const STATUS_LABEL: Record<ChargeStatus, string> = {
  pagado: 'Pagado',
  parcial: 'Pago parcial',
  vencido: 'Vencido',
  pendiente: 'Por vencer',
}

export const METHOD_LABEL: Record<PaymentMethod, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', spei: 'SPEI', oxxo: 'OXXO' }

/**
 * Cobro del mes: la MISMA cuenta en el Tablero y en Pagos. Cobrado = pagos recibidos en el mes
 * (sin importar de qué cargo); esperado = cargos que vencen en el mes.
 */
export const monthCollection = (db: Database, today = todayISO()) => {
  const month = today.slice(0, 7)
  const payments = db.payments.filter((p) => pagoVigente(p) && p.paidAt.startsWith(month)).sort((a, b) => b.paidAt.localeCompare(a.paidAt))
  const collected = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100
  const expected = Math.round(db.charges.filter((c) => c.dueDate.startsWith(month)).reduce((s, c) => s + c.amount, 0) * 100) / 100
  return { month, payments, collected, expected }
}
