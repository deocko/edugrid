/**
 * Mensaje 84 — contador de visitas del sitio público (edugrid.mx).
 *
 * Qué se guarda: UNA fila en «visitas_publicas» con el total y, para frenar abusos, cuántas visitas se contaron en el
 * minuto en curso. Nada más: ni IP, ni navegador, ni página, ni una fila por visita. La petición no trae cuerpo ni
 * identificador; del encabezado User-Agent solo se mira si es un robot y no se guarda.
 */
import type { Ejecutor } from './db.js'
import { asegurarEsquema, enContexto } from './servicio.js'

/** Tope de visitas que se cuentan por minuto en todo el sitio: lo que pase de ahí no se suma (no hace falta la IP). */
export const TOPE_POR_MINUTO = 60

/** Robots que se anuncian como tales (buscadores, vistas previas de enlaces, monitores, navegadores automáticos, scripts). «Cubot» es una marca de celulares. */
const ROBOT = /(?<!cu)bot\b|bot[/;_-]|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|embedly|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|pingdom|uptime|monitor|curl|wget|python|java\/|okhttp|go-http|node-fetch|axios|undici|libwww|scrapy/i

export const esRobot = (agente: string | null): boolean => !agente || ROBOT.test(agente)

/** ¿La petición sale de una página del propio sitio (o de un origen de EDUGRID_ORIGENES)? */
export function delSitio(req: Request, origenes: string | undefined): boolean {
  const origen = req.headers.get('origin')
  if (origen && (origenes ?? '').split(',').some((o) => o.trim() === origen)) return true
  // Los navegadores actuales lo mandan siempre y una página ajena no lo puede falsificar.
  const sitio = req.headers.get('sec-fetch-site')
  if (sitio) return sitio === 'same-origin'
  if (!origen) return false
  try {
    return new URL(origen).host === (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host)
  } catch {
    return false
  }
}

const LEER = { text: `select total from "visitas_publicas" where id = 'sitio'` }
const aTotal = (filas: Record<string, unknown>[] | undefined): number | null => (filas?.[0] ? Number(filas[0].total) : null)

export async function leerVisitas(db: Ejecutor): Promise<number | null> {
  await asegurarEsquema(db)
  return aTotal((await enContexto(db, {}, [LEER]))[0])
}

/** Suma una visita (si no se llegó al tope del minuto) y devuelve el total. */
export async function contarVisita(db: Ejecutor, ahora: Date): Promise<{ total: number | null; contada: boolean }> {
  await asegurarEsquema(db)
  const minuto = new Date(Math.floor(ahora.getTime() / 60_000) * 60_000).toISOString()
  const [suma, lectura] = await enContexto(db, { 'edugrid.visitas': 'si' }, [
    {
      text: `update "visitas_publicas"
set total = total + 1, en_minuto = case when minuto = $1::timestamptz then en_minuto + 1 else 1 end, minuto = $1::timestamptz
where id = 'sitio' and (minuto is distinct from $1::timestamptz or en_minuto < $2::int) returning total`,
      params: [minuto, TOPE_POR_MINUTO],
    },
    LEER,
  ])
  return { total: aTotal(lectura), contada: (suma?.length ?? 0) > 0 }
}
