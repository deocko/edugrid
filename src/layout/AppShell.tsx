import { BannerSuscripcion } from '../components/BannerSuscripcion'
import { BannerCampusPrueba } from '../components/BannerCampusPrueba'
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cuentaApi } from '../data/cuenta'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { Avatar, LoadingState } from '../components/ui'
import { InstalarApp } from '../components/InstalarApp'
import { ErrorPantalla } from '../components/ErrorPantalla'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { IdiomaSwitch } from '../components/IdiomaSwitch'
import { BotonAccesibilidad } from '../components/BotonAccesibilidad'
import { useIdioma } from '../lib/idioma'
import { perezosa } from '../lib/perezosa'
import { PERFIL_DE_ROL } from '../data/cuentaTipos'
import { ROLE_LABEL } from '../lib/permissions'
import { userKey, visibleAnnouncements } from '../lib/scope'
import { useApp } from '../state/context'
import { barraDe, esRutaActiva, homeFor, hubFor, inHub, moduleForPath, navFor, navGroupsFor } from './nav'
import { rutaSuperior } from '../lib/destinos'
import { fijarNavegacion, lugarActual, recordarPara, useAtrasCierra, useDesplazamiento } from '../lib/regreso'
import { useTituloPagina } from '../lib/titulo'
import { MenuAgrupado } from './MenuAgrupado'
import { MenuSencillo } from './MenuSencillo'
import { SalirModoSencillo, VistaSeccion } from './VistaSeccion'
import { useCierraDesde } from '../lib/useCierraDesde'
import { useModoSencillo } from '../lib/modoSencillo'
import { BOTON_BARRA } from './botonBarra'
import { BuscadorGlobal } from './BuscadorGlobal'
import { guardarCompacto, leerCompacto } from '../lib/preferenciasMenu'
import { myThreads, unreadIn } from '../lib/chat'
import { Logo } from '../brand/Logo'
import { ByEdugrid, LogoMenu, SchoolLogo } from '../brand/SchoolBrand'
import { brandingOf } from '../lib/branding'
import { profileOf } from '../lib/profile'
import { appearanceOf, cardColorFor } from '../lib/appearance'

// Mensaje 96: la ventana de entrega llega después del panel; si una tarea ya la pidió, se abre al llegar.
const DialogoEntregaGlobal = perezosa(() => import('../components/EntregaTarea'), 'DialogoEntregaGlobal')

/**
 * Botón de la barra inferior: solo ícono, o ícono y nombre dentro de una cápsula en contraste si es la sección activa
 * (Mensaje 103, `capsula-activa` en index.css). Sin transición de color.
 */
const pillClass = (active: boolean) =>
  `relative flex h-11 items-center justify-center rounded-full no-underline [-webkit-tap-highlight-color:transparent] min-[400px]:h-12 ${
    active ? 'pr-3.5 pl-3 capsula-activa min-[400px]:pr-4 [&_svg]:stroke-[2.5]' : 'w-11 text-muted hover:text-heading min-[400px]:w-12'
  }`

/** Mensaje 88: botón de la barra en modo sencillo, con su nombre siempre a la vista. Lo activo lleva la misma cápsula
 *  (Mensaje 103), que lo distingue por forma y no solo por color. */
const botonSencillo = (active: boolean) =>
  `relative flex flex-col items-center justify-center rounded-3xl px-1 py-1 text-center text-sm leading-tight font-bold no-underline [-webkit-tap-highlight-color:transparent] ${active ? 'capsula-activa [&_svg]:stroke-[2.5]' : 'text-muted hover:text-heading'}`

/** Nombre en la barra inferior; `narrow` es el que se ve en celulares angostos. */
interface BarName {
  label: string
  narrow?: string
}

/**
 * «Configuración» no cabe en celulares angostos: ahí se ve «Ajustes» (el lector de pantalla sigue diciendo
 * «Configuración»). Mensaje 27: el nombre angosto sale del diccionario (en inglés, «Settings» cabe tal cual).
 */
