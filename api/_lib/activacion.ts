/**
 * Mensaje 74 — panel de activación de la operación.
 *
 * Calcula, con lo que el servidor ve en este momento (variables presentes o no, monitoreo de respaldos,
 * separación de la base), el estado de las cinco piezas que dependen de pasos manuales y el paso exacto
 * que falta en cada una. Es una función pura: las pruebas le pasan estados simulados.
 *
 * Reglas de seguridad (las comprueba scripts/prueba-mensaje-74.ts):
 * - Nunca lee ni devuelve el VALOR de una variable: solo si existe, si su forma sirve (diagnóstico de push,
 *   remitente de correo) y nombres de variables.
 * - Nunca muestra la cadena de conexión, el host de la base, el bucket, el endpoint de R2 ni correos.
 * - La bitácora solo recibe cambios de estado (no una entrada por cada consulta), con el mismo texto sin secretos.
 */
import type { Ejecutor } from './db.js'
import { enContexto } from './servicio.js'
import { baseParaSalud, entornoDe } from './base.js'
import { estadoCorreo } from './correo.js'
import { diagnosticoPush } from './push.js'
import { fechaMx, hace, HORAS_SIN_COPIA_EXTERNA, horasDesde, resumenRespaldos, type FilaMonitoreo, type ProgramacionRespaldos } from './monitoreo.js'
import type { CopiaExterna } from './copiaExterna.js'
import { limpiar } from './registro.js'
import {
  GUIA_ACTIVACION,
  NOMBRE_ESTADO_ACTIVACION,
  ORDEN_ACTIVACION,
  REPO_GUIAS,
  type ActivacionSalud,
  type DatoActivacion,
  type EstadoActivacion,
  type IdActivacion,
  type PiezaActivacion,
  type ResumenActivacion,
} from '../../src/lib/activacion.js'

type Variables = Record<string, string | undefined>

export interface EntradaActivacion {
  variables: Variables
  copia: CopiaExterna
  filas: FilaMonitoreo[]
  atrasados: { escuela: string; proximo: string }[]
  /** Mensaje 76: escuelas con el respaldo automático encendido y el próximo horario. */
  programacion: ProgramacionRespaldos
  ahora: Date
  /** Un enviador de push inyectado (pruebas) cuenta como push activo. */
  pushInyectado?: boolean
}

const VARIABLES_S3 = ['EDUGRID_S3_ENDPOINT', 'EDUGRID_S3_BUCKET', 'EDUGRID_S3_ACCESS_KEY_ID', 'EDUGRID_S3_SECRET_ACCESS_KEY', 'EDUGRID_S3_CLAVE_CIFRADO'] as const
const hay = (v: Variables, k: string) => Boolean((v[k] ?? '').trim())


function pieza(id: IdActivacion, nombre: string, estado: EstadoActivacion, resumen: string, falta: string | null, datos: DatoActivacion[]): PiezaActivacion {
  return { id, nombre, estado, resumen, falta: estado === 'listo' ? null : falta, guia: GUIA_ACTIVACION[id], guiaUrl: `${REPO_GUIAS}${GUIA_ACTIVACION[id]}`, datos }
}

// ───────────────────────── Correo (Resend) ─────────────────────────

function correo(v: Variables): PiezaActivacion {
  const c = estadoCorreo(v)
  const datos: DatoActivacion[] = [
    { etiqueta: 'RESEND_API_KEY', valor: c.llave === 'presente' ? 'presente' : 'falta' },
    { etiqueta: 'Remitente', valor: c.remitente === 'configurado' ? 'EDUGRID_CORREO_REMITENTE configurado' : c.remitente === 'por-omision' ? 'el de por omisión (no-responder)' : 'EDUGRID_CORREO_REMITENTE no es una dirección válida' },
    ...(c.dominioRemitente ? [{ etiqueta: 'Dominio que envía', valor: c.dominioRemitente }] : []),
  ]
  if (c.llave === 'ausente')
    return pieza('correo', 'Correo (Resend)', 'pendiente', 'El correo está en modo demo: no sale ningún correo (recuperación, invitaciones, recibos).', 'Resend › API Keys › Create API Key con «Sending access» → Vercel › edugrid › Settings › Environment Variables › Add New: RESEND_API_KEY (Production, Sensitive) → Vercel › Deployments › último de Production › ⋯ › Redeploy.', datos)
  if (c.remitente === 'invalido')
    return pieza('correo', 'Correo (Resend)', 'revisar', 'EDUGRID_CORREO_REMITENTE no es una dirección válida: el servidor no llama a Resend.', 'Vercel › Settings › Environment Variables: edita EDUGRID_CORREO_REMITENTE a «EDUGRID <no-responder@edugrid.mx>» (o bórrala para usar ese mismo valor por omisión) → Vercel › Deployments › Redeploy.', datos)
  return pieza('correo', 'Correo (Resend)', 'listo', `Listo para enviar desde ${c.dominioRemitente}. El dominio quedó verificado en Resend el 15 de diciembre de 2026; si un correo no llega, revisa Resend › Domains › ${c.dominioRemitente} › Verified.`, null, datos)
}

