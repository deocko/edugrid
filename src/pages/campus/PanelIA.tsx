// Mensaje 99 — borradores con IA para la persona docente, dentro de su curso. La IA propone; la persona docente edita y
// aprueba. Hasta entonces el borrador lleva la marca «Propuesta de IA» y solo lo ve quien lo pidió.
import { useEffect, useState, type FormEvent } from 'react'
import { Badge, Button, Card, DemoBadge, Field, Input, Notice, Tabs, Textarea, type Tone } from '../../components/ui'
import { DateInput } from '../../components/DateInput'
import { cuentaApi, ErrorApi } from '../../data/cuenta'
import type { Course, FormatoEntrega } from '../../data/types'
import { formatDateTime, nowISO, todayISO, uid } from '../../lib/format'
import {
  EJEMPLO_IA,
  MAX_CONTENIDO_IA,
  MAX_NIVEL_IA,
  MAX_TEMA_IA,
  MAX_TEXTO_IA,
  MAX_TITULO_IA,
  NOMBRE_TIPO_IA,
  revisarPeticionIA,
  TIPOS_IA,
  type BorradorIA,
  type TipoIA,
} from '../../lib/ia'
import { gradeOfGroup } from '../../lib/scope'
import { useApp } from '../../state/context'
import { FormatosEntrega } from '../academy/HomeworkPage'

type Mensaje = { tone: Tone; text: string } | null
const textoDe = (x: unknown, otro: string) => (x instanceof Error ? x.message : otro)

const APROBAR: Record<TipoIA, string> = { tarea: 'Aprobar y publicar tarea', rubrica: 'Aprobar y agregar al curso', retroalimentacion: 'Aprobar para usarla' }
const APROBADA: Record<TipoIA, string> = {
  tarea: 'Tarea aprobada y publicada en el curso.',
  rubrica: 'Rúbrica aprobada. Ya está en los materiales del curso.',
  retroalimentacion: 'Retroalimentación aprobada. La encuentras al revisar las entregas de este curso.',
}

