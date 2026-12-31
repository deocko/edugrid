/**
 * Copia de cada respaldo FUERA de Neon (Mensaje 30). Si se pierde la base, los respaldos que viven
 * en la tabla «respaldos» se pierden con ella; esta copia no.
 *
 * Adaptadores, igual que el correo y la pasarela:
 * - CopiaS3: cualquier almacenamiento compatible con S3. El recomendado es Cloudflare R2 (sin cobro
 *   por descarga, la decisión del roadmap para los archivos). Firma SigV4 propia con node:crypto:
 *   no agrega dependencias. Variables (las llaves solo en el hosting, marcadas Sensitive):
 *   EDUGRID_S3_ENDPOINT, EDUGRID_S3_BUCKET, EDUGRID_S3_REGION (R2: auto), EDUGRID_S3_ACCESS_KEY_ID,
 *   EDUGRID_S3_SECRET_ACCESS_KEY.
 * - CopiaCarpeta: una carpeta del servidor (EDUGRID_RESPALDO_DIR). Solo para un servidor propio
 *   (VPS, NAS) y para las pruebas; en Vercel el disco se borra, así que ahí no se acepta.
 * - CopiaPendiente: no hay destino configurado. El respaldo sigue funcionando y queda marcado
 *   «pendiente de configurar»; /api/salud lo muestra como aviso. Nunca se inventan llaves.
 *
 * Mensaje 66: cifrado opcional AES-256-GCM (EDUGRID_S3_CLAVE_CIFRADO), verificación de cada copia
 * (se lee de vuelta), retención de copias diarias y semanales, y alertas a la bitácora de la plataforma.
 * Pasos para configurar R2 y restaurar: docs/RESPALDOS-R2.md.
 *
 * Cada copia es el MISMO paquete (manifiesto con escuela, fecha, formato y migración vigente +
 * datos + comprobantes) comprimido con gzip, en respaldos/<escuela>/<fecha>_<id>.json.gz.
 * Los comprobantes que algún día pasen a R2/S3 (adjuntos con almacen='r2'/'s3') viajan como hoy en
 * el paquete con su «clave»; este mensaje no los migra.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

export interface ObjetoCopia {
  clave: string
  tamano: number
}

export interface CopiaExterna {
  /** Para mostrar: «Cloudflare R2 / S3 (bucket)», «Carpeta del servidor» o «Pendiente de configurar». */
  readonly nombre: string
  readonly configurada: boolean
  /** Mensaje 66: el paquete se guarda cifrado (AES-256-GCM con EDUGRID_S3_CLAVE_CIFRADO). */
  readonly cifrada?: boolean
  /** Por qué no está configurada (solo en CopiaPendiente). */
  readonly motivo?: string
  guardar(clave: string, cuerpo: Uint8Array): Promise<void>
  /** Objetos bajo un prefijo, ordenados por clave. */
  listar(prefijo: string): Promise<ObjetoCopia[]>
  /** null si no existe. */
  leer(clave: string): Promise<Uint8Array | null>
  borrar(clave: string): Promise<void>
}

export class CopiaNoDisponible extends Error {}

// ───────────── Retención (Mensaje 66) ─────────────

/**
 * Por escuela se conservan: todo lo de las últimas 24 horas, la copia más nueva de cada uno de los
 * últimos `diarias` días con copia y la más nueva de cada una de las últimas `semanales` semanas
 * (lunes a domingo, UTC). Lo demás se borra del almacenamiento externo después de cada copia buena.
 * Se puede cambiar con EDUGRID_S3_RETENCION_DIARIAS y EDUGRID_S3_RETENCION_SEMANALES.
 */
export interface Retencion {
  diarias: number
  semanales: number
}
export const RETENCION: Retencion = { diarias: 7, semanales: 4 }

