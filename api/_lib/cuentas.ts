import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { Consulta, Ejecutor } from './db.js'
import { campusDe, consultasResumen, productoDe, resumenDe } from './suscripcion.js'
import { finPruebaCampus } from '../../src/lib/campusPrueba.js'
import { esProducto, PRODUCTO_PREDETERMINADO } from '../../src/lib/productos.js'
import { asegurarEsquema, CLAVE_ACEPTACIONES, enContexto, enEscuela, guardarAceptacion, insertarFilas, type AceptacionTerminos } from './servicio.js'
import { TERMINOS_VERSION } from '../../src/lib/legal.js'
import { NOMBRES_TABLAS, tablaSql } from './tablas.js'
import { mensajeConLiga, type AdaptadorCorreo, type ResultadoEnvio } from './correo.js'
import { palabrasDeEscuela, type EnGiro } from './giro.js'
import { leerGiro } from '../../src/lib/giro.js'
import type { Cupo, Reserva } from './limites.js'
import { datosEscuelaNueva } from '../../src/data/escuelaNueva.js'
import {
  CONTRASENA_MINIMA,
  NOMBRE_PERFIL,
  type DatosRegistro,
  type InvitacionAdmin,
  type InvitacionPublica,
  type PerfilPublico,
  type PersonaInvitada,
  type ResultadoInvitacion,
  type SesionPublica,
  type TipoPerfil,
} from '../../src/data/cuentaTipos.js'
import type { Branding, Level } from '../../src/data/types'
import { DEFAULT_BRANDING, isHex } from '../../src/lib/branding.js'
import { LEVELS } from '../../src/lib/scope.js'
import { errorSubdominio, limpiarSubdominio, MENSAJE_OCUPADO, proponerSubdominio, slug, variantes } from '../../src/data/subdominio.js'
import { limpiarPermisos, ROL_ADMIN, ROL_SIN_ACCESO } from '../../src/lib/roles.js'

/** Error con mensaje para la persona y su código HTTP. */
export class ErrorCuenta extends Error {
  readonly estado: number
  /** Datos extra para la app (por ejemplo, el siguiente subdominio libre). */
  readonly extra?: Record<string, unknown>
  constructor(estado: number, mensaje: string, extra?: Record<string, unknown>) {
    super(mensaje)
    this.estado = estado
    this.extra = extra
  }
}

const DIA = 86_400_000
export const DURACION_SESION_MS = 14 * DIA
export const DURACION_INVITACION_MS = 7 * DIA
/** Mensaje 65: vigencia corta de la liga para crear contraseña nueva (antes 1 hora). */
export const MINUTOS_RECUPERACION = 30
export const DURACION_RECUPERACION_MS = MINUTOS_RECUPERACION * 60 * 1000
export const DIAS_PRUEBA = 30

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const normalizarCorreo = (c: unknown) => (typeof c === 'string' ? c.trim().toLowerCase() : '')
export const correoValido = (c: string) => c.length <= 254 && CORREO_RE.test(c)
const TIPOS: TipoPerfil[] = ['administrador', 'docente', 'familia', 'alumno']
// El mismo catálogo que la app (incluye universidad): un nivel que no esté aquí se descarta en silencio al registrar.
// La base guarda el nivel como texto (escuelas.niveles text[] y grades.data) sin CHECK, así que no hace falta migración.
const NIVELES: Level[] = LEVELS
export const esTipo = (t: unknown): t is TipoPerfil => typeof t === 'string' && (TIPOS as string[]).includes(t)

/** Columna de «perfiles» / «invitaciones» y tabla de datos de cada tipo de perfil. */
const REFERENCIA: Record<TipoPerfil, { columna: string; tabla: 'staff' | 'teachers' | 'guardians' | 'students' }> = {
  administrador: { columna: 'personal_id', tabla: 'staff' },
  docente: { columna: 'docente_id', tabla: 'teachers' },
  familia: { columna: 'tutor_id', tabla: 'guardians' },
  alumno: { columna: 'alumno_id', tabla: 'students' },
}

// ───────────── Contraseñas y tokens ─────────────

/**
 * Hash de contraseña con scrypt (incluido en Node, función lenta y que usa mucha
 * memoria, recomendada por OWASP igual que argon2 y bcrypt). Formato:
 * scrypt$N$r$p$sal$hash. La contraseña nunca se guarda ni viaja de regreso.
 */
const N = 1 << 15
const R = 8
const P = 1
const derivar = (contrasena: string, sal: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((ok, mal) => scrypt(contrasena.normalize('NFKC'), sal, 64, { N: n, r, p, maxmem: 256 * n * r }, (e, k) => (e ? mal(e) : ok(k))))

export async function hashContrasena(contrasena: string): Promise<string> {
  const sal = randomBytes(16)
  const k = await derivar(contrasena, sal, N, R, P)
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64url')}$${k.toString('base64url')}`
}

export async function verificarContrasena(contrasena: string, hash: string | null | undefined): Promise<boolean> {
  const partes = (hash ?? '').split('$')
  if (partes.length !== 6 || partes[0] !== 'scrypt') {
    // Se calcula igual para que tarde lo mismo exista o no la cuenta.
    await derivar(contrasena, Buffer.alloc(16), N, R, P)
    return false
  }
  const [, n, r, p, sal, k] = partes
  const esperado = Buffer.from(k!, 'base64url')
  const calculado = await derivar(contrasena, Buffer.from(sal!, 'base64url'), Number(n), Number(r), Number(p))
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado)
}

/** Token de sesión, invitación o recuperación: «escuela.aleatorio». En la base solo se guarda su huella. */
const nuevoToken = (escuela: string) => `${escuela}.${randomBytes(32).toString('base64url')}`
export const huella = (token: string) => createHash('sha256').update(token).digest('hex')
const ESCUELA_RE = /^[a-z0-9][a-z0-9-]{0,62}$/
/** La escuela del token. Si alguien la cambia, la huella ya no coincide en esa escuela. */
export function escuelaDelToken(token: unknown): string | null {
  if (typeof token !== 'string' || token.length > 200) return null
  const i = token.indexOf('.')
  const e = token.slice(0, i)
  return i > 0 && ESCUELA_RE.test(e) && token.length - i > 20 ? e : null
}
const nuevoId = (prefijo: string) => `${prefijo}-${randomBytes(6).toString('hex')}`

export function validarContrasena(c: unknown): string {
  if (typeof c !== 'string' || c.length < CONTRASENA_MINIMA) throw new ErrorCuenta(400, `La contraseña debe tener al menos ${CONTRASENA_MINIMA} caracteres.`)
  if (c.length > 200) throw new ErrorCuenta(400, 'La contraseña es demasiado larga.')
  return c
}

// ───────────── Sesiones ─────────────

export interface Opciones {
  /** Fecha y hora del servidor (en pruebas se puede adelantar). */
  ahora: () => Date
  /** ¿Se puede simular el fin de la prueba? (solo desarrollo y vista previa) */
  puedeSimularPrueba: boolean
  contacto: string
}

const NOMBRE_FICHA = `case p.tipo
  when 'administrador' then (select f.data->>'name' from "staff" f where f.school_id = p.school_id and f.id = p.personal_id)
  when 'docente' then (select concat_ws(' ', f.data->>'firstName', f.data->>'lastName') from "teachers" f where f.school_id = p.school_id and f.id = p.docente_id)
  when 'familia' then (select concat_ws(' ', f.data->>'firstName', f.data->>'lastName') from "guardians" f where f.school_id = p.school_id and f.id = p.tutor_id)
  else (select concat_ws(' ', f.data->>'firstName', f.data->>'lastName') from "students" f where f.school_id = p.school_id and f.id = p.alumno_id)
end`

/** E1: grado y grupo del alumno, para distinguir a cada hijo al elegir perfil. */
const DETALLE_FICHA = `case when p.tipo = 'alumno' then (select nullif(trim(concat_ws(' ', gr.data->>'name', g.data->>'name')), '') from "students" f
  left join "groups" g on g.school_id = f.school_id and g.id = f.data->>'groupId'
  left join "grades" gr on gr.school_id = g.school_id and gr.id = g.data->>'gradeId'
  where f.school_id = p.school_id and f.id = p.alumno_id) end`

const ORDEN_PERFIL = `array_position(array['administrador','docente','familia','alumno'], p.tipo), p.created_at`

const aPerfil = (f: Record<string, unknown>): PerfilPublico => ({
  id: String(f.id),
  tipo: f.tipo as TipoPerfil,
  referencia: String(f.personal_id ?? f.docente_id ?? f.tutor_id ?? f.alumno_id ?? ''),
  nombre: String(f.nombre_ficha ?? ''),
  ...(f.detalle_ficha ? { detalle: String(f.detalle_ficha) } : {}),
})

