import type { Database } from '../../src/data/types'
import { FaltaConfiguracion, type Ejecutor } from './db.js'
import { alertaBase, baseParaSalud, sinDireccion } from './base.js'
import { MIGRACIONES } from './esquema.js'
import { aislamiento, aplicar, asegurarEsquema, contar, leerTodo, NoEncontrado, prepararBase, type Cambio, type Operacion } from './servicio.js'
import {
  avisoConekta,
  borrarEscuela,
  borrarPlataforma,
  clienteDe,
  confirmarOrden,
  crearOrden,
  esAdminPlataforma,
  estadoEscuela,
  estadoPlataforma,
  guardarEscuela,
  guardarPlataforma,
  probarEscuela,
  probarPlataforma,
  sinCobroReal,
  type ClienteConekta,
  type ContextoConekta,
} from './conekta.js'
import { esTabla } from './tablas.js'
import { importarExcel, leerImportacion } from './importacion.js'
import { correoDe, estadoCorreo, type AdaptadorCorreo } from './correo.js'
import { recaptchaDe, type VerificadorRecaptcha } from './recaptcha.js'
import {
  aceptarInvitacion,
  cambiarPerfil,
  cambiarSubdominio,
  cerrarSesion,
  ErrorCuenta,
  escuelaPorSubdominio,
  iniciarSesion,
  invitar,
  leerPersonas,
  leerRegistro,
  leerSesion,
  listarInvitaciones,
  normalizarCorreo,
  recuperar,
  reenviarInvitacion,
  registrarEscuela,
  restablecer,
  revisarSubdominio,
  simularPrueba,
  verInvitacion,
  type Ligas,
  type Opciones,
} from './cuentas.js'
import { ROL_DE_PERFIL, type SesionPublica, type TipoPerfil } from '../../src/data/cuentaTipos.js'
import { emitirRecibo, hoyEnMexico, leerAdjunto, recordatoriosDeHoy, subirAdjunto, type ContextoCobro, type QuienCobra } from './cobro.js'
import { borrarEntrega, entregar, iniciarArchivo, leerArchivoEntrega, parteArchivo, revisarEntrega, type QuienEntrega } from './entregas.js'
import { agregarPersonal, anotarDenegado, anotarTope, asignarRol, exigirAdministrador, permisosDe, revisarOperacion, soloLoSuyo, type QuienAsigna } from './roles.js'
import { firmar } from './firma.js'
import { filtrarDatos, puedeEditar, puedeVer, type AreaId } from '../../src/lib/roles.js'
import type { CatalogoTarifas } from '../../src/lib/planes.js'
import { asignarCicloCampus, borrarMaterial, errorProducto, filtrarCampus, filtrarProducto, iniciarMaterial, leerArchivoMaterial, parteMaterial, productoDeSesion, revisarCampus, revisarCampusVencido, revisarProducto, sinCampus, terminarMaterial, tocaCampus } from './campus.js'
import { filtrarPerfil, revisarPerfil } from './perfiles.js'
import { incluyeCampus, incluyeGestion } from '../../src/lib/productos.js'
import { bloqueoTotal, campusSoloLectura, MENSAJE_CAMPUS_VENCIDO } from '../../src/lib/campusPrueba.js'
import { cancelar as cancelarPush, diagnosticoPush, enviar as enviarPush, estado as estadoPush, pushDe, suscribir as suscribirPush, textoPush, type EnviadorPush } from './push.js'
import { cambiarDestino, cambiarPrograma, descargar, estadoRespaldos, listarExternas, pendienteDeEscuela, probarDestino, respaldar, respaldosAutomaticos, restaurar, restaurarExterna, simularFalla, type QuienRespalda } from './respaldo.js'
import { copiaExternaDe, retencionDe, type CopiaExterna } from './copiaExterna.js'
import { cancelarFactura, comprobantesPlataforma, descargarCfdi, estadoPublico as estadoFacturacionPublico, guardarDatosFiscales, panelFacturacion, reintentarFactura, solicitarFactura } from './facturacion.js'
import { guardarSolicitud, leerSolicitud, listarSolicitudes } from './solicitudes.js'
import {
  avisosDelDia,
  cambiarCampus,
  cancelarSuscripcion,
  confirmarSuscripcion,
  crearOrdenSuscripcion,
  estadoContratacion,
  exigirOperable,
  pagoPorId,
  panelSuscripcion,
  reanudarSuscripcion,
  reenviarLicencia,
  revisarAltas,
  simularSuscripcion,
  type ContextoSuscripcion,
} from './suscripcion.js'
import { activacionParaSalud, ADMIN_ACTIVACION, anotarCambiosActivacion, estadoActivacion } from './activacion.js'
import { alertasDe, anotarDatos, anotarEstadoRespaldos, avisarFallos, destinatariosAlertas, horasDesde, leerMonitoreo, programacionRespaldos, respaldosAtrasados, resumenRespaldos, type Alerta, type FilaMonitoreo } from './monitoreo.js'
import { anotarError, anotarEscuela, anotarFallosCorreo, conRegistro, limpiar } from './registro.js'
import {
  activarFactor,
  altaFactor,
  anotarBitacora,
  detalleLog,
  diagnosticoPushPanel,
  emergencia,
  ENCABEZADO_PASE,
  entrarFactor,
  estadoFactor,
  exigirPanel,
  exigirPanelConekta,
  leerBitacora,
  listarLogs,
  pruebaPush,
  salirPanel,
  tablero,
  type ContextoPlataforma,
} from './plataforma.js'
import { aprobarBorrador, configurarIA, descartarBorrador, estadoIA, generarBorrador, guardarBorrador, listarBorradores, registroIA, type ContextoIA } from './ia.js'
import { proveedorIADe, type ProveedorIA } from './iaProveedor.js'
import { IA_NO_DISPONIBLE } from '../../src/lib/ia.js'
import { contarVisita, delSitio, esRobot, leerVisitas } from './visitas.js'
import { contandoFallos, ipDe, limiteGeneral, limitesActivos, mismoSecreto, reservar, tomarCupo, type NombreTope, type TopesGenerales } from './limites.js'
import { conSesionEnCookie, tokenDe } from './sesionCookie.js'
import { cambiarContacto, guardarContacto, leerContacto, listarContactos } from './contactos.js'
import { idValido, revisarValor } from './entradas.js'
import { validarGiro } from '../../src/lib/catalogoGiros.js'

export interface Entorno {
  /** Conexión a la base (se crea al pedirla para poder avisar si falta DATABASE_URL). */
  ejecutor: () => Ejecutor
  semilla: () => Database
  variables: Record<string, string | undefined>
  /** Reloj del servidor (las pruebas lo pueden adelantar). */
  ahora?: () => Date
  /** Solo pruebas: un buzón en memoria en lugar de Resend o del correo demo. */
  correo?: AdaptadorCorreo
  /** Solo pruebas: un verificador de reCAPTCHA simulado. */
  recaptcha?: VerificadorRecaptcha
  /** Solo pruebas: un servicio push simulado en lugar de web-push. */
  push?: EnviadorPush
  /** Solo pruebas: Conekta simulado (nunca llama a internet). */
  conekta?: ClienteConekta
  /** Solo pruebas: destino de la copia externa de los respaldos (si no, sale de las variables). */
  copiaExterna?: CopiaExterna
  /** Solo pruebas: catálogo de tarifas para simular un cambio de tarifas (si no, TARIFAS de src/lib/planes.ts). */
  tarifas?: CatalogoTarifas
  /** Solo pruebas: tiempo mínimo de respuesta de «recuperar» (por omisión RECUPERAR_MINIMO_MS). */
  recuperarMinimoMs?: number
  /** Mensaje 67 — solo pruebas: fetch simulado de Facturama (si no, el fetch real con las variables EDUGRID_FACTURAMA_*). */
  facturama?: typeof fetch
  /** Mensaje 99 — pruebas y servidor local: proveedor de IA simulado (si no, el de EDUGRID_IA_LLAVE; sin llave, ninguno). */
  ia?: ProveedorIA
  /** Mensaje 99 — solo pruebas: cuánto se espera al proveedor de IA. */
  iaEsperaMs?: number
  /** Mensaje 107 — solo pruebas: topes generales más chicos. */
  topes?: TopesGenerales
}

/**
 * Mensaje 65: «recuperar» tarda al menos esto exista o no la cuenta. Con cuenta se escribe en la base y se llama
 * a Resend; sin cuenta no; sin este piso, el tiempo de respuesta revelaría qué correos están registrados.
 */
export const RECUPERAR_MINIMO_MS = 1200

class Invalida extends Error {}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const listaDeTexto = (v: unknown): string[] | undefined => {
  if (v === undefined) return undefined
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v
  throw new Invalida('«quitar» debe ser una lista de nombres de campo.')
}

/** Revisa que lo que llega del navegador tenga la forma esperada antes de tocar la base. */
export function leerOperacion(cuerpo: unknown): Operacion {
  if (!esObjeto(cuerpo)) throw new Invalida('Se esperaba un objeto JSON.')
  const { op } = cuerpo
  if (op === 'reiniciar') return { op }
  if (op === 'lote') {
    const ops = cuerpo.operaciones
    if (!Array.isArray(ops) || ops.length > 500) throw new Invalida('El lote debe ser una lista de hasta 500 cambios.')
    return { op, operaciones: ops.map(leerCambio) }
  }
  return leerCambio(cuerpo)
}

function exigirValido(valor: unknown): void {
  const motivo = revisarValor(valor)
  if (motivo) throw new Invalida(motivo)
}

function leerCambio(cuerpo: unknown): Cambio {
  if (!esObjeto(cuerpo)) throw new Invalida('Se esperaba un objeto JSON.')
  const { op } = cuerpo
  if (op === 'meta') {
    if (!esObjeto(cuerpo.cambios)) throw new Invalida('Faltan los cambios.')
    exigirValido(cuerpo.cambios)
    // Mensaje 126: el giro que se guarda tiene que existir en el catálogo.
    if (cuerpo.cambios.giro !== undefined && !validarGiro(cuerpo.cambios.giro)) throw new Invalida('El giro no está en el catálogo.')
    return { op, cambios: cuerpo.cambios, quitar: listaDeTexto(cuerpo.quitar) }
  }
  if (!esTabla(cuerpo.tabla)) throw new Invalida('Tabla desconocida.')
  const tabla = cuerpo.tabla
  if (op === 'insert' || op === 'upsert') {
    const filas = cuerpo.filas
    if (!Array.isArray(filas) || !filas.every((f) => esObjeto(f) && typeof f.id === 'string' && f.id !== ''))
      throw new Invalida('Cada fila necesita un «id».')
    if (!filas.every((f) => idValido((f as { id: string }).id))) throw new Invalida('Un «id» trae caracteres que no se admiten.')
    filas.forEach(exigirValido)
    return { op, tabla, filas: filas as { id: string }[] }
  }
  if (typeof cuerpo.id !== 'string' || cuerpo.id === '') throw new Invalida('Falta el «id».')
  if (op === 'remove') return { op, tabla, id: cuerpo.id }
  if (op === 'update') {
    if (!esObjeto(cuerpo.cambios)) throw new Invalida('Faltan los cambios.')
    if ('id' in cuerpo.cambios && cuerpo.cambios.id !== cuerpo.id) throw new Invalida('No se puede cambiar el «id».')
    exigirValido(cuerpo.cambios)
    return { op, tabla, id: cuerpo.id, cambios: cuerpo.cambios, quitar: listaDeTexto(cuerpo.quitar) }
  }
  throw new Invalida('Operación desconocida.')
}

function encabezados(req: Request, variables: Entorno['variables']): Headers {
  const h = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  // Solo hace falta si la app se publica en otro dominio (por ejemplo GitHub Pages).
  const origen = req.headers.get('origin')
  const permitidos = (variables.EDUGRID_ORIGENES ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (origen && permitidos.includes(origen)) {
    h.set('access-control-allow-origin', origen)
    h.set('access-control-allow-methods', 'GET, POST, OPTIONS')
    h.set('access-control-allow-headers', `content-type, authorization, ${ENCABEZADO_PASE}`)
    h.set('access-control-expose-headers', 'x-edugrid-folio, x-edugrid-demo')
    h.set('vary', 'origin')
  }
  return h
}

const responder = (h: Headers, estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: h })

/** Mensaje 107: en producción, un ajuste que falta en el servidor no se nombra en pantalla (queda en el registro con su folio). */
export const MENSAJE_SIN_SERVICIO = 'Este servicio no está disponible por ahora. Intenta de nuevo en un momento; si sigue igual, comparte el folio con soporte.'

