import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AceptarTerminos } from '../../components/AceptarTerminos'
import { Button, Field, LoadingState, Notice } from '../../components/ui'
import { cuentaApi } from '../../data/cuenta'
import { CONTRASENA_MINIMA, ROL_DE_PERFIL, type InvitacionPublica } from '../../data/cuentaTipos'
import { useIdioma } from '../../lib/idioma'
import { HOME_BY_ROLE } from '../../lib/permissions'
import { tokenRecaptcha, useRecaptcha } from '../../lib/recaptcha'
import { useStore } from '../../state/context'
import { AuthLayout, PasswordInput } from './AuthLayout'

/** La persona abre la liga de su invitación, ve su escuela, crea su contraseña y entra. */
export function Invitacion() {
  const { token = '' } = useParams()
  const { entrarConCuenta } = useStore()
  const navigate = useNavigate()
  const { t } = useIdioma()
  const I = t.invitacion
  useRecaptcha()
  const [inv, setInv] = useState<InvitacionPublica | null>(null)
  const [cargaError, setCargaError] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [ver, setVer] = useState(false)
  const [aceptaTerminos, setAceptaTerminos] = useState(false)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    cuentaApi.invitacion(token).then(setInv, (e: unknown) => setCargaError(e instanceof Error ? e.message : I.errAbrir))
  }, [token, I.errAbrir])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!inv) return
    if (!inv.cuentaActiva) {
      if (contrasena.length < CONTRASENA_MINIMA) return setError(I.errContrasena(CONTRASENA_MINIMA))
      if (contrasena !== confirmacion) return setError(I.errNoCoinciden)
      // Mensaje 23: solo al crear una cuenta nueva se piden los términos.
      if (!aceptaTerminos) return setError(t.terminos.errAceptar)
    } else if (!contrasena) return setError(I.errEscribe)
    setOcupado(true)
    let recaptcha: string | null
    try {
      recaptcha = await tokenRecaptcha('invitacion')
    } catch {
      setOcupado(false)
      return setError(t.recaptcha.errNoDisponible)
    }
    try {
      const s = await cuentaApi.aceptar(token, contrasena, { recaptcha, ...(inv.cuentaActiva ? {} : { aceptaTerminos }) })
      entrarConCuenta(s, 'Aceptó su invitación')
      navigate(s.perfil ? HOME_BY_ROLE[ROL_DE_PERFIL[s.perfil.tipo]] : '/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : I.errAceptar)
      setOcupado(false)
    }
  }

  if (cargaError)
    return (
      <AuthLayout title={I.titulo}>
        <Notice tone="peligro">{cargaError}</Notice>
        <p className="mt-4 text-sm"><Link to="/iniciar-sesion" className="font-semibold text-link underline">{I.irAIniciar}</Link></p>
      </AuthLayout>
    )
  if (!inv) return <LoadingState label={I.abriendo} />

  // D10: el personal con rol ve su rol real (Caja / Cobranza, Control Escolar…), no «administrador».
  const perfil = inv.rol ?? t.perfiles.nombre[inv.tipo].toLowerCase()
  const esRol = !!inv.rol
  return (
    <AuthLayout title={I.teInvitan(inv.escuela)} subtitle={<>{I.holaAntes}<strong className="text-white">{inv.nombre}</strong>{I.holaMedio(esRol)}<strong className="text-white" data-rol-invitacion>{perfil}</strong>{I.holaDespues}</>}>
      {inv.estado !== 'vigente' ? (
        <div className="grid gap-3">
          <Notice tone="aviso">{inv.estado === 'usada' ? I.usada : I.vencida}</Notice>
          <Link to="/iniciar-sesion" className="font-semibold text-link underline">{I.irAIniciar}</Link>
        </div>
      ) : (
        <form onSubmit={(e) => void enviar(e)} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm" noValidate>
          <p className="text-sm text-muted">
            {I.tuCorreo} <strong className="break-all text-heading">{inv.correo}</strong>
          </p>
          {inv.cuentaActiva ? (
            <>
              <Notice tone="info">{I.yaTienes(inv.escuela, perfil, esRol)}</Notice>
              <Field label={I.tuContrasena}>{(id) => <PasswordInput id={id} value={contrasena} onChange={setContrasena} autoComplete="current-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
            </>
          ) : (
            <>
              <Field label={I.creaContrasena} hint={I.alMenos(CONTRASENA_MINIMA)}>{(id) => <PasswordInput id={id} value={contrasena} onChange={setContrasena} autoComplete="new-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
              <Field label={I.confirma}>{(id) => <PasswordInput id={id} value={confirmacion} onChange={setConfirmacion} autoComplete="new-password" show={ver} onToggle={() => setVer(!ver)} />}</Field>
              <AceptarTerminos checked={aceptaTerminos} onChange={(v) => { setAceptaTerminos(v); if (v) setError('') }} />
            </>
          )}
          {error && <div role="alert"><Notice tone="peligro">{error}</Notice></div>}
          <Button type="submit" disabled={ocupado} icon="check">{ocupado ? I.entrando : inv.cuentaActiva ? I.agregar : I.crear}</Button>
        </form>
      )}
    </AuthLayout>
  )
}
