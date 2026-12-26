import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { Isotipo } from '../../brand/Logo'
import { LogoAnimado } from '../../brand/LogoAnimado'
import { Icon } from '../../components/Icon'
import { IdiomaSwitch } from '../../components/IdiomaSwitch'
import { ThemeSwitch } from '../../components/ThemeSwitch'
import { useIdioma } from '../../lib/idioma'
import { BotonAccesibilidadPastilla } from '../../components/BotonAccesibilidad'
import { ContadorVisitas } from './ContadorVisitas'
import { BOTON_PUBLICO, MODULOS_PUBLICOS, rutaModulo } from '../../lib/modulosPublicos'

/**
 * Encabezado de las páginas públicas de edugrid.mx (inicio, Mensaje 35, y páginas de módulo, Mensaje 36):
 * logo, lema, interruptores de idioma y tema y «Iniciar sesión». Al cambiar de página regresa arriba.
 */
export function EncabezadoPublico() {
  const { t } = useIdioma()
  const { pathname, state } = useLocation()
  // Los carruseles (módulos y funciones) navegan con `state.carrusel`: ahí la página se queda donde está.
  const desdeCarrusel = (state as { carrusel?: boolean } | null)?.carrusel === true
  useEffect(() => {
    if (!desdeCarrusel) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de página
  }, [pathname])
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg text-heading shadow-md dark:border-transparent dark:bg-nav dark:text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link to="/" className="order-1 inline-flex shrink-0 no-underline" aria-label="EDUGRID">
          <LogoAnimado height={34} lugar="publico" />
        </Link>
        {/* Celular: logo + «Iniciar sesión» arriba; lema e interruptores en la segunda fila. */}
        <span aria-hidden="true" className="order-3 basis-full sm:hidden" />
        <p className="order-4 min-w-0 flex-1 text-xs font-semibold text-ink sm:order-2 sm:flex-none sm:border-l sm:border-line sm:pl-4 dark:text-nav-ink dark:sm:border-white/30 sm:text-base" data-eslogan>
          {t.layout.esloganAcceso}
        </p>
        <div className="order-5 flex items-center gap-1.5 rounded-full bg-surface px-1.5 shadow-sm ring-1 ring-line sm:order-3 sm:ml-auto dark:ring-0" data-tema-acceso>
          <IdiomaSwitch />
          <ThemeSwitch className="" />
          <BotonAccesibilidadPastilla />
        </div>
        <Link
          to="/iniciar-sesion"
          className="order-2 ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#101d32] bg-[#101d32] px-4 text-sm font-bold whitespace-nowrap text-white no-underline shadow-sm hover:border-[#1b2d4a] hover:bg-[#1b2d4a] sm:order-4 sm:ml-0 dark:border-white/85 dark:hover:bg-[#1b2d4a]"
          data-iniciar-sesion
        >
          <Icon name="persona" size={18} />
          {t.inicio.iniciarSesion}
        </Link>
      </div>
    </header>
  )
}

/**
 * Pie de las páginas públicas: derechos, aviso de privacidad y términos. Mensaje 44: el padding inferior deja
 * libre la esquina del botón flotante de accesibilidad (abajo a la derecha, 1rem + 3.5rem de alto), para que
 * nunca tape los enlaces legales al llegar al final de la página. Mensaje 84: al final, el contador de visitas
 * (la página «No encontramos esta página» lo quita: una dirección que no existe no es una visita).
 */
export function PiePublico({ contador = true }: { contador?: boolean }) {
  const { t } = useIdioma()
  const I = t.inicio
  return (
    <footer className="border-t border-line bg-bg dark:bg-surface" data-pie-publico>
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] text-sm text-muted sm:px-6 lg:flex-row lg:flex-wrap lg:justify-between">
        <span className="flex items-center gap-2">
          <Isotipo size={20} />
          {I.derechos(new Date().getFullYear())}
        </span>
        {/* Mensaje 73: precios, preguntas frecuentes y los módulos, enlazados desde el pie de toda página pública. */}
        <nav aria-label={I.pieExplorar} className="flex flex-wrap justify-center gap-x-4 gap-y-1" data-pie-explorar>
          {/* Mensaje 75: «Quiénes somos», con la definición única de EDUGRID. */}
          <Link to="/quienes-somos" className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-quienes>{I.pieQuienes}</Link>
          <Link to="/precios" className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-precios>{t.precios.enlace}</Link>
          <Link to="/preguntas-frecuentes" className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-preguntas>{I.preguntasTitulo}</Link>
          {MODULOS_PUBLICOS.map((m) => (
            <Link key={m.id} to={rutaModulo(m.id)} className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-modulo={m.id}>
              {I.tarjetas[m.id]}
            </Link>
          ))}
        </nav>
        <nav aria-label={I.legal} className="flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Link to="/aviso-privacidad" className="inline-flex min-h-11 items-center font-semibold text-link underline">{I.avisoPrivacidad}</Link>
          <Link to="/terminos" className="inline-flex min-h-11 items-center font-semibold text-link underline">{I.terminos}</Link>
          <Link to="/accesibilidad" className="inline-flex min-h-11 items-center font-semibold text-link underline">{t.accesibilidad.enlacePie}</Link>
        </nav>
        {contador && <ContadorVisitas className="lg:basis-full" />}
      </div>
    </footer>
  )
}

/** Franja con las 3 acciones del inicio: «Iniciar sesión», «Prueba 30 días gratis» y «Acceder a la demostración». */
export function AccionesPublicas() {
  const { t } = useIdioma()
  const I = t.inicio
  return (
    <section className="bg-bg px-4 py-8 sm:px-6 dark:bg-nav" data-acciones-publicas>
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
        <Link to="/iniciar-sesion" className={`${BOTON_PUBLICO} border-2 border-heading text-heading hover:bg-surface-2 dark:border-white/85 dark:text-white dark:hover:bg-white/10`}>
          <Icon name="persona" size={20} />
          {I.iniciarSesion}
        </Link>
        <Link to="/registro-escuela" className={`${BOTON_PUBLICO} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`}>
          {I.explorar}
          <Icon name="flecha" size={20} />
        </Link>
        <Link to="/demo" className={`${BOTON_PUBLICO} border-2 border-[#101d32] bg-[#101d32] text-white hover:bg-[#1b2d4a] dark:border-white`}>
          <Icon name="reproducir" size={22} />
          {I.demo}
        </Link>
      </div>
    </section>
  )
}
