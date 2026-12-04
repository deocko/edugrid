import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, Field, Input, LoadingState, Notice } from '../../components/ui'
import { cuentaApi, ErrorApi, hayServidor } from '../../data/cuenta'
import type { PanelSuscripcion, ResultadoContratacion } from '../../data/suscripcionTipos'
import { formatDate, formatMoney } from '../../lib/format'
import { useIdioma } from '../../lib/idioma'
import { DOCUMENTOS, DOCUMENTOS_ACEPTACION, RUTA_DOCUMENTO, type DocumentoAceptacion } from '../../lib/legal'
import { cotizar, finDePeriodo, type Periodicidad } from '../../lib/planes'
import { CLAVE_CONTRATACION, descargarPdf } from '../../lib/suscripcionCliente'
import { useStore } from '../../state/context'
import { AuthLayout } from '../cuenta/AuthLayout'
import { CuerpoDocumento } from '../legal/DocumentoLegal'

/** Tolerancia para considerar que el scroll llegó al final (la misma que revisa el servidor). */
const TOLERANCIA = 24

type EstadoLectura = 'abriendo' | 'leyendo' | 'confirmando' | 'leido' | 'error'

/**
 * Un documento en su caja de altura fija con scroll propio (Mensaje 40). La casilla empieza desactivada
 * y solo se activa cuando el servidor confirma que el scroll llegó al final (tolerancia 24 px) después de
 * un tiempo mínimo de lectura. Funciona con mouse, teclado (la caja recibe el foco) y táctil.
 */
