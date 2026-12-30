import { Link } from 'react-router'
import { InterruptorCampusDemo } from '../../components/InterruptorCampusDemo'
import { InterruptorIA } from '../../components/InterruptorIA'
import { InterruptorSencillo } from '../../components/InterruptorSencillo'
import { Icon, IconoCaja } from '../../components/Icon'
import { PageHeader } from '../../components/ui'
import { rubroDe } from '../../layout/headerArt'
import { hubFor } from '../../layout/nav'
import { useIdioma } from '../../lib/idioma'
import { userKey, visibleAnnouncements } from '../../lib/scope'
import { useApp } from '../../state/context'

/** Mensaje 88: lo personal, que se queda en modo sencillo; las demás secciones, con «Ver todo». */
const ESENCIAL = ['/perfil', '/ajustes/notificaciones', '/privacidad']

/**
 * Pantalla de tarjetas de cada perfil: «Configuración» de la dirección y «Más» de docente,
 * familia y alumno. Una tarjeta por sección, en su color sólido (Mensaje 108).
 */
export function SettingsHub() {
  const { db, session, cuenta } = useApp()
  // Mensaje 27: títulos y tarjetas del hub son parte del marco y siguen el idioma elegido.
  const { t } = useIdioma()
  const hub = hubFor(session, t.panel)
  const unread = session.role === 'admin' ? 0 : visibleAnnouncements(db, session).filter((a) => !db.receipts.some((r) => r.announcementId === a.id && r.userKey === userKey(session))).length
  return (
    <>
      <PageHeader title={hub.title} subtitle={hub.subtitle} />
      <InterruptorSencillo />
      <InterruptorCampusDemo />
      <InterruptorIA />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 amplio:grid-cols-4 ancho:grid-cols-5">
        {hub.items.map((it) => (
          <li key={it.to} data-extra={ESENCIAL.includes(it.to) ? undefined : ''}>
            <Link
              to={it.to}
              className={`${rubroDe(it.to)} solido sombra-tarjeta tarjeta-viva group relative isolate flex h-full min-h-36 flex-col gap-2 rounded-[1.25rem] p-3 no-underline sm:p-4`}
            >
              {/* Ícono grande de fondo, recortado en la esquina: solo decoración */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[1.25rem]">
                <div className="absolute -right-6 -bottom-7 marca-agua">
                  <Icon name={it.icon} size={112} />
                </div>
              </div>
              <IconoCaja tipo="clara" name={it.icon} size={34} medida="size-13" />
              <span className="font-bold leading-tight max-[420px]:text-sm">{it.label}</span>
              <span className="max-w-[85%] text-xs text-muted" data-extra="">{it.description}</span>
              {it.to === '/avisos' && unread > 0 && (
                <span className="absolute top-3 right-3 rounded-full bg-[var(--r-on)] px-2 text-xs font-bold text-[var(--r)]" aria-label={t.panel.sinLeer(unread)}>{unread}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {/* Mensaje 29: solo para el administrador de la plataforma (fuera de cualquier escuela). */}
      {cuenta?.plataforma && (
        <p className="mt-4">
          <Link to="/plataforma" className="inline-flex min-h-11 items-center gap-2 font-semibold text-link" data-liga-plataforma>
            <Icon name="escudo" size={18} /> Administración de la plataforma EDUGRID
          </Link>
        </p>
      )}
    </>
  )
}
