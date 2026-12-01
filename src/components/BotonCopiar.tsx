import { useState } from 'react'
import { Button } from './ui'

/** Botón «Copiar» (dirección de la escuela, CLABE…): avisa «Copiado» o pide copiarlo a mano si el navegador no deja. */
export function BotonCopiar({ valor, etiqueta = 'Copiar', nombre }: { valor: string; etiqueta?: string; nombre?: string }) {
  const [estado, setEstado] = useState<'' | 'si' | 'no'>('')
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor)
      setEstado('si')
    } catch {
      setEstado('no')
    }
    window.setTimeout(() => setEstado(''), 2500)
  }
  return (
    <Button variant="secundario" icon={estado === 'si' ? 'check' : 'copiar'} onClick={() => void copiar()} aria-label={nombre ? `Copiar ${nombre}` : undefined}>
      {estado === 'si' ? 'Copiado' : estado === 'no' ? 'Selecciónalo y cópialo' : etiqueta}
    </Button>
  )
}
