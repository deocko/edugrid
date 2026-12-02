import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Database } from '../src/data/types'
import { ejecutorNeon } from './_lib/db.js'
import { elegirBase, registrarBase } from './_lib/base.js'
import type { Entorno } from './_lib/http.js'

let semilla: Database | null = null

/**
 * Entorno real en Vercel: Neon por DATABASE_URL (un valor por entorno de Vercel) y la semilla DEMO
 * del repositorio. Antes de conectarse, la guarda de base.ts revisa que una vista previa no use la
 * base de producción (Mensaje 30) y el log dice qué base usa este entorno.
 */
export const entorno: Entorno = {
  ejecutor: () => {
    const base = elegirBase(process.env)
    registrarBase(base)
    return ejecutorNeon(base.url)
  },
  semilla: () => (semilla ??= JSON.parse(readFileSync(join(process.cwd(), 'src/data/seed.json'), 'utf8')) as Database),
  variables: process.env,
}
