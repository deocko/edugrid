import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import { Button, Field, Input, Notice, Select, Textarea } from '../../components/ui'
import { cuentaApi, ErrorApi, hayServidor } from '../../data/cuenta'
import { alumnosDelCotizador, cotizacionPublica, ESCENARIOS } from '../../lib/cotizador'
import { formatMoney } from '../../lib/format'
import { useIdioma } from '../../lib/idioma'
import { BOTON_PUBLICO } from '../../lib/modulosPublicos'
import type { Producto } from '../../lib/productos'
import { tokenRecaptcha, useRecaptcha } from '../../lib/recaptcha'
import { LIMITES, NIVELES_SOLICITUD, validarSolicitud, type CampoSolicitud } from '../../lib/solicitudPrueba'
import { useDescripcionPagina, useTituloPagina } from '../../lib/titulo'
import { descripcionPublica } from '../../lib/paginasPublicas'
import { EncabezadoPublico, PiePublico } from './MarcoPublico'

/** Cifra de una tarjeta: nunca se parte a la mitad en el celular (regla de Diego). */
const CIFRA = 'text-2xl font-extrabold whitespace-nowrap text-heading tabular-nums'

/**
 * /cotizador (Mensaje 61): cotizador público y solicitud de prueba gratuita de 30 días. Las cifras salen de
 * cotizarProducto (la misma función con la que cobra el servidor), con la tabla de tarifas vigente.
 */
