import { useEffect, useState } from 'react'
import { cuentaApi } from '../data/cuenta'
import { DOMINIO, errorSubdominio, limpiarSubdominio } from '../data/subdominio'
import { Button, Field } from './ui'

type Revision = { subdominio: string; libre: boolean; error?: string; sugerencia?: string }

/**
 * Campo del subdominio (<subdominio>.edugrid.mx) con revisión en vivo contra la API: dice si está libre
 * y, si está ocupado, ofrece el siguiente libre. `propio` es el subdominio actual de la escuela (Configuración).
 */
export function CampoSubdominio({
  valor,
  onChange,
  propio,
  label = 'Dirección de tu escuela',
  ayuda = 'Letras minúsculas sin acentos, números y guiones (3 a 40).',
  onOcupado,
}: {
  valor: string
  onChange: (v: string) => void
  propio?: string
  label?: string
  /** Ayuda bajo el campo; el registro la pasa traducida (D3). */
  ayuda?: string
  /** Si está ocupado y hay uno libre: el wizard lo usa para proponer directamente base-2 mientras nadie lo editó. */
  onOcupado?: (subdominio: string, sugerencia: string) => void
}) {
  const [revision, setRevision] = useState<Revision | null>(null)
  const limpio = limpiarSubdominio(valor)
  const local = limpio ? errorSubdominio(limpio) : ''

  useEffect(() => {
    if (!limpio || local || limpio === propio) return
    let vivo = true
    const t = setTimeout(() => {
      cuentaApi
        .subdominioLibre(limpio)
        .then((r) => {
          if (!vivo) return
          setRevision(r)
          if (!r.libre && r.sugerencia) onOcupado?.(r.subdominio, r.sugerencia)
        })
        .catch(() => vivo && setRevision(null))
    }, 350)
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [limpio, local, propio, onOcupado])

  const actual = revision?.subdominio === limpio ? revision : null
  const mensaje = !limpio ? '' : local || (limpio === propio ? '' : actual?.error ?? '')

  return (
    <div className="grid gap-2" data-campo-subdominio>
      <Field label={label} hint={ayuda}>
        {(id) => (
          <div className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-line bg-surface focus-within:border-primary">
            <span className="flex shrink-0 items-center bg-bg px-2 text-sm text-muted sm:px-3">https://</span>
            <input
              id={id}
              value={valor}
              onChange={(e) => onChange(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              maxLength={40}
              aria-invalid={mensaje ? true : undefined}
              className="min-h-11 w-full min-w-0 bg-transparent px-2 py-2 text-ink outline-none"
            />
            <span className="flex shrink-0 items-center bg-bg px-2 text-sm text-muted sm:px-3">.{DOMINIO}</span>
          </div>
        )}
      </Field>
      <div aria-live="polite" className="text-sm">
        {mensaje ? (
          <div className="flex flex-wrap items-center gap-2" data-subdominio-error>
            <span className="font-semibold text-danger">{mensaje}</span>
            {actual?.sugerencia && (
              <Button variant="secundario" onClick={() => onChange(actual.sugerencia!)}>
                Usar {actual.sugerencia}
              </Button>
            )}
          </div>
        ) : limpio && limpio !== propio && actual?.libre ? (
          <span className="font-semibold text-success" data-subdominio-libre>
            Disponible: https://{limpio}.{DOMINIO}
          </span>
        ) : null}
      </div>
    </div>
  )
}
