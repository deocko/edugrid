// PDF de la Licencia de Uso y de los acuerdos aceptados (Mensaje 40). El mismo código corre en el
// navegador (descargar desde /contratar o Configuración → Suscripción) y en el servidor (adjuntos del
// correo de la licencia). Reutiliza la marca de src/lib/pdfBrand.ts.
import type { jsPDF } from 'jspdf'
import { DOCUMENTOS, textoCanonico, type DocumentoAceptable, type DocumentoLegalDatos } from '../data/legal/index.js'
import { TERMINOS_VERSION } from './legal.js'
import { NAVY, TEXT, drawBrandHeader } from './pdfBrand.js'
import type { AceptacionGuardada, PagoSuscripcion } from './suscripcion.js'

/** Las fuentes estándar del PDF solo traen Latin-1: se cambian los pocos signos que no están. */
export const paraPdf = (t: string) =>
  t
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/→/g, '->')
    .replace(/[^\u0020-\u00ff]/g, '')

const fechaLarga = (iso: string) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' }).format(new Date(iso))
const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City', timeZoneName: 'short' }).format(new Date(iso))
const dinero = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n)

async function nuevo(): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf')
  return new jsPDF({ unit: 'mm', format: 'letter' })
}

/** Escritor con salto de página automático. */
function escritor(doc: jsPDF, y0: number) {
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const ancho = W - 28
  let y = y0
  const espacio = (alto: number) => {
    if (y + alto <= H - 16) return
    doc.addPage()
    y = 18
  }
  const parrafo = (texto: string, o: { tam?: number; negrita?: boolean; color?: [number, number, number]; sangria?: number; despues?: number } = {}) => {
    const tam = o.tam ?? 9.5
    doc.setFont('helvetica', o.negrita ? 'bold' : 'normal')
    doc.setFontSize(tam)
    doc.setTextColor(...(o.color ?? TEXT))
    const lineas = doc.splitTextToSize(paraPdf(texto), ancho - (o.sangria ?? 0)) as string[]
    const alto = tam * 0.42
    for (const l of lineas) {
      espacio(alto)
      doc.text(l, 14 + (o.sangria ?? 0), y)
      y += alto
    }
    y += o.despues ?? 1.6
  }
  const documento = (d: DocumentoLegalDatos) => {
    d.secciones.forEach((s, i) => {
      espacio(10)
      parrafo(`${i + 1}. ${s.titulo}`, { tam: 10.5, negrita: true, color: NAVY, despues: 1 })
      for (const b of s.bloques) {
        if (typeof b === 'string') parrafo(b)
        else for (const x of b.lista) parrafo(`- ${x}`, { sangria: 3, despues: 0.8 })
      }
      y += 1.5
    })
  }
  return { parrafo, documento, espacio, get y() { return y }, set y(v: number) { y = v } }
}

function encabezado(doc: jsPDF, titulo: string, sub: string) {
  const W = doc.internal.pageSize.getWidth()
  drawBrandHeader(doc)
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text(paraPdf(titulo), W - 14, 13, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(paraPdf(sub), W - 14, 19, { align: 'right' })
}

function pies(doc: jsPDF, texto: string) {
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(110, 120, 135)
    doc.text(paraPdf(`${texto} · Página ${i} de ${n}`), W / 2, H - 8, { align: 'center' })
  }
}

const BORRADOR = 'BORRADOR - texto pendiente de revisión de abogado antes de la primera venta real.'

