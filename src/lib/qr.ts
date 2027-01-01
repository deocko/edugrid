// Credencial QR del alumno. El QR solo lleva un código opaco (sin nombre ni datos
// personales); la escuela lo relaciona con el alumno dentro de EDUGRID.
// El dibujo del QR va aparte (qrMatriz.ts): solo lo bajan las pantallas que lo muestran.

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const PREFIX = 'EDUGRID:'

/** Genera un código nuevo de 8 caracteres que no exista ya. */
export function newQrCode(existing: Iterable<string>): string {
  const used = new Set(existing)
  const bytes = new Uint8Array(8)
  for (;;) {
    crypto.getRandomValues(bytes)
    const code = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
    if (!used.has(code)) return code
  }
}

export const qrPayload = (code: string) => `${PREFIX}${code}`

/** Muestra el código en grupos de 4 para leerlo o dictarlo: «ABCD-2345». */
export const formatQrCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** Acepta lo que lea la cámara («EDUGRID:ABCD2345») o lo que se escriba a mano («abcd-2345»). */
export function parseQrInput(raw: string): string | null {
  const text = raw.trim().toUpperCase().replace(PREFIX, '').replace(/[\s-]/g, '')
  return /^[A-Z2-9]{8}$/.test(text) ? text : null
}
