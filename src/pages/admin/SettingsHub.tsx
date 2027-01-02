import { Link } from 'react-router'
import { GiroDemo } from '../../components/GiroDemo'
import { InterruptorCampusDemo } from '../../components/InterruptorCampusDemo'
import { InterruptorIA } from '../../components/InterruptorIA'
import { InterruptorSencillo } from '../../components/InterruptorSencillo'
import { Cabeza, ConEsquina, FueraDePila } from '../../components/Cabeza'
import { Icon, IconoGigante } from '../../components/Icon'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { PageHeader } from '../../components/ui'
import { rubroDe } from '../../layout/headerArt'
import { hubFor, seccionesDelHub } from '../../layout/nav'
import { useIdioma } from '../../lib/idioma'
import { userKey, visibleAnnouncements } from '../../lib/scope'
import { useApp } from '../../state/context'

/** Mensaje 88: lo personal, que se queda en modo sencillo; las demás secciones, con «Ver todo». */
const ESENCIAL = ['/perfil', '/ajustes/notificaciones', '/privacidad']

/**
 * Pantalla de tarjetas de cada perfil: «Configuración» de la dirección y «Más» de docente,
 * familia y alumno. Una pieza del mosaico por sección, en su color (Mensaje 108).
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
      <GiroDemo />
      <InterruptorIA />
      <Pila nombre="secciones" className="mt-6">
      {seccionesDelHub(session.role, hub.items, t.panel).map((s) => (
      <Grupo key={s.id} as="ul" titulo={s.titulo} className="grid grid-cols-2 gap-3 sm:grid-cols-3 amplio:grid-cols-4 ancho:grid-cols-5">
        {s.items.map((it) => (
          <Pieza key={it.to} id={it.to} titulo={it.label} icono={it.icon} dato={it.to === '/avisos' && unread > 0 ? unread : undefined} color={rubroDe(it.to)} extra={!ESENCIAL.includes(it.to)}>
            {(color) => (
              <Link
                to={it.to}
                className={`${color} solido sombra-tarjeta tarjeta-viva relative flex h-full min-h-40 flex-col overflow-hidden rounded-[1.75rem] p-4 no-underline`}
              >
                <Cabeza />
                <ConEsquina>
                  <span className="mt-1 text-sm text-muted" data-extra="">{it.description}</span>
                  {it.to === '/avisos' && unread > 0 && <span className="mt-auto rounded-full bg-[var(--r-on)] px-2 text-xs font-bold text-[var(--r)]" aria-label={t.panel.sinLeer(unread)}>{unread}</span>}
                </ConEsquina>
                <FueraDePila>
                <span className="leading-tight font-extrabold tracking-tight max-[420px]:text-[0.9375rem] sencillo:max-[375px]:text-[0.8125rem]">{it.label}</span>
                <span className="mt-1 text-xs text-muted" data-extra="">{it.description}</span>
                <span className="mt-auto flex justify-end">
                  <IconoGigante name={it.icon} size={96} className="-mr-7 -mb-7 size-24" />
                </span>
                {it.to === '/avisos' && unread > 0 && (
                  <span className="absolute bottom-4 left-4 rounded-full bg-[var(--r-on)] px-2 text-xs font-bold text-[var(--r)]" aria-label={t.panel.sinLeer(unread)}>{unread}</span>
                )}
                </FueraDePila>
              </Link>
            )}
          </Pieza>
        ))}
      </Grupo>
      ))}
      </Pila>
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
