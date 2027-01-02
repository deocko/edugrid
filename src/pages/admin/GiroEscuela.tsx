import { useState } from 'react'
import { ElegirGiro } from '../../components/ElegirGiro'
import { Button, Card, Notice } from '../../components/ui'
import { giroDe, nombreGiro, type Giro } from '../../lib/giro'
import { useApp } from '../../state/context'

/** Mensaje 125: cambiar el giro cambia palabras y módulos para los cuatro perfiles; los datos se quedan como están. */
export function GiroEscuela() {
  const { db, act, esDemo, cambiarGiroDemo } = useApp()
  const actual = giroDe(db.meta)
  const [elegido, setElegido] = useState<Giro | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [ok, setOk] = useState('')
  const valor = elegido ?? actual
  const igual = nombreGiro(valor) === nombreGiro(actual)
  const guardar = async () => {
    setOcupado(true)
    try {
      if (esDemo) cambiarGiroDemo(valor)
      else await act((repo) => repo.updateMeta({ giro: valor }), { action: 'Cambió el giro de la escuela', detail: `${nombreGiro(actual)} → ${nombreGiro(valor)}` })
      setElegido(null)
      setOk(esDemo ? 'Listo: así se ve la demo con ese giro. Solo cambia en este navegador.' : 'Listo: el giro ya cambió para toda la escuela.')
    } catch {
      // El aviso de que no se guardó lo muestra la app; aquí se conserva lo elegido.
    } finally {
      setOcupado(false)
    }
  }
  return (
    <Card title="Giro">
      <div className="grid gap-4" data-giro-escuela>
        <ElegirGiro valor={valor} onChange={(g) => { setOk(''); setElegido(g) }} />
        {!igual && <Notice>Cambian las palabras y los módulos que ven todos los perfiles. Tus datos, los nombres que ya pusiste, los pagos y las entradas se quedan como están.</Notice>}
        {ok && <div role="status"><Notice tone="exito" icon="check">{ok}</Notice></div>}
        <div><Button icon="check" disabled={igual || ocupado} onClick={() => void guardar()}>{ocupado ? 'Guardando…' : 'Guardar giro'}</Button></div>
      </div>
    </Card>
  )
}
