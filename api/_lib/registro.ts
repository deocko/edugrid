/**
 * Mensaje 49 — registro estructurado de errores del API (para soporte de la plataforma).
 *
 * Cada respuesta de error (4xx y 5xx) de /api/datos, /api/cuenta, /api/push y /api/salud queda en
 * «registro_errores» con: marca de tiempo, escuela (solo si la sesión era válida), folio de correlación,
 * endpoint, código, capa (usuario / aplicacion / base_de_datos / proveedor), severidad, un diagnóstico
 * de una línea y el mensaje técnico. La respuesta lleva el folio (cuerpo «folio» y encabezado
 * «x-edugrid-folio») para que la escuela lo dicte y soporte lo busque tal cual en /plataforma.
 *
 * Sin datos personales: nunca se guarda el cuerpo de la petición, ni la consulta (?…), ni encabezados.
 * El mensaje y la traza pasan por `limpiar`, que quita correos, teléfonos, CURP, RFC, números largos,
 * tokens y todo lo que va entre comillas (donde los errores de JavaScript y Postgres citan valores).
 * Retención: 90 días (la política RLS solo deja borrar lo más viejo; se purga sola de vez en cuando).
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { FaltaConfiguracion } from './db.js'
import { enContexto, enEscuela } from './servicio.js'
import { ErrorCuenta, escuelaDelToken, huella } from './cuentas.js'
import { TABLAS } from './tablas.js'
import { TABLAS_CUENTAS } from './esquema.js'

export type Capa = 'usuario' | 'aplicacion' | 'base_de_datos' | 'proveedor'
export type Severidad = 'aviso' | 'error' | 'critico'
export const CAPAS: Capa[] = ['usuario', 'aplicacion', 'base_de_datos', 'proveedor']
export const SEVERIDADES: Severidad[] = ['aviso', 'error', 'critico']
export const DIAS_RETENCION_LOGS = 90

/** Lo que el registro sabe de la petición en curso (se llena mientras corre el manejador). */
export interface Traza {
  folio: string
  /** Escuela de la sesión YA VALIDADA (nunca lo que diga el navegador). */
  escuela: string | null
  /** El error que atrapó el manejador (si lo hubo): de aquí salen capa, código y traza. */
  error?: unknown
}

const almacen = new AsyncLocalStorage<Traza>()

/** Lo llama `sesionDe` cuando la sesión es válida: el error queda ligado a esa escuela. */
export const anotarEscuela = (escuela: string) => {
  const t = almacen.getStore()
  if (t) t.escuela = escuela
}

/** Lo llama `fallo`: guarda el error original para clasificarlo (la respuesta solo lleva el texto amable). */
export const anotarError = (e: unknown) => {
  const t = almacen.getStore()
  if (t && t.error === undefined) t.error = e
}

// Sin 0/O ni 1/I/L: el folio se dicta por teléfono.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

/** Folio de correlación: E-AAMMDD-XXXXXX (fecha de México no hace falta: es solo para leerlo fácil). */
export function nuevoFolio(ahora: Date): string {
  const f = ahora.toISOString().slice(2, 10).replaceAll('-', '')
  const b = randomBytes(6)
  return `E-${f}-${Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join('')}`
}

export const esFolio = (v: unknown): v is string => typeof v === 'string' && /^E-\d{6}-[2-9A-HJKMNP-Z]{6}$/.test(v)

/** Tablas de la base (Postgres las cita entre comillas en sus errores): esas sí se conservan. */
const IDENTIFICADORES = new Set<string>([
  ...Object.values(TABLAS),
  ...TABLAS_CUENTAS.map((t) => t.replaceAll('"', '')),
  'escuelas', 'adjuntos', 'respaldos', 'respaldo_config', 'suscripciones', 'suscripcion_estado', 'aceptaciones_contrato',
  'conekta_escuela', 'conekta_plataforma', 'monitoreo_escuelas', 'push_subscriptions', 'registro_errores', 'bitacora_plataforma',
  'plataforma_2fa', 'plataforma_pases', 'licencia_consecutivos', 'edugrid_migraciones', 'datos_fiscales', 'cfdi_suscripcion',
])
/** Una tabla conocida o un identificador con guion bajo (restricción, índice): nunca un nombre de persona. */
const esIdentificador = (s: string) => IDENTIFICADORES.has(s) || /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(s)

/**
 * Quita de un texto técnico cualquier dato personal que pudiera venir citado: correos, CURP, RFC,
 * teléfonos y números largos (CLABE, tarjeta), tokens, «Key (campo)=(valor)» de Postgres y todo
 * lo que va entre comillas. Lo que queda son nombres de funciones, archivos, tablas y códigos.
 */
