/**
 * Mensaje 99 — «IA del campus», etapas 0 (cimientos) y 1 (IA para la persona docente). Lo que cuida el servidor:
 *   - Apagada por omisión. La enciende solo la administración de la escuela, y solo existe si hay proveedor configurado
 *     (iaProveedor.ts). Sin él, `ia-estado` responde «no disponible» sin error y las demás acciones, 404.
 *   - Los borradores no están en TABLAS: nunca viajan por /api/datos. Solo los recibe la persona docente que los pidió.
 *     La tarea o el material del curso se crea hasta que esa persona aprueba, en la misma transacción.
 *   - Antes de llamar al proveedor se revisa que el texto no traiga datos del alumnado y se aparta el costo máximo de la
 *     petición, así varias a la vez no rebasan el tope. Al llegar al tope del mes la IA se apaga sola.
 *   - Todo por escuela, con RLS (migración 24).
 * No hay tutor para el alumnado ni cobro: el costo es una estimación para la administración.
 */
import { randomBytes } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { enEscuela } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import { hoyEnMexico } from './cobro.js'
import { cursoQueCambia } from './campus.js'
import { exigirOperable } from './suscripcion.js'
import { anotarDenegado, esAdministrador, exigirAdministrador } from './roles.js'
import { ErrorProveedorIA, MAX_TOKENS_ENTRADA, MAX_TOKENS_SALIDA, tipoCambio, type ProveedorIA } from './iaProveedor.js'
import type { SesionPublica } from '../../src/data/cuentaTipos.js'
import type { AuditEntry, CourseMaterial, FormatoEntrega, Homework, Student } from '../../src/data/types'
import { FORMATOS } from '../../src/lib/entregas.js'
import {
  datosPersonales,
  IA_NO_DISPONIBLE,
  MAX_CONTENIDO_IA,
  MAX_NIVEL_IA,
  MAX_TEMA_IA,
  MAX_TEXTO_IA,
  MAX_TITULO_IA,
  MENSAJE_IA_FALLA,
  mensajeDatosPersonales,
  NOMBRE_TIPO_IA,
  revisarPeticionIA,
  TOPE_IA,
  type BorradorIA,
  type EstadoIA,
  type PeticionIA,
  type RegistroIA,
  type TipoIA,
} from '../../src/lib/ia.js'

export interface ContextoIA {
  proveedor: ProveedorIA | null
  variables: Record<string, string | undefined>
  ahora: Date
  /** Milisegundos que se espera al proveedor. La función de Vercel dura hasta 60 s (vercel.json). */
  espera?: number
}
const ESPERA_MS = 45_000

type Fila = Record<string, unknown>
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const mesDe = (ahora: Date) => hoyEnMexico(ahora).slice(0, 7)
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : undefined)
const nuevoId = (p: string, ahora: Date) => `${p}-${ahora.getTime().toString(36)}-${randomBytes(4).toString('hex')}`
const nombreDe = (s: SesionPublica) => s.perfil?.nombre || s.usuario.nombre
const pesos = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const costoDe = (ctx: ContextoIA, entrada: number, salida: number) =>
  ((entrada * ctx.proveedor!.costoEntrada + salida * ctx.proveedor!.costoSalida) / 1e6) * tipoCambio(ctx.variables)
/** Lo más que puede costar una petición: es lo que se aparta antes de llamar. */
const costoMaximo = (ctx: ContextoIA) => costoDe(ctx, MAX_TOKENS_ENTRADA, MAX_TOKENS_SALIDA)

function exigirProveedor(ctx: ContextoIA): ProveedorIA {
  if (!ctx.proveedor) throw new ErrorCuenta(404, 'Esta función no está disponible.')
  return ctx.proveedor
}

/** Renglón de la bitácora. */
const filaBitacora = (actor: Pick<AuditEntry, 'actorKey' | 'actorName' | 'role'>, action: string, detail: string, ahora: Date): AuditEntry => ({
  id: `lg-${randomBytes(6).toString('hex')}`,
  at: ahora.toISOString(),
  ...actor,
  action,
  detail,
  kind: 'cambio',
})
const actorDe = (s: SesionPublica) => {
  const role = s.perfil?.tipo === 'docente' ? ('docente' as const) : ('admin' as const)
  return { actorKey: `${role}:${s.perfil?.referencia ?? s.usuario.id}`, actorName: nombreDe(s), role }
}
const SISTEMA = { actorKey: 'admin:sistema', actorName: 'EDUGRID (automático)', role: 'admin' as const }

