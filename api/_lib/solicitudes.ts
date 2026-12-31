// Solicitudes de prueba gratuita de 30 días desde el sitio público (Mensaje 61, migración 27).
//
//   POST /api/cuenta/solicitud-prueba        Público (reCAPTCHA y tope por IP): guarda la solicitud con estado «nueva».
//   GET  /api/cuenta/plataforma-solicitudes  Solo el panel de la plataforma, con segundo factor: las solicitudes recibidas.
//
// En esta fase no se manda ningún correo. La tabla no es de ninguna escuela: RLS deja insertar a cualquiera (solo con
// estado «nueva») y leer únicamente con «edugrid.plataforma», que la API fija para el panel de la plataforma.

import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { ErrorCuenta } from './cuentas.js'
import { anotarBitacora, exigirPanel, type ContextoPlataforma } from './plataforma.js'
import { asegurarEsquema, enContexto } from './servicio.js'
import { validarSolicitud, type DatosSolicitud, type EstadoSolicitud, type SolicitudGuardada } from '../../src/lib/solicitudPrueba.js'

const PLATAFORMA = { 'edugrid.plataforma': 'si' }
const MAXIMO = 500
/** Máximo de solicitudes por correo en 24 horas (evita llenar la bandeja con envíos repetidos). */
export const MAXIMO_POR_CORREO = 3

export function leerSolicitud(cuerpo: Record<string, unknown>): DatosSolicitud {
  const v = validarSolicitud(cuerpo)
  if (!v.ok) throw new ErrorCuenta(400, 'Revisa los datos de la solicitud.', { campo: v.campo })
  return v.datos
}

export async function guardarSolicitud(db: Ejecutor, datos: DatosSolicitud, ahora: Date): Promise<void> {
  await asegurarEsquema(db)
  const desde = new Date(ahora.getTime() - 86_400_000).toISOString()
  // Contar sí necesita leer: se hace con el permiso de la plataforma, dentro del servidor, y solo devuelve un número.
  const [cuenta] = await enContexto(db, PLATAFORMA, [
    { text: `select count(*)::int as n from "solicitudes_prueba" where data->>'correo' = $1 and creada >= $2::timestamptz`, params: [datos.correo, desde] },
  ])
  if (Number(cuenta?.[0]?.n ?? 0) >= MAXIMO_POR_CORREO) throw new ErrorCuenta(429, 'Ya recibimos tu solicitud.', { campo: 'correo', repetida: true })
  // Sin «returning»: quien inserta no puede leer la tabla.
  await enContexto(db, {}, [
    { text: `insert into "solicitudes_prueba" (id, data, estado, creada) values ($1, $2::jsonb, 'nueva', $3::timestamptz)`, params: [`sol-${randomBytes(9).toString('hex')}`, JSON.stringify(datos), ahora.toISOString()] },
  ])
}

/** Solicitudes de la más nueva a la más vieja (las últimas 500). Pide el pase del segundo factor y queda en la bitácora. */
export async function listarSolicitudes(ctx: ContextoPlataforma): Promise<{ solicitudes: SolicitudGuardada[]; nuevas: number }> {
  const admin = await exigirPanel(ctx)
  const [filas, cuenta] = await enContexto(ctx.db, PLATAFORMA, [
    { text: `select id, data, estado, creada from "solicitudes_prueba" order by creada desc limit ${MAXIMO}` },
    { text: `select count(*)::int as n from "solicitudes_prueba" where estado = 'nueva'` },
  ])
  await anotarBitacora(ctx.db, admin, 'solicitudes', ctx.ahora, { detalle: 'Consultó las solicitudes de prueba del cotizador' })
  return {
    nuevas: Number(cuenta?.[0]?.n ?? 0),
    solicitudes: (filas ?? []).map((f) => {
      const data = (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as DatosSolicitud
      return { ...data, id: String(f.id), estado: String(f.estado) as EstadoSolicitud, creada: new Date(f.creada as string | Date).toISOString() }
    }),
  }
}
