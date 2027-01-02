import { useState, type FormEvent } from 'react'
import { Button, Card, Field, Input, Notice, Select, Textarea } from '../../components/ui'
import type { Avance, Student } from '../../data/types'
import { nowISO, todayISO, uid } from '../../lib/format'
import { giroDe } from '../../lib/giro'
import { DOMINIO, escalaDe, habilidadesDe, leerTiempo, nivelDe, porCategoria, PRUEBAS, queLogro, tiposDe, type Tipo } from '../../lib/progreso'
import { studentName, userKey } from '../../lib/scope'
import { useApp } from '../../state/context'
import { useGuardarAvance } from './useGuardarAvance'

/** Registrar un avance. Lo de cada docente queda por validar; lo que registra la dirección ya es registro de la escuela. */
export function RegistrarAvance({ alumno }: { alumno: Student }) {
  const { db, session } = useApp()
  const guardar = useGuardarAvance()
  const giro = giroDe(db.meta)
  const tipos = tiposDe(giro)
  const nombres: Record<Tipo, string> = { nivel: porCategoria(giro) ? 'Categoría' : 'Nivel de avance', habilidad: 'Habilidad', marca: 'Marca' }
  const escala = escalaDe(db)
  const n = nivelDe(db, alumno)
  const [tipo, setTipo] = useState<Tipo>('nivel')
  const [nombre, setNombre] = useState('')
  const [dominio, setDominio] = useState(DOMINIO[1]!)
  const [tiempo, setTiempo] = useState('')
  const [fecha, setFecha] = useState(todayISO())
  const [nota, setNota] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ tono: 'exito' | 'peligro'; texto: string } | null>(null)
  const opciones = tipo === 'nivel' ? escala : tipo === 'habilidad' ? habilidadesDe(giro) : PRUEBAS
  const elegido = opciones.includes(nombre) ? nombre : tipo === 'nivel' ? (n.siguiente ?? n.actual ?? opciones[0] ?? '') : (opciones[0] ?? '')

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const error = (texto: string) => setMsg({ tono: 'peligro', texto })
    const marca = tipo === 'marca' ? leerTiempo(tiempo) : null
    if (tipo === 'marca' && !marca) return error('Escribe el tiempo como 01:05.20 o 35.20.')
    if (!fecha || fecha > todayISO()) return error('Elige una fecha de hoy o anterior.')
    if (tipo === 'nivel' && elegido === n.actual) return error('Ya está ahí: elige a dónde avanzó.')
    if (db.progress.some((a) => a.studentId === alumno.id && a.status === 'pendiente' && a.kind === tipo && (tipo === 'nivel' || (a.name === elegido && a.date === fecha)))) return error('Ya hay un avance igual por validar.')
    const clave = userKey(session)
    const at = nowISO()
    const siguiente = tipo === 'nivel' ? escala[escala.indexOf(elegido) + 1] : undefined
    const avance: Avance = {
      id: uid('av'), studentId: alumno.id, groupId: alumno.groupId, kind: tipo, name: elegido,
      ...(siguiente ? { next: siguiente } : {}),
      ...(tipo === 'habilidad' ? { value: dominio } : marca ? { value: marca } : {}),
      note: nota.trim(), date: fecha, at, recordedBy: clave, recordedByName: session.name,
      ...(session.role === 'admin' ? { status: 'validado', reviewedBy: clave, reviewedByName: session.name, reviewedAt: at } : { status: 'pendiente' }),
    }
    setOcupado(true)
    try {
      await guardar(avance, { action: 'Registró un avance', detail: `${studentName(alumno)} · ${queLogro(avance)}` })
      setNota('')
      setTiempo('')
      setNombre('')
      setMsg({ tono: 'exito', texto: session.role === 'admin' ? 'Listo: el avance quedó registrado y la familia ya lo ve.' : 'Listo: la escuela lo valida y después lo ve la familia.' })
    } catch {
      error('No se guardó. Intenta de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Card title="Registrar avance">
      <form onSubmit={(e) => void enviar(e)} className="grid gap-3 sm:grid-cols-2" noValidate data-registrar-avance>
        {tipos.length > 1 && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-sm font-semibold text-heading">¿Qué avanzó?</legend>
            <div className="flex flex-wrap gap-2">
              {tipos.map((x) => (
                <button key={x} type="button" aria-pressed={tipo === x} onClick={() => { setTipo(x); setMsg(null) }} className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${tipo === x ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-heading hover:bg-surface-2'}`}>{nombres[x]}</button>
              ))}
            </div>
          </fieldset>
        )}
        <Field label={tipo === 'nivel' ? 'Avanza a' : tipo === 'marca' ? 'Prueba de nado' : 'Habilidad'}>
          {(id) => <Select id={id} value={elegido} onChange={(e) => setNombre(e.target.value)}>{opciones.map((o) => <option key={o} value={o}>{o}</option>)}</Select>}
        </Field>
        {tipo === 'habilidad' && <Field label="Cómo va">{(id) => <Select id={id} value={dominio} onChange={(e) => setDominio(e.target.value)}>{DOMINIO.map((d) => <option key={d} value={d}>{d}</option>)}</Select>}</Field>}
        {tipo === 'marca' && <Field label="Tiempo" hint="Minutos, segundos y centésimas: 01:05.20">{(id) => <Input id={id} value={tiempo} maxLength={9} placeholder="00:35.20" onChange={(e) => setTiempo(e.target.value)} />}</Field>}
        <Field label="Fecha">{(id) => <Input id={id} type="date" value={fecha} max={todayISO()} onChange={(e) => setFecha(e.target.value)} />}</Field>
        <div className="sm:col-span-2"><Field label="Comentario para la familia (opcional)">{(id) => <Textarea id={id} rows={2} maxLength={400} value={nota} onChange={(e) => setNota(e.target.value)} />}</Field></div>
        {msg && <div className="sm:col-span-2" role="status"><Notice tone={msg.tono} icon={msg.tono === 'exito' ? 'check' : 'alerta'}>{msg.texto}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" icon="check" disabled={ocupado || !elegido}>{ocupado ? 'Guardando…' : 'Registrar avance'}</Button></div>
      </form>
    </Card>
  )
}
