import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link, useLocation } from 'react-router'
import { artFor, rubroDe } from '../layout/headerArt'
import { useColorGrupo } from '../lib/coloresGrupo'
import { appearanceOf } from '../lib/appearance'
import { useEnPila } from '../lib/enPila'
import { Cabeza, ConEsquina, PieDePila } from './Cabeza'
import { HeaderArt } from './HeaderArt'
import { Icon, IconoCaja, IconoGigante, type IconName } from './Icon'
import type { Session } from '../data/types'
import { useStore } from '../state/context'
import { useIdioma } from '../lib/idioma'
import { puedeIr } from '../lib/destinos'
import { useAtrasCierra, useEstadoPantalla } from '../lib/regreso'
import { useVista } from '../lib/modoSencillo'

type Variant = 'primario' | 'secundario' | 'fantasma' | 'peligro'

const VARIANT: Record<Variant, string> = {
  primario: '[--i3:var(--c-primary)] bg-primary text-on-primary hover:bg-primary-hover border border-transparent',
  secundario: 'boton-claro bg-surface text-link border border-link/40 hover:bg-info-bg hover:border-link',
  fantasma: 'bg-transparent text-link border border-transparent hover:bg-info-bg',
  peligro: 'bg-danger-bg text-danger border border-danger/40 hover:brightness-95',
}

const BASE = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100'

