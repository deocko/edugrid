// Mensaje 113 — panel del chat de ayuda: preguntas frecuentes con respuesta inmediata, campo para escribir y, si la
// respuesta no está aquí, un formulario corto para que EDUGRID contacte a la persona. Las respuestas son fijas
// (src/lib/ayuda.ts); lo que se escribe no sale del navegador, salvo los datos que la persona decide enviar.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { cuentaApi, ErrorApi, hayServidor } from '../data/cuenta'
import type { Role } from '../data/types'
import { FRECUENTES, responder, respuestaDe, type Respuesta, type Tema } from '../lib/ayuda'
import { LARGO, revisarContacto, type CampoContacto, type DatosContacto } from '../lib/contactoAyuda'
import { useIdioma } from '../lib/idioma'
import { ayudaDe, type TextosAyuda } from '../lib/idiomaAyuda'
import { FiguraAyuda } from './ChatAyuda'
import { Icon } from './Icon'
import { Button, Field, Input, Textarea } from './ui'

type Mensaje = { de: 'persona'; texto: string } | { de: 'edugrid'; r: Respuesta }
const VACIO: DatosContacto = { nombre: '', escuela: '', correo: '', telefono: '', mensaje: '' }
const ENLACE = 'inline-flex min-h-11 items-center rounded-xl border border-link/40 bg-surface px-3 text-sm font-semibold text-link no-underline hover:bg-info-bg sencillo:min-h-14'

