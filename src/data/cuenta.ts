import type { ContactoAyuda, DatosContacto } from '../lib/contactoAyuda'
import type { ArchivoCfdi, CfdiPublico, DatosFiscales, EstadoFacturacionPublico, PanelFacturacion } from '../lib/facturacion'
import { pedirConAdelanto } from './adelanto'
import { apiUrl } from './apiAdapter'
import { anotarPorCerrar, encabezadosSesion, leerPorCerrar } from './llaveSesion'
import { conFolio } from '../lib/folio'
import type { DatosRegistro, InvitacionAdmin, InvitacionPublica, PersonaInvitada, ResultadoInvitacion, SesionPublica } from './cuentaTipos'
import type { Branding, CourseMaterial, HomeworkSubmission, Payment, PaymentReceipt, RoleAssignment, StaffMember } from './types'
import type { ConektaEstado, ConektaPlataforma } from '../lib/conekta'
import type { AceptacionEnviada, EstadoContratacion, PanelSuscripcion, ResultadoCambioCampus, ResultadoContratacion, ResumenSuscripcion } from '../lib/suscripcion'
import type { PlanPago } from '../lib/planes'
import type { DatosSolicitud, SolicitudGuardada } from '../lib/solicitudPrueba'
import type { CambioImportacion, TipoImportacion } from '../lib/importar'
import type { AltaSegundoFactor, DiagnosticoEmergencia, DiagnosticoPush, EntradaBitacora, EstadoSegundoFactor, FiltrosLogs, PaseSegundoFactor, RegistroErrorPublico, ResultadoPrueba, Tablero } from '../lib/plataforma'
import type { DestinoId, EstadoRespaldos, Manifiesto, ProgramaRespaldo, RegistroRespaldo, RespaldoConfig } from '../lib/respaldo'
import type { AprobacionIA, BorradorIA, EstadoIA, PeticionIA, RegistroIA } from '../lib/ia'
import type { ResumenActivacion } from '../lib/activacion'

/**
 * Cliente de /api/cuenta: inicio de sesión real, alta de escuela e invitaciones.
 * Las contraseñas viajan solo a la API (por HTTPS) y nunca se guardan en el navegador;
 * aquí solo queda la marca de la sesión (su llave va en una cookie protegida, Mensaje 107).
 */
const CLAVE = 'edugrid.sesion'
/** Evento del navegador cuando el servidor dice que la sesión ya no vale (401). */
export const SESION_TERMINADA = 'edugrid:sesion-terminada'

export class ErrorApi extends Error {
  readonly estado: number
  /** Datos extra de la respuesta (por ejemplo, la sugerencia de subdominio libre). */
  readonly datos: Record<string, unknown>
  constructor(estado: number, mensaje: string, datos: Record<string, unknown> = {}) {
    super(mensaje)
    this.estado = estado
    this.datos = datos
  }
}

/** ¿Hay servidor? En GitHub Pages no: ahí solo existe la demo en el navegador. */
export const hayServidor = () => apiUrl() !== ''

async function pedir<T>(accion: string, o: { cuerpo?: unknown; token?: string; query?: string; pase?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...encabezadosSesion(o.token) }
  // Mensaje 49: pase del segundo factor del panel de la plataforma.
  if (o.pase) headers['x-edugrid-pase'] = o.pase
  let res: Response
  try {
    const pedir = () => fetch(`${apiUrl().replace(/\/+$/, '')}/cuenta/${accion}${o.query ?? ''}`, o.cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(o.cuerpo) })
    res = await (accion === 'sesion' ? pedirConAdelanto('cuenta/sesion', o.token, pedir) : pedir())
  } catch {
    throw new ErrorApi(0, 'Sin conexión con el servidor de EDUGRID. Revisa tu internet e intenta de nuevo.')
  }
  const cuerpo = (await res.json().catch(() => null)) as { error?: string; folio?: string } | null
  // Sesión que ya no vale (cerrada, vencida o sin acceso a la escuela): la app sale en ese momento.
  if (res.status === 401 && o.token && typeof window !== 'undefined') window.dispatchEvent(new Event(SESION_TERMINADA))
  if (!res.ok) throw new ErrorApi(res.status, conFolio(cuerpo?.error ?? `El servidor respondió con error ${res.status}.`, res.status, cuerpo?.folio), (cuerpo ?? {}) as Record<string, unknown>)
  return cuerpo as T
}