export function Button({ variant = 'primario', icon, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName }) {
  return (
    <button type="button" className={`${BASE} ${VARIANT[variant]} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  )
}

/**
 * Botón para elegir un archivo. Es una etiqueta que envuelve al campo de archivo: el toque llega
 * directo al campo (sin `click()` desde código), que es lo que piden los navegadores de celular y
 * las vistas incrustadas para abrir la galería o la cámara.
 */
export function FilePickButton({ variant = 'secundario', icon, children, accept, capture, disabled, onFile, className = '' }: { variant?: Variant; icon?: IconName; children: ReactNode; accept: string; capture?: 'user' | 'environment'; disabled?: boolean; onFile: (file: File) => void; className?: string }) {
  return (
    <label className={`${BASE} ${VARIANT[variant]} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-trazo ${disabled ? 'pointer-events-none opacity-60' : ''} ${className}`}>
      {icon && <Icon name={icon} size={18} />}
      {children}
      <input
        type="file"
        accept={accept}
        capture={capture}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
    </label>
  )
}

export function LinkButton({ to, variant = 'primario', icon, children, className = '' }: { to: string; variant?: Variant; icon?: IconName; children: ReactNode; className?: string }) {
  const { session } = useStore()
  // Mensaje 86: un botón nunca ofrece una pantalla que el perfil no puede abrir.
  if (!puedeIr(session, to)) return null
  return (
    <Link to={to} className={`${BASE} ${VARIANT[variant]} no-underline ${className}`}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </Link>
  )
}

/** Cómo van las tarjetas de contenido según lo que la escuela eligió en Marca: color de la sección, uno fijo o sin color. */
function useTarjetas() {
  const { session, db } = useStore()
  return session && db ? appearanceOf(db.meta).cards : 'seccion'
}

/** Mensaje 108, «Mosaico»: tarjeta de contenido. Es una pieza del color de la sección con el título grande, y su contenido va en
 * un panel claro. `seccion`: la ruta de la que habla, si no es la de la pantalla; pone su color y su ícono enorme.
 * Mensaje 121: en un grupo manda el color que le tocó ahí; sin título, ese color es el marco del panel (`clasePanel` lo ajusta).
 * Mensaje 122: en una pila lleva la cabeza de su pestaña; `titular` es su título con enlace, cuando abre algo. */
export function Card({ children, className = '', clasePanel = '', title, titular, action, seccion, as: As = 'section' }: { children: ReactNode; className?: string; clasePanel?: string; title?: ReactNode; titular?: ReactNode; action?: ReactNode; seccion?: string; as?: 'section' | 'div' | 'article' }) {
  const deSeccion = useTarjetas() === 'seccion' && seccion ? rubroDe(seccion) : ''
  const deGrupo = useColorGrupo(`tarjeta:${typeof title === 'string' ? title : ''}`)
  const propio = deGrupo ?? deSeccion
  const enPila = useEnPila()
  if (enPila)
    return (
      <As className={`${propio} ${title || action ? '' : 'marco'} mosaico sombra-tarjeta flex min-w-0 flex-col ${className}`} data-tarjeta-contenido>
        <div className="banda">
          <Cabeza as="h2">{titular}</Cabeza>
          {action}
        </div>
        <div className={`panel min-w-0 flex-1 ${clasePanel}`}>{children}</div>
        <PieDePila />
      </As>
    )
  if (!title && !action && deGrupo)
    return (
      <As className={`${deGrupo} marco mosaico sombra-tarjeta flex min-w-0 flex-col ${className}`} data-tarjeta-contenido>
        <div className={`panel min-w-0 flex-1 ${clasePanel}`}>{children}</div>
      </As>
    )
  if (!title && !action) return <As className={`card-tint sombra-tarjeta min-w-0 rounded-[1.75rem] border p-4 sm:p-6 ${className} ${clasePanel}`} data-tarjeta-contenido>{children}</As>
  return (
    <As className={`${propio} mosaico sombra-tarjeta flex min-w-0 flex-col ${className}`} data-tarjeta-contenido>
      <div className={`banda flex items-center gap-3 ${seccion ? 'min-h-22 overflow-hidden' : ''}`}>
        <div className={`flex min-w-0 flex-1 ${seccion ? 'flex-col items-start [&>.liga-solida]:-ml-2' : 'flex-wrap items-center justify-between gap-x-3 gap-y-1'}`}>
          {title && <h2 className="min-w-0 text-lg leading-snug font-extrabold tracking-tight text-heading">{title}</h2>}
          {action}
        </div>
        {seccion && <IconoGigante name={artFor(seccion).icon} size={96} className="-my-8 -mr-5 size-24 translate-y-2 sm:-mr-4" />}
      </div>
      <div className="panel min-w-0 flex-1">{children}</div>
    </As>
  )
}

/** Acciones sueltas de un encabezado: sin fragmentos y sin las ligas que el perfil no puede abrir (no ocupan lugar). */
const accionesDe = (session: Session | null, nodo: ReactNode): ReactNode[] =>
  Children.toArray(nodo).flatMap((n) => {
    if (!isValidElement<{ children?: ReactNode; to?: string }>(n)) return [n]
    if (n.type === Fragment) return accionesDe(session, n.props.children)
    return n.type === LinkButton && !puedeIr(session, n.props.to ?? '') ? [] : [n]
  })

/**
 * Tarjeta principal: el encabezado de cada pantalla. Mensaje 100: mide siempre `--alto-principal` (index.css), en todos
 * los perfiles y rubros, para que al cambiar de pantalla no brinque. Mensaje 102: lleva solo el ícono de la sección, el
 * título y el apoyo (dos renglones); un texto que no cabe se acorta donde se escribe y los nombres que captura la escuela
 * se recortan con «…». Todos los botones (`actions` y luego `masAcciones`) van juntos en un bloque debajo de la tarjeta.
 *
 * Mensaje 88, en modo sencillo: `corto` es su nombre breve; el subtítulo solo queda si es un `dato` (fecha, grupo) y no
 * una explicación; de los botones queda el primero, y «Ver todo» muestra la pantalla completa. `sinVerTodo`: la pantalla
 * trae su propio botón.
 */
export function PageHeader({ title: completo, corto, subtitle, dato = false, actions, masAcciones, sinVerTodo = false }: { title: string; corto?: string; subtitle?: ReactNode; dato?: boolean; actions?: ReactNode; masAcciones?: ReactNode; sinVerTodo?: boolean }) {
  const { sencillo, esencial, alternar } = useVista()
  const { t } = useIdioma()
  const title = sencillo && corto ? corto : completo
  const { pathname } = useLocation()
  const { session } = useStore()
  const verTodo = sencillo && !sinVerTodo
  const acciones = accionesDe(session, actions)
  const mas = accionesDe(session, masAcciones)
  const hayAccesos = acciones.length + mas.length > 0
  // En el celular van de dos en dos; si son nones, el primero (el principal) ocupa su propio renglón.
  const nones = mas.length === 0 && !esencial && (acciones.length + (verTodo ? 1 : 0)) % 2 === 1
  const cinco = verTodo && !esencial && acciones.length > 0 && mas.length > 0
  return (
    <>
      <header className={`tarjeta-principal solido sombra-tarjeta relative isolate mb-6 flex flex-col justify-center overflow-hidden rounded-[1.75rem] px-4 sm:px-8 ${rubroDe(pathname)}`} data-tarjeta-principal>
        <HeaderArt art={artFor(pathname)} />
        <div className="tarjeta-texto relative min-w-0 max-w-[calc(100%-3.75rem)] sm:max-w-[calc(100%-15.5rem)]">
          <h1 className="tarjeta-titulo font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="tarjeta-apoyo sm:mt-1" data-apoyo data-extra={dato ? undefined : ''}>{subtitle}</p>}
        </div>
      </header>
      {(hayAccesos || verTodo) && (
        <div className="accesos no-print" data-accesos data-nones={nones || undefined} data-cinco={cinco || undefined} data-solo-ver-todo={hayAccesos ? undefined : ''}>
          {acciones.length > 0 && <div className="contents" data-acciones>{acciones}</div>}
          {mas.length > 0 && <div className="contents" data-mas-acciones data-extra="">{mas}</div>}
          {verTodo && (
            <Button variant="secundario" onClick={alternar} data-ver-todo>
              {esencial ? t.panel.sencillo.verTodo : t.panel.sencillo.verMenos}
            </Button>
          )}
        </div>
      )}
    </>
  )
}

/**
 * El nombre completo debajo de la tarjeta, solo cuando ella lo recorta con «…» (Mensajes 100 y 106): depende del ancho y
 * de la letra que eligió cada persona, así que se mide.
 */
export function TituloCompleto({ children: nombre }: { children: string }) {
  const [recortado, setRecortado] = useState(false)
  useLayoutEffect(() => {
    const h1 = document.querySelector('#contenido [data-tarjeta-principal] h1')
    if (!h1) return
    const medir = () => setRecortado(h1.scrollHeight > h1.clientHeight + 1)
    medir()
    let viva = true
    void document.fonts?.ready.then(() => viva && medir())
    const observador = new ResizeObserver(medir)
    observador.observe(h1)
    return () => {
      viva = false
      observador.disconnect()
    }
  }, [nombre])
  return recortado && <p className="mb-3 font-bold break-words text-heading" data-titulo-completo>{nombre}</p>
}

export type Tone = 'neutro' | 'exito' | 'aviso' | 'peligro' | 'info'

const TONE: Record<Tone, string> = {
  neutro: 'bg-surface-2 text-ink',
  exito: 'bg-success-bg text-success',
  aviso: 'bg-warning-bg text-warning',
  peligro: 'bg-danger-bg text-danger',
  info: 'bg-info-bg text-info',
}

export function Badge({ tone = 'neutro', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE[tone]}`}>{children}</span>
}

/** Marca DEMO de un documento o función de muestra (por ejemplo, el CFDI). Que la escuela es de ejemplo se avisa solo al pie (Mensaje 89). */
export function DemoBadge({ label }: { label?: string }) {
  const { t } = useIdioma()
  return (
    <span className="inline-flex items-center rounded-md border border-warning/50 bg-warning-bg px-2 py-0.5 text-xs font-bold tracking-wide text-warning" title={t.panel.comunes.demoTitulo}>
      {label ?? t.panel.comunes.demo}
    </span>
  )
}

export function EmptyState({ icon = 'libro', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl bg-surface-2 px-4 py-8 text-center" data-estado-vacio>
      <span aria-hidden="true" className="relative mb-2 inline-flex p-3">
        <span className="absolute inset-0 rotate-12 rounded-[34%] bg-[var(--r)] opacity-15" />
        <IconoCaja name={icon} size={44} medida="size-18" className="relative" />
      </span>
      <p className="font-semibold text-heading">{title}</p>
      {children && <p className="max-w-md text-sm text-muted" data-extra="">{children}</p>}
      {action}
    </div>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useIdioma()
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3 py-16 text-muted">
      <svg className="eg-spin" width="32" height="32" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" fill="none" />
        <path d="M22 12a10 10 0 0 0-10-10" stroke="var(--c-accent)" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
      <span>{label ?? t.panel.comunes.cargando}</span>
    </div>
  )
}

export function ErrorState({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  const { t } = useIdioma()
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-danger/40 bg-danger-bg px-4 py-10 text-center text-danger">
      <Icon name="alerta" size={28} />
      <p className="font-bold">{title ?? t.panel.comunes.algoSalioMal}</p>
      {children && <div className="max-w-md text-sm">{children}</div>}
      {action}
    </div>
  )
}

export function Notice({ tone = 'info', icon = 'alerta', children }: { tone?: Tone; icon?: IconName; children: ReactNode }) {
  return (
    <div className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm ${TONE[tone]}`}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

const TONE_TEXT: Record<Tone, string> = { neutro: 'text-link', exito: 'text-success', aviso: 'text-warning', peligro: 'text-danger', info: 'text-link' }

/**
 * Indicador del tablero. Es interactivo: con `to` lleva a la información que resume; con `details`
 * abre el listado en una ventana. `progress` (0 a 1) dibuja una barra cuando el dato es «parte de».
 */
export function Stat({
  label,
  value,
  hint,
  icon,
  tone = 'neutro',
  to,
  action,
  progress,
  details,
  seccion = to,
  ancha = false,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: IconName
  tone?: Tone
  to?: string
  action?: string
  progress?: number
  details?: ReactNode
  /** Ruta de la sección que da el color, cuando el indicador abre una lista y no una pantalla. */
  seccion?: string
  /** Pieza ancha del mosaico: ocupa dos columnas, para lo primero que hay que ver o una cantidad larga. */
  ancha?: boolean
}) {
  const [open, setOpen] = useEstadoPantalla(`lista:${label}`, false)
  const { t } = useIdioma()
  const { session } = useStore()
  const pct = progress === undefined ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100)
  // Mensaje 86: sin permiso para abrir su destino, el indicador queda informativo.
  const liga = to && puedeIr(session, to) ? to : undefined
  const interactive = !!(liga || details)
  // Mensaje 108: el indicador va en el color sólido de la sección que abre (sin liga, en el de su pantalla).
  const tarjetas = useTarjetas()
  // Mensaje 121: en un grupo, el que le tocó, para que no lo repita otra tarjeta.
  const deGrupo = useColorGrupo(`dato:${label}`)
  const solido = tarjetas !== 'blanco' || !!deGrupo
  const urgente = tone === 'aviso' || tone === 'peligro' ? tone : undefined
  const acento = solido ? 'text-heading' : TONE_TEXT[tone]
  // El dato manda: entre más corto, más grande. Una cantidad de dinero cabe completa desde 360 px.
  const largo = typeof value === 'string' || typeof value === 'number' ? String(value).length : 12
  const medida = largo <= 4 ? 'text-[2.625rem] sm:text-5xl' : largo <= 7 || ancha ? 'text-3xl sm:text-4xl amplio:text-[1.375rem] ancho:text-3xl' : 'text-lg min-[400px]:text-xl sm:text-2xl'
  const enPila = useEnPila()
  const cifra = (
    <>
      {!enPila && <span className="block text-sm leading-5 font-bold text-heading">{label}</span>}
      <span className={`mt-1 block leading-none font-extrabold tracking-tight tabular-nums break-words text-heading ${medida}`}>{value}</span>
      {pct !== null && (
        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${label}: ${pct}%`}>
          <span className={`block h-full rounded-full bg-current ${acento}`} style={{ width: `${pct}%` }} />
        </span>
      )}
    </>
  )
  const apoyo = hint && <span className="mt-2 block text-xs text-muted" data-extra="">{hint}</span>
  const abrir = interactive && (
    <span className={`inline-flex items-center gap-0.5 font-bold ${ancha ? 'text-sm' : 'text-xs'} ${acento}`}>
      {action ?? (details ? t.panel.comunes.verLista : t.panel.comunes.ver)}
      <Icon name="derecha" size={14} className="transition group-hover:translate-x-0.5" />
    </span>
  )
  const body = enPila ? (
    <>
      <Cabeza />
      {largo > 4 && cifra}
      <ConEsquina tono={urgente}>
        {largo <= 4 && cifra}
        {apoyo}
        <span className="mt-auto block pt-1">{abrir}</span>
      </ConEsquina>
    </>
  ) : ancha ? (
    <span className="flex flex-1 items-end gap-3">
      <span className="flex min-w-0 flex-1 flex-col self-stretch">
        {cifra}
        {apoyo}
        <span className="mt-auto block pt-1">{abrir}</span>
      </span>
      {icon && <IconoGigante name={icon} size={104} tono={urgente} className="-mt-4 -mr-7 -mb-6 size-26 sm:size-30 amplio:size-24 ancho:size-30" />}
    </span>
  ) : (
    <>
      {cifra}
      {apoyo}
      <span className="mt-auto flex items-end justify-between gap-1.5 pt-1">
        <span className="min-w-0 flex-1">{abrir}</span>
        {icon && <IconoGigante name={icon} size={76} tono={urgente} className="-mr-7 -mb-6 size-17 sm:size-24 amplio:size-18 ancho:size-24" />}
      </span>
    </>
  )
  const box = `${solido ? 'solido' : 'card-tint border'} ${deGrupo ?? (tarjetas === 'seccion' && seccion ? rubroDe(seccion) : '')} ${ancha ? 'col-span-2' : ''} sombra-tarjeta group flex h-full ${ancha ? '' : 'min-h-38'} min-w-0 flex-col overflow-hidden rounded-[1.75rem] p-4 text-left sm:p-5`
  const hover = 'tarjeta-viva no-underline'
  const pieza = { 'data-ancha': ancha ? '' : undefined }
  if (liga) return <Link to={liga} {...pieza} className={`${box} ${hover}`}>{body}</Link>
  if (details)
    return (
      <>
        <button type="button" {...pieza} onClick={() => setOpen(true)} className={`${box} ${hover} w-full cursor-pointer`} aria-haspopup="dialog">{body}</button>
        <Modal open={open} onClose={() => setOpen(false)} title={label}>{details}</Modal>
      </>
    )
  return <div {...pieza} className={box}>{body}</div>
}