// ───────────────────────── Copia externa (R2) ─────────────────────────

function copiaExterna(e: EntradaActivacion): PiezaActivacion {
  const v = e.variables
  const presentes = VARIABLES_S3.filter((k) => hay(v, k))
  const faltan = VARIABLES_S3.filter((k) => !hay(v, k))
  const datos: DatoActivacion[] = [
    { etiqueta: 'Variables EDUGRID_S3_*', valor: `${presentes.length} de ${VARIABLES_S3.length}` },
    ...(faltan.length && presentes.length ? [{ etiqueta: 'Faltan', valor: faltan.join(', ') }] : []),
  ]
  const nombre = 'Copia de respaldos fuera de Neon (Cloudflare R2)'
  if (!e.copia.configurada) {
    if (!presentes.length)
      return pieza(
        'copia-externa',
        nombre,
        'pendiente',
        'Sin configurar: los respaldos solo viven dentro de Neon.',
        'Cloudflare › R2 Object Storage › Activate R2 (o Purchase R2): confirma el método de pago; la alerta de facturación de 1 dólar solo avisa, no cobra → R2 › Create bucket «edugrid-respaldos», ubicación automática, sin acceso público → R2 › Overview › API Tokens › Manage › Create Account API token con «Object Read & Write» solo para ese bucket; guarda Access Key ID y Secret Access Key → En tu computadora: «openssl rand -base64 48» (clave de cifrado) → Vercel › Settings › Environment Variables (Production, Sensitive): EDUGRID_S3_ENDPOINT, EDUGRID_S3_BUCKET, EDUGRID_S3_REGION=auto, EDUGRID_S3_ACCESS_KEY_ID, EDUGRID_S3_SECRET_ACCESS_KEY y EDUGRID_S3_CLAVE_CIFRADO → Vercel › Deployments › Redeploy.',
        datos,
      )
    return pieza('copia-externa', nombre, 'revisar', `A medias: ${e.copia.motivo ?? 'faltan variables'}`, `Vercel › Settings › Environment Variables (Production): ${faltan.length ? `agrega ${faltan.join(', ')}` : 'corrige la variable indicada'} → Vercel › Deployments › Redeploy.`, datos)
  }
  const okAt = e.filas.flatMap((f) => (f.respaldo?.externaOkAt ? [f.respaldo.externaOkAt] : [])).sort()
  const ultima = okAt.at(-1)
  const masVieja = okAt[0]
  const fallos = e.filas.filter((f) => f.respaldo?.externa?.estado === 'fallo').length
  datos.push({ etiqueta: 'Protección', valor: e.copia.cifrada ? 'cifrada (AES-256-GCM) en bucket privado' : 'bucket privado, sin cifrado propio' })
  if (ultima) datos.push({ etiqueta: 'Última copia buena', valor: `${fechaMx(ultima)}, ${hace(horasDesde(ultima, e.ahora))}` })
  if (fallos) datos.push({ etiqueta: 'Escuelas con la última copia fallida', valor: String(fallos) })
  if (!ultima)
    return pieza('copia-externa', nombre, 'en-espera', 'Configurada; todavía no hay ninguna copia comprobada en R2.', 'Espera el respaldo automático (08:00 UTC, 02:00 hora del centro) o lánzalo: GitHub › Actions › «Salud de producción» › Run workflow (necesita EDUGRID_CRON_SECRET) → Vuelve aquí y toca «Revisar de nuevo». Este panel cuenta la copia del respaldo automático; «Respaldar ahora» de una escuela también sube copia, pero solo se ve en el historial de esa escuela.', datos)
  const horasVieja = horasDesde(masVieja, e.ahora) ?? 0
  if (fallos || horasVieja > HORAS_SIN_COPIA_EXTERNA)
    return pieza('copia-externa', nombre, 'revisar', fallos ? 'La última copia de alguna escuela falló.' : `Alguna escuela lleva ${horasVieja} horas sin copia buena.`, 'Panel › Bitácora (entradas copia-externa-*) y /api/salud con el token de monitoreo: qué escuela y por qué → Si R2 rechaza las llaves: Cloudflare › R2 › API Tokens › crea un token nuevo y actualiza EDUGRID_S3_ACCESS_KEY_ID y EDUGRID_S3_SECRET_ACCESS_KEY en Vercel → Vercel › Deployments › Redeploy.', datos)
  if (!e.copia.cifrada)
    return pieza('copia-externa', nombre, 'revisar', 'Funciona, pero las copias no van cifradas.', 'En tu computadora: «openssl rand -base64 48» y guárdala en tu gestor de contraseñas → Vercel › Settings › Environment Variables › Add New: EDUGRID_S3_CLAVE_CIFRADO (Production, Sensitive) → Vercel › Deployments › Redeploy.', datos)
  return pieza('copia-externa', nombre, 'listo', `Cada respaldo se copia cifrado a R2 y se comprueba; la última copia buena fue ${hace(horasDesde(ultima, e.ahora))}.`, null, datos)
}

