/**
 * Conekta en el servidor (Mensaje 29).
 *
 *   - Cuenta de cada ESCUELA (cobro de colegiaturas, familia → escuela): el administrador pega su llave
 *     pública y su llave privada en Configuración → Cobro. La privada se cifra (AES-256-GCM) con la clave
 *     de EDUGRID_CLAVE_CIFRADO, que solo vive en las variables del servidor. Se guarda en «conekta_escuela»
 *     (school_id + RLS) y NUNCA vuelve al navegador: la API devuelve solo estado, modo, la llave pública y
 *     los últimos 4 de la privada. Al guardarlas se prueban solas, se registra el aviso de pagos (webhook)
 *     y las familias ya ven el pago en línea.
 *   - Cuenta de EDUGRID (cobro de la suscripción a las escuelas, Mensaje 19): el administrador de la
 *     plataforma (EDUGRID_ADMINS_PLATAFORMA) puede guardar llaves en «conekta_plataforma». Si hay llaves
 *     guardadas, mandan; si no, CONEKTA_PRIVATE_KEY y VITE_CONEKTA_PUBLIC_KEY. Aquí solo se configuran.
 *   - Nunca se mezclan: las colegiaturas siempre usan la cuenta de la escuela.
 *
 * Ninguna llave ni respuesta de Conekta con datos de la cuenta se escribe en los logs.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { FaltaConfiguracion } from './db.js'
import { enContexto, enEscuela, leerTodo } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import { emitirRecibo, hoyEnMexico, type ContextoCobro, type QuienCobra } from './cobro.js'
import type { ConektaPublico, Database, Payment } from '../../src/data/types'
import { chargeView } from '../../src/lib/finance.js'
import { conektaConectada } from '../../src/lib/cobro.js'
import {
  errorLlaves,
  modoDeLlave,
  SIN_CONFIGURAR,
  TEXTO_PRUEBA,
  ultimos4,
  type ConektaEstado,
  type ConektaPlataforma,
  type ModoConekta,
  type PruebaConekta,
} from '../../src/lib/conekta.js'

// ───────────────────────── Cliente HTTP de Conekta ─────────────────────────

export interface RespuestaConekta {
  estado: number
  cuerpo: Record<string, unknown>
}
/** Llama a la API de Conekta con una llave privada. Lanza si no hay red. Las pruebas usan uno simulado. */
export type ClienteConekta = (ruta: string, o: { llave: string; metodo?: 'GET' | 'POST'; cuerpo?: unknown }) => Promise<RespuestaConekta>

export const conektaReal: ClienteConekta = async (ruta, o) => {
  const res = await fetch(`https://api.conekta.io${ruta}`, {
    method: o.metodo ?? 'GET',
    headers: {
      accept: 'application/vnd.conekta-v2.1.0+json',
      'accept-language': 'es',
      'content-type': 'application/json',
      authorization: `Bearer ${o.llave}`,
    },
    body: o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo),
    signal: AbortSignal.timeout(15_000),
  })
  const cuerpo = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { estado: res.status, cuerpo }
}

/**
 * Conekta simulado, SOLO para las pruebas e2e en la computadora (EDUGRID_CONEKTA_SIMULADO=si, nunca en
 * producción). Una llave con «invalida» responde 401; con «caida», sin red. Las órdenes quedan pagadas
 * al consultarlas. No hace ninguna llamada a internet.
 */
