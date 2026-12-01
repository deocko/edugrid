import { formatDate } from './format'

/** E4: fechas tecleadas en el formato de la app (dd/mm/aaaa) ↔ AAAA-MM-DD. */
const p2 = (n: number) => String(n).padStart(2, '0')

/** AAAA-MM-DD → dd/mm/aaaa (vacío si no es una fecha). */
export function isoATexto(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** dd/mm/aaaa (o AAAA-MM-DD pegada) → AAAA-MM-DD, o null si está incompleta o no existe. */
export function textoAISO(t: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t.trim())
  const m = iso ? [iso[0], iso[3], iso[2], iso[1]] : /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim())
  if (!m) return null
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const f = new Date(y, mo - 1, d)
  if (y < 1900 || f.getFullYear() !== y || f.getMonth() !== mo - 1 || f.getDate() !== d) return null
  return `${y}-${p2(mo)}-${p2(d)}`
}

/** Deja el texto como dd/mm/aaaa mientras se teclea: solo números y las diagonales en su lugar. */
export function enmascararFecha(t: string): string {
  const pegada = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(t)
  if (pegada) return `${pegada[3]}/${pegada[2]}/${pegada[1]}`
  const partes = t.replace(/[.-]/g, '/').replace(/[^\d/]/g, '').split('/').slice(0, 3)
  const [p0 = ''] = partes
  let [d = '', m = '', a = ''] = partes.length === 1 ? [p0.slice(0, 2), p0.slice(2, 4), p0.slice(4)] : partes
  if (partes.length === 2 && m.length > 2) [m, a] = [m.slice(0, 2), m.slice(2)]
  ;[d, m, a] = [d.slice(0, 2), m.slice(0, 2), a.slice(0, 4)]
  let out = d
  if (m || partes.length > 1) out += `/${m}`
  if (a || partes.length > 2) out += `/${a}`
  return out
}

/** Qué le falta a la fecha tecleada (vacío si está bien o si no se ha escrito nada). */
export function problemaDe(texto: string, min?: string, max?: string): string {
  if (!texto) return ''
  const iso = textoAISO(texto)
  if (!iso) return texto.length >= 10 ? 'Esa fecha no existe. Escríbela como dd/mm/aaaa.' : 'Escribe la fecha completa: dd/mm/aaaa.'
  if (min && iso < min) return `La fecha debe ser a partir del ${formatDate(min)}.`
  if (max && iso > max) return `La fecha debe ser hasta el ${formatDate(max)}.`
  return ''
}