/** Licencia de Uso con los datos del pago (folio EDU-AAAA-NNNN). */
export async function pdfLicencia(p: PagoSuscripcion, escuela: { nombre: string; id: string }): Promise<jsPDF> {
  const doc = await nuevo()
  encabezado(doc, 'LICENCIA DE USO', `Folio ${p.licenciaFolio}`)
  const e = escritor(doc, 42)
  if (p.modo === 'pruebas') e.parrafo('MODO DE PRUEBA: pago hecho con la cuenta de pruebas de Conekta. Esta licencia no ampara un pago real.', { negrita: true, color: [179, 38, 30] })
  e.parrafo(BORRADOR, { tam: 8.5, color: [150, 90, 0] })
  const filas: [string, string][] = [
    ['Escuela', escuela.nombre],
    ['Identificador', escuela.id],
    ['Folio de licencia', p.licenciaFolio],
    ['Plan', `${p.plan === 'anual' ? 'Anual (12 meses, pago anticipado)' : 'Mensual'} · hasta ${p.alumnos} alumnos`],
    ['Vigencia', `Del ${fechaLarga(p.inicioAt)} al ${fechaLarga(p.finAt)}`],
    ['Total pagado (IVA incluido)', p.descuento ? `${dinero(p.total)} (descuento Piloto Fundador ${dinero(p.descuento)})` : dinero(p.total)],
    ['Subtotal sin IVA', dinero(p.subtotal)],
    ['IVA incluido (16 %)', dinero(p.iva)],
    ['Forma de pago', 'Tarjeta (Conekta)'],
    ['Referencia del pago', p.ordenId],
    ['Fecha del pago', fechaHora(p.pagadoAt)],
    ['Licenciataria', `${p.nombre} <${p.correo}>`],
    ['Versión de los documentos', p.versionTerminos],
  ]
  doc.setFontSize(10)
  for (const [k, v] of filas) {
    e.espacio(6)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...TEXT)
    doc.text(paraPdf(k), 14, e.y)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...NAVY)
    const lineas = doc.splitTextToSize(paraPdf(v), 120) as string[]
    doc.text(lineas, 70, e.y)
    e.y += 5.2 * lineas.length
  }
  e.y += 4
  e.parrafo(`${DOCUMENTOS['licencia-uso'].titulo} - versión ${p.versionTerminos}`, { tam: 12, negrita: true, color: NAVY, despues: 3 })
  e.documento(DOCUMENTOS['licencia-uso'])
  pies(doc, `EDUGRID · Licencia ${p.licenciaFolio}`)
  return doc
}

/** Términos, aviso y acuerdo de tratamiento vigentes, con la evidencia de aceptación de cada uno. */
export async function pdfAcuerdos(aceptaciones: AceptacionGuardada[], escuela: { nombre: string }, hashes: Partial<Record<DocumentoAceptable, string>> = {}, version = TERMINOS_VERSION): Promise<jsPDF> {
  const doc = await nuevo()
  encabezado(doc, 'TÉRMINOS Y ACUERDOS', `Versión ${version}`)
  const e = escritor(doc, 42)
  e.parrafo(BORRADOR, { tam: 8.5, color: [150, 90, 0] })
  e.parrafo(`Documentos aceptados por ${escuela.nombre}. Cada documento se aceptó por separado, después de leerlo completo; la huella (sha-256) identifica el texto exacto aceptado.`, { despues: 4 })
  const ids: DocumentoAceptable[] = ['terminos', 'aviso-privacidad', 'acuerdo-tratamiento']
  ids.forEach((id, i) => {
    if (i > 0) {
      doc.addPage()
      e.y = 18
    }
    const d = DOCUMENTOS[id]
    const a = aceptaciones.find((x) => x.documento === id && x.version === version)
    e.parrafo(`${d.titulo} - versión ${version}`, { tam: 13, negrita: true, color: NAVY, despues: 2 })
    e.parrafo(`Huella sha-256: ${a?.hash ?? hashes[id] ?? ''}`, { tam: 8, color: [90, 100, 115] })
    if (a) e.parrafo(`Aceptado el ${fechaHora(a.aceptadaAt)} por ${a.nombre} <${a.correo}>, con lectura completa confirmada${a.ip ? ` · IP ${a.ip}` : ''}.`, { tam: 8.5, color: [90, 100, 115], despues: 4 })
    else e.parrafo('Sin aceptación registrada de esta versión.', { tam: 8.5, color: [179, 38, 30], despues: 4 })
    e.documento(d)
  })
  pies(doc, `EDUGRID · Términos y acuerdos ${version}`)
  return doc
}

/** Texto plano de un documento (el mismo que se firma), por si se quiere adjuntar como texto. */
export const textoDe = (id: DocumentoAceptable) => textoCanonico(DOCUMENTOS[id])
