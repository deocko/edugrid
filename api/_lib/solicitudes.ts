// Solicitudes de prueba gratuita de 30 días desde el sitio público (Mensaje 61, migración 21).
//
//   POST /api/cuenta/solicitud-prueba        Público (con reCAPTCHA): guarda la solicitud con estado «nueva».
//   GET  /api/cuenta/plataforma-solicitudes  Solo la administración de la plataforma: las solicitudes recibidas.
//
// En esta fase no se manda ningún correo. La tabla no es de ninguna escuela: RLS deja insertar a cualquiera (solo con
// estado «nueva») y leer únicamente con «edugrid.plataforma», que la API fija para la administración de la plataforma.

import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { ErrorCuenta } from './cuentas.js'
import { enContexto } from './servicio.js'
import { validarSolicitud, type EstadoSolicitud, type SolicitudGuardada } from '../../src/lib/solicitudPrueba.js'

const PLATAFORMA = { 'edugrid.plataforma': 'si' }
/** Máximo de solicitudes por correo en 24 horas (evita llenar la bandeja con envíos repetidos). */
export const MAXIMO_POR_CORREO = 3

export async function guardarSolicitud(db: Ejecutor, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ ok: true; id: string; estado: 'nueva' }> {
  // Campo trampa: el formulario lo deja vacío y oculto; un robot que lo llena recibe «ok» sin que se guarde nada.
  if (typeof cuerpo.sitio === 'string' && cuerpo.sitio.trim() !== '') return { ok: true, id: 'descartada', estado: 'nueva' }
  const v = validarSolicitud(cuerpo)
  if (!v.ok) throw new ErrorCuenta(400, 'Revisa los datos de la solicitud.', { campo: v.campo })
  const desde = new Date(ahora.getTime() - 86_400_000).toISOString()
  // Contar sí necesita leer: se hace con el permiso de la plataforma, dentro del servidor, y solo devuelve un número.
  const [cuenta] = await enContexto(db, PLATAFORMA, [
    { text: `select count(*)::int as n from "solicitudes_prueba" where data->>'correo' = $1 and creada >= $2::timestamptz`, params: [v.datos.correo, desde] },
  ])
  if (Number(cuenta?.[0]?.n ?? 0) >= MAXIMO_POR_CORREO) throw new ErrorCuenta(429, 'Ya recibimos tu solicitud. Te contactaremos pronto.', { campo: 'correo', repetida: true })
  const id = `sol-${ahora.getTime().toString(36)}-${randomBytes(4).toString('hex')}`
  // Sin «returning»: quien inserta no puede leer la tabla.
  await enContexto(db, {}, [
    { text: `insert into "solicitudes_prueba" (id, data, estado, creada) values ($1, $2::jsonb, 'nueva', $3::timestamptz)`, params: [id, JSON.stringify(v.datos), ahora.toISOString()] },
  ])
  return { ok: true, id, estado: 'nueva' }
}

/** Solicitudes de la más nueva a la más vieja (las últimas 500). Solo para la administración de la plataforma. */
export async function listarSolicitudes(db: Ejecutor): Promise<{ solicitudes: SolicitudGuardada[]; nuevas: number }> {
  const [filas] = await enContexto(db, PLATAFORMA, [{ text: `select id, data, estado, creada from "solicitudes_prueba" order by creada desc limit 500` }])
  const solicitudes = (filas ?? []).map((f) => {
    const data = (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as Omit<SolicitudGuardada, 'id' | 'estado' | 'creada'>
    const creada = f.creada instanceof Date ? f.creada.toISOString() : new Date(String(f.creada)).toISOString()
    return { ...data, id: String(f.id), estado: String(f.estado) as EstadoSolicitud, creada }
  })
  return { solicitudes, nuevas: solicitudes.filter((s) => s.estado === 'nueva').length }
}
