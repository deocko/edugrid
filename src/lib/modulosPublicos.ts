import type { IconName } from '../components/Icon'
import type { Textos } from './idioma'

export type ModuloPublico = keyof Textos['inicio']['tarjetas']

/** Una función del módulo: su ruta (/modulo/<id>/<slug>), ícono y captura de la demo en public/funciones/. */
export type FuncionPublica = { slug: string; icon: IconName }

/**
 * Los 4 módulos de «En 1 plataforma» (Mensaje 35) y su página de información (/modulo/:id, Mensaje 36):
 * ícono y color de la tarjeta (`subj-*`), imagen principal en public/, sus 4 funciones (mismo orden que
 * `inicio.modulos.<id>.funciones` de idioma.ts), que se muestran en la barra de funciones (BarraFunciones).
 */
export const MODULOS_PUBLICOS: { id: ModuloPublico; icon: IconName; color: string; imagen: string; funciones: FuncionPublica[] }[] = [
  {
    id: 'academico', icon: 'docente', color: 'subj-turquesa', imagen: 'modulo-academico.jpg',
    funciones: [{ slug: 'planeacion', icon: 'calendario' }, { slug: 'tareas', icon: 'tareas' }, { slug: 'calificaciones', icon: 'calificaciones' }, { slug: 'seguimiento', icon: 'alumnos' }],
  },
  {
    id: 'alumnos', icon: 'alumnos', color: 'subj-azul', imagen: 'modulo-alumnos.jpg',
    funciones: [{ slug: 'horario', icon: 'horario' }, { slug: 'tareas', icon: 'check' }, { slug: 'calificaciones', icon: 'calificaciones' }, { slug: 'credencial-qr', icon: 'qr' }],
  },
  {
    id: 'asistencia', icon: 'asistencia', color: 'subj-verde', imagen: 'modulo-asistencia.jpg',
    funciones: [{ slug: 'registro', icon: 'alumnos' }, { slug: 'reportes', icon: 'calificaciones' }, { slug: 'alertas', icon: 'campana' }, { slug: 'bitacora', icon: 'bitacora' }],
  },
  {
    id: 'administracion', icon: 'estructura', color: 'subj-morado', imagen: 'modulo-administracion.jpg',
    funciones: [{ slug: 'usuarios', icon: 'alumnos' }, { slug: 'procesos', icon: 'estructura' }, { slug: 'recursos', icon: 'ajustes' }, { slug: 'reportes', icon: 'calificaciones' }],
  },
]

export const capturaFuncion = (modulo: ModuloPublico, slug: string) => `funciones/${modulo}-${slug}.jpg`
export const rutaFuncion = (modulo: ModuloPublico, slug: string) => `/modulo/${modulo}/${slug}`
export const rutaModulo = (id: ModuloPublico) => `/modulo/${id}`

/** Clases de los botones grandes de acción del inicio («Prueba 30 días gratis», «Acceder a la demostración»). */
export const BOTON_PUBLICO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold no-underline shadow-lg transition active:scale-[0.98]'

/**
 * Imágenes en alta calidad (Mensaje 39): cada imagen de public/ (JPG o PNG, el respaldo) tiene versiones WebP
 * `<nombre>-<ancho>.webp` en estos anchos; el navegador elige con `sizes` la más chica que se vea nítida.
 */
export const ANCHOS_MODULO = [1200, 2250, 4500] as const
export const ANCHOS_HEROE = [1280, 2560, 4344] as const
export const srcsetWebp = (imagen: string, anchos: readonly number[]) =>
  anchos.map((w) => `${import.meta.env.BASE_URL}${imagen.replace(/\.(jpg|png)$/, '')}-${w}.webp ${w}w`).join(', ')