export function conektaSimulado(): ClienteConekta {
  const ordenes = new Map<string, Record<string, unknown>>()
  return async (ruta, o) => {
    if (o.llave.includes('caida')) throw new Error('sin red (simulado)')
    if (o.llave.includes('invalida')) return { estado: 401, cuerpo: { object: 'error', type: 'authentication_error' } }
    const livemode = /live/.test(o.llave)
    if (ruta.startsWith('/webhooks')) return { estado: 200, cuerpo: o.metodo === 'POST' ? { id: 'whk_sim', url: (o.cuerpo as { url?: string })?.url } : { data: [] } }
    if (ruta === '/orders?limit=1') return { estado: 200, cuerpo: { object: 'list', data: [{ id: 'ord_sim_0', livemode }] } }
    if (ruta === '/orders' && o.metodo === 'POST') {
      const c = o.cuerpo as Record<string, unknown>
      const id = `ord_sim_${randomBytes(6).toString('hex')}`
      const tipo = ((c.charges as { payment_method: { type: string } }[] | undefined)?.[0]?.payment_method.type) ?? 'card'
      const orden: Record<string, unknown> = {
        id,
        livemode,
        amount: (c.line_items as { unit_price: number }[])[0]!.unit_price,
        currency: 'MXN',
        payment_status: 'pending_payment',
        metadata: c.metadata,
        ...(c.checkout ? { checkout: { url: `https://pay.conekta.com/checkout/sim_${id}` } } : {}),
        charges: { data: tipo === 'card' ? [] : [{ payment_method: tipo === 'spei' ? { type: 'spei', clabe: '646180111812345678' } : { type: 'cash', reference: '93000012345678' } }] },
      }
      ordenes.set(id, orden)
      return { estado: 200, cuerpo: orden }
    }
    const m = /^\/orders\/([\w-]+)$/.exec(ruta)
    if (m) {
      const orden = ordenes.get(m[1]!)
      if (!orden) return { estado: 404, cuerpo: { object: 'error' } }
      orden.payment_status = 'paid'
      return { estado: 200, cuerpo: orden }
    }
    return { estado: 404, cuerpo: {} }
  }
}

let simulado: ClienteConekta | null = null
/** Cliente según el entorno: simulado solo si se pide y nunca en producción (uno solo: recuerda sus órdenes). */
export function clienteDe(v: Record<string, string | undefined>, inyectado?: ClienteConekta): ClienteConekta {
  if (inyectado) return inyectado
  if ((v.EDUGRID_CONEKTA_SIMULADO ?? '').toLowerCase() === 'si' && v.VERCEL_ENV !== 'production') return (simulado ??= conektaSimulado())
  return conektaReal
}

// ───────────────────────── Cifrado de la llave privada ─────────────────────────

const claveDe = (v: Record<string, string | undefined>): Buffer => {
  const s = (v.EDUGRID_CLAVE_CIFRADO ?? '').trim()
  if (s.length < 32) throw new FaltaConfiguracion('Falta configurar EDUGRID_CLAVE_CIFRADO (32 caracteres o más) en las variables del servidor para guardar llaves de Conekta.')
  return createHash('sha256').update(s).digest()
}

/** «v1.iv.tag.cifrado» en base64url. */
export function cifrar(texto: string, v: Record<string, string | undefined>): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', claveDe(v), iv)
  const cifrado = Buffer.concat([c.update(texto, 'utf8'), c.final()])
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), cifrado.toString('base64url')].join('.')
}

export function descifrar(guardado: string, v: Record<string, string | undefined>): string {
  const [ver, iv, tag, datos] = guardado.split('.')
  if (ver !== 'v1' || !iv || !tag || !datos) throw new Error('Formato de llave cifrada desconocido.')
  const d = createDecipheriv('aes-256-gcm', claveDe(v), Buffer.from(iv, 'base64url'))
  d.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([d.update(Buffer.from(datos, 'base64url')), d.final()]).toString('utf8')
}

// ───────────────────────── Prueba de conexión ─────────────────────────

const objeto = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Llamada de prueba DESDE EL SERVIDOR: lista una orden (no crea nada ni cobra nada). */
export async function probarLlave(cliente: ClienteConekta, privada: string, publica: string): Promise<{ prueba: PruebaConekta; modo: ModoConekta }> {
  let r: RespuestaConekta
  try {
    r = await cliente('/orders?limit=1', { llave: privada })
  } catch {
    return { prueba: 'sin-conexion', modo: modoDeLlave(publica) }
  }
  if (r.estado === 401 || r.estado === 403) return { prueba: 'llaves-invalidas', modo: modoDeLlave(publica) }
  if (r.estado < 200 || r.estado >= 300) return { prueba: 'sin-conexion', modo: modoDeLlave(publica) }
  let modo = modoDeLlave(privada)
  if (modo === 'desconocido') modo = modoDeLlave(publica)
  if (modo === 'desconocido') {
    const primera = objeto((r.cuerpo.data as unknown[] | undefined)?.[0])
    if (typeof primera.livemode === 'boolean') modo = primera.livemode ? 'real' : 'pruebas'
  }
  return { prueba: 'conectada', modo }
}

