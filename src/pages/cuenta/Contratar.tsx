import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { LecturaObligatoria } from '../../components/LecturaObligatoria'
import { PrecioPlan } from '../../components/PrecioPlan'
import { Button, Field, Input, LoadingState, Notice } from '../../components/ui'
import { cuentaApi, hayServidor } from '../../data/cuenta'
import { DOCUMENTOS, DOCUMENTOS_ACEPTABLES, hashDocumento, type DocumentoAceptable } from '../../data/legal'
import { formatDate, formatMoney } from '../../lib/format'
import { useIdioma } from '../../lib/idioma'
import { tablaTarifas, type PlanPago } from '../../lib/planes'
import { cotizarProducto, incluyeCampus, incluyeGestion, PRODUCTOS } from '../../lib/productos'
import type { EstadoContratacion, EvidenciaScroll, ResultadoContratacion } from '../../lib/suscripcion'
import { CLAVE_ORDEN, descargarAcuerdos, descargarLicencia } from '../../lib/suscripcionCliente'
import { useStore } from '../../state/context'
import { AuthLayout } from './AuthLayout'

const msg = (e: unknown, def: string) => (e instanceof Error ? e.message : def)

/**
 * /contratar (Mensaje 40): la administradora contrata EDUGRID en una sola pantalla.
 * (a) plan (precio escalonado, Mensaje 43) → (b) resumen con IVA incluido → (c) 3 documentos con lectura obligatoria → (d) pago con tarjeta (Conekta).
 * Funciona también con la prueba terminada o la suscripción suspendida (justo para poder pagar).
 */
