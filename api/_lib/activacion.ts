/**
 * Mensaje 74 — panel de activación (/plataforma → Activación).
 *
 * Cinco servicios de operación que dependen de un paso manual fuera del código: correo (Resend), respaldos
 * automáticos, copia externa (Cloudflare R2), notificaciones push (VAPID) y la base de pruebas separada de
 * producción (Neon + Vercel). Para cada uno: estado en vivo, el paso exacto que falta, dónde se hace y su guía.
 *
 * Todo sale de lo que ya existe (estadoCorreo, copiaExternaDe, diagnosticoPush, baseParaSalud, el monitoreo de
 * respaldos y el registro de errores): este módulo solo lo junta y lo traduce a «qué falta». Nunca muestra
 * valores de variables, llaves, cadenas de conexión, buckets ni datos personales: solo nombres de variables,
 * fechas y conteos.
 *
 * Alertas en la bitácora: cuando un servicio cambia de estado se anota UNA entrada «activacion-<estado>» (autor
 * «sistema:activacion»), no en cada consulta. Se revisa al abrir el panel, en /api/salud y en el cron diario.
 */
import type { Ejecutor } from './db.js'
import { enContexto } from './servicio.js'
import { anotarBitacora } from './plataforma.js'
import { estadoCorreo } from './correo.js'
import { diagnosticoPush } from './push.js'
import { horasDesde, type FilaMonitoreo } from './monitoreo.js'
import type { CopiaExterna } from './copiaExterna.js'
import { ORDEN_SERVICIOS, type EstadoActivacion, type FilaActivacion, type PanelActivacion, type ServicioActivacion } from '../../src/lib/plataforma.js'

type Variables = Record<string, string | undefined>

/**
 * Verificación que solo Resend conoce (no hay forma de comprobarla desde el servidor sin gastar un envío):
 * queda registrada aquí, con su fecha, para que el panel no la vuelva a pedir. Si cambia el dominio del
 * remitente, el panel deja de darla por buena.
 */
export const CORREO_VERIFICADO = { dominio: 'edugrid.mx', fecha: '2026-12-15', remitente: 'no-responder@edugrid.mx' } as const

const GUIA = {
  correo: { archivo: 'docs/CORREO-RESEND.md', seccion: 'estado-actual' },
  respaldos: { archivo: 'docs/RESPALDOS-R2.md', seccion: 'respaldos-diarios-cron' },
  'copia-externa': { archivo: 'docs/RESPALDOS-R2.md', seccion: 'pantalla-por-pantalla' },
  push: { archivo: 'docs/PUSH-VAPID.md', seccion: 'pantalla-por-pantalla' },
  'base-pruebas': { archivo: 'docs/SEPARAR-BASE-PRUEBAS.md', seccion: 'pantalla-por-pantalla' },
} satisfies Record<ServicioActivacion, FilaActivacion['guia']>

/** Las variables de la copia externa, en el orden de la guía. La región es opcional («auto» en R2). */
export const VARIABLES_S3 = ['EDUGRID_S3_ENDPOINT', 'EDUGRID_S3_BUCKET', 'EDUGRID_S3_ACCESS_KEY_ID', 'EDUGRID_S3_SECRET_ACCESS_KEY', 'EDUGRID_S3_CLAVE_CIFRADO'] as const

/** Nombres de las variables EDUGRID_S3_* que faltan (nunca sus valores). */
export const faltantesS3 = (v: Variables): string[] => VARIABLES_S3.filter((k) => !(v[k] ?? '').trim())

/** Lo que el panel necesita del entorno; en pruebas se arma con estados simulados. */
export interface EntradaActivacion {
  variables: Variables
  ahora: Date
  copia: CopiaExterna
  monitoreo: FilaMonitoreo[]
  atrasados: { escuela: string; proximo: string }[]
  /** Correos que Resend rechazó en las últimas 24 horas (registro de errores, códigos RESEND_*). */
  fallosCorreo24h: number
  /** baseParaSalud(v); con el PR de la separación (Mensaje 60) también puede venir «bloqueada». */
  base: { entorno: string; separacion: string } | null
  /** Hay un enviador push simulado (pruebas): cuenta como activo. */
  pushSimulado?: boolean
}

