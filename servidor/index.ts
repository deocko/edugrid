/**
 * Servidor Node de EDUGRID: sirve la app ya compilada (dist/) y la API (/api/datos,
 * /api/salud, /api/visitas, /api/cuenta/…) con los mismos manejadores que usa Vercel. Sirve para correr EDUGRID
 * en un VPS (Coolify, Dokploy…) o en la computadora.
 *
 * - Con DATABASE_URL usa Neon (o cualquier Postgres al que llegue el driver de Neon).
 * - Sin DATABASE_URL usa Postgres en memoria (PGlite): los datos se pierden al cerrarlo.
 *
 * Push (Mensaje 28): /api/push/… con las llaves VAPID de las variables, o EDUGRID_PUSH_BUZON para pruebas.
 *
 * Uso: npm run build:servidor && npm run servidor   (abre http://localhost:3000)
 */
import { createServer } from 'node:http'
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { ejecutorNeon, type Ejecutor } from '../api/_lib/db'
import { elegirBase, registrarBase } from '../api/_lib/base'
import { manejarCuenta, manejarDatos, manejarPush, manejarSalud, manejarVisitas, type Entorno } from '../api/_lib/http'
import type { EnviadorPush } from '../api/_lib/push'
import { CorreoDemo, type AdaptadorCorreo } from '../api/_lib/correo'
import { proveedorSimulado } from '../api/_lib/iaProveedor'
import type { Database } from '../src/data/types'

let ejecutor: Ejecutor | null = null
/** Si la guarda de la base rechaza DATABASE_URL, cada petición a la API responde 503 con este motivo. */
let errorBase: Error | null = null
if (process.env.DATABASE_URL) {
  // Misma guarda que en Vercel (Mensaje 30): un servidor de desarrollo o vista previa (EDUGRID_ENTORNO,
  // por omisión «development») no usa la base de producción; la API responde 503 con el motivo.
  try {
    const base = elegirBase(process.env)
    registrarBase(base)
    ejecutor = ejecutorNeon(base.url)
  } catch (e) {
    errorBase = e instanceof Error ? e : new Error(String(e))
    console.error(`[edugrid-base] ${errorBase.message}`)
  }
} else {
  const { PGlite } = await import('@electric-sql/pglite')
  const { ejecutorPglite } = await import('./pglite')
  ejecutor = ejecutorPglite(new PGlite())
  console.log('Sin DATABASE_URL: se usa una base Postgres en memoria (los datos se pierden al cerrar).')
}

/**
 * Solo para pruebas en la computadora (nunca en Vercel): con EDUGRID_BUZON=archivo.jsonl y sin
 * RESEND_API_KEY, cada correo se escribe en ese archivo (como si llegara a un buzón) y la app
 * sigue en modo demo. Así las pruebas e2e pueden abrir la liga de recuperación, que nunca se
 * muestra en pantalla.
 */
const buzonEnArchivo = (ruta: string): AdaptadorCorreo => {
  const demo = new CorreoDemo()
  return {
    nombre: `Buzón local (${ruta})`,
    demo: true,
    enviar: async (mensajes) => {
      for (const m of mensajes) appendFileSync(ruta, `${JSON.stringify({ para: m.para, asunto: m.asunto, texto: m.texto, adjuntos: m.adjuntos?.map((a) => ({ nombre: a.nombre, bytes: Buffer.from(a.base64, 'base64').length })) })}\n`)
      return demo.enviar(mensajes)
    },
  }
}

// Mensaje 30: /api/salud informa la misma versión que la app compilada (dist/version.json).
if (!process.env.EDUGRID_VERSION && existsSync('dist/version.json')) {
  try {
    process.env.EDUGRID_VERSION = String((JSON.parse(readFileSync('dist/version.json', 'utf8')) as { version?: string }).version ?? '')
  } catch {
    /* sin versión: /api/salud dice «local» */
  }
}

/**
 * Solo para pruebas en la computadora (nunca en Vercel): con EDUGRID_PUSH_BUZON=archivo.jsonl, cada push
 * se escribe en ese archivo en lugar de mandarse a Google/Apple/Mozilla. Se aceptan endpoints de
 * https://push.example.com/…; los que terminan en «/muerta» responden 410 (suscripción que ya no existe).
 */
const pushEnArchivo = (ruta: string): EnviadorPush => ({
  nombre: `Push local (${ruta})`,
  hostsExtra: [/^push\.example\.com$/],
  enviar: async (s, payload) => {
    const estado = s.endpoint.endsWith('/muerta') ? 410 : 201
    appendFileSync(ruta, `${JSON.stringify({ endpoint: s.endpoint, estado, payload: JSON.parse(payload) as unknown })}\n`)
    return estado
  },
})

