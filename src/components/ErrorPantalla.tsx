import { Component, type ReactNode } from 'react'
import { useIdioma } from '../lib/idioma'
import { Button, ErrorState } from './ui'

// Mensaje 72: si una pantalla que se descarga al abrirla no llega (sin conexión, o su archivo ya no existe y la
// recarga automática no bastó), se avisa dentro del marco de la app en lugar de dejar la página en blanco.
function AvisoPantalla() {
  const { t } = useIdioma()
  return (
    <ErrorState
      action={
        <Button variant="secundario" onClick={() => location.reload()}>
          {t.panel.comunes.volverCargar}
        </Button>
      }
    >
      {t.panel.comunes.pantallaNoCargo}
    </ErrorState>
  )
}

class Frontera extends Component<{ children: ReactNode; ruta: string }, { fallo: boolean; ruta: string }> {
  override state = { fallo: false, ruta: this.props.ruta }
  static getDerivedStateFromError() {
    return { fallo: true }
  }
  static getDerivedStateFromProps(props: { ruta: string }, state: { fallo: boolean; ruta: string }) {
    // Al ir a otra pantalla se intenta de nuevo.
    return props.ruta !== state.ruta ? { fallo: false, ruta: props.ruta } : null
  }
  override render() {
    return this.state.fallo ? <AvisoPantalla /> : this.props.children
  }
}

export function ErrorPantalla({ children, ruta }: { children: ReactNode; ruta: string }) {
  return <Frontera ruta={ruta}>{children}</Frontera>
}
