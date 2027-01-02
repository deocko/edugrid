import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AceptarTerminos } from '../../components/AceptarTerminos'
import { BotonCopiar } from '../../components/BotonCopiar'
import { CampoSubdominio } from '../../components/CampoSubdominio'
import { PrecioPlan } from '../../components/PrecioPlan'
import { BotonPlantilla, VistaPrevia, type Reporte } from '../../components/ImportarExcel'
import { Button, Field, FilePickButton, Input, Notice } from '../../components/ui'
import { ApiRepository, apiUrl } from '../../data/apiAdapter'
import { cuentaApi, ErrorApi, hayServidor } from '../../data/cuenta'
import { CONTRASENA_MINIMA, type SesionPublica } from '../../data/cuentaTipos'
import { EDAD, datosEscuelaNueva } from '../../data/escuelaNueva'
import { direccionDe, errorSubdominio, limpiarSubdominio, MENSAJE_OCUPADO, proponerSubdominio } from '../../data/subdominio'
import type { Level } from '../../data/types'
import { formatMoney, plural } from '../../lib/format'
import { useIdioma, type Textos } from '../../lib/idioma'
import { leerExcel, planear, revisar, type FilaRevisada, type Lectura, type TipoImportacion } from '../../lib/importar'
import { enviarInvitaciones } from '../../lib/invitar'
import { EMAIL_RE } from '../../lib/profile'
import { tokenRecaptcha, useRecaptcha } from '../../lib/recaptcha'
import type { PlanPago } from '../../lib/planes'
import { cotizarProducto, esProducto, incluyeCampus, incluyeGestion, PRODUCTOS, RUTA_CAMPUS, type Producto } from '../../lib/productos'
import { detalleGiro, partesNombre } from '../../lib/catalogoGiros'
import { conGrados, type Giro } from '../../lib/giro'
import { tr } from '../../lib/traductor'
import { GiroGuiado } from '../../components/GiroGuiado'
import { LEVELS } from '../../lib/scope'
import { useStore } from '../../state/context'
import { AuthLayout, PasswordInput } from './AuthLayout'

const TIPOS: TipoImportacion[] = ['alumnos', 'docentes', 'familias']

