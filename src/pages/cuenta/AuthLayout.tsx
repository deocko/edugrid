import type { InputHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'
import { Logo } from '../../brand/Logo'
import { LogoAnimado } from '../../brand/LogoAnimado'
import { Icon } from '../../components/Icon'
import { IdiomaSwitch } from '../../components/IdiomaSwitch'
import { ThemeSwitch } from '../../components/ThemeSwitch'
import { useIdioma } from '../../lib/idioma'
import { useTituloPagina } from '../../lib/titulo'
import { BotonAccesibilidadPastilla } from '../../components/BotonAccesibilidad'
import { brandCss, DEFAULT_BRANDING } from '../../lib/branding'
import { useEscuelaDeDireccion } from '../../lib/direccion'
import { MODULOS_PUBLICOS, rutaModulo } from '../../lib/modulosPublicos'
import { ContadorVisitas } from '../publico/ContadorVisitas'

/**
 * Marco de las pantallas sin sesión (iniciar sesión, alta de escuela, invitación…): mobile-first.
 * Celular: encabezado con el color de la escuela y una tarjeta de bordes muy redondeados que se solapa con él.
 * Escritorio (1024 px o más): dos columnas, panel de marca a la izquierda y la tarjeta a la derecha.
 * Con `contador` (páginas legales, no el acceso) el pie lleva el contador de visitas del sitio público (Mensaje 84).
 * Si la app entró por la dirección de una escuela (<subdominio>.edugrid.mx o ?escuela=), usa su logo y sus colores.
 */
export function AuthLayout({ title, subtitle, children, wide = false, contador = false }: { title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean; contador?: boolean }) {
  // Mensaje 62: la pestaña lleva el título de la pantalla (Login lo cambia por «Iniciar sesión»).
  useTituloPagina(title)
  const direccion = useEscuelaDeDireccion()
  const { idioma, t } = useIdioma()
  const escuela = direccion.estado === 'existe' ? direccion : null
  const marca = escuela?.branding ?? DEFAULT_BRANDING
  // Colores de la escuela solo mientras se ve el acceso (ensureContrast cuida el AA del texto blanco).
  const css = brandCss(marca)
  const ancho = wide ? 'max-w-3xl' : 'max-w-lg'

  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso min-h-dvh bg-bg lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" data-acceso>
      {css && <style data-marca-acceso>{css}</style>}
      <header className="relative border-b border-line bg-bg text-heading lg:sticky lg:border-r lg:border-b-0 dark:border-transparent dark:bg-nav dark:text-white lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-center">
        <div className={`mx-auto flex ${ancho} flex-col gap-3 px-4 pt-16 pb-16 sm:pt-8 lg:w-full lg:max-w-xl lg:gap-5 lg:px-12 lg:py-16`}>
          <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-surface px-1.5 shadow-sm ring-1 ring-line lg:top-6 lg:right-6 dark:ring-0" data-tema-acceso>
            <IdiomaSwitch />
            <ThemeSwitch className="" />
            <BotonAccesibilidadPastilla />
          </div>
          {/* Mensaje 62: el logo lleva al inicio (#/) en todas las pantallas. */}
          <Link to="/" className="inline-flex w-fit self-center no-underline" aria-label={t.layout.irAlInicio(escuela?.nombre ?? null)} data-logo-inicio>
            {marca.logo ? (
              // Los logos de escuela suelen venir para fondo blanco: van sobre una placa clara (patrón SchoolLogo).
              <span className="inline-flex items-center rounded-2xl bg-white px-3 py-2 shadow-sm">
                <img src={marca.logo} alt="" className="block h-10 max-w-[12rem] object-contain lg:h-16 lg:max-w-[18rem]" />
              </span>
            ) : (
              <>
                <span className="lg:hidden"><LogoAnimado height={40} lugar="acceso" /></span>
                <span className="hidden lg:inline"><LogoAnimado height={56} lugar="acceso" /></span>
              </>
            )}
          </Link>
          <div className="max-sm:text-center">
            <h1 className="text-2xl font-extrabold text-heading sm:text-3xl dark:text-white lg:text-4xl" data-titulo-acceso>{title}</h1>
            {subtitle && <p className="mt-1.5 text-ink lg:text-lg dark:text-nav-ink">{subtitle}</p>}
          </div>
          <p className="hidden items-center justify-center gap-2 text-center font-semibold text-acento-publico lg:mt-8 lg:flex" data-eslogan>
            <Icon name="escudo" size={18} />
            {t.layout.esloganAcceso}
          </p>
        </div>
      </header>

      <main id="contenido" className="relative -mt-10 px-3 pb-8 sm:px-4 lg:mt-0 lg:flex lg:min-h-dvh lg:flex-col lg:items-center lg:justify-center lg:px-10 lg:py-12">
        <div className={`acceso-tarjeta mx-auto w-full ${ancho} rounded-[1.75rem] border border-line bg-surface p-5 shadow-xl shadow-black/10 sm:p-7`}>
          {children}
        </div>
        <footer className={`mx-auto mt-6 w-full ${ancho} text-center text-xs text-muted`}>
          {/* Mensaje 62: aviso real de la plataforma y términos (el de ejemplo, /privacidad, queda solo en la demo). */}
          {/* Mensaje 73: preguntas frecuentes y módulos de EDUGRID (no en el acceso con la marca de una escuela). */}
          {!escuela && (
            <nav aria-label={t.inicio.pieExplorar} className="flex flex-wrap items-center justify-center gap-x-3" data-pie-explorar>
              <Link to="/preguntas-frecuentes" className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-preguntas>{t.inicio.preguntasTitulo}</Link>
              {MODULOS_PUBLICOS.map((m) => (
                <Link key={m.id} to={rutaModulo(m.id)} className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-modulo={m.id}>
                  {t.inicio.tarjetas[m.id]}
                </Link>
              ))}
            </nav>
          )}
          <nav aria-label={t.inicio.legal} className="flex flex-wrap items-center justify-center gap-x-3" data-pie-acceso>
            <Link to="/precios" className="inline-flex min-h-11 items-center font-semibold text-link underline" data-pie-precios>{t.precios.enlace}</Link>
            <Link to="/aviso-privacidad" className="inline-flex min-h-11 items-center font-semibold text-link underline">{t.layout.avisoPrivacidad}</Link>
            <Link to="/terminos" className="inline-flex min-h-11 items-center font-semibold text-link underline">{t.layout.terminos}</Link>
            <Link to="/accesibilidad" className="inline-flex min-h-11 items-center font-semibold text-link underline">{t.accesibilidad.enlacePie}</Link>
          </nav>
          <p>{t.layout.esloganAcceso}</p>
          <p className="mt-1" data-derechos>{t.inicio.derechos(new Date().getFullYear())}</p>
          {contador && <ContadorVisitas className="mt-1" />}
          {marca.logo && (
            <p className="mt-2 inline-flex items-center gap-1.5" data-by-edugrid>
              by <span className="sr-only">EDUGRID</span>
              <span aria-hidden="true" className="inline-flex"><Logo height={14} tone="auto" /></span>
            </p>
          )}
        </footer>
      </main>
    </div>
  )
}