/**
 * Perfiles con los que la cuenta SÍ puede entrar (D9 de la auditoría del Mensaje 22). Un perfil del
 * personal (administrador) entra solo si su ficha existe y tiene rol activo: sin asignación o «admin»
 * (administrador) o un rol que todavía existe. Al quitarle el rol («Quitar acceso», roleId '') o
 * borrar su ficha, ese perfil queda cerrado: su sesión abierta deja de valer en la siguiente
 * consulta y con la contraseña ya no entra a la escuela. La cuenta no se borra.
 * Usa $1 = escuela y $2 = id del usuario.
 */
const PERFILES_CON_ACCESO = `select p.id from "perfiles" p
left join "staff" f on f.school_id = p.school_id and f.id = p.personal_id
left join "role_assignments" a on a.school_id = p.school_id and a.id = p.personal_id
left join "staff_roles" r on r.school_id = p.school_id and r.id = a.data->>'roleId'
where p.school_id = $1 and p.usuario_id = $2
  and (p.tipo <> 'administrador' or (f.id is not null and (coalesce(a.data->>'roleId', 'admin') = 'admin' or r.id is not null)))
order by ${ORDEN_PERFIL}`

export const MENSAJE_SIN_ACCESO = 'Ya no tienes acceso a esta escuela. Si crees que es un error, habla con la dirección.'

const fecha = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)))

/** Lee una sesión vigente por su token. null si no existe, expiró o se cerró. */
export async function leerSesion(db: Ejecutor, token: string, op: Opciones): Promise<SesionPublica | null> {
  const escuela = escuelaDelToken(token)
  if (!escuela) return null
  await asegurarEsquema(db)
  const h = huella(token)
  const [s, perfiles, esc, rolFila, accesos, susFilas, susEstado] = await enEscuela(db, escuela, [
    {
      text: `select s.id, s.perfil_id, s.expira_at, u.id as usuario_id, u.nombre, u.correo from "sesiones" s
join "usuarios" u on u.school_id = s.school_id and u.id = s.usuario_id
where s.school_id = $1 and s.token = $2 and s.cerrada_at is null and s.expira_at > $3 and u.estado = 'activo'`,
      params: [escuela, h, op.ahora()],
    },
    {
      text: `select p.*, ${NOMBRE_FICHA} as nombre_ficha, ${DETALLE_FICHA} as detalle_ficha from "perfiles" p
join "sesiones" s on s.school_id = p.school_id and s.usuario_id = p.usuario_id
where s.school_id = $1 and s.token = $2 order by ${ORDEN_PERFIL}`,
      params: [escuela, h],
    },
    { text: `select nombre, trial_ends_at, subdominio from "escuelas" where school_id = $1`, params: [escuela] },
    // Rol del personal (Mensaje 22) del perfil elegido: su ficha, su asignación y el rol asignado.
    {
      text: `select p.personal_id, (f.id is not null) as hay_ficha, a.data->>'roleId' as role_id, r.data as rol from "sesiones" s
join "perfiles" p on p.school_id = s.school_id and p.id = s.perfil_id and p.tipo = 'administrador'
left join "staff" f on f.school_id = p.school_id and f.id = p.personal_id
left join "role_assignments" a on a.school_id = p.school_id and a.id = p.personal_id
left join "staff_roles" r on r.school_id = p.school_id and r.id = a.data->>'roleId'
where s.school_id = $1 and s.token = $2`,
      params: [escuela, h],
    },
    {
      text: PERFILES_CON_ACCESO.replace('p.usuario_id = $2', `p.usuario_id = (select usuario_id from "sesiones" where school_id = $1 and token = $2)`),
      params: [escuela, h],
    },
    // Mensaje 40: suscripción pagada (estado, vigencia). Con suscripción ya no cuenta la prueba gratis.
    ...consultasResumen(escuela),
  ])
  const fila = s?.[0]
  const e = esc?.[0]
  if (!fila || !e) return null
  // Solo los perfiles con acceso. Si el de esta sesión ya no lo tiene, la sesión deja de valer (401).
  const conAcceso = new Set((accesos ?? []).map((f) => String(f.id)))
  if (fila.perfil_id && !conAcceso.has(String(fila.perfil_id))) return null
  const lista = (perfiles ?? []).map(aPerfil).filter((p) => conAcceso.has(p.id))
  const suscripcion = resumenDe(susFilas ?? [], susEstado?.[0], op.ahora())
  const fin = e.trial_ends_at && !suscripcion ? fecha(e.trial_ends_at) : null
  const restante = fin ? fin.getTime() - op.ahora().getTime() : null
  const pruebaVencida = restante !== null && restante <= 0
  // Mensaje 54: prueba de 30 días del campus. Mientras dura (o ya vencida, en solo lectura) el campus se muestra
  // aunque el derecho sea solo gestión. Si además terminó la prueba de la gestión sin pagar nada, lo único que se
  // abre es el campus (en solo lectura) y la suscripción para contratar: la sesión usa el derecho «campus».
  const campus = campusDe(susFilas ?? [], susEstado?.[0], op.ahora())
  let producto = productoDe(susFilas ?? [], susEstado?.[0], op.ahora())
  if (campus && campus.estado !== 'contratado') producto = pruebaVencida ? 'campus' : producto === 'base' ? 'ambos' : producto
  return {
    token,
    expiraAt: fecha(fila.expira_at).toISOString(),
    usuario: { id: String(fila.usuario_id), nombre: String(fila.nombre), correo: String(fila.correo) },
    perfil: lista.find((p) => p.id === fila.perfil_id) ?? null,
    perfiles: lista,
    escuela: {
      id: escuela,
      nombre: String(e.nombre ?? ''),
      subdominio: String(e.subdominio ?? ''),
      trialEndsAt: fin ? fin.toISOString() : null,
      diasRestantes: restante === null ? null : Math.max(0, Math.ceil(restante / DIA)),
      pruebaVencida,
      suscripcion,
      // Mensaje 48: derecho de producto que la escuela usa hoy (gestión, campus o ambos), con la prueba del campus (Mensaje 54).
      producto,
      campus,
    },
    puedeSimularPrueba: op.puedeSimularPrueba,
    contacto: op.contacto,
    rol: rolDelPersonal(rolFila?.[0]),
  }
}

/**
 * Rol del personal. Sin asignación (o «admin»): administrador, null. Si la ficha ya no existe, el
 * rol se borró o se quitó el acceso, la persona no entra a nada (nunca se abre de más).
 */
function rolDelPersonal(f: Record<string, unknown> | undefined): SesionPublica['rol'] {
  if (!f) return null
  if (!f.hay_ficha) return { id: ROL_SIN_ACCESO, nombre: 'Sin acceso', permisos: {} }
  const id = f.role_id === null || f.role_id === undefined ? ROL_ADMIN : String(f.role_id)
  if (id === ROL_ADMIN) return null
  const rol = (typeof f.rol === 'string' ? JSON.parse(f.rol) : f.rol) as { nombre?: string; permisos?: unknown } | null
  if (!rol || id === ROL_SIN_ACCESO) return { id: ROL_SIN_ACCESO, nombre: 'Sin acceso', permisos: {} }
  return { id, nombre: String(rol.nombre ?? 'Rol'), permisos: limpiarPermisos(rol.permisos) }
}

/** Consulta que abre una sesión nueva; devuelve el token para entregarlo una sola vez. */
function consultaSesion(escuela: string, usuarioId: string, perfilId: string | null, ahora: Date): { token: string; consulta: Consulta } {
  const token = nuevoToken(escuela)
  return {
    token,
    consulta: {
      text: `insert into "sesiones" (school_id, id, usuario_id, perfil_id, token, expira_at) values ($1, $2, $3, $4, $5, $6)`,
      params: [escuela, nuevoId('ses'), usuarioId, perfilId, huella(token), new Date(ahora.getTime() + DURACION_SESION_MS)],
    },
  }
}

async function sesionObligatoria(db: Ejecutor, token: string, op: Opciones): Promise<SesionPublica> {
  const s = await leerSesion(db, token, op)
  // La única razón para no leer una sesión recién abierta: ese perfil ya no tiene acceso.
  if (!s) throw new ErrorCuenta(403, MENSAJE_SIN_ACCESO)
  if (!s.perfil && s.perfiles.length === 0) throw new ErrorCuenta(403, MENSAJE_SIN_ACCESO)
  return s
}

/** Primer perfil de la cuenta (administrador, docente, familia, alumno), para entrar directo. */
const PRIMER_PERFIL = `(${PERFILES_CON_ACCESO} limit 1)`

// ───────────── Iniciar y cerrar sesión ─────────────

export type ResultadoInicio = { sesion: SesionPublica } | { elegir: { id: string; nombre: string }[] }