// ───────────────────────── Push (VAPID) ─────────────────────────

function push(e: EntradaActivacion): PiezaActivacion {
  const nombre = 'Notificaciones push (VAPID)'
  if (e.pushInyectado) return pieza('push', nombre, 'listo', 'El push está activo.', null, [{ etiqueta: 'Servicio', valor: 'simulado' }])
  const d = diagnosticoPush(e.variables)
  const datos: DatoActivacion[] = [
    ...(d.faltan.length ? [{ etiqueta: 'Faltan', valor: d.faltan.join(', ') }] : []),
    ...d.invalidas.map((i) => ({ etiqueta: i.variable, valor: i.motivo })),
  ]
  if (d.estado === 'activo') return pieza('push', nombre, 'listo', 'El push está activo: las notificaciones salen al celular de quien las active.', null, [{ etiqueta: 'Llaves VAPID', valor: 'completas y pareja válida' }])
  if (d.estado === 'apagado')
    return pieza(
      'push',
      nombre,
      'pendiente',
      'Apagado: las notificaciones llegan a la campana de la app, pero no al celular.',
      'En tu computadora: «npx web-push generate-vapid-keys» y guarda las dos llaves en tu gestor de contraseñas → Vercel › Settings › Environment Variables, en Production y Preview: VITE_VAPID_PUBLIC_KEY (Public Key), VAPID_PRIVATE_KEY (Private Key, Sensitive) y VAPID_SUBJECT=mailto:contacto@edugrid.mx → Vercel › Deployments › Redeploy (obligatorio: la llave pública entra a la app al compilar).',
      datos,
    )
  return pieza('push', nombre, 'revisar', d.estado === 'incompleto' ? `A medias: faltan ${d.faltan.join(', ')}.` : `Alguna llave no sirve: ${d.invalidas.map((i) => i.variable).join(', ')}.`, d.pasos.length ? d.pasos.join(' → ') : 'Vercel › Settings › Environment Variables: revisa las tres variables VAPID → Vercel › Deployments › Redeploy.', datos)
}

// ───────────────────────── Respaldos automáticos (cron) ─────────────────────────