function fallo(h: Headers, e: unknown, v: Entorno['variables']): Response {
  // Mensaje 49: el error original queda en el registro (clasificado y limpio, con folio); aquí solo la respuesta.
  anotarError(e)
  if (e instanceof ErrorCuenta && typeof e.extra?.esperaS === 'number') h.set('retry-after', String(e.extra.esperaS))
  if (e instanceof ErrorCuenta) return responder(h, e.estado, { error: e.message, ...(e.extra ?? {}) })
  if (e instanceof Invalida) return responder(h, 400, { error: e.message })
  if (e instanceof NoEncontrado) return responder(h, 404, { error: e.message })
  // edugrid_exigir: un registro del lote no existe; Postgres ya deshizo todo el lote.
  if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P0002')
    return responder(h, 404, { error: (e as { message?: string }).message ?? 'No se encontró el registro.' })
  // Mensaje 60: si la guarda de la base detuvo este entorno, la respuesta trae su código estable. Producción nunca se detiene por la guarda.
  if (e instanceof FaltaConfiguracion)
    return responder(h, 503, { error: v.VERCEL_ENV === 'production' ? MENSAJE_SIN_SERVICIO : e.message, ...(e.codigo ? { codigo: e.codigo } : {}) })
  return responder(h, 500, { error: 'No se pudo conectar con la base de datos. Intenta de nuevo en un momento.' })
}

/**
 * Mensaje 62: la demo pública (sin sesión) es de solo lectura. El servidor rechaza cualquier escritura del
 * Colegio Demo, no solo la app que oculta botones. Solo para pruebas locales, EDUGRID_DEMO_ESCRITURA=si la
 * vuelve a abrir; en producción nunca.
 */
export const demoSoloLectura = (v: Entorno['variables']) => !((v.EDUGRID_DEMO_ESCRITURA ?? '').trim().toLowerCase() === 'si' && v.VERCEL_ENV !== 'production')
export const MENSAJE_DEMO_SOLO_LECTURA = 'La demo pública es de solo lectura: puedes explorar todo, pero los cambios no se guardan. Registra tu escuela para probar EDUGRID con tus datos.'
/** Acciones de /api/cuenta que sin sesión escribirían en el Colegio Demo. */
const ESCRIBEN_EN_DEMO = new Set([
  'respaldo-destino', 'respaldo-probar', 'respaldo-ahora', 'respaldo-programacion', 'respaldo-simular-falla', 'respaldo-restaurar', 'respaldo-restaurar-externa',
  'rol-asignar', 'rol-personal', 'cobro-recibo', 'cobro-adjunto', 'tarea-archivo-iniciar', 'tarea-archivo-parte', 'tarea-entregar', 'tarea-revisar',
  'tarea-entrega-borrar', 'conekta-orden', 'conekta-confirmar',
])

const cargarDemo = (v: Entorno['variables']) => (v.EDUGRID_SEMILLA_DEMO ?? 'si').toLowerCase() !== 'no'

/**
 * Escuela de esta petición. Por ahora todo el servidor atiende a una escuela
 * (EDUGRID_ESCUELA, «demo» si no se configura); cuando haya inicio de sesión real
 * saldrá de la cuenta de la persona, nunca de lo que mande el navegador.
 */
export const escuelaDe = (v: Entorno['variables']): string => {
  const e = (v.EDUGRID_ESCUELA ?? '').trim() || 'demo'
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(e)) throw new FaltaConfiguracion('EDUGRID_ESCUELA solo admite minúsculas, números y guiones.')
  return e
}

const opcionesDe = (v: Entorno['variables'], entorno: Entorno): Opciones => ({
  ahora: entorno.ahora ?? (() => new Date()),
  puedeSimularPrueba: (v.EDUGRID_SIMULAR_PRUEBA ?? '').toLowerCase() === 'si' || v.VERCEL_ENV === 'preview' || v.VERCEL_ENV === 'development',
  contacto: (v.EDUGRID_CONTACTO ?? '').trim(),
})

/** Sesión obligatoria: si el token no sirve, 401 y la app vuelve a pedir correo y contraseña. */
async function sesionDe(req: Request, db: Ejecutor, op: Opciones): Promise<SesionPublica> {
  const token = tokenDe(req)
  const s = token ? await leerSesion(db, token, op) : null
  if (!s) throw new ErrorCuenta(401, 'Tu sesión terminó. Vuelve a iniciar sesión.')
  anotarEscuela(s.escuela.id)
  return s
}

/**
 * Mensaje 59: el servidor impone el producto contratado en /api/cuenta, no solo la interfaz. Gestión = cobro,
 * comprobantes, recibos, recordatorios, Conekta de la escuela y respaldos (pantallas que rutaPermitida no abre con
 * solo el campus); campus = materiales del aula. Si el producto no la incluye: 403 y queda en la bitácora, aunque el
 * rol lo permitiría (también la dirección). Va antes de revisar el rol, como en /api/datos.
 */
type Funcion = 'gestion' | 'campus'
async function exigirProducto(db: Ejecutor, s: SesionPublica, funcion: Funcion, que: string, op: Opciones): Promise<void> {
  const p = productoDeSesion(s)
  if (funcion === 'gestion' ? incluyeGestion(p) : incluyeCampus(p)) return
  const sin = funcion === 'gestion' ? 'con solo el campus contratado' : 'sin tener contratado el campus virtual'
  await anotarDenegado(db, s, `Intentó ${que} ${sin}`, op.ahora())
  throw new ErrorCuenta(
    403,
    funcion === 'gestion'
      ? 'Tu escuela contrató solo el campus virtual: esta función es de la gestión escolar. El intento quedó en la bitácora.'
      : 'Tu escuela no tiene contratado el campus virtual. El intento quedó en la bitácora.',
  )
}

/** Mensaje 115: ¿la escuela sigue en la prueba gratis (o su suscripción está suspendida)? Sus topes de correo son más cortos. */
const enPrueba = (s: SesionPublica): boolean => !s.escuela.suscripcion || s.escuela.suscripcion.bloqueada

/** Qué perfiles incluye el área de quien invita o consulta invitaciones: el administrador, todos; el personal con rol, los de su área. */
const invitaA = (s: SesionPublica, nivel: 'lectura' | 'total') => {
  const p = permisosDe(s)
  return (t: TipoPerfil): boolean => !p || (t !== 'administrador' && (nivel === 'lectura' ? puedeVer : puedeEditar)(p, t === 'docente' ? 'docentes' : 'alumnos'))
}

/**
 * Quién usa el cobro: con sesión, su escuela, su rol y su ficha; sin sesión, la escuela demo
 * (igual que /api/datos, la demo es pública y nunca manda correos de verdad).
 */
async function quienCobra(req: Request, db: Ejecutor, op: Opciones, entorno: Entorno, nivel: 'lectura' | 'total' = 'total'): Promise<QuienCobra> {
  if (tokenDe(req)) {
    const s = await sesionDe(req, db, op)
    if (s.escuela.pruebaVencida) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
    if (!s.perfil) throw new ErrorCuenta(403, 'Elige con qué perfil quieres entrar.')
    await exigirProducto(db, s, 'gestion', 'usar el cobro', op)
    // Personal con rol: el cobro es del área «Pagos» (consultar o, para cambiar, «Todo»).
    const p = permisosDe(s)
    if (p && !(nivel === 'lectura' ? puedeVer(p, 'pagos') : puedeEditar(p, 'pagos'))) {
      await anotarDenegado(db, s, 'Intentó usar el cobro sin permiso de Pagos', op.ahora())
      throw new ErrorCuenta(403, 'Tu rol no incluye Pagos.')
    }
    return { escuela: s.escuela.id, demo: false, rol: ROL_DE_PERFIL[s.perfil.tipo], personaId: s.perfil.referencia, usuarioId: s.usuario.id, prueba: enPrueba(s) }
  }
  const escuela = escuelaDe(entorno.variables)
  await prepararBase(db, escuela, entorno.semilla, cargarDemo(entorno.variables))
  return { escuela, demo: true, rol: 'demo', personaId: 'demo', usuarioId: null }
}

/**
 * Quién entrega o revisa tareas (Mensaje 41). Con sesión, su perfil (el personal con rol necesita «Tareas»).
 * Sin sesión es la demo pública: la app dice con qué persona del Colegio Demo entró (rol, persona y nombre),
 * igual que en el resto de la demo, que no pide contraseña.
 */
async function quienEntrega(req: Request, db: Ejecutor, op: Opciones, entorno: Entorno, como: Record<string, unknown>): Promise<QuienEntrega> {
  if (tokenDe(req)) {
    const s = await sesionDe(req, db, op)
    // Mensaje 54: con prueba de campus registrada, aunque la de la gestión haya terminado se consultan las tareas del campus.
    if (bloqueoTotal(s)) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
    if (!s.perfil) throw new ErrorCuenta(403, 'Elige con qué perfil quieres entrar.')
    const p = permisosDe(s)
    if (p && !puedeVer(p, 'tareas')) {
      await anotarDenegado(db, s, 'Intentó ver o revisar entregas de tareas sin permiso de Tareas', op.ahora())
      throw new ErrorCuenta(403, 'Tu rol no incluye Tareas.')
    }
    const rol = ROL_DE_PERFIL[s.perfil.tipo]
    // Mensaje 51: solo campus → solo tareas de curso. Mensaje 59 (espejo): solo gestión → ninguna tarea de curso.
    const producto = productoDeSesion(s)
    return { escuela: s.escuela.id, demo: false, rol, personaId: s.perfil.referencia, nombre: s.perfil.nombre || s.usuario.nombre, usuarioId: s.usuario.id, administradora: rol === 'admin' && !p, soloConsulta: !!p && !puedeEditar(p, 'tareas'), soloCampus: producto === 'campus', sinCampus: !incluyeCampus(producto), campusSoloLectura: campusSoloLectura(s), anotar: (motivo: string) => anotarDenegado(db, s, motivo, op.ahora()) }
  }
  const escuela = escuelaDe(entorno.variables)
  await prepararBase(db, escuela, entorno.semilla, cargarDemo(entorno.variables))
  const rol = como.rol
  const personaId = typeof como.persona === 'string' ? como.persona.slice(0, 80) : ''
  if ((rol !== 'admin' && rol !== 'docente' && rol !== 'familia' && rol !== 'alumno') || !personaId) throw new ErrorCuenta(400, 'Entra a la demo con una persona para entregar o revisar tareas.')
  const nombre = typeof como.nombre === 'string' && como.nombre.trim() ? como.nombre.trim().slice(0, 120) : 'Colegio Demo'
  return { escuela, demo: true, rol, personaId, nombre, usuarioId: null, administradora: rol === 'admin' }
}

/** Fecha de hoy para saber si una entrega va fuera de tiempo: la demo vive en su día simulado; las escuelas, en México. */
const hoyDeEntrega = (q: QuienEntrega, hoyCliente: unknown, ahora: Date) => (q.demo && typeof hoyCliente === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(hoyCliente) ? hoyCliente : hoyEnMexico(ahora))

/**
 * Mensaje 54: una escuela que usa solo el campus, con la prueba del campus vencida, tampoco cambia su configuración
 * (invitaciones, roles y personal): todo es parte del campus en solo lectura. Con gestión, esto sigue igual.
 */
async function exigirCampusEscribible(db: Ejecutor, s: SesionPublica, que: string, op: Opciones): Promise<void> {
  if (!campusSoloLectura(s) || s.escuela.producto !== 'campus') return
  await anotarDenegado(db, s, `Intentó ${que} con la prueba del campus vencida (solo lectura)`, op.ahora())
  throw new ErrorCuenta(403, MENSAJE_CAMPUS_VENCIDO, { campus: 'solo-lectura' })
}

/** Personal con rol: exige el área (consulta o «Todo»); si no, 403 y queda en la bitácora. */
async function exigirArea(db: Ejecutor, s: SesionPublica, areas: AreaId[], nivel: 'lectura' | 'total', que: string, op: Opciones): Promise<void> {
  if (s.perfil?.tipo !== 'administrador') throw new ErrorCuenta(403, 'Solo el personal de la escuela puede hacerlo.')
  const p = permisosDe(s)
  if (!p || areas.some((a) => (nivel === 'lectura' ? puedeVer(p, a) : puedeEditar(p, a)))) return
  await anotarDenegado(db, s, `Intentó ${que}`, op.ahora())
  throw new ErrorCuenta(403, 'Tu rol no incluye esta sección.')
}

