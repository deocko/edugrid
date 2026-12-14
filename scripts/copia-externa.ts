/**
 * Mensaje 66 — herramienta de la copia externa (R2/S3) para el procedimiento de restauración.
 * Sirve aunque la app o la base no estén disponibles: solo necesita las variables EDUGRID_S3_*
 * (y EDUGRID_S3_CLAVE_CIFRADO si las copias van cifradas) en el entorno de quien la corre.
 *
 *   npm run copia-externa -- listar <escuela>             Copias de la escuela, de la más nueva a la más vieja.
 *   npm run copia-externa -- verificar <escuela>          Baja la más nueva, la descifra y comprueba su huella.
 *   npm run copia-externa -- bajar <clave> <salida.json>  Baja una copia, comprueba su huella y la guarda como JSON.
 *
 * Nunca imprime llaves. Ver docs/RESPALDOS-R2.md.
 */
import { writeFileSync } from 'node:fs'
import { copiaExternaDe, descomprimir, fechaDeClave, prefijoEscuela, sha256, type CopiaExterna } from '../api/_lib/copiaExterna'
import type { PaqueteRespaldo } from '../api/_lib/respaldo'

/** Baja una copia y la abre: comprueba la huella contra el .sha256 de junto. Lanza un error si algo no cuadra. */
export async function abrirCopia(copia: CopiaExterna, clave: string): Promise<{ paquete: PaqueteRespaldo; huella: string }> {
  const cuerpo = await copia.leer(clave)
  if (!cuerpo) throw new Error(`No existe la copia ${clave}.`)
  const huella = sha256(cuerpo)
  const esperada = await copia.leer(`${clave}.sha256`).then((b) => (b ? new TextDecoder().decode(b).trim() : null))
  if (!esperada) throw new Error('La copia no tiene su archivo .sha256: no se puede comprobar.')
  if (esperada !== huella) throw new Error('La copia no coincide con su huella sha-256: no la uses.')
  return { paquete: descomprimir<PaqueteRespaldo>(cuerpo), huella }
}

async function principal(args: string[]): Promise<void> {
  const copia = copiaExternaDe(process.env)
  if (!copia.configurada) throw new Error(`Copia externa no configurada: ${copia.motivo}`)
  const [orden, a, b] = args
  if (orden === 'listar' || orden === 'verificar') {
    if (!a) throw new Error('Falta el id de la escuela.')
    const copias = (await copia.listar(prefijoEscuela(a))).filter((o) => fechaDeClave(o.clave)).reverse()
    if (orden === 'listar') {
      for (const o of copias) console.log(`${fechaDeClave(o.clave)!.toISOString()}  ${String(o.tamano).padStart(10)} B  ${o.clave}`)
      console.log(`${copias.length} copias en ${copia.nombre}`)
      return
    }
    if (!copias[0]) throw new Error('La escuela no tiene copias externas.')
    const { paquete, huella } = await abrirCopia(copia, copias[0].clave)
    const filas = Object.values(paquete.datos ?? {}).reduce((n, t) => n + (Array.isArray(t) ? t.length : 0), 0)
    console.log(`✓ ${copias[0].clave}\n  escuela ${paquete.manifiesto.escuela} · fecha ${paquete.manifiesto.fecha} · migración ${paquete.manifiesto.migracion} · ${filas} filas · sha-256 ${huella}`)
    return
  }
  if (orden === 'bajar') {
    if (!a || !b) throw new Error('Uso: bajar <clave> <salida.json>')
    const { paquete, huella } = await abrirCopia(copia, a)
    writeFileSync(b, JSON.stringify(paquete))
    console.log(`✓ ${a} → ${b} (sha-256 ${huella})`)
    return
  }
  throw new Error('Órdenes: listar <escuela> · verificar <escuela> · bajar <clave> <salida.json>')
}

if (process.argv[1]?.includes('copia-externa'))
  principal(process.argv.slice(2)).catch((e: unknown) => {
    console.error(`✗ ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
