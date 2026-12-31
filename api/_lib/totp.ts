/**
 * Mensaje 49 — códigos de un solo uso por tiempo (TOTP, RFC 6238) para el segundo factor del panel de la
 * plataforma. Compatible con Google Authenticator, Microsoft Authenticator, 1Password, Authy…:
 * SHA-1, 6 dígitos, cada 30 segundos. Sin dependencias: solo node:crypto.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const PASO_S = 30

export function base32(b: Uint8Array): string {
  let bits = 0
  let valor = 0
  let s = ''
  for (const x of b) {
    valor = (valor << 8) | x
    bits += 8
    while (bits >= 5) {
      s += B32[(valor >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) s += B32[(valor << (5 - bits)) & 31]
  return s
}

export function desdeBase32(s: string): Buffer {
  const limpio = s.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let valor = 0
  const out: number[] = []
  for (const c of limpio) {
    valor = (valor << 5) | B32.indexOf(c)
    bits += 5
    if (bits >= 8) {
      out.push((valor >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** Secreto nuevo de 160 bits en base32. */
export const nuevoSecreto = () => base32(randomBytes(20))

export const pasoDe = (ahora: Date) => Math.floor(ahora.getTime() / 1000 / PASO_S)

export function codigoTotp(secreto: string, paso: number): string {
  const contador = Buffer.alloc(8)
  contador.writeBigUInt64BE(BigInt(paso))
  const h = createHmac('sha1', desdeBase32(secreto)).update(contador).digest()
  const o = h.readUInt8(h.length - 1) & 15
  const n = h.readUInt32BE(o) & 0x7fffffff
  return String(n % 1_000_000).padStart(6, '0')
}

/** Paso con el que coincide el código (tolera ±1 paso de desfase del reloj del celular) o null. */
export function verificarTotp(secreto: string, codigo: string, ahora: Date): number | null {
  if (!/^\d{6}$/.test(codigo)) return null
  const p = pasoDe(ahora)
  for (const d of [0, -1, 1]) {
    const esperado = codigoTotp(secreto, p + d)
    if (timingSafeEqual(Buffer.from(esperado), Buffer.from(codigo))) return p + d
  }
  return null
}

export const uriTotp = (secreto: string, cuenta: string) =>
  `otpauth://totp/${encodeURIComponent(`EDUGRID:${cuenta}`)}?secret=${secreto}&issuer=EDUGRID&algorithm=SHA1&digits=6&period=${PASO_S}`

// Códigos de respaldo: 10 de 8 caracteres (XXXX-XXXX), de un solo uso. Solo se guarda su hash.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export function nuevosRespaldos(n = 10): string[] {
  return Array.from({ length: n }, () => {
    const b = randomBytes(8)
    const s = Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join('')
    return `${s.slice(0, 4)}-${s.slice(4)}`
  })
}
export const normalizarRespaldo = (c: string) => c.toUpperCase().replace(/[^0-9A-Z]/g, '')
export const hashRespaldo = (c: string) => createHash('sha256').update(`edugrid-respaldo:${normalizarRespaldo(c)}`).digest('hex')
