import { entorno } from '../_entorno.js'
import { manejarPush } from '../_lib/http.js'

// /api/push/<acción>: suscribir, cancelar, estado y enviar (Mensaje 28, ver api/_lib/http.ts)
export const POST = (req: Request) => manejarPush(req, entorno)
export const OPTIONS = (req: Request) => manejarPush(req, entorno)
