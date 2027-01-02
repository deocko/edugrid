/**
 * Cobro a las familias (Mensaje 20), lo que tiene que hacer el servidor:
 *   - Emitir el recibo de un pago con un folio que no se repite (por escuela y ciclo) y mandarlo por correo.
 *   - Recordatorios automáticos 3 días antes del vencimiento (uno por cargo y responsable) por correo.
 *   - Guardar y entregar los comprobantes de depósito que suben las familias (tabla «adjuntos», lista para R2/S3).
 * El dinero nunca pasa por aquí: va a la cuenta de la escuela (su Conekta y su CLABE).
 */
import { randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { enEscuela, leerTodo } from './servicio.js'
import { palabrasDe } from './giro.js'
import { mensajeConLiga, type AdaptadorCorreo, type Mensaje } from './correo.js'
import { ErrorCuenta } from './cuentas.js'
import type { Cupo } from './limites.js'
import type { Database, EmailStatus, PaymentReceipt, Reminder } from '../../src/data/types'
import { bytesDeDataUrl, cicloDePago, datosRecibo, folioRecibo, formaDePago, MAX_COMPROBANTE, nombreDe, recordatoriosAutomaticos, serieDeCiclo, sinCorreosAjenos, TIPOS_COMPROBANTE } from '../../src/lib/cobro.js'

/** Quién pide: una sesión real o la escuela demo (sin token, como el resto de la demo). */
export interface QuienCobra {
  escuela: string
  /** Escuela demo: sus correos nunca se envían (sus familias son ficticias). */
  demo: boolean
  rol: 'admin' | 'docente' | 'familia' | 'alumno' | 'demo'
  personaId: string
  usuarioId: string | null
  /** Mensaje 115: escuela en la prueba gratis (tope diario de correos más corto). */
  prueba?: boolean
}

export interface ContextoCobro {
  correo: AdaptadorCorreo
  /** Dirección de la app para la liga del correo. */
  app: string
  ahora: Date
  /** Mensaje 115: aparta correos del tope diario de la escuela. */
  cupo?: (q: QuienCobra, n: number) => Promise<Cupo>
}

const json = (v: unknown) => JSON.stringify(v)
const dinero = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fechaMx = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Fecha de hoy en México (las escuelas reales usan el reloj del servidor, no el del navegador). */
export const hoyEnMexico = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(d)

/** ¿Puede esta persona ver o pagar lo de este alumno? */
function puedeVerAlumno(db: Database, q: QuienCobra, studentId: string): boolean {
  if (q.rol === 'admin' || q.rol === 'demo') return true
  const s = db.students.find((x) => x.id === studentId)
  if (!s) return false
  if (q.rol === 'familia') return s.guardianIds.includes(q.personaId)
  if (q.rol === 'alumno') return s.id === q.personaId
  return false
}

/** Correos de los responsables del alumno (el recibo siempre se emite a nombre del responsable). */
function correosDe(db: Database, guardianIds: string[]): string[] {
  const set = new Set<string>()
  for (const id of guardianIds) {
    const c = db.guardians.find((g) => g.id === id)?.email?.trim().toLowerCase()
    if (c && c.includes('@')) set.add(c)
  }
  return [...set]
}

/** Manda los correos y resume cómo quedó. En la escuela demo solo se registra (nunca se envía). */
async function enviar(ctx: ContextoCobro, q: QuienCobra, para: string[], armar: (para: string) => Mensaje): Promise<EmailStatus> {
  const at = ctx.ahora.toISOString()
  if (para.length === 0) return { estado: 'sin-correo', para, at, motivo: 'El responsable no tiene correo registrado.' }
  if (q.demo) return { estado: 'demo', para, at, motivo: 'Colegio Demo: el correo queda registrado y no se envía.' }
  const cupo = ctx.correo.demo ? undefined : await ctx.cupo?.(q, para.length)
  if (cupo && cupo.otorgado < para.length) {
    await cupo.devolver(cupo.otorgado)
    return { estado: 'error', para, at, motivo: 'La escuela ya mandó los correos de cobro que puede enviar hoy. Se puede consultar en EDUGRID.' }
  }
  const r = await ctx.correo.enviar(para.map(armar))
  await cupo?.devolver(r.filter((x) => !x.enviado).length)
  if (ctx.correo.demo) return { estado: 'demo', para, at, motivo: 'Correo en modo demo (sin RESEND_API_KEY): queda registrado y no se envía.' }
  const fallidos = r.filter((x) => !x.enviado)
  return fallidos.length === 0 ? { estado: 'enviado', para, at } : { estado: 'error', para, at, motivo: fallidos[0]?.motivo ?? 'No se pudo enviar.' }
}

const actualizarEmail = (escuela: string, tabla: '"payment_receipts"' | '"reminders"', id: string, email: EmailStatus): Consulta => ({
  text: `update ${tabla} set data = data || jsonb_build_object('email', $3::jsonb), actualizado = now() where school_id = $1 and id = $2`,
  params: [escuela, id, json(email)],
})

const esFolioRepetido = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === '23505'

/**
 * Recibo del pago. Uno por pago (id fijo rcb-<pago>): llamarlo dos veces devuelve el mismo.
 * El folio lo calcula Postgres dentro del INSERT (siguiente número del ciclo); el índice único
 * de folio impide que dos pagos simultáneos se queden con el mismo: el segundo reintenta.
 */
export async function emitirRecibo(db: Ejecutor, q: QuienCobra, pagoId: unknown, ctx: ContextoCobro): Promise<PaymentReceipt> {
  const recibo = await emitir(db, q, pagoId, ctx)
  if (q.rol === 'admin' || q.rol === 'demo') return recibo
  // Mensaje 115: cada quien ve su correo, no el de la otra persona responsable.
  const [f] = await enEscuela(db, q.escuela, [{ text: `select data->>'email' as correo from "${q.rol === 'familia' ? 'guardians' : 'students'}" where school_id = $1 and id = $2`, params: [q.escuela, q.personaId] }])
  return sinCorreosAjenos(recibo, String(f?.[0]?.correo ?? ''))
}

async function emitir(db: Ejecutor, q: QuienCobra, pagoId: unknown, ctx: ContextoCobro): Promise<PaymentReceipt> {
  if (typeof pagoId !== 'string' || !pagoId) throw new ErrorCuenta(400, 'Falta el pago.')
  if (q.rol === 'docente') throw new ErrorCuenta(403, 'Solo la escuela, la familia o el alumno pueden pedir el recibo de un pago.')
  const datos = await leerTodo(db, q.escuela)
  const pago = datos.payments.find((p) => p.id === pagoId)
  if (!pago) throw new ErrorCuenta(404, 'No se encontró el pago.')
  if (!puedeVerAlumno(datos, q, pago.studentId)) throw new ErrorCuenta(403, 'Este pago no es de tus alumnos.')
  const existente = datos.paymentReceipts.find((r) => r.paymentId === pago.id)
  if (existente) return existente
  const base = datosRecibo(datos, pago, pago.registeredBy || q.personaId, ctx.ahora.toISOString())
  const serie = serieDeCiclo(cicloDePago(datos, pago.paidAt)?.name ?? '')
  let recibo: PaymentReceipt | null = null
  for (let intento = 0; intento < 5 && !recibo; intento++) {
    try {
      const [filas] = await enEscuela(db, q.escuela, [
        {
          text: `with s as (
  select coalesce(max((data->>'seq')::int), 0) + 1 as n from "payment_receipts" where school_id = $1 and left(data->>'folio', length($3) + 1) = $3 || '-'
)
insert into "payment_receipts" (school_id, id, data)
select $1, $2, $4::jsonb || jsonb_build_object('seq', s.n, 'folio', $3::text || '-' || lpad(s.n::text, 5, '0')) from s
on conflict (school_id, id) do nothing
returning data`,
          params: [q.escuela, base.id, serie, json(base)],
        },
      ])
      const fila = filas?.[0]?.data
      if (fila) recibo = (typeof fila === 'string' ? JSON.parse(fila) : fila) as PaymentReceipt
      else {
        // Otro pedido lo emitió al mismo tiempo: se devuelve ese.
        const [otra] = await enEscuela(db, q.escuela, [{ text: `select data from "payment_receipts" where school_id = $1 and id = $2`, params: [q.escuela, base.id] }])
        const d = otra?.[0]?.data
        if (d) return (typeof d === 'string' ? JSON.parse(d) : d) as PaymentReceipt
      }
    } catch (e) {
      if (!esFolioRepetido(e) || intento === 4) throw e
    }
  }
  if (!recibo) throw new ErrorCuenta(500, 'No se pudo asignar el folio del recibo. Intenta de nuevo.')
  // Folio con formato estable aunque la serie no traiga año (ciclos con otro nombre).
  if (!recibo.folio) recibo.folio = folioRecibo(serie, recibo.seq)

  const alumno = datos.students.find((s) => s.id === pago.studentId)
  const cargo = datos.charges.find((c) => c.id === pago.chargeId)
  const escuelaNombre = datos.meta.school?.name ?? 'La escuela'
  const liga = `${ctx.app}/#/pagos/recibo/${encodeURIComponent(recibo.id)}`
  const email = await enviar(ctx, q, correosDe(datos, recibo.guardianIds), (para) =>
    mensajeConLiga({
      para,
      asunto: `Recibo de pago ${recibo.folio} · ${escuelaNombre}`,
      saludo: 'Hola:',
      parrafos: [
        `${escuelaNombre} recibió tu pago. Este es tu recibo:`,
        `Folio: ${recibo.folio}`,
        `Alumno: ${alumno ? `${alumno.firstName} ${alumno.lastName}` : ''}`,
        `Concepto: ${cargo?.description ?? ''}`,
        `Monto: ${dinero(recibo.amount)} · ${formaDePago(recibo)} · Referencia ${recibo.reference}`,
        `Fecha del pago: ${fechaMx(recibo.paidAt)} · Registró: ${nombreDe(datos, recibo.issuedBy)}`,
        'Este recibo no es una factura (CFDI). Si necesitas factura, solicítala a la escuela.',
      ],
      enGiro: palabrasDe(datos.meta, [escuelaNombre, cargo?.description ?? '', ...(alumno ? [`${alumno.firstName} ${alumno.lastName}`] : []), nombreDe(datos, recibo.issuedBy)]),
      boton: 'Ver recibo en EDUGRID',
      liga,
      pie: 'El pago se hizo a la cuenta de la escuela. Conserva este correo como comprobante.',
    }),
  )
  await enEscuela(db, q.escuela, [actualizarEmail(q.escuela, '"payment_receipts"', recibo.id, email)])
  return { ...recibo, email }
}

/**
 * Recordatorios automáticos de hoy. El id es fijo por cargo y responsable y se inserta con
 * «on conflict do nothing»: aunque lo pidan muchas pantallas a la vez, cada uno sale una sola vez.
 */
export async function recordatoriosDeHoy(db: Ejecutor, q: QuienCobra, hoyCliente: unknown, ctx: ContextoCobro): Promise<{ hoy: string; creados: number }> {
  // La escuela demo vive en su día simulado (lo manda la app); las reales, en la fecha de México.
  const hoy = q.demo && typeof hoyCliente === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(hoyCliente) ? hoyCliente : hoyEnMexico(ctx.ahora)
  const datos = await leerTodo(db, q.escuela)
  const nuevos = recordatoriosAutomaticos(datos, hoy, ctx.ahora.toISOString())
  if (nuevos.length === 0) return { hoy, creados: 0 }
  const [filas] = await enEscuela(db, q.escuela, [
    {
      text: `insert into "reminders" (school_id, id, data)
select $1, f->>'id', f from jsonb_array_elements($2::jsonb) with ordinality as e(f, n) order by n
on conflict (school_id, id) do nothing
returning id`,
      params: [q.escuela, json(nuevos)],
    },
  ])
  const creados = new Set((filas ?? []).map((f) => String(f.id)))
  const actualizar: Consulta[] = []
  for (const r of nuevos.filter((x) => creados.has(x.id))) {
    const email = await enviar(ctx, q, correosDe(datos, [r.guardianId]), (para) => correoRecordatorio(datos, r, para, ctx.app))
    actualizar.push(actualizarEmail(q.escuela, '"reminders"', r.id, email))
  }
  if (actualizar.length) await enEscuela(db, q.escuela, actualizar)
  return { hoy, creados: creados.size }
}

function correoRecordatorio(datos: Database, r: Reminder, para: string, app: string): Mensaje {
  const escuelaNombre = datos.meta.school?.name ?? 'La escuela'
  return mensajeConLiga({
    para,
    asunto: `Recordatorio de pago · ${escuelaNombre}`,
    saludo: 'Hola:',
    parrafos: [r.message],
    enGiro: palabrasDe(datos.meta, [escuelaNombre, ...datos.students.filter((s) => s.guardianIds?.includes(r.guardianId)).flatMap((s) => [s.firstName, `${s.firstName} ${s.lastName}`]), datos.charges.find((c) => c.id === r.chargeId)?.description ?? '']),
    boton: 'Pagar en EDUGRID',
    liga: `${app}/#/familia/pagos`,
    pie: 'Este es un recordatorio automático de la escuela.',
  })
}

/** Comprobante de depósito: foto (ya comprimida en el navegador) o PDF, hasta 2 MB. */
export async function subirAdjunto(db: Ejecutor, q: QuienCobra, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ id: string; nombre: string; tipo: string; tamano: number }> {
  if (q.rol === 'docente') throw new ErrorCuenta(403, 'Solo la familia, el alumno o la escuela pueden subir comprobantes.')
  const tipo = typeof cuerpo.tipo === 'string' ? cuerpo.tipo : ''
  const datos = typeof cuerpo.datos === 'string' ? cuerpo.datos : ''
  const nombre = (typeof cuerpo.nombre === 'string' ? cuerpo.nombre : '').trim().slice(0, 120) || 'comprobante'
  if (!(TIPOS_COMPROBANTE as readonly string[]).includes(tipo)) throw new ErrorCuenta(400, 'Sube una foto (JPG, PNG o WebP) o un PDF.')
  if (!datos.startsWith(`data:${tipo};base64,`)) throw new ErrorCuenta(400, 'El archivo no se pudo leer. Vuelve a elegirlo.')
  const tamano = bytesDeDataUrl(datos)
  if (tamano <= 0) throw new ErrorCuenta(400, 'El archivo está vacío.')
  if (tamano > MAX_COMPROBANTE) throw new ErrorCuenta(413, 'El comprobante pesa más de 2 MB. Toma la foto otra vez o sube un PDF más ligero.')
  const id = `adj-${ahora.getTime().toString(36)}-${randomBytes(16).toString('hex')}`
  await enEscuela(db, q.escuela, [
    {
      text: `insert into "adjuntos" (school_id, id, usuario_id, persona_id, nombre, tipo, tamano, datos) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      params: [q.escuela, id, q.usuarioId, q.personaId, nombre, tipo, tamano, datos],
    },
  ])
  return { id, nombre, tipo, tamano }
}

/** El comprobante solo lo ven la escuela y quien lo subió. */
export async function leerAdjunto(db: Ejecutor, q: QuienCobra, id: string | null): Promise<{ id: string; nombre: string; tipo: string; tamano: number; datos: string; almacen: string }> {
  if (!id) throw new ErrorCuenta(400, 'Falta el comprobante.')
  const [filas] = await enEscuela(db, q.escuela, [
    { text: `select id, persona_id, nombre, tipo, tamano, datos, almacen from "adjuntos" where school_id = $1 and id = $2`, params: [q.escuela, id] },
  ])
  const f = filas?.[0]
  if (!f) throw new ErrorCuenta(404, 'No se encontró el comprobante.')
  if (q.rol !== 'admin' && q.rol !== 'demo' && f.persona_id !== q.personaId) throw new ErrorCuenta(403, 'Este comprobante no es tuyo.')
  return { id: String(f.id), nombre: String(f.nombre), tipo: String(f.tipo), tamano: Number(f.tamano), datos: String(f.datos ?? ''), almacen: String(f.almacen) }
}