export function limpiar(texto: string, max = 600): string {
  return (
    texto
      // Postgres: «Key (correo)=(ana@x.mx) already exists» / «Failing row contains (…)».
      .replace(/\)=\([^)]*\)/g, ')=([dato])')
      .replace(/contains \([^)]*\)/gi, 'contains ([dato])')
      // Todo lo citado: "…", '…', «…», `…` (JSON.parse cita el texto que recibió).
      // (con comillas escapadas adentro: un JSON dentro de otro se va completo)
      .replace(/"(?:[^"\\\n]|\\.)*"/g, (m) => (esIdentificador(m.slice(1, -1)) ? m : '"[dato]"'))
      .replace(/'(?:[^'\\\n]|\\.)*'/g, "'[dato]'")
      .replace(/«[^»\n]*»/g, '«[dato]»')
      .replace(/`[^`\n]*`/g, '`[dato]`')
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
      .replace(/\b[A-Z][AEIOUX][A-Z]{2}\d{6}[HM][A-Z]{5}[A-Z0-9]\d\b/gi, '[curp]')
      .replace(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/gi, '[rfc]')
      // (un número suelto: no el pegado a letras o guiones, así el folio E-AAMMDD-XXXXXX se conserva)
      .replace(/(?<![\w-])\+?\d[\d\s().-]{7,}\d/g, '[número]')
      .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[token]')
      .slice(0, max)
  )
}

/** Solo las líneas «at …» de la pila (dónde falló), sin el mensaje (que ya va limpio aparte). */
function trazaDe(e: unknown): string | null {
  if (!(e instanceof Error) || !e.stack) return null
  const lineas = e.stack
    .split('\n')
    .filter((l) => /^\s+at /.test(l))
    .slice(0, 12)
    .map((l) => limpiar(l.trim(), 300))
  return lineas.length ? lineas.join('\n') : null
}

const codigoDe = (e: unknown): string | null => {
  const c = typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined
  return typeof c === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(c) ? c : null
}

const PROVEEDORES: [RegExp, string][] = [
  [/conekta/i, 'Conekta'],
  [/resend|correo/i, 'Resend'],
  [/recaptcha/i, 'reCAPTCHA'],
  [/web-?push|push service|vapid/i, 'Web Push'],
  [/\bs3\b|\br2\b|copia externa/i, 'R2/S3'],
  [/vercel/i, 'Vercel'],
]

/** Proveedor externo que falló, por el mensaje o (si no lo dice) por el endpoint. */
function proveedorDe(mensaje: string, endpoint: string): string {
  for (const [re, nombre] of PROVEEDORES) if (re.test(mensaje)) return nombre
  if (/conekta|contratar|suscripcion/.test(endpoint)) return 'Conekta'
  if (/invitar|reenviar|recuperar|recibo|recordatorios/.test(endpoint)) return 'Resend'
  if (/push/.test(endpoint)) return 'Web Push'
  if (/respaldo/.test(endpoint)) return 'R2/S3'
  return 'externo'
}

const esErrorDeBase = (e: unknown, mensaje: string): boolean => {
  const c = codigoDe(e)
  // SQLSTATE de Postgres (5 caracteres) salvo P0002, que es «no existe el registro» (tema de usuario).
  if (c && /^[0-9A-Z]{5}$/.test(c) && c !== 'P0002') return true
  if (c && /^(ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN)$/.test(c)) return true
  if (e instanceof FaltaConfiguracion && /DATABASE_URL|base/i.test(mensaje)) return true
  return /neon|postgres|database|connection terminated|too many connections|NeonDbError/i.test(`${mensaje} ${e instanceof Error ? e.name : ''}`)
}

export interface Clasificacion {
  capa: Capa
  severidad: Severidad
  codigo: string
  diagnostico: string
}

/** Clasificación automática del error y diagnóstico en una línea. */
export function clasificar(estado: number, error: unknown, mensaje: string, endpoint: string): Clasificacion {
  const codigo = codigoDe(error) ?? `HTTP_${estado}`
  if (estado === 502 || estado === 504 || (estado >= 500 && error instanceof Error && /conekta|resend|recaptcha|web-?push/i.test(error.message))) {
    const p = proveedorDe(mensaje, endpoint)
    return { capa: 'proveedor', severidad: 'error', codigo, diagnostico: `Falló el proveedor ${p}: no respondió o rechazó la operación.` }
  }
  if (estado >= 500 && esErrorDeBase(error, mensaje)) return { capa: 'base_de_datos', severidad: 'critico', codigo, diagnostico: 'Falló la base de datos (consulta o conexión).' }
  if (estado < 500) {
    const d =
      estado === 401
        ? 'La sesión de la persona terminó o no es válida (tema de usuario).'
        : estado === 402
          ? 'La prueba gratis o la suscripción de la escuela no permite esta acción.'
          : estado === 403
            ? 'La persona no tiene permiso para esta acción (rol, producto o lista de la plataforma).'
            : estado === 404
              ? 'Se pidió algo que no existe (registro, acción o escuela).'
              : estado === 405
                ? 'La app llamó al endpoint con un método que no admite.'
                : estado === 429
                  ? 'Demasiados intentos seguidos.'
                  : 'La escuela mandó un dato inválido.'
    return { capa: 'usuario', severidad: 'aviso', codigo, diagnostico: d }
  }
  if (error instanceof FaltaConfiguracion || estado === 503)
    return { capa: 'aplicacion', severidad: 'critico', codigo, diagnostico: 'Falta configuración del servidor (variable de entorno) o el servicio está apagado.' }
  return { capa: 'aplicacion', severidad: 'error', codigo, diagnostico: 'Error de la aplicación (posible bug): revisar la traza.' }
}

export interface RegistroError extends Clasificacion {
  folio: string
  at: string
  escuela: string | null
  endpoint: string
  metodo: string
  estado: number
  mensaje: string
  traza: string | null
  ms: number
}

/** Endpoint sin la consulta (?…): ahí podría venir un correo o un token. */
export function endpointDe(req: Request): string {
  const p = new URL(req.url).pathname.replace(/\/+$/, '')
  return p.replace(/[^\w/.-]/g, '').slice(0, 120) || '/'
}

let insertados = 0

/** Guarda el error. Si la base no responde, queda al menos la línea estructurada en los logs del servidor. */
export async function guardarError(db: Ejecutor | null, r: RegistroError): Promise<boolean> {
  // Siempre una línea JSON (Runtime Logs de Vercel) con lo mismo que la tabla: nada personal.
  console.error(`[edugrid-error] ${JSON.stringify({ ...r, traza: r.traza ? r.traza.split('\n')[0] : null })}`)
  if (!db) return false
  try {
    await enContexto(db, {}, [
      {
        // Sin «on conflict»: Postgres pediría permiso de LEER la tabla, y la petición solo puede anotar.
        text: `insert into "registro_errores" (folio, at, school_id, endpoint, metodo, estado, codigo, capa, severidad, mensaje, traza, diagnostico, ms)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        params: [r.folio, r.at, r.escuela, r.endpoint, r.metodo, r.estado, r.codigo, r.capa, r.severidad, r.mensaje, r.traza, r.diagnostico, r.ms],
      },
    ])
    // Retención de 90 días: una purga de vez en cuando (la política RLS no deja borrar nada más nuevo).
    if (++insertados % 50 === 1) await purgarLogs(db, new Date(r.at))
    return true
  } catch (e) {
    console.error(`[edugrid-error] no se pudo guardar el folio ${r.folio}: ${limpiar(e instanceof Error ? e.message : String(e), 200)}`)
    return false
  }
}

