/**
 * Envío de correos de EDUGRID con adaptadores, igual que el CFDI (src/cfdi/pac.ts):
 * las pantallas y la API solo conocen `AdaptadorCorreo`.
 *
 * - CorreoDemo (por omisión): NO envía nada. Registra en el log del servidor a
 *   quién iba y el asunto (nunca la liga: es una credencial). Las invitaciones
 *   muestran su liga en pantalla fuera de producción; la recuperación de
 *   contraseña nunca la muestra.
 * - CorreoResend: se activa solo si existe la variable de entorno RESEND_API_KEY.
 *   El remitente sale de EDUGRID_CORREO_REMITENTE (Mensaje 65). Si falta, se usa
 *   REMITENTE_POR_OMISION, «EDUGRID <no-responder@edugrid.mx>», que solo entrega
 *   cuando el dominio edugrid.mx está verificado en Resend (docs/CORREO-RESEND.md).
 *   Si la variable existe pero no es una dirección válida, NO se llama a Resend:
 *   el envío falla con el código «remitente_invalido» y queda en el registro.
 *   Las llaves nunca van en el código ni en los registros.
 *
 * Mensaje 65: cada envío fallido trae `error` (estado HTTP, código y mensaje del
 * proveedor, ya limpios de correos y tokens) y un diagnóstico en español, para
 * saber desde /plataforma si el dominio no está verificado, la llave es inválida
 * o el remitente fue rechazado.
 */

export interface Mensaje {
  para: string
  asunto: string
  texto: string
  html: string
  /** Mensaje 40: archivos adjuntos (PDF de la licencia y de los términos), en base64. */
  adjuntos?: { nombre: string; base64: string }[]
}

export interface ResultadoEnvio {
  para: string
  enviado: boolean
  /** Por qué no se envió (solo si `enviado` es false). */
  motivo?: string
  /** Mensaje 65: detalle técnico del fallo para el registro de errores (nunca para la pantalla). */
  error?: ErrorProveedor
}

/** Causa probable del fallo, para el diagnóstico del registro. */
export type CausaCorreo = 'llave-ausente' | 'remitente-invalido' | 'dominio-sin-verificar' | 'llave-invalida' | 'remitente-rechazado' | 'limite' | 'sin-conexion' | 'otro'

export interface ErrorProveedor {
  /** Estado HTTP del proveedor (0 si no hubo respuesta o ni siquiera se llamó). */
  estado: number
  /** Código del proveedor («validation_error», «invalid_api_key»…) o uno propio («remitente_invalido»). */
  codigo: string
  /** Mensaje del proveedor sin correos, tokens ni nada citado. */
  mensaje: string
  causa: CausaCorreo
  /** Una línea en español: qué pasó y qué revisar. */
  diagnostico: string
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
    mensajes.forEach(() => console.warn(`[edugrid-correo] Modo demo (falta RESEND_API_KEY): no se envió un correo.`))
    return mensajes.map((m) => ({
      para: m.para,
      enviado: false,
      motivo: 'Modo demo: el correo no se envía, la liga se muestra en pantalla.',
      error: { estado: 0, codigo: 'llave_ausente', mensaje: 'Falta RESEND_API_KEY: el correo no se envió.', causa: 'llave-ausente', diagnostico: DIAGNOSTICOS['llave-ausente'] },
    }))
  }
}

/** Remitente de prueba de Resend (no requiere dominio verificado, solo entrega al dueño de la cuenta). */
export const REMITENTE_PRUEBA = 'EDUGRID <onboarding@resend.dev>'
/** Mensaje 65: remitente cuando falta EDUGRID_CORREO_REMITENTE. Entrega en cuanto edugrid.mx esté verificado en Resend. */
export const REMITENTE_POR_OMISION = 'EDUGRID <no-responder@edugrid.mx>'

export const DIAGNOSTICOS: Record<CausaCorreo, string> = {
  'llave-ausente': 'Falta RESEND_API_KEY en Vercel: el correo no se envía (modo demo).',
  'remitente-invalido': 'EDUGRID_CORREO_REMITENTE no es una dirección válida (usa «EDUGRID <no-responder@edugrid.mx>»): no se llamó a Resend.',
  'dominio-sin-verificar': 'Resend rechazó el envío: el dominio del remitente no está verificado (revisa los registros DNS en Resend → Domains).',
  'llave-invalida': 'Resend rechazó la llave: RESEND_API_KEY es inválida, fue revocada o no tiene permiso de envío.',
  'remitente-rechazado': 'Resend rechazó el remitente: revisa el formato de EDUGRID_CORREO_REMITENTE y que su dominio sea el verificado.',
  limite: 'Resend limitó los envíos (demasiadas peticiones o cuota diaria agotada).',
  'sin-conexion': 'No hubo conexión con Resend (red o servicio caído).',
  otro: 'Resend rechazó el envío por otro motivo: revisa el código y el mensaje del proveedor.',
}