function BarWord({ label, narrow }: BarName) {
  if (!narrow || narrow === label) return <>{label}</>
  return (
    <>
      <span aria-hidden="true" className="min-[400px]:hidden">{narrow}</span>
      <span className="sr-only min-[400px]:not-sr-only">{label}</span>
    </>
  )
}

/**
 * Ícono, nombre y contador del botón activo, centrados en su cápsula. Todos los nombres de la barra se apilan en la misma
 * celda (los demás, invisibles y con el hueco del ícono), así la cápsula mide siempre lo que pide el nombre más largo.
 */
function ActiveContent({ icon, name, all, children }: { icon: IconName; name: BarName; all: BarName[]; children?: ReactNode }) {
  return (
    <span className="grid text-[13px] font-bold whitespace-nowrap min-[400px]:text-sm">
      {all.map((l) => (
        <span key={l.label} aria-hidden="true" className="invisible col-start-1 row-start-1 pl-7">
          <BarWord {...l} />
        </span>
      ))}
      <span className="relative col-start-1 row-start-1 flex items-center gap-1.5 justify-self-center">
        <Icon name={icon} size={22} />
        <span>
          <BarWord {...name} />
        </span>
        {children}
      </span>
    </span>
  )
}

/** Contador de avisos sin leer sobre el ícono, también en la sección activa. */
function NavCount({ n, active, sencillo }: { n: number; active: boolean; sencillo: boolean }) {
  const { t } = useIdioma()
  return (
    <span className={`absolute min-w-4 rounded-full contador-barra px-1 text-center text-[10px] leading-4 font-bold ${sencillo ? 'top-0 left-1/2 ml-2' : active ? '-top-3 left-4' : 'top-0.5 right-0.5'}`}><span aria-hidden="true">{n}</span><span className="sr-only">, {t.panel.sinLeer(n)}</span></span>
  )
}

