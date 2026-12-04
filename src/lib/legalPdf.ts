/**
 * PDF de los documentos legales y de la licencia de uso (Mensaje 40). Lo usa el servidor para los
 * adjuntos del correo y para las descargas de Configuración → Suscripción. Reutiliza la banda de marca
 * de EDUGRID de pdfBrand.ts. El texto sale de src/lib/legal/*.ts (el mismo que se hashea).
 */
import { jsPDF } from 'jspdf'
import { drawBrandHeader, NAVY, TEXT } from './pdfBrand.js'
import { llenar, type DocumentoDatos } from './legal.js'

/** Las fuentes estándar del PDF solo traen Windows-1252: cambia lo poco que se sale de ahí. */
const seguro = (t: string) =>
  t.replace(/→/g, '>').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/[^\t\n\r\u0020-\u00ff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]/g, '?')

export interface EstampaAceptacion {
  nombre: string
  correo: string
  aceptadaAt: string
  hash: string
}

export interface OpcionesPdf {
  version: string
  valores?: Record<string, string>
  /** Datos que van en un recuadro al inicio (folio, escuela, periodo…). */
  resumen?: [etiqueta: string, valor: string][]
  /** Constancia de aceptación (documentos aceptados). */
  aceptacion?: EstampaAceptacion
  /** Huella del texto (se imprime al final). */
  hash?: string
}

export function documentoPdf(doc: DocumentoDatos, o: OpcionesPdf): ArrayBuffer {
  const pdf = new jsPDF({ unit: 'mm', format: 'letter' })
  const W = pdf.internal.pageSize.getWidth()
  const H = pdf.internal.pageSize.getHeight()
  const M = 18
  const ancho = W - 2 * M
  let y = 0

  const nuevaPagina = (primera = false) => {
    if (!primera) pdf.addPage()
    drawBrandHeader(pdf)
    y = 42
  }
  const espacio = (alto: number) => {
    if (y + alto > H - 18) nuevaPagina()
  }
  const parrafo = (texto: string, o2: { tam?: number; negrita?: boolean; color?: [number, number, number]; sangria?: number; despues?: number } = {}) => {
    const tam = o2.tam ?? 10
    pdf.setFont('helvetica', o2.negrita ? 'bold' : 'normal')
    pdf.setFontSize(tam)
    pdf.setTextColor(...(o2.color ?? TEXT))
    const sangria = o2.sangria ?? 0
    const lineas = pdf.splitTextToSize(seguro(texto), ancho - sangria) as string[]
    const alto = tam * 0.42
    for (const l of lineas) {
      espacio(alto)
      pdf.text(l, M + sangria, y)
      y += alto
    }
    y += o2.despues ?? 2
  }

  nuevaPagina(true)
  parrafo(doc.titulo, { tam: 18, negrita: true, color: NAVY, despues: 1 })
  parrafo(`Versión ${o.version}`, { tam: 9, color: [91, 107, 130] })
  if (doc.borrador) {
    pdf.setFillColor(255, 243, 205)
    pdf.roundedRect(M, y - 4, ancho, 9, 2, 2, 'F')
    parrafo(doc.borrador, { tam: 9, negrita: true, color: [138, 75, 0], sangria: 3, despues: 4 })
  }
  if (o.resumen?.length) {
    const alto = o.resumen.length * 5.5 + 5
    espacio(alto)
    pdf.setDrawColor(53, 197, 217)
    pdf.setLineWidth(0.4)
    pdf.roundedRect(M, y - 4, ancho, alto, 2, 2, 'S')
    for (const [etiqueta, valor] of o.resumen) {
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(10)
      pdf.setTextColor(...NAVY)
      pdf.text(seguro(etiqueta), M + 4, y)
      pdf.setFont('helvetica', 'normal')
      pdf.setTextColor(...TEXT)
      pdf.text(seguro(valor), M + 52, y)
      y += 5.5
    }
    y += 4
  }
  doc.secciones.forEach((s, i) => {
    espacio(12)
    parrafo(`${i + 1}. ${s.titulo}`, { tam: 11.5, negrita: true, color: NAVY, despues: 1.5 })
    for (const b of s.bloques) {
      if (typeof b === 'string') parrafo(llenar(b, o.valores), { despues: 2.5 })
      else for (const x of b.lista) parrafo(`•  ${llenar(x, o.valores)}`, { sangria: 3, despues: 1.5 })
    }
    y += 2
  })
  if (o.aceptacion) {
    espacio(26)
    parrafo('Constancia de aceptación', { tam: 11.5, negrita: true, color: NAVY, despues: 1.5 })
    parrafo(`Aceptado por ${o.aceptacion.nombre} (${o.aceptacion.correo}) el ${o.aceptacion.aceptadaAt}, después de leer el documento hasta el final.`, { tam: 9 })
    parrafo(`Huella SHA-256 del texto aceptado: ${o.aceptacion.hash}`, { tam: 8, color: [91, 107, 130] })
  } else if (o.hash) {
    espacio(10)
    parrafo(`Huella SHA-256 del texto: ${o.hash}`, { tam: 8, color: [91, 107, 130] })
  }
  const paginas = pdf.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    pdf.setPage(p)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8)
    pdf.setTextColor(91, 107, 130)
    pdf.text(seguro(`${doc.titulo} · versión ${o.version} · página ${p} de ${paginas}`), W / 2, H - 9, { align: 'center' })
  }
  return pdf.output('arraybuffer')
}
