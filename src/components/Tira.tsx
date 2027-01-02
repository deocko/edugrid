import { useEffect, useId, useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { abreDe, alFrente, controlesDe, sinMovimiento, usePuntero, useSoloInforman, type Abre, type Tarjeta } from '../lib/pestanas'
import { EnPila } from '../lib/enPila'
import { Icon } from './Icon'
import './Tira.css'

interface TiraProps {
  tarjetas: Tarjeta[]
  /** Cuántas tarjetas de la pantalla van en los carruseles de antes. */
  desde: number
  /** Cuántas tarjetas tiene la pantalla. */
  total: number
  recientes: string[]
  /** De qué son las tarjetas, para el lector de pantalla. */
  etiqueta?: string
  alTraer: (id: string, abre: Abre, posicion: string) => void
}

/** Dónde se detiene la tira con una tarjeta al frente: pegada a la izquierda; la última, a la derecha. */
const paradaDe = (ul: HTMLElement, li: HTMLElement) => Math.min(li.offsetLeft - (ul.firstElementChild as HTMLElement).offsetLeft, ul.scrollWidth - ul.clientWidth)

/**
 * Mensaje 120: tarjetas deslizables. Una va al frente, completa, y la siguiente se asoma por la derecha. Se pasa de una a
 * otra con el dedo, con los botones, con las flechas del teclado o tocando la asomada; la del frente abre lo de siempre.
 * Todas siguen en la página y en su orden: al llegar a una con Tab, pasa al frente.
 * Mensaje 123: si la pantalla cambia la del frente por su cuenta (las pestañas de nombre de la credencial), la tira va hacia ella.
 * Mensaje 124: se arrastra desde cualquier punto de la tarjeta, con el dedo o el ratón (lib/arrastre.ts).
 */
export function Tira({ tarjetas, desde, total, recientes, etiqueta = 'Tarjetas', alTraer }: TiraProps) {
  const lista = useRef<HTMLUListElement>(null)
  const id = useId()
  const { conPuntero, alPresionar } = usePuntero()
  const soloInforma = useSoloInforman(lista, tarjetas)
  const frente = alFrente(tarjetas.map((t) => t.id), recientes)
  const aqui = tarjetas.findIndex((t) => t.id === frente)
  const ultima = tarjetas.length - 1
  const posicionDe = (i: number) => `${String(i + 1)} de ${tarjetas.length}`
  /** La que ya estaba al frente la última vez que se dibujó. */
  const puesta = useRef(frente)
  /** Lo que falta por hacer cuando la tarjeta elegida ya esté al frente. */
  const cambio = useRef<{ alto: number; mover: boolean; enfocar: boolean } | null>(null)
  /** Mientras la tira va sola hacia una tarjeta, las que pasan de camino no cuentan. */
  const camino = useRef<number | undefined>(undefined)

  const ir = (i: number, { abre = 'nada' as Abre, mover = true, enfocar = false } = {}) => {
    const ul = lista.current
    const t = tarjetas[i]
    if (!ul || !t || i === aqui) return
    cambio.current = { alto: ul.offsetHeight, mover, enfocar }
    alTraer(t.id, abre, posicionDe(i))
  }

  /** La tarjeta que quedó más cerca de su parada pasa al frente. */
  const alDeslizar = () => {
    const ul = lista.current
    if (!ul || 'arrastrando' in ul.dataset || camino.current !== undefined || cambio.current) return
    const lejos = ([...ul.children] as HTMLElement[]).map((li) => Math.abs(paradaDe(ul, li) - ul.scrollLeft))
    ir(lejos.indexOf(Math.min(...lejos)), { mover: false })
  }
  const deslizar = useRef(alDeslizar)
  useEffect(() => {
    deslizar.current = alDeslizar
  })

  const llevar = (suave: boolean) => {
    const ul = lista.current
    const li = ul?.querySelector<HTMLElement>(':scope > [data-frente]')
    if (!ul || !li) return
    window.clearTimeout(camino.current)
    camino.current = window.setTimeout(() => {
      camino.current = undefined
      deslizar.current()
    }, suave ? 900 : 100)
    ul.scrollTo({ left: paradaDe(ul, li), behavior: suave ? 'smooth' : 'instant' })
  }
  const llevarA = useRef(llevar)
  /** El dedo o la rueda mandan sobre el movimiento que iba en curso. */
  const soltarCamino = () => {
    window.clearTimeout(camino.current)
    camino.current = undefined
  }
  useEffect(() => () => window.clearTimeout(camino.current), [])

  /** Al soltar avanza o regresa una tarjeta; si no alcanzó, o ya no hay más, la del frente vuelve a su lugar. */
  const alSoltar = (paso: -1 | 0 | 1) => {
    soltarCamino()
    if (paso && tarjetas[aqui + paso]) ir(aqui + paso)
    else llevar(!sinMovimiento())
  }
  const soltar = useRef(alSoltar)
  useEffect(() => {
    soltar.current = alSoltar
  })
  useEffect(() => {
    let quitar: (() => void) | undefined
    let sigue = true
    // Si no llega (sin conexión), se queda el deslizamiento del navegador.
    import('../lib/arrastre').then(({ ponerArrastre }) => {
      if (sigue && lista.current) quitar = ponerArrastre(lista.current, (paso) => soltar.current(paso))
    }, () => undefined)
    return () => {
      sigue = false
      quitar?.()
    }
  }, [])

  // Al abrir la pantalla, o si cambia de ancho, la del frente está en su lugar sin recorrer las demás.
  useLayoutEffect(() => {
    const ul = lista.current
    if (!ul) return
    let ancho = ul.clientWidth
    llevarA.current(false)
    const observador = new ResizeObserver(() => {
      if (ul.clientWidth === ancho) return
      ancho = ul.clientWidth
      llevarA.current(false)
    })
    observador.observe(ul)
    return () => observador.disconnect()
  }, [])

  useLayoutEffect(() => {
    const c = cambio.current
    cambio.current = null
    const ul = lista.current
    const li = ul?.querySelector(':scope > [data-frente]')
    const desdeFuera = !c && puesta.current !== frente
    puesta.current = frente
    const quieto = sinMovimiento()
    if (desdeFuera) llevarA.current(!quieto)
    if (!c || !ul || !li) return
    if (c.enfocar) (controlesDe(li)[0] ?? (li as HTMLElement)).focus({ preventScroll: true })
    const alto = ul.offsetHeight
    if (!quieto && alto !== c.alto) ul.animate([{ height: `${c.alto}px` }, { height: `${alto}px` }], { duration: 260, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)' })
    if (c.mover) llevarA.current(!quieto)
    // Venía de una tarjeta muy alta y la nueva quedó arriba de lo que se ve.
    const arriba = ul.getBoundingClientRect().top
    if (arriba + alto < 200) window.scrollBy({ top: arriba - 140, behavior: quieto ? 'instant' : 'smooth' })
  }, [frente])

  /** ¿Estaba asomada al poner el dedo? Si la tira se movía y quedó al frente antes de soltar, ese toque no la abre. */
  const asomada = useRef(false)
  const alTocar = (i: number) => (e: MouseEvent) => {
    const abrir = i === aqui && !(conPuntero.current && asomada.current)
    conPuntero.current = false
    // Con Ctrl, ⌘ o Mayús se sigue abriendo en otra pestaña del navegador: esta pantalla no cambia.
    if (abrir || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    e.stopPropagation()
    ir(i, { abre: abreDe(e.currentTarget) })
  }
  const alEnfocar = (i: number) => (e: FocusEvent) => {
    // Con el dedo o el cursor, el frente cambia al soltar. Con el teclado, para que se vea dónde está el foco.
    if (!conPuntero.current && !(e.target as Element).closest('dialog')) ir(i)
  }
  const alTeclear = (e: KeyboardEvent) => {
    conPuntero.current = false
    const destino = { ArrowRight: aqui + 1, ArrowLeft: aqui - 1, Home: 0, End: ultima }[e.key]
    if (destino === undefined || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    // Dentro de estos, las flechas ya sirven para otra cosa.
    if ((e.target as Element).closest('input, textarea, select, dialog, [contenteditable], [role=tab], [role=radio], [role=slider], [role=listbox], [role=menu]')) return
    e.preventDefault()
    ir(destino, { enfocar: !!lista.current?.contains(e.target as Node) })
  }
  const boton = (nombre: 'Anterior' | 'Siguiente') => {
    const fin = nombre === 'Anterior' ? aqui === 0 : aqui === ultima
    return (
      <button
        type="button"
        aria-label={nombre}
        aria-disabled={fin}
        onClick={() => ir(nombre === 'Anterior' ? aqui - 1 : aqui + 1)}
        className={`grid size-11 shrink-0 place-items-center rounded-full border-2 bg-surface transition-colors sencillo:size-14 ${fin ? 'border-dashed border-line text-muted' : 'border-muted text-heading hover:bg-surface-2'}`}
      >
        <Icon name={nombre === 'Anterior' ? 'izquierda' : 'derecha'} size={22} />
      </button>
    )
  }
  const varias = total > tarjetas.length
  const de = desde + 1
  const a = desde + tarjetas.length
  const tramo = varias ? `Tarjetas ${de} a ${a} de ${total}` : etiqueta

  return (
    <div role="group" aria-roledescription="carrusel" aria-label={tramo} className="tira-marco min-w-0" onKeyDown={alTeclear} data-tira>
      <div className="tira-controles flex items-center gap-3" data-tira-controles>
        <span className="tira-puntos flex gap-1.5" data-varias={varias ? '' : undefined} aria-hidden="true">
          {tarjetas.map((t, i) => <span key={t.id} className="tira-punto" data-aqui={i === aqui ? '' : undefined} />)}
        </span>
        <span className="min-w-0 flex-1 text-sm leading-tight text-muted">
          <span className="block font-bold whitespace-nowrap text-heading tabular-nums" data-tira-posicion>{posicionDe(aqui)}</span>
          {varias && (
            <span className="block text-xs">
              {desde > 0 && <span className="block font-semibold">{etiqueta}</span>}
              <span className="block">{tramo}</span>
            </span>
          )}
        </span>
        {boton('Anterior')}
        {boton('Siguiente')}
      </div>
      <ul ref={lista} role="list" tabIndex={-1} className="tira relative isolate" onScroll={alDeslizar} onPointerDownCapture={soltarCamino} onWheel={soltarCamino}>
        {tarjetas.map((t, i) => (
          <li
            key={t.id}
            className="relative min-w-0"
            aria-labelledby={`${id}t${i} ${id}p${i}`}
            aria-current={i === aqui ? 'true' : undefined}
            tabIndex={soloInforma[i] ? 0 : undefined}
            onPointerDownCapture={() => {
              asomada.current = i !== aqui
              alPresionar()
            }}
            onClickCapture={alTocar(i)}
            onFocus={alEnfocar(i)}
            data-pieza-pila={t.id}
            data-frente={i === aqui ? '' : undefined}
            data-detras={i === aqui ? undefined : ''}
            {...t.datos}
          >
            <EnPila.Provider value={t}>
              <div className="pila-cuerpo">{t.nodo}</div>
            </EnPila.Provider>
            {/* Su nombre y su posición, aparte: así en inglés no se traduce un título que escribió la escuela. */}
            <span id={`${id}t${i}`} hidden>{t.titulo}</span>
            <span id={`${id}p${i}`} hidden>{posicionDe(i)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