function CajaDocumento({ id, token, marcado, onMarcar, onLectura }: { id: DocumentoAceptacion; token: string; marcado: boolean; onMarcar: (v: boolean) => void; onLectura: (lecturaId: string) => void }) {
  const { t } = useIdioma()
  const S = t.suscripcion
  const doc = DOCUMENTOS[id]
  const caja = useRef<HTMLDivElement>(null)
  const [lecturaId, setLecturaId] = useState<string | null>(null)
  const [estado, setEstado] = useState<EstadoLectura>('abriendo')
  const [pct, setPct] = useState(0)
  const [aviso, setAviso] = useState('')
  const enviando = useRef(false)
  const reintento = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let vivo = true
    cuentaApi.lecturaAbrir(token, id).then(
      (r) => {
        if (!vivo) return
        setLecturaId(r.lecturaId)
        setEstado('leyendo')
      },
      (e: unknown) => vivo && (setEstado('error'), setAviso(e instanceof Error ? e.message : S.errCargar)),
    )
    return () => {
      vivo = false
      if (reintento.current) clearTimeout(reintento.current)
    }
  }, [token, id, S.errCargar])

  const revisar = useCallback(() => {
    const el = caja.current
    if (!el) return
    const visto = el.scrollTop + el.clientHeight
    setPct(Math.min(100, Math.round((visto / Math.max(1, el.scrollHeight)) * 100)))
    if (visto < el.scrollHeight - TOLERANCIA || !lecturaId || enviando.current || estado === 'leido') return
    enviando.current = true
    setEstado('confirmando')
    cuentaApi.lecturaTerminar(token, lecturaId, { scrollTop: Math.ceil(el.scrollTop), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }).then(
      () => {
        enviando.current = false
        setEstado('leido')
        setAviso('')
        onLectura(lecturaId)
      },
      (e: unknown) => {
        enviando.current = false
        setEstado('leyendo')
        // Leído demasiado rápido: el servidor dice cuánto falta; se vuelve a intentar solo.
        if (e instanceof ErrorApi && e.datos.motivo === 'muy-rapido') {
          setAviso(S.tomateUnMomento)
          reintento.current = setTimeout(revisar, Math.min(15_000, Number(e.datos.esperaMs) || 1000) + 150)
        } else setAviso(e instanceof Error ? e.message : S.errCargar)
      },
    )
  }, [token, lecturaId, estado, onLectura, S.tomateUnMomento, S.errCargar])

  // Si la caja no necesita scroll (pantalla muy alta) o el texto ya estaba al final, se revisa al abrir.
  useEffect(() => {
    if (estado === 'leyendo') revisar()
  }, [estado, revisar])

  const leido = estado === 'leido'
  const estadoTexto = leido ? S.leido : estado === 'confirmando' ? S.confirmando : pct >= 75 ? S.faltaPoco : S.sigueLeyendo
  return (
    <section className="grid gap-2 rounded-2xl border border-line bg-surface p-3 sm:p-4" data-caja-documento={id} data-leido={leido ? 'si' : 'no'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold text-heading">{doc.titulo}</h3>
        <Link to={RUTA_DOCUMENTO[id]} target="_blank" rel="noopener" className="text-sm font-semibold text-link underline">
          {S.abrirEnPestana}
        </Link>
      </div>
      <div
        ref={caja}
        onScroll={revisar}
        tabIndex={0}
        role="region"
        aria-label={doc.titulo}
        lang="es-MX"
        className="grid h-72 gap-4 overflow-y-auto overscroll-contain rounded-xl border border-line bg-bg p-3 text-ink focus-visible:outline-2 focus-visible:outline-primary sm:h-80"
        data-scroll-documento={id}
      >
        {doc.borrador && <p className="rounded-lg bg-warning-bg px-2 py-1 text-xs font-bold text-heading">{doc.borrador}</p>}
        <CuerpoDocumento documento={doc} />
      </div>
      <div className="grid gap-1">
        <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={S.avance(pct)} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full transition-all ${leido ? 'bg-success' : 'bg-primary'}`} style={{ width: `${leido ? 100 : pct}%` }} />
        </div>
        <p className="text-xs text-muted" aria-live="polite" data-estado-lectura={estado}>
          {S.avance(leido ? 100 : pct)} · {estadoTexto}
        </p>
        {aviso && <p className="text-xs font-semibold text-warning">{aviso}</p>}
      </div>
      <label className={`flex min-h-11 items-center gap-2 text-sm font-semibold ${leido ? 'text-heading' : 'text-muted'}`}>
        <input type="checkbox" className="size-5" disabled={!leido} checked={marcado && leido} onChange={(e) => onMarcar(e.target.checked)} data-casilla-documento={id} />
        {S.heLeido}
      </label>
    </section>
  )
}

function Fila({ etiqueta, valor, fuerte = false }: { etiqueta: string; valor: string; fuerte?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${fuerte ? 'border-t border-line pt-2 text-base font-bold text-heading' : 'text-sm'}`}>
      <dt>{etiqueta}</dt>
      <dd className="whitespace-nowrap tabular-nums">{valor}</dd>
    </div>
  )
}

