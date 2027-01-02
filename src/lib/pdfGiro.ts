// Aparte de pdfBrand.ts, que también usa el servidor: esto solo existe en la app.
import type { jsPDF } from 'jspdf'
import { enPalabrasDelGiro } from './traductor'

/** Mensaje 125: lo que se escriba en este PDF va con las palabras del giro (equipo, jugadora, entrenador…). Los legales y el CFDI no lo usan. */
export function conPalabrasDelGiro(doc: jsPDF) {
  const escribe = doc.text.bind(doc)
  doc.text = ((t: string | string[], ...resto: [number, number]) => escribe(Array.isArray(t) ? t : enPalabrasDelGiro(t), ...resto)) as typeof doc.text
}