export function Cotizador() {
  const { idioma, t } = useIdioma()
  const C = t.cotizador
  useTituloPagina(C.titulo)
  useDescripcionPagina(descripcionPublica('/cotizador'))
  const [texto, setTexto] = useState('100')
  const [escenario, setEscenario] = useState<Producto>('base')
  const [abierto, setAbierto] = useState(false)
  const alumnos = alumnosDelCotizador(texto)
  const q = alumnos === null ? null : cotizacionPublica(alumnos, escenario)
  const errorAlumnos = useId()
  const anualDetalle = escenario === 'base' ? C.anualGestion : escenario === 'campus' ? C.anualCampus : C.anualAmbos

  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso flex min-h-dvh flex-col bg-bg" data-cotizador-pagina>
      <EncabezadoPublico />
      <main id="contenido" className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
          <h1 className="text-3xl leading-tight font-extrabold text-balance text-heading sm:text-4xl">{C.titulo}</h1>
          <p className="mt-2 max-w-2xl text-ink">{C.subtitulo}</p>

          <section className="mt-6 grid gap-6 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6" aria-label={C.titulo} data-cotizador>
            <div className="max-w-xs">
              <Field label={C.alumnos} hint={C.alumnosAyuda}>
                {(id) => (
                  <Input
                    id={id}
                    inputMode="numeric"
                    autoComplete="off"
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    aria-invalid={alumnos === null}
                    aria-describedby={alumnos === null ? errorAlumnos : undefined}
                    data-cotizador-alumnos
                  />
                )}
              </Field>
              {alumnos === null && (
                <p id={errorAlumnos} className="mt-1 text-sm font-semibold text-danger" role="alert">
                  {C.alumnosError}
                </p>
              )}
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-heading">{C.escenario}</legend>
              <div className="grid gap-3 md:grid-cols-3">
                {ESCENARIOS.map((e) => (
                  <label
                    key={e}
                    className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${escenario === e ? 'border-primary bg-info-bg' : 'border-line bg-surface'}`}
                    data-cotizador-escenario={e}
                  >
                    <input type="radio" name="escenario" value={e} checked={escenario === e} onChange={() => setEscenario(e)} className="mt-1 size-4 shrink-0" />
                    <span className="min-w-0">
                      <span className="block font-bold text-heading">{C.escenarios[e].nombre}</span>
                      <span className="mt-0.5 block text-sm text-ink">{C.escenarios[e].detalle}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {q && (
              <div className="grid gap-4" aria-live="polite" data-cotizacion data-alumnos={q.alumnos} data-escenario={q.escenario} data-mensual={q.lista.mensual} data-anual={q.lista.anual} data-por-alumno={q.lista.porAlumno}>
                <p className="sr-only">{C.resumenLector(q.alumnos, C.escenarios[q.escenario].nombre, q.lista.mensual)}</p>
                {/* Tres tarjetas con la cifra abajo: los números quedan a la misma altura aunque una etiqueta ocupe dos líneas. */}
                <dl className="grid gap-3 sm:grid-cols-3">
                  <Cifra etiqueta={C.mensual} valor={q.lista.mensual} nota={C.ivaIncluido} dato="mensual" />
                  <Cifra etiqueta={C.anual} valor={q.lista.anual} nota={`${anualDetalle} · ${C.ivaIncluido}`} dato="anual" />
                  <Cifra etiqueta={C.porAlumno} valor={q.lista.porAlumno} nota={C.promedio} dato="por-alumno" />
                </dl>

                <div className="rounded-xl border-2 border-dashed border-[#0a7480] p-4 dark:border-[#4fd0e0]" data-fundador>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-[#101d32] px-2.5 py-0.5 text-xs font-bold tracking-wide text-white uppercase dark:bg-[#35c5d9] dark:text-[#101d32]" data-fundador-etiqueta>
                      {C.fundadorEtiqueta}
                    </span>
                    <span className="font-bold text-heading">{C.fundadorTitulo}</span>
                  </p>
                  <p className="mt-2 text-sm text-ink">{C.fundadorTexto}</p>
                  {q.fundador ? (
                    <>
                      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="min-w-0">
                          <dt className="text-sm text-ink">{C.fundadorMensual}</dt>
                          <dd className="text-xl font-extrabold whitespace-nowrap text-heading tabular-nums" data-fundador-mensual={q.fundador.mensual}>{formatMoney(q.fundador.mensual)}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-sm text-ink">{C.fundadorAnual}</dt>
                          <dd className="text-xl font-extrabold whitespace-nowrap text-heading tabular-nums" data-fundador-anual={q.fundador.anual}>{formatMoney(q.fundador.anual)}</dd>
                        </div>
                      </dl>
                      <p className="mt-2 text-xs text-ink">
                        {C.ivaIncluido}
                        {escenario === 'ambos' && ` · ${C.fundadorCampus}`}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm font-semibold text-heading" data-fundador-no-aplica>{C.fundadorNoAplica}</p>
                  )}
                </div>

                <details className="rounded-xl bg-surface-2 p-4 text-sm text-ink">
                  <summary className="min-h-11 cursor-pointer font-semibold text-heading">{C.escalera}</summary>
                  <p className="mt-2 leading-relaxed">{C.escaleraTexto}</p>
                </details>
                <p className="text-sm text-ink">{C.aviso}</p>
              </div>
            )}

            <div>
              <button
                type="button"
                className={`${BOTON_PUBLICO} bg-[#35c5d9] py-2 text-[#101d32] hover:bg-[#5fd3e3]`}
                aria-expanded={abierto}
                aria-controls="solicitud-prueba"
                onClick={() => setAbierto(true)}
                data-solicitar-prueba
              >
                {C.solicitar}
                <Icon name="flecha" size={20} />
              </button>
            </div>
          </section>

          {abierto && <Solicitud alumnos={alumnos} escenario={escenario} onCerrar={() => setAbierto(false)} />}

          <p className="mt-8 text-center">
            <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-link underline">{C.volverInicio}</Link>
          </p>
        </div>
      </main>
      <PiePublico />
    </div>
  )
}

function Cifra({ etiqueta, valor, nota, dato }: { etiqueta: string; valor: number; nota: string; dato: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-line bg-surface-2 p-3" data-cifra={dato}>
      <dt className="text-sm font-semibold text-ink">{etiqueta}</dt>
      <dd className="mt-auto pt-1">
        <span className={`block ${CIFRA}`} data-valor={valor}>{formatMoney(valor)}</span>
        <span className="block text-xs text-ink">{nota}</span>
      </dd>
    </div>
  )
}

type Valores = { escuela: string; nivel: string; alumnos: string; nombre: string; correo: string; telefono: string; mensaje: string }

function Solicitud({ alumnos, escenario, onCerrar }: { alumnos: number | null; escenario: Producto; onCerrar: () => void }) {
  const { t } = useIdioma()
  const C = t.cotizador
  useRecaptcha()
  const titulo = useRef<HTMLHeadingElement>(null)
  const [v, setV] = useState<Valores>({ escuela: '', nivel: '', alumnos: alumnos ? String(alumnos) : '', nombre: '', correo: '', telefono: '', mensaje: '' })
  const [consentimiento, setConsentimiento] = useState(false)
  const [sitio, setSitio] = useState('')
  const [campo, setCampo] = useState<CampoSolicitud | null>(null)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)
  useEffect(() => {
    titulo.current?.scrollIntoView({ block: 'start' })
    titulo.current?.focus()
  }, [listo])

  const cambiar = (k: keyof Valores) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }))
  const invalido = (k: CampoSolicitud) => (campo === k ? { 'aria-invalid': true, 'aria-describedby': 'solicitud-error' } : {})

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError('')
    const r = validarSolicitud({ ...v, escenario, consentimiento })
    if (!r.ok) {
      setCampo(r.campo)
      setError(C.errores[r.campo])
      document.getElementById(`solicitud-${r.campo}`)?.focus()
      return
    }
    setCampo(null)
    if (!hayServidor()) return setError(C.sinServidor)
    setEnviando(true)
    try {
      let recaptcha: string | null
      try {
        recaptcha = await tokenRecaptcha('solicitud')
      } catch {
        return setError(t.recaptcha.errNoDisponible)
      }
      await cuentaApi.solicitarPrueba({ ...r.datos, sitio, recaptcha })
      setListo(true)
    } catch (err) {
      if (err instanceof ErrorApi && err.datos.repetida) setError(C.repetida)
      else if (err instanceof ErrorApi && typeof err.datos.campo === 'string' && err.datos.campo in C.errores) {
        const c = err.datos.campo as CampoSolicitud
        setCampo(c)
        setError(C.errores[c])
      } else setError(err instanceof Error ? err.message : String(err))
    } finally {
      setEnviando(false)
    }
  }

  if (listo)
    return (
      <section id="solicitud-prueba" className="mt-6 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6" data-solicitud-lista>
        <h2 ref={titulo} tabIndex={-1} className="flex items-center gap-2 text-2xl font-extrabold text-heading">
          <Icon name="check" size={26} className="text-success" />
          {C.listoTitulo}
        </h2>
        <p className="mt-2 text-ink">{C.listoTexto}</p>
        <Button variant="secundario" className="mt-4" onClick={onCerrar}>{C.otraSolicitud}</Button>
      </section>
    )

  return (
    <section id="solicitud-prueba" className="mt-6 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-6" aria-labelledby="solicitud-titulo" data-solicitud>
      <h2 id="solicitud-titulo" ref={titulo} tabIndex={-1} className="text-2xl font-extrabold text-heading">{C.solicitudTitulo}</h2>
      <p className="mt-1 text-ink">{C.solicitudTexto}</p>
      <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => void enviar(e)} noValidate>
        <div className="sm:col-span-2">
          <Field label={C.campos.escuela} id="solicitud-escuela">
            {(id) => <Input id={id} value={v.escuela} onChange={cambiar('escuela')} maxLength={LIMITES.escuela} autoComplete="organization" required {...invalido('escuela')} />}
          </Field>
        </div>
        <Field label={C.campos.nivel} id="solicitud-nivel">
          {(id) => (
            <Select id={id} value={v.nivel} onChange={cambiar('nivel')} required {...invalido('nivel')}>
              <option value="">{C.elegirNivel}</option>
              {NIVELES_SOLICITUD.map((n) => (
                <option key={n} value={n}>{C.niveles[n]}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={C.campos.alumnos} id="solicitud-alumnos">
          {(id) => <Input id={id} inputMode="numeric" value={v.alumnos} onChange={cambiar('alumnos')} required {...invalido('alumnos')} />}
        </Field>
        <Field label={C.campos.nombre} id="solicitud-nombre">
          {(id) => <Input id={id} value={v.nombre} onChange={cambiar('nombre')} maxLength={LIMITES.nombre} autoComplete="name" required {...invalido('nombre')} />}
        </Field>
        <Field label={C.campos.correo} id="solicitud-correo">
          {(id) => <Input id={id} type="email" value={v.correo} onChange={cambiar('correo')} maxLength={LIMITES.correo} autoComplete="email" required {...invalido('correo')} />}
        </Field>
        <Field label={C.campos.telefono} hint={C.telefonoAyuda} id="solicitud-telefono">
          {(id) => <Input id={id} type="tel" inputMode="tel" value={v.telefono} onChange={cambiar('telefono')} autoComplete="tel" required {...invalido('telefono')} />}
        </Field>
        <div className="sm:col-span-2">
          <Field label={C.campos.mensaje} hint={C.mensajeAyuda} id="solicitud-mensaje">
            {(id) => <Textarea id={id} rows={3} value={v.mensaje} onChange={cambiar('mensaje')} maxLength={LIMITES.mensaje} {...invalido('mensaje')} />}
          </Field>
        </div>
        {/* Campo trampa para robots: oculto a personas y a lectores de pantalla. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Sitio web
            <input tabIndex={-1} autoComplete="off" value={sitio} onChange={(e) => setSitio(e.target.value)} name="sitio" />
          </label>
        </div>
        <div className="grid gap-2 sm:col-span-2" data-solicitud-privacidad>
          <p className="text-sm text-ink">
            {C.privacidadAntes}{' '}
            <Link to="/aviso-privacidad" target="_blank" rel="noopener" className="font-semibold text-link underline">{C.privacidadEnlace}</Link>.
          </p>
          <label className="flex min-h-11 items-start gap-2 text-sm text-ink">
            <input id="solicitud-consentimiento" type="checkbox" className="mt-1 size-4 shrink-0" checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} {...invalido('consentimiento')} data-solicitud-consentimiento />
            <span>{C.consentimiento}</span>
          </label>
        </div>
        {error && (
          <div id="solicitud-error" role="alert" className="sm:col-span-2">
            <Notice tone="peligro">{error}</Notice>
          </div>
        )}
        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row">
          <Button type="submit" disabled={enviando} data-solicitud-enviar>{enviando ? C.enviando : C.enviar}</Button>
          <Button variant="secundario" onClick={onCerrar}>{C.cancelar}</Button>
        </div>
      </form>
    </section>
  )
}