const fila = (servicio: ServicioActivacion, estado: EstadoActivacion, resumen: string, o: { paso?: string | null; donde?: string | null; detalles?: string[] } = {}): FilaActivacion => ({
  servicio,
  estado,
  resumen,
  paso: estado === 'listo' ? null : (o.paso ?? null),
  donde: estado === 'listo' ? null : (o.donde ?? null),
  guia: GUIA[servicio],
  detalles: o.detalles ?? [],
})

const hace = (horas: number | null) => (horas === null ? 'sin fecha' : horas < 1 ? 'hace menos de 1 hora' : horas === 1 ? 'hace 1 hora' : horas < 48 ? `hace ${horas} horas` : `hace ${Math.floor(horas / 24)} días`)
const fechaCorta = (iso: string) => iso.slice(0, 16).replace('T', ' ') + ' UTC'

// ───────────────────────── Cada servicio ─────────────────────────

function correo(e: EntradaActivacion): FilaActivacion {
  const c = estadoCorreo(e.variables)
  const produccion = e.variables.VERCEL_ENV === 'production'
  if (c.llave === 'ausente')
    return fila('correo', produccion ? 'error' : 'pendiente', 'Sin RESEND_API_KEY: el correo está en modo demo y no sale nada (ni invitaciones ni recuperación de contraseña).', {
      paso: 'Agrega RESEND_API_KEY (Sensitive) en Vercel → Settings → Environment Variables (Production) y haz Redeploy.',
      donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
    })
  if (c.remitente === 'invalido')
    return fila('correo', 'error', 'EDUGRID_CORREO_REMITENTE no es una dirección válida: no se envía ningún correo.', {
      paso: `Corrige EDUGRID_CORREO_REMITENTE en Vercel (por ejemplo «EDUGRID <${CORREO_VERIFICADO.remitente}>») y haz Redeploy.`,
      donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
    })
  const dominio = c.dominioRemitente ?? ''
  if (dominio !== CORREO_VERIFICADO.dominio)
    return fila('correo', 'verificar', `El remitente usa el dominio ${dominio || '(sin dominio)'}, que no consta como verificado en Resend.`, {
      paso: `Verifica ${dominio} en Resend (Domains → Add domain, registros DNS) o vuelve a usar ${CORREO_VERIFICADO.remitente}.`,
      donde: 'resend.com → Domains',
      detalles: [`Verificado: ${CORREO_VERIFICADO.dominio} (${CORREO_VERIFICADO.fecha}).`],
    })
  const detalles = [
    `Dominio ${CORREO_VERIFICADO.dominio} verificado en Resend el ${CORREO_VERIFICADO.fecha}; recuperación de contraseña probada.`,
    c.remitente === 'por-omision' ? `Remitente por omisión: ${CORREO_VERIFICADO.remitente}.` : `Remitente configurado en EDUGRID_CORREO_REMITENTE (dominio ${dominio}).`,
  ]
  if (e.fallosCorreo24h > 0)
    return fila('correo', 'error', `${e.fallosCorreo24h} ${e.fallosCorreo24h === 1 ? 'correo no salió' : 'correos no salieron'} en las últimas 24 horas.`, {
      paso: 'Abre «Registro de errores» con capa «Proveedor» y busca los códigos RESEND_*: el diagnóstico dice si es la llave, el remitente o el destinatario.',
      donde: '/plataforma → Registro de errores',
      detalles,
    })
  return fila('correo', 'listo', 'Resend envía desde edugrid.mx: invitaciones, recuperación de contraseña y alertas.', { detalles })
}