export function Contratar() {
  const { cuenta, actualizarCuenta } = useStore()
  const { t } = useIdioma()
  const C = t.contratacion
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [est, setEst] = useState<EstadoContratacion | null>(null)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<PlanPago | null>(null)
  const [estimados, setEstimados] = useState('')
  const [evidencias, setEvidencias] = useState<Partial<Record<DocumentoAceptable, EvidenciaScroll>>>({})
  const [releer, setReleer] = useState(false)
  const [hashes, setHashes] = useState<Partial<Record<DocumentoAceptable, string>>>({})
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoContratacion | null>(null)
  const token = cuenta?.token ?? ''
  const esAdmin = cuenta?.perfil?.tipo === 'administrador' && !cuenta.rol
  const retorno = params.get('pago')

  useEffect(() => {
    if (!token || !esAdmin) return
    let vivo = true
    cuentaApi.contratar(token).then(
      (e) => vivo && setEst(e),
      (e: unknown) => vivo && setError(msg(e, C.error)),
    )
    return () => {
      vivo = false
    }
  }, [token, esAdmin, C.error])

  // El hash del texto que se muestra aquí: el servidor lo compara con el suyo al guardar la aceptación.
  useEffect(() => {
    void Promise.all(DOCUMENTOS_ACEPTABLES.map(async (id) => [id, await hashDocumento(id)] as const)).then((l) => setHashes(Object.fromEntries(l)))
  }, [])

  const confirmar = async () => {
    const orden = sessionStorage.getItem(CLAVE_ORDEN)
    if (!orden || !token) return
    setConfirmando(true)
    setError('')
    try {
      const r = await cuentaApi.contratarConfirmar(token, orden)
      setResultado(r)
      if (r.estado !== 'pendiente') sessionStorage.removeItem(CLAVE_ORDEN)
    } catch (e) {
      setError(msg(e, C.error))
    } finally {
      setConfirmando(false)
    }
  }

  // Al volver de la página de pago de Conekta.
  useEffect(() => {
    if (retorno === 'ok' && token && esAdmin) void confirmar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retorno, token, esAdmin])

  const alumnos = est ? (est.alumnosRegistrados > 0 ? est.alumnosRegistrados : Math.floor(Number(estimados))) : 0
  const alumnosValidos = Number.isFinite(alumnos) && alumnos >= 1 && alumnos <= 100_000
  const tarifas = tablaTarifas(est?.versionTarifas)
  const cot = useMemo(() => (est && plan && alumnosValidos ? cotizarProducto(alumnos, plan, est.producto, est.fundadora, tarifas) : null), [est, plan, alumnos, alumnosValidos, tarifas])
  const necesitaLeer = !!est && (!est.aceptacionVigente || releer)
  const docsPendientes = necesitaLeer ? DOCUMENTOS_ACEPTABLES.filter((d) => !evidencias[d]).length : 0
  const textoDesfasado = !!est && Object.keys(hashes).length === 3 && est.documentos.some((d) => hashes[d.id] !== d.hash)
  const faltan = [!plan, !alumnosValidos, docsPendientes > 0].filter(Boolean).length
  const puedePagar = !!est && !!cot && faltan === 0 && est.cobro.disponible && !textoDesfasado && !enviando

  const pagar = async () => {
    if (!est || !cot || !plan) return
    setEnviando(true)
    setError('')
    try {
      const r = await cuentaApi.contratarOrden(token, {
        plan,
        ...(est.alumnosRegistrados === 0 ? { alumnosEstimados: alumnos } : {}),
        lectura: est.lectura,
        ...(necesitaLeer
          ? {
              // Solo los documentos leídos hasta el final; si faltara alguno, el servidor rechaza la orden (pide los 3).
              aceptaciones: DOCUMENTOS_ACEPTABLES.flatMap((id) => {
                const scroll = evidencias[id]
                return scroll ? [{ documento: id, version: est.version, hash: hashes[id] ?? '', scroll }] : []
              }),
            }
          : {}),
      })
      sessionStorage.setItem(CLAVE_ORDEN, r.ordenId)
      location.assign(r.urlPago)
    } catch (e) {
      setError(msg(e, C.error))
      setEnviando(false)
    }
  }

  const irASuscripcion = async () => {
    if (token) actualizarCuenta(await cuentaApi.sesion(token))
    navigate('/admin/suscripcion')
  }

  const subtitulo = cuenta ? C.subtitulo(cuenta.escuela.nombre) : undefined
  if (!hayServidor()) return <AuthLayout title={C.titulo}><Notice tone="info">{C.sinServidor}</Notice></AuthLayout>
  // Mensaje 48 (T3): sin sesión, /contratar ofrece los tres escenarios. Todos usan el mismo registro de escuela.
  if (!cuenta)
    return (
      <AuthLayout title={C.titulo} wide>
        <div className="grid gap-4" data-oferta-productos>
          <div className="grid gap-1">
            <h2 className="text-lg font-bold text-heading">{C.productoTitulo}</h2>
            <p className="text-sm text-muted">{C.productoAyuda}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {PRODUCTOS.map((p) => (
              <div key={p} className="grid content-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm" data-oferta={p}>
                <div className="grid gap-1">
                  <h3 className="font-bold text-heading">{C.productos[p].nombre}</h3>
                  <p className="text-sm text-muted">{C.productos[p].detalle}</p>
                </div>
                <Link to={`/registro-escuela?producto=${p}`} className="font-semibold text-link underline" data-empezar={p}>
                  {C.empezarCon(C.productos[p].nombre.toLowerCase())}
                </Link>
              </div>
            ))}
          </div>
          <Notice tone="info">{C.sinSesion}</Notice>
          <Link to="/iniciar-sesion" className="w-fit font-semibold text-link underline">{C.iniciarSesion}</Link>
        </div>
      </AuthLayout>
    )
  if (!esAdmin)
    return (
      <AuthLayout title={C.titulo} subtitle={subtitulo}>
        <div className="grid gap-3" data-contratar-solo-admin>
          <Notice tone="aviso">{C.soloAdmin}</Notice>
          <Link to="/" className="font-semibold text-link underline">{C.volverPanel}</Link>
        </div>
      </AuthLayout>
    )

  // ── Regreso de Conekta ──
  if (retorno === 'ok' && (confirmando || resultado))
    return (
      <AuthLayout title={C.titulo} subtitle={subtitulo} wide>
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" data-resultado-pago={resultado?.estado ?? 'confirmando'}>
          {confirmando && <LoadingState label={C.confirmando} />}
          {resultado?.estado === 'pendiente' && (
            <>
              <Notice tone="aviso">{C.pagoPendiente}</Notice>
              <Button variant="secundario" onClick={() => void confirmar()}>{C.revisarDeNuevo}</Button>
            </>
          )}
          {resultado?.estado === 'rechazado' && (
            <>
              <Notice tone="peligro">{C.pagoFallo}</Notice>
              <Button variant="secundario" onClick={() => setParams({})}>{C.revisarDeNuevo}</Button>
            </>
          )}
          {resultado?.estado === 'pagado' && resultado.pago && (
            <>
              <h2 className="text-xl font-bold text-heading">{C.listoTitulo}</h2>
              <p className="text-lg font-semibold text-heading" data-folio-licencia={resultado.pago.licenciaFolio}>{C.listoFolio(resultado.pago.licenciaFolio)}</p>
              <p>{C.vigencia(formatDate(resultado.pago.inicioAt), formatDate(resultado.pago.finAt))}</p>
              {resultado.pago.modo === 'pruebas' && <Notice tone="info">{C.modoPrueba}</Notice>}
              {resultado.correo?.enviado ? (
                <Notice tone="exito">{C.correoEnviado(resultado.pago.correo)}</Notice>
              ) : (
                <div data-correo-fallo>
                  <Notice tone="aviso">{C.correoFallo}</Notice>
                </div>
              )}
              <div className="flex flex-wrap gap-2" data-descargas>
                <Button variant={resultado.correo?.enviado ? 'secundario' : 'primario'} icon="descargar" onClick={() => resultado.pago && void descargarLicencia(resultado.pago, cuenta.escuela)} data-descargar-licencia>
                  {C.descargarLicencia}
                </Button>
                <Button variant="secundario" icon="descargar" onClick={() => resultado.pago && void descargarAcuerdos(resultado.aceptaciones ?? [], cuenta.escuela, resultado.pago.versionTerminos)} data-descargar-terminos>
                  {C.descargarTerminos}
                </Button>
              </div>
              <Button onClick={() => void irASuscripcion()} data-ir-suscripcion>{C.irSuscripcion}</Button>
            </>
          )}
          {error && <Notice tone="peligro">{error}</Notice>}
        </div>
      </AuthLayout>
    )

  if (!est)
    return (
      <AuthLayout title={C.titulo} subtitle={subtitulo} wide>
        {error ? <Notice tone="peligro">{error}</Notice> : <LoadingState label={C.cargando} />}
      </AuthLayout>
    )

  const precioDe = (p: PlanPago) => cotizarProducto(alumnosValidos ? alumnos : Math.max(1, est.alumnosRegistrados), p, est.producto, est.fundadora, tarifas)
  const alumnosPrecio = alumnosValidos ? alumnos : Math.max(1, est.alumnosRegistrados)
  const PASOS = 4
  const caja = 'grid gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5'
  return (
    <AuthLayout title={C.titulo} subtitle={subtitulo} wide>
      <div className="grid gap-4" data-contratar>
        {retorno === 'fallo' && <Notice tone="peligro">{C.pagoFallo}</Notice>}

        {/* (a) Plan */}
        <section className={caja} aria-labelledby="paso-plan" data-paso="plan">
          <p className="text-xs font-bold tracking-wide text-muted uppercase">{C.paso(1, PASOS)}</p>
          <h2 id="paso-plan" className="text-lg font-bold text-heading">{C.planTitulo}</h2>
          <p className="text-sm font-semibold text-heading" data-producto-contratar={est.producto}>{C.productoContratado(C.productos[est.producto].nombre)}</p>
          <p className="text-xs text-muted">{C.cambiarProducto}</p>
          {est.alumnosRegistrados > 0 ? (
            <p className="text-sm" data-alumnos-registrados={est.alumnosRegistrados}>{C.alumnosRegistrados(est.alumnosRegistrados)}</p>
          ) : (
            <Field label={C.alumnosEstimados} hint={C.alumnosEstimadosAyuda}>
              {(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={100000} value={estimados} onChange={(e) => setEstimados(e.target.value)} className="max-w-48" data-alumnos-estimados />}
            </Field>
          )}
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">{C.planTitulo}</legend>
            {(['mensual', 'anual'] as const).map((p) => {
              const c = precioDe(p)
              return (
                <label key={p} className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border p-3 ${plan === p ? 'border-primary bg-info-bg' : 'border-line'}`}>
                  <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} className="mt-1 size-4" data-plan={p} />
                  <span className="grid">
                    <span className="font-bold text-heading">{p === 'mensual' ? C.mensual : C.anual}</span>
                    <span className="text-sm text-muted">{p === 'mensual' ? C.mensualDetalle(c.bruto) : C.anualDetalle(c.bruto)}</span>
                  </span>
                </label>
              )
            })}
          </fieldset>
          {(est.alumnosRegistrados > 0 || alumnosValidos) && incluyeGestion(est.producto) && <PrecioPlan alumnos={alumnosPrecio} plan={plan} fundadora={est.fundadora} tarifas={tarifas} conEscala />}
          {(est.alumnosRegistrados > 0 || alumnosValidos) && incluyeCampus(est.producto) && (
            <div className="grid gap-1 rounded-xl border border-line p-3" data-precio-campus={precioDe('mensual').campusMensual}>
              <p className="text-sm font-semibold text-heading">{C.campusMensualDetalle(alumnosPrecio, precioDe('mensual').campusMensual)}</p>
              <p className="text-xs text-muted">{C.campusAnual}</p>
            </div>
          )}
          {est.fundadora && incluyeGestion(est.producto) && <Notice tone="exito">{C.fundador}</Notice>}
        </section>

        {/* (b) Resumen con IVA */}
        <section className={caja} aria-labelledby="paso-resumen" data-paso="resumen">
          <p className="text-xs font-bold tracking-wide text-muted uppercase">{C.paso(2, PASOS)}</p>
          <h2 id="paso-resumen" className="text-lg font-bold text-heading">{C.resumenTitulo}</h2>
          {cot ? (
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm" data-resumen>
              {cot.producto === 'ambos' && (
                <>
                  <dt>{C.lineaGestion}</dt>
                  <dd className="text-right" data-resumen-gestion={cot.gestion}>{formatMoney(cot.gestion)}</dd>
                  <dt>{C.lineaCampus}</dt>
                  <dd className="text-right" data-resumen-campus={cot.campus}>{formatMoney(cot.campus)}</dd>
                </>
              )}
              <dt>{C.precioLista}</dt>
              <dd className="text-right">{formatMoney(cot.mensual)}</dd>
              <dt>{C.porAlumno}</dt>
              <dd className="text-right" data-resumen-por-alumno={cot.porAlumno}>{formatMoney(cot.porAlumno)}</dd>
              <dt className="col-span-2 text-muted">{C.meses(cot.plan)}</dt>
              {cot.plan === 'anual' && (
                <>
                  <dt>{C.precioPeriodo}</dt>
                  <dd className="text-right">{formatMoney(cot.bruto)}</dd>
                </>
              )}
              {cot.descuento > 0 && (
                <>
                  <dt>{C.descuento}</dt>
                  <dd className="text-right">−{formatMoney(cot.descuento)}</dd>
                </>
              )}
              <dt className="border-t border-line pt-1 font-bold text-heading">{C.total}</dt>
              <dd className="border-t border-line pt-1 text-right font-bold text-heading" data-total={cot.total}>{formatMoney(cot.total)}</dd>
              <dt className="col-span-2 pt-2 text-xs font-semibold text-muted">{C.desglose}</dt>
              <dt className="text-muted">{C.subtotal}</dt>
              <dd className="text-right text-muted" data-subtotal={cot.subtotal}>{formatMoney(cot.subtotal)}</dd>
              <dt className="text-muted">{C.iva}</dt>
              <dd className="text-right text-muted" data-iva={cot.iva}>{formatMoney(cot.iva)}</dd>
            </dl>
          ) : (
            <p className="text-sm text-muted">{C.elegirPlanPrimero}</p>
          )}
          <p className="text-sm font-semibold">{C.sinCargos}</p>
          <p className="text-sm text-muted" data-politica>{C.politica}</p>
        </section>

        {/* (c) Documentos con lectura obligatoria */}
        <section className={caja} aria-labelledby="paso-docs" data-paso="documentos">
          <p className="text-xs font-bold tracking-wide text-muted uppercase">{C.paso(3, PASOS)}</p>
          <h2 id="paso-docs" className="text-lg font-bold text-heading">{C.docsTitulo}</h2>
          {necesitaLeer ? (
            <>
              {est.versionAnterior && !est.aceptacionVigente && <Notice tone="aviso">{C.versionCambio(est.versionAnterior, est.version)}</Notice>}
              <p className="text-sm text-muted">{C.docsAyuda}</p>
              <div data-borrador-legal>
                <Notice tone="aviso">{t.legal.borrador}</Notice>
              </div>
              {DOCUMENTOS_ACEPTABLES.map((id) => (
                <LecturaObligatoria
                  key={id}
                  doc={DOCUMENTOS[id]}
                  version={est.version}
                  aceptado={!!evidencias[id]}
                  onCambio={(e) => setEvidencias((prev) => ({ ...prev, [id]: e ?? undefined }))}
                />
              ))}
            </>
          ) : (
            <div className="grid gap-2" data-aceptacion-vigente>
              {est.aceptacionVigente && <Notice tone="exito">{C.yaAceptados(formatDate(est.aceptacionVigente.aceptadaAt), est.aceptacionVigente.version, est.aceptacionVigente.nombre)}</Notice>}
              <Button variant="fantasma" className="w-fit" onClick={() => setReleer(true)}>{C.releer}</Button>
            </div>
          )}
        </section>

        {/* (d) Pago con tarjeta */}
        <section className={caja} aria-labelledby="paso-pago" data-paso="pago">
          <p className="text-xs font-bold tracking-wide text-muted uppercase">{C.paso(4, PASOS)}</p>
          <h2 id="paso-pago" className="text-lg font-bold text-heading">{C.pagoTitulo}</h2>
          <p className="text-sm text-muted">{C.pagoAyuda}</p>
          {est.cobro.disponible && est.cobro.modo === 'pruebas' && <Notice tone="info">{C.modoPrueba}</Notice>}
          {!est.cobro.disponible && <Notice tone="aviso">{est.cobro.motivo}</Notice>}
          {textoDesfasado && <Notice tone="peligro">{C.error}</Notice>}
          {faltan > 0 && (
            <ul className="grid gap-1 text-sm text-muted" data-faltantes>
              <li className="font-semibold">{C.faltan(faltan)}</li>
              {!plan && <li>· {C.faltaPlan}</li>}
              {!alumnosValidos && <li>· {C.faltaAlumnos}</li>}
              {docsPendientes > 0 && <li>· {C.faltaDocs(docsPendientes)}</li>}
            </ul>
          )}
          <Button icon="tarjeta" disabled={!puedePagar} onClick={() => void pagar()} data-pagar>
            {enviando ? C.abriendoPago : cot ? C.pagar(cot.total) : C.pagarSinTotal}
          </Button>
          {error && <Notice tone="peligro">{error}</Notice>}
        </section>
        <Link to="/" className="w-fit font-semibold text-link underline">{C.volverPanel}</Link>
      </div>
    </AuthLayout>
  )
}
