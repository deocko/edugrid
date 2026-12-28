import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { useNavigate } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { buscar, indiceBusqueda, tiposPara, type Resultado, type TipoBusqueda } from '../lib/buscador'
import { useIdioma } from '../lib/idioma'
import type { SubjectColor } from '../data/types'
import { useApp } from '../state/context'
import { useAtrasCierra } from '../lib/regreso'
import { useCierraDesde } from '../lib/useCierraDesde'

/** Ícono y tono pastel (paleta accesible de materias) de cada tipo de resultado. */
const ESTILO: Record<TipoBusqueda, { icon: IconName; color: SubjectColor }> = {
  alumnos: { icon: 'alumnos', color: 'azul' },
  familias: { icon: 'hijo', color: 'rosa' },
  docentes: { icon: 'docente', color: 'morado' },
  pagos: { icon: 'pagos', color: 'ambar' },
  avisos: { icon: 'avisos', color: 'naranja' },
  clases: { icon: 'horario', color: 'turquesa' },
}

/** Sin filtro se ven los primeros de cada tipo; con filtro, más de ese tipo. */
const POR_TIPO = 5
const CON_FILTRO = 30

/** Botones de la barra superior: todos del mismo alto, ícono y separación (Mensaje 32). Sin `display`: cada uso dice cuándo se ve. */
export const BOTON_BARRA = 'h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2.5 text-heading no-underline hover:bg-surface-2'

/**
 * Mensaje 32: buscador global de la barra superior con filtros por tipo (chips, estilo Gmail). Busca en los datos
 * que la sesión ya descargó y solo en lo que el perfil puede abrir (ver src/lib/buscador.ts).
 * En escritorio y tableta es un campo en la barra (atajo «/»); en el celular, una lupa que abre la búsqueda a pantalla completa.
 */
export function BuscadorGlobal() {
  const { t } = useIdioma()
  const tx = t.panel.buscador
  const hoja = useRef<HTMLDialogElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const [hojaAbierta, setHojaAbierta] = useState(false)

  // Atajo de teclado «/» (como en Gmail): enfoca el buscador si no se está escribiendo en otro campo.
  useEffect(() => {
    const atajo = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const el = document.activeElement as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (!campo.current || campo.current.offsetParent === null) return
      e.preventDefault()
      campo.current.focus()
    }
    document.addEventListener('keydown', atajo)
    return () => document.removeEventListener('keydown', atajo)
  }, [])

  const abrirHoja = () => {
    hoja.current?.showModal()
    setHojaAbierta(true)
  }
  const cerrarHoja = () => {
    hoja.current?.close()
  }

  useAtrasCierra(hojaAbierta, cerrarHoja)
  useCierraDesde('(min-width: 48rem)', cerrarHoja)

  return (
    <>
      <div className="relative hidden min-w-0 flex-1 md:block lg:max-w-xl" data-buscador="barra">
        <PanelBusqueda modo="barra" campo={campo} />
      </div>
      <button type="button" onClick={abrirHoja} className={`${BOTON_BARRA} inline-flex md:hidden`} aria-label={tx.abrir} aria-haspopup="dialog" data-buscador-lupa>
        <Icon name="buscar" />
      </button>
      <dialog
        ref={hoja}
        aria-label={tx.etiqueta}
        onClose={() => setHojaAbierta(false)}
        onClick={(e) => e.target === e.currentTarget && cerrarHoja()}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-ink backdrop:bg-navy/50 md:hidden"
        data-buscador="hoja"
      >
        {hojaAbierta && <PanelBusqueda modo="hoja" alCerrar={cerrarHoja} />}
      </dialog>
    </>
  )
}