let semilla: Database | null = null
const buzonPush = (process.env.EDUGRID_PUSH_BUZON ?? '').trim()
const buzon = (process.env.EDUGRID_BUZON ?? '').trim()
// Mensaje 99, solo en la computadora (en Vercel no existe): EDUGRID_IA_SIMULADA=si prueba la IA del campus sin llave ni internet.
const iaSimulada = (process.env.EDUGRID_IA_SIMULADA ?? '').toLowerCase() === 'si' && !process.env.EDUGRID_IA_LLAVE
const entorno: Entorno = {
  ejecutor: () => {
    if (errorBase) throw errorBase
    return ejecutor!
  },
  semilla: () => (semilla ??= JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database),
  variables: process.env,
  ...(buzon && !process.env.RESEND_API_KEY ? { correo: buzonEnArchivo(buzon) } : {}),
  ...(buzonPush && !process.env.VAPID_PRIVATE_KEY ? { push: pushEnArchivo(buzonPush) } : {}),
  ...(iaSimulada ? { ia: proveedorSimulado() } : {}),
}

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
}
// Los mismos encabezados de seguridad que vercel.json (una sola fuente de verdad), en la app y en la API (Mensaje 107).
const SEGURIDAD = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] }).headers.find((h) => h.source === '/(.*)')?.headers ?? []
/** Vercel corta el cuerpo en 4.5 MB; aquí el tope es parecido para que nadie llene la memoria del servidor. */
const MAX_CUERPO = 6 * 1024 * 1024
/** Si el servidor está detrás de un proxy propio (Coolify, Nginx), ese proxy pone la IP real de quien llama. */
const proxyConfiable = (process.env.EDUGRID_PROXY_CONFIABLE ?? '').toLowerCase() === 'si'
const puerto = Number(process.env.PORT ?? 3000)
const RUTAS = { '/api/datos': manejarDatos, '/api/salud': manejarSalud, '/api/visitas': manejarVisitas } as const
/** Solo para pruebas: simula una red lenta (por ejemplo EDUGRID_LATENCIA_MS=800). */
const latencia = Number(process.env.EDUGRID_LATENCIA_MS ?? 0)

createServer(async (req, res) => {
  for (const h of SEGURIDAD) res.setHeader(h.key, h.value)
  try {
    const url = new URL(req.url ?? '/', `http://localhost:${puerto}`)
    const api = url.pathname.startsWith('/api/cuenta/') ? manejarCuenta : url.pathname.startsWith('/api/push/') ? manejarPush : RUTAS[url.pathname as keyof typeof RUTAS]
    if (api) {
      if (latencia) await new Promise((r) => setTimeout(r, latencia))
      const trozos: Buffer[] = []
      let bytes = 0
      for await (const t of req) {
        bytes += (t as Buffer).length
        if (bytes > MAX_CUERPO) {
          res.writeHead(413, { 'content-type': 'application/json; charset=utf-8', connection: 'close' })
          res.end(JSON.stringify({ error: 'Lo que se envió pesa demasiado.' }))
          return
        }
        trozos.push(t as Buffer)
      }
      const sinCuerpo = req.method === 'GET' || req.method === 'HEAD' || trozos.length === 0
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
      // Como hace Vercel: la IP de quien llama (evidencia de la aceptación de los términos, Mensaje 40, y límite de peticiones).
      // Lo que mande el navegador en ese encabezado no se cree, salvo que venga de un proxy propio: toma la que este agregó.
      const deProxy = proxyConfiable ? headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() : ''
      headers.delete('x-real-ip')
      headers.set('x-forwarded-for', deProxy || req.socket.remoteAddress || '')
      const r = await api(new Request(url, { method: req.method, headers, body: sinCuerpo ? undefined : Buffer.concat(trozos) }), entorno)
      const cookies = r.headers.getSetCookie()
      res.writeHead(r.status, { ...Object.fromEntries(r.headers), ...(cookies.length ? { 'set-cookie': cookies } : {}) })
      res.end(Buffer.from(await r.arrayBuffer()))
      return
    }
    let archivo = join('dist', normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''))
    // Archivos ocultos (.env, .git…): no existen para nadie.
    if (/(^|[/\\])\.(?!well-known)/.test(decodeURIComponent(url.pathname))) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('No existe')
      return
    }
    if (!existsSync(archivo) || statSync(archivo).isDirectory()) archivo = join('dist', 'index.html')
    res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream' })
    res.end(readFileSync(archivo))
  } catch (e) {
    console.error('[edugrid-servidor]', e)
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Error del servidor')
  }
}).listen(puerto, () => console.log(`EDUGRID en http://localhost:${puerto}`))
