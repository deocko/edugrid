import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Notice } from '../../components/ui'
import { cuentaApi } from '../../data/cuenta'
import { formatDate } from '../../lib/format'
import { useIdioma } from '../../lib/idioma'
import { useStore } from '../../state/context'
import { AuthLayout } from './AuthLayout'

/** Al vencer los 30 días de prueba: no se entra a los datos; se ofrece contactar para contratar. */
export function PruebaTerminada() {
  const { cuenta, logout, actualizarCuenta } = useStore()
  const [error, setError] = useState('')
  const { t } = useIdioma()
  const P = t.prueba
  if (!cuenta) return null
  const asunto = encodeURIComponent(`Quiero contratar EDUGRID para ${cuenta.escuela.nombre}`)
  const cuerpo = encodeURIComponent(`Hola, la prueba gratis de ${cuenta.escuela.nombre} terminó y queremos contratar EDUGRID.\n\nNombre: ${cuenta.usuario.nombre}\nCorreo: ${cuenta.usuario.correo}`)
  const c = cuenta.contacto
  const contacto = /^https?:\/\//.test(c) ? c : `mailto:${c}?subject=${asunto}&body=${cuerpo}`
  return (
    <AuthLayout title={P.titulo} subtitle={P.subtitulo(cuenta.escuela.nombre, cuenta.escuela.trialEndsAt ? formatDate(cuenta.escuela.trialEndsAt) : null)}>
      <div className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-heading">{P.datos}</p>
        {/* Mensaje 40: la administración contrata ahí mismo; el contacto queda como segunda opción. */}
        {cuenta.perfil?.tipo === 'administrador' && !cuenta.rol && (
          <Link to="/contratar" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary no-underline hover:bg-primary-hover" data-contratar-ahora>
            {t.suscripcion.pruebaContratar}
          </Link>
        )}
        <a href={contacto} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold no-underline ${cuenta.perfil?.tipo === 'administrador' && !cuenta.rol ? 'border border-line text-heading hover:bg-bg' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}>
          {P.contactar}
        </a>
        {cuenta.puedeSimularPrueba && cuenta.perfil?.tipo === 'administrador' && (
          <Button
            variant="secundario"
            onClick={() => cuentaApi.prueba(cuenta.token, 'reiniciar').then(actualizarCuenta, (e: unknown) => setError(e instanceof Error ? e.message : 'Error'))}
          >
            {P.reiniciar}
          </Button>
        )}
        {error && <Notice tone="peligro">{error}</Notice>}
        <Button variant="fantasma" onClick={logout}>{P.cerrar}</Button>
      </div>
    </AuthLayout>
  )
}

/** Aviso del tablero del administrador con los días de prueba que quedan. */
export function BannerPrueba() {
  const { cuenta, actualizarCuenta } = useStore()
  // Mensaje 40: con una suscripción pagada la prueba ya no cuenta.
  if (!cuenta || cuenta.suscripcion || cuenta.escuela.diasRestantes === null || cuenta.perfil?.tipo !== 'administrador') return null
  const dias = cuenta.escuela.diasRestantes
  const progreso = Math.min(1, Math.max(0, (30 - dias) / 30))
  return (
    <div className={`mb-4 rounded-2xl border p-4 ${dias <= 5 ? 'border-warning/50 bg-warning-bg' : 'border-info/40 bg-info-bg'}`} role="status" data-banner-prueba>
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 font-semibold text-heading">
          Prueba gratis: {dias === 1 ? 'te queda 1 día' : `te quedan ${dias} días`}
          <span className="block text-sm font-normal text-muted">Termina el {cuenta.escuela.trialEndsAt ? formatDate(cuenta.escuela.trialEndsAt) : ''}. Tus datos se conservan al contratar.</span>
        </p>
        {cuenta.puedeSimularPrueba && (
          <Button variant="fantasma" onClick={() => void cuentaApi.prueba(cuenta.token, 'vencer').then(actualizarCuenta)}>
            Solo pruebas: terminar la prueba
          </Button>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${progreso * 100}%` }} />
      </div>
    </div>
  )
}
