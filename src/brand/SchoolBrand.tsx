import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { brandCss, brandingOf, brandTokens } from '../lib/branding'
import { paletaDe } from '../lib/paletas'
import { appearanceOf } from '../lib/appearance'
import { menuCss } from '../lib/menuColor'
import { tonosCss } from '../lib/coloresGrupo'
import { tarjetasCss } from '../lib/tarjetas'
import { useStore } from '../state/context'
import type { Meta } from '../data/types'
import { Logo } from './Logo'
import { fijarMarcaTitulo, TITULO_BASE } from '../lib/titulo'

const useMeta = (): Meta | null => useStore().db?.meta ?? null

/** Aplica los colores de la escuela a toda la app (y al color de la barra del navegador). */
export function BrandStyle() {
  const meta = useMeta()
  // La administración de la plataforma (Mensaje 29) no es de ninguna escuela: siempre con la paleta de EDUGRID.
  // Mensaje 110: el sitio público tampoco toma la paleta que alguien probó en la demo; sus pantallas de acceso, sí.
  const { session } = useStore()
  const { pathname } = useLocation()
  const guardada = brandingOf(meta ?? {})
  const ajena = pathname.startsWith('/plataforma') || (!session && pathname !== '/demo' && !!paletaDe(guardada))
  const b = ajena ? brandingOf({}) : guardada
  const css = brandCss(b)
  // Mensaje 111: el color de las tarjetas es solo de la app con sesión; el sitio público y la plataforma conservan los suyos.
  const look = meta && session && !pathname.startsWith('/plataforma') ? appearanceOf(meta) : null
  const tarjetas = look ? tarjetasCss(look, b) : ''
  // Mensaje 121: con un solo color, los tonos que separan a las tarjetas de un mismo grupo.
  const tonos = look ? tonosCss(look, b) : ''
  const shortName = meta?.school.shortName ?? ''
  const logo = !!b.logo
  const nav = css ? brandTokens(b).nav : '#101D32'
  useEffect(() => {
    // Mensaje 62: el título base y la marca de las páginas los arma lib/titulo (cada pantalla pone su nombre).
    fijarMarcaTitulo(logo ? `${shortName} · by EDUGRID` : TITULO_BASE, logo ? shortName : 'EDUGRID')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nav)
  }, [logo, nav, shortName])
  return (
    <>
      {css && <style data-marca-escuela>{css}</style>}
      {meta && <style data-menu-escuela>{menuCss(appearanceOf(meta), b)}</style>}
      {tarjetas && <style data-tarjetas-escuela>{tarjetas}</style>}
      {tonos && <style data-tonos-escuela>{tonos}</style>}
    </>
  )
}

/**
 * Logo del encabezado: el de la escuela si lo cargó; si no, el de EDUGRID.
 * Los logos de escuela suelen venir para fondo blanco, así que en modo oscuro van sobre una placa clara.
 */
export function SchoolLogo({ height = 28 }: { height?: number }) {
  const meta = useMeta()
  const b = brandingOf(meta ?? {})
  if (!b.logo) return <Logo height={height} tone="auto" />
  return (
    <span className="inline-flex items-center dark:rounded-lg dark:bg-white dark:px-1.5 dark:py-0.5">
      <img src={b.logo} alt={meta?.school.name ?? 'Logo de la escuela'} style={{ height, maxWidth: height * 5 }} className="block object-contain" />
    </span>
  )
}

/** El mismo logo dentro del menú: su placa y su versión dependen del fondo del menú, no del tema (Mensaje 95). */
export function LogoMenu({ height, logo, nombre }: { height: number; logo: string | null; nombre: string }) {
  if (!logo)
    return (
      <span className="inline-flex rounded-lg bg-[var(--c-menu-placa-edugrid)] px-1.5 py-1" data-placa>
        <Logo height={height} tone="menu" />
      </span>
    )
  return (
    <span className="inline-flex items-center rounded-xl bg-[var(--c-menu-placa)] px-2 py-1" data-placa>
      <img src={logo} alt={nombre} style={{ height, maxWidth: height * 5 }} className="block object-contain" />
    </span>
  )
}

/** Firma «by EDUGRID» (en el menú, con sus tonos) cuando la escuela usa su propia marca. */
export function ByEdugrid({ enMenu = false, className = '' }: { enMenu?: boolean; className?: string }) {
  const meta = useMeta()
  if (!brandingOf(meta ?? {}).logo) return null
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${enMenu ? 'text-menu-ink' : 'text-muted'} ${className}`}>
      by
      <span className="sr-only">EDUGRID</span>
      <span aria-hidden="true" className={`inline-flex items-center ${enMenu ? 'rounded bg-[var(--c-menu-placa-edugrid)] px-1 py-0.5' : ''}`}>
        <Logo height={14} tone={enMenu ? 'menu' : 'auto'} />
      </span>
    </span>
  )
}
