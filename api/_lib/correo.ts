/**
 * Envío de correos de EDUGRID con adaptadores, igual que el CFDI (src/cfdi/pac.ts):
 * las pantallas y la API solo conocen `AdaptadorCorreo`.
 *
 * - CorreoDemo (por omisión): NO envía nada. Registra en el log del servidor a
 *   quién iba y el asunto (nunca la liga: es una credencial). Las invitaciones
 *   muestran su liga en pantalla fuera de producción; la recuperación de
 *   contraseña nunca la muestra.
 * - CorreoResend: se activa solo si existe la variable de entorno RESEND_API_KEY.
 *   El remitente sale de EDUGRID_CORREO_REMITENTE (un correo del dominio propio,
 *   verificado en Resend). Si falta, se usa el remitente de prueba de Resend
 *   (onboarding@resend.dev), que solo entrega al correo dueño de la cuenta de
 *   Resend. Las llaves nunca van en el código.
 */

export interface Adjunto {
  nombre: string
  /** Contenido en base64. */
  contenido: string
}

export interface Mensaje {
  para: string
  asunto: string
  texto: string
  html: string
  /** Mensaje 40: PDF adjuntos (licencia y términos). Con adjuntos, Resend recibe el correo solo (no en lote). */
  adjuntos?: Adjunto[]
}

export interface ResultadoEnvio {
  para: string
  enviado: boolean
  /** Por qué no se envió (solo si `enviado` es false). */
  motivo?: string
}

export interface AdaptadorCorreo {
  readonly nombre: string
  /** true si no envía de verdad (las ligas se muestran en pantalla). */
  readonly demo: boolean
  enviar(mensajes: Mensaje[]): Promise<ResultadoEnvio[]>
}

export class CorreoDemo implements AdaptadorCorreo {
  readonly nombre = 'Correo demo (no envía)'
  readonly demo = true
  async enviar(mensajes: Mensaje[]): Promise<ResultadoEnvio[]> {
    for (const m of mensajes) console.warn(`[edugrid-correo] Modo demo (falta RESEND_API_KEY): no se envió el correo a ${m.para} · ${m.asunto}`)
    return mensajes.map((m) => ({ para: m.para, enviado: false, motivo: 'Modo demo: el correo no se envía, la liga se muestra en pantalla.' }))
  }
}

/** Remitente de prueba de Resend (no requiere dominio verificado). */
export const REMITENTE_PRUEBA = 'EDUGRID <onboarding@resend.dev>'

export class CorreoResend implements AdaptadorCorreo {
  readonly nombre = 'Resend'
  readonly demo = false
  private readonly llave: string
  private readonly remitente: string

  constructor(llave: string, remitente: string) {
    this.llave = llave
    this.remitente = remitente || REMITENTE_PRUEBA
    if (!remitente) console.warn('[edugrid-correo] Falta EDUGRID_CORREO_REMITENTE: se usa el remitente de prueba de Resend, que solo entrega al correo dueño de la cuenta.')
  }

  async enviar(mensajes: Mensaje[]): Promise<ResultadoEnvio[]> {
    const salida: ResultadoEnvio[] = []
    // El lote de Resend no lleva adjuntos: esos correos van uno por uno a /emails.
    for (const m of mensajes.filter((x) => x.adjuntos?.length)) salida.push(await this.unoConAdjuntos(m))
    const sinAdjuntos = mensajes.filter((x) => !x.adjuntos?.length)
    // Resend acepta hasta 100 correos por petición en /emails/batch.
    for (let i = 0; i < sinAdjuntos.length; i += 100) {
      const parte = sinAdjuntos.slice(i, i + 100)
      try {
        const r = await fetch('https://api.resend.com/emails/batch', {
          method: 'POST',
          headers: { authorization: `Bearer ${this.llave}`, 'content-type': 'application/json' },
          body: JSON.stringify(parte.map((m) => ({ from: this.remitente, to: [m.para], subject: m.asunto, text: m.texto, html: m.html }))),
        })
        if (!r.ok) {
          const detalle = await r.text().catch(() => '')
          console.error('[edugrid-correo] Resend respondió', r.status, detalle.slice(0, 300))
          salida.push(...parte.map((m) => ({ para: m.para, enviado: false, motivo: `El servicio de correo respondió con error ${r.status}.` })))
        } else salida.push(...parte.map((m) => ({ para: m.para, enviado: true })))
      } catch (e) {
        console.error('[edugrid-correo] Sin conexión con Resend', e)
        salida.push(...parte.map((m) => ({ para: m.para, enviado: false, motivo: 'No se pudo conectar con el servicio de correo.' })))
      }
    }
    return salida
  }

  private async unoConAdjuntos(m: Mensaje): Promise<ResultadoEnvio> {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${this.llave}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: this.remitente,
          to: [m.para],
          subject: m.asunto,
          text: m.texto,
          html: m.html,
          attachments: (m.adjuntos ?? []).map((a) => ({ filename: a.nombre, content: a.contenido })),
        }),
      })
      if (r.ok) return { para: m.para, enviado: true }
      const detalle = await r.text().catch(() => '')
      console.error('[edugrid-correo] Resend respondió', r.status, detalle.slice(0, 300))
      return { para: m.para, enviado: false, motivo: `El servicio de correo respondió con error ${r.status}.` }
    } catch (e) {
      console.error('[edugrid-correo] Sin conexión con Resend', e)
      return { para: m.para, enviado: false, motivo: 'No se pudo conectar con el servicio de correo.' }
    }
  }
}

/** Elige el adaptador según las variables de entorno del servidor. */
export function correoDe(variables: Record<string, string | undefined>): AdaptadorCorreo {
  const llave = (variables.RESEND_API_KEY ?? '').trim()
  if (llave) return new CorreoResend(llave, (variables.EDUGRID_CORREO_REMITENTE ?? '').trim())
  return new CorreoDemo()
}

const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

/** Correo con un botón: invitación o recuperación de contraseña. */
export function mensajeConLiga(o: { para: string; asunto: string; saludo: string; parrafos: string[]; boton: string; liga: string; pie: string }): Mensaje {
  const texto = [o.saludo, '', ...o.parrafos, '', `${o.boton}: ${o.liga}`, '', o.pie, '', 'EDUGRID · La gestión escolar, en un solo lugar.'].join('\n')
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#243247">
<div style="max-width:520px;margin:0 auto;padding:24px">
<div style="background:#101d32;color:#fff;border-radius:16px 16px 0 0;padding:18px 24px;font-weight:bold;font-size:18px">EDU<span style="color:#35c5d9">GRID</span></div>
<div style="background:#fff;border-radius:0 0 16px 16px;padding:24px">
<p style="margin:0 0 12px">${escapar(o.saludo)}</p>
${o.parrafos.map((p) => `<p style="margin:0 0 12px">${escapar(p)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${escapar(o.liga)}" style="background:#1769d2;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:bold;display:inline-block">${escapar(o.boton)}</a></p>
<p style="margin:0 0 12px;font-size:13px;color:#5b6b82">Si el botón no funciona, copia esta liga en tu navegador:<br><span style="word-break:break-all">${escapar(o.liga)}</span></p>
<p style="margin:0;font-size:13px;color:#5b6b82">${escapar(o.pie)}</p>
</div>
<p style="text-align:center;font-size:12px;color:#5b6b82">EDUGRID · La gestión escolar, en un solo lugar.</p>
</div></body></html>`
  return { para: o.para, asunto: o.asunto, texto, html }
}