// ───────────── Interruptor, tope y uso ─────────────

interface Cuenta {
  activa: boolean
  tope: number
  apagadaMes: string | null
  gasto: number
  /** Parte del gasto que solo está apartada por peticiones en curso. */
  enCurso: number
  peticiones: number
}

/** Gasto del mes. Una petición que se quedó «en curso» más de dos minutos se cuenta como gastada: nadie la va a cerrar. */
const consultaCuenta = (escuela: string, ctx: ContextoIA): Consulta => ({
  text: `select e.activa, e.tope_mxn, e.apagada_mes, u.gasto, u.en_curso, u.n
from (select 1) x
left join "ia_escuela" e on e.school_id = $1
cross join (
  select coalesce(sum(costo_mxn), 0) as gasto, count(*)::int as n,
    coalesce(sum(costo_mxn) filter (where estado = 'en-curso' and creado > $3::timestamptz - interval '2 minutes'), 0) as en_curso
  from "ia_uso" where school_id = $1 and mes = $2
) u`,
  params: [escuela, mesDe(ctx.ahora), ctx.ahora.toISOString()],
})
const aCuenta = (f: Fila | undefined): Cuenta => ({
  activa: f?.activa === true,
  tope: Number(f?.tope_mxn ?? TOPE_IA.inicial),
  apagadaMes: f?.apagada_mes ? String(f.apagada_mes) : null,
  gasto: Number(f?.gasto ?? 0),
  enCurso: Number(f?.en_curso ?? 0),
  peticiones: Number(f?.n ?? 0),
})
const leerCuenta = async (db: Ejecutor, escuela: string, ctx: ContextoIA) => aCuenta((await enEscuela(db, escuela, [consultaCuenta(escuela, ctx)]))[0]?.[0])
const sinMargen = (c: Cuenta, ctx: ContextoIA) => c.gasto - c.enCurso + costoMaximo(ctx) > c.tope

/** Lo que ve cada perfil. Quien no tiene nada que hacer con la IA recibe «no disponible», sin error ni bitácora. */
export async function estadoIA(db: Ejecutor, s: SesionPublica, ctx: ContextoIA): Promise<EstadoIA> {
  if (!ctx.proveedor) return IA_NO_DISPONIBLE
  const admin = esAdministrador(s)
  if (!admin && s.perfil?.tipo !== 'docente') return IA_NO_DISPONIBLE
  const c = await leerCuenta(db, s.escuela.id, ctx)
  if (!admin) return { disponible: true, activa: c.activa }
  return {
    disponible: true,
    activa: c.activa,
    admin: { mes: mesDe(ctx.ahora), gasto: Math.round(c.gasto * 100) / 100, tope: c.tope, apagadaPorTope: !c.activa && c.apagadaMes !== null, peticiones: c.peticiones },
  }
}