function PanelBusqueda({ modo, campo, alCerrar }: { modo: 'barra' | 'hoja'; campo?: RefObject<HTMLInputElement | null>; alCerrar?: () => void }) {
  const { db, session } = useApp()
  const { t } = useIdioma()
  const tx = t.panel.buscador
  const navigate = useNavigate()
  const id = useId()
  const lista = `${id}-resultados`
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<TipoBusqueda | null>(null)
  const [activo, setActivo] = useState(0)
  // En la barra, el panel de resultados se ve mientras el buscador tiene el foco; en el celular, siempre.
  const [enfocado, setEnfocado] = useState(modo === 'hoja')
  const tipos = tiposPara(session)
  const escribio = q.trim().length > 0
  const indice = useMemo(() => (escribio ? indiceBusqueda(db, session, tx) : []), [db, session, tx, escribio])
  const todos = useMemo(() => buscar(indice, q, filtro), [indice, q, filtro])
  // Grupos visibles por tipo, en el orden de los chips.
  const grupos = tipos
    .map((tipo) => ({ tipo, items: todos.filter((r) => r.tipo === tipo).slice(0, filtro ? CON_FILTRO : POR_TIPO) }))
    .filter((g) => g.items.length > 0)
  const planos: Resultado[] = grupos.flatMap((g) => g.items)
  const sel = Math.min(activo, Math.max(planos.length - 1, 0))
  const mostrar = enfocado
  const opcionId = (r: Resultado) => `${id}-${r.id}`

  const abrir = (r: Resultado) => {
    setQ('')
    setEnfocado(modo === 'hoja')
    alCerrar?.()
    ;(document.activeElement as HTMLElement | null)?.blur()
    navigate(r.to)
  }

  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && planos.length) {
      e.preventDefault()
      setActivo((sel + 1) % planos.length)
    } else if (e.key === 'ArrowUp' && planos.length) {
      e.preventDefault()
      setActivo((sel - 1 + planos.length) % planos.length)
    } else if (e.key === 'Enter' && planos[sel]) {
      e.preventDefault()
      abrir(planos[sel])
    } else if (e.key === 'Escape' && modo === 'barra') {
      e.preventDefault()
      if (q) setQ('')
      else e.currentTarget.blur()
    }
  }

  const chips = tipos.length > 1 && (
    <div role="group" aria-label={tx.filtros} className={`flex gap-1.5 ${modo === 'hoja' ? 'overflow-x-auto px-4 pb-3' : 'flex-wrap px-3 pt-3 pb-2'}`} data-filtros-busqueda>
      {[null, ...tipos].map((tipo) => {
        const on = filtro === tipo
        return (
          <button
            key={tipo ?? 'todo'}
            type="button"
            aria-pressed={on}
            // En la barra, tocar un chip no debe quitar el foco del buscador (el panel se cerraría).
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setFiltro(tipo)
              setActivo(0)
            }}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold whitespace-nowrap ${
              on ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-heading hover:bg-surface-2'
            }`}
          >
            {on && <Icon name="check" size={14} />}
            {tipo ? tx.tipos[tipo] : tx.todo}
          </button>
        )
      })}
    </div>
  )

  const resultados = (
    <div id={lista} role="listbox" aria-label={tx.etiqueta} className={modo === 'hoja' ? 'flex-1 overflow-y-auto px-2 pb-6' : 'max-h-[60vh] overflow-y-auto px-2 pb-2'} data-resultados-busqueda>
      {!escribio ? (
        <p className="px-3 py-3 text-sm text-muted">
          {tx.escribe}
          {modo === 'barra' && <span className="ml-1 hidden lg:inline">{tx.atajo}</span>}
        </p>
      ) : planos.length === 0 ? (
        <p className="px-3 py-3 text-sm text-muted" role="status">{tx.sinResultados(q.trim())}</p>
      ) : (
        <>
          <p className="sr-only" role="status">{tx.resultados(todos.length)}</p>
          {grupos.map((g) => (
            <div key={g.tipo} role="group" aria-labelledby={`${id}-g-${g.tipo}`} className="py-1">
              <p id={`${id}-g-${g.tipo}`} className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-muted uppercase">{tx.tipos[g.tipo]}</p>
              {g.items.map((r) => {
                const i = planos.indexOf(r)
                const est = ESTILO[r.tipo]
                return (
                  <div
                    key={r.id}
                    id={opcionId(r)}
                    role="option"
                    aria-selected={i === sel}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => i !== sel && setActivo(i)}
                    onClick={() => abrir(r)}
                    className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${i === sel ? 'bg-surface-2' : ''}`}
                    data-resultado={r.tipo}
                  >
                    <span aria-hidden="true" className={`subj-${est.color} inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--s-bg)] text-[var(--s-ink)]`}>
                      <Icon name={est.icon} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-heading">{r.titulo}</span>
                      <span className="block truncate text-xs text-muted">{r.detalle}</span>
                    </span>
                    {i === sel && <Icon name="derecha" size={16} className="text-muted" />}
                  </div>
                )
              })}
            </div>
          ))}
        </>
      )}
    </div>
  )

  const input = (
    <div className="relative flex-1">
      <Icon name="buscar" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        ref={campo}
        type="search"
        role="combobox"
        aria-label={tx.etiqueta}
        aria-expanded={mostrar}
        aria-controls={lista}
        aria-autocomplete="list"
        aria-activedescendant={mostrar && planos[sel] ? opcionId(planos[sel]) : undefined}
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={modo === 'hoja'}
        placeholder={tx.placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setActivo(0)
        }}
        onFocus={() => setEnfocado(true)}
        onBlur={() => modo === 'barra' && setEnfocado(false)}
        onKeyDown={teclas}
        className="h-11 w-full rounded-xl border border-line bg-surface-2 pr-3 pl-10 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-focus)]"
      />
    </div>
  )

  if (modo === 'hoja')
    return (
      <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 px-3 py-3">
          {input}
          <button type="button" onClick={alCerrar} className={`${BOTON_BARRA} inline-flex`} aria-label={t.panel.comunes.cerrar}>
            <Icon name="cerrar" />
          </button>
        </div>
        {chips}
        {resultados}
      </div>
    )

  return (
    <>
      {input}
      {mostrar && (
        <div className="absolute top-full right-0 left-0 z-50 mt-2 min-w-[22rem] overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_16px_40px_rgb(16_29_50/0.18)] dark:shadow-[0_16px_40px_rgb(0_0_0/0.5)]" data-panel-busqueda>
          {chips}
          {resultados}
        </div>
      )}
    </>
  )
}
