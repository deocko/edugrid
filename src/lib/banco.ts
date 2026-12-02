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

/** CLABE en grupos de 4 dígitos para leerla fácil: 0021 8000 0123 4567 89. Solo cambia cómo se ve; se guarda sin espacios. */
export const formatClabe = (t: string) => clabeDigits(t).replace(/(\d{4})(?=\d)/g, '$1 ')

/** Datos bancarios completos de la escuela, o null si falta alguno (entonces no se ofrece la transferencia). */
export function bankOf(meta: Meta): BankInfo | null {
  const b = meta.bank
  if (!b || !b.banco.trim() || !b.beneficiario.trim() || !clabeValida(b.clabe)) return null
  return b
}