function respaldos(e: EntradaActivacion): FilaActivacion {
  const v = e.variables
  const con = e.monitoreo.filter((f) => f.respaldo)
  const fallidos = con.filter((f) => f.respaldo!.estado === 'fallo')
  const enEdugrid = con.filter((f) => f.respaldo!.estado === 'en-edugrid')
  const ultimo = con.map((f) => f.respaldo!.at).sort().at(-1) ?? null
  const detalles = [`${con.length} ${con.length === 1 ? 'escuela con respaldo registrado' : 'escuelas con respaldo registrado'}.`, ...(ultimo ? [`Último respaldo: ${fechaCorta(ultimo)} (${hace(horasDesde(ultimo, e.ahora))}).`] : [])]
  const donde = 'Vercel → proyecto edugrid → Settings → Environment Variables'
  if (v.VERCEL_ENV === 'production' && !(v.CRON_SECRET ?? '').trim())
    return fila('respaldos', 'error', 'Falta CRON_SECRET: en producción el cron de respaldos no se autoriza y no corre.', {
      paso: 'Agrega CRON_SECRET (un texto largo al azar, Sensitive) en Vercel (Production) y haz Redeploy. Pon el mismo valor en GitHub → Settings → Secrets → Actions como EDUGRID_CRON_SECRET.',
      donde,
      detalles,
    })
  if (fallidos.length || e.atrasados.length)
    return fila('respaldos', 'error', [fallidos.length && `${fallidos.length} con el último respaldo fallido`, e.atrasados.length && `${e.atrasados.length} sin correr en su horario`].filter(Boolean).join(' y ') + '.', {
      paso: fallidos.length
        ? 'Abre «Registro de errores» filtrando por la escuela: el motivo del fallo está ahí. Después pide a la escuela «Respaldar ahora» o espera el cron de las 08:00 UTC.'
        : 'Revisa que el cron corra: Vercel → Settings → Cron Jobs (respaldo-automatico) y el flujo «Salud de producción» en GitHub Actions con EDUGRID_CRON_SECRET.',
      donde: fallidos.length ? '/plataforma → Registro de errores' : 'Vercel → Settings → Cron Jobs',
      detalles: [...detalles, ...fallidos.map((f) => `${f.escuela}: ${f.respaldo!.motivo ?? 'sin motivo'}`), ...e.atrasados.map((a) => `${a.escuela}: tocaba el ${fechaCorta(a.proximo)}`)],
    })
  if (enEdugrid.length)
    return fila('respaldos', 'verificar', `${enEdugrid.length} ${enEdugrid.length === 1 ? 'escuela tiene' : 'escuelas tienen'} su destino propio fallando: el respaldo quedó solo en EDUGRID.`, {
      paso: 'Pide a la dirección de esa escuela que revise su destino en «Configuración → Respaldo y almacenamiento».',
      donde: 'App de la escuela → Configuración → Respaldo y almacenamiento',
      detalles: [...detalles, ...enEdugrid.map((f) => `${f.escuela}: ${f.respaldo!.motivo ?? ''}`.trim())],
    })
  if (!con.length)
    return fila('respaldos', 'verificar', 'Todavía no hay ningún respaldo automático registrado.', {
      paso: 'Espera la corrida del cron (08:00 UTC) o pide a una escuela «Respaldar ahora»; después recarga este panel.',
      donde: 'App de la escuela → Configuración → Respaldo y almacenamiento',
      detalles,
    })
  return fila('respaldos', 'listo', `Respaldos dentro de Neon al día (${hace(horasDesde(ultimo, e.ahora))}).`, { detalles })
}

