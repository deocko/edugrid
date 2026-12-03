import type { IconName } from '../components/Icon'
import type { Textos } from './idioma'

export type ModuloPublico = keyof Textos['inicio']['tarjetas']

/**
 * Los 4 módulos de «En 1 plataforma» (Mensaje 35) y su página de información (/modulo/:id, Mensaje 36):
 * ícono y color de la tarjeta (`subj-*`), imagen principal en public/ e íconos de sus 4 funciones
 * (en el mismo orden que `inicio.modulos.<id>.funciones` de idioma.ts).
 */
export const MODULOS_PUBLICOS: { id: ModuloPublico; icon: IconName; color: string; imagen: string; funciones: IconName[] }[] = [
  { id: 'academico', icon: 'docente', color: 'subj-turquesa', imagen: 'modulo-academico.jpg', funciones: ['calendario', 'tareas', 'calificaciones', 'alumnos'] },
  { id: 'alumnos', icon: 'alumnos', color: 'subj-azul', imagen: 'modulo-alumnos.jpg', funciones: ['horario', 'check', 'calificaciones', 'qr'] },
  { id: 'asistencia', icon: 'asistencia', color: 'subj-verde', imagen: 'modulo-asistencia.jpg', funciones: ['alumnos', 'calificaciones', 'campana', 'bitacora'] },
  { id: 'administracion', icon: 'estructura', color: 'subj-morado', imagen: 'modulo-administracion.jpg', funciones: ['alumnos', 'estructura', 'ajustes', 'calificaciones'] },
]

export const rutaModulo = (id: ModuloPublico) => `/modulo/${id}`

/** Clases de los botones grandes de acción del inicio («Explorar Plataforma», «Acceder a Demostración»). */
export const BOTON_PUBLICO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold no-underline shadow-lg transition active:scale-[0.98]'
