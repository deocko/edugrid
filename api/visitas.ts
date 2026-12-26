import { entorno } from './_entorno.js'
import { manejarVisitas } from './_lib/http.js'

// /api/visitas: total de visitas al sitio público (Mensaje 84, ver api/_lib/visitas.ts)
export const GET = (req: Request) => manejarVisitas(req, entorno)
export const POST = (req: Request) => manejarVisitas(req, entorno)
export const OPTIONS = (req: Request) => manejarVisitas(req, entorno)
