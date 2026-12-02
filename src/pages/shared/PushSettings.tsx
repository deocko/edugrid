import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Card, Notice, PageHeader, Switch } from '../../components/ui'
import type { Role } from '../../data/types'
import { activarPush, desactivarPush, nombreDispositivo, pushActivoAqui, soportePush } from '../../lib/push'
import { userKey } from '../../lib/scope'
import { useApp } from '../../state/context'

/** Lo que cada perfil ya recibe en la campana de la app (el push es su espejo, nada más). */
const QUE_RECIBE: Record<Role, string> = {
  familia: 'Entradas y salidas de tus hijos, avisos de la escuela, novedades de sus docentes y mensajes del chat.',
  docente: 'Avisos de la escuela y mensajes del chat.',
  admin: 'Entradas, salidas, avisos, mensajes y novedades de la escuela que te lleguen.',
  alumno: 'Tus avisos y mensajes.',
}

/**
 * Mensaje 28: «Notificaciones» en Configuración (y en «Más»). Interruptor por persona y por
 * dispositivo: activa o apaga el push en ESTE celular. El permiso del navegador solo se pide al
 * activarlo, nunca al entrar.
 */
export function PushSettings() {
  const { session, cuenta, esDemo } = useApp()
  const soporte = soportePush()
  const [activo, setActivo] = useState(false)
  const [revisando, setRevisando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'exito' | 'peligro' | 'info'; text: string } | null>(null)
  const token = cuenta?.token ?? null
  const escuela = cuenta?.escuela.id ?? ''
  const usuario = userKey(session)
  const bloqueado = soporte === 'si' && Notification.permission === 'denied'
  const disponible = !esDemo && !!token && soporte === 'si'

  useEffect(() => {
    let vigente = true
    if (!disponible || !token) {
      setRevisando(false)
      return
    }
    pushActivoAqui(token, escuela, usuario)
      .then((a) => vigente && setActivo(a))
      .catch(() => undefined)
      .finally(() => vigente && setRevisando(false))
    return () => {
      vigente = false
    }
  }, [disponible, token, escuela, usuario])

  const cambiar = async (siguiente: boolean) => {
    if (!token) return
    setOcupado(true)
    setMsg(null)
    try {
      if (siguiente) {
        await activarPush(token, escuela, usuario)
        setActivo(true)
        setMsg({ tone: 'exito', text: 'Listo: este dispositivo recibirá las notificaciones de EDUGRID.' })
      } else {
        await desactivarPush(token, escuela, usuario)
        setActivo(false)
        setMsg({ tone: 'info', text: 'Este dispositivo ya no recibirá notificaciones. La campana de la app sigue igual.' })
      }
    } catch (e) {
      setMsg({ tone: 'peligro', text: e instanceof Error ? e.message : 'No se pudo cambiar. Intenta de nuevo.' })
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <PageHeader title="Notificaciones" subtitle="Avisos en tu celular, aunque la app esté cerrada." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Card title="En este dispositivo">
          <div className="space-y-4" data-push-soporte={esDemo ? 'demo' : soporte}>
            <p className="text-sm">Te avisamos en el celular cuando haya entradas, salidas, avisos o mensajes.</p>
            <p className="text-sm text-muted">
              <strong className="text-ink">Lo que te llega: </strong>
              {QUE_RECIBE[session.role]} Es lo mismo que ves en la{' '}
              <Link to="/notificaciones">campana de la app</Link>.
            </p>
            <Switch
              checked={activo}
              onChange={(v) => void cambiar(v)}
              disabled={!disponible || revisando || ocupado || (bloqueado && !activo)}
              label="Recibir notificaciones en este dispositivo"
              description={revisando ? 'Revisando…' : ocupado ? 'Guardando…' : disponible ? nombreDispositivo() : undefined}
            />
            {esDemo ? (
              <Notice tone="info">En la demo no se mandan notificaciones al celular. Se activan al entrar con la cuenta de tu escuela.</Notice>
            ) : soporte === 'no-soporta' ? (
              <Notice tone="aviso">Este navegador no admite notificaciones. Prueba con Chrome, Edge, Firefox o Safari actualizados.</Notice>
            ) : soporte === 'ios-instalar' ? (
              <Notice tone="aviso">
                En iPhone y iPad las notificaciones solo llegan con EDUGRID instalada en la pantalla de inicio (iOS 16.4 o más reciente). Toca <strong>Compartir</strong> → <strong>Agregar a inicio</strong>, abre EDUGRID desde ese ícono y vuelve a esta pantalla.
              </Notice>
            ) : soporte === 'apagado' ? (
              <Notice tone="info">Las notificaciones en el celular todavía no están activas en esta escuela. La campana de la app funciona igual.</Notice>
            ) : bloqueado && !activo ? (
              <Notice tone="aviso">El navegador tiene bloqueadas las notificaciones de EDUGRID. Permítelas en los ajustes del navegador (el candado junto a la dirección) y vuelve aquí.</Notice>
            ) : null}
            {msg && (
              <div role="status">
                <Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : msg.tone === 'info' ? 'campana' : 'alerta'}>{msg.text}</Notice>
              </div>
            )}
          </div>
        </Card>
        <Card title="Bueno saber">
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>El interruptor es de este dispositivo: actívalo en cada celular, tablet o computadora donde quieras los avisos.</li>
            <li>En iPhone necesitas iOS 16.4 o más reciente y EDUGRID agregada a la pantalla de inicio.</li>
            <li>Si lo apagas, las notificaciones siguen llegando a la campana de la app.</li>
            <li>Al cerrar sesión, este dispositivo deja de recibir tus notificaciones.</li>
          </ul>
        </Card>
      </div>
    </>
  )
}