const estadoDePrueba = (p: PruebaConekta) => (p === 'conectada' ? 'conectada' : 'error')

// ───────────────────────── Guardado (escuela y plataforma) ─────────────────────────

interface Guardado {
  estado: ConektaEstado
  privadaCifrada: string
}

const leerFila = (fila: Record<string, unknown> | undefined): Guardado | null => {
  if (!fila) return null
  const d = typeof fila.data === 'string' ? JSON.parse(fila.data) : fila.data
  return { estado: { ...SIN_CONFIGURAR, ...(d as ConektaEstado) }, privadaCifrada: String(fila.llave_privada) }
}

/** La cuenta de una escuela (con RLS por escuela). */
const ESCUELA = {
  leer: async (db: Ejecutor, escuela: string) =>
    leerFila((await enEscuela(db, escuela, [{ text: 'select data, llave_privada from "conekta_escuela" where school_id = $1', params: [escuela] }]))[0]?.[0]),
  guardar: (escuela: string, g: Guardado): Consulta => ({
    text: `insert into "conekta_escuela" (school_id, data, llave_privada) values ($1, $2::jsonb, $3)
on conflict (school_id) do update set data = excluded.data, llave_privada = excluded.llave_privada, actualizado = now()`,
    params: [escuela, JSON.stringify(g.estado), g.privadaCifrada],
  }),
  soloEstado: (escuela: string, e: ConektaEstado): Consulta => ({
    text: 'update "conekta_escuela" set data = $2::jsonb, actualizado = now() where school_id = $1',
    params: [escuela, JSON.stringify(e)],
  }),
  borrar: (escuela: string): Consulta => ({ text: 'delete from "conekta_escuela" where school_id = $1', params: [escuela] }),
}

/** Estado público en «escuelas».data.conekta (lo ve toda la escuela para elegir el modo de pago). */
const publicarEnEscuela = (escuela: string, e: ConektaEstado | null, ahora: Date): Consulta =>
  e
    ? {
        text: `update "escuelas" set data = data || jsonb_build_object('conekta', $2::jsonb), actualizado = now() where school_id = $1`,
        params: [escuela, JSON.stringify({ estado: e.estado, modo: e.modo, llavePublica: e.llavePublica, actualizadoAt: ahora.toISOString() } satisfies ConektaPublico)],
      }
    : { text: `update "escuelas" set data = data - 'conekta', actualizado = now() where school_id = $1`, params: [escuela] }

export interface ContextoConekta {
  variables: Record<string, string | undefined>
  cliente: ClienteConekta
  ahora: Date
  /** Dirección de la app (para el aviso de pagos de Conekta). */
  app: string
}

const leerLlaves = (c: Record<string, unknown>) => {
  const publica = typeof c.llavePublica === 'string' ? c.llavePublica.trim() : ''
  const privada = typeof c.llavePrivada === 'string' ? c.llavePrivada.trim() : ''
  const e = errorLlaves(publica, privada)
  if (e) throw new ErrorCuenta(400, e)
  return { publica, privada }
}

const nuevoEstado = (publica: string, privada: string, r: { prueba: PruebaConekta; modo: ModoConekta }, ahora: Date): ConektaEstado => ({
  estado: estadoDePrueba(r.prueba),
  modo: r.modo,
  llavePublica: publica,
  privadaUltimos4: ultimos4(privada),
  probadoAt: ahora.toISOString(),
  prueba: r.prueba,
  mensaje: TEXTO_PRUEBA[r.prueba],
  actualizadoAt: ahora.toISOString(),
})

/**
 * Registra en la cuenta Conekta de la escuela el aviso de pagos (webhook) para que SPEI y OXXO se apliquen
 * solos. Solo con una dirección pública https (en la computadora no hay a dónde avisar).
 */
