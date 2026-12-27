// Marca de cada escuela: logo y colores. EDUGRID queda como «by EDUGRID».
// Los colores que elige la escuela se ajustan solos para que el texto se lea bien (WCAG AA).
import type { Branding } from '../data/types'

export const EDUGRID_PRIMARY = '#1769d2'
export const EDUGRID_ACCENT = '#35c5d9'
export const DEFAULT_BRANDING: Branding = { logo: null, primary: EDUGRID_PRIMARY, accent: EDUGRID_ACCENT }
export const DEFAULT_PLACES = ['Puerta principal', 'Puerta de preescolar', 'Salón']

type RGB = [number, number, number]
const hexToRgb = (hex: string): RGB => {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgbToHex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
export const isHex = (s: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim())

const lum = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as RGB
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number]
  return (x + 0.05) / (y + 0.05)
}
/** Mezcla a con b: t=0 deja a, t=1 da b. */
export const mix = (a: string, b: string, t: number) => {
  const A = hexToRgb(a)
  const B = hexToRgb(b)
  return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t])
}
/** Oscurece (o aclara) poco a poco hasta llegar al contraste pedido contra el fondo. */
export function ensureContrast(color: string, bg: string, min: number) {
  const toward = lum(bg) > 0.4 ? '#000000' : '#ffffff'
  let c = color
  for (let i = 1; i <= 20 && contrast(c, bg) < min; i++) c = mix(color, toward, i * 0.05)
  return c
}

export interface BrandTokens {
  primary: string
  primaryHover: string
  nav: string
  accentOnNav: string
  /**
   * Acento para TEXTO sobre los fondos oscuros de la marca en las páginas públicas (login, demo, registro…):
   * eyebrow, eslogan y enlaces del héroe. Pide 7:1 (AAA) contra el fondo, no solo 4.5:1: un acento brillante
   * sobre un primario oscuro (naranja sobre violeta) pasa AA por poco y aun así se lee mal. Si el acento de la
   * escuela no llega, se aclara hacia el blanco conservando su tono. Dentro de los módulos se usa accentOnNav.
   */
  accentOnHero: string
  /**
   * Mensaje 39: el mismo acento de texto, pero para las páginas públicas en modo claro (fondo #E6F4F7
   * y tarjetas #F9FBFD). También a 7:1; si no llega, se oscurece conservando el tono.
   */
  accentOnLight: string
  linkDark: string
  /** true si se tuvo que ajustar el tono del color principal para que el texto blanco se lea. */
  adjusted: boolean
}

const SURFACE_DARK = '#101d32'

/** Tonos de las tarjetas pastel por sección (`.subj-*` en index.css), en modo oscuro. */
const TARJETAS_OSCURO = ['#6aa8f0', '#f07a7e', '#5fcf8f', '#f5a35e', '#b096f0', '#4fc9d9', '#ef86bb', '#e8bd45', '#8d9bea', '#a3b0c2']

/** Fondos claros de la app sobre los que van enlaces y cifras con el color principal. */
const SUPERFICIES_CLARAS = ['#f9fbfd', '#e6f4f7', '#e2f0f3']
/** Fondos de las páginas públicas en modo claro (Mensaje 39). */
const FONDOS_PUBLICOS_CLAROS = ['#f9fbfd', '#e6f4f7']
/** Fondos oscuros donde van enlaces: superficies de la app y tarjetas pastel (20 % del tono, como `.dark [class*='subj-']`). */
const SUPERFICIES_OSCURAS = [SURFACE_DARK, '#0a1322', '#172742', ...TARJETAS_OSCURO.map((c) => mix(SURFACE_DARK, c, 0.2))]

/** Ajusta el color (hacia `hacia`) hasta que se lea a `min`:1 sobre todas las superficies dadas. */
function legibleSobre(color: string, superficies: string[], hacia: string, min = 4.5) {
  const peor = (c: string) => Math.min(...superficies.map((s) => contrast(c, s)))
  let c = color
  for (let i = 1; i <= 20 && peor(c) < min; i++) c = mix(color, hacia, i * 0.05)
  return c
}

/** Como ensureContrast, pero si ni así llega (fondos medios) termina en blanco o negro, el que más contraste dé. */
function contrasteGarantizado(color: string, bg: string, min: number) {
  const c = ensureContrast(color, bg, min)
  if (contrast(c, bg) >= min) return c
  return contrast('#ffffff', bg) >= contrast('#000000', bg) ? '#ffffff' : '#000000'
}

export function brandTokens(b: Branding): BrandTokens {
  const base = isHex(b.primary) ? b.primary : EDUGRID_PRIMARY
  const accent = isHex(b.accent) ? b.accent : EDUGRID_ACCENT
  // Texto blanco sobre el principal (botones) a 4.6:1, y el principal como enlace sobre el fondo de la app
  // y su fondo informativo a 4.5:1. Los colores de EDUGRID y de las escuelas de ejemplo ya cumplen: no cambian.
  const blanco = ensureContrast(base, '#ffffff', 4.6)
  const primary = legibleSobre(blanco, [...SUPERFICIES_CLARAS, mix(blanco, '#ffffff', 0.9)], '#000000')
  const nav = mix(primary, '#0a0f1a', 0.72)
  return {
    primary,
    primaryHover: mix(primary, '#000000', 0.15),
    nav,
    accentOnNav: ensureContrast(accent, nav, 4.6),
    accentOnHero: contrasteGarantizado(accent, nav, 7),
    accentOnLight: legibleSobre(accent, FONDOS_PUBLICOS_CLAROS, '#000000', 7),
    linkDark: legibleSobre(ensureContrast(mix(primary, '#ffffff', 0.35), SURFACE_DARK, 4.8), [...SUPERFICIES_OSCURAS, mix(primary, SURFACE_DARK, 0.75)], '#ffffff'),
    adjusted: primary.toLowerCase() !== base.toLowerCase(),
  }
}

