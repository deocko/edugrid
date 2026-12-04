import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { Isotipo, Logo } from '../../brand/Logo'
import { Icon } from '../../components/Icon'
import { IdiomaSwitch } from '../../components/IdiomaSwitch'
import { ThemeSwitch } from '../../components/ThemeSwitch'
import { useIdioma } from '../../lib/idioma'
import { BOTON_PUBLICO } from '../../lib/modulosPublicos'

/**
 * Encabezado de las páginas públicas de edugrid.mx (inicio, Mensaje 35, y páginas de módulo, Mensaje 36):
 * logo, lema, interruptores de idioma y tema y «Iniciar sesión». Al cambiar de página regresa arriba.
 */
export function EncabezadoPublico() {
  const { t } = useIdioma()
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])
  return (
    <header className="sticky top-0 z-30 bg-nav text-white shadow-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link to="/" className="order-1 inline-flex shrink-0 no-underline" aria-label="EDUGRID">
          <Logo height={34} tone="invertida" />
        </Link>
        {/* Celular: logo + «Iniciar sesión» arriba; lema e interruptores en la segunda fila. */}
        <span aria-hidden="true" className="order-3 basis-full sm:hidden" />
        <p className="order-4 min-w-0 flex-1 text-xs font-semibold text-nav-ink sm:order-2 sm:flex-none sm:border-l sm:border-white/30 sm:pl-4 sm:text-base" data-eslogan>
          {t.layout.esloganAcceso}
        </p>
        <div className="order-5 flex items-center gap-1.5 rounded-full bg-surface px-1.5 shadow-sm sm:order-3 sm:ml-auto" data-tema-acceso>
          <IdiomaSwitch />
          <ThemeSwitch className="" />
        </div>
        <Link
          to="/iniciar-sesion"
          className="order-2 ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-white/85 px-4 text-sm font-bold whitespace-nowrap text-white no-underline hover:bg-white/10 sm:order-4 sm:ml-0"
        >
          <Icon name="persona" size={18} />
          {t.inicio.iniciarSesion}
        </Link>
      </div>
    </header>
  )
}

/** Pie de las páginas públicas: derechos, aviso de privacidad y términos. */
export function PiePublico() {
  const { t } = useIdioma()
  const I = t.inicio
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 py-5 text-sm text-muted sm:flex-row sm:justify-between sm:px-6">
        <span className="flex items-center gap-2">
          <Isotipo size={20} />
          {I.derechos(new Date().getFullYear())}
        </span>
        <nav aria-label={I.legal} className="flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Link to="/aviso-privacidad" className="inline-flex min-h-11 items-center font-semibold text-link underline">{I.avisoPrivacidad}</Link>
          <Link to="/terminos" className="inline-flex min-h-11 items-center font-semibold text-link underline">{I.terminos}</Link>
        </nav>
      </div>
    </footer>
  )
}

/** Franja con las 3 acciones del inicio: «Iniciar sesión», «Explorar Plataforma» y «Acceder a Demostración». */
export function AccionesPublicas() {
  const { t } = useIdioma()
  const I = t.inicio
  return (
    <section className="bg-nav px-4 py-8 sm:px-6" data-acciones-publicas>
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
        <Link to="/iniciar-sesion" className={`${BOTON_PUBLICO} border-2 border-white/85 text-white hover:bg-white/10`}>
          <Icon name="persona" size={20} />
          {I.iniciarSesion}
        </Link>
        <Link to="/registro-escuela" className={`${BOTON_PUBLICO} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`}>
          {I.explorar}
          <Icon name="flecha" size={20} />
        </Link>
        <Link to="/demo" className={`${BOTON_PUBLICO} border-2 border-white bg-[#101d32] text-white hover:bg-[#1b2d4a]`}>
          <Icon name="reproducir" size={22} />
          {I.demo}
        </Link>
      </div>
    </section>
  )
}
