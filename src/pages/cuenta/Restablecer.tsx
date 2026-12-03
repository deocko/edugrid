import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button, Field, Notice } from '../../components/ui'
import { cuentaApi } from '../../data/cuenta'
import { CONTRASENA_MINIMA, ROL_DE_PERFIL } from '../../data/cuentaTipos'
import { HOME_BY_ROLE } from '../../lib/permissions'
import { useIdioma } from '../../lib/idioma'
import { useStore } from '../../state/context'
import { AuthLayout, PasswordInput } from './AuthLayout'

/** Con la liga de «Olvidé mi contraseña»: crea una nueva y entra. Las demás sesiones se cierran. */
export function Restablecer() {
  const { token = '' } = useParams()
  const { entrarConCuenta } = useStore()
  const navigate = useNavigate()
  const { t } = useIdioma()
  const T = t.restablecer
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (contrasena.length < CONTRASENA_MINIMA) return setError(T.errContrasena(CONTRASENA_MINIMA))
    if (contrasena !== confirmacion) return setError(T.errNoCoinciden)
    setOcupado(true)
    try {
      const s = await cuentaApi.restablecer(token, contrasena)
      entrarConCuenta(s, 'Creó una contraseña nueva')
      navigate(s.perfil ? HOME_BY_ROLE[ROL_DE_PERFIL[s.perfil.tipo]] : '/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : T.errCambiar)
      setOcupado(false)
    }
  }

  return (
    <AuthLayout title={T.titulo} subtitle={T.subtitulo}>
      <form onSubmit={(e) => void enviar(e)} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" noValidate>
        <Field label={T.nueva} hint={T.alMenos(CONTRASENA_MINIMA)}>{(id) => <PasswordInput id={id} value={contrasena} onChange={setContrasena} autoComplete="new-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
        <Field label={T.confirma}>{(id) => <PasswordInput id={id} value={confirmacion} onChange={setConfirmacion} autoComplete="new-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
        {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
        <Button type="submit" disabled={ocupado} icon="check">{ocupado ? T.guardando : T.guardar}</Button>
        <Link to="/iniciar-sesion" className="text-center text-sm font-semibold text-link underline">{T.volver}</Link>
      </form>
    </AuthLayout>
  )
}