function copiaExterna(e: EntradaActivacion): FilaActivacion {
  const v = e.variables
  const faltan = faltantesS3(v)
  const algunaS3 = faltan.length < VARIABLES_S3.length
  const r2 = 'Cloudflare → R2 Object Storage'
  if (!e.copia.configurada) {
    const clave = (v.EDUGRID_S3_CLAVE_CIFRADO ?? '').trim()
    if (clave && /al menos/.test(e.copia.motivo ?? ''))
      return fila('copia-externa', 'error', 'EDUGRID_S3_CLAVE_CIFRADO es demasiado corta: la copia no se hace.', {
        paso: 'Genera una clave nueva con «openssl rand -base64 48», guárdala en tu gestor de contraseñas y reemplaza EDUGRID_S3_CLAVE_CIFRADO en Vercel (Production). Redeploy.',
        donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
      })
    if (!algunaS3)
      return fila('copia-externa', 'pendiente', 'R2 sin activar: los respaldos solo existen dentro de Neon.', {
        paso: 'Termina «Activate R2» en Cloudflare (revisa y acepta el aviso de facturación de 1 USD) y crea el bucket PRIVADO «edugrid-respaldos». Luego sigue con el token de API, la clave de cifrado y las variables (pantallas 3 a 8 de la guía).',
        donde: `${r2} → Activate R2`,
        detalles: [`Faltan en Vercel (Production): ${faltan.join(', ')}.`],
      })
    return fila('copia-externa', 'pendiente', 'Variables de R2 a medias: la copia no se hace hasta que estén todas.', {
      paso: `Agrega en Vercel (Production, Sensitive): ${faltan.join(', ')}. Después haz Redeploy.`,
      donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
      detalles: [`Ya están: ${VARIABLES_S3.filter((k) => !faltan.includes(k)).join(', ')}.`],
    })
  }
  const oks = e.monitoreo.flatMap((f) => (f.respaldo?.externaOkAt ? [f.respaldo.externaOkAt] : [])).sort()
  const ultima = oks.at(-1) ?? null
  const fallos = e.monitoreo.filter((f) => f.respaldo?.externa?.estado === 'fallo')
  const vencidas = e.monitoreo.filter((f) => {
    const h = horasDesde(f.respaldo?.externaOkAt, e.ahora)
    return h !== null && h > 48 && f.respaldo!.at !== f.respaldo!.externaOkAt
  })
  const detalles = [
    `Destino: ${e.copia.nombre.replace(/\s*\([^)]*\)/g, '')}.`,
    e.copia.cifrada ? 'Cifrada con AES-256-GCM antes de subir.' : 'Sin cifrado propio (falta EDUGRID_S3_CLAVE_CIFRADO).',
    ...(ultima ? [`Última copia buena: ${fechaCorta(ultima)} (${hace(horasDesde(ultima, e.ahora))}).`] : []),
  ]
  if (fallos.length || vencidas.length)
    return fila('copia-externa', 'error', [fallos.length && `${fallos.length} con la última copia fallida`, vencidas.length && `${vencidas.length} con más de 48 horas sin copia buena`].filter(Boolean).join(' y ') + '.', {
      paso: 'Revisa en Cloudflare que el token siga activo y tenga «Object Read & Write» sobre edugrid-respaldos; el motivo exacto está en la bitácora (copia-externa-fallo). Luego «Respaldar ahora» en una escuela.',
      donde: `${r2} → Manage API tokens`,
      detalles: [...detalles, ...fallos.map((f) => `${f.escuela}: ${f.respaldo!.externa!.motivo ?? 'sin motivo'}`)],
    })
  if (!ultima)
    return fila('copia-externa', 'verificar', 'R2 configurado; todavía no hay ninguna copia buena.', {
      paso: 'En una escuela, «Configuración → Respaldo y almacenamiento → Respaldar ahora» (o espera el cron de las 08:00 UTC). Luego revisa que en el bucket aparezca respaldos/<escuela>/… y su .sha256.',
      donde: `${r2} → edugrid-respaldos → Objects`,
      detalles,
    })
  if (!e.copia.cifrada)
    return fila('copia-externa', 'verificar', 'Las copias salen, pero sin cifrado propio.', {
      paso: 'Genera una clave con «openssl rand -base64 48», guárdala en tu gestor de contraseñas y agrégala como EDUGRID_S3_CLAVE_CIFRADO (Sensitive). Redeploy.',
      donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
      detalles,
    })
  return fila('copia-externa', 'listo', `Copias cifradas en R2 al día (${hace(horasDesde(ultima, e.ahora))}).`, { detalles })
}

