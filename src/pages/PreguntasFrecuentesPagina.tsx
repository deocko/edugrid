import { useIdioma } from '../lib/idioma'
import { descripcionPublica } from '../lib/paginasPublicas'
import { useDescripcionPagina, useTituloPagina } from '../lib/titulo'
import { AccionesPublicas, EncabezadoPublico, PiePublico } from './publico/MarcoPublico'
import { PreguntasFrecuentes } from './publico/PreguntasFrecuentes'

/** Mensaje 73: las preguntas frecuentes con dirección propia (/preguntas-frecuentes), enlazadas desde el pie.
 *  Mensaje 79: versión completa (introducción y respuestas ampliadas), distinta de la sección corta del inicio. */
export function PreguntasFrecuentesPagina() {
  const { t } = useIdioma()
  useTituloPagina(t.inicio.preguntasTitulo)
  useDescripcionPagina(descripcionPublica('/preguntas-frecuentes'))
  return (
    <div className="flex min-h-dvh flex-col bg-bg" data-pagina-preguntas>
      <EncabezadoPublico />
      <main id="contenido" className="flex-1">
        <PreguntasFrecuentes titulo="h1" completa />
        <AccionesPublicas />
      </main>
      <PiePublico />
    </div>
  )
}
