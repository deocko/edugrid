/**
 * Mensaje 67 — CFDI 4.0 de la suscripción a EDUGRID (EDUGRID emite, la escuela recibe).
 * Tipos y validación de los datos fiscales de la escuela: los usa la pantalla (Configuración →
 * Suscripción) y el servidor (que vuelve a validar todo; nunca confía en lo que mande el navegador).
 */

/** Régimen fiscal del receptor (catálogo c_RegimenFiscal del SAT) y a qué tipo de persona aplica. */
export const REGIMENES_RECEPTOR: Record<string, { nombre: string; fisica: boolean; moral: boolean }> = {
  '601': { nombre: 'General de Ley Personas Morales', fisica: false, moral: true },
  '603': { nombre: 'Personas Morales con Fines no Lucrativos', fisica: false, moral: true },
  '606': { nombre: 'Arrendamiento', fisica: true, moral: false },
  '612': { nombre: 'Personas Físicas con Actividades Empresariales y Profesionales', fisica: true, moral: false },
  '620': { nombre: 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos', fisica: false, moral: true },
  '621': { nombre: 'Incorporación Fiscal', fisica: true, moral: false },
  '622': { nombre: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', fisica: false, moral: true },
  '623': { nombre: 'Opcional para Grupos de Sociedades', fisica: false, moral: true },
  '624': { nombre: 'Coordinados', fisica: false, moral: true },
  '625': { nombre: 'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', fisica: true, moral: false },
  '626': { nombre: 'Régimen Simplificado de Confianza', fisica: true, moral: true },
}

/** Uso del CFDI que tiene sentido para una suscripción de software (c_UsoCFDI). */
export const USOS_CFDI_SUSCRIPCION: Record<string, string> = {
  G03: 'Gastos en general',
  S01: 'Sin efectos fiscales',
}

/** Motivos de cancelación del SAT (c_MotivoCancelacion). El 01 exige el UUID del comprobante que lo sustituye. */
export const MOTIVOS_CANCELACION_SAT: Record<string, string> = {
  '01': 'Comprobante emitido con errores con relación',
  '02': 'Comprobante emitido con errores sin relación',
  '03': 'No se llevó a cabo la operación',
  '04': 'Operación nominativa relacionada en una factura global',
}

export interface DatosFiscales {
  rfc: string
  /** Nombre o razón social tal como aparece en la Constancia de Situación Fiscal, sin régimen societario. */
  razonSocial: string
  codigoPostal: string
  regimen: string
  usoCfdi: string
}

export type CampoFiscal = keyof DatosFiscales

const RFC_MORAL = /^[A-ZÑ&]{3}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z\d]{2}[A\d]$/
const RFC_FISICA = /^[A-ZÑ&]{4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z\d]{2}[A\d]$/
/** RFC genéricos del SAT: la factura de la suscripción va a nombre de la escuela, nunca a público en general. */
const RFC_GENERICOS = new Set(['XAXX010101000', 'XEXX010101000'])
/** El SAT pide el nombre SIN el régimen societario (S.A. de C.V., S.C., A.C., …). */
const REGIMEN_SOCIETARIO = /\s(S A P I DE C V|S A B DE C V|S A DE C V|S DE R L DE C V|S DE R L|S EN C|S C|A C|S A|SAPI DE CV|SA DE CV|S DE RL DE CV|S DE RL|SC|AC|SA)$/

/** Normaliza como lo pide el SAT: mayúsculas, espacios simples. */
export const normalizarRfc = (v: unknown) => (typeof v === 'string' ? v : '').toUpperCase().replace(/[\s-]/g, '')
export const normalizarRazonSocial = (v: unknown) => (typeof v === 'string' ? v : '').toUpperCase().replace(/\s+/g, ' ').trim()

/**
 * Valida el formato de los datos fiscales. Devuelve los datos normalizados o un mensaje por campo.
 * No comprueba contra el SAT (eso lo hace el PAC al timbrar): solo formato y combinaciones válidas.
 */
export function validarDatosFiscales(x: unknown): { datos: DatosFiscales | null; errores: Partial<Record<CampoFiscal, string>> } {
  const o = typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {}
  const errores: Partial<Record<CampoFiscal, string>> = {}
  const rfc = normalizarRfc(o.rfc)
  const razonSocial = normalizarRazonSocial(o.razonSocial)
  const codigoPostal = typeof o.codigoPostal === 'string' ? o.codigoPostal.trim() : ''
  const regimen = typeof o.regimen === 'string' ? o.regimen.trim() : ''
  const usoCfdi = typeof o.usoCfdi === 'string' ? o.usoCfdi.trim().toUpperCase() : ''
  const moral = RFC_MORAL.test(rfc)
  const fisica = RFC_FISICA.test(rfc)
  if (!rfc) errores.rfc = 'Escribe el RFC de la escuela.'
  else if (RFC_GENERICOS.has(rfc)) errores.rfc = 'La factura va a nombre de la escuela: usa su RFC, no el genérico de público en general.'
  else if (!moral && !fisica) errores.rfc = 'El RFC no tiene un formato válido (12 caracteres para persona moral, 13 para persona física).'
  if (!razonSocial) errores.razonSocial = 'Escribe el nombre o razón social como aparece en la Constancia de Situación Fiscal.'
  else if (razonSocial.length > 254) errores.razonSocial = 'La razón social es demasiado larga (máximo 254 caracteres).'
  else if (!/^[A-ZÑÁÉÍÓÚÜ0-9 &.,'\-/]+$/.test(razonSocial)) errores.razonSocial = 'La razón social tiene caracteres que el SAT no acepta.'
  else if (REGIMEN_SOCIETARIO.test(razonSocial.replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim()))
    errores.razonSocial = 'Escribe la razón social sin el régimen societario (sin «S.A. de C.V.», «S.C.», «A.C.»), como la pide el CFDI 4.0.'
  if (!/^\d{5}$/.test(codigoPostal) || codigoPostal === '00000') errores.codigoPostal = 'El código postal del domicilio fiscal tiene 5 dígitos.'
  const r = REGIMENES_RECEPTOR[regimen]
  if (!r) errores.regimen = 'Elige el régimen fiscal de la Constancia de Situación Fiscal.'
  else if (!errores.rfc && ((moral && !r.moral) || (fisica && !r.fisica)))
    errores.regimen = moral ? 'Ese régimen es de persona física y el RFC es de persona moral.' : 'Ese régimen es de persona moral y el RFC es de persona física.'
  if (!USOS_CFDI_SUSCRIPCION[usoCfdi]) errores.usoCfdi = 'Elige el uso del CFDI (normalmente «G03 Gastos en general»).'
  return Object.keys(errores).length ? { datos: null, errores } : { datos: { rfc, razonSocial, codigoPostal, regimen, usoCfdi }, errores }
}

/**
 * Estado de un comprobante. SOLO «timbrado» es un CFDI válido (tiene UUID del PAC). Los demás nunca se
 * presentan como factura: sin datos fiscales, facturación sin configurar, pago de prueba en producción,
 * error del PAC (se reintenta desde el panel), timbrando (en curso) o cancelado / cancelación en proceso.
 */
export type EstadoCfdi = 'timbrado' | 'sin-datos' | 'no-configurado' | 'no-aplica' | 'error' | 'timbrando' | 'cancelado' | 'cancelacion-en-proceso'

export interface CfdiPublico {
  id: string
  pagoId: string
  licenciaFolio: string
  estado: EstadoCfdi
  /** true solo si está timbrado (o en cancelación, que sigue vigente mientras el SAT no la acepta). */
  valido: boolean
  modo: 'sandbox' | 'produccion' | null
  uuid: string | null
  serie: string | null
  folio: string | null
  total: number
  timbradoAt: string | null
  intentos: number
  /** Último error, ya limpio (sin RFC, correos ni llaves). */
  error: { tipo: string; texto: string } | null
  cancelacion: { motivo: string; estado: string; at: string; uuidSustitucion?: string } | null
  /** Hay XML/PDF para descargar (solo comprobantes timbrados). */
  descargable: boolean
  /** Solo en el panel de la plataforma. */
  escuela?: { id: string; nombre: string }
}

export interface EstadoFacturacionPublico {
  proveedor: 'Facturama'
  configurada: boolean
  modo: 'sandbox' | 'produccion'
  /** Se puede timbrar ahora (configurada y, en producción, con autorización expresa del dueño). */
  lista: boolean
  /** Qué variable falta o por qué no se timbra (nombres de variables, nunca valores). */
  aviso: string | null
}

/** GET /api/cuenta/facturacion (Configuración → Suscripción). */
export interface PanelFacturacion {
  estado: EstadoFacturacionPublico
  datos: DatosFiscales | null
  comprobantes: CfdiPublico[]
}

export const ETIQUETA_ESTADO_CFDI: Record<EstadoCfdi, string> = {
  timbrado: 'Timbrado',
  'sin-datos': 'Faltan datos fiscales',
  'no-configurado': 'Facturación sin configurar',
  'no-aplica': 'Pago de prueba (no se factura)',
  error: 'Error del PAC',
  timbrando: 'Timbrando…',
  cancelado: 'Cancelado',
  'cancelacion-en-proceso': 'Cancelación en proceso',
}

/** XML o PDF de un comprobante timbrado, en base64 (lo descarga la escuela o el panel). */
export interface ArchivoCfdi {
  nombre: string
  tipo: string
  base64: string
}

/** Convierte el archivo del servidor en Blob para guardarlo. */
export function blobDeArchivo(a: ArchivoCfdi): Blob {
  const bin = atob(a.base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: a.tipo })
}

export const TONO_ESTADO_CFDI: Record<EstadoCfdi, 'exito' | 'aviso' | 'peligro' | 'info' | 'neutro'> = {
  timbrado: 'exito',
  'sin-datos': 'aviso',
  'no-configurado': 'neutro',
  'no-aplica': 'neutro',
  error: 'peligro',
  timbrando: 'info',
  cancelado: 'neutro',
  'cancelacion-en-proceso': 'aviso',
}