async function registrarAviso(cliente: ClienteConekta, privada: string, escuela: string, app: string): Promise<NonNullable<ConektaEstado['aviso']>> {
  const url = `${app.replace(/\/+$/, '')}/api/cuenta/conekta-aviso?escuela=${encodeURIComponent(escuela)}`
  if (!/^https:\/\//.test(app) || /localhost|127\.0\.0\.1/.test(app))
    return { estado: 'no-disponible', url, mensaje: 'El aviso automático de pagos se registra cuando la app está publicada (https).' }
  try {
    const lista = await cliente('/webhooks?limit=250', { llave: privada })
    const ya = ((lista.cuerpo.data as unknown[]) ?? []).some((w) => objeto(w).url === url)
    if (!ya) {
      const r = await cliente('/webhooks', { llave: privada, metodo: 'POST', cuerpo: { url, subscribed_events: ['order.paid', 'order.expired', 'order.canceled'] } })
      if (r.estado < 200 || r.estado >= 300) return { estado: 'pendiente', url, mensaje: 'Conekta no aceptó el aviso de pagos. Agrégalo en Conekta → Webhooks con esta dirección.' }
    }
    return { estado: 'registrado', url, mensaje: 'Conekta avisa a EDUGRID cuando llega un pago por SPEI u OXXO y el pago se aplica solo.' }
  } catch {
    return { estado: 'pendiente', url, mensaje: 'No se pudo registrar el aviso de pagos. Se volverá a intentar al probar la conexión.' }
  }
}

/** GET conekta — estado de la cuenta de la escuela (solo administrador). */
export async function estadoEscuela(db: Ejecutor, escuela: string): Promise<ConektaEstado> {
  const g = await ESCUELA.leer(db, escuela)
  return g ? g.estado : SIN_CONFIGURAR
}

/** POST conekta-guardar — guarda (o cambia) las dos llaves, las prueba y, si conectan, enciende el pago en línea. */
export async function guardarEscuela(db: Ejecutor, escuela: string, cuerpo: Record<string, unknown>, ctx: ContextoConekta): Promise<ConektaEstado> {
  const { publica, privada } = leerLlaves(cuerpo)
  const privadaCifrada = cifrar(privada, ctx.variables)
  const r = await probarLlave(ctx.cliente, privada, publica)
  const estado = nuevoEstado(publica, privada, r, ctx.ahora)
  if (r.prueba === 'conectada') estado.aviso = await registrarAviso(ctx.cliente, privada, escuela, ctx.app)
  await enEscuela(db, escuela, [ESCUELA.guardar(escuela, { estado, privadaCifrada }), publicarEnEscuela(escuela, estado, ctx.ahora)])
  return estado
}

/** POST conekta-probar — vuelve a probar las llaves guardadas. */
export async function probarEscuela(db: Ejecutor, escuela: string, ctx: ContextoConekta): Promise<ConektaEstado> {
  const g = await ESCUELA.leer(db, escuela)
  if (!g) throw new ErrorCuenta(404, 'Primero guarda las llaves de Conekta de la escuela.')
  const privada = descifrar(g.privadaCifrada, ctx.variables)
  const r = await probarLlave(ctx.cliente, privada, g.estado.llavePublica)
  const estado: ConektaEstado = { ...g.estado, ...nuevoEstado(g.estado.llavePublica, privada, r, ctx.ahora), actualizadoAt: g.estado.actualizadoAt }
  if (r.prueba === 'conectada') estado.aviso = await registrarAviso(ctx.cliente, privada, escuela, ctx.app)
  await enEscuela(db, escuela, [ESCUELA.soloEstado(escuela, estado), publicarEnEscuela(escuela, estado, ctx.ahora)])
  return estado
}

/** POST conekta-borrar — borra las llaves: la escuela deja de ofrecer el pago en línea. */
export async function borrarEscuela(db: Ejecutor, escuela: string, ahora: Date): Promise<ConektaEstado> {
  await enEscuela(db, escuela, [ESCUELA.borrar(escuela), publicarEnEscuela(escuela, null, ahora)])
  return SIN_CONFIGURAR
}

/** Llave privada de la escuela para cobrar (solo si la conexión está probada). */
async function llaveDeEscuela(db: Ejecutor, escuela: string, v: Record<string, string | undefined>): Promise<string> {
  const g = await ESCUELA.leer(db, escuela)
  if (!g || g.estado.estado !== 'conectada') throw new ErrorCuenta(409, 'La escuela no tiene conectada su cuenta de Conekta.')
  return descifrar(g.privadaCifrada, v)
}

// ── Plataforma (EDUGRID) ──

const PLATAFORMA = { 'edugrid.plataforma': 'si' }
const enPlataforma = (db: Ejecutor, consultas: Consulta[]) => enContexto(db, PLATAFORMA, consultas)

/** ¿Esta cuenta administra la plataforma? Correos en EDUGRID_ADMINS_PLATAFORMA (separados por comas). */
export const esAdminPlataforma = (correo: string, v: Record<string, string | undefined>): boolean =>
  (v.EDUGRID_ADMINS_PLATAFORMA ?? '')
    .split(',')
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean)
    .includes(correo.trim().toLowerCase())

