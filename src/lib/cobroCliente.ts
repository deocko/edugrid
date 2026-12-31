// Cobro a las familias en el navegador (Mensaje 20): emitir recibos, subir comprobantes y
// pedir los recordatorios automáticos. Con servidor, el folio y el correo los pone la API;
// sin servidor (demo en el navegador), se hace aquí con una sola copia local.
import { useCallback, useEffect } from 'react'
import { cuentaApi, hayServidor } from '../data/cuenta'
import type { EdugridRepository } from '../data/repository'
import type { Payment, PaymentReceipt } from '../data/types'
import { useApp, useStore } from '../state/context'
import { datosRecibo, MAX_COMPROBANTE, recordatoriosAutomaticos, siguienteFolioLocal, TIPOS_COMPROBANTE } from './cobro'
import { ahoraReal, nowISO, todayISO } from './format'

/** Recibo sin servidor: folio local y correo «demo» (no hay quién lo envíe). */
async function reciboLocal(repo: EdugridRepository, pagoId: string): Promise<PaymentReceipt> {
  const db = await repo.snapshot()
  const ya = db.paymentReceipts.find((r) => r.paymentId === pagoId)
  if (ya) return ya
  const p = db.payments.find((x) => x.id === pagoId)
  if (!p) throw new Error('No se encontró el pago.')
  const base = datosRecibo(db, p, p.registeredBy, ahoraReal())
  const para = base.guardianIds.map((id) => db.guardians.find((g) => g.id === id)?.email ?? '').filter((c) => c.includes('@'))
  const recibo: PaymentReceipt = {
    ...base,
    ...siguienteFolioLocal(db, base.cycleId),
    email: para.length ? { estado: 'demo', para, at: ahoraReal(), motivo: 'Demo sin servidor: el correo queda registrado y no se envía.' } : { estado: 'sin-correo', para, at: ahoraReal() },
  }
  await repo.insert('paymentReceipts', [recibo])
  return recibo
}

export function useCobro() {
  const { repo, cuenta, act } = useApp()
  const token = cuenta?.token
  const emitirRecibo = useCallback(
    async (pagoId: string): Promise<PaymentReceipt> => {
      if (!hayServidor()) {
        let r: PaymentReceipt | null = null
        await act(async (rp) => void (r = await reciboLocal(rp, pagoId)))
        return r!
      }
      await repo.confirmar?.()
      const r = await cuentaApi.cobroRecibo(token, pagoId)
      await repo.actualizar?.().catch(() => undefined)
      return r
    },
    [repo, token, act],
  )
  /** Registra el pago (con su bitácora) y emite su recibo. */
  const registrarPago = useCallback(
    async (p: Payment, audit: { action: string; detail: string }): Promise<PaymentReceipt> => {
      await act((rp) => rp.insert('payments', [p]), audit)
      return emitirRecibo(p.id)
    },
    [act, emitirRecibo],
  )
  const subirComprobante = useCallback(
    async (a: Comprobante): Promise<{ id: string; storage: 'db' | 'local'; dataUrl?: string }> => {
      if (!hayServidor()) return { id: `adj-${crypto.randomUUID().slice(0, 8)}`, storage: 'local', dataUrl: a.datos }
      const r = await cuentaApi.subirComprobante(token, { nombre: a.nombre, tipo: a.tipo, datos: a.datos })
      return { id: r.id, storage: 'db' }
    },
    [token],
  )
  const verComprobante = useCallback(async (id: string) => (await cuentaApi.verComprobante(token, id)).datos, [token])
  return { emitirRecibo, registrarPago, subirComprobante, verComprobante }
}

/**
 * Recordatorios automáticos (3 días antes del vencimiento). Se piden una vez por día y sesión
 * al abrir la app; el servidor no repite ninguno (id fijo por cargo y responsable).
 */
export function RecordatoriosAutomaticos() {
  const { db, session, cuenta, repo, act } = useStore()
  const listo = !!db && !!session
  useEffect(() => {
    // Mensaje 59: con solo el campus no hay cobro (el servidor lo rechaza con 403), así que ni se pide.
    if (!listo || session?.role === 'docente' || cuenta?.escuela.producto === 'campus') return
    const hoy = todayISO()
    const clave = `edugrid.recordatorios.${cuenta?.escuela.id ?? 'demo'}.${hoy}`
    try {
      if (sessionStorage.getItem(clave)) return
      sessionStorage.setItem(clave, '1')
    } catch {
      /* sin almacenamiento: se pide igual */
    }
    if (hayServidor()) {
      void cuentaApi
        .cobroRecordatorios(cuenta?.token, hoy)
        .then((r) => (r.creados > 0 ? repo.actualizar?.() : undefined))
        .catch(() => undefined)
      return
    }
    void (async () => {
      const snap = await repo.snapshot()
      const nuevos = recordatoriosAutomaticos(snap, hoy, nowISO()).map((r) => ({ ...r, email: { estado: 'demo' as const, para: [], at: nowISO(), motivo: 'Demo sin servidor: no se envía.' } }))
      if (nuevos.length) await act((rp) => rp.insert('reminders', nuevos)).catch(() => undefined)
    })()
  }, [listo, session?.role, cuenta?.escuela.id, cuenta?.escuela.producto, cuenta?.token, repo, act])
  return null
}

export interface Comprobante {
  nombre: string
  tipo: string
  datos: string
  tamano: number
}

const leerComoDataUrl = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('No se pudo leer el archivo.'))
    r.readAsDataURL(f)
  })

const tamanoDe = (dataUrl: string) => {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)
}

export const formatoTamano = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/**
 * Prepara el comprobante: las fotos se reducen a JPEG (lado mayor 1600 px y, si hace falta, menos
 * calidad) hasta pesar 2 MB o menos; un PDF se sube tal cual si no pasa de 2 MB.
 */
export async function prepararComprobante(file: File): Promise<Comprobante> {
  if (!(TIPOS_COMPROBANTE as readonly string[]).includes(file.type) && !file.type.startsWith('image/'))
    throw new Error('Sube una foto (JPG, PNG o WebP) o un PDF.')
  const nombre = file.name || 'comprobante'
  if (file.type === 'application/pdf') {
    if (file.size > MAX_COMPROBANTE) throw new Error(`El PDF pesa ${formatoTamano(file.size)}: el máximo es 2 MB. Sube una foto del comprobante o un PDF más ligero.`)
    const datos = await leerComoDataUrl(file)
    return { nombre, tipo: 'application/pdf', datos, tamano: tamanoDe(datos) }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No se pudo abrir la foto.'))
      i.src = url
    })
    for (const [lado, calidad] of [[1600, 0.82], [1400, 0.72], [1200, 0.62], [1000, 0.55]] as const) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * escala))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * escala))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('No se pudo procesar la foto.')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const datos = canvas.toDataURL('image/jpeg', calidad)
      const tamano = tamanoDe(datos)
      if (tamano <= MAX_COMPROBANTE) return { nombre: nombre.replace(/\.\w+$/, '') + '.jpg', tipo: 'image/jpeg', datos, tamano }
    }
    throw new Error('La foto sigue pesando más de 2 MB aun reducida. Toma la foto otra vez, más de cerca.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
