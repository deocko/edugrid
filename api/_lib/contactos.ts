/**
 * Mensaje 113 — datos que las personas dejan en el chat de ayuda para que EDUGRID las contacte. Son de la plataforma, no
 * de una escuela: cualquiera puede dejar los suyos, pero solo el panel de la plataforma (con segundo factor) los lee,
 * los marca como atendidos o los borra. Ni la IP ni el navegador se guardan, y la bitácora no lleva los datos.
 */
import { randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { asegurarEsquema, enContexto } from './servicio.js'
import { ErrorCuenta } from './cuentas.js'
import { anotarBitacora, exigirPanel, type ContextoPlataforma } from './plataforma.js'
import { ERROR_CONTACTO, revisarContacto, type ContactoAyuda, type DatosContacto } from '../../src/lib/contactoAyuda.js'

const PLATAFORMA = { 'edugrid.plataforma': 'si' }
const MAXIMO = 300
const iso = (v: unknown) => (v ? new Date(v as string | Date).toISOString() : null)

export function leerContacto(cuerpo: Record<string, unknown>): DatosContacto {
  const { datos, falta } = revisarContacto(cuerpo)
  if (falta) throw new ErrorCuenta(400, ERROR_CONTACTO[falta])
  return datos
}

export async function guardarContacto(db: Ejecutor, d: DatosContacto, ahora: Date): Promise<void> {
  await asegurarEsquema(db)
  await enContexto(db, { 'edugrid.contactos': 'si' }, [
    {
      text: `insert into "contactos_ayuda" (id, creado, nombre, escuela, correo, telefono, mensaje) values ($1, $2, $3, $4, $5, $6, $7)`,
      params: [`con-${randomBytes(9).toString('hex')}`, ahora.toISOString(), d.nombre, d.escuela, d.correo, d.telefono, d.mensaje],
    },
  ])
}

export async function listarContactos(ctx: ContextoPlataforma): Promise<{ contactos: ContactoAyuda[]; pendientes: number }> {
  const admin = await exigirPanel(ctx)
  const [filas, cuenta] = await enContexto(ctx.db, PLATAFORMA, [
    { text: `select * from "contactos_ayuda" order by (atendido is not null), creado desc limit ${MAXIMO}` },
    { text: `select count(*)::int as n from "contactos_ayuda" where atendido is null` },
  ])
  await anotarBitacora(ctx.db, admin, 'contactos', ctx.ahora, { detalle: 'Consultó los contactos del chat de ayuda' })
  return {
    pendientes: Number(cuenta?.[0]?.n ?? 0),
    contactos: (filas ?? []).map((f) => ({
      id: String(f.id),
      creado: iso(f.creado)!,
      atendido: iso(f.atendido),
      nombre: String(f.nombre),
      escuela: String(f.escuela),
      correo: String(f.correo),
      telefono: String(f.telefono),
      mensaje: String(f.mensaje),
    })),
  }
}

export async function cambiarContacto(ctx: ContextoPlataforma, c: Record<string, unknown>): Promise<{ ok: true }> {
  const admin = await exigirPanel(ctx)
  const id = typeof c.id === 'string' ? c.id : ''
  const accion = c.accion
  if (!/^con-[0-9a-f]{18}$/.test(id) || (accion !== 'atendido' && accion !== 'pendiente' && accion !== 'borrar')) throw new ErrorCuenta(400, 'Elige un contacto y qué hacer con él.')
  const [filas] = await enContexto(ctx.db, PLATAFORMA, [
    accion === 'borrar'
      ? { text: `delete from "contactos_ayuda" where id = $1 returning id`, params: [id] }
      : { text: `update "contactos_ayuda" set atendido = $2::timestamptz where id = $1 returning id`, params: [id, accion === 'atendido' ? ctx.ahora.toISOString() : null] },
  ])
  if (!filas?.length) throw new ErrorCuenta(404, 'Ese contacto ya no existe.')
  await anotarBitacora(ctx.db, admin, `contacto-${accion}`, ctx.ahora, { detalle: `Contacto ${id}` })
  return { ok: true }
}
