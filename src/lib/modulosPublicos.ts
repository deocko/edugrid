import type { IconName } from '../components/Icon'
import type { Textos } from './idioma'

export type ModuloPublico = keyof Textos['inicio']['tarjetas']

/** Una función del módulo: su ruta (/modulo/<id>/<slug>), ícono y captura de la demo en public/funciones/. */
export type FuncionPublica = { slug: string; icon: IconName }

/**
 * Los 4 módulos de «En 1 plataforma» (Mensaje 35) y su página de información (/modulo/:id, Mensaje 36):
 * ícono y color de la tarjeta (`subj-*`), imagen principal en public/, sus 4 funciones (mismo orden que
 * `inicio.modulos.<id>.funciones` de idioma.ts y que los botones dibujados en la imagen) y dónde caen los
 * separadores de la barra de botones de la imagen (en % del ancho), para hacer cada botón clicable.
 */
export const MODULOS_PUBLICOS: { id: ModuloPublico; icon: IconName; color: string; imagen: string; funciones: FuncionPublica[]; separadores: [number, number, number] }[] = [
  {
    id: 'academico', icon: 'docente', color: 'subj-turquesa', imagen: 'modulo-academico.jpg', separadores: [28.5, 48.1, 74.3],
    funciones: [{ slug: 'planeacion', icon: 'calendario' }, { slug: 'tareas', icon: 'tareas' }, { slug: 'calificaciones', icon: 'calificaciones' }, { slug: 'seguimiento', icon: 'alumnos' }],
  },
  {
    id: 'alumnos', icon: 'alumnos', color: 'subj-azul', imagen: 'modulo-alumnos.jpg', separadores: [26.5, 47.3, 73.1],
    funciones: [{ slug: 'horario', icon: 'horario' }, { slug: 'tareas', icon: 'check' }, { slug: 'calificaciones', icon: 'calificaciones' }, { slug: 'credencial-qr', icon: 'qr' }],
  },
  {
    id: 'asistencia', icon: 'asistencia', color: 'subj-verde', imagen: 'modulo-asistencia.jpg', separadores: [28.1, 52.1, 74.3],
    funciones: [{ slug: 'registro', icon: 'alumnos' }, { slug: 'reportes', icon: 'calificaciones' }, { slug: 'alertas', icon: 'campana' }, { slug: 'bitacora', icon: 'bitacora' }],
  },
  {
    id: 'administracion', icon: 'estructura', color: 'subj-morado', imagen: 'modulo-administracion.jpg', separadores: [27.6, 51.4, 74.3],
    funciones: [{ slug: 'usuarios', icon: 'alumnos' }, { slug: 'procesos', icon: 'estructura' }, { slug: 'recursos', icon: 'ajustes' }, { slug: 'reportes', icon: 'calificaciones' }],
  },
]

/** Bordes izquierdo y derecho de la barra de botones dibujada en las imágenes (en % del ancho) y su franja vertical. */
export const BARRA_IMAGEN = { izquierda: 2.6, derecha: 97.7, arriba: 80, alto: 15 }

export const capturaFuncion = (modulo: ModuloPublico, slug: string) => `funciones/${modulo}-${slug}.jpg`
export const rutaFuncion = (modulo: ModuloPublico, slug: string) => `/modulo/${modulo}/${slug}`
export const rutaModulo = (id: ModuloPublico) => `/modulo/${id}`

/** Clases de los botones grandes de acción del inicio («Explorar Plataforma», «Acceder a Demostración»). */
export const BOTON_PUBLICO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold no-underline shadow-lg transition active:scale-[0.98]'