function respaldos(e: EntradaActivacion, entorno: string): PiezaActivacion {
  const v = e.variables
  const nombre = 'Respaldos automáticos'
  // Mensaje 76: el estado sale de la programación de cada escuela (diaria o semanal), no de las horas desde el
  // último respaldo: con respaldo semanal, 5 días sin respaldo es lo normal y no debe marcarse «revisar».
  const r = resumenRespaldos(e.filas, e.atrasados, e.programacion, e.ahora)
  const datos: DatoActivacion[] = [
    { etiqueta: 'CRON_SECRET', valor: hay(v, 'CRON_SECRET') ? 'presente' : 'falta' },
    { etiqueta: 'Escuelas con respaldo automático encendido', valor: String(r.programadas) },
    { etiqueta: 'Último respaldo automático', valor: r.ultimo ? `${fechaMx(r.ultimo)}, ${hace(r.horasDesdeUltimo)}` : 'ninguno registrado' },
    r.proximo && Date.parse(r.proximo) < e.ahora.getTime()
      ? { etiqueta: 'Respaldo pendiente desde', valor: fechaMx(r.proximo) }
      : { etiqueta: 'Próximo respaldo programado', valor: r.proximo ? fechaMx(r.proximo) : 'ninguno' },
    { etiqueta: 'Escuelas atrasadas', valor: String(r.vencidos) },
    ...(r.fallidos ? [{ etiqueta: 'Escuelas con el último respaldo fallido', valor: String(r.fallidos) }] : []),
  ]
  if (entorno === 'production' && !hay(v, 'CRON_SECRET'))
    return pieza(
      'respaldos',
      nombre,
      'pendiente',
      'Sin CRON_SECRET, Vercel no puede autorizar el respaldo automático en producción: no corre.',
      'En tu computadora: «openssl rand -hex 32» y guárdalo en tu gestor de contraseñas → Vercel › Settings › Environment Variables › Add New: CRON_SECRET (solo Production, Sensitive) → Vercel › Deployments › Redeploy → GitHub › Settings › Secrets and variables › Actions › New repository secret: EDUGRID_CRON_SECRET con el MISMO valor (así «Salud de producción» también lo dispara).',
      datos,
    )
  switch (r.estado) {
    case 'fallo':
      return pieza('respaldos', nombre, 'revisar', r.texto, '/api/salud con el token de monitoreo (EDUGRID_TOKEN_SALUD) › monitoreo › porEscuela: qué escuela y el motivo → Vercel › Deployments › Logs: filtra «edugrid-respaldo» → Para reintentar: GitHub › Actions › «Salud de producción» › Run workflow.', datos)
    case 'vencido':
      return pieza('respaldos', nombre, 'revisar', r.texto, 'Vercel › Deployments › Logs: filtra «respaldo-automatico» (401 = CRON_SECRET distinto; sin entradas a las 08:00 UTC = el cron no corrió: Vercel › Settings › Cron Jobs) → Para lanzarlo ya: GitHub › Actions › «Salud de producción» › Run workflow (con EDUGRID_CRON_SECRET).', datos)
    case 'sin-programar':
      return pieza('respaldos', nombre, 'en-espera', `El cron está listo, pero ${r.texto.charAt(0).toLowerCase()}${r.texto.slice(1)}`, 'Cada escuela lo enciende: Respaldo y almacenamiento › Respaldo automático › «Respaldar automáticamente» (diario o semanal).', datos)
    case 'sin-registro':
      return pieza('respaldos', nombre, 'en-espera', r.texto, 'Espera la corrida programada (el cron revisa todos los días a las 08:00 UTC, 02:00 hora del centro) → O lánzala: GitHub › Actions › «Salud de producción» › Run workflow.', datos)
    default:
      return pieza('respaldos', nombre, 'listo', r.texto, null, datos)
  }
}

// ───────────────────────── Base de pruebas separada ─────────────────────────

const PASOS_BASE =
  'Vercel › Settings › Environment Variables › DATABASE_URL de Production: anota solo el endpoint ep-… del host, sin «-pooler» → Neon › proyecto edugrid › Branches › New branch «preview» desde la de producción, con «Schema only» (sin datos reales) → Neon › rama preview › Connect: copia la cadena → Vercel › Settings › Environment Variables: deja la DATABASE_URL actual solo en Production; Add New DATABASE_URL con la cadena de «preview» solo en Preview (Sensitive) → Vercel › Add New EDUGRID_BASE_PRODUCCION = el endpoint ep-… de producción, sin contraseña, en Production, Preview y Development → Vercel › Deployments › Redeploy de producción y de una vista previa.'

