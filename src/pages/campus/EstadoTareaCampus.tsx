import { Badge, type Tone } from '../../components/ui'
import type { EstadoCampus } from '../../lib/campus'

const ESTADO: Record<EstadoCampus, { texto: string; tono: Tone }> = {
  pendiente: { texto: 'Pendiente', tono: 'aviso' },
  entregada: { texto: 'Entregada', tono: 'info' },
  calificada: { texto: 'Calificada', tono: 'exito' },
}

/** Estado de una tarea del curso: pendiente, entregada o calificada. */
export function EstadoTareaCampus({ estado }: { estado: EstadoCampus }) {
  return <span data-estado-campus={estado}><Badge tone={ESTADO[estado].tono}>{ESTADO[estado].texto}</Badge></span>
}