export function AppShell() {
  const { session, db, logout, esDemo, cuenta, actualizarCuenta } = useApp()
  const location = useLocation()
  // Mensaje 27: el marco sigue el idioma elegido en acceso (misma clave edugrid.idioma) y se cambia aquí mismo.
  const { t } = useIdioma()
  const tx = t.panel
  // D9: con cuenta real, al cambiar de pantalla se revisa la sesión (una consulta a la vez). Si a la
  // persona le quitaron el rol, el servidor responde 401 y la app sale; si le cambiaron el rol,
  // el menú se actualiza sin recargar.
  const revisando = useRef(false)
  const token = cuenta?.token
  useEffect(() => {
    if (!token || revisando.current) return
    revisando.current = true
    cuentaApi
      .sesion(token)
      .then(actualizarCuenta, () => undefined)
      .finally(() => (revisando.current = false))
  }, [location.pathname, token, actualizarCuenta])
  // Mensaje 86: lo recordado de cada pantalla es de quien tiene la sesión.
  recordarPara(userKey(session))
  const inicio = homeFor(session)
  // Al abrir una pantalla se empieza arriba; al regresar, donde estaba.
  useDesplazamiento()
  const navigate = useNavigate()
  // Las notificaciones push abren su liga con el enrutador, para poder regresar.
  useEffect(() => {
    fijarNavegacion((liga) => void navigate(liga))
    return () => fijarNavegacion(null)
  }, [navigate])
  // App instalada abierta directo en un detalle (por una notificación): se ponen antes el inicio y su sección, para
  // que el gesto de atrás no cierre la app.
  const sembrado = useRef(false)
  useEffect(() => {
    if (sembrado.current) return
    sembrado.current = true
    if (lugarActual() !== 0 || location.pathname === inicio || !window.matchMedia('(display-mode: standalone)').matches) return
    const superior = rutaSuperior(session, location.pathname)
    void navigate(inicio, { replace: true })
    if (superior !== inicio) void navigate(superior)
    void navigate(`${location.pathname}${location.search}`)
  }, [inicio, location.pathname, location.search, navigate, session])
  const items = navFor(session, tx)
  const groups = navGroupsFor(session, tx)
  const moduleName = moduleForPath(location.pathname)
  // Mensaje 62: la pestaña dice en qué página está (la opción del menú que más se parece a la ruta).
  const paginaActual = items.filter((i) => esRutaActiva(i, location.pathname)).sort((a, b) => b.to.length - a.to.length)[0]?.label ?? moduleName
  useTituloPagina(paginaActual)
  const usuario = userKey(session)
  const unread = visibleAnnouncements(db, session).filter((a) => !db.receipts.some((r) => r.announcementId === a.id && r.userKey === usuario)).length
  const notes = db.notifications.filter((n) => n.userKey === usuario && !n.readAt).length
  // Mensaje 32: mensajes del chat sin leer (docente y familia) junto a «Chat», como el contador de avisos.
  const chatSinLeer = session.role === 'docente' || session.role === 'familia' ? myThreads(db, session).reduce((n, th) => n + unreadIn(db, th.id, usuario), 0) : 0
  const contadores: Partial<Record<string, number>> = {
    ...(session.role !== 'admin' && unread > 0 ? { '/avisos': unread } : {}),
    ...(chatSinLeer > 0 ? { [`/${session.role}/chat`]: chatSinLeer } : {}),
  }
  // Mensaje 32: accesos rápidos de la barra inferior por perfil; lo demás, en «Más»/«Configuración» y en el menú deslizable.
  // Mensaje 88: en modo sencillo, la barra y los menús se quedan con lo esencial (mismas rutas y permisos).
  const { sencillo } = useModoSencillo()
  const primary = barraDe(session, sencillo, tx)
  const Menu = sencillo ? MenuSencillo : MenuAgrupado
  // La letra y el alto de los botones crecen con esta clase (index.css); fuera de la app no existe.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('modo-sencillo', sencillo)
    return () => document.documentElement.classList.remove('modo-sencillo')
  }, [sencillo])
  // Lo dice el lector de pantalla al cambiar (no al entrar).
  const [modoAntes, setModoAntes] = useState({ usuario: userKey(session), sencillo, anuncio: '' })
  if (modoAntes.usuario !== userKey(session)) setModoAntes({ usuario: userKey(session), sencillo, anuncio: '' })
  else if (modoAntes.sencillo !== sencillo) setModoAntes({ usuario: modoAntes.usuario, sencillo, anuncio: sencillo ? tx.sencillo.activado : tx.sencillo.desactivado })
  const rest = items.filter((i) => !primary.includes(i))
  const enBarraRuta = (to: string) => sencillo && primary.some((i) => i.to === to)
  const enBarra = primary.some((i) => esRutaActiva(i, location.pathname))
  // Pendientes que no tienen botón en la barra inferior: se avisan en el botón del menú deslizable.
  const pendientesFuera = Object.entries(contadores).reduce((n, [to, c]) => n + (primary.some((i) => i.to === to) ? 0 : (c ?? 0)), 0)
  // Modo compacto de la barra lateral (solo íconos), recordado por usuario en este navegador.
  const [pref, setPref] = useState(() => ({ usuario, compacto: leerCompacto(usuario) }))
  if (pref.usuario !== usuario) setPref({ usuario, compacto: leerCompacto(usuario) })
  const compacto = pref.compacto && !sencillo
  const alternarCompacto = () => {
    guardarCompacto(usuario, !compacto)
    setPref({ usuario, compacto: !compacto })
  }
  const cajon = useRef<HTMLDialogElement>(null)
  const botonCajon = useRef<HTMLButtonElement>(null)
  const [cajonAbierto, setCajonAbierto] = useState(false)
  const cerrarCajon = () => cajon.current?.close()
  useAtrasCierra(cajonAbierto, cerrarCajon)
  // Mensaje 98: al girar la tableta se queda solo el menú lateral; abierto sin verse, el deslizable bloquearía la pantalla.
  useCierraDesde('(min-width: 64rem)', cerrarCajon)
  const hub = hubFor(session, tx)
  const hubName: BarName = { label: hub.label, narrow: hub.short }
  const barLabels: BarName[] = [...primary.map((it) => ({ label: it.short ?? it.label })), ...(rest.length ? [hubName] : [])]
  const me = profileOf(db, session)
  // Perfiles fijos (Docente, Familia, Alumno y la dirección sin puesto) desde el diccionario; los puestos y los roles
  // del personal son datos de la escuela y no se traducen.
  const rolEtiqueta = me.roleLabel !== ROLE_LABEL[session.role] ? me.roleLabel : session.role === 'admin' ? tx.rolDireccion : t.perfiles.nombre[PERFIL_DE_ROL[session.role]]
  const onProfile = location.pathname === '/perfil'
  const marcaMenu = { logo: brandingOf(db.meta).logo, nombre: db.meta.school.name }
  const cardColor = cardColorFor(appearanceOf(db.meta), location.pathname)

  return (
    <div data-marco className={`min-h-dvh lg:grid ${compacto ? 'lg:grid-cols-[76px_1fr]' : 'lg:grid-cols-[264px_1fr]'}`} data-menu-compacto={compacto ? '' : undefined}>
      {/* El «#» es la dirección de la pantalla: el salto mueve el foco, no la liga. */}
      <a
        href="#contenido"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('contenido')?.focus()
        }}
        className="sr-only z-50 rounded bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {tx.saltarContenido}
      </a>
      {/* Barra lateral (escritorio): menú agrupado del Mensaje 32, con modo compacto (solo íconos).
          Mensaje 95: `zona-menu` y los tonos `menu-*` siguen la opción de la escuela (menuColor.ts). */}
      <aside className="sticky top-0 z-40 hidden h-dvh zona-menu flex-col border-r border-menu-line bg-menu text-menu-ink lg:flex" aria-label={tx.navegacion}>
        {compacto ? (
          <div className="flex justify-center px-2 pt-4 pb-3">
            <button type="button" onClick={alternarCompacto} className="group/tip relative inline-flex size-12 items-center justify-center rounded-xl text-menu-ink hover:bg-menu-hover hover:text-menu-strong" aria-label={tx.menuUi.expandir} aria-pressed={false} data-alternar-compacto>
              <Icon name="expandirMenu" size={22} />
            </button>
          </div>
        ) : (
          <div className="px-5 pt-5 pb-4">
            {/* Logo centrado en el bloque (Mensaje 34); el botón de contraer va en la esquina sin moverlo. */}
            <div className="relative flex justify-center">
              <Link to="/" aria-label={tx.irAlInicio} className="inline-flex no-underline" data-logo-inicio><LogoMenu height={34} {...marcaMenu} /></Link>
              <button type="button" onClick={alternarCompacto} hidden={sencillo} className="absolute -top-1 -right-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-menu-ink hover:bg-menu-hover hover:text-menu-strong" aria-label={tx.menuUi.contraer} aria-pressed={false} data-alternar-compacto>
                <Icon name="contraerMenu" />
              </button>
            </div>
            <p className="mt-3 text-sm font-semibold text-menu-strong">{db.meta.school.name}</p>
            {brandingOf(db.meta).logo ? <ByEdugrid enMenu className="mt-1" /> : <p className="text-xs text-menu-ink">{t.layout.eslogan}</p>}
          </div>
        )}
        <nav className={`flex-1 px-3 ${compacto ? 'overflow-visible' : 'overflow-y-auto pb-3'}`} aria-label={tx.navegacion}>
          <Menu groups={groups} usuario={usuario} idBase="lateral" compacto={compacto} contadores={contadores} />
        </nav>
        {compacto ? (
          <div className="flex justify-center border-t border-menu-line p-3">
            <Link to="/perfil" aria-label={tx.miPerfil(me.name)} aria-current={onProfile ? 'page' : undefined} className={`inline-flex rounded-full p-0.5 ${onProfile ? 'ring-2 ring-menu-strong' : 'hover:ring-2 hover:ring-menu-control'}`}>
              <Avatar name={me.name} src={me.avatar} size={40} />
            </Link>
          </div>
        ) : (
        <div className="border-t border-menu-line p-3">
          <SalirModoSencillo enMenu className="mb-2 flex w-full" />
          <Link
            to="/perfil"
            aria-current={onProfile ? 'page' : undefined}
            className={`group flex items-center gap-3 rounded-2xl p-2 no-underline ${onProfile ? 'bg-primary text-nav-active' : 'text-menu-strong hover:bg-menu-hover'}`}
          >
            <Avatar name={me.name} src={me.avatar} size={42} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-sm font-semibold break-words">{me.name}</span>
              <span className={`block text-xs ${onProfile ? 'text-nav-active' : 'text-menu-ink'}`} data-rol-lateral>{rolEtiqueta}</span>
              <span className={`mt-0.5 block text-xs font-semibold ${onProfile ? 'text-nav-active' : 'text-menu-ink underline'}`}>{tx.editarPerfil}</span>
            </span>
            <Icon name="ajustes" size={18} className={onProfile ? '' : 'text-menu-ink group-hover:text-menu-strong'} />
          </Link>
          <p className="mt-2 px-2 text-xs text-menu-ink">
            <Link to="/privacidad" className="font-semibold text-menu-ink underline">{esDemo ? tx.avisoEjemplo : tx.avisoPrivacidad}</Link>{esDemo ? tx.demoFicticios : ''}
          </p>
        </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/95 dark:bg-surface/95 backdrop-blur no-print">
          {/* Mensaje 89: sin franjas arriba. El aviso de la demo está al pie y «Campus virtual», en «Más»/«Configuración». */}
          <div className="mx-auto flex w-full tope-contenido items-center gap-0 px-2 py-2 min-[400px]:gap-1 min-[400px]:px-3 sm:gap-1.5 sm:margen-lateral">
            {/* Mensaje 32: menú deslizable del celular y la tableta, con los mismos grupos que la barra lateral */}
            <button
              ref={botonCajon}
              type="button"
              onClick={() => {
                cajon.current?.showModal()
                setCajonAbierto(true)
              }}
              className={`${BOTON_BARRA} relative inline-flex lg:hidden`}
              aria-label={pendientesFuera > 0 ? `${tx.menuUi.abrir}, ${tx.sinLeer(pendientesFuera)}` : tx.menuUi.abrir}
              aria-haspopup="dialog"
              data-abrir-menu
            >
              <Icon name="menu" />
              {pendientesFuera > 0 && <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-primary ring-2 ring-surface" />}
            </button>
            <span className="shrink-0 lg:hidden">
              <Link to="/" aria-label={tx.irAlInicio} className="inline-flex no-underline" data-logo-inicio><SchoolLogo height={28} /></Link>
            </span>
            {/* Buscador global con filtros (escritorio y tableta: campo; celular: lupa) */}
            {/* Mensaje 48: con solo campus no hay nada de gestión que buscar. */}
            {session.producto !== 'campus' ? <BuscadorGlobal /> : <span className="flex-1" aria-hidden="true" />}
            <div className="ml-auto flex items-center gap-0 min-[400px]:gap-1 sm:gap-1.5">
              <SalirModoSencillo className="hidden sm:inline-flex lg:hidden" />
              <Link to="/notificaciones" className={`${BOTON_BARRA} relative inline-flex`} aria-label={notes > 0 ? tx.notificacionesSinLeer(notes) : tx.notificaciones}>
                <Icon name="campana" />
                {notes > 0 && <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-bold text-on-primary">{notes}</span>}
              </Link>
              {/* Mensaje 50: accesibilidad como ícono del encabezado (el flotante solo está en páginas públicas). Para que
                  quepa en el celular, «Salir» se queda en el menú deslizable debajo de 640 px. */}
              {/* Mensaje 88: en modo sencillo, debajo de 1024 px quedan menú, buscar, campana y accesibilidad; lo demás, en el menú. */}
              <BotonAccesibilidad variante="barra" />
              <span className={`${sencillo ? 'hidden lg:inline-flex' : 'inline-flex'} h-11 items-center rounded-xl px-1`}>
                <IdiomaSwitch />
              </span>
              <span className={`hidden h-11 items-center rounded-xl px-1 ${sencillo ? 'lg:inline-flex' : 'sm:inline-flex'}`}>
                <ThemeSwitch label={tx.modoOscuro} className="" />
              </span>
              <Link to="/perfil" aria-label={tx.miPerfil(me.name)} className={`${BOTON_BARRA} hidden ${sencillo ? 'lg:inline-flex' : 'sm:inline-flex'}`}>
                <Avatar name={me.name} src={me.avatar} size={28} />
                <span className="hidden max-w-[13rem] text-left leading-tight xl:block">
                  <span className="block truncate text-sm font-semibold text-heading" data-vista-previa="">{me.name}</span>
                  <span className="block truncate text-xs text-muted" data-rol-encabezado>{rolEtiqueta}</span>
                </span>
              </Link>
              <button type="button" onClick={logout} className={`${BOTON_BARRA} hidden text-sm font-semibold ${sencillo ? 'lg:inline-flex' : 'sm:inline-flex'}`} aria-label={esDemo ? tx.salirDemo : tx.cerrarSesion} data-salir-encabezado>
                <Icon name="salir" />
                <span className="hidden md:inline">{tx.salir}</span>
              </button>
            </div>
          </div>
        </header>

        <main id="contenido" tabIndex={-1} className={`outline-none ${sencillo ? '' : cardColor ? `subj-${cardColor}` : 'tarjetas-blancas'} mx-auto w-full tope-contenido flex-1 margen-lateral pt-4 pb-28 lg:pb-10`} key={location.pathname}>
          <p role="status" className="sr-only">{modoAntes.anuncio}</p>
          {/* Mensaje 94: el módulo ya no se ve, porque la tarjeta de abajo dice dónde está; se queda para el lector de pantalla. */}
          {moduleName && (
            <p className="sr-only" data-modulo>
              {moduleName}
            </p>
          )}
          <VistaSeccion>
          <BannerSuscripcion />
          <BannerCampusPrueba />
          {/* Mensaje 72: cada pantalla se descarga al abrirla; el marco de la app no desaparece mientras llega. */}
          <ErrorPantalla ruta={location.pathname}>
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </ErrorPantalla>
          </VistaSeccion>
          {/* Mensaje 106: ya no hay renglón arriba de la tarjeta; en el celular la salida va al terminar la pantalla (y en el menú). */}
          <SalirModoSencillo className="mt-6 flex w-full justify-center sm:hidden" />
          <p className="mt-8 text-center text-sm text-muted lg:hidden" data-aviso-pie>
            {esDemo ? tx.pieDemo : ''}
            <Link to="/privacidad" className="font-semibold whitespace-nowrap text-link underline">
              {esDemo ? tx.avisoEjemplo : tx.avisoPrivacidad}
            </Link>
            {' · '}
            <Link to="/accesibilidad" className="font-semibold whitespace-nowrap text-link underline">
              {t.accesibilidad.enlacePie}
            </Link>
          </p>
          {/* Logo de EDUGRID fijo: no cambia con la marca de la escuela */}
          <div className="mt-3 flex justify-center lg:hidden" data-edugrid-footer>
            <Logo height={22} tone="auto" />
          </div>
        </main>
        <footer className="mx-auto hidden w-full tope-contenido margen-lateral pb-6 text-sm text-muted lg:block" data-aviso-pie>
          <span className="block">{brandingOf(db.meta).logo || !esDemo ? db.meta.school.name : tx.pieEdugrid}{esDemo ? tx.pieDemoLargo : ''}</span>
          <span className="mt-1 block">
            <Link to="/privacidad" className="font-semibold text-link underline">{esDemo ? tx.avisoEjemplo : tx.avisoPrivacidad}</Link>
            {' · '}
            <Link to="/accesibilidad" className="font-semibold text-link underline">{t.accesibilidad.enlacePie}</Link>
          </span>
          {/* Logo de EDUGRID fijo: no cambia con la marca de la escuela */}
          <span className="mt-2 flex" data-edugrid-footer>
            <Logo height={20} tone="auto" />
          </span>
        </footer>
      </div>

      {/* Mensaje 32: menú deslizable (celular y tableta). Mismos grupos y acordeón que la barra lateral. */}
      <dialog
        ref={cajon}
        aria-label={tx.navegacion}
        onClick={(e) => e.target === e.currentTarget && cerrarCajon()}
        onClose={() => {
          setCajonAbierto(false)
          botonCajon.current?.focus()
        }}
        className="zona-menu m-0 h-dvh max-h-none w-[min(86vw,20rem)] max-w-none overflow-hidden bg-menu p-0 text-menu-ink backdrop:bg-navy/55 lg:hidden"
        data-menu-cajon
      >
        <div className="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          <div className="flex items-start gap-2 px-4 pt-4 pb-3">
            <span className="min-w-0 flex-1">
              <Link to="/" onClick={cerrarCajon} aria-label={tx.irAlInicio} className="inline-flex no-underline" data-logo-inicio><LogoMenu height={30} {...marcaMenu} /></Link>
              <span className="mt-2 block text-sm font-semibold text-menu-strong">{db.meta.school.name}</span>
            </span>
            <button type="button" onClick={cerrarCajon} className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-menu-ink hover:bg-menu-hover hover:text-menu-strong" aria-label={tx.menuUi.cerrar}>
              <Icon name="cerrar" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label={tx.navegacion}>
            <Menu groups={groups} usuario={usuario} idBase="cajon" contadores={contadores} alNavegar={cerrarCajon} />
          </nav>
          <div className="space-y-2 border-t border-menu-line p-3">
            <SalirModoSencillo enMenu className="flex w-full" alSalir={cerrarCajon} />
            <Link to="/perfil" onClick={cerrarCajon} aria-current={onProfile ? 'page' : undefined} className={`flex items-center gap-3 rounded-2xl p-2 no-underline ${onProfile ? 'bg-primary text-nav-active' : 'text-menu-strong hover:bg-menu-hover'}`}>
              <Avatar name={me.name} src={me.avatar} size={38} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm font-semibold">{me.name}</span>
                <span className={`block truncate text-xs ${onProfile ? 'text-nav-active' : 'text-menu-ink'}`}>{rolEtiqueta}</span>
              </span>
            </Link>
            <div className="flex items-center gap-2">
              {/* Dentro de `zona-menu`, la superficie es la del menú: los interruptores van en el mismo sólido. */}
              <span className={`inline-flex h-11 items-center rounded-xl bg-surface px-2 ${sencillo ? '' : 'sm:hidden'}`}>
                <ThemeSwitch label={tx.modoOscuro} className="" />
              </span>
              {sencillo && (
                <span className="inline-flex items-center rounded-xl bg-surface px-2">
                  <IdiomaSwitch />
                </span>
              )}
              <button type="button" onClick={logout} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-menu-strong ring-1 ring-menu-control hover:bg-menu-hover" aria-label={esDemo ? tx.salirDemo : tx.cerrarSesion} data-salir-menu>
                <Icon name="salir" />
                {tx.salir}
              </button>
            </div>
            <p className="px-1 text-xs text-menu-ink">
              <Link to="/privacidad" onClick={cerrarCajon} className="font-semibold text-menu-ink underline">{esDemo ? tx.avisoEjemplo : tx.avisoPrivacidad}</Link>{esDemo ? tx.demoFicticios : ''}
            </p>
          </div>
        </div>
      </dialog>

      {/* Mensaje 41: pantalla de entrega de tareas (alumna o alumno, y familia) */}
      {(session.role === 'alumno' || session.role === 'familia') && (
        <Suspense fallback={null}>
          <DialogoEntregaGlobal />
        </Suspense>
      )}

      {/* Mensaje 25: burbuja para instalar la app (solo móvil, después de entrar) */}
      <InstalarApp />

      {/* Navegación inferior (móvil y tableta): barra flotante de íconos; la sección activa muestra su nombre.
          Mensaje 87: un solo color opaco, igual en todas las secciones y perfiles.
          Mensaje 103: la opción activa va en una cápsula en contraste, sin mover la barra ni los demás íconos.
          Mensaje 97: ese color contrasta con el tema o es el que elige la escuela (`zona-barra`, menuColor.ts). */}
      <nav data-barra-inferior className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] min-[360px]:px-3 lg:hidden no-print" aria-label={tx.navegacion}>
        {/* En modo sencillo un nombre puede ocupar dos renglones (letra ancha del teléfono): todos los botones igualan su alto. */}
        <ul className={`zona-barra pointer-events-auto mx-auto flex max-w-md ${sencillo ? 'items-stretch' : 'items-center'} justify-between gap-0.5 rounded-full sm:max-w-xl border border-line bg-surface p-1.5 shadow-[0_8px_30px_rgb(16_29_50/0.18)] dark:shadow-[0_8px_30px_rgb(0_0_0/0.5)]`}>
          {primary.map((it) => {
            const n = contadores[it.to] ?? 0
            const contador = (active: boolean) => n > 0 && <NavCount n={n} active={active} sencillo={sencillo} />
            return (
            <li key={it.to} className={sencillo ? 'grid min-w-0 flex-1' : 'flex justify-center has-[[aria-current=page]]:min-w-0'}>
              <NavLink to={it.to} end={it.end} className={({ isActive }) => (sencillo ? botonSencillo(isActive) : pillClass(isActive))}>
                {({ isActive }) => (
                  <>
                    {!sencillo && isActive ? (
                      <ActiveContent icon={it.icon} name={{ label: it.short ?? it.label }} all={barLabels}>{contador(isActive)}</ActiveContent>
                    ) : (
                      <>
                        <Icon name={it.icon} size={sencillo ? 26 : 22} />
                        <span {...(sencillo ? { 'data-nombre': true } : { className: 'sr-only' })}>{it.short ?? it.label}</span>
                        {contador(isActive)}
                      </>
                    )}
                  </>
                )}
              </NavLink>
            </li>
            )
          })}
          {rest.length > 0 && (() => {
            // Si la página ya tiene su botón en la barra, «Más»/«Configuración» no se marca también.
            const active = sencillo ? location.pathname === hub.to : inHub(session, location.pathname) && !enBarra
            const icono = hub.ajustes ? 'ajustes' : 'menu'
            const contador = session.role !== 'admin' && unread > 0 && !enBarraRuta('/avisos') && hub.items.some((i) => i.to === '/avisos') && <NavCount n={unread} active={active} sencillo={sencillo} />
            return (
              <li className={sencillo ? 'grid min-w-0 flex-1' : 'flex justify-center'}>
                <Link to={hub.to} aria-current={active ? 'page' : undefined} className={sencillo ? botonSencillo(active) : pillClass(active)}>
                  {!sencillo && active ? (
                    <ActiveContent icon={icono} name={hubName} all={barLabels}>{contador}</ActiveContent>
                  ) : (
                    <>
                      <Icon name={icono} size={sencillo ? 26 : 22} />
                      {sencillo ? <span data-nombre><BarWord {...hubName} /></span> : <span className="sr-only">{hub.label}</span>}
                      {contador}
                    </>
                  )}
                </Link>
              </li>
            )
          })()}
        </ul>
      </nav>
    </div>
  )
}