/**
 * Inicia sesión con correo y contraseña. La consulta solo ve las cuentas con ese
 * correo (política RLS «por_correo»). Si el correo tiene cuenta en varias
 * escuelas con la misma contraseña, se pide elegir la escuela.
 */
export async function iniciarSesion(db: Ejecutor, cuerpo: { correo?: unknown; contrasena?: unknown; escuela?: unknown; subdominio?: unknown }, op: Opciones): Promise<ResultadoInicio> {
  const correo = normalizarCorreo(cuerpo.correo)
  const contrasena = typeof cuerpo.contrasena === 'string' ? cuerpo.contrasena : ''
  let incorrecto = new ErrorCuenta(401, 'El correo o la contraseña no son correctos.')
  if (!correoValido(correo) || !contrasena) throw incorrecto
  await asegurarEsquema(db)
  // Entrar por la dirección de una escuela (<subdominio>.edugrid.mx): el inicio queda fijado a ESA escuela.
  let fijada: string | null = null
  if (typeof cuerpo.subdominio === 'string' && cuerpo.subdominio) {
    fijada = await idPorSubdominio(db, limpiarSubdominio(cuerpo.subdominio))
    if (!fijada) throw new ErrorCuenta(404, 'Esta escuela no existe.')
    // Mensaje 107: el mismo texto si el correo no es de esta escuela o si la contraseña no es; así no revela quién tiene cuenta.
    incorrecto = new ErrorCuenta(401, 'El correo o la contraseña no son correctos para esta escuela.')
  }
  const [filas] = await enContexto(db, { 'edugrid.correo': correo }, [
    {
      text: `select u.school_id, u.id, u.hash_contrasena, e.nombre as escuela from "usuarios" u
join "escuelas" e on e.school_id = u.school_id
where u.correo = $1 and u.estado = 'activo' order by e.creada`,
      params: [correo],
    },
  ])
  // Fijada a una escuela: solo cuenta la cuenta de esa escuela (sin decir si el correo existe en otras).
  const candidatas = (filas ?? []).filter((f) => !fijada || f.school_id === fijada)
  if (candidatas.length === 0) {
    await verificarContrasena(contrasena, null)
    throw incorrecto
  }
  const buenas: Record<string, unknown>[] = []
  for (const f of candidatas) if (await verificarContrasena(contrasena, f.hash_contrasena as string)) buenas.push(f)
  const elegida = typeof cuerpo.escuela === 'string' ? buenas.filter((f) => f.school_id === cuerpo.escuela) : buenas
  if (elegida.length === 0) throw incorrecto
  if (elegida.length > 1) return { elegir: elegida.map((f) => ({ id: String(f.school_id), nombre: String(f.escuela ?? f.school_id) })) }
  const f = elegida[0]!
  const escuela = String(f.school_id)
  const ahora = op.ahora()
  const token = nuevoToken(escuela)
  // Entra con el primer perfil que tenga acceso; si a la persona le quitaron el acceso, no entra.
  const [accesos] = await enEscuela(db, escuela, [{ text: PERFILES_CON_ACCESO, params: [escuela, String(f.id)] }])
  const primero = accesos?.[0]?.id
  const [perfilesTodos] = await enEscuela(db, escuela, [{ text: `select 1 from "perfiles" where school_id = $1 and usuario_id = $2 limit 1`, params: [escuela, String(f.id)] }])
  if (!primero && perfilesTodos?.length) throw new ErrorCuenta(403, MENSAJE_SIN_ACCESO)
  await enEscuela(db, escuela, [
    {
      text: `insert into "sesiones" (school_id, id, usuario_id, perfil_id, token, expira_at) values ($1, $3, $2, $6, $4, $5)`,
      params: [escuela, String(f.id), nuevoId('ses'), huella(token), new Date(ahora.getTime() + DURACION_SESION_MS), primero ? String(primero) : null],
    },
  ])
  return { sesion: await sesionObligatoria(db, token, op) }
}

export async function cerrarSesion(db: Ejecutor, token: string, op: Opciones): Promise<void> {
  const escuela = escuelaDelToken(token)
  if (!escuela) return
  await asegurarEsquema(db)
  await enEscuela(db, escuela, [
    { text: `update "sesiones" set cerrada_at = $3 where school_id = $1 and token = $2`, params: [escuela, huella(token), op.ahora()] },
  ])
}

/** Cambia el perfil con el que se usa la app (si la cuenta tiene varios). */
export async function cambiarPerfil(db: Ejecutor, sesion: SesionPublica, perfilId: unknown, op: Opciones): Promise<SesionPublica> {
  const p = sesion.perfiles.find((x) => x.id === perfilId)
  if (!p) throw new ErrorCuenta(404, 'Ese perfil no es de tu cuenta.')
  await enEscuela(db, sesion.escuela.id, [
    { text: `update "sesiones" set perfil_id = $3 where school_id = $1 and token = $2`, params: [sesion.escuela.id, huella(sesion.token), p.id] },
  ])
  return sesionObligatoria(db, sesion.token, op)
}

// ───────────── Alta de escuela (wizard) ─────────────

export const MENSAJE_SIN_TERMINOS = 'Para continuar hay que aceptar los términos y condiciones y el aviso de privacidad.'

export function leerRegistro(cuerpo: unknown): DatosRegistro {
  const c = (cuerpo ?? {}) as { escuela?: Record<string, unknown>; admin?: Record<string, unknown>; aceptaTerminos?: unknown; producto?: unknown }
  const nombre = typeof c.escuela?.nombre === 'string' ? c.escuela.nombre.trim() : ''
  const niveles = Array.isArray(c.escuela?.niveles) ? (c.escuela.niveles as unknown[]).filter((n): n is Level => (NIVELES as unknown[]).includes(n)) : []
  const correoContacto = normalizarCorreo(c.escuela?.correoContacto)
  const adminNombre = typeof c.admin?.nombre === 'string' ? c.admin.nombre.trim() : ''
  const adminCorreo = normalizarCorreo(c.admin?.correo)
  const subdominio = typeof c.escuela?.subdominio === 'string' ? limpiarSubdominio(c.escuela.subdominio) : ''
  if (nombre.length < 3 || nombre.length > 120) throw new ErrorCuenta(400, 'Escribe el nombre de la escuela (de 3 a 120 caracteres).')
  if (niveles.length === 0) throw new ErrorCuenta(400, 'Elige al menos un nivel que atiende la escuela.')
  if (!correoValido(correoContacto)) throw new ErrorCuenta(400, 'El correo de contacto de la escuela no tiene un formato válido.')
  if (adminNombre.length < 3 || adminNombre.length > 120) throw new ErrorCuenta(400, 'Escribe el nombre de la persona que administra la escuela.')
  if (!correoValido(adminCorreo)) throw new ErrorCuenta(400, 'El correo de la persona que administra la escuela no tiene un formato válido.')
  if (subdominio && errorSubdominio(subdominio)) throw new ErrorCuenta(400, errorSubdominio(subdominio))
  // Mensaje 23: sin la casilla de términos marcada no se crea nada.
  if (c.aceptaTerminos !== true) throw new ErrorCuenta(400, MENSAJE_SIN_TERMINOS)
  const giro = c.escuela?.giro === undefined ? null : leerGiro(c.escuela.giro)
  if (c.escuela?.giro !== undefined && !giro) throw new ErrorCuenta(400, 'Elige el giro de la escuela: escolar, deporte, idiomas o talleres.')
  if (c.producto !== undefined && !esProducto(c.producto)) throw new ErrorCuenta(400, 'Elige qué quieres contratar: gestión escolar, gestión + campus o solo campus virtual.')
  return { ...(esProducto(c.producto) ? { producto: c.producto } : {}), escuela: { nombre, niveles: [...new Set(niveles)], correoContacto, ...(subdominio ? { subdominio } : {}), ...(giro ? { giro } : {}) }, admin: { nombre: adminNombre, correo: adminCorreo, contrasena: validarContrasena(c.admin?.contrasena) }, aceptaTerminos: true }
}

const aceptacion = (correo: string, origen: AceptacionTerminos['origen'], ahora: Date): AceptacionTerminos => ({ at: ahora.toISOString(), version: TERMINOS_VERSION, correo, origen })

/**
 * Crea la escuela con sus datos iniciales, la cuenta del administrador (activa) y
 * su sesión, todo en una sola transacción. La prueba gratis vence en 30 días.
 */
