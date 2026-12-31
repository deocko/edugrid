/**
 * Respaldo y almacenamiento (Mensaje 22). Un respaldo es una COPIA de una escuela en un solo
 * archivo (manifiesto + datos + comprobantes); los datos en vivo siguen en Neon con RLS por escuela.
 *
 * La forma sigue a src/cobro/pasarela.ts: un adaptador por destino con `guardar`, `listar` y `leer`.
 * En este mensaje todos los destinos son DEMO: EDUGRID guarda en el servidor y Google Drive,
 * OneDrive, Dropbox, iCloud Drive y la PC de la escuela se simulan (el paquete también queda en el
 * servidor, marcado con su destino). Para conectar uno de verdad basta con implementar su adaptador
 * con OAuth en el servidor (el token se guardaría cifrado en el servidor, nunca en el navegador ni
 * en el código) y devolverlo en `almacenDe`.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { Ejecutor } from './db.js'
import { CLAVE_ACEPTACIONES, enContexto, enEscuela, insertarFilas, leerTodo } from './servicio.js'
import { NOMBRES_TABLAS, tablaSql } from './tablas.js'
import { MIGRACIONES } from './esquema.js'
import { limpiar } from './registro.js'
import { ErrorCuenta } from './cuentas.js'
import { aDepurar, claveDe, comprimir, CopiaPendiente, descomprimir, prefijoEscuela, fechaDeClave, sha256, type CopiaExterna, type Retencion } from './copiaExterna.js'
import { anotarRespaldo, type MonitoreoRespaldo } from './monitoreo.js'
import type { AuditEntry, Database } from '../../src/data/types'
import {
  CONFIG_INICIAL,
  esDestino,
  limpiarPrograma,
  nombreDestino,
  proximaEjecucion,
  VERSION_PAQUETE,
  type DestinoId,
  type EstadoRespaldo,
  type EstadoRespaldos,
  type Manifiesto,
  type CopiaExternaRegistro,
  type RegistroRespaldo,
  type RespaldoConfig,
} from '../../src/lib/respaldo.js'

/** Respaldos completos que se conservan por escuela; de los anteriores queda el registro sin paquete. */
export const CONSERVAR = 10

export interface AdjuntoRespaldo {
  id: string
  usuario_id: string | null
  persona_id: string | null
  nombre: string
  tipo: string
  tamano: number
  datos: string | null
  almacen: string
  clave: string | null
}

export interface PaqueteRespaldo {
  manifiesto: Manifiesto
  datos: Database
  adjuntos: AdjuntoRespaldo[]
}

/** Mensaje 30: a dónde va la copia fuera de Neon. Sin ella, cada respaldo queda «pendiente de configurar». */
export interface OpcionesRespaldo {
  copia?: CopiaExterna
  /** Mensaje 66: cuántas copias diarias y semanales se conservan fuera (por omisión 7 y 4). */
  retencion?: Retencion
}

const SIN_COPIA = new CopiaPendiente('Falta configurar el destino externo (Cloudflare R2 con las variables EDUGRID_S3_*).')

/** Quién respalda: el administrador de la escuela (o la demo pública) o el cron. */
export interface QuienRespalda {
  escuela: string
  staffId: string | null
  nombre: string
}

// ───────────── Adaptadores de destino ─────────────

export class DestinoNoDisponible extends Error {}

export interface AlmacenRespaldo {
  readonly destino: DestinoId
  readonly nombre: string
  readonly demo: boolean
  /** Guarda el paquete. Lanza DestinoNoDisponible si el destino no responde. */
  guardar(db: Ejecutor, escuela: string, registro: RegistroRespaldo, paquete: PaqueteRespaldo): Promise<RegistroRespaldo>
  /** Respaldos de la escuela en ese destino, del más nuevo al más viejo. */
  listar(db: Ejecutor, escuela: string): Promise<RegistroRespaldo[]>
  /** El paquete de un respaldo (null si ya se depuró). */
  leer(db: Ejecutor, escuela: string, id: string): Promise<{ registro: RegistroRespaldo; paquete: PaqueteRespaldo | null }>
}

const aRegistro = (f: Record<string, unknown>): RegistroRespaldo => {
  const d = (typeof f.data === 'string' ? JSON.parse(f.data) : f.data) as RegistroRespaldo
  return { ...d, disponible: f.disponible === true }
}