/** Enciende, apaga o cambia el tope. Solo la administración; cada cambio queda en la bitácora. */
export async function configurarIA(db: Ejecutor, s: SesionPublica, cuerpo: Fila, ctx: ContextoIA): Promise<EstadoIA> {
  await exigirAdministrador(db, s, 'cambiar la IA del campus', ctx.ahora)
  exigirProveedor(ctx)
  const antes = await leerCuenta(db, s.escuela.id, ctx)
  const activa = typeof cuerpo.activa === 'boolean' ? cuerpo.activa : antes.activa
  const tope = cuerpo.tope === undefined ? antes.tope : Math.round(Number(cuerpo.tope) * 100) / 100
  if (!Number.isFinite(tope) || tope < TOPE_IA.minimo || tope > TOPE_IA.maximo)
    throw new ErrorCuenta(400, `El tope mensual debe estar entre ${pesos(TOPE_IA.minimo)} y ${pesos(TOPE_IA.maximo)}.`)
  if (activa && !antes.activa && sinMargen({ ...antes, tope }, ctx))
    throw new ErrorCuenta(409, `Este mes ya se usaron ${pesos(antes.gasto)} del tope de ${pesos(tope)}. Sube el tope para volver a encender la IA, o espera al próximo mes.`)
  const cambios = [
    ...(activa !== antes.activa ? [activa ? 'Encendió la IA del campus' : 'Apagó la IA del campus'] : []),
    ...(tope !== antes.tope ? [`Tope mensual: ${pesos(antes.tope)} a ${pesos(tope)}`] : []),
  ]
  if (cambios.length)
    await enEscuela(db, s.escuela.id, [
      {
        text: `insert into "ia_escuela" (school_id, activa, tope_mxn, cambiado_por, cambiado_at) values ($1, $2, $3, $4, $5)
on conflict (school_id) do update set activa = excluded.activa, tope_mxn = excluded.tope_mxn, cambiado_por = excluded.cambiado_por, cambiado_at = excluded.cambiado_at,
  apagada_mes = case when excluded.activa <> "ia_escuela".activa then null else "ia_escuela".apagada_mes end`,
        params: [s.escuela.id, activa, tope, s.usuario.id, ctx.ahora.toISOString()],
      },
      insertarBitacora(s.escuela.id, filaBitacora(actorDe(s), 'Cambió la IA del campus', cambios.join(' · '), ctx.ahora)),
    ])
  return estadoIA(db, s, ctx)
}
const insertarBitacora = (escuela: string, f: AuditEntry): Consulta => ({ text: `insert into "audit" (school_id, id, data) values ($1, $2, $3::jsonb)`, params: [escuela, f.id, JSON.stringify(f)] })

/** Tope alcanzado: se apaga y queda en la bitácora (una sola vez, aunque lleguen varias peticiones juntas). */
async function apagarPorTope(db: Ejecutor, escuela: string, c: Cuenta, ctx: ContextoIA): Promise<void> {
  const f = filaBitacora(SISTEMA, 'La IA del campus se apagó sola', `Se llegó al tope mensual de ${pesos(c.tope)} (uso estimado: ${pesos(c.gasto)})`, ctx.ahora)
  await enEscuela(db, escuela, [
    {
      text: `with apagada as (update "ia_escuela" set activa = false, apagada_mes = $2 where school_id = $1 and activa returning school_id)
insert into "audit" (school_id, id, data) select school_id, $3, $4::jsonb from apagada`,
      params: [escuela, mesDe(ctx.ahora), f.id, JSON.stringify(f)],
    },
  ])
}

// ───────────── Borradores de la persona docente ─────────────

const aBorrador = (f: Fila): BorradorIA => ({
  id: String(f.id),
  cursoId: String(f.curso_id),
  tipo: f.tipo as TipoIA,
  tema: String(f.tema),
  nivel: String(f.nivel),
  titulo: String(f.titulo),
  contenido: String(f.contenido),
  estado: f.estado as BorradorIA['estado'],
  generadoPor: String(f.generado_por),
  generadoAt: iso(f.generado_at)!,
  ...(f.editado_por ? { editadoPor: String(f.editado_por), editadoAt: iso(f.editado_at) } : {}),
  ...(f.aprobado_por ? { aprobadoPor: String(f.aprobado_por), aprobadoAt: iso(f.aprobado_at) } : {}),
})

/** La persona docente de la sesión. Ni la familia, ni el alumnado, ni el personal usan los borradores. */
async function docenteDe(db: Ejecutor, s: SesionPublica, ctx: ContextoIA): Promise<string> {
  if (s.perfil?.tipo === 'docente') {
    exigirProveedor(ctx)
    return s.perfil.referencia
  }
  await anotarDenegado(db, s, 'Intentó usar la IA del campus sin ser docente', ctx.ahora)
  throw new ErrorCuenta(403, 'Los borradores con IA son para las personas docentes.')
}

