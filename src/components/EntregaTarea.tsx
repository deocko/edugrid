// Mensaje 41: entregar tareas (alumna o alumno, y su familia en su nombre) y ver su estado y comentario.
// La pantalla de entrega solo ofrece los formatos que permitió la maestra o el maestro: texto, foto (cámara
// o galería), audio o video (grabar en el navegador o elegir) y archivo, siempre con vista previa y botón
// para cambiarlo antes de enviar.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useApp } from '../state/context'
import { useCampusSoloLectura } from '../state/useCampusSoloLectura'
import type { Database, FormatoEntrega, Homework, HomeworkSubmission } from '../data/types'
import { DURACION_MAX, entregasDe, estadoTarea, formatosDe, MAX_TEXTO, NOMBRE_FORMATO, puedeEntregar, QUE_SE_PIDE, TOPES, type EstadoTarea, type FormatoArchivo } from '../lib/entregas'
import { ACEPTAR, formatoTamano, prepararArchivo, useEntregas, type ArchivoListo } from '../lib/entregasCliente'
import { formatDate, formatDateTime, todayISO } from '../lib/format'
import { Badge, Button, FilePickButton, Modal, Notice, Textarea, type Tone } from './ui'
import { Icon, type IconName } from './Icon'
import { SubjectTag } from './Subject'
import { TituloEnlace } from './FilaEnlace'
import { rutaTarea } from '../lib/destinos'
import { formatScore, levelOfGroup } from '../lib/scope'

const ICONO_FORMATO: Record<FormatoEntrega, IconName> = { texto: 'texto', foto: 'camara', audio: 'microfono', video: 'video', archivo: 'archivo' }

// La pantalla de entrega vive fuera de la lista de tareas: al entregar, la tarea cambia de lista («Por entregar»
// → «Entregadas») y el aviso de «Tarea entregada» no debe desaparecer con ella.
type Abierta = { tareaId: string; studentId: string; nombreAlumno?: string } | null
let abierta: Abierta = null
const oyentes = new Set<() => void>()
const abrirEntrega = (a: Abierta) => {
  abierta = a
  oyentes.forEach((f) => f())
}
const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

/** Va una vez en el marco de la app: muestra la pantalla de entrega que se abrió desde cualquier tarea. */
export function DialogoEntregaGlobal() {
  const a = useSyncExternalStore(suscribir, () => abierta, () => null)
  const { db } = useApp()
  const tarea = a ? db.homework.find((h) => h.id === a.tareaId) : undefined
  if (!a || !tarea) return null
  return <DialogoEntrega key={`${a.tareaId}:${a.studentId}`} tarea={tarea} studentId={a.studentId} nombreAlumno={a.nombreAlumno} open onClose={() => abrirEntrega(null)} />
}

const ESTADO: Record<EstadoTarea, { texto: string; tono: Tone }> = {
  'en-clase': { texto: 'Se entrega en clase', tono: 'neutro' },
  pendiente: { texto: 'Por entregar', tono: 'info' },
  vencida: { texto: 'Fuera de tiempo', tono: 'aviso' },
  cerrada: { texto: 'Entregas cerradas', tono: 'neutro' },
  entregada: { texto: 'Entregada', tono: 'exito' },
  revisada: { texto: 'Revisada', tono: 'exito' },
}

export function EstadoEntrega({ estado }: { estado: EstadoTarea }) {
  return <span data-estado-tarea={estado}><Badge tone={ESTADO[estado].tono}>{ESTADO[estado].texto}</Badge></span>
}

const quienEntrego = (e: HomeworkSubmission) => (e.submittedBy.role === 'familia' ? `${e.submittedBy.name} (familia)` : e.submittedBy.name)