let despierto = 0
/**
 * Mensaje 96: despierta las dos funciones del servidor que se usan al entrar, mientras la persona escribe su contraseña.
 * Dormidas tardan cerca de un segundo en arrancar. OPTIONS responde vacío, sin tocar la base ni la sesión.
 */
export function despertarServidor(): void {
  if (!hayServidor() || Date.now() - despierto < 4 * 60_000) return
  despierto = Date.now()
  for (const ruta of ['cuenta/sesion', 'datos']) void fetch(`${apiUrl().replace(/\/+$/, '')}/${ruta}`, { method: 'OPTIONS' }).catch(() => undefined)
}

export const cuentaApi = {
  registrar: (d: DatosRegistro) => pedir<SesionPublica>('registro', { cuerpo: d }),
  iniciar: (correo: string, contrasena: string, escuela?: string, subdominio?: string) =>
    pedir<{ sesion: SesionPublica } | { elegir: { id: string; nombre: string }[] }>('iniciar', { cuerpo: { correo, contrasena, escuela, subdominio } }),
  /** Escuela de una dirección web (<subdominio>.edugrid.mx). 404 si no existe. */
  escuela: (subdominio: string) => pedir<{ existe: true; nombre: string; subdominio: string; branding: Branding }>('escuela', { query: `?subdominio=${encodeURIComponent(subdominio)}` }),
  subdominioLibre: (subdominio: string) =>
    pedir<{ subdominio: string; libre: boolean; error?: string; sugerencia?: string }>('subdominio-libre', { query: `?subdominio=${encodeURIComponent(subdominio)}` }),
  cambiarSubdominio: (token: string, subdominio: string) => pedir<SesionPublica>('subdominio', { cuerpo: { subdominio }, token }),
  cerrar: async (token: string) => {
    anotarPorCerrar(token, true)
    const r = await pedir<{ ok: true }>('cerrar', { cuerpo: {}, token })
    anotarPorCerrar(token, false)
    return r
  },
  sesion: (token: string) => pedir<SesionPublica>('sesion', { token }),
  perfil: (token: string, perfilId: string) => pedir<SesionPublica>('perfil', { cuerpo: { perfilId }, token }),
  recuperar: (correo: string) => pedir<{ mensaje: string; demo: boolean }>('recuperar', { cuerpo: { correo } }),
  restablecer: (token: string, contrasena: string) => pedir<SesionPublica>('restablecer', { cuerpo: { token, contrasena } }),
  invitacion: (token: string) => pedir<InvitacionPublica>('invitacion', { query: `?token=${encodeURIComponent(token)}` }),
  /** aceptaTerminos solo se pide al crear una cuenta nueva; recaptcha es null en modo demo. */
  aceptar: (token: string, contrasena: string, extra: { aceptaTerminos?: boolean; recaptcha?: string | null } = {}) =>
    pedir<SesionPublica>('aceptar', { cuerpo: { token, contrasena, ...extra } }),
  /**
   * Mensaje 68: guarda una importación de Excel ya confirmada en UNA transacción del servidor (todo o nada).
   * Solo viajan los registros y cuántas filas traía el archivo; la escuela sale de la sesión.
   */
  importar: (token: string, d: { tipo: TipoImportacion; cambios: CambioImportacion[]; filasArchivo: number; filasRechazadas: number }) =>
    pedir<{ importadas: number; registros: number; bitacora: string }>('importar', { cuerpo: { ...d, confirmado: true }, token }),
  invitar: (token: string, personas: PersonaInvitada[]) => pedir<{ demo: boolean; resultados: ResultadoInvitacion[] }>('invitar', { cuerpo: { personas }, token }),
  invitaciones: (token: string) => pedir<{ demo: boolean; ligas?: boolean; invitaciones: InvitacionAdmin[] }>('invitaciones', { token }),
  reenviar: (token: string, id: string) => pedir<{ demo: boolean; resultado: ResultadoInvitacion }>('reenviar', { cuerpo: { id }, token }),
  prueba: (token: string, accion: 'vencer' | 'reiniciar' | 'vencer-campus') => pedir<SesionPublica>('prueba', { cuerpo: { accion }, token }),
  // Cobro a las familias (Mensaje 20). Sin token, la API atiende al Colegio Demo.
  cobroRecibo: (token: string | undefined, pagoId: string) => pedir<PaymentReceipt>('cobro-recibo', { cuerpo: { pagoId }, token }),
  cobroRecordatorios: (token: string | undefined, hoy: string) => pedir<{ hoy: string; creados: number }>('cobro-recordatorios', { cuerpo: { hoy }, token }),
  subirComprobante: (token: string | undefined, a: { nombre: string; tipo: string; datos: string }) =>
    pedir<{ id: string; nombre: string; tipo: string; tamano: number }>('cobro-adjunto', { cuerpo: a, token }),
  verComprobante: (token: string | undefined, id: string) =>
    pedir<{ id: string; nombre: string; tipo: string; tamano: number; datos: string }>('cobro-adjunto', { query: `?id=${encodeURIComponent(id)}`, token }),
  // Entrega de tareas (Mensaje 41). Sin token (demo pública), «como» dice con qué persona del Colegio Demo se entró.
  tareaArchivoIniciar: (token: string | undefined, c: Record<string, unknown>) => pedir<{ id: string; parte: number }>('tarea-archivo-iniciar', { cuerpo: c, token }),
  tareaArchivoParte: (token: string | undefined, c: Record<string, unknown>) => pedir<{ partes: number }>('tarea-archivo-parte', { cuerpo: c, token }),
  tareaEntregar: (token: string | undefined, c: Record<string, unknown>) => pedir<HomeworkSubmission>('tarea-entregar', { cuerpo: c, token }),
  tareaRevisar: (token: string | undefined, c: Record<string, unknown>) => pedir<HomeworkSubmission>('tarea-revisar', { cuerpo: c, token }),
  tareaEntregaBorrar: (token: string | undefined, c: Record<string, unknown>) => pedir<{ ok: true }>('tarea-entrega-borrar', { cuerpo: c, token }),
  tareaArchivo: (token: string | undefined, query: string) =>
    pedir<{ nombre: string; tipo: string; tamano: number; partes: number; parte: number; datos: string }>('tarea-archivo', { query, token }),
  // IA del campus (Mensaje 99). Sin token: la demo solo pregunta si la función existe en este servidor.
  iaEstado: (token?: string) => pedir<EstadoIA>('ia-estado', { token }),
  iaConfig: (token: string, c: { activa?: boolean; tope?: number }) => pedir<EstadoIA>('ia-config', { cuerpo: c, token }),
  iaRegistro: (token: string) => pedir<{ registro: RegistroIA[] }>('ia-registro', { token }),
  iaBorradores: (token: string, cursoId: string) => pedir<{ borradores: BorradorIA[] }>('ia-borradores', { query: `?curso=${encodeURIComponent(cursoId)}`, token }),
  iaGenerar: (token: string, c: PeticionIA & { cursoId: string }) => pedir<{ borrador: BorradorIA; activa: boolean }>('ia-generar', { cuerpo: c, token }),
  iaGuardar: (token: string, c: { id: string; titulo: string; contenido: string }) => pedir<{ borrador: BorradorIA }>('ia-guardar', { cuerpo: c, token }),
  iaAprobar: (token: string, c: AprobacionIA) => pedir<{ borrador: BorradorIA; destino: string | null }>('ia-aprobar', { cuerpo: c, token }),
  iaDescartar: (token: string, id: string) => pedir<{ ok: true }>('ia-descartar', { cuerpo: { id }, token }),
  // Campus virtual (Mensaje 47): material en archivo. Siempre con sesión de la escuela.
  campusMaterialIniciar: (token: string, c: Record<string, unknown>) => pedir<{ id: string; parte: number }>('campus-material-iniciar', { cuerpo: c, token }),
  campusMaterialParte: (token: string, c: Record<string, unknown>) => pedir<{ partes: number }>('campus-material-parte', { cuerpo: c, token }),
  campusMaterialTerminar: (token: string, c: Record<string, unknown>) => pedir<CourseMaterial>('campus-material-terminar', { cuerpo: c, token }),
  campusMaterialBorrar: (token: string, materialId: string) => pedir<{ ok: true }>('campus-material-borrar', { cuerpo: { materialId }, token }),
  campusMaterialArchivo: (token: string, query: string) =>
    pedir<{ nombre: string; tipo: string; tamano: number; partes: number; parte: number; datos: string }>('campus-material-archivo', { query, token }),
  // Roles del personal (Mensaje 22). Solo el administrador; sin token, el Colegio Demo.
  rolAsignar: (token: string | undefined, staffId: string, roleId: string) => pedir<RoleAssignment>('rol-asignar', { cuerpo: { staffId, roleId }, token }),
  rolPersonal: (token: string | undefined, p: { nombre: string; correo: string; puesto: string; roleId: string }) =>
    pedir<{ staff: StaffMember; asignacion: RoleAssignment }>('rol-personal', { cuerpo: p, token }),
  // Respaldo y almacenamiento (Mensaje 22). Solo el administrador; sin token, el Colegio Demo.
  respaldo: (token: string | undefined) => pedir<EstadoRespaldos>('respaldo', { token }),
  respaldoDestino: (token: string | undefined, d: { destino: DestinoId; cuenta?: string; pcNombre?: string }) =>
    pedir<{ config: RespaldoConfig; codigoPc?: string }>('respaldo-destino', { cuerpo: d, token }),
  respaldoProbar: (token: string | undefined) => pedir<{ ok: boolean; registro: RegistroRespaldo; config: RespaldoConfig }>('respaldo-probar', { cuerpo: {}, token }),
  respaldoAhora: (token: string | undefined) => pedir<RegistroRespaldo>('respaldo-ahora', { cuerpo: {}, token }),
  respaldoPrograma: (token: string | undefined, p: ProgramaRespaldo) => pedir<EstadoRespaldos>('respaldo-programacion', { cuerpo: p, token }),
  respaldoFalla: (token: string | undefined, falla: boolean) => pedir<RespaldoConfig>('respaldo-simular-falla', { cuerpo: { falla }, token }),
  respaldoRestaurar: (token: string | undefined, id: string, confirmacion: string) => pedir<{ ok: true }>('respaldo-restaurar', { cuerpo: { id, confirmacion }, token }),
  // Conekta (Mensaje 29). La llave privada solo viaja AL servidor; las respuestas nunca la traen.
  conekta: (token: string | undefined) => pedir<ConektaEstado>('conekta', { token }),
  conektaGuardar: (token: string | undefined, llavePublica: string, llavePrivada: string) => pedir<ConektaEstado>('conekta-guardar', { cuerpo: { llavePublica, llavePrivada }, token }),
  conektaProbar: (token: string | undefined) => pedir<ConektaEstado>('conekta-probar', { cuerpo: {}, token }),
  conektaBorrar: (token: string | undefined) => pedir<ConektaEstado>('conekta-borrar', { cuerpo: {}, token }),
  conektaOrden: (token: string | undefined, o: { cargoId: string; monto: number; metodo: 'tarjeta' | 'spei' | 'oxxo' }) =>
    pedir<{ id: string; estado: 'pagado' | 'pendiente' | 'rechazado'; referencia: string; clabe?: string; codigoOxxo?: string; urlPago?: string; demo: false }>('conekta-orden', { cuerpo: o, token }),
  conektaConfirmar: (token: string | undefined, ordenId: string) =>
    pedir<{ estado: 'pagado' | 'pendiente' | 'rechazado'; pago?: Payment; recibo?: PaymentReceipt }>('conekta-confirmar', { cuerpo: { ordenId }, token }),
  // Mensaje 49: todo /plataforma (también las llaves de EDUGRID) pide el pase del segundo factor.
  plataformaConekta: (token: string, pase?: string) => pedir<ConektaPlataforma>('plataforma-conekta', { token, pase }),
  plataformaGuardar: (token: string, llavePublica: string, llavePrivada: string, pase?: string) => pedir<ConektaPlataforma>('plataforma-conekta-guardar', { cuerpo: { llavePublica, llavePrivada }, token, pase }),
  plataformaProbar: (token: string, pase?: string) => pedir<ConektaPlataforma>('plataforma-conekta-probar', { cuerpo: {}, token, pase }),
  plataformaBorrar: (token: string, pase?: string) => pedir<ConektaPlataforma>('plataforma-conekta-borrar', { cuerpo: {}, token, pase }),
  plataforma2fa: (token: string, pase?: string) => pedir<EstadoSegundoFactor>('plataforma-2fa', { token, pase }),
  plataforma2faAlta: (token: string, pase?: string) => pedir<AltaSegundoFactor>('plataforma-2fa-alta', { cuerpo: {}, token, pase }),
  plataforma2faActivar: (token: string, codigo: string) => pedir<PaseSegundoFactor>('plataforma-2fa-activar', { cuerpo: { codigo }, token }),
  plataforma2faEntrar: (token: string, codigo: string) => pedir<PaseSegundoFactor>('plataforma-2fa-entrar', { cuerpo: { codigo }, token }),
  plataformaSalir: (token: string, pase: string) => pedir<{ ok: true }>('plataforma-salir', { cuerpo: {}, token, pase }),
  plataformaTablero: (token: string, pase: string) => pedir<Tablero>('plataforma-tablero', { token, pase }),
  plataformaLogs: (token: string, pase: string, f: FiltrosLogs) => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => typeof v === 'string' && v !== '') as [string, string][]).toString()
    return pedir<{ registros: RegistroErrorPublico[]; limite: number; retencionDias: number }>('plataforma-logs', { token, pase, query: q ? `?${q}` : '' })
  },
  plataformaLog: (token: string, pase: string, folio: string) => pedir<RegistroErrorPublico>('plataforma-log', { token, pase, query: `?folio=${encodeURIComponent(folio)}` }),
  plataformaBitacora: (token: string, pase: string) => pedir<{ entradas: EntradaBitacora[] }>('plataforma-bitacora', { token, pase }),
  plataformaEmergencia: (token: string, pase: string, escuela: string, justificacion: string) => pedir<DiagnosticoEmergencia>('plataforma-emergencia', { cuerpo: { escuela, justificacion }, token, pase }),
  /** Mensaje 62: vuelve a cargar la semilla del Colegio Demo (la demo pública es de solo lectura). Pide el pase del segundo factor. */
  plataformaDemoRestablecer: (token: string, pase: string) => pedir<{ ok: true }>('plataforma-demo-restablecer', { cuerpo: {}, token, pase }),
  /** Mensaje 69: estado de las llaves VAPID (sin valores) y envío de prueba a una persona (escuela + correo). */
  plataformaPush: (token: string, pase: string) => pedir<DiagnosticoPush & { servicio: string | null }>('plataforma-push', { token, pase }),
  /** Mensaje 61: solicitud de prueba desde el cotizador público, y su lista en el panel de la plataforma. `sitio` es el campo trampa. */
  solicitarPrueba: (d: DatosSolicitud & { sitio: string; recaptcha: string | null }) => pedir<{ ok: true }>('solicitud-prueba', { cuerpo: d }),
  plataformaSolicitudes: (token: string, pase: string) => pedir<{ solicitudes: SolicitudGuardada[]; nuevas: number }>('plataforma-solicitudes', { token, pase }),
  /** Mensaje 113: datos que se dejan en el chat de ayuda, y su lista en el panel de la plataforma. `sitio` es el campo trampa. */
  contactoAyuda: (datos: DatosContacto & { sitio: string }) => pedir<{ ok: true }>('contacto-ayuda', { cuerpo: datos }),
  plataformaContactos: (token: string, pase: string) => pedir<{ contactos: ContactoAyuda[]; pendientes: number }>('plataforma-contactos', { token, pase }),
  plataformaContacto: (token: string, pase: string, id: string, accion: 'atendido' | 'pendiente' | 'borrar') => pedir<{ ok: true }>('plataforma-contacto', { cuerpo: { id, accion }, token, pase }),
  /** Mensaje 74: estado en vivo de la activación (correo, copia externa, push, respaldos, base de pruebas). */
  plataformaActivacion: (token: string, pase: string) => pedir<ResumenActivacion & { anotadas: number }>('plataforma-activacion', { token, pase }),
  plataformaPushPrueba: (token: string, pase: string, c: { escuela: string; correo: string; perfil?: string }) => pedir<ResultadoPrueba>('plataforma-push-prueba', { cuerpo: c, token, pase }),
  // Mensaje 67: CFDI 4.0 de la suscripción (Facturama).
  facturacion: (token: string) => pedir<PanelFacturacion>('facturacion', { token }),
  facturacionDatos: (token: string, datos: DatosFiscales) => pedir<PanelFacturacion>('facturacion-datos', { cuerpo: datos, token }),
  facturacionSolicitar: (token: string, pagoId: string) => pedir<CfdiPublico>('facturacion-solicitar', { cuerpo: { pagoId }, token }),
  facturacionDescargar: (token: string, id: string, formato: 'xml' | 'pdf') =>
    pedir<ArchivoCfdi>('facturacion-descargar', { token, query: `?id=${encodeURIComponent(id)}&formato=${formato}` }),
  plataformaFacturas: (token: string, pase: string) => pedir<{ estado: EstadoFacturacionPublico; comprobantes: CfdiPublico[] }>('plataforma-facturas', { token, pase }),
  plataformaFacturaDescargar: (token: string, pase: string, escuela: string, id: string, formato: 'xml' | 'pdf') =>
    pedir<ArchivoCfdi>('plataforma-factura-descargar', { token, pase, query: `?escuela=${encodeURIComponent(escuela)}&id=${encodeURIComponent(id)}&formato=${formato}` }),
  plataformaFacturaReintentar: (token: string, pase: string, escuela: string, id: string) => pedir<CfdiPublico>('plataforma-factura-reintentar', { cuerpo: { escuela, id }, token, pase }),
  plataformaFacturaCancelar: (token: string, pase: string, escuela: string, id: string, motivo: string, uuidSustitucion: string) =>
    pedir<CfdiPublico>('plataforma-factura-cancelar', { cuerpo: { escuela, id, motivo, uuidSustitucion }, token, pase }),
  // Mensaje 40: contratación de EDUGRID y suscripción (solo la administradora de la escuela).
  contratar: (token: string) => pedir<EstadoContratacion>('contratar', { token }),
  contratarOrden: (token: string, c: { plan: PlanPago; alumnosEstimados?: number; lectura: string; aceptaciones?: AceptacionEnviada[] }) =>
    pedir<{ ordenId: string; urlPago: string; modo: string }>('contratar-orden', { cuerpo: c, token }),
  contratarConfirmar: (token: string, ordenId: string) => pedir<ResultadoContratacion>('contratar-confirmar', { cuerpo: { ordenId }, token }),
  suscripcion: (token: string) => pedir<PanelSuscripcion>('suscripcion', { token }),
  suscripcionCancelar: (token: string) => pedir<ResumenSuscripcion>('suscripcion-cancelar', { cuerpo: {}, token }),
  suscripcionReanudar: (token: string) => pedir<ResumenSuscripcion>('suscripcion-reanudar', { cuerpo: {}, token }),
  suscripcionReenviar: (token: string, pagoId?: string) => pedir<{ enviado: boolean; motivo?: string }>('suscripcion-reenviar', { cuerpo: { pagoId }, token }),
  suscripcionSimular: (token: string, accion: string) => pedir<ResumenSuscripcion>('suscripcion-simular', { cuerpo: { accion }, token }),
  // Mensaje 48 (T5): añadir (prorrateado) o quitar el campus virtual desde Configuración → Suscripción.
  suscripcionCampus: (token: string, accion: 'agregar' | 'quitar') => pedir<ResultadoCambioCampus>('suscripcion-campus', { cuerpo: { accion }, token }),
  respaldoDescargar: (token: string | undefined, id: string, pc?: string) =>
    pedir<{ manifiesto: Manifiesto }>('respaldo-descargar', { query: `?id=${encodeURIComponent(id)}${pc ? `&pc=${encodeURIComponent(pc)}` : ''}`, token }),
}

/** Termina de cerrar en el servidor las sesiones que se cerraron aquí sin internet. */
export function cerrarPendientes(): void {
  if (!hayServidor()) return
  for (const t of leerPorCerrar()) void cuentaApi.cerrar(t).catch(() => undefined)
}

export function leerSesionGuardada(): SesionPublica | null {
  try {
    const raw = localStorage.getItem(CLAVE)
    return raw ? (JSON.parse(raw) as SesionPublica) : null
  } catch {
    return null
  }
}

export function guardarSesion(s: SesionPublica | null): void {
  try {
    if (s) localStorage.setItem(CLAVE, JSON.stringify(s))
    else localStorage.removeItem(CLAVE)
  } catch {
    /* sin almacenamiento */
  }
}