export function PanelAyuda({ abierto, rol, alCerrar }: { abierto: boolean; rol: Role | null; alCerrar: (devolverFoco?: boolean) => void }) {
  const { t, idioma } = useIdioma()
  const A = ayudaDe(idioma)
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [pregunta, setPregunta] = useState('')
  const [contacto, setContacto] = useState<DatosContacto | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const fin = useRef<HTMLDivElement>(null)
  const id = useId()
  // El alumnado suele ser menor de edad: a sus cuentas no se les piden datos. Sin servidor no hay dónde guardarlos.
  const puedeDejarDatos = hayServidor() && rol !== 'alumno'
  const sencillo = document.documentElement.classList.contains('modo-sencillo')

  useEffect(() => {
    if (!abierto) return
    panel.current?.focus({ preventScroll: true })
    const tecla = (e: KeyboardEvent) => {
      // Si encima hay una ventana o el panel de accesibilidad, Escape es para ellos.
      if (e.key !== 'Escape' || document.querySelector('dialog[open], [data-panel-accesibilidad]')) return
      e.stopPropagation()
      alCerrar()
    }
    document.addEventListener('keydown', tecla, true)
    return () => document.removeEventListener('keydown', tecla, true)
  }, [abierto, alCerrar])

  // Queda a la vista lo que se puede tocar y, sobre todo, la última respuesta desde su primer renglón.
  useEffect(() => {
    if (!mensajes.length) return
    fin.current?.scrollIntoView({ block: 'nearest' })
    fin.current?.previousElementSibling?.scrollIntoView({ block: 'nearest' })
  }, [mensajes.length, contacto])

  const agregar = (texto: string, r: Respuesta) => setMensajes((m) => [...m, { de: 'persona', texto }, { de: 'edugrid', r }])
  const elegir = (tema: Tema) => agregar(A.temas[tema as keyof typeof A.temas], respuestaDe(tema, t, idioma, rol))
  const preguntar = (e: FormEvent) => {
    e.preventDefault()
    const p = pregunta.trim()
    if (!p) return
    agregar(p, responder(p, t, idioma, rol))
    setPregunta('')
  }
  const ultima = mensajes.findLast((m) => m.de === 'persona')?.texto ?? ''
  const vistos = new Set(mensajes.map((m) => (m.de === 'edugrid' ? m.r.tema : null)))
  const porVer = FRECUENTES.filter((f) => !vistos.has(f))

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-labelledby={`${id}-titulo`}
      tabIndex={-1}
      hidden={!abierto}
      className="chat-panel pointer-events-auto mr-3 flex w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-[0_8px_30px_rgb(16_29_50/0.25)] outline-none sm:mr-4 sm:w-96 dark:shadow-[0_8px_30px_rgb(0_0_0/0.6)] [&[hidden]]:hidden"
      data-panel-chat
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-2">
        <FiguraAyuda size={32} />
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-titulo`} className="text-base leading-tight font-bold text-heading">{A.titulo}</h2>
          <p className="text-xs text-muted">{t.layout.eslogan}</p>
        </div>
        <button type="button" onClick={() => alCerrar()} className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-heading sencillo:size-14" aria-label={A.cerrar} data-cerrar-chat>
          <Icon name="cerrar" />
        </button>
      </div>

      {contacto ? (
        <Formulario
          A={A}
          datos={contacto}
          alCambiar={setContacto}
          alVolver={() => setContacto(null)}
          alGuardar={() => {
            setContacto(null)
            setMensajes((m) => [...m, { de: 'edugrid', r: { tema: 'gracias', texto: A.contacto.listo } }])
            panel.current?.focus({ preventScroll: true })
          }}
          alSalir={() => alCerrar(false)}
        />
      ) : (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" role="log" aria-label={A.conversacion} tabIndex={0} data-conversacion>
            <Burbuja quien={A.edugrid}>{sencillo ? A.saludoSencillo : A.saludo}</Burbuja>
            {mensajes.map((m, i) =>
              m.de === 'persona' ? (
                <div key={i} className="ml-8 flex justify-end">
                  <p className="rounded-2xl rounded-br-md bg-primary px-3 py-2 text-sm break-words whitespace-pre-wrap text-on-primary [overflow-wrap:anywhere] sencillo:text-base">
                    <span className="sr-only">{A.tu} </span>
                    {m.texto}
                  </p>
                </div>
              ) : (
                <Burbuja key={i} quien={A.edugrid} tema={m.r.tema ?? 'sin-respuesta'}>
                  {m.r.texto}
                  {m.r.tema === null && ` ${puedeDejarDatos ? A.ofrecer : rol === 'alumno' ? A.ofrecerAlumno : ''}`}
                  {m.r.lista && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-5">
                      {m.r.lista.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  )}
                  {m.r.nota && <span className="mt-2 block">{m.r.nota}</span>}
                  {/* `empty:` no deja hueco cuando no hay a dónde ir. */}
                  <span className="mt-2 flex flex-wrap gap-2 empty:hidden">
                    {m.r.enlaces?.map((e) => (
                      <a key={e.a} href={`#${e.a}`} onClick={() => alCerrar(false)} className={ENLACE}>{e.texto}</a>
                    ))}
                    {m.r.tema === null && !puedeDejarDatos && rol !== 'alumno' && (
                      <a href="#/preguntas-frecuentes" onClick={() => alCerrar(false)} className={ENLACE}>{A.verPreguntas}</a>
                    )}
                  </span>
                </Burbuja>
              ),
            )}
            <div ref={fin} className="flex flex-wrap gap-2">
              {porVer.map((f) => (
                <button key={f} type="button" onClick={() => elegir(f)} className={`${ENLACE} cursor-pointer text-left`} data-frecuente={f}>
                  {A.temas[f as keyof typeof A.temas]}
                </button>
              ))}
              {puedeDejarDatos && mensajes.length > 0 && (
                <Button icon="persona" className="sencillo:min-h-14" onClick={() => setContacto({ ...VACIO, mensaje: ultima.slice(0, LARGO.mensaje) })} data-dejar-datos>
                  {A.dejarDatos}
                </Button>
              )}
            </div>
          </div>
          <form onSubmit={preguntar} className="flex shrink-0 items-center gap-2 border-t border-line p-3">
            <Input value={pregunta} onChange={(e) => setPregunta(e.target.value)} aria-label={A.escribe} placeholder={A.escribe} maxLength={LARGO.mensaje} enterKeyHint="send" autoComplete="off" className="min-w-0 flex-1 sencillo:min-h-14" data-pregunta />
            <button type="submit" className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary [--i3:var(--c-primary)] hover:bg-primary-hover sencillo:size-14" aria-label={A.enviar}>
              <Icon name="enviar" />
            </button>
          </form>
        </>
      )}
    </div>
  )
}