export const isDefaultBranding = (b: Branding) => b.primary.toLowerCase() === EDUGRID_PRIMARY && b.accent.toLowerCase() === EDUGRID_ACCENT

/** Hoja de estilos que reemplaza los tokens de color con los de la escuela. Vacía si usa los de EDUGRID. */
export function brandCss(b: Branding) {
  if (isDefaultBranding(b)) return ''
  const t = brandTokens(b)
  const infoBg = mix(t.primary, '#ffffff', 0.9)
  const infoBgDark = mix(t.primary, SURFACE_DARK, 0.75)
  const navDark = mix(t.nav, '#000000', 0.25)
  // Mensaje 90: con un principal muy oscuro (vino, negro), la opción activa casi no se separa del menú oscuro: lleva contorno.
  const activo = contrast(t.primary, navDark) < 3 ? `;--c-menu-activo:${t.linkDark}` : ''
  return `:root{--c-primary:${t.primary};--c-primary-hover:${t.primaryHover};--c-link:${t.primary};--c-info:${t.primary};--c-info-bg:${infoBg};--c-focus:${t.primary};--c-nav:${t.nav};--c-accent:${t.accentOnNav};--c-brand-navy:${t.nav};--c-brand-accent:${t.accentOnNav};--c-acento-publico:${t.accentOnLight}}
.dark{--c-acento-publico:${t.accentOnHero};--c-primary:${t.primary};--c-primary-hover:${mix(t.primary, '#ffffff', 0.12)};--c-link:${t.linkDark};--c-info:${t.linkDark};--c-info-bg:${infoBgDark};--c-focus:${t.accentOnNav};--c-nav:${navDark}${activo}}`
}

/** Convierte cualquier imagen (PNG, JPG, SVG) en PNG de máximo 480×240 px, conservando transparencia. */
export async function logoToPng(src: string | File): Promise<string> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No se pudo abrir la imagen del logo.'))
      i.src = url
    })
    const w = img.naturalWidth || 480
    const h = img.naturalHeight || 240
    const scale = Math.min(1, 480 / w, 240 / h) || 1
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No se pudo procesar el logo.')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(url)
  }
}

/** Escuelas de ejemplo para ver cómo se adapta la plataforma a cada institución. Ficticias. */
export interface SchoolPreset {
  id: string
  name: string
  shortName: string
  primary: string
  accent: string
  logoSvg: string | null
}

const svg = (body: string, w = 360, h = 120) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`)}`

export const SCHOOL_PRESETS: SchoolPreset[] = [
  { id: 'edugrid', name: 'Colegio Demo EDUGRID', shortName: 'Colegio Demo', primary: EDUGRID_PRIMARY, accent: EDUGRID_ACCENT, logoSvg: null },
  {
    id: 'arboleda',
    name: 'Colegio Arboleda (DEMO)',
    shortName: 'Arboleda',
    primary: '#1f7a4d',
    accent: '#f2b632',
    logoSvg: svg(
      `<circle cx="60" cy="60" r="52" fill="#1f7a4d"/><path d="M60 22 34 62h14L32 86h56L72 62h14z" fill="#fff"/><rect x="55" y="86" width="10" height="14" rx="2" fill="#f2b632"/>` +
        `<text x="128" y="62" font-family="Georgia,serif" font-size="38" font-weight="700" fill="#1f7a4d">Arboleda</text><text x="130" y="90" font-family="Arial,sans-serif" font-size="16" letter-spacing="4" fill="#9a6b00">COLEGIO · DEMO</text>`,
    ),
  },
  {
    id: 'montesol',
    name: 'Instituto Montesol (DEMO)',
    shortName: 'Montesol',
    primary: '#8c1d40',
    accent: '#f0a500',
    logoSvg: svg(
      `<rect x="8" y="8" width="104" height="104" rx="22" fill="#8c1d40"/><circle cx="60" cy="52" r="18" fill="#f0a500"/><path d="M14 98 46 62l18 20 12-12 30 28z" fill="#fff"/>` +
        `<text x="128" y="62" font-family="Arial,sans-serif" font-size="38" font-weight="800" fill="#8c1d40">MONTESOL</text><text x="130" y="90" font-family="Arial,sans-serif" font-size="16" letter-spacing="4" fill="#5c5c5c">INSTITUTO · DEMO</text>`,
      380,
    ),
  },
]

export const brandingOf = (meta: { branding?: Branding }): Branding => meta.branding ?? DEFAULT_BRANDING
export const placesOf = (meta: { checkinPlaces?: string[] }) => (meta.checkinPlaces?.length ? meta.checkinPlaces : DEFAULT_PLACES)
