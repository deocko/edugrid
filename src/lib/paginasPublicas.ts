// Páginas públicas de edugrid.mx con dirección propia para los buscadores (Mensaje 71).
//
// La app navega con HashRouter (#/precios) y Google descarta todo lo que va después de «#». Por eso, al compilar,
// scripts/prerender-inicio.mjs escribe una página real por cada una de estas rutas (dist/precios/index.html…) con
// su <title>, su descripción, su canonical y el HTML de la pantalla ya escrito; public/tema.js manda a quien la abre
// a la misma pantalla de la app (#/precios). El sitemap (public/sitemap.xml) debe listar exactamente estas rutas:
// la compilación falla si no coinciden.
import { DEFINICION_EDUGRID, textosDe } from './idioma'
import type { ModuloPublico } from './modulosPublicos'

export const DOMINIO = 'https://edugrid.mx'

export interface PaginaPublica {
  /** Ruta de la app, sin «#» ni diagonal final: '/precios', '/modulo/academico'. */
  ruta: string
  /** <title> de la página (el mismo que pone useTituloPagina en el navegador). */
  titulo: string
  /** <meta name="description">. Para los módulos, la misma descripción que se ve en el inicio y en su página. */
  descripcion: string
  prioridad: string
  frecuencia: 'weekly' | 'monthly'
}

const es = textosDe('es')
const conMarca = (t: string) => `${t} · EDUGRID`
const MODULOS: ModuloPublico[] = ['academico', 'alumnos', 'asistencia', 'administracion']

export const PAGINAS_PUBLICAS: PaginaPublica[] = [
  // Mensaje 75: la descripción es la definición única, igual que en la página y en los datos estructurados.
  {
    ruta: '/quienes-somos',
    titulo: conMarca(es.quienes.titulo),
    descripcion: DEFINICION_EDUGRID,
    prioridad: '0.8',
    frecuencia: 'monthly',
  },
  {
    ruta: '/precios',
    titulo: conMarca(es.precios.tituloPestana),
    descripcion: 'Precios de EDUGRID con IVA incluido: escalera proporcional por alumno, ejemplos de 50 a 1,000 alumnos, campus virtual, pago anual a 10 mensualidades y Piloto Fundador.',
    prioridad: '0.9',
    frecuencia: 'monthly',
  },
  // Mensaje 61.
  {
    ruta: '/cotizador',
    titulo: conMarca(es.cotizador.titulo),
    descripcion: 'Cotizador de EDUGRID: escribe cuántos alumnos tiene tu escuela y ve la mensualidad y el plan anual con IVA incluido, con o sin campus virtual.',
    prioridad: '0.8',
    frecuencia: 'monthly',
  },
  {
    ruta: '/preguntas-frecuentes',
    titulo: conMarca(es.inicio.preguntasTitulo),
    descripcion: 'Preguntas frecuentes sobre EDUGRID, plataforma mexicana de gestión escolar en línea para escuelas en México, públicas y privadas: qué es, campus virtual, cómo empezar y otros EduGrid.',
    prioridad: '0.7',
    frecuencia: 'monthly',
  },
  ...MODULOS.map(
    (id): PaginaPublica => ({
      ruta: `/modulo/${id}`,
      titulo: conMarca(es.inicio.tarjetas[id]),
      descripcion: es.inicio.modulos[id].descripcion,
      prioridad: '0.8',
      frecuencia: 'monthly',
    }),
  ),
  { ruta: '/terminos', titulo: conMarca(es.legal.terminosTitulo), descripcion: 'Términos y condiciones de uso de la plataforma EDUGRID (borrador pendiente de revisión legal).', prioridad: '0.3', frecuencia: 'monthly' },
  { ruta: '/aviso-privacidad', titulo: conMarca(es.legal.avisoTitulo), descripcion: 'Aviso de privacidad de la plataforma EDUGRID conforme a la LFPDPPP (borrador pendiente de revisión legal).', prioridad: '0.3', frecuencia: 'monthly' },
  { ruta: '/acuerdo-tratamiento-datos', titulo: conMarca(es.legal.acuerdoTitulo), descripcion: 'Acuerdo de Tratamiento de Datos de EDUGRID: la escuela es responsable de los datos y EDUGRID, encargado (borrador).', prioridad: '0.3', frecuencia: 'monthly' },
  { ruta: '/licencia-uso', titulo: conMarca(es.legal.licenciaTitulo), descripcion: 'Texto de la Licencia de Uso de EDUGRID que se emite con folio tras cada pago (borrador).', prioridad: '0.3', frecuencia: 'monthly' },
  { ruta: '/accesibilidad', titulo: conMarca(es.accesibilidad.titulo), descripcion: es.accesibilidad.pagina.intro, prioridad: '0.3', frecuencia: 'monthly' },
]

/** Dirección pública de una página, con diagonal final (así la sirve el hosting como carpeta). */
export const urlPublica = (ruta: string) => `${DOMINIO}${ruta === '/' ? '/' : `${ruta}/`}`

/** Descripción de la página pública con esa ruta (para useDescripcionPagina); null si no es una de ellas. */
export const descripcionPublica = (ruta: string) => PAGINAS_PUBLICAS.find((p) => p.ruta === ruta)?.descripcion ?? null

/**
 * Mensaje 79: preguntas de la página /preguntas-frecuentes con su respuesta completa (la corta del inicio y su
 * ampliación, separadas por un espacio), tal como se leen en la página. scripts/prerender-inicio.mjs las pone en el
 * FAQPage de esa página para que el marcado sea igual al texto visible; el del inicio sigue con la versión corta.
 */
export const preguntasCompletas = () =>
  es.inicio.preguntas.map((p, i) => ({
    pregunta: p.pregunta,
    respuesta: [p.respuesta, es.inicio.preguntasPagina.detalle[i]].filter(Boolean).join(' '),
  }))
