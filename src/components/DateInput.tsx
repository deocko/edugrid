import { useEffect, useId, useRef, useState } from 'react'
import { enmascararFecha, isoATexto, problemaDe, textoAISO } from '../lib/fecha'
import { Icon } from './Icon'

/**
 * E4: campo de fecha que se teclea en el formato de la app (dd/mm/aaaa) y guarda AAAA-MM-DD.
 * El campo nativo `type="date"` sigue el idioma del navegador (mm/dd/yyyy en inglés), así que
 * al teclear «06…» quedaba «06/dd/yyyy». Aquí se escribe solo con números (las diagonales se
 * ponen solas) y el botón del calendario abre el selector del sistema.
 */
export function DateInput({
  id,
  value,
  onChange,
  min,
  max,
  required,
  className = '',
}: {
  id?: string
  value: string
  onChange: (iso: string) => void
  min?: string
  max?: string
  required?: boolean
  className?: string
}) {
  const [texto, setTexto] = useState(() => isoATexto(value))
  const [tocado, setTocado] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const selector = useRef<HTMLInputElement>(null)
  const ayudaId = useId()

  // Si el valor cambia desde fuera (otra fecha elegida, formulario limpio), se muestra ese.
  useEffect(() => {
    if (value !== (textoAISO(texto) ?? '')) setTexto(isoATexto(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const problema = problemaDe(texto, min, max)
  useEffect(() => campo.current?.setCustomValidity(problema), [problema])
  const visible = problema && (tocado || texto.length >= 10) ? problema : ''

  const cambiar = (t: string) => {
    const nuevo = enmascararFecha(t)
    setTexto(nuevo)
    const iso = textoAISO(nuevo)
    onChange(iso && !problemaDe(nuevo, min, max) ? iso : '')
  }

  const abrirCalendario = () => {
    const s = selector.current
    if (!s) return
    try {
      s.showPicker()
    } catch {
      s.focus()
      s.click()
    }
  }

  return (
    <div className={className}>
      <div className="relative">
        <input
          ref={campo}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          required={required}
          value={texto}
          onChange={(e) => cambiar(e.target.value)}
          onBlur={() => setTocado(true)}
          aria-invalid={visible ? true : undefined}
          aria-describedby={visible ? ayudaId : undefined}
          data-campo-fecha
          className="block min-h-11 w-full rounded-xl border border-line bg-surface py-2 pl-3 pr-12 text-ink tabular-nums placeholder:text-muted focus:border-primary"
        />
        <button
          type="button"
          onClick={abrirCalendario}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted hover:text-link"
          aria-label="Elegir en el calendario"
        >
          <Icon name="calendario" size={20} />
        </button>
        {/* Selector del sistema: solo para el calendario; lo que se guarda es lo del campo de texto. */}
        <input
          ref={selector}
          type="date"
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
          min={min}
          max={max}
          value={textoAISO(texto) ?? ''}
          onChange={(e) => {
            setTexto(isoATexto(e.target.value))
            setTocado(true)
            onChange(e.target.value && !problemaDe(isoATexto(e.target.value), min, max) ? e.target.value : '')
          }}
        />
      </div>
      {visible && (
        <p id={ayudaId} className="mt-1 text-sm text-danger" data-error-fecha>
          {visible}
        </p>
      )}
    </div>
  )
}