function push(e: EntradaActivacion): FilaActivacion {
  if (e.pushSimulado) return fila('push', 'listo', 'Activo (servicio simulado de pruebas).')
  const d = diagnosticoPush(e.variables)
  const donde = 'Vercel → proyecto edugrid → Settings → Environment Variables'
  if (d.estado === 'activo')
    return fila('push', 'listo', 'Llaves VAPID completas y válidas: el interruptor aparece en Configuración → Notificaciones.', {
      detalles: ['Prueba en un teléfono desde la pestaña «Notificaciones push» de este panel.'],
    })
  if (d.estado === 'apagado')
    return fila('push', 'pendiente', 'Push apagado: faltan las 3 llaves VAPID. Las notificaciones siguen llegando solo a la campana de la app.', {
      paso: 'En tu computadora, «npx web-push generate-vapid-keys». En Vercel agrega VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (Sensitive) y VAPID_SUBJECT (mailto:contacto@edugrid.mx) en Production y Preview. Después Redeploy (obligatorio: la llave pública entra a la app al compilar).',
      donde,
      detalles: [`Faltan: ${d.faltan.join(', ')}.`],
    })
  if (d.estado === 'incompleto')
    return fila('push', 'pendiente', `Llaves VAPID a medias: faltan ${d.faltan.join(', ')}.`, {
      paso: `Agrega en Vercel (Production y Preview): ${d.faltan.join(', ')}. Después Redeploy.`,
      donde,
      detalles: d.invalidas.map((i) => `${i.variable}: ${i.motivo}`),
    })
  return fila('push', 'error', `Alguna llave VAPID no sirve: ${d.invalidas.map((i) => i.variable).join(', ')}.`, {
    paso: `${d.invalidas[0]!.variable}: ${d.invalidas[0]!.motivo} Después Redeploy.`,
    donde,
    detalles: d.invalidas.slice(1).map((i) => `${i.variable}: ${i.motivo}`),
  })
}

function basePruebas(e: EntradaActivacion): FilaActivacion {
  const b = e.base
  const donde = 'Neon → proyecto edugrid → Branches'
  if (!b)
    return fila('base-pruebas', 'error', 'DATABASE_URL falta o no es una cadena de conexión válida en este entorno.', {
      paso: 'Revisa DATABASE_URL en Vercel → Settings → Environment Variables para este entorno.',
      donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
    })
  const detalles = [`Entorno de este panel: ${b.entorno}.`]
  switch (b.separacion) {
    case 'separada':
      return fila('base-pruebas', 'listo', 'Este entorno de pruebas usa una base distinta de la de producción (comprobado).', { detalles })
    case 'produccion':
      return fila('base-pruebas', 'verificar', 'Producción está identificada con EDUGRID_BASE_PRODUCCION; falta comprobar la vista previa.', {
        paso: 'Abre /api/salud de una vista previa reciente (Vercel → Deployments → un despliegue Preview → Visit): «base.separacion» debe decir «separada» y su huella ser distinta de la de producción.',
        donde: 'Vercel → proyecto edugrid → Deployments',
        detalles,
      })
    case 'produccion-no-coincide':
      return fila('base-pruebas', 'error', 'EDUGRID_BASE_PRODUCCION no coincide con la base que usa producción.', {
        paso: 'En Neon copia el endpoint (ep-…) de la rama de producción y ponlo, sin contraseña, en EDUGRID_BASE_PRODUCCION (Production, Preview y Development). Redeploy.',
        donde,
        detalles,
      })
    case 'bloqueada':
      return fila('base-pruebas', 'error', 'Este entorno de pruebas apunta a producción o no puede comprobarlo, y se detuvo para no tocar datos reales.', {
        paso: 'Pon en DATABASE_URL (solo Preview y Development) la cadena de la rama de pruebas de Neon, y EDUGRID_BASE_PRODUCCION en los tres entornos. Redeploy.',
        donde: 'Vercel → proyecto edugrid → Settings → Environment Variables',
        detalles,
      })
    default:
      return fila('base-pruebas', 'pendiente', 'Sin separar: no se puede comprobar que las vistas previas no usen la base de producción.', {
        paso: 'En Neon crea la rama «preview» desde la de producción con «Schema only» (sin datos de familias). Después, en Vercel, DATABASE_URL de esa rama solo en Preview/Development y EDUGRID_BASE_PRODUCCION = endpoint ep-… de producción en los tres entornos. Redeploy.',
        donde: `${donde} → Create branch`,
        detalles: [...detalles, 'Falta EDUGRID_BASE_PRODUCCION.'],
      })
  }
}