const leerPlataforma = async (db: Ejecutor) => leerFila((await enPlataforma(db, [{ text: `select data, llave_privada from "conekta_plataforma" where id = 'edugrid'` }]))[0]?.[0])

const llavesDeEntorno = (v: Record<string, string | undefined>) => ({ publica: (v.VITE_CONEKTA_PUBLIC_KEY ?? '').trim(), privada: (v.CONEKTA_PRIVATE_KEY ?? '').trim() })

/** Estado de la cuenta de EDUGRID: guardadas en la app mandan; si no, las variables de entorno. */
export async function estadoPlataforma(db: Ejecutor, v: Record<string, string | undefined>): Promise<ConektaPlataforma> {
  const g = await leerPlataforma(db)
  const ent = llavesDeEntorno(v)
  const hayEntorno = !!ent.privada
  if (g) return { ...g.estado, fuente: 'app', hayEntorno }
  if (hayEntorno)
    return { ...SIN_CONFIGURAR, estado: 'sin-configurar', modo: modoDeLlave(ent.privada), llavePublica: ent.publica, privadaUltimos4: ultimos4(ent.privada), fuente: 'entorno', hayEntorno }
  return { ...SIN_CONFIGURAR, fuente: 'ninguna', hayEntorno }
}

/** Llaves que mandan para la suscripción (Mensaje 19 las usará para cobrar; aquí solo se configuran). */
export async function llavesPlataforma(db: Ejecutor, v: Record<string, string | undefined>): Promise<{ fuente: 'app' | 'entorno'; publica: string; privada: string } | null> {
  const g = await leerPlataforma(db)
  if (g) return { fuente: 'app', publica: g.estado.llavePublica, privada: descifrar(g.privadaCifrada, v) }
  const ent = llavesDeEntorno(v)
  return ent.privada ? { fuente: 'entorno', ...ent } : null
}

export async function guardarPlataforma(db: Ejecutor, cuerpo: Record<string, unknown>, ctx: ContextoConekta): Promise<ConektaPlataforma> {
  const { publica, privada } = leerLlaves(cuerpo)
  const privadaCifrada = cifrar(privada, ctx.variables)
  const estado = nuevoEstado(publica, privada, await probarLlave(ctx.cliente, privada, publica), ctx.ahora)
  await enPlataforma(db, [
    {
      text: `insert into "conekta_plataforma" (id, data, llave_privada) values ('edugrid', $1::jsonb, $2)
on conflict (id) do update set data = excluded.data, llave_privada = excluded.llave_privada, actualizado = now()`,
      params: [JSON.stringify(estado), privadaCifrada],
    },
  ])
  return estadoPlataforma(db, ctx.variables)
}