/** Vista previa o descarga del archivo de una entrega (se pide al servidor al abrirla). */
export function ArchivoEntrega({ entrega }: { entrega: HomeworkSubmission }) {
  const { abrir } = useEntregas()
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
  if (entrega.kind === 'texto') return <p className="mt-1 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap" data-texto-entrega>{entrega.text}</p>
  if (!entrega.file) return null
  const f = entrega.file
  if (!url)
    return (
      <div className="mt-1">
        <Button variant="secundario" icon="ojo" disabled={cargando} onClick={() => {
          setCargando(true)
          setError('')
          abrir(entrega).then((b) => setUrl(URL.createObjectURL(b))).catch((e: unknown) => setError(e instanceof Error ? e.message : 'No se pudo abrir el archivo.')).finally(() => setCargando(false))
        }} data-ver-entrega>
          {cargando ? 'Abriendo…' : `Ver ${NOMBRE_FORMATO[entrega.kind].toLowerCase()} (${formatoTamano(f.size)})`}
        </Button>
        {error && <p className="mt-1 text-sm text-danger" role="alert">{error}</p>}
      </div>
    )
  return (
    <div className="mt-2 space-y-2" data-vista-entrega={entrega.kind}>
      {f.mimeType.startsWith('image/') && <img src={url} alt={`Foto entregada: ${f.name}`} className="max-h-72 rounded-xl border border-line object-contain" />}
      {f.mimeType.startsWith('audio/') && <audio src={url} controls className="w-full max-w-md" aria-label={`Audio entregado: ${f.name}`} />}
      {f.mimeType.startsWith('video/') && <video src={url} controls playsInline className="max-h-72 w-full max-w-md rounded-xl bg-black" aria-label={`Video entregado: ${f.name}`} />}
      <a href={url} download={f.name} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-link underline">
        <Icon name="descargar" size={18} /> Descargar {f.name}
      </a>
    </div>
  )
}

/** Grabar audio o video con la cámara y el micrófono del dispositivo (MediaRecorder), sin apps extra. */
function Grabadora({ tipo, onListo }: { tipo: 'audio' | 'video'; onListo: (b: Blob) => void }) {
  const [estado, setEstado] = useState<'inactivo' | 'pidiendo' | 'grabando'>('inactivo')
  const [segundos, setSegundos] = useState(0)
  const [error, setError] = useState('')
  const vivo = useRef<HTMLVideoElement>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const flujo = useRef<MediaStream | null>(null)
  const reloj = useRef<number | undefined>(undefined)
  const max = DURACION_MAX[tipo]
  useEffect(
    () => () => {
      window.clearInterval(reloj.current)
      flujo.current?.getTracks().forEach((t) => t.stop())
    },
    [],
  )
  const soportado = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia
  if (!soportado) return <p className="text-sm text-muted">Este navegador no permite grabar aquí. Graba con la app de tu celular y elige el archivo.</p>

  const detener = () => {
    window.clearInterval(reloj.current)
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }
  const empezar = async () => {
    setError('')
    setEstado('pidiendo')
    try {
      const stream = await navigator.mediaDevices.getUserMedia(tipo === 'audio' ? { audio: true } : { audio: true, video: { width: { ideal: 640 }, height: { ideal: 480 } } })
      flujo.current = stream
      if (vivo.current && tipo === 'video') {
        vivo.current.srcObject = stream
        void vivo.current.play().catch(() => undefined)
      }
      const opciones = tipo === 'audio' ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'] : ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      const mimeType = opciones.find((m) => MediaRecorder.isTypeSupported(m))
      const r = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), ...(tipo === 'audio' ? { audioBitsPerSecond: 64_000 } : { videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 }) })
      const trozos: Blob[] = []
      let total = 0
      r.ondataavailable = (ev) => {
        if (ev.data.size === 0) return
        trozos.push(ev.data)
        total += ev.data.size
        // Antes de pasar el tope, se detiene sola (queda lo grabado hasta ahí).
        if (total > TOPES[tipo] * 0.92) detener()
      }
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        if (vivo.current) vivo.current.srcObject = null
        setEstado('inactivo')
        const base = (r.mimeType || mimeType || `${tipo}/webm`).split(';')[0]!
        if (trozos.length) onListo(new Blob(trozos, { type: base }))
      }
      rec.current = r
      r.start(1000)
      setSegundos(0)
      setEstado('grabando')
      const inicio = Date.now()
      reloj.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - inicio) / 1000)
        setSegundos(s)
        if (s >= max) detener()
      }, 250)
    } catch {
      flujo.current?.getTracks().forEach((t) => t.stop())
      setEstado('inactivo')
      setError(tipo === 'audio' ? 'No pudimos usar el micrófono. Revisa el permiso del navegador o elige un archivo de audio.' : 'No pudimos usar la cámara. Revisa el permiso del navegador o elige un video de tu dispositivo.')
    }
  }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return (
    <div className="space-y-2" data-grabadora={tipo}>
      {tipo === 'video' && <video ref={vivo} muted playsInline aria-hidden="true" className={`${estado === 'grabando' ? '' : 'hidden'} max-h-56 w-full max-w-md rounded-xl bg-black`} />}
      {estado === 'grabando' ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="peligro" icon="detener" onClick={detener} data-detener-grabacion>Detener</Button>
          <span className="text-sm font-semibold text-danger" role="status" aria-live="polite">Grabando {mmss(segundos)} de {mmss(max)}</span>
        </div>
      ) : (
        <Button variant="secundario" icon={tipo === 'audio' ? 'microfono' : 'video'} disabled={estado === 'pidiendo'} onClick={() => void empezar()} data-grabar={tipo}>
          {estado === 'pidiendo' ? 'Pidiendo permiso…' : tipo === 'audio' ? 'Grabar audio' : 'Grabar video'}
        </Button>
      )}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  )
}