export function retencionDe(v: Record<string, string | undefined>): Retencion {
  const n = (x: string | undefined, porOmision: number) => {
    const k = Number((x ?? '').trim())
    return x?.trim() && Number.isInteger(k) && k >= 1 && k <= 365 ? k : porOmision
  }
  return { diarias: n(v.EDUGRID_S3_RETENCION_DIARIAS, RETENCION.diarias), semanales: n(v.EDUGRID_S3_RETENCION_SEMANALES, RETENCION.semanales) }
}

const fechaClave = (iso: string) => iso.replace(/\.\d+Z$/, 'Z').replace(/:/g, '-')
export const prefijoEscuela = (escuela: string) => `respaldos/${escuela}/`
export const claveDe = (escuela: string, at: string, id: string) => `${prefijoEscuela(escuela)}${fechaClave(at)}_${id}.json.gz`
/** Fecha de un paquete según su clave (null si la clave no tiene la forma esperada). */
export function fechaDeClave(clave: string): Date | null {
  const m = /\/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z_[^/]+\.json\.gz$/.exec(clave)
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`) : null
}

/** Lunes (UTC) de la semana de una fecha, como aaaa-mm-dd. */
const semanaDe = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))).toISOString().slice(0, 10)

/** Claves de paquetes que la retención borra (nunca la más nueva ni las de las últimas 24 horas). */
export function aDepurar(claves: string[], ahora: Date, r: Retencion = RETENCION): string[] {
  const ordenadas = claves.filter((c) => fechaDeClave(c)).sort().reverse()
  const quedan = new Set<string>(ordenadas.slice(0, 1))
  const dias = new Set<string>()
  const semanas = new Set<string>()
  for (const c of ordenadas) {
    const f = fechaDeClave(c)!
    if (ahora.getTime() - f.getTime() < 86_400_000) quedan.add(c)
    const dia = f.toISOString().slice(0, 10)
    if (!dias.has(dia) && dias.size < r.diarias) {
      dias.add(dia)
      quedan.add(c)
    }
    const semana = semanaDe(f)
    if (!semanas.has(semana) && semanas.size < r.semanales) {
      semanas.add(semana)
      quedan.add(c)
    }
  }
  return ordenadas.filter((c) => !quedan.has(c))
}

// ───────────── Cifrado (Mensaje 66) ─────────────

/**
 * Con EDUGRID_S3_CLAVE_CIFRADO (32 caracteres o más) cada paquete se cifra ANTES de salir del
 * servidor con AES-256-GCM: quien tenga acceso al bucket sin la clave no puede leerlo, y cualquier
 * cambio al archivo se detecta al descifrar. El objeto lleva la clave del paquete como dato
 * autenticado, así que un archivo movido a la carpeta de otra escuela tampoco se descifra.
 * Formato: «EDGC1» + iv (12) + etiqueta (16) + datos cifrados (el gzip del paquete).
 * Sin la variable el bucket privado (llaves de acceso mínimas) es la protección; /api/salud lo dice.
 */
const MAGIA = Buffer.from('EDGC1')
export const MIN_CLAVE_CIFRADO = 32
const llaveDe = (secreto: string) => createHash('sha256').update(`edugrid-copia-externa:${secreto}`).digest()
export const estaCifrado = (b: Uint8Array) => b.length > MAGIA.length + 28 && Buffer.from(b.subarray(0, MAGIA.length)).equals(MAGIA)

export function cifrarCopia(cuerpo: Uint8Array, secreto: string, clave: string): Uint8Array {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', llaveDe(secreto), iv)
  c.setAAD(Buffer.from(clave))
  const datos = Buffer.concat([c.update(cuerpo), c.final()])
  return new Uint8Array(Buffer.concat([MAGIA, iv, c.getAuthTag(), datos]))
}

export function descifrarCopia(cuerpo: Uint8Array, secreto: string, clave: string): Uint8Array {
  const b = Buffer.from(cuerpo)
  const d = createDecipheriv('aes-256-gcm', llaveDe(secreto), b.subarray(MAGIA.length, MAGIA.length + 12))
  d.setAAD(Buffer.from(clave))
  d.setAuthTag(b.subarray(MAGIA.length + 12, MAGIA.length + 28))
  try {
    return new Uint8Array(Buffer.concat([d.update(b.subarray(MAGIA.length + 28)), d.final()]))
  } catch {
    throw new CopiaNoDisponible('La copia cifrada no se pudo descifrar: la clave EDUGRID_S3_CLAVE_CIFRADO no corresponde o el archivo fue alterado.')
  }
}

/**
 * Envuelve un destino: cifra los paquetes (.json.gz) al guardar y los descifra al leer. Las copias
 * viejas sin cifrar se siguen leyendo igual. Los .sha256 de junto van tal cual (son la huella del
 * paquete sin cifrar, la que compara la restauración).
 */
export class CopiaCifrada implements CopiaExterna {
  readonly configurada = true
  readonly cifrada = true
  readonly nombre: string
  constructor(
    private readonly base: CopiaExterna,
    private readonly secreto: string,
  ) {
    this.nombre = `${base.nombre} · cifrada`
  }
  guardar(clave: string, cuerpo: Uint8Array) {
    return this.base.guardar(clave, clave.endsWith('.json.gz') ? cifrarCopia(cuerpo, this.secreto, clave) : cuerpo)
  }
  listar(prefijo: string) {
    return this.base.listar(prefijo)
  }
  async leer(clave: string) {
    const b = await this.base.leer(clave)
    return b && clave.endsWith('.json.gz') && estaCifrado(b) ? descifrarCopia(b, this.secreto, clave) : b
  }
  borrar(clave: string) {
    return this.base.borrar(clave)
  }
}

export const comprimir = (paquete: unknown): Uint8Array => gzipSync(Buffer.from(JSON.stringify(paquete)))
export const descomprimir = <T,>(cuerpo: Uint8Array): T => JSON.parse(gunzipSync(cuerpo).toString('utf8')) as T
export const sha256 = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex')

// ───────────── S3 / R2 ─────────────

const hmac = (llave: Buffer | string, texto: string) => createHmac('sha256', llave).update(texto).digest()
/** Codificación de URI de AWS (RFC 3986). La ruta se codifica por segmentos. */
const codificar = (t: string) => encodeURIComponent(t).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export interface Firma {
  metodo: string
  url: URL
  region: string
  llave: string
  secreto: string
  /** sha-256 hex del cuerpo (o UNSIGNED-PAYLOAD). */
  cuerpoHash: string
  fecha: Date
  /** Encabezados extra que también se firman (por ejemplo range o content-type). */
  extra?: Record<string, string>
}

/** Firma AWS Signature Version 4 para S3. Devuelve los encabezados que lleva la petición. */
export function firmarS3(f: Firma): Record<string, string> {
  const amz = f.fecha.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const dia = amz.slice(0, 8)
  const encabezados: Record<string, string> = { host: f.url.host, 'x-amz-content-sha256': f.cuerpoHash, 'x-amz-date': amz }
  for (const [k, v] of Object.entries(f.extra ?? {})) encabezados[k.toLowerCase()] = v.trim()
  const nombres = Object.keys(encabezados).sort()
  const consulta = [...f.url.searchParams.entries()]
    .map(([k, v]) => [codificar(k), codificar(v)] as const)
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
  const ruta = f.url.pathname.split('/').map((s) => codificar(decodeURIComponent(s))).join('/') || '/'
  const canonica = [f.metodo, ruta, consulta, ...nombres.map((n) => `${n}:${encabezados[n]}`), '', nombres.join(';'), f.cuerpoHash].join('\n')
  const alcance = `${dia}/${f.region}/s3/aws4_request`
  const aFirmar = ['AWS4-HMAC-SHA256', amz, alcance, sha256(canonica)].join('\n')
  const llaveFirma = hmac(hmac(hmac(hmac(`AWS4${f.secreto}`, dia), f.region), 's3'), 'aws4_request')
  const firma = createHmac('sha256', llaveFirma).update(aFirmar).digest('hex')
  const { host: _h, ...resto } = encabezados
  void _h
  return { ...resto, authorization: `AWS4-HMAC-SHA256 Credential=${f.llave}/${alcance}, SignedHeaders=${nombres.join(';')}, Signature=${firma}` }
}

export class CopiaS3 implements CopiaExterna {
  readonly configurada = true
  readonly nombre: string
  constructor(
    private readonly c: { endpoint: string; bucket: string; region: string; llave: string; secreto: string },
    private readonly pedir: typeof fetch = fetch,
  ) {
    this.nombre = /r2\.cloudflarestorage\.com/.test(c.endpoint) ? `Cloudflare R2 (${c.bucket})` : `S3 (${c.bucket})`
  }
  private url(clave = '', consulta: Record<string, string> = {}): URL {
    const u = new URL(`${this.c.endpoint.replace(/\/+$/, '')}/${this.c.bucket}${clave ? `/${clave.split('/').map((s) => encodeURIComponent(s)).join('/')}` : ''}`)
    for (const [k, v] of Object.entries(consulta)) u.searchParams.set(k, v)
    return u
  }
  private async enviar(metodo: string, url: URL, cuerpo?: Uint8Array, extra?: Record<string, string>): Promise<Response> {
    const headers = firmarS3({ metodo, url, region: this.c.region, llave: this.c.llave, secreto: this.c.secreto, cuerpoHash: sha256(cuerpo ?? ''), fecha: new Date(), extra })
    let r: Response
    try {
      r = await this.pedir(url, { method: metodo, headers, body: cuerpo ? new Blob([new Uint8Array(cuerpo)]) : undefined })
    } catch {
      throw new CopiaNoDisponible(`${this.nombre} no respondió.`)
    }
    if (!r.ok && !(metodo === 'GET' && r.status === 404) && !(metodo === 'DELETE' && r.status === 404)) {
      const detalle = (await r.text().catch(() => '')).match(/<Code>([^<]+)<\/Code>/)?.[1] ?? ''
      throw new CopiaNoDisponible(`${this.nombre} respondió ${r.status}${detalle ? ` (${detalle})` : ''}.`)
    }
    return r
  }
  async guardar(clave: string, cuerpo: Uint8Array) {
    await this.enviar('PUT', this.url(clave), cuerpo, { 'content-type': clave.endsWith('.sha256') ? 'text/plain' : 'application/gzip' })
  }
  async listar(prefijo: string): Promise<ObjetoCopia[]> {
    const salida: ObjetoCopia[] = []
    let token = ''
    for (let i = 0; i < 50; i++) {
      const r = await this.enviar('GET', this.url('', { 'list-type': '2', prefix: prefijo, ...(token ? { 'continuation-token': token } : {}) }))
      const xml = await r.text()
      for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const clave = /<Key>([^<]+)<\/Key>/.exec(m[1]!)?.[1]
        if (clave) salida.push({ clave: clave.replace(/&amp;/g, '&'), tamano: Number(/<Size>(\d+)<\/Size>/.exec(m[1]!)?.[1] ?? 0) })
      }
      token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1] ?? '') : ''
      if (!token) break
    }
    return salida.sort((a, b) => (a.clave < b.clave ? -1 : 1))
  }
  async leer(clave: string) {
    const r = await this.enviar('GET', this.url(clave))
    return r.status === 404 ? null : new Uint8Array(await r.arrayBuffer())
  }
  async borrar(clave: string) {
    await this.enviar('DELETE', this.url(clave))
  }
}

// ───────────── Carpeta del servidor (VPS, NAS, pruebas) ─────────────

export class CopiaCarpeta implements CopiaExterna {
  readonly configurada = true
  readonly nombre = 'Carpeta del servidor'
  private readonly raiz: string
  constructor(raiz: string) {
    this.raiz = resolve(raiz)
  }
  private ruta(clave: string): string {
    const r = resolve(this.raiz, clave)
    if (!r.startsWith(this.raiz + sep)) throw new CopiaNoDisponible('Clave inválida.')
    return r
  }
  async guardar(clave: string, cuerpo: Uint8Array) {
    const r = this.ruta(clave)
    await mkdir(dirname(r), { recursive: true })
    await writeFile(r, cuerpo)
  }
  async listar(prefijo: string): Promise<ObjetoCopia[]> {
    const dir = this.ruta(prefijo.replace(/\/+$/, '') || '.')
    const nombres = await readdir(dir).catch(() => [] as string[])
    const salida: ObjetoCopia[] = []
    for (const n of nombres) {
      const s = await stat(join(dir, n)).catch(() => null)
      if (s?.isFile()) salida.push({ clave: `${prefijo.replace(/\/+$/, '')}/${n}`, tamano: s.size })
    }
    return salida.sort((a, b) => (a.clave < b.clave ? -1 : 1))
  }
  async leer(clave: string) {
    return readFile(this.ruta(clave)).then((b) => new Uint8Array(b)).catch(() => null)
  }
  async borrar(clave: string) {
    await rm(this.ruta(clave), { force: true })
  }
}

// ───────────── Sin destino ─────────────

export class CopiaPendiente implements CopiaExterna {
  readonly configurada = false
  readonly nombre = 'Pendiente de configurar'
  constructor(readonly motivo: string) {}
  guardar(): Promise<void> {
    return Promise.reject(new CopiaNoDisponible(this.motivo))
  }
  listar(): Promise<ObjetoCopia[]> {
    return Promise.resolve([])
  }
  leer(): Promise<Uint8Array | null> {
    return Promise.reject(new CopiaNoDisponible(this.motivo))
  }
  borrar(): Promise<void> {
    return Promise.resolve()
  }
}

/** Elige el destino de la copia externa según las variables del servidor. */
export function copiaExternaDe(v: Record<string, string | undefined>): CopiaExterna {
  const s3 = {
    endpoint: (v.EDUGRID_S3_ENDPOINT ?? '').trim(),
    bucket: (v.EDUGRID_S3_BUCKET ?? '').trim(),
    region: (v.EDUGRID_S3_REGION ?? '').trim() || 'auto',
    llave: (v.EDUGRID_S3_ACCESS_KEY_ID ?? '').trim(),
    secreto: (v.EDUGRID_S3_SECRET_ACCESS_KEY ?? '').trim(),
  }
  const algunaS3 = Object.entries(s3).some(([k, x]) => k !== 'region' && x)
  const secretoCifrado = (v.EDUGRID_S3_CLAVE_CIFRADO ?? '').trim()
  // Mensaje 66: una clave de cifrado corta no se acepta en silencio (la copia quedaría débil): pendiente con motivo.
  if (secretoCifrado && secretoCifrado.length < MIN_CLAVE_CIFRADO)
    return new CopiaPendiente(`EDUGRID_S3_CLAVE_CIFRADO debe tener al menos ${MIN_CLAVE_CIFRADO} caracteres (genérala con «openssl rand -base64 48»).`)
  const conCifrado = (c: CopiaExterna) => (secretoCifrado ? new CopiaCifrada(c, secretoCifrado) : c)
  if (s3.endpoint && s3.bucket && s3.llave && s3.secreto) return conCifrado(new CopiaS3(s3))
  if (algunaS3) return new CopiaPendiente('Falta completar las variables EDUGRID_S3_* (endpoint, bucket y las dos llaves).')
  const dir = (v.EDUGRID_RESPALDO_DIR ?? '').trim()
  if (dir && !v.VERCEL) return conCifrado(new CopiaCarpeta(dir))
  if (dir) return new CopiaPendiente('En Vercel el disco se borra: la copia externa necesita R2/S3 (variables EDUGRID_S3_*).')
  return new CopiaPendiente('Falta configurar el destino externo (Cloudflare R2 con las variables EDUGRID_S3_*).')
}