function basePruebas(v: Variables, entorno: string): PiezaActivacion {
  const nombre = 'Base de pruebas separada de producción'
  const b = baseParaSalud(v)
  const datos: DatoActivacion[] = [
    { etiqueta: 'Entorno de este servidor', valor: entorno },
    { etiqueta: 'EDUGRID_BASE_PRODUCCION', valor: hay(v, 'EDUGRID_BASE_PRODUCCION') ? 'presente' : 'falta' },
    ...(b ? [{ etiqueta: 'Huella de la base', valor: b.huella }] : []),
  ]
  if (!b) return pieza('base-pruebas', nombre, 'pendiente', 'Este servidor no tiene una DATABASE_URL que se pueda comprobar (base local o variable vacía).', PASOS_BASE, datos)
  switch (b.separacion) {
    case 'produccion':
      return pieza('base-pruebas', nombre, 'listo', 'Producción usa la base que indica EDUGRID_BASE_PRODUCCION; una vista previa que apunte a ella se detiene sin tocar datos. Confirma en /api/salud de una vista previa que diga separacion «separada» con otra huella.', null, datos)
    case 'separada':
      return pieza('base-pruebas', nombre, 'listo', 'Esta vista previa usa una base distinta de la de producción.', null, datos)
    case 'produccion-no-coincide':
      return pieza('base-pruebas', nombre, 'revisar', 'Producción usa una base distinta de la que dice EDUGRID_BASE_PRODUCCION.', 'Vercel › Settings › Environment Variables › DATABASE_URL de Production: mira solo el host (ep-…) → Vercel › Environment Variables: corrige EDUGRID_BASE_PRODUCCION con ese endpoint, sin «-pooler» → Vercel › Deployments › Redeploy.', datos)
    case 'bloqueada':
      // Mensaje 60: la guarda detuvo este entorno; el motivo no trae host ni cadena.
      return pieza('base-pruebas', nombre, 'revisar', b.motivo ?? 'La guarda detuvo este entorno para no tocar la base de producción.', PASOS_BASE, datos)
    default:
      return pieza('base-pruebas', nombre, 'pendiente', 'Sin EDUGRID_BASE_PRODUCCION no se puede comprobar que las vistas previas no usen la base de producción.', PASOS_BASE, datos)
  }
}

// ───────────────────────── Resumen ─────────────────────────

export function estadoActivacion(e: EntradaActivacion): ResumenActivacion {
  const entorno = entornoDe(e.variables)
  const porId: Record<IdActivacion, PiezaActivacion> = {
    correo: correo(e.variables),
    'copia-externa': copiaExterna(e),
    push: push(e),
    respaldos: respaldos(e, entorno),
    'base-pruebas': basePruebas(e.variables, entorno),
  }
  const piezas = ORDEN_ACTIVACION.map((id) => porId[id])
  return { entorno, revisadoAt: e.ahora.toISOString(), listos: piezas.filter((p) => p.estado === 'listo').length, total: piezas.length, piezas }
}

export function activacionParaSalud(r: ResumenActivacion): ActivacionSalud {
  return { listos: r.listos, total: r.total, estados: Object.fromEntries(r.piezas.map((p) => [p.id, p.estado])) as Record<IdActivacion, EstadoActivacion> }
}

// ───────────────────────── Bitácora ─────────────────────────

export const ADMIN_ACTIVACION = 'sistema:activacion'
const etiqueta = (estado: EstadoActivacion) => `[${NOMBRE_ESTADO_ACTIVACION[estado]}]`

/** Texto de la bitácora: estado, pieza y, si falta algo, solo el resumen (sin valores; además pasa por limpiar()). */
export const detalleBitacora = (p: PiezaActivacion) => `${etiqueta(p.estado)} ${p.nombre}: ${p.resumen}`

/**
 * Anota en la bitácora de la plataforma cada pieza que CAMBIÓ de estado desde su última entrada
 * («activacion-<id>»). La primera vez solo anota las que no están listas. Devuelve cuántas anotó.
 * Si la bitácora no se puede escribir, queda en el log y no rompe a quien llama (cron o panel).
 */
export async function anotarCambiosActivacion(db: Ejecutor, r: ResumenActivacion, anotar: (accion: string, detalle: string) => Promise<void>): Promise<number> {
  let anteriores = new Map<string, string>()
  try {
    const [filas] = await enContexto(db, { 'edugrid.plataforma': 'si' }, [
      { text: `select distinct on (accion) accion, detalle from "bitacora_plataforma" where accion like 'activacion-%' order by accion, at desc` },
    ])
    anteriores = new Map((filas ?? []).map((f) => [String(f.accion), String(f.detalle ?? '')]))
  } catch (err) {
    console.error('[edugrid-alerta] no se pudo leer la bitácora de activación:', err instanceof Error ? err.message : err)
    return 0
  }
  let n = 0
  for (const p of r.piezas) {
    const accion = `activacion-${p.id}`
    const previo = anteriores.get(accion)
    const cambio = previo === undefined ? p.estado !== 'listo' : !previo.startsWith(etiqueta(p.estado))
    if (!cambio) continue
    await anotar(accion, limpiar(detalleBitacora(p), 400)).then(
      () => void n++,
      (err: unknown) => console.error('[edugrid-alerta] no se anotó en la bitácora de la plataforma:', accion, err instanceof Error ? err.message : err),
    )
  }
  return n
}