/** Quién asigna roles: el administrador de la escuela; sin sesión, la demo pública (Colegio Demo). */
async function quienAsigna(req: Request, db: Ejecutor, op: Opciones, entorno: Entorno): Promise<QuienAsigna> {
  if (tokenDe(req)) {
    const s = await sesionDe(req, db, op)
    if (s.escuela.pruebaVencida) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
    await exigirAdministrador(db, s, 'asignar roles o dar de alta personal', op.ahora())
    await exigirCampusEscribible(db, s, 'asignar roles o dar de alta personal', op)
    return { escuela: s.escuela.id, staffId: s.perfil?.referencia ?? null, nombre: s.perfil?.nombre || s.usuario.nombre }
  }
  const escuela = escuelaDe(entorno.variables)
  await prepararBase(db, escuela, entorno.semilla, cargarDemo(entorno.variables))
  return { escuela, staffId: null, nombre: 'Colegio Demo' }
}

/** Respaldo: solo el administrador de la escuela; sin sesión, la demo pública (Colegio Demo). */
async function quienRespalda(req: Request, db: Ejecutor, op: Opciones, entorno: Entorno): Promise<QuienRespalda> {
  if (tokenDe(req)) {
    const s = await sesionDe(req, db, op)
    if (s.escuela.pruebaVencida) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
    await exigirProducto(db, s, 'gestion', 'usar Respaldo y almacenamiento', op)
    await exigirAdministrador(db, s, 'usar Respaldo y almacenamiento', op.ahora())
    return { escuela: s.escuela.id, staffId: s.perfil?.referencia ?? null, nombre: s.perfil?.nombre || s.usuario.nombre }
  }
  const escuela = escuelaDe(entorno.variables)
  await prepararBase(db, escuela, entorno.semilla, cargarDemo(entorno.variables))
  return { escuela, staffId: null, nombre: 'Colegio Demo' }
}

/** Conekta de la escuela (Mensaje 29): solo el administrador, con sesión (la demo pública no conecta llaves). */
async function quienConecta(req: Request, db: Ejecutor, op: Opciones): Promise<string> {
  if (!tokenDe(req)) throw new ErrorCuenta(401, 'Inicia sesión con la cuenta de tu escuela para conectar Conekta. En el Colegio Demo no se guardan llaves.')
  const s = await sesionDe(req, db, op)
  if (s.escuela.pruebaVencida) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
  await exigirProducto(db, s, 'gestion', 'ver o cambiar las llaves de Conekta', op)
  await exigirAdministrador(db, s, 'ver o cambiar las llaves de Conekta', op.ahora())
  return s.escuela.id
}

/**
 * Panel de la plataforma (Mensajes 29 y 49): solo los correos de EDUGRID_ADMINS_PLATAFORMA, con sesión.
 * El segundo factor (pase en «x-edugrid-pase») lo revisa api/_lib/plataforma.ts en cada acción.
 */
async function contextoPlataforma(req: Request, db: Ejecutor, op: Opciones, v: Entorno['variables']): Promise<ContextoPlataforma> {
  const sesion = await sesionDe(req, db, op)
  return { db, sesion, token: tokenDe(req) ?? '', pase: req.headers.get(ENCABEZADO_PASE), variables: v, ahora: op.ahora() }
}

/** Cuenta Conekta de EDUGRID (Mensaje 29): administración de la plataforma con segundo factor (Mensaje 49). */
async function exigirPlataforma(req: Request, db: Ejecutor, op: Opciones, v: Entorno['variables'], accion: string): Promise<void> {
  await exigirPanelConekta(await contextoPlataforma(req, db, op, v), accion)
}

/**
 * Solo pruebas (nunca en producción): EDUGRID_PRUEBA_FALLA=<acción>[,<acción>] hace que esa acción de
 * /api/cuenta falle con un error interno, para probar de punta a punta el folio y el registro. El mensaje
 * repite a propósito el cuerpo recibido: la prueba comprueba que el registro lo limpia.
 */
