/**
 * Servidor Node de EDUGRID: sirve la app ya compilada (dist/) y la API (/api/datos,
 * /api/salud, /api/cuenta/…) con los mismos manejadores que usa Vercel. Sirve para correr EDUGRID
 * en un VPS (Coolify, Dokploy…) o en la computadora.
 *
 * - Con DATABASE_URL usa Neon (o cualquier Postgres al que llegue el driver de Neon).
 * - Sin DATABASE_URL usa Postgres en memoria (PGlite): los datos se pierden al cerrarlo.
 *
 * Uso: npm run build:servidor && npm run servidor   (abre http://localhost:3000)
 */
import { createServer } from 'node:http'
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { ejecutorNeon, type Ejecutor } from '../api/_lib/db'
import { elegirBase, registrarBase } from '../api/_lib/base'
import { manejarCuenta, manejarDatos, manejarSalud, type Entorno } from '../api/_lib/http'
import { CorreoDemo, type AdaptadorCorreo } from '../api/_lib/correo'
import type { Database } from '../src/data/types'

let ejecutor: Ejecutor
if (process.env.DATABASE_URL) {
  // Misma guarda que en Vercel: con VERCEL_ENV=preview no arranca contra la base de producción.
  const base = elegirBase(process.env)
  registrarBase(base)
  ejecutor = ejecutorNeon(base.url)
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
      for (const m of mensajes) appendFileSync(ruta, `${JSON.stringify({ para: m.para, asunto: m.asunto, texto: m.texto })}\n`)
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

let semilla: Database | null = null
const buzon = (process.env.EDUGRID_BUZON ?? '').trim()
const entorno: Entorno = {
  ejecutor: () => ejecutor,
  semilla: () => (semilla ??= JSON.parse(readFileSync('src/data/seed.json', 'utf8')) as Database),
  variables: process.env,
  ...(buzon && !process.env.RESEND_API_KEY ? { correo: buzonEnArchivo(buzon) } : {}),
}

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
}
// La misma política de seguridad de contenido que vercel.json (una sola fuente de verdad).
const CSP = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers?: { headers: { key: string; value: string }[] }[] }).headers?.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')?.value
const puerto = Number(process.env.PORT ?? 3000)
const RUTAS = { '/api/datos': manejarDatos, '/api/salud': manejarSalud } as const
/** Solo para pruebas: simula una red lenta (por ejemplo EDUGRID_LATENCIA_MS=800). */
const latencia = Number(process.env.EDUGRID_LATENCIA_MS ?? 0)

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://localhost:${puerto}`)
    const api = url.pathname.startsWith('/api/cuenta/') ? manejarCuenta : RUTAS[url.pathname as keyof typeof RUTAS]
    if (api) {
      if (latencia) await new Promise((r) => setTimeout(r, latencia))
      const trozos: Buffer[] = []
      for await (const t of req) trozos.push(t as Buffer)
      const sinCuerpo = req.method === 'GET' || req.method === 'HEAD' || trozos.length === 0
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
      const r = await api(new Request(url, { method: req.method, headers, body: sinCuerpo ? undefined : Buffer.concat(trozos) }), entorno)
      res.writeHead(r.status, Object.fromEntries(r.headers))
      res.end(Buffer.from(await r.arrayBuffer()))
      return
    }
    let archivo = join('dist', normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''))
    if (!existsSync(archivo) || statSync(archivo).isDirectory()) archivo = join('dist', 'index.html')
    res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream', ...(CSP ? { 'content-security-policy': CSP } : {}) })
    res.end(readFileSync(archivo))
  } catch (e) {
    console.error('[edugrid-servidor]', e)
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('Error del servidor')
  }
}).listen(puerto, () => console.log(`EDUGRID en http://localhost:${puerto}`))