/** Campo con icono dentro (correo, candado…), etiqueta real fuera. */
export function CampoIcono({ id, icon, ...rest }: { id: string; icon: 'correo' | 'candado' } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Icon name={icon} size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input id={id} {...rest} className="block min-h-12 w-full min-w-0 rounded-2xl border border-[var(--c-control)] bg-surface py-2.5 pr-3 pl-11 text-ink placeholder:text-muted focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary" />
    </div>
  )
}

/** Campo de contraseña con candado y botón de ojo para mostrarla (útil en el celular). */
export function PasswordInput({ id, value, onChange, autoComplete, show, onToggle }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; show: boolean; onToggle: () => void }) {
  const { t } = useIdioma()
  return (
    <div className="relative">
      <Icon name="candado" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        className="block min-h-12 w-full min-w-0 rounded-2xl border border-[var(--c-control)] bg-surface py-2.5 pr-24 pl-11 text-ink placeholder:text-muted focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
      />
      <button
        type="button"
        onClick={onToggle}
        className="absolute top-1/2 right-1.5 inline-flex min-h-9 -translate-y-1/2 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-link hover:bg-info-bg"
        aria-pressed={show}
      >
        <Icon name={show ? 'ojoCerrado' : 'ojo'} size={18} />
        {show ? t.layout.ocultar : t.layout.mostrar}
      </button>
    </div>
  )
}
