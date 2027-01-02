import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ConsentimientoFamilia } from '../../components/ConsentimientoFamilia'
import { Cabeza, ConEsquina, FueraDePila } from '../../components/Cabeza'
import { IconoGigante } from '../../components/Icon'
import { Grupo, Pieza, Pila } from '../../components/Pila'
import { StatList } from '../../components/StatList'
import { TarjetaHijo } from '../../components/TarjetaHijo'
import { Button, Modal, PageHeader } from '../../components/ui'
import { rubroDe } from '../../layout/headerArt'
import { estaEnBarra } from '../../layout/nav'
import { rutaGrupo } from '../../lib/destinos'
import { esencialesDe, type Esencial } from '../../lib/esenciales'
import { useIdioma } from '../../lib/idioma'
import { nombreDePila, useVista } from '../../lib/modoSencillo'
import { useEstadoPantalla } from '../../lib/regreso'
import { rubroDeHijo } from '../../lib/rubros'
import { groupLabel, teacherGroupIds, userKey, visibleAnnouncements, visibleStudents } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useDatosAlDia } from '../../state/useAlDia'

/** El inicio de cada perfil: el de siempre o, en modo sencillo, solo lo esencial («Ver todo» muestra el de siempre). */
export function InicioSegunModo({ children }: { children: ReactNode }) {
  return useVista().esencial ? <InicioSencillo /> : children
}

const BOTON = 'solido sombra-tarjeta tarjeta-viva relative flex h-full min-h-40 w-full flex-col overflow-hidden rounded-[1.75rem] p-4 text-left text-lg leading-tight font-extrabold tracking-tight no-underline max-[375px]:text-base min-[400px]:text-xl'

const SIN_LEER = 'min-w-9 rounded-full bg-[var(--r-on)] px-2 text-center text-lg leading-9 font-bold text-[var(--r)]'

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
  const deHijo = (e: Esencial) => !!e.to?.startsWith('/familia/hijo/')
  const hijos = lista.some(deHijo) ? visibleStudents(db, session) : []

  const boton = (e: Esencial) => {
    const n = e.id === 'avisos' ? sinLeer : 0
    // «Mis grupos» sin ruta abre una lista: su color es el de los grupos.
    const color = rubroDe(e.to ?? '/grupos')
    const contenido = (
      <>
        <Cabeza />
        <FueraDePila>{tx.botones[e.id]}</FueraDePila>
        {n > 0 && <span className="sr-only">, {t.panel.sinLeer(n)}</span>}
        <ConEsquina>{n > 0 && <span aria-hidden="true" className={`mt-auto ${SIN_LEER}`}>{n}</span>}</ConEsquina>
        <FueraDePila>
          <span aria-hidden="true" className="mt-auto -mr-9 -mb-7 flex items-end justify-between self-stretch pr-2">
            {n > 0 ? <span className={`mb-7 ${SIN_LEER}`}>{n}</span> : <span />}
            <IconoGigante name={e.icon} size={96} className="size-24" />
          </span>
        </FueraDePila>
      </>
    )
    return (
      <Pieza key={e.id} id={e.id} titulo={tx.botones[e.id]} icono={e.icon} dato={n || undefined} color={color} datos={{ 'data-esencial-boton': e.id }}>
        {(suyo) =>
          e.to ? (
            <Link to={e.to} className={`${suyo} ${BOTON}`}>{contenido}</Link>
          ) : (
            <button type="button" onClick={() => setEligiendo(true)} aria-haspopup="dialog" className={`${suyo} ${BOTON}`}>{contenido}</button>
          )
        }
      </Pieza>
    )
  }
  // Mensaje 101: docente y estudiante no repiten lo que ya está en la barra de abajo; en el menú sigue completo.
  const sinRepetir = session.role === 'docente' || session.role === 'alumno'
  const sueltos = lista.filter((e) => !deHijo(e) && !(sinRepetir && e.to && estaEnBarra(session, true, e.to)))
  // Mensaje 98: en web van en un solo renglón. En celular son dos por renglón y, si son nones, uno ocupa el renglón
  // completo: el primero (Mensaje 104: el QR en familia y administración).
  const columnas = ['', '', '', 'amplio:grid-cols-3', 'amplio:grid-cols-4', 'amplio:grid-cols-5', 'amplio:grid-cols-6'][sueltos.length] ?? 'amplio:grid-cols-4'
  const nones = '[&>:first-child]:col-span-2 amplio:[&>:first-child]:col-span-1'
  const rejilla = `grid grid-cols-2 gap-3 sm:gap-4 ${columnas} ${sueltos.length > 1 && sueltos.length % 2 ? nones : ''}`

  return (
    <div data-inicio-sencillo>
      <PageHeader title={tx.hola(nombreDePila(session.name))} sinVerTodo />
      <ConsentimientoFamilia />
      <section aria-label={tx.esencial}>
        {/* En tableta van en dos columnas: con el título arriba, el QR sigue a la vista sin desplazarse (Mensaje 104). */}
        <Pila nombre="esencial" titulo={tx.esencial} dosColumnas={36}>
        <Grupo as="ul" className={rejilla}>{sueltos.map(boton)}</Grupo>
        {/* Mensaje 91: la calificación y la asistencia de cada hija o hijo se abren desde su tarjeta, que empieza cerrada (Mensaje 92). */}
        {hijos.length > 0 && (
          <Grupo as="ul" className={`mt-5 grid grid-cols-1 gap-4 ${hijos.length > 1 ? 'items-start medio:grid-cols-2' : ''}`} etiqueta={t.panel.accesos.familia.hijos}>
            {hijos.map((k, i) => (
              <Pieza key={k.id} id={k.id} titulo={`${k.firstName} ${k.lastName}`} icono="hijo" color={rubroDeHijo(i)}>
                <TarjetaHijo alumno={k} indice={i} sencilla />
              </Pieza>
            ))}
          </Grupo>
        )}
        </Pila>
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