/** Los borradores propios de un curso: las propuestas pendientes y la retroalimentación ya aprobada. */
export async function listarBorradores(db: Ejecutor, s: SesionPublica, cursoId: string | null, ctx: ContextoIA): Promise<{ borradores: BorradorIA[] }> {
  const docente = await docenteDe(db, s, ctx)
  const [filas] = await enEscuela(db, s.escuela.id, [
    {
      text: `select * from "ia_borradores" where school_id = $1 and docente_id = $2 and curso_id = $3
and (estado = 'propuesta' or (estado = 'aprobada' and tipo = 'retroalimentacion')) order by generado_at desc limit 100`,
      params: [s.escuela.id, docente, cursoId ?? ''],
    },
  ])
  return { borradores: (filas ?? []).map(aBorrador) }
}

async function revisarPrivacidad(db: Ejecutor, escuela: string, grupoId: string, p: PeticionIA): Promise<void> {
  const [filas] = await enEscuela(db, escuela, [
    { text: `select data->>'firstName' as n, data->>'lastName' as a, data->>'groupId' as g, data->>'enrollmentId' as m from "students" where school_id = $1`, params: [escuela] },
  ])
  const alumnado = (filas ?? []).map((f): Pick<Student, 'firstName' | 'lastName' | 'groupId' | 'curp' | 'enrollmentId'> => ({ firstName: String(f.n ?? ''), lastName: String(f.a ?? ''), groupId: String(f.g ?? ''), curp: '', enrollmentId: String(f.m ?? '') }))
  for (const t of [p.tema, p.nivel, p.texto]) {
    const motivo = datosPersonales(t, alumnado, grupoId)
    if (motivo) throw new ErrorCuenta(400, mensajeDatosPersonales(motivo), { ia: 'datos-personales' })
  }
}

