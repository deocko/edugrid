// Mensaje 41: botón de accesibilidad, visible siempre (páginas públicas, demo y app), abajo a la derecha y,
// en celular, encima de la barra inferior. Abre un panel con 5 opciones que se aplican al momento y se
// guardan en este navegador. El panel se usa solo con teclado o con lector de pantalla: Escape lo cierra y
// el foco vuelve al botón.
// Mensaje 50: con sesión iniciada el flotante no se dibuja; el mismo panel se abre desde un ícono del encabezado
// (variante «barra», montada en AppShell) como desplegable debajo del botón.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { BOTON_BARRA } from '../layout/BuscadorGlobal'
import { useStore } from '../state/context'
import { cambiarAccesibilidad, restablecerAccesibilidad, useAccesibilidad, type TamanoLetra } from '../lib/accesibilidad'
import { useIdioma } from '../lib/idioma'
import { Icon } from './Icon'
import { Switch } from './ui'

/** Raíz de la app: el flotante solo se dibuja sin sesión (páginas públicas). Con sesión, el acceso está en el encabezado. */
export function BotonAccesibilidadFlotante() {
  const { session, db } = useStore()
  if (session && db) return null
  return <BotonAccesibilidad />
}

/** Margen mínimo entre el desplegable y la orilla de la ventana (0.75rem, como el ancho máximo del panel). */
const ORILLA = 12

/**
 * Mensaje 62: en el celular (menos de 640 px), las pantallas públicas llevan el botón dentro de la pastilla de
 * idioma y tema (variante «pastilla»), así nunca tapa flechas de tarjetas ni el texto del pie. Desde 640 px
 * sigue el flotante. La regla de index.css oculta el flotante en el celular cuando hay pastilla.
 */
export function BotonAccesibilidadPastilla() {
  return (
    <span className="inline-flex sm:hidden" data-accesibilidad-pastilla>
      <BotonAccesibilidad variante="pastilla" />
    </span>
  )
}

