import { useSyncExternalStore } from 'react'
import { useIdioma } from '../lib/idioma'
import { useStore } from '../state/context'
import { Switch } from './ui'

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')
const subscribeDark = (cb: () => void) => {
  const m = darkQuery()
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}

/**
 * Interruptor claro/oscuro (sol/luna). Mientras no se toque, sigue el tema del dispositivo; la elección
 * se guarda en edugrid.tema. Lo usan la barra de la app y las pantallas de acceso (no necesita sesión).
 * En las pantallas de acceso su nombre sigue el idioma elegido (M2); la app pasa el suyo en español.
 */
export function ThemeSwitch({ className = 'px-1', label }: { className?: string; label?: string }) {
  const { theme, setTheme } = useStore()
  const { t } = useIdioma()
  const systemDark = useSyncExternalStore(subscribeDark, () => darkQuery().matches, () => false)
  const dark = theme === 'oscuro' || (theme === 'sistema' && systemDark)
  return <Switch checked={dark} onChange={(next) => setTheme(next ? 'oscuro' : 'claro')} label={label ?? t.layout.modoOscuro} hideLabel icons={{ off: 'sol', on: 'luna' }} className={className} />
}