/** EDUGRID: el paquete se guarda en la base del servidor (tabla «respaldos», con RLS por escuela). */
export class AlmacenEdugrid implements AlmacenRespaldo {
  readonly destino: DestinoId = 'edugrid'
  readonly nombre: string = 'EDUGRID (servidor)'
  readonly demo: boolean = false
  async guardar(db: Ejecutor, escuela: string, registro: RegistroRespaldo, paquete: unknown): Promise<RegistroRespaldo> {
    const { disponible: _d, ...data } = registro
    void _d
    await enEscuela(db, escuela, [
      { text: `insert into "respaldos" (school_id, id, data, paquete, created_at) values ($1, $2, $3::jsonb, $4::jsonb, $5)`, params: [escuela, registro.id, JSON.stringify(data), JSON.stringify(paquete), registro.at] },
      // Depura: solo los últimos CONSERVAR respaldos (también los de prueba, que son completos) guardan su paquete.
      {
        text: `update "respaldos" set paquete = null where school_id = $1 and paquete is not null and id not in (
  select id from "respaldos" where school_id = $1 and paquete is not null order by created_at desc limit ${CONSERVAR}
)`,
        params: [escuela],
      },
    ])
    return { ...registro, disponible: true }
  }
  async listar(db: Ejecutor, escuela: string): Promise<RegistroRespaldo[]> {
    const [filas] = await enEscuela(db, escuela, [
      { text: `select data, coalesce(paquete ? 'datos', false) as disponible from "respaldos" where school_id = $1 order by created_at desc limit 60`, params: [escuela] },
    ])
    return (filas ?? []).map(aRegistro)
  }
  async leer(db: Ejecutor, escuela: string, id: string) {
    const [filas] = await enEscuela(db, escuela, [{ text: `select data, paquete, (paquete is not null) as disponible from "respaldos" where school_id = $1 and id = $2`, params: [escuela, id] }])
    const f = filas?.[0]
    if (!f) throw new ErrorCuenta(404, 'No se encontró ese respaldo.')
    const p = f.paquete === null || f.paquete === undefined ? null : ((typeof f.paquete === 'string' ? JSON.parse(f.paquete) : f.paquete) as PaqueteRespaldo)
    return { registro: aRegistro(f), paquete: p && 'datos' in p ? p : null }
  }
}

/**
 * Nube DEMO (Google Drive, OneDrive, Dropbox, iCloud Drive) y PC de la escuela: no llaman a ningún
 * servicio. El paquete queda en el servidor marcado con su destino, así se prueba todo el flujo
 * (incluido que el destino falle y el respaldo caiga en EDUGRID con el motivo). En la PC, el
 * respaldo espera en el servidor hasta que la PC vinculada lo descarga.
 */
export class DestinoDemo implements AlmacenRespaldo {
  readonly demo = true
  readonly nombre: string
  private readonly servidor = new AlmacenEdugrid()
  constructor(
    readonly destino: DestinoId,
    private readonly config: RespaldoConfig,
  ) {
    this.nombre = `${nombreDestino(destino)} (demo)`
  }
  async guardar(db: Ejecutor, escuela: string, registro: RegistroRespaldo, paquete: unknown) {
    if (this.config.falla) throw new DestinoNoDisponible(`${nombreDestino(this.destino)} no respondió (la conexión con «${this.config.cuenta}» se perdió).`)
    const estado: EstadoRespaldo = this.destino === 'pc' && registro.tipo !== 'prueba' ? 'por-descargar' : registro.estado
    return this.servidor.guardar(db, escuela, { ...registro, estado }, paquete)
  }
  listar(db: Ejecutor, escuela: string) {
    return this.servidor.listar(db, escuela).then((l) => l.filter((r) => r.destino === this.destino))
  }
  leer(db: Ejecutor, escuela: string, id: string) {
    return this.servidor.leer(db, escuela, id)
  }
}

export function almacenDe(config: RespaldoConfig): AlmacenRespaldo {
  // Aquí entrarán los adaptadores reales (OAuth en el servidor) cuando existan; hoy, todos demo.
  return config.destino === 'edugrid' ? new AlmacenEdugrid() : new DestinoDemo(config.destino, config)
}

// ───────────── Configuración ─────────────

const huella = (codigo: string) => createHash('sha256').update(codigo).digest('hex')

interface ConfigGuardada extends RespaldoConfig {
  /** Huella del código de vinculación de la PC (el código solo lo tiene esa PC). */
  pcHuella?: string
}

export async function leerConfig(db: Ejecutor, escuela: string): Promise<ConfigGuardada> {
  const [f] = await enEscuela(db, escuela, [{ text: 'select data from "respaldo_config" where school_id = $1', params: [escuela] }])
  const d = f?.[0]?.data
  return d ? ({ ...CONFIG_INICIAL, ...((typeof d === 'string' ? JSON.parse(d) : d) as ConfigGuardada) }) : { ...CONFIG_INICIAL }
}