function Burbuja({ quien, tema, children }: { quien: string; tema?: string; children: React.ReactNode }) {
  return (
    <div className="mr-4 rounded-2xl rounded-bl-md bg-surface-2 px-3 py-2 text-sm text-ink sencillo:text-base" data-respuesta={tema}>
      <span className="sr-only">{quien} </span>
      {children}
    </div>
  )
}

function Formulario({ A, datos, alCambiar, alVolver, alGuardar, alSalir }: { A: TextosAyuda; datos: DatosContacto; alCambiar: (d: DatosContacto) => void; alVolver: () => void; alGuardar: () => void; alSalir: () => void }) {
  const C = A.contacto
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const trampa = useRef<HTMLInputElement>(null)
  const forma = useRef<HTMLFormElement>(null)
  useEffect(() => forma.current?.querySelector('input')?.focus(), [])

  const campo = (k: keyof DatosContacto) => ({
    name: k,
    value: datos[k],
    maxLength: LARGO[k],
    className: 'sencillo:min-h-14',
    onChange: (e: { target: { value: string } }) => alCambiar({ ...datos, [k]: e.target.value }),
  })
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const { datos: limpios, falta } = revisarContacto(datos)
    if (falta) {
      setError(C.errores[falta])
      forma.current?.querySelector<HTMLElement>(`[name="${(falta === 'medio' ? 'correo' : falta) satisfies CampoContacto}"]`)?.focus()
      return
    }
    setEnviando(true)
    setError('')
    try {
      await cuentaApi.contactoAyuda({ ...limpios, sitio: trampa.current?.value ?? '' })
      alGuardar()
    } catch (x) {
      setError(x instanceof ErrorApi && x.message ? x.message : C.error)
      setEnviando(false)
    }
  }

  return (
    <form ref={forma} onSubmit={(e) => void enviar(e)} noValidate className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3" data-contacto>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-base font-bold text-heading">{C.titulo}</h3>
        <button type="button" onClick={alVolver} className="inline-flex min-h-11 items-center text-sm font-semibold text-link underline">{C.volver}</button>
      </div>
      <p className="text-sm text-ink" data-aviso-menores>{C.menores}</p>
      <Field label={C.nombre}>{(id) => <Input id={id} {...campo('nombre')} autoComplete="name" required />}</Field>
      <Field label={C.escuela}>{(id) => <Input id={id} {...campo('escuela')} autoComplete="organization" required />}</Field>
      <Field label={C.correo}>{(id) => <Input id={id} {...campo('correo')} type="email" autoComplete="email" />}</Field>
      <Field label={C.telefono} hint={C.medio}>{(id) => <Input id={id} {...campo('telefono')} type="tel" autoComplete="tel" />}</Field>
      <Field label={C.mensaje}>{(id) => <Textarea id={id} {...campo('mensaje')} rows={2} />}</Field>
      {/* Campo trampa: las personas no lo ven; si llega lleno, es un programa y no se guarda. */}
      <div aria-hidden="true" className="sr-only">
        <input ref={trampa} name="sitio" tabIndex={-1} autoComplete="off" />
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <p className="text-sm text-muted">
        {C.privacidad}{' '}
        <a href="#/aviso-privacidad" onClick={alSalir} className="font-semibold text-link underline">{C.aviso}</a>
      </p>
      <Button type="submit" className="w-full sencillo:min-h-14" disabled={enviando}>{enviando ? C.enviando : C.enviar}</Button>
    </form>
  )
}