export async function purgarLogs(db: Ejecutor, ahora: Date): Promise<void> {
  await enContexto(db, { 'edugrid.plataforma': 'si' }, [
    { text: `delete from "registro_errores" where at < $1::timestamptz - interval '${DIAS_RETENCION_LOGS} days'`, params: [ahora.toISOString()] },
  ])
}

async function escuelaDeSesion(db: Ejecutor, req: Request, ahora: Date): Promise<string | null> {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]
  const escuela = token ? escuelaDelToken(token) : null
  if (!token || !escuela) return null
  try {
    const [f] = (await enEscuela(db, escuela, [{ text: `select 1 as ok from "sesiones" where school_id = $1 and token = $2 and cerrada_at is null and expira_at > $3`, params: [escuela, huella(token), ahora] }]))[0] ?? []
    return f ? escuela : null
  } catch {
    return null
  }
}

export interface OpcionesRegistro {
  ejecutor: () => Ejecutor
  ahora?: () => Date
}

/**
 * Envuelve un manejador del API: le da un folio a la petición, y si la respuesta es de error, la
 * clasifica, la guarda y agrega el folio a la respuesta (cuerpo JSON «folio» y encabezado).
 */
export function conRegistro<E extends OpcionesRegistro>(manejador: (req: Request, entorno: E) => Promise<Response>) {
  return async (req: Request, entorno: E): Promise<Response> => {
    const ahora = (entorno.ahora ?? (() => new Date()))()
    const inicio = Date.now()
    const traza: Traza = { folio: nuevoFolio(ahora), escuela: null }
    const res = await almacen.run(traza, () => manejador(req, entorno))
    if (res.status < 400) return res
    let cuerpo: Record<string, unknown> = {}
    const texto = await res.text()
    try {
      const c = JSON.parse(texto) as unknown
      if (typeof c === 'object' && c !== null && !Array.isArray(c)) cuerpo = c as Record<string, unknown>
    } catch {
      /* sin cuerpo JSON: se responde uno con el folio */
    }
    const endpoint = endpointDe(req)
    const e = traza.error
    // El mensaje técnico: el del error original (si lo hubo) o el que vio la persona; siempre limpio.
    const crudo = e instanceof Error ? `${e.name === 'Error' ? '' : `${e.name}: `}${e.message}` : typeof cuerpo.error === 'string' ? cuerpo.error : `HTTP ${res.status}`
    const c = clasificar(res.status, e, crudo, endpoint)
    let db: Ejecutor | null = null
    try {
      db = entorno.ejecutor()
    } catch {
      db = null
    }
    // El error salió antes de leer la sesión (por ejemplo, un cuerpo inválido): se valida aquí el token
    // para ligar el error a su escuela. Un token falso o vencido no se liga a ninguna.
    if (!traza.escuela && db) traza.escuela = await escuelaDeSesion(db, req, ahora)
    await guardarError(db, {
      ...c,
      folio: traza.folio,
      at: ahora.toISOString(),
      escuela: traza.escuela,
      endpoint,
      metodo: req.method.slice(0, 10),
      estado: res.status,
      mensaje: limpiar(crudo),
      traza: res.status >= 500 && !(e instanceof ErrorCuenta) ? trazaDe(e) : null,
      ms: Date.now() - inicio,
    })
    const h = new Headers(res.headers)
    h.set('x-edugrid-folio', traza.folio)
    h.delete('content-length')
    return new Response(JSON.stringify({ ...cuerpo, folio: traza.folio }), { status: res.status, statusText: res.statusText, headers: h })
  }
}