function VistaPrevia({ a }: { a: ArchivoListo }) {
  return (
    <div className="space-y-2 rounded-xl border border-line p-3" data-vista-previa={a.formato}>
      {a.tipo.startsWith('image/') && <img src={a.url} alt="Vista previa de la foto" className="max-h-64 rounded-lg object-contain" />}
      {a.tipo.startsWith('audio/') && <audio src={a.url} controls className="w-full" aria-label="Vista previa del audio" />}
      {a.tipo.startsWith('video/') && <video src={a.url} controls playsInline className="max-h-64 w-full rounded-lg bg-black" aria-label="Vista previa del video" />}
      <p className="flex items-center gap-2 text-sm text-muted">
        <Icon name={ICONO_FORMATO[a.formato]} size={18} />
        <span className="min-w-0 break-all">{a.nombre}</span> · {formatoTamano(a.tamano)}
      </p>
    </div>
  )
}

/** Pantalla de entrega: elige formato (solo los permitidos), prepara la entrega con vista previa y la envía. */
function DialogoEntrega({ tarea, studentId, nombreAlumno, open, onClose }: { tarea: Homework; studentId: string; nombreAlumno?: string; open: boolean; onClose: () => void }) {
  const formatos = formatosDe(tarea)
  const [formato, setFormato] = useState<FormatoEntrega>(formatos[0] ?? 'texto')
  const [texto, setTexto] = useState('')
  const [archivo, setArchivo] = useState<ArchivoListo | null>(null)
  const [error, setError] = useState('')
  const [preparando, setPreparando] = useState(false)
  const [progreso, setProgreso] = useState<number | null>(null)
  const [listo, setListo] = useState<HomeworkSubmission | null>(null)
  const { entregar } = useEntregas()
  useEffect(() => () => void (archivo && URL.revokeObjectURL(archivo.url)), [archivo])

  const cambiarFormato = (f: FormatoEntrega) => {
    setFormato(f)
    setArchivo(null)
    setError('')
  }
  const elegir = async (f: FormatoArchivo, blob: Blob, nombre: string) => {
    setError('')
    setPreparando(true)
    try {
      setArchivo(await prepararArchivo(f, blob, nombre))
    } catch (e) {
      setArchivo(null)
      setError(e instanceof Error ? e.message : 'No se pudo usar ese archivo.')
    } finally {
      setPreparando(false)
    }
  }
  const enviar = async () => {
    setError('')
    if (formato === 'texto' && !texto.trim()) return setError('Escribe tu respuesta antes de entregar.')
    if (formato !== 'texto' && !archivo) return setError('Primero elige o graba lo que vas a entregar.')
    setProgreso(0)
    try {
      const e = await entregar(tarea, studentId, { formato, texto: formato === 'texto' ? texto : undefined, archivo: formato === 'texto' ? undefined : archivo ?? undefined }, setProgreso)
      setListo(e)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo entregar. Intenta de nuevo.')
    } finally {
      setProgreso(null)
    }
  }
  const cerrar = () => {
    setArchivo(null)
    setTexto('')
    setError('')
    setListo(null)
    onClose()
  }
  const hoy = todayISO()
  const nombre = `entrega-${tarea.title.toLowerCase().replace(/[^a-z0-9áéíóúñü]+/gi, '-').slice(0, 40)}`

  return (
    <Modal open={open} onClose={cerrar} title={listo ? 'Tarea entregada' : 'Entregar tarea'}>
      {listo ? (
        <div className="space-y-3" data-entrega-lista>
          <Notice tone="exito" icon="check">
            {nombreAlumno ? `Entregaste la tarea de ${nombreAlumno}` : 'Entregaste tu tarea'} ({NOMBRE_FORMATO[listo.kind].toLowerCase()}, versión {listo.version}) el {formatDateTime(listo.at)}.
            {listo.late ? ' Quedó marcada como fuera de tiempo.' : ''}
          </Notice>
          <Button onClick={cerrar} className="w-full">Listo</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="font-semibold text-heading">{tarea.title}</p>
            <p className="text-sm text-muted">Fecha de entrega: {formatDate(tarea.dueDate)}{nombreAlumno ? ` · por ${nombreAlumno}` : ''}</p>
            {tarea.description && <p className="mt-1 text-sm">{tarea.description}</p>}
            {tarea.dueDate < hoy && <p className="mt-2 text-sm font-semibold text-warning">La fecha ya pasó: la entrega quedará marcada como fuera de tiempo.</p>}
          </div>
          {formatos.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-heading">¿Cómo la vas a entregar?</legend>
              <div className="flex flex-wrap gap-2">
                {formatos.map((f) => (
                  <label key={f} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${formato === f ? 'border-primary bg-info-bg text-link' : 'border-line'}`}>
                    <input type="radio" name={`formato-${tarea.id}`} value={f} checked={formato === f} onChange={() => cambiarFormato(f)} className="sr-only" />
                    <Icon name={ICONO_FORMATO[f]} size={18} />
                    {NOMBRE_FORMATO[f]}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <p className="text-sm" data-que-se-pide>{QUE_SE_PIDE[formato]}</p>

          {formato === 'texto' && (
            <div>
              <label htmlFor={`texto-${tarea.id}`} className="mb-1 block text-sm font-semibold text-heading">Tu respuesta</label>
              <Textarea id={`texto-${tarea.id}`} rows={6} maxLength={MAX_TEXTO} value={texto} onChange={(e) => setTexto(e.target.value)} />
              <p className="mt-1 text-xs text-muted">{texto.length.toLocaleString('es-MX')} de {MAX_TEXTO.toLocaleString('es-MX')} caracteres</p>
            </div>
          )}
          {formato !== 'texto' && (
            <div className="space-y-3">
              {archivo ? (
                <>
                  <VistaPrevia a={archivo} />
                  <Button variant="fantasma" icon="girar" onClick={() => setArchivo(null)} data-cambiar-archivo>Cambiar</Button>
                </>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {formato === 'foto' && (
                    <>
                      <FilePickButton icon="camara" accept="image/*" capture="environment" onFile={(f) => void elegir('foto', f, f.name || `${nombre}.jpg`)} disabled={preparando}>Tomar foto</FilePickButton>
                      <FilePickButton icon="subir" accept={ACEPTAR.foto} onFile={(f) => void elegir('foto', f, f.name)} disabled={preparando}>Elegir de la galería</FilePickButton>
                    </>
                  )}
                  {(formato === 'audio' || formato === 'video') && (
                    <>
                      <Grabadora tipo={formato} onListo={(b) => void elegir(formato, b, `${nombre}.${b.type.includes('mp4') ? (formato === 'audio' ? 'm4a' : 'mp4') : 'webm'}`)} />
                      <FilePickButton icon="subir" accept={ACEPTAR[formato]} onFile={(f) => void elegir(formato, f, f.name)} disabled={preparando}>
                        {formato === 'audio' ? 'Elegir audio' : 'Elegir video'}
                      </FilePickButton>
                    </>
                  )}
                  {formato === 'archivo' && (
                    <FilePickButton icon="subir" accept={ACEPTAR.archivo} onFile={(f) => void elegir('archivo', f, f.name)} disabled={preparando}>Elegir archivo</FilePickButton>
                  )}
                </div>
              )}
              {preparando && <p className="text-sm text-muted" role="status">Revisando el archivo…</p>}
            </div>
          )}
          {error && <div role="alert" data-error-entrega><Notice tone="peligro">{error}</Notice></div>}
          {progreso !== null && (
            <div role="status" aria-live="polite" className="text-sm text-muted">
              Enviando… {Math.round(progreso * 100)}%
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><div className="h-full bg-primary" style={{ width: `${Math.round(progreso * 100)}%` }} /></div>
            </div>
          )}
          <Button icon="enviar" className="w-full" disabled={progreso !== null || preparando} onClick={() => void enviar()} data-enviar-entrega>
            Entregar
          </Button>
        </div>
      )}
    </Modal>
  )
}

/** Una tarea con su estado, la última entrega, el comentario de revisión, el historial y el botón «Entregar tarea». */
export function TareaConEntrega({ db, tarea, studentId, nombreAlumno, simple = false, enPagina = false }: { db: Database; tarea: Homework; studentId: string; nombreAlumno?: string; simple?: boolean; /** En la pantalla de la tarea (el título ya está arriba); en una lista, el título la abre. */ enPagina?: boolean }) {
  const { session, esDemo } = useApp()
  const [historial, setHistorial] = useState(false)
  // Mensaje 47: la tarea de un curso del campus la entrega la alumna o el alumno; la familia solo la consulta.
  // Mensaje 53: en la demo pública el campus es de muestra (de consulta): sus tareas no se entregan.
  // Mensaje 54: con la prueba del campus vencida, sus tareas solo se consultan.
  const campusVencido = useCampusSoloLectura()
  const soloConsulta = !!tarea.courseId && (session.role === 'familia' || esDemo || campusVencido)
  const hoy = todayISO()
  const estado = estadoTarea(db, tarea, studentId, hoy)
  const entregas = entregasDe(db, tarea.id, studentId)
  const ultima = entregas[0]
  const formatos = formatosDe(tarea)
  return (
    <div data-tarea={tarea.id} className={enPagina ? '' : 'tarjeta-tocable'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {!enPagina && <p className={`font-bold text-heading ${simple ? 'text-lg' : ''}`}><TituloEnlace to={rutaTarea(session, tarea, studentId)}>{tarea.title}</TituloEnlace></p>}
          <p className={`text-muted ${simple ? 'text-base' : 'text-sm'}`}><SubjectTag db={db} id={tarea.subjectId} /> · entregar el {formatDate(tarea.dueDate)}</p>
        </div>
        <EstadoEntrega estado={estado} />
      </div>
      {(enPagina || !simple) && tarea.description && <p className={enPagina ? 'mt-2 whitespace-pre-wrap' : 'mt-1 text-sm'}>{tarea.description}</p>}
      {formatos.length > 0 && <p className="mt-1 text-xs text-muted">Se entrega como: {formatos.map((f) => NOMBRE_FORMATO[f].toLowerCase()).join(', ')}</p>}
      {ultima && (
        <div className="mt-2 rounded-xl bg-surface-2 p-3 text-sm" data-ultima-entrega>
          <p>
            <strong>Entregada</strong> el {formatDateTime(ultima.at)} por {quienEntrego(ultima)} · {NOMBRE_FORMATO[ultima.kind].toLowerCase()}
            {ultima.version > 1 ? ` · versión ${ultima.version}` : ''}{ultima.late ? ' · fuera de tiempo' : ''}
          </p>
          {ultima.status === 'revisada' && (
            <p className="mt-1" data-comentario-revision>
              <strong>Revisada</strong>{ultima.reviewedBy ? ` por ${ultima.reviewedBy.name}` : ''}{ultima.reviewComment ? `: «${ultima.reviewComment}»` : '.'}
            </p>
          )}
          {typeof ultima.score === 'number' && (
            <p className="mt-1" data-calificacion-entrega>
              <strong>Calificación:</strong> {formatScore(levelOfGroup(db, tarea.groupId), ultima.score)}
            </p>
          )}
          <ArchivoEntrega entrega={ultima} />
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {puedeEntregar(tarea) && !soloConsulta && (
          <Button variant={ultima ? 'secundario' : 'primario'} icon="subir" onClick={() => abrirEntrega({ tareaId: tarea.id, studentId, nombreAlumno })} data-entregar-tarea={tarea.id}>
            {ultima ? 'Volver a entregar' : 'Entregar tarea'}
          </Button>
        )}
        {entregas.length > 1 && (
          <Button variant="fantasma" icon="historial" aria-expanded={historial} onClick={() => setHistorial(!historial)}>
            Historial ({entregas.length})
          </Button>
        )}
      </div>
      {esDemo && tarea.courseId && session.role === 'alumno' && puedeEntregar(tarea) && (
        <p className="mt-1 text-xs text-muted" data-entrega-campus-demo>En la demo, las tareas del campus son de muestra: se consultan, pero no se entregan.</p>
      )}
      {historial && (
        <ol className="mt-2 space-y-1 text-sm text-muted" aria-label="Historial de entregas">
          {entregas.map((e) => (
            <li key={e.id}>Versión {e.version}: {formatDateTime(e.at)} · {NOMBRE_FORMATO[e.kind].toLowerCase()} · {quienEntrego(e)}{e.late ? ' · fuera de tiempo' : ''}{e.status === 'revisada' ? ' · revisada' : ''}</li>
          ))}
        </ol>
      )}
    </div>
  )
}