/** Avance visible del wizard: 4 pasos. */
function Avance({ paso, R }: { paso: number; R: Textos['registro'] }) {
  return (
    <ol className="mb-5 grid grid-cols-4 gap-2" aria-label={R.avance}>
      {R.pasos.map((p, i) => (
        <li key={p} className="min-w-0" aria-current={i === paso ? 'step' : undefined}>
          <span className={`block h-1.5 rounded-full ${i <= paso ? 'bg-trazo' : 'bg-line'}`} />
          <span className={`mt-1 block truncate text-xs ${i === paso ? 'font-bold text-heading' : 'text-muted'}`}>
            {i + 1}
            {/* En el celular solo el paso actual lleva nombre, para que no se corte. */}
            <span className={i === paso ? '' : 'sr-only sm:not-sr-only'}>. {p}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Alta de escuela (ruta pública /registro-escuela): 1 Escuela, 2 Administrador,
 * 3 Cargar datos desde Excel (opcional) y 4 Resumen y crear. Al crear, la escuela
 * queda con 30 días de prueba y el administrador entra directo a su tablero.
 */
const NombreGiro = ({ giro }: { giro: Giro }) => partesNombre(giro).map((p, i) => <span key={p}>{i > 0 && ' · '}{p === giro.nombre ? <span translate="no">{p}</span> : <span>{p}</span>}</span>)
/** Lo opcional que se eligió, para el resumen. */
const extrasDe = (g: Giro): [string, string[]][] => {
  const d = detalleGiro(g)
  return ([['Giros complementarios', d.complementarios], ['Especialidades', d.especialidades], ['Servicios', d.servicios], ['Modalidades', d.modalidades]] as [string, string[]][]).filter(([, l]) => l.length > 0)
}

export function RegistroEscuela() {
  const { entrarConCuenta } = useStore()
  const navigate = useNavigate()
  const { t } = useIdioma()
  const R = t.registro
  useRecaptcha()
  const [paso, setPaso] = useState(0)
  // Mensaje 48: qué contrata (llega de /contratar como ?producto=campus|ambos|base). Mismo registro para los tres.
  const [params] = useSearchParams()
  const [producto, setProducto] = useState<Producto>(() => {
    const p = params.get('producto')
    return esProducto(p) ? p : 'base'
  })
  const [escuela, setEscuela] = useState({ nombre: '', niveles: [] as Level[], correoContacto: '', giro: { tipo: 'escolar' } as Giro })
  // Mensaje 125: fuera de lo escolar, los niveles se eligen por edad.
  const escolar = conGrados(escuela.giro)
  // Mensaje 126: el giro se elige en cinco pasos, que se abren aquí mismo; sin abrirlos queda Educación escolar.
  const [eligiendoGiro, setEligiendoGiro] = useState(false)
  const [admin, setAdmin] = useState({ nombre: '', correo: '', contrasena: '', confirmacion: '' })
  const [ver, setVer] = useState(false)
  const [tipo, setTipo] = useState<TipoImportacion>('alumnos')
  const [lectura, setLectura] = useState<Lectura | null>(null)
  const [consentimiento, setConsentimiento] = useState(false)
  const [aceptaTerminos, setAceptaTerminos] = useState(false)
  // Vista previa del plan (Mensaje 43): solo informativa; en la prueba no se cobra nada.
  const [estimados, setEstimados] = useState('')
  const [frecuencia, setFrecuencia] = useState<PlanPago>('mensual')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  // Subdominio: se propone a partir del nombre hasta que la persona lo edita.
  const [subEditado, setSubEditado] = useState<string | null>(null)
  const propuesta = escuela.nombre.trim() ? proponerSubdominio(escuela.nombre) : ''
  // Si la propuesta ya está ocupada, se propone directo la siguiente libre (san-angel → san-angel-2).
  const [libreDe, setLibreDe] = useState<{ base: string; libre: string } | null>(null)
  const subdominio = subEditado ?? (libreDe?.base === propuesta ? libreDe.libre : propuesta)
  const alOcupado = useCallback((ocupadoSub: string, sugerencia: string) => {
    if (ocupadoSub === propuesta) setLibreDe({ base: propuesta, libre: sugerencia })
  }, [propuesta])
  const [creada, setCreada] = useState<{ sesion: SesionPublica; reporte: Reporte | null } | null>(null)

  // Vista previa contra una escuela vacía con los niveles elegidos (así se revisan grados y correos repetidos).
  const vacia = useMemo(
    () => datosEscuelaNueva({ id: 'nueva', nombre: escuela.nombre, niveles: escuela.niveles, giro: escuela.giro, correoContacto: escuela.correoContacto, admin: { id: 'adm', nombre: admin.nombre, correo: admin.correo }, hoy: new Date() }),
    [escuela, admin.nombre, admin.correo],
  )
  const filas: FilaRevisada[] | null = useMemo(() => (lectura ? revisar(vacia, tipo, lectura) : null), [lectura, vacia, tipo])
  const validas = filas?.filter((f) => !f.ejemplo && !f.errores.length).length ?? 0
  const C = t.contratacion
  const alumnosPlan = Math.min(100_000, Math.floor(Number(estimados || (tipo === 'alumnos' ? validas : 0))) || 0)

  const siguiente = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (paso === 0) {
      if (eligiendoGiro) return setError('Termina de elegir el giro: toca «Usar este giro» en el último paso o «Cerrar».')
      if (escuela.nombre.trim().length < 3) return setError(R.errNombreEscuela)
      const errSub = errorSubdominio(limpiarSubdominio(subdominio))
      if (errSub) return setError(errSub)
      if (escuela.niveles.length === 0) return setError(escolar ? R.errNivel : 'Elige al menos un grupo de edad.')
      if (!EMAIL_RE.test(escuela.correoContacto.trim())) return setError(R.errCorreoContacto)
      setOcupado(true)
      try {
        const r = await cuentaApi.subdominioLibre(limpiarSubdominio(subdominio))
        if (!r.libre) return setError(r.sugerencia ? `${r.error ?? MENSAJE_OCUPADO} ${R.pruebaCon(r.sugerencia)}` : (r.error ?? MENSAJE_OCUPADO))
      } catch (err) {
        return setError(err instanceof Error ? err.message : R.errSubdominio)
      } finally {
        setOcupado(false)
      }
    }
    if (paso === 1) {
      if (admin.nombre.trim().length < 3) return setError(R.errTuNombre)
      if (!EMAIL_RE.test(admin.correo.trim())) return setError(R.errTuCorreo)
      if (admin.contrasena.length < CONTRASENA_MINIMA) return setError(R.errContrasena(CONTRASENA_MINIMA))
      if (admin.contrasena !== admin.confirmacion) return setError(R.errNoCoinciden)
    }
    if (paso === 2 && lectura && validas > 0 && tipo === 'alumnos' && !consentimiento) return setError(R.errConsentimiento)
    setPaso(paso + 1)
  }

  const crear = async () => {
    setError('')
    // Sin la casilla de términos no se manda nada al servidor (y el servidor también lo exige).
    if (!aceptaTerminos) return setError(t.terminos.errAceptar)
    setOcupado(true)
    let recaptcha: string | null
    try {
      recaptcha = await tokenRecaptcha('registro')
    } catch {
      setOcupado(false)
      return setError(t.recaptcha.errNoDisponible)
    }
    try {
      const sesion = await cuentaApi.registrar({ escuela: { ...escuela, nombre: escuela.nombre.trim(), subdominio: limpiarSubdominio(subdominio) }, admin: { nombre: admin.nombre.trim(), correo: admin.correo.trim(), contrasena: admin.contrasena }, aceptaTerminos, producto, recaptcha })
      let reporte: Reporte | null = null
      if (lectura && validas > 0) {
        // Importa con la escuela ya creada (sus datos reales) y luego manda las invitaciones.
        const repo = new ApiRepository(apiUrl(), 0, sesion.token)
        const db = await repo.snapshot()
        const revisadas = revisar(db, tipo, lectura)
        const plan = planear(db, tipo, revisadas, { demo: false })
        // Mensaje 68: en UNA transacción del servidor, con su renglón de bitácora (todo o nada).
        const reales = revisadas.filter((f) => !f.ejemplo)
        if (plan.cambios.length) await cuentaApi.importar(sesion.token, { tipo, cambios: plan.cambios, filasArchivo: reales.length, filasRechazadas: reales.filter((f) => f.errores.length).length })
        reporte = { importadas: plan.importadas, gruposNuevos: [...new Set(revisadas.filter((f) => !f.ejemplo && !f.errores.length && f.grupoNuevo).map((f) => f.grupoNuevo!))], rechazadas: revisadas.filter((f) => !f.ejemplo && f.errores.length), sinCorreo: plan.sinCorreo, invitaciones: [] }
        try {
          reporte.invitaciones = await enviarInvitaciones(sesion.token, plan.invitaciones)
        } catch (e) {
          reporte.errorInvitaciones = e instanceof Error ? e.message : 'Error desconocido'
        }
      }
      setCreada({ sesion, reporte })
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 409 && typeof e.datos.sugerencia === 'string') {
        // Alguien tomó el subdominio mientras llenaban el wizard: vuelve al paso 1 con el siguiente libre.
        setSubEditado(e.datos.sugerencia)
        setPaso(0)
        setError(`${e.message} ${R.teProponemos(e.datos.sugerencia)}`)
      } else setError(e instanceof Error ? e.message : R.errCrear)
      setOcupado(false)
    }
  }

  const entrarALaEscuela = () => {
    if (!creada) return
    entrarConCuenta(creada.sesion, 'Dio de alta la escuela')
    // Con solo campus, la administradora entra al Campus (la gestión no está incluida).
    navigate(producto === 'campus' ? RUTA_CAMPUS : '/admin', { replace: true, state: creada.reporte ? { importacion: { tipo, reporte: creada.reporte } } : null })
  }

  if (creada) {
    const direccion = direccionDe(creada.sesion.escuela.subdominio)
    return (
      <AuthLayout title={R.listaTitulo} subtitle={R.listaSub(creada.sesion.escuela.nombre)}>
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" data-escuela-creada>
          <p className="text-ink">
            {R.yaTieneDireccion}{' '}
            <strong className="break-all text-heading" data-direccion>{direccion}</strong>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <BotonCopiar valor={direccion} etiqueta={R.copiarDireccion} accesible={R.copiarLaDireccion} avisos={{ copiado: R.copiado, aMano: R.copiarAMano }} />
          </div>
          <p className="text-sm text-muted">{R.compartela}</p>
          <Button icon="derecha" onClick={entrarALaEscuela}>{R.entrarAMiEscuela}</Button>
        </div>
      </AuthLayout>
    )
  }

  if (!hayServidor())
    return (
      <AuthLayout title={R.titulo}>
        <Notice tone="info">{R.sinServidor}</Notice>
      </AuthLayout>
    )

  return (
    <AuthLayout title={R.titulo} subtitle={R.subtitulo} wide>
      <Avance paso={paso} R={R} />
      <form onSubmit={paso < 3 ? (e) => void siguiente(e) : (e) => (e.preventDefault(), void crear())} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" noValidate>
        <h2 className="text-lg font-bold text-heading">{R.pasoDe(paso + 1, R.pasos[paso]!)}</h2>

        {paso === 0 && (
          <>
            <fieldset data-registro-producto={producto}>
              <legend className="mb-1 text-sm font-semibold text-heading">{C.productoTitulo}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {PRODUCTOS.map((p) => (
                  <label key={p} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border p-3 ${producto === p ? 'border-trazo bg-info-bg' : 'border-line'}`}>
                    <input type="radio" name="producto" className="mt-1 size-5 accent-trazo" checked={producto === p} onChange={() => setProducto(p)} data-producto={p} />
                    <span className="grid">
                      <span className="font-semibold text-heading">{C.productos[p].nombre}</span>
                      <span className="text-xs text-muted" data-registro-precio={p}>{C.registroPrecio[p]}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={R.nombreEscuela}>{(id) => <Input id={id} value={escuela.nombre} onChange={(e) => setEscuela({ ...escuela, nombre: e.target.value })} autoComplete="organization" />}</Field>
            <CampoSubdominio label={R.direccionEscuela} ayuda={R.ayudaSubdominio} valor={subdominio} onChange={(v) => setSubEditado(v)} onOcupado={subEditado === null ? alOcupado : undefined} />
            <section className="grid gap-3 rounded-xl border border-line p-4" aria-labelledby="registro-giro" data-registro-giro={escuela.giro.tipo}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 id="registro-giro" className="text-sm font-semibold text-heading">Giro de la institución</h3>
                  <p className="font-bold text-heading"><NombreGiro giro={escuela.giro} /></p>
                  <p className="text-xs text-muted">La app usa las palabras de tu giro. Lo puedes cambiar después en Configuración → Giro.</p>
                </div>
                <Button variant="secundario" aria-expanded={eligiendoGiro} onClick={() => setEligiendoGiro(!eligiendoGiro)} data-elegir-giro>{eligiendoGiro ? 'Cerrar' : 'Elegir giro'}</Button>
              </div>
              {eligiendoGiro && (
                <GiroGuiado
                  nueva
                  inicial={escuela.giro}
                  guardar="Usar este giro"
                  onGuardar={(giro) => {
                    setEscuela({ ...escuela, giro })
                    setEligiendoGiro(false)
                  }}
                  niveles={<p className="text-sm text-muted">Los niveles o edades que atiendes se eligen aquí abajo, en este mismo paso del registro.</p>}
                />
              )}
            </section>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-heading">{escolar ? R.niveles : 'Edades que atiende'}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {LEVELS.map((l) => (
                  <label key={l} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3">
                    <input
                      type="checkbox"
                      className="size-5 accent-trazo"
                      checked={escuela.niveles.includes(l)}
                      onChange={(e) => setEscuela({ ...escuela, niveles: e.target.checked ? [...escuela.niveles, l] : escuela.niveles.filter((x) => x !== l) })}
                    />
                    {escolar ? R.niveles_[l] : EDAD[l]}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={R.correoContacto}>{(id) => <Input id={id} type="email" inputMode="email" value={escuela.correoContacto} onChange={(e) => setEscuela({ ...escuela, correoContacto: e.target.value })} autoComplete="email" />}</Field>
          </>
        )}

        {paso === 1 && (
          <>
            <p className="text-sm text-muted">{R.cuentaDireccion}</p>
            <Field label={R.tuNombre}>{(id) => <Input id={id} value={admin.nombre} onChange={(e) => setAdmin({ ...admin, nombre: e.target.value })} autoComplete="name" />}</Field>
            <Field label={R.tuCorreo}>{(id) => <Input id={id} type="email" inputMode="email" value={admin.correo} onChange={(e) => setAdmin({ ...admin, correo: e.target.value })} autoComplete="username" />}</Field>
            <Field label={R.contrasena} hint={R.alMenos(CONTRASENA_MINIMA)}>{(id) => <PasswordInput id={id} value={admin.contrasena} onChange={(v) => setAdmin({ ...admin, contrasena: v })} autoComplete="new-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
            <Field label={R.confirma}>{(id) => <PasswordInput id={id} value={admin.confirmacion} onChange={(v) => setAdmin({ ...admin, confirmacion: v })} autoComplete="new-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
          </>
        )}

        {paso === 2 && (
          <>
            <p className="text-sm text-muted">{R.excelAyuda}</p>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-heading">{R.queCargar}</legend>
              <div className="flex flex-wrap gap-2">
                {TIPOS.map((ti) => (
                  <label key={ti} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3">
                    <input type="radio" name="tipo" className="size-5 accent-trazo" checked={tipo === ti} onChange={() => { setTipo(ti); setLectura(null) }} />
                    {R.tipos[ti][1][0]!.toUpperCase() + R.tipos[ti][1].slice(1)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <BotonPlantilla tipo={tipo} />
              <FilePickButton icon="subir" accept=".xlsx,.xls,.csv" onFile={(f) => void leerExcel(tipo, f).then((l) => { setLectura(l); setError(l.errores.join(' ')) })}>
                {R.subirExcel}
              </FilePickButton>
            </div>
            {filas && filas.length > 0 && <VistaPrevia filas={filas} />}
            {filas && tipo === 'alumnos' && validas > 0 && (
              <label className="flex min-h-11 items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 size-4" checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} />
                <span>{R.consentimientoMenores}</span>
              </label>
            )}
          </>
        )}

        {paso === 3 && (
          <>
          <dl className="grid gap-3 text-sm">
            <div><dt className="text-muted">{R.rEscuela}</dt><dd className="font-semibold text-heading">{escuela.nombre}</dd></div>
            <div><dt className="text-muted">{R.rDireccion}</dt><dd className="font-semibold break-all text-heading">{direccionDe(limpiarSubdominio(subdominio))}</dd></div>
            <div><dt className="text-muted">Giro</dt><dd className="font-semibold text-heading" data-resumen-giro={escuela.giro.tipo}><NombreGiro giro={escuela.giro} /></dd></div>
            {extrasDe(escuela.giro).map(([que, lista]) => <div key={que}><dt className="text-muted">{que}</dt><dd className="font-semibold text-heading">{lista.map((x, i) => <span key={x}>{i > 0 && ' · '}<span>{x}</span></span>)}</dd></div>)}
            <div><dt className="text-muted">{escolar ? R.rNiveles : 'Edades'}</dt><dd className="font-semibold text-heading">{LEVELS.filter((l) => escuela.niveles.includes(l)).map((l) => (escolar ? R.niveles_[l] : tr(EDAD[l]))).join(', ')}</dd></div>
            <div><dt className="text-muted">{R.rContacto}</dt><dd className="font-semibold break-all text-heading">{escuela.correoContacto}</dd></div>
            <div><dt className="text-muted">{R.rAdministrador}</dt><dd className="font-semibold break-all text-heading">{admin.nombre} · {admin.correo}</dd></div>
            <div><dt className="text-muted">{R.rExcel}</dt><dd className="font-semibold text-heading">{lectura && validas ? R.rParaImportar(plural(validas, R.tipos[tipo][0], R.tipos[tipo][1])) : R.rDespues}</dd></div>
            <div><dt className="text-muted">{C.productoTitulo}</dt><dd className="font-semibold text-heading" data-resumen-producto={producto}>{C.productos[producto].nombre}</dd></div>
            <div><dt className="text-muted">{R.rPrueba}</dt><dd className="font-semibold text-heading">{R.r30}</dd></div>
          </dl>
          <section className="grid gap-3 rounded-xl border border-line p-4" aria-labelledby="registro-plan" data-registro-plan>
            <h3 id="registro-plan" className="font-bold text-heading">{C.registroPlanTitulo}</h3>
            <p className="text-sm text-muted">{C.registroPlanAyuda}</p>
            {/* Mensaje 71: los precios completos, en otra pestaña para no perder lo que ya se escribió. */}
            <Link to="/precios" target="_blank" rel="noopener" className="inline-flex min-h-11 w-fit items-center font-semibold text-link underline" data-registro-precios>{t.precios.enlaceRegistro}</Link>
            <div className="flex flex-wrap items-end gap-4">
              <Field label={C.alumnosEstimados}>
                {(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={100000} value={estimados || (tipo === 'alumnos' && validas ? String(validas) : '')} onChange={(e) => setEstimados(e.target.value)} className="max-w-40" data-registro-alumnos />}
              </Field>
              <fieldset className="flex flex-wrap gap-2">
                <legend className="mb-1 text-sm font-semibold text-heading">{C.frecuencia}</legend>
                {(['mensual', 'anual'] as const).map((f) => (
                  <label key={f} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3">
                    <input type="radio" name="frecuencia" className="size-5 accent-trazo" checked={frecuencia === f} onChange={() => setFrecuencia(f)} data-registro-frecuencia={f} />
                    {f === 'mensual' ? C.mensual : C.anual}
                  </label>
                ))}
              </fieldset>
            </div>
            {alumnosPlan >= 1 && incluyeGestion(producto) && <PrecioPlan alumnos={alumnosPlan} plan={frecuencia} conEscala />}
            {alumnosPlan >= 1 && incluyeCampus(producto) && (
              <div className="grid gap-1" data-registro-campus={cotizarProducto(alumnosPlan, frecuencia, producto).campus}>
                <p className="text-sm font-semibold text-heading">{C.campusMensualDetalle(alumnosPlan, cotizarProducto(alumnosPlan, 'mensual', producto).campusMensual)}</p>
                {frecuencia === 'anual' && <p className="text-xs text-muted">{C.campusAnual}</p>}
                {producto === 'ambos' && <p className="text-sm" data-registro-total={cotizarProducto(alumnosPlan, frecuencia, producto).total}>{C.total}: {formatMoney(cotizarProducto(alumnosPlan, frecuencia, producto).total)} ({C.ivaIncluido})</p>}
              </div>
            )}
          </section>
          <AceptarTerminos checked={aceptaTerminos} onChange={(v) => { setAceptaTerminos(v); if (v) setError('') }} />
          </>
        )}

        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}

        <div className="flex flex-wrap justify-between gap-2">
          {paso > 0 ? <Button variant="secundario" disabled={ocupado} onClick={() => { setError(''); setPaso(paso - 1) }}>{R.atras}</Button> : <span />}
          <div className="flex flex-wrap gap-2">
            {paso === 2 && <Button variant="fantasma" onClick={() => { setLectura(null); setError(''); setPaso(3) }}>{R.despues}</Button>}
            <Button type="submit" disabled={ocupado} icon={paso === 3 ? 'check' : 'derecha'}>
              {paso === 3 ? (ocupado ? R.creando : R.crear) : R.siguiente}
            </Button>
          </div>
        </div>
      </form>
    </AuthLayout>
  )
}