/**
 * Mensaje 65 — un correo que no salió NO es un error de la respuesta (recuperar contraseña siempre responde
 * 200 con el mismo texto, para no revelar qué correos existen), pero sí debe quedar diagnosticado. Anota en
 * «registro_errores» un renglón por cada causa distinta: estado y código del proveedor, su mensaje ya limpio y
 * el diagnóstico en español. Nunca el destinatario, la liga ni la llave; tampoco la escuela (no hay sesión).
 * Devuelve los folios anotados.
 */
export async function anotarFallosCorreo(
  db: Ejecutor | null,
  req: Request,
  ahora: Date,
  fallos: { estado: number; codigo: string; mensaje: string; causa: string; diagnostico: string }[],
  produccion: boolean,
): Promise<string[]> {
  const unicos = [...new Map(fallos.map((f) => [`${f.causa}|${f.codigo}|${f.estado}`, f])).values()]
  const folios: string[] = []
  for (const f of unicos) {
    const configuracion = f.causa === 'llave-ausente' || f.causa === 'remitente-invalido'
    const severidad: Severidad =
      f.causa === 'llave-ausente' ? (produccion ? 'critico' : 'aviso') : configuracion || f.causa === 'llave-invalida' || f.causa === 'dominio-sin-verificar' || f.causa === 'remitente-rechazado' ? 'critico' : 'error'
    const folio = nuevoFolio(ahora)
    folios.push(folio)
    await guardarError(db, {
      folio,
      at: ahora.toISOString(),
      escuela: null,
      endpoint: endpointDe(req),
      metodo: req.method.slice(0, 10),
      // Sin respuesta del proveedor (falta configuración o no hubo red): 503, como el resto de faltas de configuración.
      estado: f.estado || 503,
      codigo: `RESEND_${f.codigo}`.slice(0, 40),
      capa: configuracion ? 'aplicacion' : 'proveedor',
      severidad,
      mensaje: limpiar(`Correo no enviado (Resend ${f.estado || 'sin llamada'} ${f.codigo}): ${f.mensaje}`),
      traza: null,
      diagnostico: f.diagnostico,
      ms: 0,
    })
  }
  return folios
}