const FIELD = 'block w-full min-h-11 rounded-xl border border-line bg-surface px-3 py-2 text-ink placeholder:text-muted focus:border-trazo'

export function Field({ label, hint, children, id }: { label: string; hint?: string; children: (id: string) => ReactNode; id?: string }) {
  const auto = useId()
  const fieldId = id ?? auto
  return (
    <div className="min-w-0">
      <label htmlFor={fieldId} className="mb-1 block text-sm font-semibold text-heading">
        {label}
      </label>
      {children(fieldId)}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

export function Input({ className = '', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${FIELD} ${className}`} {...rest} />
}

export function Select({ className = '', children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${FIELD} ${className}`} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${FIELD} ${className}`} {...rest} />
}

/** `relative`: sin él, los textos solo para lector de pantalla de las últimas columnas ensanchan la página en el celular. */
export function Table({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className="w-full border-collapse text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  )
}

export const TH = 'border-b border-line px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted'
export const TD = 'border-b border-line px-3 py-2.5 align-top'

export function Tabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${value === o.value ? 'bg-surface text-heading shadow-sm' : 'text-muted hover:text-heading'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useIdioma()
  // Mensaje 86: el atrás del navegador o el gesto del celular cierra la ventana y se queda en la pantalla.
  useAtrasCierra(open, onClose)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      // Al cerrarse por código, el navegador avisa después: ya está cerrada y no se repite (movería la pantalla siguiente).
      onClose={open ? onClose : undefined}
      aria-label={title}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-3xl border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-navy/60"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="text-lg font-bold text-heading">{title}</h2>
        <button type="button" onClick={onClose} className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2" aria-label={t.panel.comunes.cerrar}>
          <Icon name="cerrar" />
        </button>
      </div>
      <div className="max-h-[75vh] min-w-0 overflow-x-hidden overflow-y-auto px-5 py-4">{open && children}</div>
    </dialog>
  )
}

export function Avatar({ name, size = 40, src }: { name: string; size?: number; src?: string | null }) {
  if (src) return <img src={src} alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover ring-2 ring-cyan/60" />
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  return (
    <span aria-hidden="true" style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.34)) }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-navy font-bold text-white ring-2 ring-cyan/60">
      {initials}
    </span>
  )
}

/**
 * Interruptor de encendido/apagado (sí/no, activar/desactivar).
 * Para una sola opción binaria que surte efecto al momento. Para aceptar términos o
 * elegir varios elementos de una lista se siguen usando casillas.
 */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  icons,
  knob,
  hideLabel,
  className = '',
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
  icons?: { off: IconName; on: IconName }
  /** Texto corto dentro de la perilla (por ejemplo ES / EN), en lugar de íconos. */
  knob?: { off: string; on: string }
  hideLabel?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div className={`flex min-h-11 items-center gap-3 ${className}`}>
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        aria-label={hideLabel && typeof label === 'string' ? label : undefined}
        aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`group relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? 'border-trazo bg-trazo' : 'border-muted bg-surface-2'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center rounded-full shadow-sm transition-all duration-200 motion-reduce:transition-none ${
            checked ? 'size-5 translate-x-[1.375rem] bg-white text-trazo' : `translate-x-1 ${icons || knob ? 'size-5 bg-muted text-surface' : 'size-4 bg-muted'}`
          }`}
        >
          {icons && <Icon name={checked ? icons.on : icons.off} size={13} />}
          {knob && <span className="text-[0.5625rem] leading-none font-extrabold">{checked ? knob.on : knob.off}</span>}
        </span>
      </button>
      {!hideLabel && (
        <span className="min-w-0">
          <label htmlFor={id} className="block cursor-pointer text-sm font-medium text-ink">
            {label}
          </label>
          {description && (
            <span id={`${id}-d`} className="block text-xs text-muted">
              {description}
            </span>
          )}
        </span>
      )}
    </div>
  )
}