/** Pide un borrador al proveedor y lo guarda como propuesta. No crea nada que vea el alumnado. */
export async function generarBorrador(db: Ejecutor, s: SesionPublica, cuerpo: Fila, ctx: ContextoIA): Promise<{ borrador: BorradorIA; activa: boolean }> {
  const docente = await docenteDe(db, s, ctx)
  const proveedor = exigirProveedor(ctx)
  const escuela = s.escuela.id
  const curso = await cursoQueCambia(db, s, texto(cuerpo.cursoId, 80))
  // Un carácter de más basta para que revisarPeticionIA rechace lo que no cabe, en lugar de recortarlo en silencio.
  const p: PeticionIA = { tipo: cuerpo.tipo as TipoIA, tema: texto(cuerpo.tema, MAX_TEMA_IA + 1), nivel: texto(cuerpo.nivel, MAX_NIVEL_IA + 1), texto: texto(cuerpo.texto, MAX_TEXTO_IA + 1) }
  const motivo = revisarPeticionIA(p)
  if (motivo) throw new ErrorCuenta(400, motivo)
  await exigirOperable(db, escuela, ctx.ahora)
  await revisarPrivacidad(db, escuela, curso.groupId, p)

  // Se aparta el costo máximo con la fila de la escuela bloqueada: dos peticiones juntas no rebasan el tope.
  const usoId = nuevoId('iau', ctx.ahora)
  const [, antes, apartado] = await enEscuela(db, escuela, [
    { text: `select 1 from "ia_escuela" where school_id = $1 for update`, params: [escuela] },
    consultaCuenta(escuela, ctx),
    {
      text: `insert into "ia_uso" (school_id, id, mes, creado, docente_id, docente, tipo, proveedor, modelo, costo_mxn, estado)
select e.school_id, $2, $3, $4, $5, $6, $7, $8, $9, $10::numeric, 'en-curso' from "ia_escuela" e
where e.school_id = $1 and e.activa and $10::numeric + (select coalesce(sum(costo_mxn), 0) from "ia_uso" where school_id = $1 and mes = $3) <= e.tope_mxn returning id`,
      params: [escuela, usoId, mesDe(ctx.ahora), ctx.ahora.toISOString(), docente, nombreDe(s), p.tipo, proveedor.nombre, proveedor.modelo, costoMaximo(ctx)],
    },
  ])
  if (!apartado?.length) {
    const c = aCuenta(antes?.[0])
    if (!c.activa) throw new ErrorCuenta(403, 'La IA del campus está apagada en tu escuela. Puedes continuar a mano, como siempre.', { ia: 'apagada' })
    if (!sinMargen(c, ctx)) throw new ErrorCuenta(429, 'Hay otros borradores en preparación en tu escuela. Intenta de nuevo en un momento.')
    await apagarPorTope(db, escuela, c, ctx)
    throw new ErrorCuenta(403, 'La IA del campus llegó a su tope de este mes y se apagó. Avisa a la administración; mientras tanto puedes continuar a mano.', { ia: 'apagada' })
  }

  const cerrar = (estado: string, entrada: number, salida: number, costo: number): Consulta => ({
    text: `update "ia_uso" set estado = $3, tokens_entrada = $4, tokens_salida = $5, costo_mxn = $6 where school_id = $1 and id = $2`,
    params: [escuela, usoId, estado, Math.round(entrada), Math.round(salida), costo],
  })
  const corte = new AbortController()
  let reloj: ReturnType<typeof setTimeout> | undefined
  let borrador: BorradorIA
  try {
    const r = await Promise.race([
      proveedor.generar(p, corte.signal),
      new Promise<never>((_, no) => {
        reloj = setTimeout(() => {
          no(new ErrorProveedorIA('tardó demasiado', 'desconocido'))
          corte.abort()
        }, ctx.espera ?? ESPERA_MS)
      }),
    ])
    const gastado = { entrada: r.tokensEntrada, salida: r.tokensSalida }
    const titulo = texto(r.titulo, MAX_TITULO_IA)
    const contenido = texto(r.contenido, MAX_CONTENIDO_IA[p.tipo])
    if (!titulo || !contenido) throw new ErrorProveedorIA('respuesta vacía', gastado)
    const id = nuevoId('iab', ctx.ahora)
    const [, filas] = await enEscuela(db, escuela, [
      cerrar('lista', gastado.entrada, gastado.salida, costoDe(ctx, gastado.entrada, gastado.salida)),
      {
        text: `insert into "ia_borradores" (school_id, id, docente_id, curso_id, tipo, tema, nivel, titulo, contenido, generado_por, generado_at)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning *`,
        params: [escuela, id, docente, curso.id, p.tipo, p.tema, p.nivel, titulo, contenido, nombreDe(s), ctx.ahora.toISOString()],
      },
    ])
    borrador = aBorrador(filas![0]!)
  } catch (e) {
    if (!(e instanceof ErrorProveedorIA)) throw e
    // Sin saber cuánto se cobró (tardó o se cortó), se conserva el costo máximo apartado.
    await enEscuela(db, escuela, [
      e.gasto === 'desconocido' ? cerrar('sin-respuesta', 0, 0, costoMaximo(ctx)) : cerrar('error', e.gasto.entrada, e.gasto.salida, costoDe(ctx, e.gasto.entrada, e.gasto.salida)),
    ])
    console.warn(`[edugrid-ia] ${proveedor.nombre}: ${e.message}`)
    await apagarSiLlego(db, escuela, ctx)
    throw new ErrorCuenta(502, MENSAJE_IA_FALLA, { ia: 'falla' })
  } finally {
    clearTimeout(reloj)
  }
  return { borrador, activa: await apagarSiLlego(db, escuela, ctx) }
}

/** Después de cada petición: si ya no cabe otra en el tope, se apaga de una vez. Devuelve si sigue encendida. */
async function apagarSiLlego(db: Ejecutor, escuela: string, ctx: ContextoIA): Promise<boolean> {
  const c = await leerCuenta(db, escuela, ctx)
  if (!c.activa || !sinMargen(c, ctx)) return c.activa
  await apagarPorTope(db, escuela, c, ctx)
  return false
}

async function propuestaPropia(db: Ejecutor, s: SesionPublica, id: unknown, ctx: ContextoIA): Promise<{ docente: string; b: BorradorIA }> {
  const docente = await docenteDe(db, s, ctx)
  const [f] = await enEscuela(db, s.escuela.id, [{ text: `select * from "ia_borradores" where school_id = $1 and id = $2 and docente_id = $3`, params: [s.escuela.id, texto(id, 80), docente] }])
  if (!f?.[0]) throw new ErrorCuenta(404, 'No se encontró el borrador.')
  const b = aBorrador(f[0])
  if (b.estado !== 'propuesta') throw new ErrorCuenta(409, 'Ese borrador ya se aprobó o se descartó.')
  return { docente, b }
}