export async function registrarEscuela(db: Ejecutor, d: DatosRegistro, op: Opciones, escuelaDemo: string): Promise<SesionPublica> {
  await asegurarEsquema(db)
  let escuela = `${slug(d.escuela.nombre)}-${randomBytes(3).toString('hex')}`
  // La dirección propia de la escuela. Si la que eligió ya está ocupada, se rechaza y se sugiere la siguiente libre.
  const subdominio = d.escuela.subdominio ?? (await primeroLibre(db, proponerSubdominio(d.escuela.nombre)))
  await exigirLibre(db, subdominio)
  if (escuela === escuelaDemo) escuela = `${escuela}-1`
  const ahora = op.ahora()
  const adminId = nuevoId('adm')
  const usuarioId = nuevoId('usr')
  const perfilId = nuevoId('pf')
  const datos = datosEscuelaNueva({ id: escuela, nombre: d.escuela.nombre, niveles: d.escuela.niveles, giro: d.escuela.giro, correoContacto: d.escuela.correoContacto, admin: { id: adminId, nombre: d.admin.nombre, correo: d.admin.correo }, hoy: ahora })
  const hash = await hashContrasena(d.admin.contrasena)
  const ses = consultaSesion(escuela, usuarioId, perfilId, ahora)
  const consultas: Consulta[] = [
    {
      text: `insert into "escuelas" (school_id, data, nombre, niveles, trial_ends_at, subdominio) values ($1, $2::jsonb, $3, $4, $5, $6)`,
      // La aceptación de los términos (fecha y versión) queda en el registro de la escuela.
      params: [escuela, JSON.stringify({ ...datos.meta, [CLAVE_ACEPTACIONES]: { [usuarioId]: aceptacion(d.admin.correo, 'registro', ahora) } }), d.escuela.nombre, d.escuela.niveles, new Date(ahora.getTime() + DIAS_PRUEBA * DIA), subdominio],
    },
    ...NOMBRES_TABLAS.filter((t) => (datos[t] as unknown[]).length).map((t) => insertarFilas(escuela, t, datos[t] as unknown[])),
    {
      text: `insert into "usuarios" (school_id, id, correo, hash_contrasena, nombre, estado) values ($1, $2, $3, $4, $5, 'activo')`,
      params: [escuela, usuarioId, d.admin.correo, hash, d.admin.nombre],
    },
    { text: `insert into "perfiles" (school_id, id, usuario_id, tipo, personal_id) values ($1, $2, $3, 'administrador', $4)`, params: [escuela, perfilId, usuarioId, adminId] },
    // Mensaje 48: el derecho elegido al registrarse (gestión, gestión + campus o solo campus). Misma escuela,
    // mismos roles y mismo login: solo cambia lo que se muestra y lo que se cobrará al contratar.
    // Mensaje 54: el campus virtual nace en prueba de 30 días naturales junto con la gestión, sin costo ni datos de pago.
    { text: `insert into "suscripcion_estado" (school_id, producto, campus_prueba_fin) values ($1, $2, $3)`, params: [escuela, esProducto(d.producto) ? d.producto : PRODUCTO_PREDETERMINADO, finPruebaCampus(ahora)] },
    ses.consulta,
  ]
  try {
    await enEscuela(db, escuela, consultas)
  } catch (e) {
    // Dos registros al mismo tiempo con el mismo subdominio: el índice único lo detiene.
    if (esDuplicado(e)) throw await ocupado(db, subdominio)
    throw e
  }
  return sesionObligatoria(db, ses.token, op)
}

// ───────────── Subdominio (dirección propia de la escuela) ─────────────

const esDuplicado = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === '23505'

/**
 * ¿Qué subdominios de la lista ya usa alguna escuela? Cada búsqueda fija «edugrid.subdominio»: la política
 * RLS «por_subdominio» solo deja ver la escuela de ese subdominio exacto, nunca las demás.
 */
async function ocupados(db: Ejecutor, lista: string[]): Promise<Set<string>> {
  await asegurarEsquema(db)
  const consultas: Consulta[] = lista.flatMap((sd) => [
    { text: `select set_config('edugrid.subdominio', $1, true)`, params: [sd] },
    { text: `select subdominio from "escuelas" where subdominio = $1`, params: [sd] },
  ])
  const r = await enContexto(db, { 'edugrid.subdominio': lista[0] ?? '' }, consultas)
  return new Set(r.flatMap((filas) => filas.map((f) => String(f.subdominio ?? ''))).filter(Boolean))
}

async function primeroLibre(db: Ejecutor, base: string): Promise<string> {
  const lista = [base, ...variantes(base)]
  const usados = await ocupados(db, lista)
  return lista.find((x) => !usados.has(x)) ?? `${base.slice(0, 33)}-${randomBytes(3).toString('hex')}`
}

async function ocupado(db: Ejecutor, subdominio: string): Promise<ErrorCuenta> {
  const sugerencia = await primeroLibre(db, subdominio)
  return new ErrorCuenta(409, MENSAJE_OCUPADO, { sugerencia })
}

async function exigirLibre(db: Ejecutor, subdominio: string, propio?: string): Promise<void> {
  const e = errorSubdominio(subdominio)
  if (e) throw new ErrorCuenta(400, e)
  if (subdominio !== propio && (await ocupados(db, [subdominio])).has(subdominio)) throw await ocupado(db, subdominio)
}

/** Para el wizard y Configuración: ¿está libre? Si no, cuál es el siguiente libre. */
export async function revisarSubdominio(db: Ejecutor, valor: unknown, propio?: string): Promise<{ subdominio: string; libre: boolean; error?: string; sugerencia?: string }> {
  const subdominio = typeof valor === 'string' ? limpiarSubdominio(valor) : ''
  const e = errorSubdominio(subdominio)
  if (e) return { subdominio, libre: false, error: e }
  if (subdominio === propio) return { subdominio, libre: true }
  if (!(await ocupados(db, [subdominio])).has(subdominio)) return { subdominio, libre: true }
  return { subdominio, libre: false, error: MENSAJE_OCUPADO, sugerencia: await primeroLibre(db, subdominio) }
}

/** Marca que se muestra en el acceso: logo (imagen PNG/JPG/SVG/WebP en data:) y colores #hex; si falta algo, la de EDUGRID. */
function marcaPublica(valor: unknown): Branding {
  const b = (typeof valor === 'string' ? (() => { try { return JSON.parse(valor) as unknown } catch { return null } })() : valor) as Partial<Branding> | null
  if (!b || typeof b !== 'object') return { ...DEFAULT_BRANDING }
  const logo = typeof b.logo === 'string' && /^data:image\/(png|jpeg|svg\+xml|webp)[;,]/.test(b.logo) ? b.logo : null
  return {
    logo,
    primary: typeof b.primary === 'string' && isHex(b.primary) ? b.primary.toLowerCase() : DEFAULT_BRANDING.primary,
    accent: typeof b.accent === 'string' && isHex(b.accent) ? b.accent.toLowerCase() : DEFAULT_BRANDING.accent,
  }
}

/** Escuela de una dirección web. Busca SOLO por subdominio (nunca por school_id) y devuelve solo su nombre. */
export async function escuelaPorSubdominio(db: Ejecutor, valor: unknown): Promise<{ existe: true; nombre: string; subdominio: string; branding: Branding }> {
  const subdominio = typeof valor === 'string' ? limpiarSubdominio(valor) : ''
  const noExiste = new ErrorCuenta(404, 'Esta escuela no existe.')
  if (errorSubdominio(subdominio) && subdominio !== 'demo') throw noExiste
  await asegurarEsquema(db)
  const [filas] = await enContexto(db, { 'edugrid.subdominio': subdominio }, [
    {
      text: `select coalesce(nullif(nombre, ''), data->'school'->>'name', subdominio) as nombre, data->'branding' as branding from "escuelas" where subdominio = $1`,
      params: [subdominio],
    },
  ])
  const f = filas?.[0]
  if (!f) throw noExiste
  return { existe: true, nombre: String(f.nombre), subdominio, branding: marcaPublica(f.branding) }
}

/** school_id de un subdominio (solo dentro de la API: nunca sale al navegador). */
async function idPorSubdominio(db: Ejecutor, subdominio: string): Promise<string | null> {
  const [filas] = await enContexto(db, { 'edugrid.subdominio': subdominio }, [{ text: `select school_id from "escuelas" where subdominio = $1`, params: [subdominio] }])
  return filas?.[0] ? String(filas[0].school_id) : null
}

/** Configuración → General: el administrador cambia el subdominio. La dirección anterior deja de funcionar. */
export async function cambiarSubdominio(db: Ejecutor, sesion: SesionPublica, valor: unknown, op: Opciones): Promise<SesionPublica> {
  if (sesion.perfil?.tipo !== 'administrador') throw new ErrorCuenta(403, 'Solo la administración de la escuela puede cambiar la dirección de la escuela.')
  const subdominio = typeof valor === 'string' ? limpiarSubdominio(valor) : ''
  await exigirLibre(db, subdominio, sesion.escuela.subdominio)
  try {
    await enEscuela(db, sesion.escuela.id, [{ text: `update "escuelas" set subdominio = $2 where school_id = $1`, params: [sesion.escuela.id, subdominio] }])
  } catch (e) {
    if (esDuplicado(e)) throw await ocupado(db, subdominio)
    throw e
  }
  return sesionObligatoria(db, sesion.token, op)
}