/** Quita correos, tokens, llaves y lo citado de un mensaje del proveedor (puede citar el remitente o el destinatario). */
export function limpiarMensajeProveedor(texto: string): string {
  return texto
    .replace(/\bre_[A-Za-z0-9_]+/g, '[llave]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '"[dato]"')
    .replace(/`[^`\n]*`/g, '`[dato]`')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[token]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

/** Causa probable a partir del estado HTTP, el código («name») y el mensaje de Resend. */
export function causaDe(estado: number, codigo: string, mensaje: string): CausaCorreo {
  if (/domain.*not verified|not verified.*domain|verify your domain/i.test(mensaje)) return 'dominio-sin-verificar'
  if (/api[_ ]?key/i.test(codigo) || estado === 401 || /api key/i.test(mensaje)) return 'llave-invalida'
  if (/from/i.test(codigo) || /\bfrom\b|sender/i.test(mensaje)) return 'remitente-rechazado'
  if (estado === 429 || /rate_limit|quota/i.test(codigo)) return 'limite'
  return 'otro'
}

/** Lee la respuesta de error de Resend ({ statusCode, name, message }) sin guardar nada personal. */
export async function errorDeResend(r: Response): Promise<ErrorProveedor> {
  const crudo = await r.text().catch(() => '')
  let codigo = `HTTP_${r.status}`
  let mensaje = ''
  try {
    const j = JSON.parse(crudo) as { name?: unknown; message?: unknown }
    if (typeof j.name === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(j.name)) codigo = j.name
    if (typeof j.message === 'string') mensaje = j.message
  } catch {
    mensaje = crudo
  }
  const causa = causaDe(r.status, codigo, mensaje)
  return { estado: r.status, codigo, mensaje: limpiarMensajeProveedor(mensaje) || `HTTP ${r.status}`, causa, diagnostico: DIAGNOSTICOS[causa] }
}

const ERROR_SIN_CONEXION: ErrorProveedor = { estado: 0, codigo: 'sin_conexion', mensaje: 'Sin conexión con Resend.', causa: 'sin-conexion', diagnostico: DIAGNOSTICOS['sin-conexion'] }

/**
 * Valida el remitente: «correo@dominio» o «Nombre <correo@dominio>», sin saltos de línea
 * (un salto permitiría inyectar encabezados). Devuelve el dominio para /api/salud.
 */
export function leerRemitente(texto: string): { valido: true; dominio: string } | { valido: false } {
  const t = texto.trim()
  if (!t || t.length > 200 || /[\r\n]/.test(t)) return { valido: false }
  const m = /^(?:[^<>"\r\n]{1,80}\s*<([^<>\s]+)>|([^<>\s]+))$/.exec(t)
  const c = /^[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/.exec(m?.[1] ?? m?.[2] ?? '')
  return c ? { valido: true, dominio: c[1]!.toLowerCase() } : { valido: false }
}

/** Mensaje 65: estado del correo para /api/salud (nunca la llave ni la dirección completa del remitente). */
export interface EstadoCorreo {
  proveedor: 'Resend' | 'demo'
  llave: 'presente' | 'ausente'
  remitente: 'configurado' | 'por-omision' | 'invalido'
  /** Dominio desde el que se envía (debe estar verificado en Resend). null si el remitente es inválido. */
  dominioRemitente: string | null
  /** true si el servidor puede intentar enviar (llave y remitente válidos). La verificación del dominio solo la sabe Resend. */
  listo: boolean
  diagnostico: string
}

export function estadoCorreo(variables: Record<string, string | undefined>): EstadoCorreo {
  const llave = (variables.RESEND_API_KEY ?? '').trim() ? 'presente' : 'ausente'
  const bruto = (variables.EDUGRID_CORREO_REMITENTE ?? '').trim()
  const r = leerRemitente(bruto || REMITENTE_POR_OMISION)
  const remitente = !bruto ? 'por-omision' : r.valido ? 'configurado' : 'invalido'
  const dominioRemitente = r.valido ? r.dominio : null
  const diagnostico =
    llave === 'ausente'
      ? DIAGNOSTICOS['llave-ausente']
      : remitente === 'invalido'
        ? DIAGNOSTICOS['remitente-invalido']
        : remitente === 'por-omision'
          ? `Sin EDUGRID_CORREO_REMITENTE: se envía como ${REMITENTE_POR_OMISION} (requiere ${dominioRemitente} verificado en Resend).`
          : `Listo para enviar desde ${dominioRemitente} (debe estar verificado en Resend).`
  return { proveedor: llave === 'presente' ? 'Resend' : 'demo', llave, remitente, dominioRemitente, listo: llave === 'presente' && remitente !== 'invalido', diagnostico }
}

export class CorreoResend implements AdaptadorCorreo {
  readonly nombre = 'Resend'
  readonly demo = false
  private readonly llave: string
  private readonly remitente: string
  private readonly remitenteValido: boolean

  constructor(llave: string, remitente: string) {
    this.llave = llave
    this.remitente = remitente.trim() || REMITENTE_POR_OMISION
    this.remitenteValido = leerRemitente(this.remitente).valido
    if (!remitente.trim()) console.warn(`[edugrid-correo] Falta EDUGRID_CORREO_REMITENTE: se usa ${REMITENTE_POR_OMISION} (requiere edugrid.mx verificado en Resend).`)
    else if (!this.remitenteValido) console.error('[edugrid-correo] EDUGRID_CORREO_REMITENTE no es una dirección válida: no se enviará ningún correo.')
  }

  async enviar(mensajes: Mensaje[]): Promise<ResultadoEnvio[]> {
    // Sin remitente válido no se llama a Resend: el fallo queda diagnosticado en el registro.
    if (!this.remitenteValido) {
      const error: ErrorProveedor = { estado: 0, codigo: 'remitente_invalido', mensaje: 'EDUGRID_CORREO_REMITENTE no es una dirección válida.', causa: 'remitente-invalido', diagnostico: DIAGNOSTICOS['remitente-invalido'] }
      return mensajes.map((m) => ({ para: m.para, enviado: false, motivo: 'El servicio de correo no está bien configurado.', error }))
    }
    const salida: ResultadoEnvio[] = []
    // Con adjuntos va uno por uno a /emails (el envío por lotes de Resend no acepta adjuntos).
    for (const m of mensajes.filter((x) => x.adjuntos?.length)) salida.push(await this.enviarUno(m))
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
          const error = await errorDeResend(r)
          console.error('[edugrid-correo] Resend respondió', r.status, error.codigo, error.mensaje)
          salida.push(...parte.map((m) => ({ para: m.para, enviado: false, motivo: `El servicio de correo respondió con error ${r.status}.`, error })))
        } else salida.push(...parte.map((m) => ({ para: m.para, enviado: true })))
      } catch {
        console.error('[edugrid-correo] Sin conexión con Resend')
        salida.push(...parte.map((m) => ({ para: m.para, enviado: false, motivo: 'No se pudo conectar con el servicio de correo.', error: ERROR_SIN_CONEXION })))
      }
    }
    return salida
  }

  private async enviarUno(m: Mensaje): Promise<ResultadoEnvio> {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${this.llave}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: this.remitente, to: [m.para], subject: m.asunto, text: m.texto, html: m.html, attachments: (m.adjuntos ?? []).map((a) => ({ filename: a.nombre, content: a.base64 })) }),
      })
      if (r.ok) return { para: m.para, enviado: true }
      const error = await errorDeResend(r)
      console.error('[edugrid-correo] Resend respondió', r.status, error.codigo, error.mensaje)
      return { para: m.para, enviado: false, motivo: `El servicio de correo respondió con error ${r.status}.`, error }
    } catch {
      console.error('[edugrid-correo] Sin conexión con Resend')
      return { para: m.para, enviado: false, motivo: 'No se pudo conectar con el servicio de correo.', error: ERROR_SIN_CONEXION }
    }
  }
}

/** Elige el adaptador según las variables de entorno del servidor. */
export function correoDe(variables: Record<string, string | undefined>): AdaptadorCorreo {
  const llave = (variables.RESEND_API_KEY ?? '').trim()
  if (llave) return new CorreoResend(llave, variables.EDUGRID_CORREO_REMITENTE ?? '')
  return new CorreoDemo()
}

const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

/** Correo con un botón: invitación o recuperación de contraseña. */
export function mensajeConLiga(o: { para: string; asunto: string; saludo: string; parrafos: string[]; boton: string; liga: string; pie: string; /** Mensaje 125: las palabras del giro de la escuela. */ enGiro?: (t: string) => string }): Mensaje {
  if (o.enGiro) {
    const g = o.enGiro
    return mensajeConLiga({ ...o, enGiro: undefined, asunto: g(o.asunto), saludo: o.saludo, parrafos: o.parrafos.map(g), boton: g(o.boton), pie: g(o.pie) })
  }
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