function leerEdicion(cuerpo: Fila, b: BorradorIA): { titulo: string; contenido: string; cambio: boolean } {
  const titulo = texto(cuerpo.titulo, MAX_TITULO_IA + 1)
  const contenido = texto(cuerpo.contenido, MAX_CONTENIDO_IA[b.tipo] + 1)
  if (!titulo || !contenido) throw new ErrorCuenta(400, 'Escribe el título y el contenido.')
  if (titulo.length > MAX_TITULO_IA) throw new ErrorCuenta(400, `El título no debe pasar de ${MAX_TITULO_IA} caracteres.`)
  if (contenido.length > MAX_CONTENIDO_IA[b.tipo]) throw new ErrorCuenta(400, `El contenido no debe pasar de ${MAX_CONTENIDO_IA[b.tipo].toLocaleString('es-MX')} caracteres.`)
  return { titulo, contenido, cambio: titulo !== b.titulo || contenido !== b.contenido }
}

/** Guarda los cambios de la persona docente; sigue siendo propuesta. */
export async function guardarBorrador(db: Ejecutor, s: SesionPublica, cuerpo: Fila, ctx: ContextoIA): Promise<{ borrador: BorradorIA }> {
  const { b } = await propuestaPropia(db, s, cuerpo.id, ctx)
  const e = leerEdicion(cuerpo, b)
  if (!e.cambio) return { borrador: b }
  const [f] = await enEscuela(db, s.escuela.id, [
    {
      text: `update "ia_borradores" set titulo = $3, contenido = $4, editado_por = $5, editado_at = $6 where school_id = $1 and id = $2 and estado = 'propuesta' returning *`,
      params: [s.escuela.id, b.id, e.titulo, e.contenido, nombreDe(s), ctx.ahora.toISOString()],
    },
  ])
  if (!f?.[0]) throw new ErrorCuenta(409, 'Ese borrador ya se aprobó o se descartó.')
  return { borrador: aBorrador(f[0]) }
}

/**
 * La aprobación de la persona docente: el único camino por el que un borrador llega al alumnado. En una sola consulta
 * marca el borrador, crea la tarea o el material y lo anota en la bitácora; si ya estaba aprobado, no crea nada.
 * La retroalimentación no se publica: queda lista para usarse como comentario al revisar una entrega.
 */