/** Solo desarrollo y vista previa: vence la prueba ahora o la regresa a 30 días. */
export async function simularPrueba(db: Ejecutor, sesion: SesionPublica, accion: unknown, op: Opciones): Promise<SesionPublica> {
  if (!op.puedeSimularPrueba) throw new ErrorCuenta(403, 'Simular la prueba solo se puede en desarrollo o en la vista previa.')
  if (sesion.perfil?.tipo !== 'administrador') throw new ErrorCuenta(403, 'Solo la administración de la escuela puede hacerlo.')
  if (accion !== 'vencer' && accion !== 'reiniciar' && accion !== 'vencer-campus') throw new ErrorCuenta(400, 'Acción desconocida.')
  const ahora = op.ahora().getTime()
  const fin = accion === 'reiniciar' ? new Date(ahora + DIAS_PRUEBA * DIA) : new Date(ahora - 60_000)
  // Mensaje 54: las dos pruebas nacen juntas; «vencer» y «reiniciar» mueven las dos. «vencer-campus» vence solo la
  // del campus (para probar el solo lectura con la gestión intacta). Solo escuelas con prueba de campus registrada.
  const campus = { text: `update "suscripcion_estado" set campus_prueba_fin = $2, actualizado = now() where school_id = $1 and campus_prueba_fin is not null`, params: [sesion.escuela.id, fin] }
  await enEscuela(db, sesion.escuela.id, accion === 'vencer-campus' ? [campus] : [{ text: `update "escuelas" set trial_ends_at = $2 where school_id = $1`, params: [sesion.escuela.id, fin] }, campus])
  return sesionObligatoria(db, sesion.token, op)
}

// ───────────── Invitaciones ─────────────

export interface Ligas {
  /** Dirección de la app, por ejemplo https://edugrid.vercel.app */
  app: string
  correo: AdaptadorCorreo
  /** ¿Se devuelven las ligas a la pantalla? Solo con correo demo y fuera de producción. */
  mostrar: boolean
  /** Mensaje 115: aparta correos del tope diario de la escuela. Sin él (correo demo, que no envía), no hay tope. */
  cupo?: (n: number) => Promise<Cupo>
  /** Mensaje 115: tope de reenvíos de una misma invitación (lanza 429). */
  apartarReenvio?: (id: string) => Promise<Reserva>
}

const ligaInvitacion = (l: Ligas, token: string) => `${l.app}/#/invitacion/${encodeURIComponent(token)}`
const ligaRecuperacion = (l: Ligas, token: string) => `${l.app}/#/restablecer/${encodeURIComponent(token)}`

export function leerPersonas(cuerpo: unknown): PersonaInvitada[] {
  const lista = (cuerpo as { personas?: unknown })?.personas
  if (!Array.isArray(lista) || lista.length === 0 || lista.length > 200) throw new ErrorCuenta(400, 'Envía de 1 a 200 personas por invitación.')
  return lista.map((p) => {
    const x = (p ?? {}) as Record<string, unknown>
    if (!esTipo(x.tipo)) throw new ErrorCuenta(400, 'Tipo de perfil desconocido.')
    if (typeof x.referencia !== 'string' || !x.referencia) throw new ErrorCuenta(400, 'Falta la ficha de la persona.')
    return { tipo: x.tipo, referencia: x.referencia, correo: normalizarCorreo(x.correo), nombre: typeof x.nombre === 'string' ? x.nombre.trim().slice(0, 120) : '' }
  })
}

/** Perfil que da una invitación: el principal (columnas) o uno de «extra». */
type PerfilInv = { tipo: TipoPerfil; ref: string }
const clavePerfil = (p: PerfilInv) => `${p.tipo}|${p.ref}`
const extraDe = (v: unknown): PerfilInv[] => {
  const lista = typeof v === 'string' ? (JSON.parse(v) as unknown) : v
  return Array.isArray(lista) ? lista.filter((x): x is PerfilInv => !!x && esTipo((x as PerfilInv).tipo) && typeof (x as PerfilInv).ref === 'string') : []
}
const perfilesDeFila = (f: Record<string, unknown>): PerfilInv[] => [
  { tipo: f.tipo as TipoPerfil, ref: String(f[REFERENCIA[f.tipo as TipoPerfil].columna] ?? '') },
  ...extraDe(f.extra),
]

/** Correo de invitación con todos los perfiles que da (por ejemplo familia y alumno). */
function mensajeInvitacion(escuelaNombre: string, correo: string, nombre: string, perfiles: PerfilInv[], liga: string, enGiro: EnGiro) {
  const tipos = [...new Set(perfiles.map((p) => p.tipo))]
  const nombres = tipos.map((t) => NOMBRE_PERFIL[t].toLowerCase())
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0]
  const alumnos = perfiles.filter((p) => p.tipo === 'alumno').length
  const extra = [
    ...(tipos.includes('familia') ? ['Con tu cuenta de familia verás a todas tus hijas e hijos inscritos en la escuela.'] : []),
    ...(alumnos
      ? [alumnos > 1 || tipos.includes('familia')
          ? 'La misma cuenta incluye el perfil de estudiante de tus hijas e hijos: desde ahí ves su horario, tareas y calificaciones.'
          : 'Es la cuenta de estudiante de la persona inscrita. Si es menor de edad, su madre, padre, tutora o tutor puede abrirla y ver su horario, tareas y calificaciones.']
      : []),
  ]
  return mensajeConLiga({
    para: correo,
    asunto: `${escuelaNombre} te invita a EDUGRID`,
    saludo: `Hola${nombre && nombre !== correo ? `, ${nombre}` : ''}:`,
    parrafos: [`${escuelaNombre} te dio de alta en EDUGRID con ${tipos.length > 1 ? 'los perfiles' : 'el perfil'} de ${lista}.`, ...extra, 'Abre la liga para crear tu contraseña y entrar. Si ya tienes cuenta en esta escuela con este correo, solo se agregan los perfiles nuevos.'],
    boton: 'Crear mi contraseña',
    liga,
    enGiro,
    pie: 'La liga vence en 7 días y solo se puede usar una vez. Si no esperabas este correo, puedes ignorarlo.',
  })
}

/**
 * Si el correo es de una cuenta activa con perfil de familia de un tutor de ese alumno, le agrega el
 * perfil de Alumno de ese hijo. Devuelve true si la cuenta ya puede entrar como ese alumno.
 */
async function agregarAlumnoAFamilia(db: Ejecutor, escuela: string, correo: string, alumnoId: string): Promise<boolean> {
  const [filas] = await enEscuela(db, escuela, [
    {
      text: `select u.id from "usuarios" u
join "perfiles" p on p.school_id = u.school_id and p.usuario_id = u.id and p.tipo = 'familia'
join "students" s on s.school_id = u.school_id and s.id = $3
where u.school_id = $1 and u.correo = $2 and u.estado = 'activo' and s.data->'guardianIds' ? p.tutor_id
limit 1`,
      params: [escuela, correo, alumnoId],
    },
  ])
  const usuario = filas?.[0]?.id
  if (!usuario) return false
  await enEscuela(db, escuela, [
    { text: `insert into "perfiles" (school_id, id, usuario_id, tipo, alumno_id) values ($1, $2, $3, 'alumno', $4) on conflict do nothing`, params: [escuela, nuevoId('pf'), String(usuario), alumnoId] },
  ])
  return true
}

/**
 * Crea las invitaciones de una escuela y manda los correos.
 * UNA invitación por correo en cada escuela: si el correo ya tiene una invitación
 * pendiente (como familia, alumno o docente), el perfil nuevo se agrega a esa misma
 * invitación y no se crea otra. Si la pendiente ya venció, se renueva con una liga nueva.
 * Si la persona no tiene cuenta, se crea en estado «invitado»; si ya tiene ese perfil, no se invita.
 * Solo el administrador puede invitar, y solo a fichas que existen en SU escuela.
 */
