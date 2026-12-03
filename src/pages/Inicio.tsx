import { useState } from 'react'
import { Link } from 'react-router'
import { Isotipo, Logo } from '../brand/Logo'
import { Icon, type IconName } from '../components/Icon'
import { IdiomaSwitch } from '../components/IdiomaSwitch'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { useIdioma, type Textos } from '../lib/idioma'

type Tarjeta = keyof Textos['inicio']['tarjetas']

/** Las 4 tarjetas de «En 1 plataforma»: ícono y color (pastel de fondo, barra e ícono) de cada una. */
const TARJETAS: { id: Tarjeta; icon: IconName; color: string }[] = [
  { id: 'academico', icon: 'docente', color: 'subj-turquesa' },
  { id: 'alumnos', icon: 'alumnos', color: 'subj-azul' },
  { id: 'asistencia', icon: 'asistencia', color: 'subj-verde' },
  { id: 'administracion', icon: 'estructura', color: 'subj-morado' },
]

const HEROE = `${import.meta.env.BASE_URL}inicio-hero.png`

/**
 * Ilustración del héroe (public/inicio-hero.png, recortada de la captura de Diego sin textos ni botones).
 * Si el archivo falta o no carga, queda un panel provisional con el degradado de la marca y el isotipo.
 */
function IlustracionHeroe({ alt }: { alt: string }) {
  const [falla, setFalla] = useState(false)
  if (falla)
    return (
      <div aria-hidden="true" className="grid h-full w-full place-items-center bg-[linear-gradient(135deg,#101d32_0%,#1769d2_58%,#35c5d9_100%)]" data-heroe-ilustracion="provisional">
        <Isotipo size={110} tone="invertida" />
      </div>
    )
  return <img src={HEROE} alt={alt} onError={() => setFalla(true)} className="h-full w-full object-cover object-[50%_35%]" data-heroe-ilustracion="imagen" />
}

/**
 * Página de inicio pública de edugrid.mx (Mensaje 35, captura de Diego). Solo en el dominio sin escuela y
 * sin sesión; «Iniciar sesión» → /iniciar-sesion, «Explorar Plataforma» → /registro-escuela y
 * «Acceder a Demostración» → /demo.
 */
export function Inicio() {
  const { idioma, t } = useIdioma()
  const I = t.inicio
  const boton = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold no-underline shadow-lg transition active:scale-[0.98]'
  return (
    <div lang={idioma === 'en' ? 'en' : 'es-MX'} className="acceso flex min-h-dvh flex-col bg-bg" data-inicio-publico>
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
            {I.iniciarSesion}
          </Link>
        </div>
      </header>

      <main id="contenido" className="flex-1">
        <section className="relative" aria-labelledby="inicio-titulo">
          <h1 id="inicio-titulo" className="sr-only">{I.titulo}</h1>
          <div className="h-60 w-full overflow-hidden bg-nav sm:h-auto sm:aspect-[1774/444] sm:max-h-[36rem] sm:min-h-80">
            <IlustracionHeroe alt={I.ilustracion} />
          </div>
          <div className="relative z-20 flex flex-col gap-3 bg-nav px-4 py-5 sm:absolute sm:inset-x-0 sm:bottom-12 sm:flex-row sm:justify-center sm:bg-transparent sm:p-0">
            <Link to="/registro-escuela" className={`${boton} bg-[#35c5d9] text-[#101d32] hover:bg-[#5fd3e3]`}>
              {I.explorar}
              <Icon name="flecha" size={20} />
            </Link>
            <Link to="/demo" className={`${boton} border-2 border-white bg-[#101d32] text-white hover:bg-[#1b2d4a]`}>
              <Icon name="reproducir" size={22} />
              {I.demo}
            </Link>
          </div>
        </section>

        <section className="relative z-10 bg-bg sm:-mt-8 sm:rounded-t-[50%_2.5rem]" aria-labelledby="inicio-franja">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:pt-10 sm:pb-14">
            <h2 id="inicio-franja" className="mb-6 flex items-center justify-center gap-4 text-center text-3xl font-extrabold text-heading sm:text-4xl">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-[#0e8fa0] sm:w-24 dark:bg-[#35c5d9]" />
              <span>
                {I.franjaAntes} <span className="text-[#0a7480] dark:text-[#4fd0e0]">{I.franjaResaltado}</span>
              </span>
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-[#0e8fa0] sm:w-24 dark:bg-[#35c5d9]" />
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-inicio-tarjetas>
              {TARJETAS.map((c) => (
                <li key={c.id} className={`${c.color} card-tint flex min-w-0 items-center gap-4 rounded-2xl border p-5 shadow-md`}>
                  <Icon name={c.icon} size={44} className="text-[var(--s-ink)]" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xl font-bold text-heading">{I.tarjetas[c.id]}</h3>
                    <span aria-hidden="true" className="mt-2 block h-1.5 w-full max-w-36 rounded-full bg-[var(--s)]" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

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
    </div>
  )
}
