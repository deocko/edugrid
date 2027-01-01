import { App } from './App'
import { AvisoVersion } from './components/AvisoVersion'
import { BotonAccesibilidadFlotante } from './components/BotonAccesibilidad'
import { ChatAyuda } from './components/ChatAyuda'
import { useTraductor } from './lib/traductor'

/** Mensaje 117: al cambiar de idioma se vuelve a dibujar todo, sin perder lo que la persona tenía abierto o escrito. */
export function Raiz() {
  useTraductor()
  return (
    <>
      <App />
      {/* Mensaje 30: avisa cuando hay versión nueva publicada. */}
      <AvisoVersion />
      {/* Mensaje 50: el flotante solo sin sesión; con sesión está en el encabezado (AppShell). */}
      <BotonAccesibilidadFlotante />
      {/* Mensaje 113: chat de ayuda con el logo, asomado a la mitad; en el sitio público y con sesión. */}
      <ChatAyuda />
    </>
  )
}