/** Resultado tras volver de Conekta: licencia, correo o, si falló, las descargas en pantalla. */
function ResultadoPago({ token, r, onReintentar }: { token: string; r: ResultadoContratacion; onReintentar: () => void }) {
  const { t } = useIdioma()
  const S = t.suscripcion
  const [error, setError] = useState('')
  if (r.estado !== 'pagado')
    return (
      <div className="grid gap-3">
        <Notice tone={r.estado === 'pendiente' ? 'aviso' : 'peligro'}>{r.estado === 'pendiente' ? S.pagoPendiente : S.pagoRechazado}</Notice>
        {r.estado === 'pendiente' && <Button onClick={onReintentar}>{S.reintentar}</Button>}
      </div>
    )
  const s = r.suscripcion!
  const bajar = (tipo: 'licencia' | 'terminos') => descargarPdf(token, tipo, r.folio).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Error'))
  return (
    <div className="grid gap-3" data-resultado-pago>
      <Notice tone="exito">{S.pagoListo}</Notice>
      <p className="font-bold text-heading" data-folio-licencia={r.folio}>{S.folio(r.folio!)}</p>
      <p className="text-sm">{S.vigencia(formatDate(s.inicioAt), formatDate(s.finAt))} · {formatMoney(s.total)}</p>
      {r.correo?.enviado ? (
        <Notice tone="info">{S.correoEnviado(r.correo.para)}</Notice>
      ) : (
        <div className="grid gap-2" data-correo-pendiente>
          <Notice tone="aviso">{S.correoPendiente(r.correo?.para ?? '')}</Notice>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secundario" icon="descargar" onClick={() => void bajar('licencia')} data-descargar="licencia">{S.descargarLicencia}</Button>
        <Button variant="secundario" icon="descargar" onClick={() => void bajar('terminos')} data-descargar="terminos">{S.descargarTerminos}</Button>
      </div>
      {error && <Notice tone="peligro">{error}</Notice>}
      <Link to="/admin/suscripcion" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary no-underline hover:bg-primary-hover">
        {S.irASuscripcion}
      </Link>
    </div>
  )
}

/**
 * /contratar (Mensaje 40): la administradora de la escuela contrata en una sola pantalla: plan, resumen
 * con IVA, los 3 documentos con scroll obligatorio y pago con tarjeta (página segura de Conekta, cuenta
 * de EDUGRID). Si los documentos ya están aceptados en la versión vigente, se paga en un clic.
 */
export function Contratar() {
  const { cuenta, actualizarCuenta } = useStore()
  const { t } = useIdioma()
  const S = t.suscripcion
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [panel, setPanel] = useState<PanelSuscripcion | null>(null)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<Periodicidad>('mensual')
  const [estimados, setEstimados] = useState('')
  const [lecturas, setLecturas] = useState<Partial<Record<DocumentoAceptacion, string>>>({})
  const [marcas, setMarcas] = useState<Partial<Record<DocumentoAceptacion, boolean>>>({})
  const [pagando, setPagando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoContratacion | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const token = cuenta?.token ?? ''
  const esAdmin = cuenta?.perfil?.tipo === 'administrador' && !cuenta.rol
  const vuelta = params.get('conekta')

  const confirmar = useCallback(async () => {
    const id = sessionStorage.getItem(CLAVE_CONTRATACION)
    if (!id) return
    setConfirmando(true)
    setError('')
    try {
      const r = await cuentaApi.suscripcionConfirmar(token, id)
      setResultado(r)
      if (r.estado === 'pagado') {
        sessionStorage.removeItem(CLAVE_CONTRATACION)
        actualizarCuenta(await cuentaApi.sesion(token))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : S.errCargar)
    } finally {
      setConfirmando(false)
    }
  }, [token, actualizarCuenta, S.errCargar])

  useEffect(() => {
    if (!token || !esAdmin) return
    if (vuelta === 'ok') {
      void confirmar()
      return
    }
    cuentaApi.suscripcion(token).then(
      (p) => {
        setPanel(p)
        // Renovación: mismo plan y, si todavía no hay alumnos registrados, el mismo número del periodo anterior.
        const ultimo = p.historial[0]
        if (ultimo) {
          setPlan(ultimo.plan)
          if (!p.alumnos) setEstimados(String(ultimo.alumnos))
        }
      },
      (e: unknown) => setError(e instanceof Error ? e.message : S.errCargar),
    )
  }, [token, esAdmin, vuelta, confirmar, S.errCargar])

  const alumnos = panel?.alumnos || Math.max(0, Math.floor(Number(estimados) || 0))
  const cot = useMemo(() => (alumnos > 0 ? cotizar(alumnos, plan, { fundadora: panel?.fundadora }) : null), [alumnos, plan, panel?.fundadora])
  const previa = panel?.aceptacionVigente ?? null
  const cambioVersion = !previa && (panel?.aceptaciones.length ?? 0) > 0
  const todasMarcadas = DOCUMENTOS_ACEPTACION.every((d) => marcas[d] && lecturas[d])
  const listo = !!cot && !!panel?.cobro.disponible && (!!previa || todasMarcadas)
  const actual = panel?.suscripcion
  const inicio = actual && actual.estado !== 'suspendida' ? actual.finAt : new Date().toISOString()
  const fin = cot ? finDePeriodo(new Date(inicio), cot.meses).toISOString() : null

  const pagar = async () => {
    if (!listo || !cot) return
    setPagando(true)
    setError('')
    try {
      const r = await cuentaApi.suscripcionOrden(token, { plan, ...(panel?.alumnos ? {} : { alumnosEstimados: alumnos }), ...(previa ? {} : { lecturas }) })
      sessionStorage.setItem(CLAVE_CONTRATACION, r.contratacionId)
      window.location.assign(r.urlPago)
    } catch (e) {
      setError(e instanceof Error ? e.message : S.errPagar)
      setPagando(false)
    }
  }

  let contenido: ReactNode
  if (!hayServidor()) contenido = <Notice tone="aviso">{S.sinServidor}</Notice>
  else if (!cuenta)
    contenido = (
      <div className="grid gap-3">
        <Notice tone="info">{S.sinSesion}</Notice>
        <Link to="/iniciar-sesion" className="font-semibold text-link underline">{S.iniciarSesion}</Link>
      </div>
    )
  else if (!esAdmin)
    contenido = (
      <div className="grid gap-3">
        <Notice tone="aviso">{S.soloAdmin}</Notice>
        <Button variant="secundario" onClick={() => navigate(-1)}>{S.volver}</Button>
      </div>
    )
  else if (vuelta === 'ok' && (confirmando || resultado))
    contenido = confirmando ? <LoadingState label={S.confirmandoPago} /> : <ResultadoPago token={token} r={resultado!} onReintentar={() => void confirmar()} />
  else if (!panel && !error) contenido = <LoadingState label={S.cargando} />
  else if (!panel) contenido = <Notice tone="peligro">{error}</Notice>
  else
    contenido = (
      <div className="grid gap-6" data-contratar>
        {vuelta === 'fallo' && <Notice tone="peligro">{S.pagoFallo}</Notice>}
        {/* 1. Plan */}
        <section className="grid gap-3" aria-labelledby="paso-plan">
          <h2 id="paso-plan" className="text-lg font-bold text-heading">{S.paso1}</h2>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-labelledby="paso-plan">
            {(['mensual', 'anual'] as const).map((p) => (
              <label key={p} className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border p-3 ${plan === p ? 'border-primary bg-info-bg' : 'border-line bg-surface'}`}>
                <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} className="mt-1 size-4" data-plan={p} />
                <span>
                  <span className="block font-bold text-heading">{p === 'mensual' ? S.mensual : S.anual}</span>
                  <span className="block text-sm text-muted">{p === 'mensual' ? S.mensualDetalle : S.anualDetalle}</span>
                </span>
              </label>
            ))}
          </div>
          {panel.alumnos > 0 ? (
            <p className="text-sm">{S.alumnosRegistrados(panel.alumnos)}</p>
          ) : (
            <Field label={S.alumnosEstimados} hint={S.alumnosAyuda}>
              {(fid) => <Input id={fid} type="number" min={1} inputMode="numeric" value={estimados} onChange={(e) => setEstimados(e.target.value)} className="max-w-40" data-alumnos-estimados />}
            </Field>
          )}
        </section>

        {/* 2. Resumen */}
        <section className="grid gap-2" aria-labelledby="paso-resumen">
          <h2 id="paso-resumen" className="text-lg font-bold text-heading">{S.paso2}</h2>
          {cot ? (
            <dl className="rounded-2xl border border-line bg-surface p-4" data-resumen-total={cot.total}>
              <Fila etiqueta={S.plan} valor={`${plan === 'mensual' ? S.mensual : S.anual} · ${S.tramo[cot.tramo]}`} />
              <Fila etiqueta={S.alumnos} valor={String(cot.alumnos)} />
              <Fila etiqueta={S.precioMensual} valor={formatMoney(cot.mensual)} />
              <Fila etiqueta={S.periodo} valor={`${S.meses(cot.meses)}${fin ? ` · ${formatDate(inicio)} – ${formatDate(fin)}` : ''}`} />
              {cot.descuentoFundador > 0 && <Fila etiqueta={S.descuentoFundador} valor={`−${formatMoney(cot.descuentoFundador)}`} />}
              <Fila etiqueta={S.subtotal} valor={formatMoney(cot.subtotal)} />
              <Fila etiqueta={S.iva} valor={formatMoney(cot.iva)} />
              <Fila etiqueta={S.total} valor={formatMoney(cot.total)} fuerte />
              <p className="mt-2 text-sm font-semibold text-heading">{S.sinCargosOcultos}</p>
              <p className="mt-1 text-xs text-muted">{S.politica}</p>
            </dl>
          ) : (
            <Notice tone="info">{S.faltanAlumnos}</Notice>
          )}
        </section>

        {/* 3. Documentos */}
        <section className="grid gap-3" aria-labelledby="paso-documentos">
          <h2 id="paso-documentos" className="text-lg font-bold text-heading">{S.paso3}</h2>
          {previa ? (
            <Notice tone="exito">
              <span data-aceptacion-vigente>{S.yaAceptados(formatDate(previa.at), previa.version)}</span>
            </Notice>
          ) : (
            <>
              {cambioVersion && <Notice tone="aviso"><span data-cambio-version>{S.versionCambio}</span></Notice>}
              <p className="text-sm text-muted">{S.paso3Ayuda}</p>
              {S.soloEspanol && <p className="text-sm text-muted" lang="en">{S.soloEspanol}</p>}
              {DOCUMENTOS_ACEPTACION.map((d) => (
                <CajaDocumento
                  key={d}
                  id={d}
                  token={token}
                  marcado={!!marcas[d]}
                  onMarcar={(v) => setMarcas((m) => ({ ...m, [d]: v }))}
                  onLectura={(lid) => setLecturas((l) => ({ ...l, [d]: lid }))}
                />
              ))}
            </>
          )}
        </section>

        {/* 4. Pago */}
        <section className="grid gap-3" aria-labelledby="paso-pago">
          <h2 id="paso-pago" className="text-lg font-bold text-heading">{S.paso4}</h2>
          <p className="text-sm text-muted">{S.pagoAyuda}</p>
          {panel.cobro.disponible && panel.cobro.modo !== 'real' && <Notice tone="info">{S.modoPruebas}</Notice>}
          {!panel.cobro.disponible && <Notice tone="aviso">{panel.cobro.motivo ?? S.cobroNoDisponible}</Notice>}
          {!previa && !todasMarcadas && <p className="text-sm font-semibold text-muted">{S.faltanCasillas}</p>}
          <Button onClick={() => void pagar()} disabled={!listo || pagando} icon="tarjeta" data-pagar>
            {pagando ? S.abriendoPago : S.pagar(cot ? formatMoney(cot.total) : '')}
          </Button>
          {error && <Notice tone="peligro">{error}</Notice>}
          {vuelta === 'fallo' && (
            <Button variant="fantasma" onClick={() => setParams({})}>
              {S.reintentar}
            </Button>
          )}
        </section>
      </div>
    )

  return (
    <AuthLayout title={S.titulo} subtitle={cuenta ? S.subtitulo(cuenta.escuela.nombre) : undefined} wide>
      <div className="grid gap-4 rounded-2xl border border-line bg-surface p-4 text-ink shadow-sm sm:p-5">{contenido}</div>
    </AuthLayout>
  )
}
