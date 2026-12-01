import { useSyncExternalStore } from 'react'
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
 */
export function ThemeSwitch({ className = 'px-1' }: { className?: string }) {
  const { theme, setTheme } = useStore()
  const systemDark = useSyncExternalStore(subscribeDark, () => darkQuery().matches, () => false)
  const dark = theme === 'oscuro' || (theme === 'sistema' && systemDark)
  return <Switch checked={dark} onChange={(next) => setTheme(next ? 'oscuro' : 'claro')} label="Modo oscuro" hideLabel icons={{ off: 'sol', on: 'luna' }} className={className} />
}