export async function invitar(db: Ejecutor, sesion: SesionPublica, personas: PersonaInvitada[], ligas: Ligas, op: Opciones): Promise<ResultadoInvitacion[]> {
  if (sesion.perfil?.tipo !== 'administrador') throw new ErrorCuenta(403, 'Solo la administración de la escuela puede enviar invitaciones.')
  const escuela = sesion.escuela.id
  const porTabla = new Map<string, string[]>()
  for (const p of personas) porTabla.set(REFERENCIA[p.tipo].tabla, [...(porTabla.get(REFERENCIA[p.tipo].tabla) ?? []), p.referencia])
  const tablas = [...porTabla.keys()]
  const correos = [...new Set(personas.map((p) => p.correo))]
  const ahora = op.ahora()
  const r = await enEscuela(db, escuela, [
    ...tablas.map((t) => ({ text: `select id from ${tablaSql(t as 'staff')} where school_id = $1 and id = any($2::text[])`, params: [escuela, porTabla.get(t)] })),
    {
      text: `select u.correo, p.tipo, coalesce(p.personal_id, p.docente_id, p.tutor_id, p.alumno_id) as ref from "perfiles" p
join "usuarios" u on u.school_id = p.school_id and u.id = p.usuario_id where p.school_id = $1 and u.correo = any($2::text[])`,
      params: [escuela, correos],
    },
    {
      text: `select * from "invitaciones" where school_id = $1 and correo = any($2::text[]) and usada_at is null order by created_at`,
      params: [escuela, correos],
    },
  ])
  const existen = new Set<string>()
  tablas.forEach((t, i) => (r[i] ?? []).forEach((f) => existen.add(`${t}:${String(f.id)}`)))
  const yaTiene = new Set((r[tablas.length] ?? []).map((f) => `${String(f.correo)}|${String(f.tipo)}|${String(f.ref)}`))

  // La invitación pendiente de cada correo (la más antigua, si hubiera varias de antes de esta versión).
  interface Inv { id: string; correo: string; nombre: string; nueva: boolean; principal: PerfilInv; extra: PerfilInv[]; cubre: Set<string>; vencida: boolean; cambio: boolean; token?: string; resultado?: number }
  const porCorreo = new Map<string, Inv>()
  for (const f of r[tablas.length + 1] ?? []) {
    const correo = String(f.correo)
    const perfiles = perfilesDeFila(f)
    const ya = porCorreo.get(correo)
    if (ya) {
      perfiles.forEach((p) => ya.cubre.add(clavePerfil(p)))
      continue
    }
    porCorreo.set(correo, {
      id: String(f.id), correo, nombre: String(f.nombre), nueva: false, principal: perfiles[0]!, extra: perfiles.slice(1),
      cubre: new Set(perfiles.map(clavePerfil)), vencida: fecha(f.expira_at).getTime() <= ahora.getTime(), cambio: false,
    })
  }

  const resultados: ResultadoInvitacion[] = []
  for (const p of personas) {
    if (!correoValido(p.correo)) {
      resultados.push({ ...p, estado: 'error', motivo: 'El correo no tiene un formato válido.' })
      continue
    }
    if (!existen.has(`${REFERENCIA[p.tipo].tabla}:${p.referencia}`)) {
      resultados.push({ ...p, estado: 'error', motivo: 'La ficha no existe en esta escuela.' })
      continue
    }
    if (yaTiene.has(`${p.correo}|${p.tipo}|${p.referencia}`)) {
      resultados.push({ ...p, estado: 'ya-tiene-perfil', motivo: 'Ese correo ya entra con este perfil.' })
      continue
    }
    // E1: un hijo más de una familia que ya tiene cuenta: su perfil de Alumno se agrega directo a esa
    // cuenta (es la misma persona que ya ve a ese hijo como familia), sin otra invitación.
    if (p.tipo === 'alumno' && (await agregarAlumnoAFamilia(db, escuela, p.correo, p.referencia))) {
      yaTiene.add(`${p.correo}|${p.tipo}|${p.referencia}`)
      resultados.push({ ...p, estado: 'ya-tiene-perfil', motivo: 'Se agregó el perfil de estudiante a la cuenta de la familia: ya puede entrar como estudiante.' })
      continue
    }
    const perfil: PerfilInv = { tipo: p.tipo, ref: p.referencia }
    const inv = porCorreo.get(p.correo)
    if (!inv) {
      porCorreo.set(p.correo, { id: nuevoId('inv'), correo: p.correo, nombre: p.nombre || p.correo, nueva: true, principal: perfil, extra: [], cubre: new Set([clavePerfil(perfil)]), vencida: false, cambio: true, resultado: resultados.length })
      resultados.push({ ...p, estado: 'no-enviada' })
      continue
    }
    if (!inv.cubre.has(clavePerfil(perfil))) {
      inv.cubre.add(clavePerfil(perfil))
      inv.extra.push(perfil)
      inv.cambio = true
    }
    // Una invitación vencida se renueva (liga nueva y 7 días más) y se vuelve a mandar.
    if (inv.vencida && inv.resultado === undefined) {
      inv.cambio = true
      inv.resultado = resultados.length
      resultados.push({ ...p, estado: 'no-enviada' })
      continue
    }
    resultados.push({
      ...p,
      estado: 'reutilizada',
      motivo: inv.nueva || inv.resultado !== undefined
        ? `Va en la misma invitación de ${p.correo}: un solo correo para todos sus perfiles.`
        : `${p.correo} ya tenía una invitación pendiente: se agregó este perfil a la misma liga, no se creó otra.`,
    })
  }

  const expira = new Date(ahora.getTime() + DURACION_INVITACION_MS)
  const consultas: Consulta[] = []
  const envios: Inv[] = []
  // Mensaje 115: las que pasan del tope de hoy se registran ya vencidas (nadie recibió su liga). Así se mandan después
  // con «Reenviar» o al volver a invitar, y no se pierde a nadie.
  const porEnviar = [...porCorreo.values()].filter((i) => i.cambio && (i.nueva || i.vencida))
  const cupo = await ligas.cupo?.(porEnviar.length)
  const sinCupo = new Set(cupo ? porEnviar.slice(cupo.otorgado) : [])
  for (const inv of porCorreo.values()) {
    if (!inv.cambio) continue
    const extra = JSON.stringify(inv.extra)
    if (inv.nueva) {
      inv.token = nuevoToken(escuela)
      consultas.push(
        {
          text: `insert into "usuarios" (school_id, id, correo, nombre, estado) values ($1, $2, $3, $4, 'invitado') on conflict (school_id, correo) do nothing`,
          params: [escuela, nuevoId('usr'), inv.correo, inv.nombre],
        },
        {
          text: `insert into "invitaciones" (school_id, id, correo, nombre, tipo, ${REFERENCIA[inv.principal.tipo].columna}, token, expira_at, extra) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
          params: [escuela, inv.id, inv.correo, inv.nombre, inv.principal.tipo, inv.principal.ref, huella(inv.token), sinCupo.has(inv) ? ahora : expira, extra],
        },
      )
    } else if (inv.vencida && !sinCupo.has(inv)) {
      inv.token = nuevoToken(escuela)
      consultas.push({ text: `update "invitaciones" set extra = $3::jsonb, token = $4, expira_at = $5 where school_id = $1 and id = $2 and usada_at is null`, params: [escuela, inv.id, extra, huella(inv.token), expira] })
    } else consultas.push({ text: `update "invitaciones" set extra = $3::jsonb where school_id = $1 and id = $2 and usada_at is null`, params: [escuela, inv.id, extra] })
    if (inv.token && !sinCupo.has(inv)) envios.push(inv)
  }
  try {
    if (consultas.length) await enEscuela(db, escuela, consultas)
  } catch (e) {
    await cupo?.devolver(envios.length)
    throw e
  }
  for (const inv of sinCupo) {
    if (inv.resultado === undefined) continue
    resultados[inv.resultado] = { ...resultados[inv.resultado]!, estado: 'sin-cupo', motivo: mensajeTope(cupo!.tope, true) }
  }

  const enGiro = envios.length ? await palabrasDeEscuela(db, sesion.escuela.id, [sesion.escuela.nombre, ...envios.map((x) => x.nombre)]) : (t: string) => t
  const mensajes = envios.map((inv) => mensajeInvitacion(sesion.escuela.nombre, inv.correo, inv.nombre, [inv.principal, ...inv.extra], ligaInvitacion(ligas, inv.token!), enGiro))
  const enviados = mensajes.length ? await ligas.correo.enviar(mensajes) : []
  await cupo?.devolver(envios.length - enviados.filter((e) => e.enviado).length)
  envios.forEach((inv, k) => {
    if (inv.resultado === undefined) return
    const e = enviados[k]
    const r0 = resultados[inv.resultado]!
    r0.estado = e?.enviado ? 'enviada' : 'no-enviada'
    if (!e?.enviado) r0.motivo = e?.motivo ?? 'No se envió el correo.'
    if (ligas.mostrar) r0.liga = ligaInvitacion(ligas, inv.token!)
  })
  return resultados
}

/** Texto del tope diario de invitaciones (Mensaje 115). `registrada`: la invitación quedó guardada sin enviarse. */
export const mensajeTope = (tope: number, registrada: boolean): string =>
  `Tu escuela ya mandó las ${tope.toLocaleString('es-MX')} invitaciones por correo que puede enviar hoy. ${registrada ? 'Esta quedó registrada sin enviarse: mañana' : 'Mañana'} puedes mandarla con «Reenviar».`

/**
 * Invitaciones de la escuela con su estado, para las listas de Alumnos, Docentes y Familias. `ve`: los perfiles que
 * incluye el área de quien consulta (Mensaje 115); el administrador, todos.
 */
export async function listarInvitaciones(db: Ejecutor, sesion: SesionPublica, op: Opciones, ve: (t: TipoPerfil) => boolean = () => true): Promise<InvitacionAdmin[]> {
  if (sesion.perfil?.tipo !== 'administrador') throw new ErrorCuenta(403, 'Solo la administración de la escuela puede ver las invitaciones.')
  const escuela = sesion.escuela.id
  const [filas] = await enEscuela(db, escuela, [
    { text: `select * from "invitaciones" where school_id = $1 order by created_at desc limit 2000`, params: [escuela] },
  ])
  const ahora = op.ahora().getTime()
  return (filas ?? []).flatMap((f) => {
    const perfiles = perfilesDeFila(f).filter((p) => ve(p.tipo))
    return perfiles.length ? [{ f, perfiles }] : []
  }).map(({ f, perfiles }) => ({
    id: String(f.id),
    correo: String(f.correo),
    nombre: String(f.nombre),
    perfiles: perfiles.map((p) => ({ tipo: p.tipo, referencia: p.ref })),
    estado: f.usada_at ? 'aceptada' : fecha(f.expira_at).getTime() <= ahora ? 'expirada' : 'pendiente',
    creadaAt: fecha(f.created_at).toISOString(),
    expiraAt: fecha(f.expira_at).toISOString(),
    aceptadaAt: f.usada_at ? fecha(f.usada_at).toISOString() : null,
  }))
}

/** Reenvía una invitación pendiente o vencida: liga nueva (la anterior deja de servir) y 7 días más. */
export async function reenviarInvitacion(db: Ejecutor, sesion: SesionPublica, id: unknown, ligas: Ligas, op: Opciones, puede: (t: TipoPerfil) => boolean = () => true): Promise<ResultadoInvitacion> {
  if (sesion.perfil?.tipo !== 'administrador') throw new ErrorCuenta(403, 'Solo la administración de la escuela puede enviar invitaciones.')
  if (typeof id !== 'string' || !id) throw new ErrorCuenta(400, 'Falta la invitación.')
  const escuela = sesion.escuela.id
  const [filas] = await enEscuela(db, escuela, [{ text: `select * from "invitaciones" where school_id = $1 and id = $2`, params: [escuela, id] }])
  const f = filas?.[0]
  if (!f) throw new ErrorCuenta(404, 'Esa invitación no existe en tu escuela.')
  if (f.usada_at) throw new ErrorCuenta(409, 'Esa invitación ya se aceptó.')
  const perfiles = perfilesDeFila(f)
  if (!perfiles.every((p) => puede(p.tipo))) throw new ErrorCuenta(403, 'Tu rol no incluye a esta persona.')
  // Mensaje 115: los topes se revisan antes de cambiar la liga; si no alcanza, la que ya tiene sigue sirviendo.
  const reserva = await ligas.apartarReenvio?.(id)
  const cupo = await ligas.cupo?.(1)
  if (cupo && !cupo.otorgado) {
    await reserva?.devolver()
    throw new ErrorCuenta(429, mensajeTope(cupo.tope, false), { tope: cupo.tope })
  }
  const token = nuevoToken(escuela)
  await enEscuela(db, escuela, [
    { text: `update "invitaciones" set token = $3, expira_at = $4 where school_id = $1 and id = $2 and usada_at is null`, params: [escuela, id, huella(token), new Date(op.ahora().getTime() + DURACION_INVITACION_MS)] },
  ])
  const [e] = await ligas.correo.enviar([mensajeInvitacion(sesion.escuela.nombre, String(f.correo), String(f.nombre), perfiles, ligaInvitacion(ligas, token), await palabrasDeEscuela(db, escuela, [sesion.escuela.nombre, String(f.nombre)]))])
  if (!e?.enviado) await cupo?.devolver(1)
  return {
    tipo: perfiles[0]!.tipo,
    referencia: perfiles[0]!.ref,
    correo: String(f.correo),
    nombre: String(f.nombre),
    estado: e?.enviado ? 'enviada' : 'no-enviada',
    ...(e?.enviado ? {} : { motivo: e?.motivo ?? 'No se envió el correo.' }),
    ...(ligas.mostrar ? { liga: ligaInvitacion(ligas, token) } : {}),
  }
}

async function buscarInvitacion(db: Ejecutor, token: unknown, op: Opciones) {
  const escuela = escuelaDelToken(token)
  if (!escuela) throw new ErrorCuenta(404, 'La liga de invitación no es válida.')
  await asegurarEsquema(db)
  const [inv, esc, rolInv] = await enEscuela(db, escuela, [
    {
      text: `select i.*, u.estado as estado_usuario, u.id as usuario_id from "invitaciones" i
left join "usuarios" u on u.school_id = i.school_id and u.correo = i.correo
where i.school_id = $1 and i.token = $2`,
      params: [escuela, huella(String(token))],
    },
    { text: `select nombre from "escuelas" where school_id = $1`, params: [escuela] },
    // D10: personal con rol (Caja, Control Escolar…): la invitación dice su rol, no «administrador».
    {
      text: `select r.data->>'nombre' as rol from "invitaciones" i
join "role_assignments" a on a.school_id = i.school_id and a.id = i.personal_id
join "staff_roles" r on r.school_id = a.school_id and r.id = a.data->>'roleId'
where i.school_id = $1 and i.token = $2 and i.tipo = 'administrador'`,
      params: [escuela, huella(String(token))],
    },
  ])
  const f = inv?.[0]
  const rol = rolInv?.[0]?.rol
  if (!f) throw new ErrorCuenta(404, 'La liga de invitación no es válida.')
  const estado: InvitacionPublica['estado'] = f.usada_at ? 'usada' : fecha(f.expira_at).getTime() <= op.ahora().getTime() ? 'vencida' : 'vigente'
  return { escuela, fila: f, publica: { escuela: String(esc?.[0]?.nombre ?? ''), nombre: String(f.nombre), correo: String(f.correo), tipo: f.tipo as TipoPerfil, cuentaActiva: f.estado_usuario === 'activo', estado, ...(rol ? { rol: String(rol) } : {}) } satisfies InvitacionPublica }
}

export async function verInvitacion(db: Ejecutor, token: unknown, op: Opciones): Promise<InvitacionPublica> {
  const { publica } = await buscarInvitacion(db, token, op)
  // Mensaje 115: una liga usada o vencida ya no muestra el correo de la persona.
  return publica.estado === 'vigente' ? publica : { ...publica, correo: '', cuentaActiva: false }
}

/**
 * La persona abre la liga y crea su contraseña (o, si ya tiene cuenta en esa
 * escuela, escribe la que ya tiene). Queda vinculada a su perfil y entra.
 */
export async function aceptarInvitacion(db: Ejecutor, cuerpo: { token?: unknown; contrasena?: unknown; aceptaTerminos?: unknown }, op: Opciones): Promise<SesionPublica> {
  const { escuela, fila, publica } = await buscarInvitacion(db, cuerpo.token, op)
  if (publica.estado === 'usada') throw new ErrorCuenta(410, 'Esta invitación ya se usó. Entra con tu correo y contraseña.')
  if (publica.estado === 'vencida') throw new ErrorCuenta(410, 'Esta invitación ya venció. Pide a la escuela que te la envíe de nuevo.')
  const ahora = op.ahora()
  const consultas: Consulta[] = []
  let usuarioId = fila.usuario_id ? String(fila.usuario_id) : nuevoId('usr')
  if (publica.cuentaActiva) {
    const [u] = await enEscuela(db, escuela, [{ text: `select hash_contrasena from "usuarios" where school_id = $1 and id = $2`, params: [escuela, usuarioId] }])
    if (!(await verificarContrasena(String(cuerpo.contrasena ?? ''), u?.[0]?.hash_contrasena as string)))
      throw new ErrorCuenta(401, 'Ese correo ya tiene cuenta en esta escuela: escribe la contraseña que ya usas.')
  } else {
    // Cuenta nueva: se exigen los términos y la aceptación se guarda con fecha y versión.
    if (cuerpo.aceptaTerminos !== true) throw new ErrorCuenta(400, MENSAJE_SIN_TERMINOS)
    const hash = await hashContrasena(validarContrasena(cuerpo.contrasena))
    if (fila.usuario_id) consultas.push({ text: `update "usuarios" set hash_contrasena = $3, estado = 'activo' where school_id = $1 and id = $2`, params: [escuela, usuarioId, hash] })
    else {
      usuarioId = nuevoId('usr')
      consultas.push({
        text: `insert into "usuarios" (school_id, id, correo, hash_contrasena, nombre, estado) values ($1, $2, $3, $4, $5, 'activo')`,
        params: [escuela, usuarioId, publica.correo, hash, publica.nombre],
      })
    }
    consultas.push(guardarAceptacion(escuela, usuarioId, aceptacion(publica.correo, 'invitacion', ahora)))
  }
  const tipo = publica.tipo
  const col = REFERENCIA[tipo].columna
  const ref = String(fila[col])
  const perfilId = nuevoId('pf')
  const token = nuevoToken(escuela)
  consultas.push(
    {
      text: `insert into "perfiles" (school_id, id, usuario_id, tipo, ${col}) values ($1, $2, $3, $4, $5) on conflict do nothing`,
      params: [escuela, perfilId, usuarioId, tipo, ref],
    },
    // Los perfiles adicionales de la invitación (por ejemplo, los hijos como alumnos en la invitación de la mamá).
    {
      text: `insert into "perfiles" (school_id, id, usuario_id, tipo, personal_id, docente_id, alumno_id, tutor_id)
select i.school_id, 'pf-' || substr(md5(random()::text || i.id || e.value::text), 1, 12), $3, e.value->>'tipo',
  case when e.value->>'tipo' = 'administrador' then e.value->>'ref' end,
  case when e.value->>'tipo' = 'docente' then e.value->>'ref' end,
  case when e.value->>'tipo' = 'alumno' then e.value->>'ref' end,
  case when e.value->>'tipo' = 'familia' then e.value->>'ref' end
from "invitaciones" i cross join lateral jsonb_array_elements(i.extra) e
where i.school_id = $1 and i.correo = $2 and i.usada_at is null and i.expira_at > $4
on conflict do nothing`,
      params: [escuela, publica.correo, usuarioId, ahora],
    },
    // Las demás invitaciones vigentes para el mismo correo (por ejemplo, familia y alumnos
    // de una misma madre) se aceptan juntas: es la misma persona, no tiene que abrir cada liga.
    {
      text: `insert into "perfiles" (school_id, id, usuario_id, tipo, personal_id, docente_id, alumno_id, tutor_id)
select i.school_id, 'pf-' || substr(md5(random()::text || i.id), 1, 12), $3, i.tipo, i.personal_id, i.docente_id, i.alumno_id, i.tutor_id
from "invitaciones" i where i.school_id = $1 and i.correo = $2 and i.usada_at is null and i.expira_at > $4 and i.id <> $5
on conflict do nothing`,
      params: [escuela, publica.correo, usuarioId, ahora, String(fila.id)],
    },
    {
      text: `update "invitaciones" set usada_at = $3 where school_id = $1 and correo = $2 and usada_at is null and expira_at > $3 and id <> $4`,
      params: [escuela, publica.correo, ahora, String(fila.id)],
    },
    {
      text: `with u as (update "invitaciones" set usada_at = $3 where school_id = $1 and id = $2 and usada_at is null returning 1)
select edugrid_exigir(count(*), 'Esta invitación ya se usó.') from u`,
      params: [escuela, String(fila.id), ahora],
    },
    // Entra con el perfil de la invitación (el que ya existía si lo tenía repetido).
    {
      text: `insert into "sesiones" (school_id, id, usuario_id, perfil_id, token, expira_at)
values ($1, $2, $3, (select p.id from "perfiles" p where p.school_id = $1 and p.usuario_id = $3 and p.tipo = $4 and p.${col} = $5 limit 1), $6, $7)`,
      params: [escuela, nuevoId('ses'), usuarioId, tipo, ref, huella(token), new Date(ahora.getTime() + DURACION_SESION_MS)],
    },
  )
  await enEscuela(db, escuela, consultas)
  return sesionObligatoria(db, token, op)
}

// ───────────── Recuperar contraseña ─────────────

/**
 * Manda la liga para crear una contraseña nueva a cada escuela donde ese correo
 * tiene cuenta. Responde igual exista o no la cuenta (no revela quién está registrado).
 * Devuelve el resultado de cada envío SOLO para el registro de errores (Mensaje 65);
 * la respuesta a la pantalla nunca lo usa.
 */
export async function recuperar(db: Ejecutor, correoBruto: unknown, ligas: Ligas, op: Opciones): Promise<ResultadoEnvio[]> {
  const correo = normalizarCorreo(correoBruto)
  if (!correoValido(correo)) throw new ErrorCuenta(400, 'Escribe un correo con formato válido.')
  await asegurarEsquema(db)
  const [cuentas] = await enContexto(db, { 'edugrid.correo': correo }, [
    {
      text: `select u.school_id, u.id, u.nombre, e.nombre as escuela from "usuarios" u join "escuelas" e on e.school_id = u.school_id where u.correo = $1 and u.estado = 'activo'`,
      params: [correo],
    },
  ])
  const ahora = op.ahora()
  const mensajes = []
  for (const c of cuentas ?? []) {
    const escuela = String(c.school_id)
    const token = nuevoToken(escuela)
    await enEscuela(db, escuela, [
      // Solo sirve la liga más reciente: las anteriores sin usar se anulan.
      { text: `update "recuperaciones" set usada_at = $3 where school_id = $1 and usuario_id = $2 and usada_at is null`, params: [escuela, String(c.id), ahora] },
      {
        text: `insert into "recuperaciones" (school_id, id, usuario_id, token, expira_at) values ($1, $2, $3, $4, $5)`,
        params: [escuela, nuevoId('rec'), String(c.id), huella(token), new Date(ahora.getTime() + DURACION_RECUPERACION_MS)],
      },
    ])
    // La liga va SOLO en el correo: nunca se devuelve a la pantalla (ni en modo demo).
    const liga = ligaRecuperacion(ligas, token)
    mensajes.push(
      mensajeConLiga({
        para: correo,
        asunto: `Crea una contraseña nueva para ${String(c.escuela)}`,
        saludo: `Hola, ${String(c.nombre)}:`,
        parrafos: [`Pediste crear una contraseña nueva para entrar a ${String(c.escuela)} en EDUGRID.`],
        boton: 'Crear contraseña nueva',
        liga,
        pie: `La liga vence en ${MINUTOS_RECUPERACION} minutos y solo se puede usar una vez. Si no fuiste tú, ignora este correo: tu contraseña no cambia.`,
      }),
    )
  }
  return mensajes.length ? ligas.correo.enviar(mensajes) : []
}

/** Con la liga de recuperación: pone la contraseña nueva, cierra las demás sesiones y entra. */
export async function restablecer(db: Ejecutor, cuerpo: { token?: unknown; contrasena?: unknown }, op: Opciones): Promise<SesionPublica> {
  const escuela = escuelaDelToken(cuerpo.token)
  const invalida = new ErrorCuenta(410, 'La liga para crear una contraseña nueva no es válida o ya venció. Pide otra.')
  if (!escuela) throw invalida
  const contrasena = validarContrasena(cuerpo.contrasena)
  await asegurarEsquema(db)
  const ahora = op.ahora()
  const [rec] = await enEscuela(db, escuela, [
    { text: `select id, usuario_id from "recuperaciones" where school_id = $1 and token = $2 and usada_at is null and expira_at > $3`, params: [escuela, huella(String(cuerpo.token)), ahora] },
  ])
  const f = rec?.[0]
  if (!f) throw invalida
  const usuarioId = String(f.usuario_id)
  const hash = await hashContrasena(contrasena)
  const ses = nuevoToken(escuela)
  try {
    await enEscuela(db, escuela, [
      // Mensaje 65: un solo uso aunque lleguen dos peticiones a la vez. Se «gasta» la liga primero y solo si
      // seguía sin usar y vigente; si otra petición ya la gastó, todo el lote se deshace (410).
      {
        text: `with u as (update "recuperaciones" set usada_at = $3 where school_id = $1 and id = $2 and usada_at is null and expira_at > $3 returning 1)
select edugrid_exigir(count(*), 'Liga de recuperación ya usada o vencida.') from u`,
        params: [escuela, String(f.id), ahora],
      },
      { text: `update "usuarios" set hash_contrasena = $3, estado = 'activo' where school_id = $1 and id = $2`, params: [escuela, usuarioId, hash] },
      { text: `update "sesiones" set cerrada_at = $3 where school_id = $1 and usuario_id = $2 and cerrada_at is null`, params: [escuela, usuarioId, ahora] },
      {
        text: `insert into "sesiones" (school_id, id, usuario_id, perfil_id, token, expira_at) values ($1, $3, $2, ${PRIMER_PERFIL}, $4, $5)`,
        params: [escuela, usuarioId, nuevoId('ses'), huella(ses), new Date(ahora.getTime() + DURACION_SESION_MS)],
      },
    ])
  } catch (e) {
    if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P0002') throw invalida
    throw e
  }
  return sesionObligatoria(db, ses, op)
}