async function guardarConfig(db: Ejecutor, escuela: string, c: ConfigGuardada, ahora: Date): Promise<void> {
  const proximo = proximaEjecucion(c.programa, ahora)
  await enEscuela(db, escuela, [
    {
      text: `insert into "respaldo_config" (school_id, data, proximo) values ($1, $2::jsonb, $3)
on conflict (school_id) do update set data = excluded.data, proximo = excluded.proximo, actualizado = now()`,
      params: [escuela, JSON.stringify(c), proximo],
    },
  ])
}

const publica = ({ pcHuella: _h, ...c }: ConfigGuardada): RespaldoConfig => (void _h, c)

export async function estadoRespaldos(db: Ejecutor, escuela: string, ahora: Date): Promise<EstadoRespaldos> {
  const config = await leerConfig(db, escuela)
  const historial = await new AlmacenEdugrid().listar(db, escuela)
  return { config: publica(config), historial, proximo: proximaEjecucion(config.programa, ahora)?.toISOString() ?? null, conservar: CONSERVAR }
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/**
 * Paso 2 del asistente: conectar el destino. Solo se guarda el nombre de la cuenta (o de la PC).
 * Para la PC se genera un código de vinculación que se entrega una sola vez a esa PC.
 */
export async function cambiarDestino(db: Ejecutor, escuela: string, cuerpo: Record<string, unknown>, ahora: Date): Promise<{ config: RespaldoConfig; codigoPc?: string }> {
  if (!esDestino(cuerpo.destino)) throw new ErrorCuenta(400, 'Elige un destino.')
  for (const k of Object.keys(cuerpo)) if (/contrase|password|token|llave|secret|clave/i.test(k)) throw new ErrorCuenta(400, 'EDUGRID nunca guarda contraseñas, llaves ni tokens del destino.')
  const destino = cuerpo.destino
  const actual = await leerConfig(db, escuela)
  const cuenta = destino === 'edugrid' ? 'EDUGRID' : texto(destino === 'pc' ? cuerpo.pcNombre : cuerpo.cuenta, 80)
  if (destino !== 'edugrid' && cuenta.length < 2) throw new ErrorCuenta(400, destino === 'pc' ? 'Escribe el nombre de esta PC.' : 'Escribe la cuenta que vas a conectar.')
  const c: ConfigGuardada = { ...actual, destino, cuenta, conectadoAt: ahora.toISOString(), falla: false, probadoAt: undefined, pc: undefined, pcHuella: undefined }
  let codigoPc: string | undefined
  if (destino === 'pc') {
    codigoPc = randomBytes(4).toString('hex').toUpperCase().replace(/(.{4})/, '$1-')
    c.pc = { nombre: cuenta, vinculadaAt: ahora.toISOString() }
    c.pcHuella = huella(codigoPc)
  }
  await guardarConfig(db, escuela, c, ahora)
  return { config: publica(c), ...(codigoPc ? { codigoPc } : {}) }
}

export async function cambiarPrograma(db: Ejecutor, escuela: string, cuerpo: Record<string, unknown>, ahora: Date): Promise<EstadoRespaldos> {
  const c = await leerConfig(db, escuela)
  await guardarConfig(db, escuela, { ...c, programa: limpiarPrograma(cuerpo) }, ahora)
  return estadoRespaldos(db, escuela, ahora)
}

/** Solo demo: simula que el destino de nube se desconecta (o vuelve). */
export async function simularFalla(db: Ejecutor, escuela: string, falla: unknown, ahora: Date): Promise<RespaldoConfig> {
  const c = await leerConfig(db, escuela)
  if (c.destino === 'edugrid') throw new ErrorCuenta(400, 'EDUGRID no se desconecta: elige primero un destino en la nube o la PC.')
  const n = { ...c, falla: falla === true }
  await guardarConfig(db, escuela, n, ahora)
  return publica(n)
}

// ───────────── Paquete ─────────────

export async function armarPaquete(db: Ejecutor, escuela: string, ahora: Date): Promise<PaqueteRespaldo> {
  const datos = await leerTodo(db, escuela)
  const [esc, adj, mig] = await enEscuela(db, escuela, [
    { text: 'select nombre, subdominio from "escuelas" where school_id = $1', params: [escuela] },
    { text: 'select id, usuario_id, persona_id, nombre, tipo, tamano, datos, almacen, clave from "adjuntos" where school_id = $1 order by created_at', params: [escuela] },
    { text: 'select coalesce(max(version), 0)::int as v from "edugrid_migraciones"' },
  ])
  const e = esc?.[0] ?? {}
  const adjuntos = (adj ?? []) as unknown as AdjuntoRespaldo[]
  return {
    manifiesto: {
      formato: 'edugrid-respaldo',
      version: VERSION_PAQUETE,
      escuela: { id: escuela, nombre: String(e.nombre ?? datos.meta.school?.name ?? ''), subdominio: String(e.subdominio ?? '') },
      fecha: ahora.toISOString(),
      migracion: Number(mig?.[0]?.v ?? MIGRACIONES.at(-1)?.version ?? 0),
      tablas: Object.fromEntries(NOMBRES_TABLAS.map((t) => [t, (datos[t] as unknown[]).length])),
      adjuntos: adjuntos.length,
      excluye: ['usuarios', 'contraseñas', 'sesiones', 'invitaciones'],
    },
    datos,
    adjuntos,
  }
}

const nuevoId = () => `rsp-${randomBytes(6).toString('hex')}`

/**
 * Respalda ahora en el destino de la escuela. Si el destino falla, el paquete se guarda en EDUGRID
 * y el historial dice por qué (el respaldo nunca se pierde).
 */
export async function respaldar(db: Ejecutor, q: QuienRespalda, tipo: RegistroRespaldo['tipo'], ahora: Date, op: OpcionesRespaldo = {}): Promise<RegistroRespaldo> {
  const config = await leerConfig(db, q.escuela)
  const paquete = await armarPaquete(db, q.escuela, ahora)
  const tamano = Buffer.byteLength(JSON.stringify(paquete))
  const base: RegistroRespaldo = { id: nuevoId(), at: ahora.toISOString(), tipo, destino: config.destino, cuenta: config.cuenta, tamano, estado: 'ok', disponible: true, por: q.nombre }
  let r: RegistroRespaldo
  try {
    r = await almacenDe(config).guardar(db, q.escuela, base, paquete)
  } catch (e) {
    if (!(e instanceof DestinoNoDisponible)) throw e
    r = await new AlmacenEdugrid().guardar(db, q.escuela, { ...base, destino: 'edugrid', cuenta: 'EDUGRID', estado: 'en-edugrid', motivo: `${e.message} Se guardó en EDUGRID.` }, paquete)
  }
  r = await copiarFuera(db, q.escuela, r, paquete, ahora, op.copia ?? SIN_COPIA, op.retencion)
  await bitacora(db, q, tipo === 'automatico' ? 'Respaldo automático' : tipo === 'antes-de-restaurar' ? 'Respaldo antes de restaurar' : 'Respaldó la escuela', `${nombreDestino(r.destino)} · ${r.estado === 'en-edugrid' ? 'el destino falló' : 'correcto'}`, ahora)
  return r
}

/**
 * Paso 3 del asistente: un respaldo de prueba para confirmar que llega al destino. Es un paquete
 * completo (D11 de la auditoría): en el historial se descarga y se restaura igual que uno manual.
 */
export async function probarDestino(db: Ejecutor, q: QuienRespalda, ahora: Date, op: OpcionesRespaldo = {}): Promise<{ ok: boolean; registro: RegistroRespaldo; config: RespaldoConfig }> {
  const config = await leerConfig(db, q.escuela)
  const prueba = await armarPaquete(db, q.escuela, ahora)
  const base: RegistroRespaldo = { id: nuevoId(), at: ahora.toISOString(), tipo: 'prueba', destino: config.destino, cuenta: config.cuenta, tamano: Buffer.byteLength(JSON.stringify(prueba)), estado: 'ok', disponible: true, por: q.nombre }
  try {
    const registro = await copiarFuera(db, q.escuela, await almacenDe(config).guardar(db, q.escuela, base, prueba), prueba, ahora, op.copia ?? SIN_COPIA, op.retencion)
    const leido = await almacenDe(config).leer(db, q.escuela, registro.id)
    if (leido.registro.id !== registro.id) throw new DestinoNoDisponible('El respaldo de prueba no se pudo leer de vuelta.')
    const n = { ...config, probadoAt: ahora.toISOString() }
    await guardarConfig(db, q.escuela, n, ahora)
    return { ok: true, registro, config: publica(n) }
  } catch (e) {
    if (!(e instanceof DestinoNoDisponible)) throw e
    const registro = { ...base, estado: 'fallo' as EstadoRespaldo, motivo: e.message }
    await new AlmacenEdugrid().guardar(db, q.escuela, registro, prueba)
    return { ok: false, registro: { ...registro, disponible: true }, config: publica(config) }
  }
}

/** Descarga un respaldo. Si la pide la PC vinculada (con su código), queda la fecha de descarga. */
export async function descargar(db: Ejecutor, q: QuienRespalda, id: unknown, codigoPc: string | null, ahora: Date): Promise<PaqueteRespaldo> {
  if (typeof id !== 'string' || !id) throw new ErrorCuenta(400, 'Falta el respaldo.')
  const { registro, paquete } = await new AlmacenEdugrid().leer(db, q.escuela, id)
  if (!paquete) throw new ErrorCuenta(410, 'Ese respaldo ya se depuró: solo se conservan los últimos.')
  const config = await leerConfig(db, q.escuela)
  if (codigoPc && config.pcHuella && huella(codigoPc.trim().toUpperCase()) === config.pcHuella) {
    const at = ahora.toISOString()
    await guardarConfig(db, q.escuela, { ...config, pc: { ...(config.pc ?? { nombre: config.cuenta, vinculadaAt: at }), ultimaDescarga: at } }, ahora)
    if (registro.estado === 'por-descargar')
      await enEscuela(db, q.escuela, [{ text: `update "respaldos" set data = data || '{"estado":"descargado"}'::jsonb where school_id = $1 and id = $2`, params: [q.escuela, id] }])
  }
  return paquete
}

/**
 * Restaura un respaldo del historial: reemplaza TODOS los datos de la escuela por los del paquete.
 * Solo si el paquete es de esta misma escuela. Antes guarda un respaldo de lo actual. Las cuentas
 * (usuarios, contraseñas, sesiones) no se tocan, y quien restaura sigue siendo administrador.
 */
export async function restaurar(db: Ejecutor, q: QuienRespalda, cuerpo: Record<string, unknown>, ahora: Date, op: OpcionesRespaldo = {}): Promise<{ ok: true; antes: RegistroRespaldo; restaurado: RegistroRespaldo }> {
  if (cuerpo.confirmacion !== 'RESTAURAR') throw new ErrorCuenta(400, 'Para restaurar escribe RESTAURAR: los datos actuales se reemplazan por los del respaldo.')
  const id = texto(cuerpo.id, 80)
  const { registro, paquete } = await new AlmacenEdugrid().leer(db, q.escuela, id)
  if (!paquete) throw new ErrorCuenta(410, 'Ese respaldo ya no tiene sus datos (solo se conservan los últimos).')
  const antes = await aplicarPaquete(db, q, paquete, ahora, op)
  await bitacora(db, q, 'Restauró un respaldo', `Respaldo del ${registro.at.slice(0, 16).replace('T', ' ')} (${nombreDestino(registro.destino)}); los datos anteriores quedaron en el respaldo ${antes.id}`, ahora)
  return { ok: true, antes, restaurado: registro }
}

/** Revisa que el paquete sea de esta escuela y de un formato que se sabe leer. */
function exigirPaqueteDe(paquete: PaqueteRespaldo, escuela: string): void {
  const m = paquete?.manifiesto
  if (m?.formato !== 'edugrid-respaldo' || m.escuela?.id !== escuela) throw new ErrorCuenta(400, 'Ese respaldo no es de esta escuela.')
  if (m.version > VERSION_PAQUETE) throw new ErrorCuenta(400, 'Ese respaldo es de una versión más nueva de EDUGRID.')
  if (!paquete.datos?.meta || !Array.isArray(paquete.adjuntos)) throw new ErrorCuenta(400, 'El respaldo está incompleto.')
}

/** Reemplaza los datos de la escuela por los del paquete (antes guarda un respaldo de lo actual). */
async function aplicarPaquete(db: Ejecutor, q: QuienRespalda, paquete: PaqueteRespaldo, ahora: Date, op: OpcionesRespaldo): Promise<RegistroRespaldo> {
  exigirPaqueteDe(paquete, q.escuela)
  const antes = await respaldar(db, q, 'antes-de-restaurar', ahora, op)
  // Si quien restaura no existía en ese respaldo, su ficha de personal se conserva (si no, perdería el acceso).
  const staff = [...((paquete.datos.staff ?? []) as { id: string }[])]
  if (q.staffId && !staff.some((s) => s.id === q.staffId)) {
    const [f] = await enEscuela(db, q.escuela, [{ text: 'select data from "staff" where school_id = $1 and id = $2', params: [q.escuela, q.staffId] }])
    const d = f?.[0]?.data
    if (d) staff.push((typeof d === 'string' ? JSON.parse(d) : d) as { id: string })
  }
  const datos = { ...paquete.datos, staff } as Database
  const consultas = [
    ...NOMBRES_TABLAS.map((t) => ({ text: `delete from ${tablaSql(t)} where school_id = $1`, params: [q.escuela] })),
    ...NOMBRES_TABLAS.filter((t) => Array.isArray(datos[t]) && (datos[t] as unknown[]).length).map((t) => insertarFilas(q.escuela, t, datos[t] as unknown[])),
    // Las aceptaciones de términos (Mensaje 23) no viajan en el respaldo: se conservan las actuales.
    {
      text: `update "escuelas" set data = ($2::jsonb - '${CLAVE_ACEPTACIONES}') || jsonb_build_object('${CLAVE_ACEPTACIONES}', coalesce(data->'${CLAVE_ACEPTACIONES}', '{}'::jsonb)), actualizado = now() where school_id = $1`,
      params: [q.escuela, JSON.stringify(datos.meta)],
    },
    { text: 'delete from "adjuntos" where school_id = $1', params: [q.escuela] },
    ...(paquete.adjuntos.length
      ? [
          {
            text: `insert into "adjuntos" (school_id, id, usuario_id, persona_id, nombre, tipo, tamano, datos, almacen, clave)
select $1, a->>'id', a->>'usuario_id', a->>'persona_id', a->>'nombre', a->>'tipo', (a->>'tamano')::int, a->>'datos', coalesce(a->>'almacen', 'db'), a->>'clave'
from jsonb_array_elements($2::jsonb) as a`,
            params: [q.escuela, JSON.stringify(paquete.adjuntos)],
          },
        ]
      : []),
    // Quien restaura sigue siendo administrador aunque el respaldo sea de antes de su rol.
    ...(q.staffId ? [{ text: `delete from "role_assignments" where school_id = $1 and id = $2`, params: [q.escuela, q.staffId] }] : []),
  ]
  await enEscuela(db, q.escuela, consultas)
  return antes
}

// ───────────── Copia fuera de Neon (Mensaje 30) ─────────────

/**
 * Copia el paquete fuera de Neon y anota el resultado en el registro del historial. Si la copia
 * falla, el respaldo sigue guardado en EDUGRID; el registro dice por qué y el cron lo avisa.
 */
async function copiarFuera(db: Ejecutor, escuela: string, r: RegistroRespaldo, paquete: PaqueteRespaldo, ahora: Date, copia: CopiaExterna, retencion?: Retencion): Promise<RegistroRespaldo> {
  let externa: CopiaExternaRegistro
  if (!copia.configurada) externa = { estado: 'pendiente', destino: copia.nombre, motivo: copia.motivo ?? 'Sin destino externo.' }
  else {
    const clave = claveDe(escuela, r.at, r.id)
    const cuerpo = comprimir(paquete)
    const huellaCopia = sha256(cuerpo)
    try {
      await copia.guardar(clave, cuerpo)
      // La huella también queda fuera, junto a la copia: si se perdiera la base (y con ella el
      // historial), la restauración sigue pudiendo comprobar que el archivo llegó íntegro.
      await copia.guardar(`${clave}.sha256`, new TextEncoder().encode(huellaCopia))
      // Mensaje 66: copia verificable. Se lee de vuelta (y se descifra, si va cifrada) y su huella debe
      // ser la del paquete; si no, la copia cuenta como fallida aunque el almacenamiento haya dicho «ok».
      const devuelta = await copia.leer(clave)
      if (!devuelta || sha256(devuelta) !== huellaCopia) throw new Error('La copia externa se subió pero al leerla de vuelta no coincide con su huella.')
      externa = { estado: 'ok', destino: copia.nombre, clave, sha256: huellaCopia, verificada: true, ...(copia.cifrada ? { cifrada: true } : {}) }
    } catch (e) {
      console.error('[edugrid-respaldo] copia externa', escuela, e instanceof Error ? e.message : e)
      externa = { estado: 'fallo', destino: copia.nombre, motivo: e instanceof Error ? e.message : 'No se pudo copiar fuera de Neon.' }
    }
    // La depuración va aparte: si falla, la copia que SÍ se guardó conserva su estado, clave y huella.
    if (externa.estado === 'ok')
      await depurarExterna(copia, escuela, ahora, retencion).catch((e: unknown) => console.warn('[edugrid-respaldo] no se depuraron copias externas viejas', escuela, e instanceof Error ? e.message : e))
  }
  await enEscuela(db, escuela, [
    { text: `update "respaldos" set data = data || jsonb_build_object('externa', $3::jsonb) where school_id = $1 and id = $2`, params: [escuela, r.id, JSON.stringify(externa)] },
  ])
  return { ...r, externa }
}

/** Mensaje 66: retención de la copia externa (copias diarias y semanales; ver aDepurar en copiaExterna). */
async function depurarExterna(copia: CopiaExterna, escuela: string, ahora: Date, retencion?: Retencion): Promise<void> {
  const claves = (await copia.listar(prefijoEscuela(escuela))).map((o) => o.clave)
  for (const c of aDepurar(claves, ahora, retencion)) {
    await copia.borrar(c)
    await copia.borrar(`${c}.sha256`)
  }
}

/** Lo que se anota en el monitoreo; «externaOkAt» solo cuando la copia externa salió bien (Mensaje 66). */
function paraMonitoreo(r: RegistroRespaldo): MonitoreoRespaldo {
  return {
    at: r.at,
    estado: r.estado,
    ...(r.motivo ? { motivo: r.motivo } : {}),
    ...(r.externa ? { externa: r.externa } : {}),
    ...(r.externa?.estado === 'ok' ? { externaOkAt: r.at } : {}),
  }
}

/** Huella esperada de una copia externa: del historial de la escuela o, si no está, del archivo .sha256 de junto. */
async function huellaDeReferencia(db: Ejecutor, escuela: string, clave: string, copia: CopiaExterna): Promise<string | null> {
  const [f] = await enEscuela(db, escuela, [{ text: `select data->'externa'->>'sha256' as h from "respaldos" where school_id = $1 and data->'externa'->>'clave' = $2 limit 1`, params: [escuela, clave] }])
  const h = f?.[0]?.h
  if (typeof h === 'string' && h) return h
  const archivo = await copia.leer(`${clave}.sha256`).catch(() => null)
  return archivo ? new TextDecoder().decode(archivo).trim() : null
}

export interface CopiaListada {
  clave: string
  fecha: string | null
  tamano: number
}

/** Copias externas de la escuela, de la más nueva a la más vieja. */
export async function listarExternas(q: QuienRespalda, copia: CopiaExterna): Promise<{ destino: string; configurada: boolean; motivo?: string; copias: CopiaListada[] }> {
  const objetos = copia.configurada ? await copia.listar(prefijoEscuela(q.escuela)) : []
  return {
    destino: copia.nombre,
    configurada: copia.configurada,
    ...(copia.motivo ? { motivo: copia.motivo } : {}),
    copias: objetos.filter((o) => fechaDeClave(o.clave)).reverse().map((o) => ({ clave: o.clave, fecha: fechaDeClave(o.clave)?.toISOString() ?? null, tamano: o.tamano })),
  }
}

/**
 * Restaura DESDE LA COPIA EXTERNA (no desde la tabla «respaldos»): es lo que se usaría si la base
 * se perdiera o un paquete del historial se dañara. Mismas reglas que restaurar del historial.
 */
export async function restaurarExterna(
  db: Ejecutor,
  q: QuienRespalda,
  cuerpo: Record<string, unknown>,
  ahora: Date,
  copia: CopiaExterna,
): Promise<{ ok: true; antes: RegistroRespaldo; clave: string; sha256: string; manifiesto: Manifiesto }> {
  if (cuerpo.confirmacion !== 'RESTAURAR') throw new ErrorCuenta(400, 'Para restaurar escribe RESTAURAR: los datos actuales se reemplazan por los del respaldo.')
  if (!copia.configurada) throw new ErrorCuenta(409, `La copia externa no está configurada: ${copia.motivo ?? ''}`.trim())
  const clave = texto(cuerpo.clave, 300)
  // Solo copias de ESTA escuela: la clave se revisa antes de leer y el manifiesto después.
  if (!clave.startsWith(prefijoEscuela(q.escuela)) || clave.includes('..') || !fechaDeClave(clave)) throw new ErrorCuenta(404, 'No se encontró esa copia externa.')
  const cuerpoGz = await copia.leer(clave)
  if (!cuerpoGz) throw new ErrorCuenta(404, 'No se encontró esa copia externa.')
  // Huella OBLIGATORIA: la del historial (en la base) o, si la base se perdió, la que se guardó junto a
  // la copia. Sin huella de referencia, o si no coincide (ni con la que mande quien restaura), no se restaura.
  const huella = sha256(cuerpoGz)
  const esperada = (await huellaDeReferencia(db, q.escuela, clave, copia)) ?? ''
  if (!/^[0-9a-f]{64}$/.test(esperada)) throw new ErrorCuenta(409, 'Esa copia externa no tiene huella de referencia: no se restauró.')
  if (esperada !== huella || (typeof cuerpo.sha256 === 'string' && cuerpo.sha256 && cuerpo.sha256 !== huella))
    throw new ErrorCuenta(409, 'La copia externa no coincide con su huella: no se restauró.')
  let paquete: PaqueteRespaldo
  try {
    paquete = descomprimir<PaqueteRespaldo>(cuerpoGz)
  } catch {
    throw new ErrorCuenta(400, 'La copia externa está dañada: no se restauró.')
  }
  const antes = await aplicarPaquete(db, q, paquete, ahora, { copia })
  await bitacora(db, q, 'Restauró desde la copia externa', `Copia del ${paquete.manifiesto.fecha.slice(0, 16).replace('T', ' ')} (${copia.nombre}); los datos anteriores quedaron en el respaldo ${antes.id}`, ahora)
  return { ok: true, antes, clave, sha256: huella, manifiesto: paquete.manifiesto }
}

export interface ResultadoAutomatico {
  escuela: string
  estado: EstadoRespaldo | 'fallo'
  motivo?: string
  externa?: CopiaExternaRegistro
}

/**
 * Cron (Vercel): respalda cada escuela cuyo horario ya llegó y agenda el siguiente. Para saber qué
 * escuelas tocan solo lee «respaldo_config» (política para_cron); cada respaldo corre con la escuela
 * fijada, como cualquier consulta. `forzar` (fuera de producción): todas las que tienen programación.
 *
 * Mensaje 30: corre de 4 en 4 y se detiene al acabarse el presupuesto de tiempo (la función de
 * Vercel tiene un límite); las que no alcanzaron quedan «pendientes» y la siguiente llamada las
 * toma. Cada resultado (también el fallo, con su motivo) queda en «monitoreo_escuelas».
 */
export async function respaldosAutomaticos(
  db: Ejecutor,
  ahora: Date,
  forzar = false,
  op: OpcionesRespaldo & { presupuestoMs?: number } = {},
): Promise<{ escuelas: number; resultados: ResultadoAutomatico[]; pendientes: string[] }> {
  const [filas] = await enContexto(db, { 'edugrid.cron': 'si' }, [
    { text: `select school_id from "respaldo_config" where proximo is not null and (proximo <= $1 or $2) order by proximo limit 200`, params: [ahora, forzar] },
  ])
  const cola = (filas ?? []).map((f) => String(f.school_id))
  const limite = Date.now() + (op.presupuestoMs ?? 20_000)
  const resultados: ResultadoAutomatico[] = []
  const una = async (escuela: string) => {
    try {
      const r = await respaldar(db, { escuela, staffId: null, nombre: 'Respaldo automático' }, 'automatico', ahora, op)
      const c = await leerConfig(db, escuela)
      await guardarConfig(db, escuela, c, new Date(ahora.getTime() + 60_000))
      resultados.push({ escuela, estado: r.estado, ...(r.motivo ? { motivo: r.motivo } : {}), ...(r.externa ? { externa: r.externa } : {}) })
      await anotarRespaldo(db, escuela, paraMonitoreo(r))
    } catch (e) {
      console.error('[edugrid-respaldo]', escuela, limpiar(e instanceof Error ? e.message : String(e)))
      const motivo = e instanceof Error ? e.message.slice(0, 300) : 'Error desconocido'
      resultados.push({ escuela, estado: 'fallo', motivo })
      // Si ni esto se puede guardar (la base no responde), el fallo queda en el log y en la respuesta del cron.
      await anotarRespaldo(db, escuela, { at: ahora.toISOString(), estado: 'fallo', motivo }).catch(() => undefined)
    }
  }
  const trabajadores = Array.from({ length: Math.min(4, cola.length) }, async () => {
    while (cola.length && Date.now() < limite) await una(cola.shift()!)
  })
  await Promise.all(trabajadores)
  return { escuelas: resultados.length, resultados, pendientes: cola }
}

/** Al abrir la pantalla: si el respaldo automático de esta escuela ya tocaba y no corrió, corre ahora. */
export async function pendienteDeEscuela(db: Ejecutor, q: QuienRespalda, ahora: Date, op: OpcionesRespaldo = {}): Promise<void> {
  const [f] = await enEscuela(db, q.escuela, [{ text: 'select proximo from "respaldo_config" where school_id = $1 and proximo <= $2', params: [q.escuela, ahora] }])
  if (!f?.length) return
  const r = await respaldar(db, { ...q, nombre: 'Respaldo automático' }, 'automatico', ahora, op)
  await guardarConfig(db, q.escuela, await leerConfig(db, q.escuela), new Date(ahora.getTime() + 60_000))
  await anotarRespaldo(db, q.escuela, paraMonitoreo(r))
}

async function bitacora(db: Ejecutor, q: QuienRespalda, action: string, detail: string, ahora: Date): Promise<void> {
  const fila: AuditEntry = {
    id: `lg-${randomBytes(6).toString('hex')}`,
    at: ahora.toISOString(),
    actorKey: q.staffId ? `admin:${q.staffId}` : 'sistema:respaldo',
    actorName: q.nombre,
    role: 'admin',
    action,
    detail,
    kind: 'cambio',
  }
  await enEscuela(db, q.escuela, [insertarFilas(q.escuela, 'audit', [fila])])
}
