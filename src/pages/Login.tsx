import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Field, LinkButton, Notice } from '../components/ui'
import { cuentaApi, hayServidor } from '../data/cuenta'
import { ROL_DE_PERFIL, type SesionPublica } from '../data/cuentaTipos'
import { HOME_BY_ROLE } from '../lib/permissions'
import { EMAIL_RE } from '../lib/profile'
import { useEscuelaDeDireccion } from '../lib/direccion'
import { useIdioma } from '../lib/idioma'
import { useTituloPagina } from '../lib/titulo'
import { useStore } from '../state/context'
import { AuthLayout, CampoIcono, PasswordInput } from './cuenta/AuthLayout'
import { ElegirPerfil } from './cuenta/ElegirPerfil'

type Paso = { tipo: 'entrar' } | { tipo: 'escuela'; opciones: { id: string; nombre: string }[] } | { tipo: 'perfil'; sesion: SesionPublica } | { tipo: 'recuperar' }

/** Inicio de sesión real con correo y contraseña. La demo queda aparte, en «Ver demo». */
export function Login() {
  const { entrarConCuenta, actualizarCuenta } = useStore()
  const { t } = useIdioma()
  const L = t.login
  useTituloPagina(t.inicio.iniciarSesion)
  const navigate = useNavigate()
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [ver, setVer] = useState(false)
  const [paso, setPaso] = useState<Paso>({ tipo: 'entrar' })
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [recuperado, setRecuperado] = useState<{ mensaje: string; demo: boolean } | null>(null)
  const servidor = hayServidor()
  /** Escuela fijada por la dirección (<subdominio>.edugrid.mx o ?escuela= en vista previa). */
  const deDireccion = useEscuelaDeDireccion()
  const fijada = deDireccion.estado === 'existe' ? deDireccion : null

  const entrar = (s: SesionPublica) => {
    entrarConCuenta(s)
    navigate(s.perfil ? HOME_BY_ROLE[ROL_DE_PERFIL[s.perfil.tipo]] : '/', { replace: true })
  }

  const enviar = async (e: { preventDefault: () => void }, escuela?: string) => {
    e.preventDefault()
    setError('')
    if (!EMAIL_RE.test(correo.trim()) || !contrasena) return setError(L.errEscribeCorreoYContrasena)
    setOcupado(true)
    try {
      const r = await cuentaApi.iniciar(correo, contrasena, escuela, deDireccion.estado === 'ninguna' ? undefined : deDireccion.subdominio)
      if ('elegir' in r) return setPaso({ tipo: 'escuela', opciones: r.elegir })
      if (r.sesion.perfiles.length > 1) return setPaso({ tipo: 'perfil', sesion: r.sesion })
      entrar(r.sesion)
    } catch (err) {
      setError(err instanceof Error ? err.message : L.errNoSePudoIniciar)
    } finally {
      setOcupado(false)
    }
  }

  const recuperar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!EMAIL_RE.test(correo.trim())) return setError(L.errEscribeCorreo)
    setOcupado(true)
    try {
      const r = await cuentaApi.recuperar(correo)
      setRecuperado({ mensaje: r.mensaje, demo: r.demo })
    } catch (err) {
      setError(err instanceof Error ? err.message : L.errNoSePudoEnviar)
    } finally {
      setOcupado(false)
    }
  }

  if (paso.tipo === 'perfil')
    return (
      <AuthLayout title={L.hola(paso.sesion.usuario.nombre.split(' ')[0] ?? '')} subtitle={L.variosPerfiles(paso.sesion.escuela.nombre)}>
        <ElegirPerfil
          perfiles={paso.sesion.perfiles}
          textos={t.perfiles}
          onElegir={async (id) => {
            const s = id === paso.sesion.perfil?.id ? paso.sesion : await cuentaApi.perfil(paso.sesion.token, id)
            actualizarCuenta(s)
            entrar(s)
          }}
        />
      </AuthLayout>
    )

  if (paso.tipo === 'escuela')
    return (
      <AuthLayout title={L.queEscuela} subtitle={L.variasEscuelas}>
        <form className="grid gap-3" onSubmit={(e) => e.preventDefault()}>
          {paso.opciones.map((o) => (
            <Button key={o.id} variant="secundario" disabled={ocupado} onClick={(e) => void enviar(e, o.id)} className="justify-start">
              {o.nombre}
            </Button>
          ))}
          {error && <Notice tone="peligro">{error}</Notice>}
          <Button variant="fantasma" onClick={() => setPaso({ tipo: 'entrar' })}>{L.volver}</Button>
        </form>
      </AuthLayout>
    )

  if (paso.tipo === 'recuperar')
    return (
      <AuthLayout title={L.recuperarTitulo} subtitle={L.recuperarSub}>
        <form onSubmit={(e) => void recuperar(e)} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" noValidate>
          <Field label={L.correo}>{(id) => <CampoIcono id={id} icon="correo" type="email" inputMode="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />}</Field>
          {error && <Notice tone="peligro">{error}</Notice>}
          {recuperado && (
            <div role="status" className="grid gap-3">
              <Notice tone="exito" icon="check">{recuperado.mensaje}</Notice>
              {recuperado.demo && (
                <Notice tone="aviso">{L.recuperarDemo}</Notice>
              )}
            </div>
          )}
          <Button type="submit" disabled={ocupado} icon="enviar">{ocupado ? L.enviando : L.enviarLiga}</Button>
          <Button variant="fantasma" onClick={() => { setPaso({ tipo: 'entrar' }); setRecuperado(null); setError('') }}>{L.volverAIniciar}</Button>
        </form>
      </AuthLayout>
    )

  if (deDireccion.estado === 'cargando')
    return (
      <AuthLayout title={L.iniciaSesion}>
        <p role="status" className="text-center text-muted">{L.buscandoEscuela}</p>
      </AuthLayout>
    )

  if (deDireccion.estado === 'no-existe')
    return (
      <AuthLayout title={L.noExisteTitulo}>
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" data-escuela-no-existe>
          <p className="text-ink">
            {L.noExisteAntes}{' '}
            <a href="https://edugrid.mx" className="font-semibold text-link underline">edugrid.mx</a>.
          </p>
        </div>
      </AuthLayout>
    )

  return (
    <AuthLayout
      title={fijada ? L.entrarA(fijada.nombre) : L.bienvenido}
      subtitle={fijada ? `${fijada.subdominio}.edugrid.mx` : L.bienvenidoSub}
    >
      {servidor && (
        <nav aria-label={L.acceso} className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1" data-pestanas>
          <span aria-current="page" className="flex min-h-11 items-center justify-center rounded-xl bg-surface px-2 text-center text-sm font-semibold text-heading shadow-sm">
            {L.entrar}
          </span>
          <Link to="/registro-escuela" className="flex min-h-11 items-center justify-center rounded-xl px-2 text-center text-sm font-semibold text-muted no-underline hover:bg-surface hover:text-heading">
            {L.registrarEscuela}
          </Link>
        </nav>
      )}
      {/* El título de arriba y el botón ya dicen «Entrar»: el encabezado queda para lectores de pantalla. */}
      <h2 className="sr-only">{L.iniciaSesion}</h2>
      {deDireccion.estado === 'error' && <div className="mb-4"><Notice tone="aviso">{L.errorDireccion(deDireccion.mensaje)}</Notice></div>}
      {servidor ? (
        <form onSubmit={(e) => void enviar(e)} className="grid gap-4" noValidate>
          <Field label={L.correo}>{(id) => <CampoIcono id={id} icon="correo" type="email" inputMode="email" autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} />}</Field>
          <div className="grid gap-1.5">
            <Field label={L.contrasena}>{(id) => <PasswordInput id={id} value={contrasena} onChange={setContrasena} autoComplete="current-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
            <button type="button" className="min-h-11 justify-self-end rounded-lg px-1 text-sm font-semibold text-link underline" onClick={() => { setPaso({ tipo: 'recuperar' }); setError('') }}>
              {L.olvide}
            </button>
          </div>
          {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
          <Button type="submit" disabled={ocupado} className="min-h-12 w-full !rounded-2xl text-base">{ocupado ? L.entrando : L.entrar}</Button>
        </form>
      ) : (
        <Notice tone="info">{L.sinServidor}</Notice>
      )}

      <div className="my-5 flex items-center gap-3 text-sm text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />{L.o}<span className="h-px flex-1 bg-line" />
      </div>
      <LinkButton to="/demo" variant="secundario" icon="ojo" className="min-h-12 w-full !rounded-2xl">
        {L.verDemo}
      </LinkButton>
      <p className="mt-4 text-center text-sm text-muted">
        {servidor ? L.prueba30 : ''}{L.verDemoAyuda}{' '}
        <Link to="/aviso-privacidad" className="font-semibold text-link underline" data-aviso-login>{L.privacidad}</Link>
      </p>
    </AuthLayout>
  )
}
