import { useState } from 'react'
import { Button, Card, Field, Input } from '../../components/ui'
import type { Avance } from '../../data/types'
import { formatDate, nowISO } from '../../lib/format'
import { porValidar, queLogro } from '../../lib/progreso'
import { groupLabel, studentName, userKey } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useGuardarAvance } from './useGuardarAvance'

/** La dirección valida: hasta entonces ni la familia ni el alumnado ven el avance. */
export function PorValidar() {
  const { db, session } = useApp()
  const guardar = useGuardarAvance()
  const [ocupado, setOcupado] = useState('')
  const [rechaza, setRechaza] = useState('')
  const [motivo, setMotivo] = useState('')
  const lista = porValidar(db)
  const revisar = async (a: Avance, status: 'validado' | 'rechazado') => {
    setOcupado(a.id)
    const alumno = studentName(db.students.find((s) => s.id === a.studentId))
    try {
      await guardar(
        { ...a, status, reviewedBy: userKey(session), reviewedByName: session.name, reviewedAt: nowISO(), ...(status === 'rechazado' ? { reason: motivo.trim() } : {}) },
        { action: status === 'validado' ? 'Validó un avance' : 'No validó un avance', detail: `${alumno} · ${queLogro(a)}` },
      )
      setRechaza('')
      setMotivo('')
    } catch {
      // La app ya avisa que no se guardó; el avance sigue por validar.
    } finally {
      setOcupado('')
    }
  }
  return (
    <Card title="Por validar" action={lista.length > 0 && <span className="text-sm font-semibold">{lista.length}</span>}>
      {lista.length === 0 && <p className="text-sm text-muted">No hay avances por validar.</p>}
      <ul className="divide-y divide-line" data-por-validar={lista.length}>
        {lista.slice(0, 20).map((a) => {
          const s = db.students.find((x) => x.id === a.studentId)
          return (
            <li key={a.id} className="grid gap-2 py-3">
              <p className="font-semibold text-heading">{studentName(s)} · {queLogro(a)}</p>
              <p className="text-sm text-muted">{groupLabel(db, a.groupId)} · {formatDate(a.date)} · {`Registró: ${a.recordedByName}`}</p>
              {a.note && <p className="text-sm">{a.note}</p>}
              {rechaza === a.id ? (
                <div className="grid gap-2">
                  <Field label="¿Por qué no se valida?" hint="Solo lo lee quien lo registró.">{(id) => <Input id={id} value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />}</Field>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="peligro" disabled={!motivo.trim() || ocupado !== ''} onClick={() => void revisar(a, 'rechazado')}>No validar</Button>
                    <Button variant="fantasma" onClick={() => setRechaza('')}>Cancelar</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button icon="check" disabled={ocupado !== ''} onClick={() => void revisar(a, 'validado')}>Validar</Button>
                  <Button variant="secundario" disabled={ocupado !== ''} onClick={() => { setRechaza(a.id); setMotivo('') }}>No validar</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