export function PanelIA({ curso }: { curso: Course }) {
  const { db, cuenta, session, repo } = useApp()
  const token = cuenta?.token ?? ''
  const [tipo, setTipo] = useState<TipoIA>('tarea')
  const [tema, setTema] = useState('')
  const [nivel, setNivel] = useState(() => gradeOfGroup(db, curso.groupId)?.name ?? '')
  const [texto, setTexto] = useState('')
  const [borradores, setBorradores] = useState<BorradorIA[]>([])
  const [activa, setActiva] = useState(true)
  const [pidiendo, setPidiendo] = useState(false)
  const [msg, setMsg] = useState<Mensaje>(null)
  useEffect(() => {
    if (!token) return
    let vigente = true
    cuentaApi.iaBorradores(token, curso.id).then(
      (r) => vigente && setBorradores((b) => [...b, ...r.borradores.filter((x) => x.estado === 'propuesta' && !b.some((y) => y.id === x.id))]),
      () => vigente && setMsg({ tone: 'aviso', text: 'No se pudieron cargar tus borradores guardados. Vuelve a abrir el curso para verlos.' }),
    )
    return () => {
      vigente = false
    }
  }, [token, curso.id])

  const pedir = async (e: FormEvent) => {
    e.preventDefault()
    const p = { tipo, tema: tema.trim(), nivel: nivel.trim(), texto: texto.trim() }
    const motivo = revisarPeticionIA(p)
    if (motivo) return setMsg({ tone: 'peligro', text: motivo })
    setMsg(null)
    if (!token) {
      // Demo: ejemplo fijo y marcado, sin servidor ni proveedor.
      setBorradores((b) => [{ id: uid('demo'), cursoId: curso.id, ...p, ...EJEMPLO_IA[tipo], estado: 'propuesta', generadoPor: session.name, generadoAt: nowISO() }, ...b])
      return
    }
    setPidiendo(true)
    try {
      const r = await cuentaApi.iaGenerar(token, { ...p, cursoId: curso.id })
      setBorradores((b) => [r.borrador, ...b])
      setActiva(r.activa)
      // Solo se limpia lo que ya se usó: si escribió algo más mientras esperaba, se queda.
      setTema((t) => (t.trim() === p.tema ? '' : t))
      setTexto((t) => (t.trim() === p.texto ? '' : t))
      setMsg({ tone: 'exito', text: 'Tu borrador está listo abajo. Revísalo, corrígelo y apruébalo cuando te convenza.' })
    } catch (x) {
      if (x instanceof ErrorApi && x.datos.ia === 'apagada') setActiva(false)
      setMsg({ tone: 'peligro', text: textoDe(x, 'No se pudo pedir el borrador.') })
    } finally {
      setPidiendo(false)
    }
  }
  const quitar = (id: string, m: Mensaje) => {
    setBorradores((b) => b.filter((x) => x.id !== id))
    setMsg(m)
  }
  const alAprobar = async (b: BorradorIA) => {
    quitar(b.id, { tone: 'exito', text: token ? APROBADA[b.tipo] : 'Así se aprueba un borrador. En la demo no se publica nada.' })
    // La tarea o el material los creó el servidor: se vuelven a leer los datos para verlos en el curso.
    if (token && b.tipo !== 'retroalimentacion') await repo.actualizar?.().catch(() => undefined)
  }

  return (
    <div className="mt-4" data-panel-ia>
      <Card title="Borradores con IA">
        {!token && <p className="mb-3"><DemoBadge /></p>}
        {activa ? (
          <form className="space-y-3" onSubmit={(e) => void pedir(e)} noValidate data-pedir-borrador>
            <Tabs label="Qué quieres preparar" value={tipo} onChange={setTipo} options={TIPOS_IA.map((t) => ({ value: t, label: NOMBRE_TIPO_IA[t] }))} />
            <div className="grid gap-3 medio:grid-cols-3">
              <div className="medio:col-span-2"><Field label="Tema">{(id) => <Input id={id} maxLength={MAX_TEMA_IA} value={tema} onChange={(e) => setTema(e.target.value)} />}</Field></div>
              <Field label="Nivel o grado">{(id) => <Input id={id} maxLength={MAX_NIVEL_IA} value={nivel} onChange={(e) => setNivel(e.target.value)} />}</Field>
            </div>
            <Field label="Indicaciones (opcional)" hint="No escribas nombres, calificaciones ni datos del alumnado.">
              {(id) => <Textarea id={id} rows={3} maxLength={MAX_TEXTO_IA} value={texto} onChange={(e) => setTexto(e.target.value)} />}
            </Field>
            <Button type="submit" icon="texto" disabled={pidiendo} data-proponer>{pidiendo ? 'Preparando borrador…' : 'Proponer borrador'}</Button>
            {pidiendo && <p role="status" className="text-sm text-muted">Puede tardar unos segundos. Mientras tanto puedes seguir en esta pantalla.</p>}
          </form>
        ) : (
          <Notice tone="aviso">La IA del campus se apagó. Puedes terminar los borradores que ya tienes y continuar a mano, como siempre.</Notice>
        )}
        {msg && <div className="mt-3" role="status" data-mensaje-ia={msg.tone}><Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice></div>}
        {borradores.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-t border-line" data-borradores-ia>
            {borradores.map((b) => (
              <li key={b.id} className="py-4"><Borrador b={b} token={token} alAprobar={alAprobar} alDescartar={() => quitar(b.id, null)} /></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Borrador({ b, token, alAprobar, alDescartar }: { b: BorradorIA; token: string; alAprobar: (b: BorradorIA) => Promise<void>; alDescartar: () => void }) {
  const [titulo, setTitulo] = useState(b.titulo)
  const [contenido, setContenido] = useState(b.contenido)
  const [guardado, setGuardado] = useState({ titulo: b.titulo, contenido: b.contenido })
  const [fecha, setFecha] = useState('')
  const [formatos, setFormatos] = useState<FormatoEntrega[]>(['archivo', 'foto'])
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<Mensaje>(null)
  const conCambios = titulo !== guardado.titulo || contenido !== guardado.contenido
  const hacer = async (f: () => Promise<void>) => {
    setMsg(null)
    setOcupado(true)
    try {
      await f()
    } catch (x) {
      setMsg({ tone: 'peligro', text: textoDe(x, 'No se pudo guardar.') })
    } finally {
      setOcupado(false)
    }
  }
  const aprobar = (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim() || !contenido.trim()) return setMsg({ tone: 'peligro', text: 'Escribe el título y el contenido.' })
    if (b.tipo === 'tarea' && !fecha) return setMsg({ tone: 'peligro', text: 'Escribe la fecha de entrega.' })
    if (b.tipo === 'tarea' && formatos.length === 0) return setMsg({ tone: 'peligro', text: 'Marca al menos un formato de entrega.' })
    void hacer(async () => {
      if (token) await cuentaApi.iaAprobar(token, { id: b.id, titulo, contenido, ...(b.tipo === 'tarea' ? { fecha, formatos } : {}) })
      await alAprobar(b)
    })
  }
  const guardar = () =>
    hacer(async () => {
      if (token) await cuentaApi.iaGuardar(token, { id: b.id, titulo, contenido })
      setGuardado({ titulo, contenido })
      setMsg({ tone: 'exito', text: 'Cambios guardados. Sigue siendo una propuesta: nadie más la ve.' })
    })
  const descartar = () =>
    hacer(async () => {
      if (token) await cuentaApi.iaDescartar(token, b.id)
      alDescartar()
    })
  return (
    <form className="space-y-3" onSubmit={aprobar} noValidate data-borrador-ia={b.id}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="aviso">Propuesta de IA</Badge>
        <span className="font-semibold text-heading">{NOMBRE_TIPO_IA[b.tipo]}</span>
        <span className="text-sm text-muted">{formatDateTime(b.generadoAt)} · solo tú la ves</span>
      </div>
      <Field label="Título">{(id) => <Input id={id} maxLength={MAX_TITULO_IA} value={titulo} onChange={(e) => setTitulo(e.target.value)} />}</Field>
      <Field label="Contenido">{(id) => <Textarea id={id} rows={b.tipo === 'retroalimentacion' ? 5 : 10} maxLength={MAX_CONTENIDO_IA[b.tipo]} value={contenido} onChange={(e) => setContenido(e.target.value)} />}</Field>
      {b.tipo === 'tarea' && (
        <div className="grid gap-3 medio:grid-cols-2">
          <Field label="Fecha de entrega">{(id) => <DateInput id={id} min={todayISO()} value={fecha} onChange={setFecha} />}</Field>
          <FormatosEntrega value={formatos} onChange={setFormatos} />
        </div>
      )}
      {msg && <div role="status"><Notice tone={msg.tone} icon={msg.tone === 'exito' ? 'check' : 'alerta'}>{msg.text}</Notice></div>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" icon="check" disabled={ocupado} data-aprobar-ia>{APROBAR[b.tipo]}</Button>
        <Button variant="secundario" disabled={ocupado || !conCambios} onClick={() => void guardar()} data-guardar-ia>Guardar cambios</Button>
        <Button variant="fantasma" icon="borrar" disabled={ocupado} onClick={() => void descartar()} data-descartar-ia>Descartar</Button>
      </div>
    </form>
  )
}