export async function probarPlataforma(db: Ejecutor, ctx: ContextoConekta): Promise<ConektaPlataforma> {
  const llaves = await llavesPlataforma(db, ctx.variables)
  if (!llaves) throw new ErrorCuenta(404, 'No hay llaves de Conekta de EDUGRID: ni guardadas en la app ni en las variables de entorno.')
  const r = await probarLlave(ctx.cliente, llaves.privada, llaves.publica)
  const estado = nuevoEstado(llaves.publica, llaves.privada, r, ctx.ahora)
  if (llaves.fuente === 'app') {
    await enPlataforma(db, [{ text: `update "conekta_plataforma" set data = $1::jsonb, actualizado = now() where id = 'edugrid'`, params: [JSON.stringify(estado)] }])
    return estadoPlataforma(db, ctx.variables)
  }
  // Las variables de entorno no se guardan: solo se informa el resultado.
  return { ...estado, actualizadoAt: null, fuente: 'entorno', hayEntorno: true }
}

export async function borrarPlataforma(db: Ejecutor, v: Record<string, string | undefined>): Promise<ConektaPlataforma> {
  await enPlataforma(db, [{ text: `delete from "conekta_plataforma" where id = 'edugrid'` }])
  return estadoPlataforma(db, v)
}

// ───────────────────────── Cobro en línea con la cuenta de la escuela ─────────────────────────

/** Mensaje 114: en producción, las llaves de prueba de Conekta no cobran dinero, así que no aplican pagos. */
export const sinCobroReal = (modo: ModoConekta | undefined, v: Record<string, string | undefined>) => v.VERCEL_ENV === 'production' && modo === 'pruebas'
const exigirCobroReal = (modo: ModoConekta | undefined, v: Record<string, string | undefined>) => {
  if (sinCobroReal(modo, v)) throw new ErrorCuenta(409, 'La escuela todavía no activa el pago en línea. Paga con depósito o en la escuela.')
}
/** Conekta dice en cada orden si es de verdad (`livemode`). */
const modoDeOrden = (o: Record<string, unknown>): ModoConekta => (o.livemode === false ? 'pruebas' : o.livemode === true ? 'real' : 'desconocido')

type MetodoEnLinea = 'tarjeta' | 'spei' | 'oxxo'
const esMetodo = (v: unknown): v is MetodoEnLinea => v === 'tarjeta' || v === 'spei' || v === 'oxxo'

function puedePagarAlumno(datos: Database, q: QuienCobra, studentId: string): boolean {
  const s = datos.students.find((x) => x.id === studentId)
  if (!s) return false
  if (q.rol === 'familia') return s.guardianIds.includes(q.personaId)
  if (q.rol === 'alumno') return s.id === q.personaId
  return false
}

/** Lo que la app recibe de una orden real (misma forma que ResultadoCobro de src/cobro/pasarela.ts). */
export interface OrdenPublica {
  id: string
  estado: 'pagado' | 'pendiente' | 'rechazado'
  referencia: string
  clabe?: string
  codigoOxxo?: string
  urlPago?: string
  demo: false
}

/**
 * POST conekta-orden — la familia (o el alumno) paga un cargo en línea. El servidor arma la orden con la
 * llave privada de la ESCUELA: el monto sale del cargo (nunca del navegador sin revisar) y el dinero llega
 * a la cuenta Conekta de la escuela. Tarjeta: página segura de Conekta (la app nunca ve la tarjeta).
 */
