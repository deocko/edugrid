/**
 * Mensaje 67 — ciclo completo contra el SANDBOX de Facturama, para que el dueño lo corra
 * con sus propias credenciales de prueba (nunca se escriben en el repo):
 *
 *   EDUGRID_FACTURAMA_USUARIO=… EDUGRID_FACTURAMA_CONTRASENA=… EDUGRID_CFDI_LUGAR_EXPEDICION=… \
 *     npm run facturama:sandbox
 *
 * Timbra un CFDI 4.0 de prueba con el mismo cuerpo que arma EDUGRID (receptor de pruebas del SAT),
 * descarga el XML y el PDF a node_modules/.tmp/facturama-sandbox/, revisa el timbre y lo cancela
 * con motivo 02. Se niega a correr si EDUGRID_FACTURAMA_MODO=produccion.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ErrorPac, Facturama, cuerpoCfdi, estadoFacturacion, xmlTimbrado } from '../api/_lib/facturacion'
import { desglosarIva } from '../src/lib/planes'
import type { PagoSuscripcion } from '../src/lib/suscripcion'
import type { DatosFiscales } from '../src/lib/facturacion'

const v = process.env as Record<string, string | undefined>
if ((v.EDUGRID_FACTURAMA_MODO ?? '').trim().toLowerCase() === 'produccion') {
  console.error('Este script solo corre en sandbox. Quita EDUGRID_FACTURAMA_MODO=produccion.')
  process.exit(2)
}
const estado = estadoFacturacion({ ...v, EDUGRID_FACTURAMA_MODO: 'sandbox' })
if (!estado.config) {
  console.error(`Facturación no configurada: ${estado.aviso}`)
  process.exit(2)
}
const cfg = estado.config

// Receptor de pruebas publicado por el SAT para el sandbox (no es un cliente real).
const receptor: DatosFiscales = {
  rfc: 'URE180429TM6',
  razonSocial: 'UNIVERSIDAD ROBOTICA ESPAÑOLA',
  codigoPostal: '86991',
  regimen: '601',
  usoCfdi: 'G03',
}
const total = 1990
const { subtotal, iva } = desglosarIva(total)
const ahora = new Date()
const fin = new Date(ahora)
fin.setMonth(fin.getMonth() + 1)
const pago = {
  id: 'sandbox',
  licenciaFolio: 'EDU-SANDBOX-0001',
  plan: 'mensual',
  alumnos: 100,
  inicioAt: ahora.toISOString(),
  finAt: fin.toISOString(),
  subtotal,
  iva,
  total,
  producto: 'base',
  concepto: 'periodo',
  modo: 'pruebas',
} as unknown as PagoSuscripcion

const pac = new Facturama(cfg, fetch, 30_000)
const carpeta = join('node_modules', '.tmp', 'facturama-sandbox')
mkdirSync(carpeta, { recursive: true })

try {
  console.log(`1/4 Timbrando en sandbox (total $${total.toFixed(2)}, IVA $${iva.toFixed(2)})…`)
  const t = await pac.timbrar(cuerpoCfdi(pago, receptor, cfg))
  console.log(`    UUID ${t.uuid} · serie ${t.serie ?? '—'} · folio ${t.folio ?? '—'}`)

  console.log('2/4 Descargando XML y PDF…')
  const xml = await pac.descargar(t.id, 'xml')
  const pdf = await pac.descargar(t.id, 'pdf')
  writeFileSync(join(carpeta, `${t.uuid}.xml`), Buffer.from(xml, 'base64'))
  writeFileSync(join(carpeta, `${t.uuid}.pdf`), Buffer.from(pdf, 'base64'))
  console.log(`    Guardados en ${carpeta}/`)

  console.log('3/4 Revisando el timbre del XML…')
  if (!xmlTimbrado(xml, t.uuid)) throw new Error('El XML no trae el TimbreFiscalDigital con ese UUID.')
  console.log('    TimbreFiscalDigital presente con el UUID correcto.')

  console.log('4/4 Cancelando con motivo 02…')
  const c = await pac.cancelar(t.id, '02')
  console.log(`    Resultado: ${c.estado}. ${c.mensaje}`)
  if (c.estado === 'rechazado') process.exit(1)
  console.log('Ciclo de sandbox completo: timbrado, descargado y cancelado.')
} catch (e) {
  if (e instanceof ErrorPac) console.error(`Facturama respondió ${e.tipo}/${e.codigo}: ${e.message}`)
  else console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