export function BotonAccesibilidad({ variante = 'flotante' }: { variante?: 'flotante' | 'barra' | 'pastilla' }) {
  const enBarra = variante !== 'flotante'
  const pastilla = variante === 'pastilla'
  const { t } = useIdioma()
  const A = t.accesibilidad
  const o = useAccesibilidad()
  const [abierto, setAbierto] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const [posicion, setPosicion] = useState<CSSProperties>({})

  // Variante de barra: el panel cuelga debajo del botón, alineado a su derecha; si no cabe hacia la izquierda
  // (celular), se recorre para quedar dentro de la ventana. Su alto llega hasta la barra inferior o la orilla.
  useLayoutEffect(() => {
    if (!enBarra || !abierto) return
    const medir = () => {
      const b = boton.current?.getBoundingClientRect()
      if (!b) return
      const ancho = Math.min(320, window.innerWidth - 2 * ORILLA)
      const izquierda = b.right - ancho
      const barra = document.querySelector('[data-barra-inferior] ul')?.getBoundingClientRect()
      const piso = barra && barra.height > 0 ? barra.top : window.innerHeight
      setPosicion({
        right: izquierda < ORILLA ? izquierda - ORILLA : 0,
        maxHeight: Math.max(160, Math.min(544, piso - b.bottom - 8 - ORILLA)),
      })
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [enBarra, abierto])

  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false)
    if (devolverFoco) boton.current?.focus()
  }, [])

  useEffect(() => {
    if (!abierto) return
    // Al abrir, el foco entra al panel (primera opción).
    panel.current?.querySelector<HTMLElement>('input, button')?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        cerrar()
      }
    }
    const fuera = (e: PointerEvent) => {
      const el = e.target as Node
      if (!panel.current?.contains(el) && !boton.current?.contains(el)) cerrar(false)
    }
    document.addEventListener('keydown', tecla, true)
    document.addEventListener('pointerdown', fuera)
    return () => {
      document.removeEventListener('keydown', tecla, true)
      document.removeEventListener('pointerdown', fuera)
    }
  }, [abierto, cerrar])

  const tamanos: [TamanoLetra, string][] = [
    ['normal', A.letraNormal],
    ['grande', A.letraGrande],
    ['muy-grande', A.letraMuyGrande],
  ]

  return (
    <div
      className={enBarra ? 'relative inline-flex' : 'boton-accesibilidad no-print fixed right-3 z-[45] flex flex-col items-end gap-2 sm:right-4'}
      data-accesibilidad={variante}
    >
      {abierto && (
        <div
          ref={panel}
          id={`${id}-panel`}
          role="dialog"
          aria-modal="false"
          aria-labelledby={`${id}-titulo`}
          style={enBarra ? posicion : undefined}
          className={`${enBarra ? 'absolute top-full z-50 mt-2' : 'max-h-[min(34rem,calc(100dvh-8rem))]'} w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-4 text-ink shadow-[0_8px_30px_rgb(16_29_50/0.25)] dark:shadow-[0_8px_30px_rgb(0_0_0/0.6)]`}
          data-panel-accesibilidad
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <h2 id={`${id}-titulo`} className="text-base font-bold text-heading">{A.titulo}</h2>
            <button type="button" onClick={() => cerrar()} className="-mt-1 -mr-1 inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2" aria-label={A.cerrar}>
              <Icon name="cerrar" />
            </button>
          </div>
          <p className="mb-3 text-xs text-muted">{A.intro}</p>
          <fieldset className="mb-2">
            <legend className="mb-1 text-sm font-semibold text-heading">{A.letra}</legend>
            <div className="grid grid-cols-3 gap-1">
              {tamanos.map(([v, nombre]) => (
                <label
                  key={v}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-1 text-center text-sm font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${o.letra === v ? 'border-primary bg-primary text-on-primary' : 'border-line hover:bg-surface-2'}`}
                >
                  <input type="radio" name={`${id}-letra`} value={v} checked={o.letra === v} onChange={() => cambiarAccesibilidad({ letra: v })} className="sr-only" data-letra={v} />
                  {nombre}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="divide-y divide-line">
            <Switch checked={o.contraste} onChange={(v) => cambiarAccesibilidad({ contraste: v })} label={A.contraste} description={A.contrasteAyuda} className="py-1" />
            <Switch checked={o.sinMovimiento} onChange={(v) => cambiarAccesibilidad({ sinMovimiento: v })} label={A.movimiento} description={A.movimientoAyuda} className="py-1" />
            <Switch checked={o.subrayarEnlaces} onChange={(v) => cambiarAccesibilidad({ subrayarEnlaces: v })} label={A.subrayar} className="py-1" />
            <Switch checked={o.resaltarFoco} onChange={(v) => cambiarAccesibilidad({ resaltarFoco: v })} label={A.foco} description={A.focoAyuda} className="py-1" />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <a href="#/accesibilidad" onClick={() => cerrar(false)} className="inline-flex min-h-11 items-center text-sm font-semibold text-link underline" data-ir-accesibilidad>
              {A.verPagina}
            </a>
            <button type="button" onClick={restablecerAccesibilidad} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-link hover:bg-info-bg">
              {A.restablecer}
            </button>
          </div>
        </div>
      )}
      <button
        ref={boton}
        type="button"
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        aria-expanded={abierto}
        aria-controls={abierto ? `${id}-panel` : undefined}
        aria-label={A.boton}
        title={A.boton}
        className={pastilla ? 'inline-flex size-9 items-center justify-center rounded-full text-heading hover:bg-surface-2' : enBarra ? `${BOTON_BARRA} inline-flex` : 'boton-a11y inline-flex size-12 items-center justify-center rounded-full text-white shadow-[0_6px_20px_rgb(16_29_50/0.3)]'}
        data-boton-accesibilidad={variante}
      >
        <Icon name="accesibilidad" size={pastilla ? 20 : enBarra ? undefined : 26} />
      </button>
    </div>
  )
}
