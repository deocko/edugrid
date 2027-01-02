// Recibo de pago en PDF (Mensaje 20). No es una factura (CFDI): es el comprobante interno de la escuela.
import type { Database, PaymentReceipt } from '../data/types'
import { brandingOf, brandTokens } from './branding'
import { CANAL_LABEL, formaDePago, nombreDe } from './cobro'
import { formatDate, formatMoney } from './format'
import { NAVY, TEXT, drawBrandHeader, drawDemoWatermark } from './pdfBrand'
import { conPalabrasDelGiro } from './pdfGiro'
import { groupLabel, studentName } from './scope'

/** Responsable a cuyo nombre sale el recibo (el primero del alumno). */
export const responsableDe = (db: Database, r: PaymentReceipt) => {
  const g = db.guardians.find((x) => x.id === r.guardianIds[0])
  return g ? `${g.firstName} ${g.lastName}` : ''
}

export async function buildReciboPdf(db: Database, r: PaymentReceipt, demo: boolean): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  conPalabrasDelGiro(doc)
  const W = doc.internal.pageSize.getWidth()
  const student = db.students.find((s) => s.id === r.studentId)
  const cargo = db.charges.find((c) => c.id === r.chargeId)
  if (demo) drawDemoWatermark(doc)
  const brand = brandingOf(db.meta)
  drawBrandHeader(doc, brand, brandTokens(brand).nav)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('RECIBO DE PAGO', W - 14, 13, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Folio ${r.folio}`, W - 14, 19, { align: 'right' })
  doc.text(db.meta.school.name, W - 14, 24, { align: 'right' })

  let y = 40
  if (r.status === 'cancelado') {
    doc.setFillColor(251, 230, 228)
    doc.rect(14, y - 4, W - 28, 10, 'F')
    doc.setTextColor(179, 38, 30)
    doc.setFont('helvetica', 'bold')
    doc.text(`RECIBO CANCELADO${r.cancelledAt ? ` el ${formatDate(r.cancelledAt)}` : ''}`, W / 2, y + 2.5, { align: 'center' })
    y += 12
  }
  const filas: [string, string][] = [
    ['Fecha del pago', formatDate(r.paidAt)],
    ['Recibido de', responsableDe(db, r) || '—'],
    ['Alumno', student ? `${studentName(student)} · ${groupLabel(db, student.groupId)}` : '—'],
    ['Concepto', cargo?.description ?? '—'],
    ['Monto', formatMoney(r.amount)],
    // La tarjeta ya dice si fue en terminal o en línea (Mensaje 29); las demás llevan el canal.
    ['Forma de pago', r.method === 'tarjeta' ? formaDePago(r) : `${formaDePago(r)} · ${CANAL_LABEL[r.channel]}`],
    [r.method === 'tarjeta' && r.channel === 'ventanilla' ? 'Folio de autorización' : 'Referencia', r.reference || '—'],
    [r.channel === 'deposito' ? 'Validó' : 'Registró', nombreDe(db, r.issuedBy)],
    ['Estado', r.status === 'vigente' ? 'Vigente' : 'Cancelado'],
    ['Emitido', formatDate(r.issuedAt)],
  ]
  doc.setFontSize(10.5)
  for (const [k, v] of filas) {
    doc.setTextColor(...TEXT)
    doc.setFont('helvetica', 'normal')
    doc.text(k, 14, y)
    doc.setTextColor(...NAVY)
    doc.setFont('helvetica', 'bold')
    doc.text(doc.splitTextToSize(v, W - 80), 64, y)
    y += 8
  }
  y += 4
  doc.setDrawColor(225, 231, 239)
  doc.line(14, y, W - 14, y)
  y += 7
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...TEXT)
  doc.text('Este recibo no es una factura (CFDI). Si necesitas factura, solicítala a la escuela.', 14, y)
  doc.text('El pago se hizo a la cuenta de la escuela.', 14, y + 5)
  if (demo) doc.text('DOCUMENTO DEMO: datos y cobros de demostración.', 14, y + 10)
  return doc.output('blob')
}