export async function crearOrden(db: Ejecutor, q: QuienCobra, cuerpo: Record<string, unknown>, ctx: ContextoConekta): Promise<OrdenPublica> {
  if (q.rol !== 'familia' && q.rol !== 'alumno') throw new ErrorCuenta(403, 'Solo la familia o el alumno pagan en línea.')
  if (!esMetodo(cuerpo.metodo)) throw new ErrorCuenta(400, 'Forma de pago desconocida.')
  const metodo = cuerpo.metodo
  const datos = await leerTodo(db, q.escuela)
  if (!conektaConectada(datos.meta)) throw new ErrorCuenta(409, 'La escuela no tiene conectada su cuenta de Conekta.')
  exigirCobroReal(datos.meta.conekta?.modo, ctx.variables)
  const cargo = datos.charges.find((c) => c.id === cuerpo.cargoId)
  if (!cargo || !puedePagarAlumno(datos, q, cargo.studentId)) throw new ErrorCuenta(404, 'No se encontró el cargo.')
  const saldo = chargeView(datos, cargo, hoyEnMexico(ctx.ahora)).balance
  const monto = typeof cuerpo.monto === 'number' ? Math.round(cuerpo.monto * 100) / 100 : saldo
  if (!(monto > 0) || monto > saldo + 0.001) throw new ErrorCuenta(400, 'El monto no corresponde al saldo del cargo.')
  const alumno = datos.students.find((s) => s.id === cargo.studentId)!
  const tutor = datos.guardians.find((g) => g.id === (q.rol === 'familia' ? q.personaId : alumno.guardianIds[0]))
  const correo = tutor?.email?.trim() ?? ''
  if (!correo.includes('@')) throw new ErrorCuenta(400, 'Para pagar en línea, la escuela necesita tu correo registrado. Pídele que lo agregue.')
  const privada = await llaveDeEscuela(db, q.escuela, ctx.variables)
  const ruta = q.rol === 'familia' ? 'familia/pagos' : 'alumno/pagos'
  const app = ctx.app.replace(/\/+$/, '')
  const vence = Math.floor(ctx.ahora.getTime() / 1000) + 3 * 86_400
  const orden: Record<string, unknown> = {
    currency: 'MXN',
    customer_info: { name: tutor ? `${tutor.firstName} ${tutor.lastName}`.trim() : `${alumno.firstName} ${alumno.lastName}`, email: correo, ...(tutor?.phone ? { phone: tutor.phone } : {}) },
    line_items: [{ name: cargo.description.slice(0, 250), unit_price: Math.round(monto * 100), quantity: 1 }],
    metadata: { escuela: q.escuela, cargoId: cargo.id, alumnoId: alumno.id, metodo, personaId: q.personaId },
    ...(metodo === 'tarjeta'
      ? { checkout: { type: 'HostedPayment', allowed_payment_methods: ['card'], success_url: `${app}/#/${ruta}?conekta=ok`, failure_url: `${app}/#/${ruta}?conekta=fallo`, expires_at: vence } }
      : { charges: [{ payment_method: { type: metodo === 'spei' ? 'spei' : 'cash', expires_at: vence } }] }),
  }
  let r: RespuestaConekta
  try {
    r = await ctx.cliente('/orders', { llave: privada, metodo: 'POST', cuerpo: orden })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento.')
  }
  if (r.estado === 401) throw new ErrorCuenta(502, 'Las llaves de Conekta de la escuela ya no son válidas. Avísale a la escuela.')
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no aceptó el pago. Prueba con otra forma de pago.')
  const o = r.cuerpo
  exigirCobroReal(modoDeOrden(o), ctx.variables)
  const id = String(o.id ?? '')
  const pm = objeto(objeto((objeto(o.charges).data as unknown[] | undefined)?.[0]).payment_method)
  return {
    id,
    estado: o.payment_status === 'paid' ? 'pagado' : 'pendiente',
    referencia: id,
    ...(metodo === 'spei' ? { clabe: String(pm.clabe ?? pm.receiving_account_number ?? '') } : {}),
    ...(metodo === 'oxxo' ? { codigoOxxo: String(pm.reference ?? '') } : {}),
    ...(metodo === 'tarjeta' ? { urlPago: String(objeto(o.checkout).url ?? '') } : {}),
    demo: false,
  }
}