/** Estado de los cinco servicios, en el orden del panel. Función pura: las pruebas le pasan estados simulados. */
export function calcularActivacion(e: EntradaActivacion): PanelActivacion {
  const por: Record<ServicioActivacion, (x: EntradaActivacion) => FilaActivacion> = { correo, respaldos, 'copia-externa': copiaExterna, push, 'base-pruebas': basePruebas }
  const servicios = ORDEN_SERVICIOS.map((s) => por[s](e))
  return {
    generadoAt: e.ahora.toISOString(),
    entorno: e.base?.entorno ?? (e.variables.VERCEL_ENV || 'local'),
    listos: servicios.filter((s) => s.estado === 'listo').length,
    total: servicios.length,
    servicios,
  }
}

/** Correos que Resend rechazó en las últimas 24 horas (solo el conteo). */
export async function fallosCorreo24h(db: Ejecutor, ahora: Date): Promise<number> {
  const [f] = await enContexto(db, { 'edugrid.plataforma': 'si' }, [
    { text: `select count(*)::int as n from "registro_errores" where at >= $1 and codigo like 'RESEND\\_%'`, params: [new Date(ahora.getTime() - 86_400_000)] },
  ])
  return Number(f?.[0]?.n ?? 0)
}

// ───────────────────────── Alertas en la bitácora ─────────────────────────

export const AUTOR_ACTIVACION = 'sistema:activacion'

/** Texto de la bitácora: «[servicio] estado: resumen». Solo nombres de variables, fechas y conteos. */
const detalleBitacora = (f: FilaActivacion) => `[${f.servicio}] ${f.estado}: ${f.resumen}${f.paso ? ` Falta: ${f.paso}` : ''}`

/**
 * Anota en la bitácora cada servicio cuyo estado cambió desde su última entrada (o que nunca se anotó):
 * «activacion-listo», «activacion-pendiente», «activacion-verificar» o «activacion-error». No repite el mismo
 * estado en cada consulta. Nunca rompe a quien la llama: si no se puede escribir, queda en el log.
 */
export async function anotarCambiosActivacion(db: Ejecutor, panel: PanelActivacion, ahora: Date): Promise<number> {
  try {
    const [filas] = await enContexto(db, { 'edugrid.plataforma': 'si' }, [
      { text: `select accion, detalle from "bitacora_plataforma" where admin = $1 order by at desc limit 100`, params: [AUTOR_ACTIVACION] },
    ])
    const ultimo = new Map<string, string>()
    for (const f of filas ?? []) {
      const m = /^\[([a-z-]+)\]/.exec(String(f.detalle ?? ''))
      if (m && !ultimo.has(m[1]!)) ultimo.set(m[1]!, String(f.accion).replace(/^activacion-/, ''))
    }
    let n = 0
    for (const s of panel.servicios) {
      if (ultimo.get(s.servicio) === s.estado) continue
      await anotarBitacora(db, AUTOR_ACTIVACION, `activacion-${s.estado}`, ahora, { detalle: detalleBitacora(s) })
      n++
    }
    return n
  } catch (e) {
    console.error('[edugrid-alerta] no se anotó el cambio de activación en la bitácora:', e instanceof Error ? e.message : e)
    return 0
  }
}
