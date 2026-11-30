import type { BankInfo, Meta } from '../data/types'

/** Solo dígitos de la CLABE (se aceptan espacios al escribirla). */
export const clabeDigits = (t: string) => t.replace(/\D/g, '')

/** CLABE interbancaria: 18 dígitos y dígito de control correcto (pesos 3, 7, 1). */
export function clabeValida(t: string): boolean {
  const d = clabeDigits(t)
  if (!/^\d{18}$/.test(d)) return false
  const pesos = [3, 7, 1]
  const suma = [...d.slice(0, 17)].reduce((s, c, i) => s + ((Number(c) * pesos[i % 3]!) % 10), 0)
  return (10 - (suma % 10)) % 10 === Number(d[17])
}

/** CLABE en grupos de 3-3-11-1 para leerla fácil: 002 180 70012345678 9. */
export const formatClabe = (t: string) => {
  const d = clabeDigits(t)
  return d.length === 18 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 17)} ${d.slice(17)}` : d
}

/** Datos bancarios completos de la escuela, o null si falta alguno (entonces no se ofrece la transferencia). */
export function bankOf(meta: Meta): BankInfo | null {
  const b = meta.bank
  if (!b || !b.banco.trim() || !b.beneficiario.trim() || !clabeValida(b.clabe)) return null
  return b
}
