import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Icon } from '../components/Icon'
import { useIdioma } from '../lib/idioma'
import { guardarGrupo, leerGrupo } from '../lib/preferenciasMenu'
import { esRutaActiva, grupoDeRuta, type GrupoId, type NavGroup, type NavItem } from './nav'

/**
 * Mensaje 32: menú agrupado (acordeón) que comparten los 4 perfiles, en la barra lateral de escritorio y en el
 * menú deslizable del celular. Cada perfil lo alimenta con sus grupos (`navGroupsFor`).
 * - Al abrir un grupo se cierra el anterior; el grupo de la página actual se abre solo y queda abierto al navegar en él.
 * - El último grupo abierto se recuerda por usuario (este navegador).
 * - Compacto: solo íconos; al pasar el cursor o enfocar se ve el nombre y al tocar un grupo se abren sus opciones al lado.
 * - Teclado: flechas arriba/abajo (y Inicio/Fin) recorren el menú; derecha abre el grupo, izquierda lo cierra; Enter/Espacio.
 */
export function MenuAgrupado({
  groups,
  usuario,
  idBase,
  compacto = false,
  contadores = {},
  alNavegar,
}: {
  groups: NavGroup[]
  /** Clave del usuario para recordar el grupo abierto. */
  usuario: string
  /** Prefijo de los id (el menú aparece en la barra lateral y en el menú deslizable a la vez). */
  idBase: string
  compacto?: boolean
  /** Contador (sin leer, pendientes) por ruta. */
  contadores?: Partial<Record<string, number>>
  alNavegar?: () => void
}) {
  const { t } = useIdioma()
  const { pathname } = useLocation()
  const actual = grupoDeRuta(groups, pathname)
  const [abierto, setAbierto] = useState<GrupoId | null>(() => {
    if (actual) return actual
    const g = leerGrupo(usuario)
    return g && groups.some((x) => x.id === g) ? g : null
  })
  // El grupo de la página actual se abre al llegar a ella (ajuste durante el render, sin efecto).
  const [rutaVista, setRutaVista] = useState(pathname)
  if (rutaVista !== pathname) {
    setRutaVista(pathname)
    if (actual && actual !== abierto) setAbierto(actual)
  }
  const [flotante, setFlotante] = useState<GrupoId | null>(null)
  const raiz = useRef<HTMLUListElement>(null)

  // Opciones flotantes del modo compacto: se cierran al tocar fuera o con Escape.
  useEffect(() => {
    if (!flotante) return
    const fuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setFlotante(null)
    }
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFlotante(null)
        raiz.current?.querySelector<HTMLElement>(`[data-grupo="${flotante}"]`)?.focus()
      }
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', esc)
    }
  }, [flotante])

  const alternar = (id: GrupoId) => {
    const siguiente = abierto === id ? null : id
    setAbierto(siguiente)
    guardarGrupo(usuario, siguiente)
  }
  const navegar = () => {
    setFlotante(null)
    alNavegar?.()
  }

  const teclas = (e: KeyboardEvent<HTMLUListElement>) => {
    const focos = [...(raiz.current?.querySelectorAll<HTMLElement>('[data-menu-foco]') ?? [])].filter((el) => el.offsetParent !== null)
    const i = focos.indexOf(document.activeElement as HTMLElement)
    const ir = (n: number) => {
      e.preventDefault()
      focos[(n + focos.length) % focos.length]?.focus()
    }
    if (e.key === 'ArrowDown') ir(i + 1)
    else if (e.key === 'ArrowUp') ir(i < 0 ? focos.length - 1 : i - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(focos.length - 1)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const el = document.activeElement as HTMLElement | null
      const grupo = el?.dataset.grupo as GrupoId | undefined
      if (grupo && !compacto) {
        e.preventDefault()
        if ((e.key === 'ArrowRight') !== (abierto === grupo)) alternar(grupo)
      } else if (grupo && compacto && e.key === 'ArrowRight') {
        e.preventDefault()
        setFlotante(grupo)
      } else if (e.key === 'ArrowLeft' && el?.dataset.deGrupo) {
        e.preventDefault()
        raiz.current?.querySelector<HTMLElement>(`[data-grupo="${el.dataset.deGrupo}"]`)?.focus()
        if (compacto) setFlotante(null)
      }
    }
  }

  const contador = (items: NavItem[]) => items.reduce((n, i) => n + (contadores[i.to] ?? 0), 0)

  /**
   * Ícono del grupo: los módulos centrales llevan el ícono más visible (el texto más fuerte del menú, sobre fondo y con borde del acento).
   * El ícono no se pinta con el acento: con marcas de acento oscuro no llegaría a 3:1 (auditoría del Mensaje 32).
   */
  const iconoGrupo = (g: NavGroup, activo: boolean) => (
    <span
      aria-hidden="true"
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${
        activo ? 'bg-primary text-nav-active' : g.destacado ? 'bg-menu-hover text-menu-strong ring-1 ring-cyan/70' : 'text-menu-ink'
      }`}
    >
      <Icon name={g.icon} size={g.destacado ? 20 : 19} />
    </span>
  )

  const pildora = (n: number) =>
    n > 0 ? (
      <span className="ml-auto min-w-5 rounded-full bg-cyan px-1.5 text-center text-xs leading-5 font-bold text-navy">
        <span aria-hidden="true">{n}</span>
        <span className="sr-only">, {t.panel.sinLeer(n)}</span>
      </span>
    ) : null

  const enlace = (it: NavItem, g: NavGroup, dentro: boolean) => (
    <NavLink
      to={it.to}
      end={it.end}
      onClick={navegar}
      data-menu-foco
      data-de-grupo={dentro ? g.id : undefined}
      className={({ isActive }) =>
        `relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold no-underline ${
          isActive ? 'bg-primary text-nav-active shadow-sm' : 'text-menu-ink hover:bg-menu-hover hover:text-menu-strong'
        }`
      }
    >
      <Icon name={it.icon} size={dentro ? 18 : 20} />
      <span className="min-w-0 flex-1">{it.label}</span>
      {pildora(contadores[it.to] ?? 0)}
    </NavLink>
  )

  return (
    <ul ref={raiz} className="space-y-1" onKeyDown={teclas} data-menu-agrupado={idBase}>
      {groups.map((g) => {
        const activo = actual === g.id
        const panel = `${idBase}-grupo-${g.id}`
        const n = contador(g.items)

        // Inicio (y «Mis hijos» de la familia) va sin grupo.
        const it = g.items[0]
        if (g.suelto && it) {
          if (compacto)
            return (
              <li key={g.id} className="group/tip relative" data-grupo-menu={g.id}>
                <NavLink
                  to={it.to}
                  end={it.end}
                  onClick={navegar}
                  data-menu-foco
                  aria-label={it.label}
                  className={({ isActive }) => `relative mx-auto flex size-12 items-center justify-center rounded-xl no-underline ${isActive ? 'bg-primary text-nav-active' : 'text-menu-ink hover:bg-menu-hover hover:text-menu-strong'}`}
                >
                  <Icon name={it.icon} size={22} />
                </NavLink>
                <Tip texto={it.label} />
              </li>
            )
          return (
            <li key={g.id} data-grupo-menu={g.id}>
              {enlace(it, g, false)}
            </li>
          )
        }

        if (compacto) {
          const abiertoF = flotante === g.id
          return (
            <li key={g.id} className="group/tip relative" data-grupo-menu={g.id}>
              <button
                type="button"
                data-menu-foco
                data-grupo={g.id}
                data-nombre={g.label}
                aria-label={g.label}
                aria-expanded={abiertoF}
                aria-controls={panel}
                onClick={() => setFlotante(abiertoF ? null : g.id)}
                className={`relative mx-auto flex size-12 items-center justify-center rounded-xl ${activo ? 'bg-menu-hover' : 'hover:bg-menu-hover'}`}
              >
                {iconoGrupo(g, activo)}
                {n > 0 && <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-menu-aviso ring-2 ring-menu" />}
              </button>
              {!abiertoF && <Tip texto={g.label} />}
              <div
                id={panel}
                hidden={!abiertoF}
                className="absolute top-0 left-full z-50 ml-2 w-64 rounded-2xl border border-menu-line bg-menu p-2 shadow-[0_12px_32px_rgb(0_0_0/0.35)]"
              >
                <p className="px-3 pt-1 pb-2 text-xs font-bold tracking-wide text-menu-strong uppercase">{g.label}</p>
                <ul className="space-y-0.5" aria-label={t.panel.menuUi.opcionesDe(g.label)}>
                  {g.items.map((it) => (
                    <li key={it.to}>{enlace(it, g, true)}</li>
                  ))}
                </ul>
              </div>
            </li>
          )
        }

        const estaAbierto = abierto === g.id
        return (
          <li key={g.id} data-grupo-menu={g.id}>
            <button
              type="button"
              id={`${panel}-boton`}
              data-menu-foco
              data-grupo={g.id}
              data-nombre={g.label}
              aria-expanded={estaAbierto}
              aria-controls={panel}
              onClick={() => alternar(g.id)}
              className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm ${
                activo ? 'bg-menu-hover font-bold text-menu-strong' : 'font-semibold text-menu-ink hover:bg-menu-hover hover:text-menu-strong'
              }`}
            >
              {iconoGrupo(g, activo)}
              <span className="min-w-0 flex-1">{g.label}</span>
              {!estaAbierto && pildora(n)}
              <Icon name="abajo" size={16} className={`transition-transform duration-200 motion-reduce:transition-none ${estaAbierto ? 'rotate-180' : ''}`} />
            </button>
            <ul id={panel} hidden={!estaAbierto} aria-labelledby={`${panel}-boton`} className="mt-1 ml-6 space-y-0.5 border-l border-menu-line pl-2">
              {g.items.map((it) => (
                <li key={it.to} data-activo={esRutaActiva(it, pathname) ? '' : undefined}>
                  {enlace(it, g, true)}
                </li>
              ))}
            </ul>
          </li>
        )
      })}
    </ul>
  )
}

/** Nombre al pasar el cursor o enfocar (modo compacto). Solo visual: el botón ya tiene su nombre accesible. */
function Tip({ texto }: { texto: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 hidden -translate-y-1/2 rounded-lg bg-heading px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-surface shadow-lg group-focus-within/tip:block group-hover/tip:block"
    >
      {texto}
    </span>
  )
}
