import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { DocumentoLegalDatos } from '../data/legal'
import { useIdioma } from '../lib/idioma'
import { llegoAbajo, type EvidenciaScroll } from '../lib/suscripcion'
import { CuerpoLegal } from '../pages/legal/DocumentoLegal'

/**
 * Caja de lectura obligatoria (Mensaje 40): el documento vive en una caja de altura fija con scroll
 * propio y su casilla «He leído este documento hasta el final» empieza DESACTIVADA. Se activa solo
 * cuando el scroll llega abajo (24 px de tolerancia), con mouse, teclado (la caja recibe el foco y
 * responde a flechas, Av Pág y Fin) o táctil. La evidencia (posición, alturas y tiempo de lectura)
 * viaja al servidor, que la vuelve a revisar: marcar la casilla desde la consola no basta.
 */
export function LecturaObligatoria({
  doc,
  version,
  aceptado,
  onCambio,
}: {
  doc: DocumentoLegalDatos
  version: string
  aceptado: boolean
  /** Evidencia al marcar la casilla; null al desmarcarla. */
  onCambio: (evidencia: EvidenciaScroll | null) => void
}) {
  const { t } = useIdioma()
  const C = t.contratacion
  const caja = useRef<HTMLDivElement>(null)
  const inicio = useRef(Date.now())
  const [avance, setAvance] = useState(0)
  const [evidencia, setEvidencia] = useState<EvidenciaScroll | null>(null)

  const medir = useCallback(() => {
    const el = caja.current
    if (!el) return
    const m = { scrollTop: Math.max(0, el.scrollTop), clientHeight: el.clientHeight, scrollHeight: el.scrollHeight }
    const recorrido = m.scrollHeight <= m.clientHeight ? 1 : (m.scrollTop + m.clientHeight) / m.scrollHeight
    setAvance((a) => Math.max(a, Math.min(100, Math.round(recorrido * 100))))
    // Una vez que llegó abajo queda leído aunque vuelva a subir.
    if (llegoAbajo(m)) setEvidencia((e) => e ?? { alFinal: true, ...m, msLectura: Date.now() - inicio.current })
  }, [])

  useEffect(() => {
    medir()
    const el = caja.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [medir])

  const leido = evidencia !== null
  const idTitulo = `lectura-${doc.id}`
  const idEstado = `lectura-estado-${doc.id}`
  return (
    <section className="grid gap-2 rounded-2xl border border-line bg-surface p-3 sm:p-4" data-lectura={doc.id} data-leido={leido ? 'si' : 'no'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={idTitulo} className="font-bold text-heading">
          {doc.titulo} <span className="text-sm font-normal text-muted">· {t.legal.version(version)}</span>
        </h3>
        <Link to={doc.ruta} target="_blank" rel="noopener" className="text-sm font-semibold text-link underline">
          {C.verCompleto}
        </Link>
      </div>
      <div
        ref={caja}
        onScroll={medir}
        tabIndex={0}
        role="region"
        aria-labelledby={idTitulo}
        aria-describedby={idEstado}
        className="grid h-72 gap-4 overflow-y-auto overscroll-contain rounded-xl border border-line bg-bg p-4 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-80"
        lang="es-MX"
        data-caja-lectura
      >
        <CuerpoLegal doc={doc} nivel={3} />
        <p className="pt-2 text-center text-xs font-semibold text-muted" data-fin-documento>— Fin del documento · {t.legal.version(version)} —</p>
      </div>
      <div className="grid gap-1">
        <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={leido ? 100 : avance} aria-label={C.avance(leido ? 100 : avance)}>
          <div className={`h-full rounded-full transition-[width] ${leido ? 'bg-success' : 'bg-primary'}`} style={{ width: `${leido ? 100 : avance}%` }} />
        </div>
        <p id={idEstado} className="text-sm text-muted" aria-live="polite" data-estado-lectura>
          {leido ? C.leido : avance >= 70 ? C.faltaPoco : C.faltaLeer}
        </p>
      </div>
      <label className={`flex min-h-11 items-start gap-2 text-sm font-semibold ${leido ? 'text-heading' : 'cursor-not-allowed text-muted'}`}>
        <input
          type="checkbox"
          className="mt-0.5 size-5"
          disabled={!leido}
          checked={aceptado && leido}
          onChange={(e) => onCambio(e.target.checked && evidencia ? evidencia : null)}
          data-casilla={doc.id}
        />
        <span>{C.casilla}</span>
      </label>
    </section>
  )
}
