// Mensaje 88 — los botones esenciales de cada perfil en el modo sencillo. Todos abren pantallas que ya existen y solo
// aparecen si el perfil puede abrirlas (`puedeIr`): aquí no se da ningún permiso.
import type { IconName } from '../components/Icon'
import type { Database, Session } from '../data/types'
import { puedeIr, rutaGrupo } from './destinos'
import type { Textos } from './idioma'
import { teacherGroupIds, visibleStudents } from './scope'

export type EsencialId = keyof Textos['panel']['sencillo']['botones']

export interface Esencial {
  id: EsencialId
  icon: IconName
  /** Pantalla que abre. Sin ella («Mis grupos» con varios grupos), el inicio abre la lista para elegir. */
  to?: string
  /** Familia con varias hijas o hijos: de quién es. */
  hijo?: { id: string; nombre: string }
}

export function esencialesDe(db: Database, session: Session): Esencial[] {
  const lista = (): Esencial[] => {
    switch (session.role) {
      case 'admin':
        return [
          // Mensaje 104: en la puerta urge escanear, así que va primero y se ve sin desplazarse.
          { id: 'escanearQr', icon: 'qr', to: '/admin/entradas' },
          { id: 'alumnado', icon: 'alumnos', to: '/admin/alumnos' },
          { id: 'pagos', icon: 'pagos', to: '/pagos' },
          { id: 'avisos', icon: 'avisos', to: '/avisos' },
          { id: 'grupos', icon: 'estructura', to: '/admin/escuela' },
          // Mensaje 125: solo en deporte, idiomas y talleres (`puedeIr` lo quita en una escuela escolar).
          { id: 'progreso', icon: 'historial', to: '/admin/progreso' },
        ]
      case 'docente': {
        const grupos = [...teacherGroupIds(db, session.personId)]
        return [
          { id: 'misGrupos', icon: 'alumnos', ...(grupos.length === 1 ? { to: rutaGrupo(grupos[0]!) } : {}) },
          { id: 'asistencia', icon: 'asistencia', to: '/docente/asistencia' },
          { id: 'tareas', icon: 'tareas', to: '/docente/tareas' },
          { id: 'avisos', icon: 'avisos', to: '/avisos' },
          { id: 'escanearQr', icon: 'qr', to: '/docente/entradas' },
          { id: 'progreso', icon: 'historial', to: '/docente/progreso' },
        ]
      }
      case 'familia': {
        const hijos = visibleStudents(db, session)
        return [
          // Mensaje 104: la credencial registra la entrada y la salida en la puerta, así que va primero.
          { id: 'credencialQr', icon: 'qr', to: '/familia/qr' },
          { id: 'pagos', icon: 'pagos', to: '/familia/pagos' },
          { id: 'avisos', icon: 'avisos', to: '/avisos' },
          { id: 'progreso', icon: 'historial', to: '/familia/progreso' },
          // Calificaciones y asistencia son de cada hija o hijo: con varios, cada quien tiene sus dos botones.
          ...hijos.flatMap((k): Esencial[] => {
            const hijo = hijos.length > 1 ? { hijo: { id: k.id, nombre: k.firstName } } : {}
            return [
              { id: 'calificaciones', icon: 'calificaciones', to: `/familia/hijo/${k.id}?vista=calificaciones`, ...hijo },
              { id: 'asistencia', icon: 'asistencia', to: `/familia/hijo/${k.id}?vista=asistencia`, ...hijo },
            ]
          }),
        ]
      }
      case 'alumno':
        return [
          { id: 'misTareas', icon: 'tareas', to: '/alumno/tareas' },
          { id: 'misClases', icon: 'horario', to: '/alumno/horario' },
          { id: 'avisos', icon: 'avisos', to: '/avisos' },
          { id: 'calificaciones', icon: 'calificaciones', to: '/alumno/calificaciones' },
          { id: 'progreso', icon: 'historial', to: '/alumno/progreso' },
          { id: 'miCredencialQr', icon: 'qr', to: '/alumno/qr' },
        ]
    }
  }
  return lista().filter((e) => puedeIr(session, e.to ?? `/${session.role}`))
}
