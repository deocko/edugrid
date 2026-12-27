import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { brandCss, brandingOf, brandTokens } from '../lib/branding'
import { useStore } from '../state/context'
import type { Meta } from '../data/types'
import { Logo } from './Logo'
import { fijarMarcaTitulo, TITULO_BASE } from '../lib/titulo'

const useMeta = (): Meta | null => useStore().db?.meta ?? null

/** Aplica los colores de la escuela a toda la app (y al color de la barra del navegador). */
export function BrandStyle() {
  const meta = useMeta()
  // La administración de la plataforma (Mensaje 29) no es de ninguna escuela: siempre con la paleta de EDUGRID.
  const plataforma = useLocation().pathname.startsWith('/plataforma')
  const b = brandingOf(plataforma ? {} : (meta ?? {}))
  const css = brandCss(b)
  const shortName = meta?.school.shortName ?? ''
  const logo = !!b.logo
  const nav = css ? brandTokens(b).nav : '#101D32'
  useEffect(() => {
    // Mensaje 62: el título base y la marca de las páginas los arma lib/titulo (cada pantalla pone su nombre).
    fijarMarcaTitulo(logo ? `${shortName} · by EDUGRID` : TITULO_BASE, logo ? shortName : 'EDUGRID')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nav)
  }, [logo, nav, shortName])
  return css ? <style data-marca-escuela>{css}</style> : null
}

/**
 * Logo del encabezado: el de la escuela si lo cargó; si no, el de EDUGRID.
 * Los logos de escuela suelen venir para fondo blanco, así que en modo oscuro van sobre una placa clara.
 * `enMenu`: medidas del menú lateral (Mensaje 90: sigue el tema, como el resto del menú).
 */
export function SchoolLogo({ height = 28, enMenu = false }: { height?: number; enMenu?: boolean }) {
  const meta = useMeta()
  const b = brandingOf(meta ?? {})
  if (!b.logo) return <Logo height={height} tone="auto" />
  return (
    <span className={`inline-flex items-center ${enMenu ? 'rounded-xl px-2 py-1 dark:bg-white' : 'dark:rounded-lg dark:bg-white dark:px-1.5 dark:py-0.5'}`}>
      <img src={b.logo} alt={meta?.school.name ?? 'Logo de la escuela'} style={{ height, maxWidth: height * 5 }} className="block object-contain" />
    </span>
  )
}

/** Firma «by EDUGRID» para el pie de página cuando la escuela usa su propia marca. */
export function ByEdugrid({ enMenu = false, className = '' }: { enMenu?: boolean; className?: string }) {
  const meta = useMeta()
  if (!brandingOf(meta ?? {}).logo) return null
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${enMenu ? 'text-menu-ink' : 'text-muted'} ${className}`}>
      by
      <span className="sr-only">EDUGRID</span>
      <span aria-hidden="true" className="inline-flex items-center">
        <Logo height={14} tone="auto" />
      </span>
    </span>
  )
}