async function fallaDePrueba(req: Request, db: Ejecutor, op: Opciones, v: Entorno['variables'], accion: string): Promise<void> {
  if (v.VERCEL_ENV === 'production') return
  const lista = (v.EDUGRID_PRUEBA_FALLA ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  if (!lista.includes(accion)) return
  if (tokenDe(req)) await sesionDe(req, db, op)
  const cuerpo = req.method === 'POST' ? await req.text().catch(() => '') : ''
  throw new TypeError(`Falla simulada de prueba en ${accion} con el cuerpo ${JSON.stringify(cuerpo)}`)
}

/** La sesión dice si la persona administra la plataforma (para mostrarle la sección de EDUGRID). */
const conPlataforma = <T,>(r: T, v: Entorno['variables']): T => {
  const s = r as unknown as { usuario?: { correo?: string }; sesion?: { usuario?: { correo?: string } } }
  if (s.usuario?.correo) return { ...r, plataforma: esAdminPlataforma(s.usuario.correo, v) }
  if (s.sesion?.usuario?.correo) return { ...r, sesion: { ...s.sesion, plataforma: esAdminPlataforma(s.sesion.usuario.correo, v) } }
  return r
}

/**
 * El cron de Vercel manda «Authorization: Bearer <CRON_SECRET>». Con CRON_SECRET configurado se
 * exige; sin él, la ruta solo funciona fuera de producción (para probarla en desarrollo y vista previa).
 */
function cronAutorizado(req: Request, v: Entorno['variables']): boolean {
  const secreto = (v.CRON_SECRET ?? '').trim()
  if (secreto) return mismoSecreto(tokenDe(req), secreto)
  return v.VERCEL_ENV !== 'production'
}

/**
 * /api/datos — GET devuelve todo; POST guarda un cambio.
 * Con sesión, la escuela sale de la cuenta (nunca de lo que mande el navegador);
 * sin sesión, es la escuela demo (botón «Ver demo»).
 */
/**
 * Mensaje 47: quién usa el campus virtual. Siempre con sesión de EDUGRID (sin demo pública ni invitados); el
 * personal con rol necesita «Tareas».
 */
async function quienCampus(req: Request, db: Ejecutor, op: Opciones, escribe = false): Promise<SesionPublica> {
  if (!tokenDe(req)) throw new ErrorCuenta(401, 'El campus virtual solo está disponible con la cuenta de tu escuela.')
  const s = await sesionDe(req, db, op)
  if (bloqueoTotal(s)) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
  // Mensaje 54: con la prueba del campus vencida, el material se consulta pero no se sube ni se borra.
  if (escribe && campusSoloLectura(s)) {
    await anotarDenegado(db, s, 'Intentó subir o borrar material del campus con la prueba del campus vencida (solo lectura)', op.ahora())
    throw new ErrorCuenta(403, MENSAJE_CAMPUS_VENCIDO, { campus: 'solo-lectura' })
  }
  if (!s.perfil) throw new ErrorCuenta(403, 'Elige con qué perfil quieres entrar.')
  await exigirProducto(db, s, 'campus', 'usar los materiales del campus virtual', op)
  const p = permisosDe(s)
  if (p && !puedeVer(p, 'tareas')) {
    await anotarDenegado(db, s, 'Intentó usar el campus virtual sin permiso de Tareas', op.ahora())
    throw new ErrorCuenta(403, 'Tu rol no incluye Tareas.')
  }
  return s
}

/**
 * Mensaje 68: importación desde Excel. Solo el personal administrativo de la escuela con sesión (la demo pública no
 * escribe); pasa por los mismos filtros que /api/datos (producto, rol, suscripción) y se escribe en UNA transacción.
 */
async function importar(req: Request, db: Ejecutor, op: Opciones, cuerpo: Record<string, unknown>) {
  const s = await sesionDe(req, db, op)
  if (bloqueoTotal(s)) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
  if (s.perfil?.tipo !== 'administrador') {
    await anotarDenegado(db, s, 'Intentó importar desde Excel sin ser personal administrativo', op.ahora())
    throw new ErrorCuenta(403, 'Solo la administración de la escuela puede importar desde Excel.')
  }
  const peticion = leerImportacion(cuerpo)
  const operacion: Operacion = { op: 'lote', operaciones: peticion.cambios }
  const fuera = await revisarProducto(db, s, operacion)
  if (fuera) {
    await anotarDenegado(db, s, fuera, op.ahora())
    throw new ErrorCuenta(403, errorProducto(s))
  }
  const motivo = await revisarOperacion(db, s, operacion)
  if (motivo) {
    await anotarDenegado(db, s, `Importación desde Excel: ${motivo}`, op.ahora())
    throw new ErrorCuenta(403, 'Tu rol no permite esta importación. El intento quedó en la bitácora.')
  }
  // Con la suscripción suspendida no entran alumnos nuevos (402), igual que en /api/datos.
  await revisarAltas(db, s.escuela.id, operacion, op.ahora())
  return importarExcel(db, s, peticion, op.ahora())
}

async function manejarDatosSinRegistro(req: Request, entorno: Entorno): Promise<Response> {
  const h = encabezados(req, entorno.variables)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
  try {
    if (req.method !== 'GET' && req.method !== 'POST') return responder(h, 405, { error: 'Método no permitido.' })
    let operacion: Operacion | null = null
    if (req.method === 'POST') {
      let cuerpo: unknown
      try {
        cuerpo = await req.json()
      } catch {
        throw new Invalida('El cuerpo no es JSON válido.')
      }
      operacion = leerOperacion(cuerpo)
      // Mensaje 41: las entregas solo se crean, revisan o borran con /api/cuenta/tarea-* (ahí se revisa quién y qué).
      const cambios = operacion.op === 'lote' ? operacion.operaciones : operacion.op === 'reiniciar' ? [] : [operacion]
      if (cambios.some((c) => c.op !== 'meta' && c.tabla === 'homeworkSubmissions'))
        return responder(h, 403, { error: 'Las entregas de tareas se guardan desde «Entregar tarea».' })
      // Mensaje 47: el campus virtual exige sesión de EDUGRID; la demo pública no lo escribe.
      if (!tokenDe(req) && tocaCampus(operacion)) return responder(h, 403, { error: 'El campus virtual solo está disponible con la cuenta de tu escuela.' })
      // Mensaje 62: sin sesión es la demo pública, de solo lectura (también «reiniciar»).
      if (!tokenDe(req) && demoSoloLectura(entorno.variables)) return responder(h, 403, { error: MENSAJE_DEMO_SOLO_LECTURA, demo: 'solo-lectura' })
      if (operacion.op === 'reiniciar' && (entorno.variables.EDUGRID_PERMITIR_REINICIO ?? 'si').toLowerCase() === 'no')
        return responder(h, 403, { error: 'Restablecer los datos demo está desactivado en este servidor.' })
    }
    const db = entorno.ejecutor()
    let escuela = escuelaDe(entorno.variables)
    let demo = true
    // Mensaje 30: ?ciclo=activo trae de las tablas que crecen por ciclo solo lo del ciclo activo.
    const soloCicloActivo = new URL(req.url).searchParams.get('ciclo') === 'activo'
    if (tokenDe(req)) {
      const sesion = await sesionDe(req, db, opcionesDe(entorno.variables, entorno))
      // Mensaje 54: con prueba de campus registrada, al terminar la prueba de la gestión se sigue consultando el campus.
      if (bloqueoTotal(sesion)) return responder(h, 402, { error: 'La prueba gratis de tu escuela terminó.', prueba: 'vencida' })
      if (!sesion.perfil) return responder(h, 403, { error: 'Elige con qué perfil quieres entrar.' })
      // Restablecer carga la semilla DEMO: en una escuela real borraría sus datos.
      if (operacion?.op === 'reiniciar') return responder(h, 403, { error: 'Restablecer datos demo solo existe en el Colegio Demo.' })
      escuela = sesion.escuela.id
      demo = false
      // Roles del personal: cada consulta y cada cambio se revisan aquí, no solo en el menú.
      const permisos = permisosDe(sesion)
      if (!operacion) {
        const inicio = Date.now()
        // Mensaje 47: del campus, cada perfil recibe solo los cursos que le tocan.
        // Mensaje 51: después, por producto (con solo el campus, solo la lista TABLAS_CAMPUS_PRODUCTO).
        // Mensaje 59: con solo la gestión («base»), sin cursos, materiales ni tareas de curso; «ambos», igual que siempre.
        // Docente, familia y alumnado reciben solo lo de su perfil (perfiles.ts); el personal con rol, sus áreas (roles.ts).
        const completo = await leerTodo(db, escuela, { soloCicloActivo })
        const todo = filtrarProducto(filtrarPerfil(filtrarCampus(completo, sesion), sesion, sinCobroReal(completo.meta.conekta?.modo, entorno.variables)), sesion)
        return medido(db, h, escuela, inicio, soloLoSuyo(permisos ? filtrarDatos(todo, permisos, sesion.perfil.referencia) : todo, sesion), soloCicloActivo)
      }
      // Mensaje 54: con la prueba del campus vencida, el campus es de solo lectura (también para la dirección).
      const campusVencido = await revisarCampusVencido(db, sesion, operacion)
      if (campusVencido) {
        await anotarDenegado(db, sesion, campusVencido, (entorno.ahora ?? (() => new Date()))())
        return responder(h, 403, { error: MENSAJE_CAMPUS_VENCIDO, campus: 'solo-lectura' })
      }
      // Mensaje 51: primero el producto (con solo el campus no se escribe en tablas de gestión, ni la dirección).
      // Mensaje 59: y el espejo (con solo la gestión no se escribe en cursos, materiales ni tareas de curso).
      const fueraDelProducto = await revisarProducto(db, sesion, operacion)
      if (fueraDelProducto) {
        await anotarDenegado(db, sesion, fueraDelProducto, (entorno.ahora ?? (() => new Date()))())
        return responder(h, 403, { error: errorProducto(sesion) })
      }
      const motivo = (await revisarOperacion(db, sesion, operacion)) ?? (await revisarPerfil(db, sesion, operacion)) ?? (await revisarCampus(db, sesion, operacion))
      if (motivo) {
        await anotarDenegado(db, sesion, motivo, (entorno.ahora ?? (() => new Date()))())
        return responder(h, 403, { error: 'Tu rol no permite este cambio. El intento quedó en la bitácora.' })
      }
      // Mensaje 40: con la suscripción suspendida no se registran alumnos ni cargos nuevos (402). Leer y exportar, siempre.
      await revisarAltas(db, escuela, operacion, (entorno.ahora ?? (() => new Date()))())
      // Mensaje 52: con solo el campus, el ciclo de los grupos nuevos lo pone el servidor (los ciclos no viajan).
      operacion = firmar(await asignarCicloCampus(db, sesion, operacion, (entorno.ahora ?? (() => new Date()))()), sesion)
    }
    await prepararBase(db, escuela, entorno.semilla, demo && cargarDemo(entorno.variables))
    // Mensaje 62: la app lee este encabezado para no mandar cambios de la demo (se quedan solo en el navegador).
    if (demo && demoSoloLectura(entorno.variables)) h.set('x-edugrid-demo', 'solo-lectura')
    if (!operacion) {
      const inicio = Date.now()
      // Mensaje 47: sin sesión (demo pública) no viaja nada del campus.
      return medido(db, h, escuela, inicio, sinCampus(await leerTodo(db, escuela, { soloCicloActivo })), soloCicloActivo)
    }
    await aplicar(db, escuela, operacion, entorno.semilla)
    return responder(h, 200, { ok: true })
  } catch (e) {
    return fallo(h, e, entorno.variables)
  }
}

/**
 * Respuesta de /api/datos con su medición (Mensaje 30): «Server-Timing» para verla en el navegador
 * y, cada 5 minutos por escuela, el tiempo y el tamaño en «monitoreo_escuelas» para /api/salud.
 * Solo la descarga completa cuenta (la del ciclo activo es más chica y confundiría la tendencia).
 */
async function medido(db: Ejecutor, h: Headers, escuela: string, inicio: number, cuerpo: unknown, soloCicloActivo: boolean): Promise<Response> {
  const texto = JSON.stringify(cuerpo)
  const ms = Date.now() - inicio
  const bytes = Buffer.byteLength(texto)
  h.set('server-timing', `datos;dur=${ms};desc="${Math.round(bytes / 1024)} KB"`)
  if (!soloCicloActivo) await anotarDatos(db, escuela, { at: new Date().toISOString(), ms, bytes })
  return new Response(texto, { status: 200, headers: h })
}

/** Dirección de la app para las ligas de los correos. */
function urlApp(req: Request, v: Entorno['variables']): string {
  const fija = (v.EDUGRID_URL_APP ?? '').trim().replace(/\/+$/, '')
  if (fija) return fija
  const origen = req.headers.get('origin')
  const permitidos = (v.EDUGRID_ORIGENES ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (origen && permitidos.includes(origen)) return origen
  return new URL(req.url).origin
}

async function leerCuerpo(req: Request): Promise<Record<string, unknown>> {
  try {
    const c = (await req.json()) as unknown
    return typeof c === 'object' && c !== null && !Array.isArray(c) ? (c as Record<string, unknown>) : {}
  } catch {
    throw new Invalida('El cuerpo no es JSON válido.')
  }
}

/**
 * /api/cuenta/<acción> — inicio de sesión real y alta de escuelas.
 *   POST registro        Alta de escuela + administrador (wizard). Abre sesión.
 *   POST iniciar         Correo + contraseña. Abre sesión.
 *   POST cerrar          Cierra la sesión del token.
 *   GET  sesion          Sesión actual (usuario, perfiles, escuela y prueba).
 *   POST perfil          Cambia el perfil con el que se usa la app.
 *   POST recuperar       Manda la liga para crear una contraseña nueva.
 *   POST restablecer     Con esa liga, pone la contraseña nueva y entra.
 *   POST invitar         (administrador) Invita por correo a docentes, familias y alumnos.
 *   GET  invitaciones    (administrador) Invitaciones de la escuela con su estado.
 *   POST reenviar        (administrador) Reenvía una invitación con liga nueva.
 *   GET  invitacion      Datos de una invitación (?token=…).
 *   POST aceptar         Acepta la invitación con su contraseña y entra.
 *   POST prueba          (solo desarrollo y vista previa) Vence o reinicia la prueba de 30 días.
 *   POST cobro-recibo    Emite (o devuelve) el recibo de un pago con folio único y lo manda por correo.
 *   POST cobro-recordatorios  Crea los recordatorios automáticos de hoy (3 días antes) y los manda por correo.
 *   POST cobro-adjunto   Guarda el comprobante de un depósito (foto o PDF, hasta 2 MB).
 *   GET  cobro-adjunto   Entrega un comprobante (?id=…) a la escuela o a quien lo subió.
 *   Mensaje 41 — entrega de tareas (sin sesión: la demo, con «como» = { rol, persona, nombre }):
 *   POST tarea-archivo-iniciar  Revisa tarea, formato, tipo y tamaño y aparta el archivo (foto 5, audio 10, video 25, archivo 10 MB).
 *   POST tarea-archivo-parte    Agrega una parte del archivo (base64, en orden; ninguna petición pasa de 4.5 MB).
 *   POST tarea-entregar         Entrega (texto o archivo ya subido): revisa el tipo real y registra quién entregó y la versión.
 *   POST tarea-revisar          (docente de la tarea o administración) Marca la entrega como revisada, con comentario.
 *   POST tarea-entrega-borrar   (administración) Elimina una entrega y su archivo; queda en la bitácora.
 *   GET  tarea-archivo          El archivo de una entrega por partes (?id=<entrega>&parte=n) a quien puede verlo.
 *   POST rol-asignar     (administrador) Cambia el rol de una persona del personal (nunca el propio).
 *   POST rol-personal    (administrador) Da de alta a una persona del personal con su rol.
 *   GET  respaldo        (administrador) Destino, programación e historial de respaldos.
 *   POST respaldo-destino / respaldo-probar / respaldo-ahora / respaldo-programacion / respaldo-restaurar
 *   GET  respaldo-descargar  El paquete de un respaldo (?id=…; con ?pc=<código>, la PC vinculada lo marca descargado).
 *   GET|POST respaldo-automatico  Cron de Vercel (CRON_SECRET): respalda las escuelas cuyo horario llegó y avisa los fallos.
 *   GET  respaldo-externa    (administrador) Copias de la escuela fuera de Neon (R2/S3), de la más nueva a la más vieja.
 *   POST respaldo-restaurar-externa  (administrador) Restaura desde una copia externa ({ clave, confirmacion: 'RESTAURAR' }).
 *   GET  conekta / POST conekta-guardar · conekta-probar · conekta-borrar   (administrador) Cuenta Conekta de la escuela.
 *   POST conekta-orden · conekta-confirmar   (familia o alumno) Pago en línea con la cuenta Conekta de la escuela.
 *   POST conekta-aviso?escuela=…   Aviso de pagos (webhook) de Conekta.
 *   GET  plataforma-conekta / POST plataforma-conekta-guardar · -probar · -borrar   (administrador de la plataforma)
 *   Mensaje 40 — contratación de EDUGRID (administrador de la escuela):
 *   GET  contratar            Plan, precios con IVA, documentos (versión y hash), aceptación vigente y token de lectura.
 *   POST contratar-orden      Guarda la aceptación (evidencia) y crea la orden en la cuenta Conekta de EDUGRID.
 *   POST contratar-confirmar  Al volver de Conekta: suscripción + licencia EDU-AAAA-NNNN + correo con 2 PDF.
 *   GET  suscripcion          Panel: estado, pagos, licencias, aceptaciones y avisos que no llegaron por correo.
 *   POST suscripcion-cancelar · suscripcion-reanudar · suscripcion-reenviar
 *   POST suscripcion-simular  (solo desarrollo y vista previa) Mueve fechas para probar avisos y suspensión.
 *   POST suscripcion-campus   (Mensaje 48) { accion: 'agregar' | 'quitar' } — añade (prorrateado) o quita el campus virtual.
 *   POST contacto-ayuda       (Mensaje 113, sin sesión) Guarda los datos que una persona deja en el chat de ayuda.
 *   GET  plataforma-contactos / POST plataforma-contacto   (administrador de la plataforma) Los lee, marca o borra.
 *   POST solicitud-prueba     (Mensaje 61, sin sesión, reCAPTCHA) Solicitud de prueba gratuita desde el cotizador.
 *   GET  plataforma-solicitudes   (administrador de la plataforma) Las solicitudes recibidas.
 *   Mensaje 99 — IA del campus (ia.ts; sin EDUGRID_IA_LLAVE, ia-estado responde «no disponible» y lo demás 404):
 *   GET  ia-estado       Si la IA existe y está encendida para este perfil; a la administración, también uso y tope del mes.
 *   POST ia-config       (administrador) Enciende o apaga la IA y cambia el tope mensual.
 *   GET  ia-registro     (administrador) Quién generó, editó y aprobó cada borrador, sin su contenido.
 *   GET  ia-borradores   (docente) Sus borradores de un curso (?curso=…).
 *   POST ia-generar · ia-guardar · ia-aprobar · ia-descartar   (docente) Solo ia-aprobar crea la tarea o el material.
 *   GET|POST suscripcion-avisos  Cron diario (CRON_SECRET): avisos de vencimiento/suspensión y licencias pendientes.
 */
async function exigirRecaptcha(verificador: VerificadorRecaptcha, token: unknown, req: Request, accion: string): Promise<void> {
  if (verificador.demo) return
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null
  const r = await verificador.verificar(token, ip)
  if (r.ok) return
  console.warn(`[edugrid-recaptcha] ${accion} rechazado: ${r.motivo ?? 'sin motivo'}`)
  throw new ErrorCuenta(400, 'No pudimos confirmar que eres una persona (reCAPTCHA). Recarga la página e intenta de nuevo.')
}

/** Mensaje 99: IA del campus. Siempre con cuenta y campus contratado; la demo solo sabe si la función existe. */
async function manejarIA(req: Request, h: Headers, db: Ejecutor, op: Opciones, entorno: Entorno, accion: string): Promise<Response> {
  const ctx: ContextoIA = { proveedor: entorno.ia ?? proveedorIADe(entorno.variables), variables: entorno.variables, ahora: op.ahora(), espera: entorno.iaEsperaMs }
  const url = new URL(req.url)
  if (req.method === 'GET') {
    if (accion === 'ia-estado') {
      if (!ctx.proveedor) return responder(h, 200, IA_NO_DISPONIBLE)
      if (!tokenDe(req)) return responder(h, 200, { ...IA_NO_DISPONIBLE, disponible: true })
      const s = await sesionDe(req, db, op)
      // Sin campus, con el campus en solo lectura o con la prueba terminada no hay nada que mostrar: no es un error.
      if (bloqueoTotal(s) || campusSoloLectura(s) || !incluyeCampus(productoDeSesion(s))) return responder(h, 200, IA_NO_DISPONIBLE)
      return responder(h, 200, await estadoIA(db, s, ctx))
    }
    if (accion === 'ia-borradores') return responder(h, 200, await listarBorradores(db, await quienCampus(req, db, op), url.searchParams.get('curso'), ctx))
    if (accion === 'ia-registro') return responder(h, 200, await registroIA(db, await quienCampus(req, db, op), ctx))
    return responder(h, 404, { error: 'Acción desconocida.' })
  }
  const s = await quienCampus(req, db, op, true)
  const cuerpo = await leerCuerpo(req)
  switch (accion) {
    case 'ia-config':
      return responder(h, 200, await configurarIA(db, s, cuerpo, ctx))
    case 'ia-generar':
      return responder(h, 201, await generarBorrador(db, s, cuerpo, ctx))
    case 'ia-guardar':
      return responder(h, 200, await guardarBorrador(db, s, cuerpo, ctx))
    case 'ia-aprobar':
      return responder(h, 201, await aprobarBorrador(db, s, cuerpo, ctx))
    case 'ia-descartar':
      return responder(h, 200, await descartarBorrador(db, s, cuerpo, ctx))
    default:
      return responder(h, 404, { error: 'Acción desconocida.' })
  }
}

async function manejarCuentaSinRegistro(req: Request, entorno: Entorno): Promise<Response> {
  const h = encabezados(req, entorno.variables)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
  const url = new URL(req.url)
  const accion = url.pathname.replace(/\/+$/, '').split('/').pop() ?? ''
  const v = entorno.variables
  try {
    const op = opcionesDe(v, entorno)
    const db = entorno.ejecutor()
    const correo = entorno.correo ?? correoDe(v)
    // Mensaje 30: cada respaldo se copia además fuera de Neon (R2/S3; «pendiente» si no está configurado).
    const copia = entorno.copiaExterna ?? copiaExternaDe(v)
    // Mensaje 66: cuántas copias externas diarias y semanales se conservan.
    const retencion = retencionDe(v)
    // La liga de invitación se muestra en pantalla fuera de producción: con correo demo, y también en las
    // vistas previas y en desarrollo aunque haya RESEND_API_KEY (el correo de prueba no llega a nadie).
    // En producción nunca: ahí la liga solo viaja por correo.
    const ligas: Ligas = { app: urlApp(req, v), correo, mostrar: v.VERCEL_ENV !== 'production' && (correo.demo || v.VERCEL_ENV === 'preview' || v.VERCEL_ENV === 'development') }
    const metodo = req.method
    const post = metodo === 'POST'
    // Mensaje 107: topes reforzados (acceso, contraseña, registro, ligas y segundo factor).
    const ip = ipDe(req)
    const apartar = (...pedidos: [NombreTope, string][]) => reservar(db, v, op.ahora(), pedidos)
    /** Solo cuenta si la liga no sirvió (401, 404 o 410). */
    const conLiga = async <T,>(token: unknown, fn: () => Promise<T>): Promise<T> =>
      contandoFallos([await apartar(['ligaIp', ip], ['ligaToken', typeof token === 'string' ? token.slice(0, 200) : ''])], (e) => e === 401 || e === 404 || e === 410, fn)
    /** Mensaje 115: ligas con el tope diario de correos de la escuela (el correo demo no envía, así que no cuenta). */
    const conTopes = (s: SesionPublica): Ligas => ({
      ...ligas,
      ...(correo.demo ? {} : { cupo: (n: number) => tomarCupo(db, v, op.ahora(), 'invitaciones', s.escuela.id, enPrueba(s), n) }),
      apartarReenvio: (id: string) => apartar(['reenviarInvitacion', `${s.escuela.id}|${id}`]),
    })
    const cobro = (): ContextoCobro => ({ correo, app: ligas.app, ahora: op.ahora(), cupo: (q, n) => tomarCupo(db, v, op.ahora(), 'cobro', q.escuela, q.prueba === true, n) })
    if (metodo === 'GET' && accion === 'sesion') return responder(h, 200, conPlataforma(await sesionDe(req, db, op), v))
    const conekta = (): ContextoConekta => ({ variables: v, cliente: clienteDe(v, entorno.conekta), ahora: op.ahora(), app: ligas.app })
    if (accion.startsWith('conekta') || accion.startsWith('plataforma-')) await asegurarEsquema(db)
    await fallaDePrueba(req, db, op, v, accion)
    // Mensaje 49: panel de la plataforma (segundo factor, tablero, registro de errores, bitácora, emergencia).
    if (accion.startsWith('plataforma-') && !accion.startsWith('plataforma-conekta')) {
      const ctx = await contextoPlataforma(req, db, op, v)
      if (metodo === 'GET') {
        if (accion === 'plataforma-2fa') return responder(h, 200, await estadoFactor(ctx))
        if (accion === 'plataforma-tablero') return responder(h, 200, await tablero(ctx))
        if (accion === 'plataforma-logs') return responder(h, 200, await listarLogs(ctx, url.searchParams))
        if (accion === 'plataforma-log') return responder(h, 200, await detalleLog(ctx, url.searchParams.get('folio')))
        if (accion === 'plataforma-bitacora') return responder(h, 200, await leerBitacora(ctx))
        // Mensaje 113: datos que se dejaron en el chat de ayuda.
        if (accion === 'plataforma-contactos') return responder(h, 200, await listarContactos(ctx))
        // Mensaje 61: solicitudes de prueba del cotizador público.
        if (accion === 'plataforma-solicitudes') return responder(h, 200, await listarSolicitudes(ctx))
        // Mensaje 69: estado de las llaves VAPID (sin valores).
        if (accion === 'plataforma-push') return responder(h, 200, await diagnosticoPushPanel(ctx, entorno.push))
        // Mensaje 74: panel de activación (correo, copia externa, push, respaldos y base de pruebas) con el paso que falta.
        if (accion === 'plataforma-activacion') {
          await exigirPanel(ctx)
          const ahora = ctx.ahora
          const r = estadoActivacion({ variables: v, copia, filas: await leerMonitoreo(db), atrasados: await respaldosAtrasados(db, ahora), programacion: await programacionRespaldos(db), ahora, pushInyectado: Boolean(entorno.push) })
          const anotadas = await anotarCambiosActivacion(db, r, (accionB, detalle) => anotarBitacora(db, ADMIN_ACTIVACION, accionB, ahora, { detalle }))
          return responder(h, 200, { ...r, anotadas })
        }
        // Mensaje 67: comprobantes (CFDI) de la suscripción de todas las escuelas.
        if (accion === 'plataforma-facturas') {
          await exigirPanel(ctx)
          return responder(h, 200, { estado: estadoFacturacionPublico(v), comprobantes: await comprobantesPlataforma(db) })
        }
        if (accion === 'plataforma-factura-descargar') {
          const admin = await exigirPanel(ctx)
          const escuelaCfdi = url.searchParams.get('escuela') ?? ''
          const archivo = await descargarCfdi(db, escuelaCfdi, url.searchParams.get('id'), url.searchParams.get('formato'), { variables: v, ahora: ctx.ahora, pedir: entorno.facturama, actor: admin })
          await anotarBitacora(db, admin, 'cfdi-descargar', ctx.ahora, { escuela: escuelaCfdi, detalle: `Descargó ${archivo.nombre}` })
          return responder(h, 200, archivo)
        }
      }
      if (post) {
        const c = await leerCuerpo(req)
        if (accion === 'plataforma-2fa-alta') return responder(h, 200, await altaFactor(ctx))
        if (accion === 'plataforma-2fa-activar' || accion === 'plataforma-2fa-entrar') {
          const tope = await apartar(['factor', `${ctx.sesion.escuela.id}|${ctx.sesion.usuario.id}`])
          return responder(h, 200, await contandoFallos([tope], (e) => e === 400 || e === 429, () => (accion === 'plataforma-2fa-activar' ? activarFactor(ctx, c.codigo) : entrarFactor(ctx, c.codigo))))
        }
        if (accion === 'plataforma-contacto') return responder(h, 200, await cambiarContacto(ctx, c))
        if (accion === 'plataforma-salir') return responder(h, 200, await salirPanel(ctx))
        if (accion === 'plataforma-factura-reintentar' || accion === 'plataforma-factura-cancelar') {
          const admin = await exigirPanel(ctx)
          const escuelaCfdi = typeof c.escuela === 'string' ? c.escuela : ''
          const fctx = { variables: v, ahora: ctx.ahora, pedir: entorno.facturama, actor: admin }
          if (accion === 'plataforma-factura-reintentar') return responder(h, 200, await reintentarFactura(db, escuelaCfdi, c.id, (id) => pagoPorId(db, escuelaCfdi, id), fctx))
          return responder(h, 200, await cancelarFactura(db, escuelaCfdi, c, fctx))
        }
        if (accion === 'plataforma-emergencia') return responder(h, 200, await emergencia(ctx, c))
        // Mensaje 69: push de prueba a una persona elegida (escuela + correo); el resultado queda en la bitácora.
        if (accion === 'plataforma-push-prueba') return responder(h, 200, await pruebaPush(ctx, c, entorno.push ?? pushDe(v)))
        // Mensaje 62: la demo pública ya no se restablece desde la demo; solo la administración de la plataforma,
        // con su segundo factor, vuelve a cargar la semilla del Colegio Demo (por ejemplo, después de actualizarla).
        if (accion === 'plataforma-demo-restablecer') {
          const admin = await exigirPanel(ctx)
          if ((v.EDUGRID_PERMITIR_REINICIO ?? 'si').toLowerCase() === 'no') return responder(h, 403, { error: 'Restablecer los datos demo está desactivado en este servidor.' })
          const demo = escuelaDe(v)
          await prepararBase(db, demo, entorno.semilla, false)
          await aplicar(db, demo, { op: 'reiniciar' }, entorno.semilla)
          await anotarBitacora(db, admin, 'demo-restablecer', ctx.ahora, { escuela: demo, detalle: 'Restableció los datos del Colegio Demo' })
          return responder(h, 200, { ok: true })
        }
      }
      return responder(h, 404, { error: 'Acción desconocida.' })
    }
    // Mensaje 40: contratación de EDUGRID (solo el administrador de la escuela; funciona aunque la prueba
    // haya terminado o la suscripción esté suspendida, justo para poder pagar).
    if (accion === 'contratar' || accion.startsWith('contratar-') || accion.startsWith('suscripcion') || accion.startsWith('facturacion')) {
      await asegurarEsquema(db)
      const sus = (): ContextoSuscripcion => ({
        variables: v,
        cliente: clienteDe(v, entorno.conekta),
        correo,
        ahora: op.ahora(),
        app: ligas.app,
        ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null,
        agente: req.headers.get('user-agent'),
        puedeSimular: op.puedeSimularPrueba && v.VERCEL_ENV !== 'production',
        tarifas: entorno.tarifas,
        pedirFacturama: entorno.facturama,
      })
      if (accion === 'suscripcion-avisos' && (metodo === 'GET' || post)) {
        if (!cronAutorizado(req, v)) return responder(h, 401, { error: 'No autorizado.' })
        return responder(h, 200, await avisosDelDia(db, sus()))
      }
      const s = await sesionDe(req, db, op)
      await exigirAdministrador(db, s, 'contratar o administrar la suscripción a EDUGRID', op.ahora())
      if (metodo === 'GET' && accion === 'contratar') return responder(h, 200, await estadoContratacion(db, s, sus()))
      if (metodo === 'GET' && accion === 'suscripcion') return responder(h, 200, await panelSuscripcion(db, s, sus()))
      // Mensaje 67: datos fiscales de la escuela y sus comprobantes (CFDI) de la suscripción.
      if (accion.startsWith('facturacion')) {
        const fctx = { variables: v, ahora: op.ahora(), pedir: entorno.facturama }
        if (metodo === 'GET' && accion === 'facturacion') return responder(h, 200, await panelFacturacion(db, s.escuela.id, v))
        if (metodo === 'GET' && accion === 'facturacion-descargar') return responder(h, 200, await descargarCfdi(db, s.escuela.id, url.searchParams.get('id'), url.searchParams.get('formato'), fctx))
        if (!post) return responder(h, 405, { error: 'Método no permitido.' })
        const c = await leerCuerpo(req)
        if (accion === 'facturacion-datos') {
          await guardarDatosFiscales(db, s.escuela.id, c, op.ahora())
          return responder(h, 200, await panelFacturacion(db, s.escuela.id, v))
        }
        if (accion === 'facturacion-solicitar') {
          const pagoId = typeof c.pagoId === 'string' ? c.pagoId : ''
          return responder(h, 200, await solicitarFactura(db, s.escuela.id, pagoId ? await pagoPorId(db, s.escuela.id, pagoId) : null, fctx))
        }
        return responder(h, 404, { error: 'Acción desconocida.' })
      }
      if (!post) return responder(h, 405, { error: 'Método no permitido.' })
      const c = await leerCuerpo(req)
      switch (accion) {
        case 'contratar-orden':
          return responder(h, 201, await crearOrdenSuscripcion(db, s, c, sus()))
        case 'contratar-confirmar':
          return responder(h, 200, await confirmarSuscripcion(db, s, c.ordenId, sus()))
        case 'suscripcion-cancelar':
          return responder(h, 200, await cancelarSuscripcion(db, s, sus()))
        case 'suscripcion-reanudar':
          return responder(h, 200, await reanudarSuscripcion(db, s, sus()))
        case 'suscripcion-reenviar':
          return responder(h, 200, await reenviarLicencia(db, s, c.pagoId, sus()))
        case 'suscripcion-simular':
          return responder(h, 200, await simularSuscripcion(db, s, c.accion, sus()))
        case 'suscripcion-campus':
          return responder(h, 200, await cambiarCampus(db, s, c, sus()))
        default:
          return responder(h, 404, { error: 'Acción desconocida.' })
      }
    }
    if (metodo === 'GET' && accion === 'conekta') return responder(h, 200, await estadoEscuela(db, await quienConecta(req, db, op)))
    if (metodo === 'GET' && accion === 'plataforma-conekta') {
      await exigirPlataforma(req, db, op, v, accion)
      return responder(h, 200, await estadoPlataforma(db, v))
    }
    if (metodo === 'GET' && accion === 'invitaciones') {
      const sesion = await sesionDe(req, db, op)
      await exigirArea(db, sesion, ['alumnos', 'docentes'], 'lectura', 'ver las invitaciones', op)
      return responder(h, 200, { demo: correo.demo, ligas: ligas.mostrar, invitaciones: await listarInvitaciones(db, sesion, op, invitaA(sesion, 'lectura')) })
    }
    if (metodo === 'GET' && accion === 'escuela') return responder(h, 200, await escuelaPorSubdominio(db, url.searchParams.get('subdominio')))
    if (metodo === 'GET' && accion === 'subdominio-libre') return responder(h, 200, await revisarSubdominio(db, url.searchParams.get('subdominio')))
    if (metodo === 'GET' && accion === 'invitacion') {
      const token = url.searchParams.get('token')
      return responder(h, 200, await conLiga(token, () => verInvitacion(db, token, op)))
    }
    if (metodo === 'GET' && accion === 'tarea-archivo') {
      const como = { rol: url.searchParams.get('rol'), persona: url.searchParams.get('persona'), nombre: url.searchParams.get('nombre') }
      return responder(h, 200, await leerArchivoEntrega(db, await quienEntrega(req, db, op, entorno, como), url.searchParams.get('id'), Number(url.searchParams.get('parte') ?? 0)))
    }
    if (metodo === 'GET' && accion === 'cobro-adjunto') return responder(h, 200, await leerAdjunto(db, await quienCobra(req, db, op, entorno, 'lectura'), url.searchParams.get('id')))
    if (accion === 'respaldo-automatico' && (metodo === 'GET' || post)) {
      if (!cronAutorizado(req, v)) return responder(h, 401, { error: 'No autorizado.' })
      const c = post ? await leerCuerpo(req) : {}
      const ahora = op.ahora()
      const r = await respaldosAutomaticos(db, ahora, c.forzar === true && v.VERCEL_ENV !== 'production', { copia, retencion, presupuestoMs: Number(v.EDUGRID_PRESUPUESTO_CRON_MS) || 20_000 })
      // Nunca en silencio: cada fallo (y cada escuela atrasada) se avisa por correo o, sin correo, en el log y en /api/salud.
      const alertas: Alerta[] = alertasDe(
        r.resultados.map((x) => ({ escuela: x.escuela, respaldo: { at: ahora.toISOString(), estado: x.estado, motivo: x.motivo, ...(x.externa ? { externa: x.externa } : {}) }, datos: null })),
        await respaldosAtrasados(db, ahora),
        Number.POSITIVE_INFINITY,
      ).filter((a) => a.nivel === 'critica')
      // Mensaje 66: además, las escuelas cuya copia externa lleva más de 48 horas sin éxito (según el monitoreo).
      for (const a of alertasDe(await leerMonitoreo(db), [], Number.POSITIVE_INFINITY, { ahora, configurada: copia.configurada }))
        if (a.tipo === 'copia-externa' && /horas sin éxito/.test(a.texto)) alertas.push(a)
      const aviso = await avisarFallos(correo, destinatariosAlertas(v), alertas, ahora)
      const bitacora = await bitacoraCopiaExterna(db, copia, alertas, ahora)
      // Mensaje 74: cada cambio de estado del panel de activación queda en la bitácora (sin secretos ni datos personales).
      const filasM = await leerMonitoreo(db)
      const atrasadosM = await respaldosAtrasados(db, ahora)
      const programacion = await programacionRespaldos(db)
      const activacion = estadoActivacion({ variables: v, copia, filas: filasM, atrasados: atrasadosM, programacion, ahora, pushInyectado: Boolean(entorno.push) })
      const activacionAnotadas = await anotarCambiosActivacion(db, activacion, (accionB, detalle) => anotarBitacora(db, ADMIN_ACTIVACION, accionB, ahora, { detalle }))
      // Mensaje 76: el estado del respaldo automático (al día, falló, vencido…) queda en la bitácora cada vez que cambia.
      const respaldoEstado = resumenRespaldos(filasM, atrasadosM, programacion, ahora)
      const respaldoAnotado = await anotarEstadoRespaldos(db, respaldoEstado, (accionB, detalle) => anotarBitacora(db, 'sistema:respaldos', accionB, ahora, { detalle }))
      return responder(h, 200, { ...r, copiaExterna: copia.nombre, alertas, aviso, bitacora, activacion: activacionParaSalud(activacion), activacionAnotadas, respaldo: { estado: respaldoEstado.estado, texto: respaldoEstado.texto, anotado: respaldoAnotado } })
    }
    if (metodo === 'GET' && accion === 'respaldo') {
      const q = await quienRespalda(req, db, op, entorno)
      await pendienteDeEscuela(db, q, op.ahora(), { copia, retencion })
      return responder(h, 200, await estadoRespaldos(db, q.escuela, op.ahora()))
    }
    if (metodo === 'GET' && accion === 'respaldo-descargar')
      return responder(h, 200, await descargar(db, await quienRespalda(req, db, op, entorno), url.searchParams.get('id'), url.searchParams.get('pc'), op.ahora()))
    if (metodo === 'GET' && accion === 'respaldo-externa') return responder(h, 200, await listarExternas(await quienRespalda(req, db, op, entorno), copia))
    // Mensaje 47: archivo de un material del campus (a quien ve el curso).
    if (metodo === 'GET' && accion === 'campus-material-archivo')
      return responder(h, 200, await leerArchivoMaterial(db, await quienCampus(req, db, op), url.searchParams.get('id'), Number(url.searchParams.get('parte') ?? '0')))
    if (accion.startsWith('ia-') && (metodo === 'GET' || post)) return await manejarIA(req, h, db, op, entorno, accion)
    if (!post) return responder(h, metodo === 'GET' ? 404 : 405, { error: 'Acción desconocida.' })
    // Mensaje 62: la demo pública no escribe (los recordatorios automáticos solo responden que no hay nada).
    if (!tokenDe(req) && demoSoloLectura(v)) {
      if (accion === 'cobro-recordatorios') return responder(h, 200, { creados: 0, enviados: 0 })
      if (ESCRIBEN_EN_DEMO.has(accion)) return responder(h, 403, { error: MENSAJE_DEMO_SOLO_LECTURA, demo: 'solo-lectura' })
    }
    const cuerpo = await leerCuerpo(req)
    // reCAPTCHA v3 antes de registrar una escuela o aceptar una invitación (Mensaje 23).
    if (accion === 'registro' || accion === 'aceptar' || accion === 'solicitud-prueba') await exigirRecaptcha(entorno.recaptcha ?? recaptchaDe(v), cuerpo.recaptcha, req, accion)
    switch (accion) {
      // Mensaje 113: chat de ayuda. Solo el campo trampa, que una persona no ve, se responde como si se guardara.
      case 'contacto-ayuda': {
        const datos = leerContacto(cuerpo)
        if (!delSitio(req, v.EDUGRID_ORIGENES)) return responder(h, 403, { error: 'Abre EDUGRID en tu navegador para dejar tus datos.' })
        if (cuerpo.sitio) return responder(h, 201, { ok: true })
        await apartar(['contactoIp', ip], ['contactoSitio', 'sitio'])
        await guardarContacto(db, datos, op.ahora())
        return responder(h, 201, { ok: true })
      }
      // Mensaje 61: solicitud de prueba desde el cotizador. Se guarda con estado «nueva»; no envía correos.
      case 'solicitud-prueba': {
        const datos = leerSolicitud(cuerpo)
        if (!delSitio(req, v.EDUGRID_ORIGENES)) return responder(h, 403, { error: 'Abre EDUGRID en tu navegador para enviar tu solicitud.' })
        if (cuerpo.sitio) return responder(h, 201, { ok: true })
        await apartar(['solicitudIp', ip], ['solicitudSitio', 'sitio'])
        await guardarSolicitud(db, datos, op.ahora())
        return responder(h, 201, { ok: true })
      }
      case 'registro': {
        const datos = leerRegistro(cuerpo)
        const tope = await apartar(['registroIp', ip])
        // Solo cuentan las escuelas que sí se crean: corregir un dato o elegir otra dirección no gasta el tope.
        const nueva = await registrarEscuela(db, datos, op, escuelaDe(v)).catch(async (e: unknown) => {
          await tope.devolver()
          throw e
        })
        return responder(h, 201, nueva)
      }
      case 'iniciar': {
        const quien = normalizarCorreo(cuerpo.correo).slice(0, 254)
        // Primero lo de esta IP: si ya se pasó, sus intentos dejan de contar para el correo y no bloquean a su dueño en otro lugar.
        const reservas = [await apartar(['iniciarIp', ip], ['iniciarCorreoIp', ip && quien && `${quien}|${ip}`])]
        reservas.push(await apartar(['iniciarCorreo', quien]))
        return responder(h, 200, conPlataforma(await contandoFallos(reservas, (e) => e === 401, () => iniciarSesion(db, cuerpo, op)), v))
      }
      case 'cerrar': {
        const t = tokenDe(req)
        if (t) await cerrarSesion(db, t, op)
        return responder(h, 200, { ok: true })
      }
      case 'perfil':
        return responder(h, 200, conPlataforma(await cambiarPerfil(db, await sesionDe(req, db, op), cuerpo.perfilId, op), v))
      case 'recuperar': {
        // Misma respuesta exista o no el correo, salga o no el correo, y nunca con la liga (solo viaja por correo).
        // Mensaje 65: si el correo no salió, el motivo queda en el registro de errores (con folio, sin datos personales).
        // Mensaje 107: el tope cuenta por correo escrito, exista o no la cuenta; tampoco revela quién está registrado.
        await apartar(['recuperarIp', ip], ['recuperarCorreo', normalizarCorreo(cuerpo.correo).slice(0, 254)])
        const inicio = Date.now()
        const envios = await recuperar(db, cuerpo.correo, ligas, op)
        const fallos = envios.flatMap((e) => (!e.enviado && e.error ? [e.error] : []))
        if (fallos.length) await anotarFallosCorreo(db, req, op.ahora(), fallos, v.VERCEL_ENV === 'production')
        const espera = (entorno.recuperarMinimoMs ?? RECUPERAR_MINIMO_MS) - (Date.now() - inicio)
        if (espera > 0) await new Promise((listo) => setTimeout(listo, espera))
        return responder(h, 200, { ok: true, demo: correo.demo, mensaje: 'Si el correo existe, recibirás una liga para restablecer tu contraseña.' })
      }
      case 'restablecer':
        return responder(h, 200, await conLiga(cuerpo.token, () => restablecer(db, cuerpo, op)))
      case 'invitar': {
        const sesion = await sesionDe(req, db, op)
        if (sesion.escuela.pruebaVencida) return responder(h, 402, { error: 'La prueba gratis de tu escuela terminó.', prueba: 'vencida' })
        await exigirCampusEscribible(db, sesion, 'invitar personas', op)
        const personas = leerPersonas(cuerpo)
        // Personal: solo el administrador. Docentes: área Docentes. Familias y alumnos: Alumnos.
        if (personas.some((p) => p.tipo === 'administrador')) await exigirAdministrador(db, sesion, 'invitar personal administrativo', op.ahora())
        if (personas.some((p) => p.tipo === 'docente')) await exigirArea(db, sesion, ['docentes'], 'total', 'invitar docentes', op)
        if (personas.some((p) => p.tipo === 'familia' || p.tipo === 'alumno')) await exigirArea(db, sesion, ['alumnos'], 'total', 'invitar familias o alumnado', op)
        const resultados = await invitar(db, sesion, personas, conTopes(sesion), op)
        const pendientes = resultados.filter((x) => x.estado === 'sin-cupo').length
        if (pendientes) await anotarTope(db, sesion, op.ahora())
        return responder(h, 200, { correo: correo.nombre, demo: correo.demo, resultados })
      }
      case 'reenviar': {
        const sesion = await sesionDe(req, db, op)
        if (sesion.escuela.pruebaVencida) return responder(h, 402, { error: 'La prueba gratis de tu escuela terminó.', prueba: 'vencida' })
        await exigirArea(db, sesion, ['alumnos', 'docentes'], 'total', 'reenviar invitaciones', op)
        await exigirCampusEscribible(db, sesion, 'reenviar invitaciones', op)
        const resultado = await reenviarInvitacion(db, sesion, cuerpo.id, conTopes(sesion), op, invitaA(sesion, 'total')).catch(async (e: unknown) => {
          if (e instanceof ErrorCuenta && e.estado === 403) await anotarDenegado(db, sesion, 'Intentó reenviar una invitación fuera de su área', op.ahora())
          if (e instanceof ErrorCuenta && e.extra?.tope) await anotarTope(db, sesion, op.ahora())
          throw e
        })
        return responder(h, 200, { correo: correo.nombre, demo: correo.demo, resultado })
      }
      case 'aceptar':
        return responder(h, 200, await conLiga(cuerpo.token, () => aceptarInvitacion(db, cuerpo, op)))
      case 'subdominio': {
        const sesion = await sesionDe(req, db, op)
        await exigirAdministrador(db, sesion, 'cambiar la dirección de la escuela', op.ahora())
        return responder(h, 200, await cambiarSubdominio(db, sesion, cuerpo.subdominio, op))
      }
      case 'prueba': {
        const sesion = await sesionDe(req, db, op)
        await exigirAdministrador(db, sesion, 'simular la prueba gratis', op.ahora())
        return responder(h, 200, await simularPrueba(db, sesion, cuerpo.accion, op))
      }
      case 'respaldo-destino': {
        const q = await quienRespalda(req, db, op, entorno)
        return responder(h, 200, await cambiarDestino(db, q.escuela, cuerpo, op.ahora()))
      }
      case 'respaldo-probar':
        return responder(h, 200, await probarDestino(db, await quienRespalda(req, db, op, entorno), op.ahora(), { copia, retencion }))
      case 'respaldo-ahora':
        return responder(h, 201, await respaldar(db, await quienRespalda(req, db, op, entorno), 'manual', op.ahora(), { copia, retencion }))
      case 'respaldo-programacion': {
        const q = await quienRespalda(req, db, op, entorno)
        return responder(h, 200, await cambiarPrograma(db, q.escuela, cuerpo, op.ahora()))
      }
      case 'respaldo-simular-falla': {
        // Solo para probar la caída al destino EDUGRID; los destinos de nube son demo en este mensaje.
        if (v.VERCEL_ENV === 'production') return responder(h, 404, { error: 'Acción desconocida.' })
        const q = await quienRespalda(req, db, op, entorno)
        return responder(h, 200, await simularFalla(db, q.escuela, cuerpo.falla, op.ahora()))
      }
      case 'respaldo-restaurar':
        return responder(h, 200, await restaurar(db, await quienRespalda(req, db, op, entorno), cuerpo, op.ahora(), { copia, retencion }))
      case 'respaldo-restaurar-externa':
        return responder(h, 200, await restaurarExterna(db, await quienRespalda(req, db, op, entorno), cuerpo, op.ahora(), copia))
      case 'importar':
        return responder(h, 200, await importar(req, db, op, cuerpo))
      case 'rol-asignar':
        return responder(h, 200, await asignarRol(db, await quienAsigna(req, db, op, entorno), cuerpo, op.ahora()))
      case 'rol-personal':
        return responder(h, 201, await agregarPersonal(db, await quienAsigna(req, db, op, entorno), cuerpo, op.ahora()))
      case 'cobro-recibo':
        return responder(h, 200, await emitirRecibo(db, await quienCobra(req, db, op, entorno), cuerpo.pagoId, cobro()))
      case 'cobro-recordatorios':
        // Al abrir la app los pide cualquiera del personal; si su rol no cobra, no se crea nada.
        if (tokenDe(req)) {
          const s = await sesionDe(req, db, op)
          // Mensaje 59: el producto antes que el rol (con solo el campus, 403 y bitácora; la app ya no lo pide).
          await exigirProducto(db, s, 'gestion', 'pedir los recordatorios de cobro', op)
          const p = permisosDe(s)
          if (p && !puedeEditar(p, 'pagos')) return responder(h, 200, { creados: 0, enviados: 0 })
        }
        return responder(h, 200, await recordatoriosDeHoy(db, await quienCobra(req, db, op, entorno), cuerpo.hoy, cobro()))
      case 'cobro-adjunto':
        return responder(h, 201, await subirAdjunto(db, await quienCobra(req, db, op, entorno), cuerpo, op.ahora()))
      // Mensaje 41: entrega de tareas (archivo en partes, entrega, revisión y borrado por la administración).
      case 'tarea-archivo-iniciar':
        return responder(h, 201, await iniciarArchivo(db, await quienEntrega(req, db, op, entorno, esObjeto(cuerpo.como) ? cuerpo.como : {}), cuerpo, op.ahora()))
      case 'tarea-archivo-parte':
        return responder(h, 200, await parteArchivo(db, await quienEntrega(req, db, op, entorno, esObjeto(cuerpo.como) ? cuerpo.como : {}), cuerpo))
      case 'tarea-entregar': {
        const q = await quienEntrega(req, db, op, entorno, esObjeto(cuerpo.como) ? cuerpo.como : {})
        return responder(h, 201, await entregar(db, q, cuerpo, op.ahora(), hoyDeEntrega(q, cuerpo.hoy, op.ahora())))
      }
      case 'tarea-revisar':
        return responder(h, 200, await revisarEntrega(db, await quienEntrega(req, db, op, entorno, esObjeto(cuerpo.como) ? cuerpo.como : {}), cuerpo, op.ahora()))
      case 'tarea-entrega-borrar':
        return responder(h, 200, await borrarEntrega(db, await quienEntrega(req, db, op, entorno, esObjeto(cuerpo.como) ? cuerpo.como : {}), cuerpo, op.ahora()))
      // Mensaje 47: material en archivo del campus (PDF o imagen, en partes, igual que las entregas).
      case 'campus-material-iniciar':
        return responder(h, 201, await iniciarMaterial(db, await quienCampus(req, db, op, true), cuerpo, op.ahora()))
      case 'campus-material-parte':
        return responder(h, 200, await parteMaterial(db, await quienCampus(req, db, op, true), cuerpo))
      case 'campus-material-terminar':
        return responder(h, 201, await terminarMaterial(db, await quienCampus(req, db, op, true), cuerpo, op.ahora()))
      case 'campus-material-borrar':
        return responder(h, 200, await borrarMaterial(db, await quienCampus(req, db, op, true), cuerpo))
      // Mensaje 29: cuenta Conekta de la escuela (la llave privada nunca sale del servidor).
      case 'conekta-guardar':
        return responder(h, 200, await guardarEscuela(db, await quienConecta(req, db, op), cuerpo, conekta()))
      case 'conekta-probar':
        return responder(h, 200, await probarEscuela(db, await quienConecta(req, db, op), conekta()))
      case 'conekta-borrar':
        return responder(h, 200, await borrarEscuela(db, await quienConecta(req, db, op), op.ahora()))
      case 'conekta-orden': {
        const q = await quienCobra(req, db, op, entorno, 'lectura')
        // Mensaje 40: suspendida, la plataforma deja de recibir pagos de familias (402).
        if (!q.demo) await exigirOperable(db, q.escuela, op.ahora())
        return responder(h, 201, await crearOrden(db, q, cuerpo, conekta()))
      }
      case 'conekta-confirmar':
        return responder(h, 200, await confirmarOrden(db, await quienCobra(req, db, op, entorno, 'lectura'), cuerpo.ordenId, { ...conekta(), cobro: { correo, app: ligas.app, ahora: op.ahora() } }))
      case 'conekta-aviso':
        // Aviso (webhook) de Conekta: sin sesión; el servidor vuelve a consultar la orden con la llave de la escuela.
        return responder(h, 200, await avisoConekta(db, url.searchParams.get('escuela'), cuerpo, { ...conekta(), cobro: { correo, app: ligas.app, ahora: op.ahora() } }))
      // Mensaje 29: cuenta Conekta de EDUGRID (solo el administrador de la plataforma).
      case 'plataforma-conekta-guardar':
        await exigirPlataforma(req, db, op, v, accion)
        return responder(h, 200, await guardarPlataforma(db, cuerpo, conekta()))
      case 'plataforma-conekta-probar':
        await exigirPlataforma(req, db, op, v, accion)
        return responder(h, 200, await probarPlataforma(db, conekta()))
      case 'plataforma-conekta-borrar':
        await exigirPlataforma(req, db, op, v, accion)
        return responder(h, 200, await borrarPlataforma(db, v))
      default:
        return responder(h, 404, { error: 'Acción desconocida.' })
    }
  } catch (e) {
    return fallo(h, e, entorno.variables)
  }
}

/** Versión desplegada: el commit (Vercel o GitHub) y el entorno. La app publica la misma en /version.json. */
const versionDe = (v: Entorno['variables']) => ({
  commit: (v.VERCEL_GIT_COMMIT_SHA || v.GITHUB_SHA || v.EDUGRID_VERSION || 'local').slice(0, 12),
  entorno: v.VERCEL_ENV || 'local',
  ...(v.VERCEL_DEPLOYMENT_ID ? { despliegue: v.VERCEL_DEPLOYMENT_ID } : {}),
})

/**
 * Mensaje 66: la copia externa que falla, que lleva más de 48 horas sin éxito o que no está configurada
 * queda en la bitácora de la plataforma (panel de /plataforma), además del correo de alertas. Nunca
 * rompe el cron: si la bitácora no se puede escribir, queda en el log.
 */
async function bitacoraCopiaExterna(db: Ejecutor, copia: CopiaExterna, alertas: Alerta[], ahora: Date): Promise<number> {
  const entradas: { accion: string; escuela?: string; detalle: string }[] = alertas
    .filter((a) => a.tipo === 'copia-externa')
    .map((a) => ({ accion: /horas sin éxito/.test(a.texto) ? 'copia-externa-vencida' : 'copia-externa-fallo', escuela: a.escuela, detalle: a.texto }))
  if (!copia.configurada) entradas.push({ accion: 'copia-externa-pendiente', detalle: `Copia externa no configurada: ${copia.motivo ?? 'faltan las variables EDUGRID_S3_*'}` })
  let n = 0
  for (const e of entradas)
    await anotarBitacora(db, 'sistema:respaldos', e.accion, ahora, { escuela: e.escuela ?? null, detalle: e.detalle }).then(
      () => void n++,
      (err: unknown) => console.error('[edugrid-alerta] no se anotó en la bitácora de la plataforma:', e.accion, err instanceof Error ? err.message : err),
    )
  return n
}

/** Mensaje 66: la copia externa en /api/salud, sin llaves, bucket ni rutas (el detalle por escuela solo con token). */
function saludCopiaExterna(copia: CopiaExterna, filas: FilaMonitoreo[], ahora: Date, retencion: ReturnType<typeof retencionDe>) {
  const okAt = filas.flatMap((f) => (f.respaldo?.externaOkAt ? [f.respaldo.externaOkAt] : [])).sort()
  const ultima = okAt.at(-1) ?? null
  return {
    destino: copia.nombre.replace(/\s*\([^)]*\)/g, ''),
    configurada: copia.configurada,
    proteccion: !copia.configurada ? null : copia.cifrada ? 'cifrada (AES-256-GCM) en un bucket privado' : 'bucket privado con llaves de acceso (sin cifrado propio)',
    ...(copia.configurada ? {} : { aviso: copia.motivo ?? 'pendiente de configurar' }),
    retencion,
    ultima: ultima ? { at: ultima, horas: horasDesde(ultima, ahora) } : null,
    // La escuela con la copia buena más vieja: si pasa de 48 horas hay alerta crítica.
    masAtrasada: okAt[0] ? { at: okAt[0], horas: horasDesde(okAt[0], ahora) } : null,
  }
}

/** /api/salud con detalle por escuela: «Authorization: Bearer <EDUGRID_TOKEN_SALUD>» (o ?token=). */
function saludConDetalle(req: Request, v: Entorno['variables']): boolean {
  const token = (v.EDUGRID_TOKEN_SALUD ?? '').trim()
  if (token.length < 16) return false
  return mismoSecreto(tokenDe(req), token) || mismoSecreto(new URL(req.url).searchParams.get('token'), token)
}

/**
 * /api/salud — para revisar desde el celular (y el monitor externo) que todo está conectado.
 * Mensaje 30: además de la migración, trae la versión desplegada, la base de este entorno (huella),
 * la copia externa de los respaldos y el monitoreo por escuela: último respaldo automático y su
 * estado, último tiempo de /api/datos y las alertas. Sin datos personales. El detalle por escuela
 * (su id) solo con el token de monitoreo; sin él, solo totales.
 */
async function manejarSaludSinRegistro(req: Request, entorno: Entorno): Promise<Response> {
  const h = encabezados(req, entorno.variables)
  const inicio = Date.now()
  const v = entorno.variables
  try {
    const escuela = escuelaDe(v)
    const db = entorno.ejecutor()
    await prepararBase(db, escuela, entorno.semilla, cargarDemo(v))
    const conteos = await contar(db, escuela)
    const [ver] = await db.consulta('select max(version)::int as v from "edugrid_migraciones"')
    const ahora = (entorno.ahora ?? (() => new Date()))()
    const copia = entorno.copiaExterna ?? copiaExternaDe(v)
    const filas = await leerMonitoreo(db)
    const atrasados = await respaldosAtrasados(db, ahora)
    // Mensaje 76: estado del respaldo automático según la programación de cada escuela; cada cambio va a la bitácora
    // (también si el cron dejó de correr: el monitor externo consulta esta ruta).
    const programacion = await programacionRespaldos(db)
    const estadoRespaldo = resumenRespaldos(filas, atrasados, programacion, ahora)
    await anotarEstadoRespaldos(db, estadoRespaldo, (accionB, detalle) => anotarBitacora(db, 'sistema:respaldos', accionB, ahora, { detalle }))
    const lentoMs = Number(v.EDUGRID_DATOS_LENTO_MS) || 3000
    const alertas = alertasDe(filas, atrasados, lentoMs, { ahora, configurada: copia.configurada })
    if (!copia.configurada) alertas.push({ nivel: 'aviso', texto: `Copia de respaldos fuera de Neon: ${copia.motivo ?? 'pendiente de configurar'}`, tipo: 'copia-externa' })
    // Mensaje 69: push a medio configurar (alguna variable puesta pero falta otra o no sirve) es un aviso; sin
    // ninguna variable es el estado normal antes de activarlo y solo se informa en «pushDiagnostico».
    const diagPush = diagnosticoPush(v)
    if (!entorno.push && (diagPush.estado === 'incompleto' || diagPush.estado === 'invalido'))
      alertas.push({ nivel: 'aviso', texto: `Notificaciones push: ${textoPush(diagPush)}. ${diagPush.pasos[0] ?? ''}`.trim() })
    const salCorreo = estadoCorreo(v)
    if (!salCorreo.listo) alertas.push({ nivel: v.VERCEL_ENV === 'production' ? 'critica' : 'aviso', texto: `Correo: ${salCorreo.diagnostico}` })
    // Mensaje 60: producción sin EDUGRID_BASE_PRODUCCION (o con otra base) no se detiene, pero es alerta crítica.
    const base = baseParaSalud(v)
    const sinSeparar = alertaBase(base)
    if (sinSeparar) alertas.push({ nivel: 'critica', texto: sinSeparar })
    const tiempos = filas.flatMap((f) => (f.datos ? [f.datos.ms] : [])).sort((a, b) => a - b)
    const respaldos = filas.flatMap((f) => (f.respaldo ? [f.respaldo] : []))
    const detalle = saludConDetalle(req, v)
    return responder(h, 200, {
      ok: true,
      mensaje: 'EDUGRID está conectado a la base de datos.',
      escuela,
      aislamiento: aislamiento(db) === 'rls' ? 'Row Level Security por escuela' : 'Filtro por escuela en cada consulta (el rol de la base omite RLS)',
      migracion: Number(ver?.v ?? 0),
      migracionEsperada: MIGRACIONES.at(-1)?.version ?? 0,
      // Mensaje 28: si las llaves VAPID están completas (nunca se muestra ningún valor).
      push: entorno.push ? 'activo' : textoPush(diagPush),
      // Mensaje 69: qué variable falta o no sirve, y qué hacer (nunca ningún valor ni parte de las llaves).
      pushDiagnostico: entorno.push ? { configurado: true, estado: 'activo', faltan: [], invalidas: [], pasos: [], servicio: entorno.push.nombre } : { ...diagPush, servicio: diagPush.configurado ? 'web-push' : null },
      // Mensaje 65: si el correo puede salir (llave presente/ausente, remitente configurado/por omisión/inválido y su
      // dominio). Nunca la llave ni la dirección completa. Que el dominio esté verificado solo lo sabe Resend.
      correo: salCorreo,
      // Mensaje 67: facturación (CFDI con Facturama): configurada o no, modo y qué variable falta; nunca las llaves.
      facturacion: estadoFacturacionPublico(v),
      registros: conteos,
      // Mensajes 30 y 60: entorno, huella de la base y si la vista previa está separada de producción. El host (sin credenciales) solo con el token.
      base: detalle ? base : sinDireccion(base),
      version: versionDe(v),
      copiaExterna: saludCopiaExterna(copia, filas, ahora, retencionDe(v)),
      // Mensaje 74: estado de cada pieza del panel de activación (solo listo/pendiente/en-espera/revisar).
      activacion: activacionParaSalud(estadoActivacion({ variables: v, copia, filas, atrasados, programacion, ahora, pushInyectado: Boolean(entorno.push) })),
      monitoreo: {
        escuelas: filas.length,
        datos: tiempos.length ? { medidas: tiempos.length, msMediana: tiempos[Math.floor(tiempos.length / 2)], msMaximo: tiempos.at(-1), lentoMs } : null,
        respaldos: {
          // Mensaje 76: al-dia | fallo | vencido | sin-programar | sin-registro, con el texto y el próximo horario.
          estado: estadoRespaldo.estado,
          texto: estadoRespaldo.texto,
          programadas: estadoRespaldo.programadas,
          proximo: estadoRespaldo.proximo,
          conRespaldo: respaldos.length,
          ultimo: respaldos.map((r) => r.at).sort().at(-1) ?? null,
          horasDesdeUltimo: horasDesde(respaldos.map((r) => r.at).sort().at(-1), ahora),
          masViejo: respaldos.map((r) => r.at).sort()[0] ?? null,
          fallidos: respaldos.filter((r) => r.estado === 'fallo' || r.externa?.estado === 'fallo').length,
          atrasados: atrasados.length,
        },
        ...(detalle ? { porEscuela: filas.map((f) => ({ ...f, atrasado: atrasados.find((a) => a.escuela === f.escuela)?.proximo ?? null })) } : {}),
      },
      alertasCriticas: alertas.filter((a) => a.nivel === 'critica').length,
      // Sin token: sin la escuela y (Mensaje 76) con el motivo técnico pasado por limpiar(), que quita correos, CURP, teléfonos y tokens.
      alertas: detalle ? alertas : alertas.map(({ escuela: _e, ...a }) => (void _e, { ...a, texto: limpiar(a.texto, 400) })),
      msRespuesta: Date.now() - inicio,
    })
  } catch (e) {
    const r = fallo(h, e, v)
    const cuerpo = (await r.json()) as { error: string }
    // Mensaje 60: si la guarda detuvo este entorno, la salud dice por qué y con qué huella; con el token, también a qué host apunta.
    const base = baseParaSalud(v)
    return responder(h, r.status, { ok: false, ...cuerpo, base: saludConDetalle(req, v) ? base : sinDireccion(base), version: versionDe(v), msRespuesta: Date.now() - inicio })
  }
}

/**
 * /api/push/<acción> — notificaciones push (Mensaje 28). Todas piden sesión: la demo no manda push.
 *   POST suscribir   Guarda la suscripción de este dispositivo para la persona en sesión.
 *   POST cancelar    Borra la suscripción de este dispositivo.
 *   POST estado      ¿Este dispositivo (endpoint) está suscrito para la persona en sesión?
 *   POST enviar      Manda el push de notificaciones que la app ya guardó (espejo, nunca crea filas).
 * Sin llaves VAPID el push queda apagado: suscribir responde 503 y enviar no manda nada.
 */
async function manejarPushSinRegistro(req: Request, entorno: Entorno): Promise<Response> {
  const h = encabezados(req, entorno.variables)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
  const accion = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop() ?? ''
  try {
    if (!['suscribir', 'cancelar', 'estado', 'enviar'].includes(accion)) return responder(h, 404, { error: 'Acción desconocida.' })
    if (req.method !== 'POST') return responder(h, 405, { error: 'Método no permitido.' })
    const v = entorno.variables
    const op = opcionesDe(v, entorno)
    const db = entorno.ejecutor()
    const s = await sesionDe(req, db, op)
    if (s.escuela.pruebaVencida) throw new ErrorCuenta(402, 'La prueba gratis de tu escuela terminó.', { prueba: 'vencida' })
    if (!s.perfil) throw new ErrorCuenta(403, 'Elige con qué perfil quieres entrar.')
    const cuerpo = await leerCuerpo(req)
    const rol = ROL_DE_PERFIL[s.perfil.tipo]
    // Mismo identificador que las notificaciones de la app (`userKey`: rol y ficha).
    const usuario = `${rol}:${s.perfil.referencia}`
    const escuela = s.escuela.id
    const enviador = entorno.push ?? pushDe(v)
    switch (accion) {
      case 'suscribir':
        if (!enviador) return responder(h, 503, { error: 'Las notificaciones en el celular todavía no están activas en este servidor.', apagado: true })
        return responder(h, 200, await suscribirPush(db, escuela, usuario, cuerpo, enviador))
      case 'cancelar':
        return responder(h, 200, await cancelarPush(db, escuela, usuario, cuerpo.endpoint))
      case 'estado':
        return responder(h, 200, { apagado: !enviador, ...(await estadoPush(db, escuela, usuario, cuerpo.endpoint)) })
      default:
        return responder(h, 200, await enviarPush(db, escuela, rol, cuerpo, enviador, op.ahora()))
    }
  } catch (e) {
    return fallo(h, e, entorno.variables)
  }
}

/**
 * /api/visitas — contador de visitas del sitio público (Mensaje 84). Sin sesión, sin cuerpo y sin datos personales.
 *   POST  Suma una visita y devuelve { total, contada }. Los robots y las peticiones de otros sitios no suman ni
 *         tocan la base (total: null); al llegar al tope por minuto se devuelve el total sin sumar.
 *   GET   Devuelve { total } (la red de Vercel lo guarda un minuto).
 */
async function manejarVisitasSinRegistro(req: Request, entorno: Entorno): Promise<Response> {
  const h = encabezados(req, entorno.variables)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
  try {
    if (req.method !== 'GET' && req.method !== 'POST') return responder(h, 405, { error: 'Método no permitido.' })
    if (req.method === 'POST') {
      if (esRobot(req.headers.get('user-agent')) || !delSitio(req, entorno.variables.EDUGRID_ORIGENES)) return responder(h, 200, { total: null, contada: false })
      return responder(h, 200, await contarVisita(entorno.ejecutor(), (entorno.ahora ?? (() => new Date()))()))
    }
    const total = await leerVisitas(entorno.ejecutor())
    h.set('cache-control', 'public, max-age=0, s-maxage=60')
    return responder(h, 200, { total })
  } catch (e) {
    return fallo(h, e, entorno.variables)
  }
}

/**
 * Mensaje 49: cada manejador del API pasa por el registro de errores (api/_lib/registro.ts). Las respuestas
 * de error salen con su folio («folio» en el cuerpo y «x-edugrid-folio»); el error queda clasificado por capa,
 * por escuela (si la sesión era válida) y sin datos personales.
 */
type Manejador = (req: Request, entorno: Entorno) => Promise<Response>
/**
 * Mensaje 107: el límite general va por fuera del registro, así una ráfaga no escribe en la base. La respuesta 429 conserva
 * los encabezados de CORS para que la app pueda leerla.
 */
const conLimite =
  (manejador: Manejador): Manejador =>
  async (req, entorno) => {
    const r = limitesActivos(entorno.variables) ? limiteGeneral(req, tokenDe(req), entorno.topes) : null
    if (!r) return manejador(req, entorno)
    const h = encabezados(req, entorno.variables)
    h.set('retry-after', r.headers.get('retry-after') ?? '60')
    return new Response(r.body, { status: r.status, headers: h })
  }
const registrada = conRegistro(manejarCuentaSinRegistro)

export const manejarDatos = conLimite(conRegistro(manejarDatosSinRegistro))
export const manejarCuenta = conLimite(async (req, entorno) => conSesionEnCookie(req, await registrada(req, entorno), (entorno.ahora ?? (() => new Date()))(), entorno.variables))
export const manejarSalud = conLimite(conRegistro(manejarSaludSinRegistro))
export const manejarPush = conLimite(conRegistro(manejarPushSinRegistro))
export const manejarVisitas = conLimite(conRegistro(manejarVisitasSinRegistro))