export async function aprobarBorrador(db: Ejecutor, s: SesionPublica, cuerpo: Fila, ctx: ContextoIA): Promise<{ borrador: BorradorIA; destino: string | null }> {
  const { docente, b } = await propuestaPropia(db, s, cuerpo.id, ctx)
  const e = leerEdicion(cuerpo, b)
  const curso = await cursoQueCambia(db, s, b.cursoId)
  let destino: { tabla: 'homework' | 'materiales_curso'; fila: Homework | CourseMaterial } | null = null
  if (b.tipo === 'tarea') {
    const fecha = texto(cuerpo.fecha, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) throw new ErrorCuenta(400, 'Escribe la fecha de entrega.')
    if (fecha < hoyEnMexico(ctx.ahora)) throw new ErrorCuenta(400, 'La fecha de entrega ya pasó.')
    const pedidos = Array.isArray(cuerpo.formatos) ? (cuerpo.formatos as FormatoEntrega[]) : []
    const formats = FORMATOS.filter((f) => pedidos.includes(f))
    if (!formats.length) throw new ErrorCuenta(400, 'Marca al menos un formato de entrega.')
    destino = {
      tabla: 'homework',
      fila: { id: nuevoId('ta', ctx.ahora), groupId: curso.groupId, subjectId: curso.subjectId, title: e.titulo, description: e.contenido, assignedDate: hoyEnMexico(ctx.ahora), dueDate: fecha, teacherId: curso.teacherId, formats, courseId: curso.id },
    }
  } else if (b.tipo === 'rubrica') {
    destino = { tabla: 'materiales_curso', fila: { id: nuevoId('mat', ctx.ahora), courseId: curso.id, title: e.titulo, kind: 'texto', text: e.contenido, createdAt: ctx.ahora.toISOString(), createdBy: docente } }
  }
  // La retroalimentación no se publica, así que su título tampoco va a la bitácora.
  const aviso = filaBitacora(actorDe(s), 'Aprobó un borrador de IA', [NOMBRE_TIPO_IA[b.tipo], ...(destino ? [e.titulo] : []), curso.name].join(' · '), ctx.ahora)
  const params: unknown[] = [s.escuela.id, b.id, e.titulo, e.contenido, nombreDe(s), ctx.ahora.toISOString(), e.cambio, destino?.fila.id ?? null, aviso.id, JSON.stringify(aviso)]
  if (destino) params.push(JSON.stringify(destino.fila))
  const [f] = await enEscuela(db, s.escuela.id, [
    {
      text: `with b as (
  update "ia_borradores" set titulo = $3, contenido = $4, estado = 'aprobada', aprobado_por = $5, aprobado_at = $6::timestamptz, destino_id = $8,
    editado_por = case when $7::boolean then $5 else editado_por end, editado_at = case when $7::boolean then $6::timestamptz else editado_at end
  where school_id = $1 and id = $2 and estado = 'propuesta' returning *
)${destino ? `, d as (insert into "${destino.tabla}" (school_id, id, data) select school_id, destino_id, $11::jsonb from b)` : ''}
, a as (insert into "audit" (school_id, id, data) select school_id, $9, $10::jsonb from b)
select * from b`,
      params,
    },
  ])
  if (!f?.[0]) throw new ErrorCuenta(409, 'Ese borrador ya se aprobó o se descartó.')
  return { borrador: aBorrador(f[0]), destino: destino?.fila.id ?? null }
}

/** Descarta la propuesta: se borra su texto y queda solo el registro. */
export async function descartarBorrador(db: Ejecutor, s: SesionPublica, cuerpo: Fila, ctx: ContextoIA): Promise<{ ok: true }> {
  const { b } = await propuestaPropia(db, s, cuerpo.id, ctx)
  await enEscuela(db, s.escuela.id, [
    {
      text: `update "ia_borradores" set estado = 'descartada', tema = '', nivel = '', titulo = '', contenido = '', descartado_por = $3, descartado_at = $4 where school_id = $1 and id = $2 and estado = 'propuesta'`,
      params: [s.escuela.id, b.id, nombreDe(s), ctx.ahora.toISOString()],
    },
  ])
  return { ok: true }
}

/** Para la administración: los últimos borradores con quién los generó, editó y aprobó. Sin su contenido. */
export async function registroIA(db: Ejecutor, s: SesionPublica, ctx: ContextoIA): Promise<{ registro: RegistroIA[] }> {
  await exigirAdministrador(db, s, 'ver el registro de la IA del campus', ctx.ahora)
  exigirProveedor(ctx)
  const [filas] = await enEscuela(db, s.escuela.id, [
    {
      text: `select id, tipo, estado, generado_por, generado_at, editado_por, editado_at, aprobado_por, aprobado_at, descartado_por, descartado_at from "ia_borradores" where school_id = $1 order by generado_at desc limit 50`,
      params: [s.escuela.id],
    },
  ])
  return {
    registro: (filas ?? []).map((f) => ({
      id: String(f.id),
      tipo: f.tipo as TipoIA,
      estado: f.estado as RegistroIA['estado'],
      generadoPor: String(f.generado_por),
      generadoAt: iso(f.generado_at)!,
      ...(f.editado_por ? { editadoPor: String(f.editado_por), editadoAt: iso(f.editado_at) } : {}),
      ...(f.aprobado_por ? { aprobadoPor: String(f.aprobado_por), aprobadoAt: iso(f.aprobado_at) } : {}),
      ...(f.descartado_por ? { descartadoPor: String(f.descartado_por), descartadoAt: iso(f.descartado_at) } : {}),
    })),
  }
}
