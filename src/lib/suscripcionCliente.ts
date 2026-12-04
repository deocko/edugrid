// Descargas de la suscripción (Mensaje 40): PDF de la licencia y de los acuerdos, y exportar todos los datos.
import { cuentaApi } from '../data/cuenta'
import { apiUrl } from '../data/apiAdapter'
import type { DocumentoAceptacion } from './legal'

function bajar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export async function descargarPdf(token: string, tipo: 'licencia' | DocumentoAceptacion, folio?: string): Promise<void> {
  const r = await cuentaApi.suscripcionPdf(token, tipo, folio)
  const bytes = Uint8Array.from(atob(r.datos), (c) => c.charCodeAt(0))
  bajar(new Blob([bytes], { type: 'application/pdf' }), r.nombre)
}

/** Toda la información de la escuela (lo mismo que /api/datos). Funciona también con la suscripción suspendida. */
export async function exportarTodo(token: string, escuela: string): Promise<void> {
  const res = await fetch(`${apiUrl().replace(/\/+$/, '')}/datos`, { headers: { authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `El servidor respondió con error ${res.status}.`)
  const texto = await res.text()
  const fecha = new Date().toISOString().slice(0, 10)
  bajar(new Blob([texto], { type: 'application/json' }), `edugrid-${escuela}-${fecha}.json`)
}

/** Orden de pago pendiente mientras la persona está en la página de Conekta. */
export const CLAVE_CONTRATACION = 'edugrid.contratacion'
