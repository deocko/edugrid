import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ConsentimientoFamilia } from '../../components/ConsentimientoFamilia'
import { Icon } from '../../components/Icon'
import { StatList } from '../../components/StatList'
import { Button, Modal } from '../../components/ui'
import { rutaGrupo } from '../../lib/destinos'
import { esencialesDe, type Esencial } from '../../lib/esenciales'
import { useIdioma } from '../../lib/idioma'
import { nombreDePila, useVista } from '../../lib/modoSencillo'
import { useEstadoPantalla } from '../../lib/regreso'
import { groupLabel, teacherGroupIds, userKey, visibleAnnouncements } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'

/** El inicio de cada perfil: el de siempre o, en modo sencillo, solo lo esencial («Ver todo» muestra el de siempre). */
export function InicioSegunModo({ children }: { children: ReactNode }) {
  return useVista().esencial ? <InicioSencillo /> : children
}

const BOTON = 'flex h-full min-h-36 w-full flex-col items-center justify-center gap-3 rounded-3xl border border-line bg-surface p-2 text-center text-[1.05rem] leading-tight font-bold text-heading no-underline shadow-sm transition hover:border-primary hover:shadow-md min-[400px]:text-xl'

/** Mensaje 88: botones grandes con lo esencial del perfil. Cada uno abre la misma pantalla de la vista completa. */
function InicioSencillo() {
  const { db, session } = useApp()
  useDatosAlDia()
  const { alternar } = useVista()
  const { t } = useIdioma()
  const tx = t.panel.sencillo
  const [eligiendo, setEligiendo] = useEstadoPantalla('mis-grupos', false)
  const lista = esencialesDe(db, session)
  const usuario = userKey(session)
  // Dirección escribe los avisos: no tiene «sin leer» (igual que en el menú).
  const sinLeer = session.role === 'admin' ? 0 : visibleAnnouncements(db, session).filter((a) => !db.receipts.some((r) => r.announcementId === a.id && r.userKey === usuario)).length
  const hijos = [...new Map(lista.flatMap((e) => (e.hijo ? [[e.hijo.id, e.hijo.nombre] as const] : [])))]

  const boton = (e: Esencial) => {
    const n = e.id === 'avisos' ? sinLeer : 0
    const contenido = (
      <>
        <span aria-hidden="true" className="relative inline-flex size-16 items-center justify-center rounded-2xl bg-primary text-on-primary">
          <Icon name={e.icon} size={36} />
          {n > 0 && <span className="absolute -top-2 -right-4 min-w-8 rounded-full bg-cyan px-2 text-base leading-8 font-bold text-navy ring-2 ring-surface">{n}</span>}
        </span>
        <span>
          {tx.botones[e.id]}
          {e.hijo && <span className="sr-only"> · {e.hijo.nombre}</span>}
          {n > 0 && <span className="sr-only">, {t.panel.sinLeer(n)}</span>}
        </span>
      </>
    )
    return (
      <li key={`${e.id}${e.hijo?.id ?? ''}`} data-esencial-boton={e.id}>
        {e.to ? (
          <Link to={e.to} className={BOTON}>{contenido}</Link>
        ) : (
          <button type="button" onClick={() => setEligiendo(true)} aria-haspopup="dialog" className={BOTON}>{contenido}</button>
        )}
      </li>
    )
  }
  const rejilla = 'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'

  return (
    <div data-inicio-sencillo>
      <h1 className="mb-4 text-2xl font-bold text-heading">{tx.hola(nombreDePila(session.name))}</h1>
      <ConsentimientoFamilia />
      <section aria-label={tx.esencial}>
        <ul className={rejilla}>{lista.filter((e) => !e.hijo).map(boton)}</ul>
        {hijos.map(([id, nombre]) => (
          <div key={id} className="mt-5">
            <h2 className="mb-2 text-lg font-bold text-heading">{nombre}</h2>
            <ul className={rejilla}>{lista.filter((e) => e.hijo?.id === id).map(boton)}</ul>
          </div>
        ))}
      </section>
      <Button variant="secundario" className="mt-5 w-full text-base" onClick={alternar} data-ver-todo-inicio>
        {tx.verTodo}
      </Button>
      <Modal open={eligiendo} onClose={() => setEligiendo(false)} title={tx.botones.misGrupos}>
        <StatList
          rows={db.groups.filter((g) => teacherGroupIds(db, session.personId).has(g.id)).map((g) => ({ key: g.id, label: groupLabel(db, g), to: rutaGrupo(g.id) }))}
          empty={tx.sinGrupos}
        />
      </Modal>
    </div>
  )
}