/** Consulta la orden en Conekta y, si ya está pagada, registra el pago (una sola vez) y emite su recibo. */
async function aplicarOrden(db: Ejecutor, q: QuienCobra, ordenId: string, ctx: ContextoConekta & { cobro: ContextoCobro }) {
  if (q.rol === 'docente') throw new ErrorCuenta(403, 'Los pagos los consultan la escuela, la familia o el alumno.')
  if (!/^ord_[\w-]{4,80}$/.test(ordenId)) throw new ErrorCuenta(400, 'Orden de Conekta inválida.')
  const privada = await llaveDeEscuela(db, q.escuela, ctx.variables)
  let r: RespuestaConekta
  try {
    r = await ctx.cliente(`/orders/${ordenId}`, { llave: privada })
  } catch {
    throw new ErrorCuenta(502, 'No se pudo conectar con Conekta. Intenta de nuevo en un momento.')
  }
  if (r.estado === 404) throw new ErrorCuenta(404, 'Conekta no tiene esa orden en la cuenta de la escuela.')
  if (r.estado < 200 || r.estado >= 300) throw new ErrorCuenta(502, 'Conekta no respondió. Intenta de nuevo en un momento.')
  const o = r.cuerpo
  const meta = objeto(o.metadata)
  // La orden tiene que ser de ESTA escuela (la llave ya lo garantiza; esto evita confundir órdenes).
  if (meta.escuela !== q.escuela) throw new ErrorCuenta(404, 'Esa orden no es de esta escuela.')
  if (o.payment_status !== 'paid') return { estado: o.payment_status === 'expired' || o.payment_status === 'canceled' ? ('rechazado' as const) : ('pendiente' as const) }
  const datos = await leerTodo(db, q.escuela)
  exigirCobroReal(datos.meta.conekta?.modo, ctx.variables)
  exigirCobroReal(modoDeOrden(o), ctx.variables)
  const cargo = datos.charges.find((c) => c.id === meta.cargoId)
  if (!cargo) throw new ErrorCuenta(404, 'El cargo de esa orden ya no existe.')
  if (q.rol === 'familia' || q.rol === 'alumno') if (!puedePagarAlumno(datos, q, cargo.studentId)) throw new ErrorCuenta(403, 'Esa orden no es de tus alumnos.')
  const metodo = esMetodo(meta.metodo) ? meta.metodo : 'tarjeta'
  const pagoId = `pg-cnk-${ordenId.replace(/^ord_/, '')}`
  const pago: Payment = {
    id: pagoId,
    chargeId: cargo.id,
    studentId: cargo.studentId,
    amount: Math.round(Number(o.amount ?? 0)) / 100,
    method: metodo,
    paidAt: hoyEnMexico(ctx.ahora),
    reference: ordenId,
    registeredBy: typeof meta.personaId === 'string' ? meta.personaId : 'conekta',
    invoiceId: null,
    channel: 'en-linea',
  }
  // Id fijo por orden: confirmar dos veces (la familia y el aviso de Conekta) nunca duplica el pago.
  await enEscuela(db, q.escuela, [
    { text: `insert into "payments" (school_id, id, data) values ($1, $2, $3::jsonb) on conflict (school_id, id) do nothing`, params: [q.escuela, pagoId, JSON.stringify(pago)] },
  ])
  const recibo = await emitirRecibo(db, q, pagoId, ctx.cobro)
  return { estado: 'pagado' as const, pago, recibo }
}

/** POST conekta-confirmar — la app pregunta si ya se pagó una orden (al volver de Conekta o con «Ya pagué»). */
export const confirmarOrden = (db: Ejecutor, q: QuienCobra, ordenId: unknown, ctx: ContextoConekta & { cobro: ContextoCobro }) =>
  aplicarOrden(db, q, typeof ordenId === 'string' ? ordenId : '', ctx)

/**
 * POST conekta-aviso?escuela=… — el aviso (webhook) de Conekta. No se confía en lo que trae: solo se toma
 * el id de la orden y se consulta a Conekta con la llave de esa escuela antes de aplicar nada.
 */
export async function avisoConekta(db: Ejecutor, escuela: string | null, cuerpo: Record<string, unknown>, ctx: ContextoConekta & { cobro: ContextoCobro }) {
  if (!escuela || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(escuela)) return { ok: true, aplicado: false }
  const tipo = String(cuerpo.type ?? '')
  const orden = objeto(objeto(cuerpo.data).object)
  const id = String(orden.object === 'order' ? orden.id : (orden.order_id ?? orden.id ?? ''))
  if (!/^order\.paid$|^charge\.paid$/.test(tipo) || !id.startsWith('ord_')) return { ok: true, aplicado: false }
  try {
    const r = await aplicarOrden(db, { escuela, demo: false, rol: 'admin', personaId: 'conekta', usuarioId: null }, id, ctx)
    return { ok: true, aplicado: r.estado === 'pagado' }
  } catch (e) {
    // Conekta reintenta si no respondemos 2xx; un aviso que no es de esta escuela no se reintenta.
    if (e instanceof ErrorCuenta && e.estado < 500) return { ok: true, aplicado: false }
    throw e
  }
}
