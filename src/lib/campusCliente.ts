// Mensaje 47: campus virtual en el navegador. Sube un material en archivo (PDF o imagen) por partes, igual que
// las entregas del Mensaje 41, lo abre para verlo y lo borra con su archivo. Siempre con la sesión de la escuela.
import { useCallback } from 'react'
import { cuentaApi } from '../data/cuenta'
import type { Course, CourseMaterial } from '../data/types'
import { useApp } from '../state/context'
import { firmaCoincide, PARTE_BASE64, tipoBase } from './entregas'
import { base64ABlob, leerBase64 } from './entregasCliente'
import { TIPOS_MATERIAL, TOPE_MATERIAL } from './campus'

const POR_EXTENSION: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

/** Revisa en el navegador el PDF o la imagen antes de subirlo (el servidor lo vuelve a revisar). */
export async function revisarArchivoMaterial(file: File): Promise<{ tipo: string } | { error: string }> {
  const tipo = tipoBase(file.type || '') || POR_EXTENSION[(file.name.split('.').pop() ?? '').toLowerCase()] || ''
  if (!TIPOS_MATERIAL.includes(tipo)) return { error: 'El material en archivo debe ser un PDF o una imagen (JPG, PNG o WebP). Para un video, pega su enlace.' }
  if (file.size <= 0) return { error: 'El archivo está vacío.' }
  if (file.size > TOPE_MATERIAL) return { error: 'El archivo pesa más de 10 MB. Para un video, pega su enlace de YouTube o Drive.' }
  if (!firmaCoincide(tipo, new Uint8Array(await file.slice(0, 16).arrayBuffer()))) return { error: 'El contenido del archivo no corresponde a su tipo. Vuelve a elegirlo.' }
  return { tipo }
}

export function useCampus() {
  const { cuenta, repo } = useApp()
  const token = cuenta?.token ?? ''

  const subirMaterial = useCallback(
    async (curso: Course, titulo: string, file: File, progreso?: (p: number) => void): Promise<CourseMaterial> => {
      if (!token) throw new Error('El campus virtual solo está disponible con la cuenta de tu escuela.')
      const r = await revisarArchivoMaterial(file)
      if ('error' in r) throw new Error(r.error)
      await repo.confirmar?.()
      const ini = await cuentaApi.campusMaterialIniciar(token, { cursoId: curso.id, tipo: r.tipo, tamano: file.size, nombre: file.name })
      const b64 = await leerBase64(file)
      const total = Math.max(1, Math.ceil(b64.length / PARTE_BASE64))
      for (let i = 0; i < total; i++) {
        await cuentaApi.campusMaterialParte(token, { id: ini.id, indice: i, datos: b64.slice(i * PARTE_BASE64, (i + 1) * PARTE_BASE64) })
        progreso?.((i + 1) / (total + 1))
      }
      const m = await cuentaApi.campusMaterialTerminar(token, { cursoId: curso.id, titulo, adjuntoId: ini.id })
      progreso?.(1)
      await repo.actualizar?.().catch(() => undefined)
      return m
    },
    [token, repo],
  )

  const abrirMaterial = useCallback(
    async (m: CourseMaterial): Promise<Blob> => {
      if (!m.file) throw new Error('Este material no tiene archivo.')
      const q = (parte: number) => `?id=${encodeURIComponent(m.id)}&parte=${parte}`
      const primera = await cuentaApi.campusMaterialArchivo(token, q(0))
      const partes = [primera.datos]
      for (let i = 1; i < primera.partes; i++) partes.push((await cuentaApi.campusMaterialArchivo(token, q(i))).datos)
      return base64ABlob(partes, primera.tipo)
    },
    [token],
  )

  const borrarMaterialArchivo = useCallback(
    async (m: CourseMaterial) => {
      await cuentaApi.campusMaterialBorrar(token, m.id)
      await repo.actualizar?.().catch(() => undefined)
    },
    [token, repo],
  )

  return { subirMaterial, abrirMaterial, borrarMaterialArchivo }
}
