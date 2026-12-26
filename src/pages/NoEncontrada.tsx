import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { useTituloPagina } from '../lib/titulo'
import { useStore } from '../state/context'
import { EncabezadoPublico, PiePublico } from './publico/MarcoPublico'

/** Contenido de «No encontramos esta página» (Mensaje 62): título, explicación y enlace al inicio (#/). */
function Contenido() {
  const { t } = useIdioma()
  const N = t.noEncontrada
  return (
    <section className="mx-auto grid max-w-xl justify-items-center gap-4 px-4 py-14 text-center sm:py-20" aria-labelledby="no-encontrada-titulo" data-no-encontrada>
      <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-info-bg text-info">
        <Icon name="buscar" size={30} />
      </span>
      <h1 id="no-encontrada-titulo" className="text-3xl font-extrabold text-balance text-heading sm:text-4xl">{N.titulo}</h1>
      <p className="text-ink">{N.texto}</p>
      <Link to="/" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#101d32] px-6 font-bold text-white no-underline shadow-md hover:bg-[#1b2d4a] dark:bg-white dark:text-[#101d32] dark:hover:bg-[#e6ecf4]" data-no-encontrada-inicio>
        <Icon name="izquierda" size={18} />
        {N.volver}
      </Link>
    </section>
  )
}

/**
 * Ruta que no existe (Mensaje 62). Sin sesión, con el encabezado y el pie públicos; con sesión, dentro del
 * marco de la app. En ambos casos el enlace lleva al inicio (#/).
 */
export function NoEncontrada() {
  const { session } = useStore()
  const { idioma, t } = useIdioma()
  useTituloPagina(t.noEncontrada.titulo)
  if (session) return <Contenido />
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso flex min-h-dvh flex-col bg-bg">
      <EncabezadoPublico />
      <main id="contenido" className="flex-1">
        <Contenido />
      </main>
      <PiePublico contador={false} />
    </div>
  )
}
