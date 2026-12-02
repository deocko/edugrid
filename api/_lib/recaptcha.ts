// Verificación de reCAPTCHA v3 (Mensaje 23): protege el registro de escuela y la aceptación de
// invitaciones. Misma forma que el adaptador de correo: una interfaz, un modo demo y el real.
//   - Sin RECAPTCHA_SECRET: RecaptchaDemo, acepta siempre (también sin token).
//   - Con RECAPTCHA_SECRET: RecaptchaGoogle, pregunta a Google y exige success y score >= 0.5.
// La llave secreta solo vive en las variables del servidor; nunca en el código.

export interface ResultadoRecaptcha {
  ok: boolean
  /** Por qué no pasó (solo para la bitácora del servidor; al navegador va un mensaje genérico). */
  motivo?: string
  score?: number
}

export interface VerificadorRecaptcha {
  readonly nombre: string
  /** true si no verifica de verdad. */
  readonly demo: boolean
  verificar(token: unknown, ip?: string | null): Promise<ResultadoRecaptcha>
}

export class RecaptchaDemo implements VerificadorRecaptcha {
  readonly nombre = 'reCAPTCHA demo (no verifica)'
  readonly demo = true
  async verificar(): Promise<ResultadoRecaptcha> {
    return { ok: true, motivo: 'Modo demo: falta RECAPTCHA_SECRET.' }
  }
}

export const URL_SITEVERIFY = 'https://www.google.com/recaptcha/api/siteverify'
export const SCORE_MINIMO = 0.5

export class RecaptchaGoogle implements VerificadorRecaptcha {
  readonly nombre = 'Google reCAPTCHA v3'
  readonly demo = false
  private readonly secreto: string
  private readonly pedir: typeof fetch

  /** `pedir` permite a las pruebas simular la respuesta de Google sin red. */
  constructor(secreto: string, pedir: typeof fetch = fetch) {
    this.secreto = secreto
    this.pedir = pedir
  }

  async verificar(token: unknown, ip?: string | null): Promise<ResultadoRecaptcha> {
    if (typeof token !== 'string' || token.length < 10 || token.length > 4000) return { ok: false, motivo: 'Sin token.' }
    const cuerpo = new URLSearchParams({ secret: this.secreto, response: token })
    if (ip) cuerpo.set('remoteip', ip)
    let r: Response
    try {
      r = await this.pedir(URL_SITEVERIFY, { method: 'POST', body: cuerpo, headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000) })
    } catch (e) {
      return { ok: false, motivo: `Google no respondió: ${e instanceof Error ? e.message : String(e)}` }
    }
    if (!r.ok) return { ok: false, motivo: `Google respondió ${r.status}.` }
    const d = (await r.json().catch(() => ({}))) as { success?: boolean; score?: number; 'error-codes'?: string[] }
    const score = typeof d.score === 'number' ? d.score : undefined
    if (d.success !== true) return { ok: false, motivo: `success=false (${(d['error-codes'] ?? []).join(', ')})`, score }
    if (score === undefined || score < SCORE_MINIMO) return { ok: false, motivo: `score ${score ?? '—'} < ${SCORE_MINIMO}`, score }
    return { ok: true, score }
  }
}

/** Elige el verificador según las variables de entorno del servidor. */
export function recaptchaDe(variables: Record<string, string | undefined>): VerificadorRecaptcha {
  const secreto = (variables.RECAPTCHA_SECRET ?? '').trim()
  return secreto ? new RecaptchaGoogle(secreto) : new RecaptchaDemo()
}
